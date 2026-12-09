-- Read-only verification after enable-chat.sql (counts only, no ids).
\ir install.verify.sql
-- With the deployment profile (owner 2026-12-09): its tenant, and on LIVE the live intake account.
do $$ declare t text:='sarberki-test'; acc text:='intake-test@sarberki.invalid'; p record; begin
 if to_regclass('public.sc_deployment_profile') is not null then
  execute 'select environment,tenant_id from public.sc_deployment_profile where singleton' into p;
  t:=p.tenant_id;if p.environment='live' then acc:='intake-live@sarberki.invalid'; end if;
 end if;
 if (select count(*) from public.sc_intake_actors a join auth.users u on u.id=a.user_id
     where a.tenant_id=t and lower(u.email)=acc)<>1 then raise exception 'VERIFY FAIL: intake account not registered'; end if;
 if exists(select 1 from public.sc_intake_actors where tenant_id<>t) then raise exception 'VERIFY FAIL: intake account of another tenant'; end if;
 if exists(select 1 from public.sc_memberships m join public.sc_intake_actors a on a.user_id=m.user_id) then raise exception 'VERIFY FAIL: intake account has a membership'; end if;
end $$;
select 'VERIFY PASS' as result,(select count(*) from public.sc_intake_actors) as intake_actors;
