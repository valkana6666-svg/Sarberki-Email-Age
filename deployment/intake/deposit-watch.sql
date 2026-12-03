-- TEST – owner 2026-12-03 (PERM-20261203-PUSHOVER-DEPOSIT-ARRIVED): the hourly job recognises a deposit that arrived
-- in the Previo TEST (exact payment → advance document → room reservation link, read on the server) and tells the
-- owner ONCE; the deadline alert is then skipped. The job keeps signing in with the EXISTING intake account
-- (sc_intake_actor, no membership) and may call only:
--  * sc_deposit_watch – the finalized test-mailbox bookings whose deposit deadline is at most 3 days past: type,
--    dates, deadline, the Previo reference (V2-<resId>), the deposit amount and whether the owner was already told.
--    No guest name, e-mail, phone or message.
--  * sc_deposit_notice – records "told" for one such case (insert once; true only the first time). It never changes
--    the case: closing the deposit stays the operator's "Foglaló beérkezett" button.
-- Requires deployment/intake/install.sql and test-mailbox booking-status.sql. Rollback: deposit-watch-rollback.sql.
begin;
do $$ begin
 if coalesce(current_setting('sarberki.tm_install_project_ref',true),'')!~'^[a-z]{20}$'
 or coalesce(current_setting('sarberki.tm_backup_sha256',true),'')!~'^[a-f0-9]{64}$'
 or to_regprocedure('public.sc_intake_actor(text)') is null
 or to_regprocedure('public.sc_tm_deposit_received(text,text,bigint,date)') is null then
  raise exception 'verified project, fresh backup, intake and booking-status install required';
 end if;
end $$;

create table if not exists public.sc_deposit_notices(
 tenant_id text not null, case_id text not null, notice text not null check(notice in ('deposit_arrived')),
 created_at timestamptz not null default now(), primary key(tenant_id,case_id,notice),
 foreign key(tenant_id,case_id) references public.sc_cases on delete cascade
);
alter table public.sc_deposit_notices enable row level security;
revoke all on public.sc_deposit_notices from public,anon,authenticated;

create or replace function public.sc_deposit_watch(p_tenant text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=public.sc_intake_actor(p_tenant);
 return coalesce((select jsonb_agg(jsonb_build_object('caseId',c.case_id,'unit',left(c.data->'state'->'values'->>'unit',30),
   'arrival',c.data->'state'->'values'->>'arrival','departure',c.data->'state'->'values'->>'departure',
   'deadlineUtc',c.data->'booking'->'deposit'->>'deadlineUtc',
   'reference',case when c.data->'booking'->'previo'->>'reference' ~ '^V2-[0-9]{1,12}$' then c.data->'booking'->'previo'->>'reference' end,
   'deposit',case when c.data->'booking'->'deposit'->>'amount' ~ '^[0-9]{1,9}$' then (c.data->'booking'->'deposit'->>'amount')::bigint end,
   'noticed',exists(select 1 from public.sc_deposit_notices n where n.tenant_id=c.tenant_id and n.case_id=c.case_id and n.notice='deposit_arrived'))
   order by c.case_id)
  from public.sc_cases c join public.sc_test_mailbox_cases t on t.tenant_id=c.tenant_id and t.case_id=c.case_id
  where c.tenant_id=p_tenant and c.data->'booking'->>'status'='finalized'
   and (c.data->'booking'->'deposit'->>'deadlineUtc') is not null
   and (c.data->'booking'->'deposit'->>'deadlineUtc')::timestamptz > now()-interval '3 days'),'[]'::jsonb);
end $$;

create or replace function public.sc_deposit_notice(p_tenant text,p_case text)
returns boolean language plpgsql volatile security definer set search_path='' as $$
declare actor uuid; inserted int;
begin
 actor:=public.sc_intake_actor(p_tenant);
 if p_case is null or p_case !~ '^tm-[a-f0-9]{12,32}$' or not exists(
  select 1 from public.sc_cases c join public.sc_test_mailbox_cases t on t.tenant_id=c.tenant_id and t.case_id=c.case_id
  where c.tenant_id=p_tenant and c.case_id=p_case and c.data->'booking'->>'status'='finalized') then
  raise exception 'not an open test booking' using errcode='22023';
 end if;
 insert into public.sc_deposit_notices(tenant_id,case_id,notice) values(p_tenant,p_case,'deposit_arrived') on conflict do nothing;
 get diagnostics inserted=row_count;
 return inserted=1;
end $$;

revoke all on function public.sc_deposit_watch(text) from public,anon;
revoke all on function public.sc_deposit_notice(text,text) from public,anon;
grant execute on function public.sc_deposit_watch(text) to authenticated;
grant execute on function public.sc_deposit_notice(text,text) to authenticated;
do $$ begin
 if exists(select 1 from pg_roles where rolname='service_role') then
  execute 'revoke all on function public.sc_deposit_watch(text) from service_role';
  execute 'revoke all on function public.sc_deposit_notice(text,text) from service_role';
 end if;
end $$;
commit;
