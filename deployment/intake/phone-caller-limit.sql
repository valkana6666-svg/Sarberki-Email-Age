-- TEST – owner 2026-12-02 („Az egy telefonról csak 3 foglalásos szabály be kell vezetni a telefonon keresztül is …
-- ugyanúgy, mint a chatbotnál”): at most 3 phone booking requests per caller number per hour, and 30 phone requests
-- in total per hour (abuse limit, as for the chat). The number itself is never stored: the phone request id ends in
-- „.c<16 hex>”, a keyed one-way fingerprint of the caller number (INTAKE_HMAC_KEY; a hidden number has its own
-- fingerprint). Enforced in the database, before the row is written, so every function instance obeys it.
-- Rollback: phone-caller-limit-rollback.sql.
begin;
do $$ begin
 if coalesce(current_setting('sarberki.tm_install_project_ref',true),'')!~'^[a-z]{20}$'
 or coalesce(current_setting('sarberki.tm_backup_sha256',true),'')!~'^[a-f0-9]{64}$'
 or to_regprocedure('public.sc_intake_create(text,text,jsonb,jsonb)') is null then
  raise exception 'verified project, fresh backup and intake install required';
 end if;
end $$;

create or replace function public.sc_intake_phone_limit() returns trigger language plpgsql security definer set search_path='' as $$
declare fp text;
begin
 if new.mailbox_id is distinct from 'intake:phone' then return new; end if;
 if (select count(*) from public.sc_test_mailbox_cases where mailbox_id='intake:phone' and created_at>now()-interval '1 hour')>=30 then
  raise exception 'phone intake limit' using errcode='54000';
 end if;
 fp:=substring(new.message_id from '\.c([a-f0-9]{16})$');
 if fp is not null and (select count(*) from public.sc_test_mailbox_cases where mailbox_id='intake:phone'
     and message_id like '%.c'||fp and created_at>now()-interval '1 hour')>=3 then
  raise exception 'phone intake limit' using errcode='54000';
 end if;
 return new;
end $$;
revoke all on function public.sc_intake_phone_limit() from public,anon,authenticated;

drop trigger if exists sc_intake_phone_limit on public.sc_test_mailbox_cases;
create trigger sc_intake_phone_limit before insert on public.sc_test_mailbox_cases
 for each row when (new.mailbox_id='intake:phone') execute function public.sc_intake_phone_limit();
commit;
