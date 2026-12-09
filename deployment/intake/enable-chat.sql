-- TEST – V3-3/V3-4 switch-on (owner 2026-11-14, "ma meg kell csinálni"): the shared intake (install.sql) plus the
-- dedicated intake account in the registry. The account (Supabase Auth user intake-test@sarberki.invalid) is created
-- beforehand in the Supabase dashboard; it gets NO read/write/approve membership, only the intake registry, so it can
-- call nothing but sc_intake_create (least privilege, no service role). Rollback: rollback.sql.
\ir install.sql
begin;
-- Owner 2026-12-09 (live website chat): with the deployment profile the tenant comes from it, and a LIVE project uses
-- its own intake account intake-live@sarberki.invalid (never the TEST one); without a profile: TEST as before.
create temporary table if not exists sc_intake_enable_target(tenant_id text,account text) on commit drop;
do $$ declare n int; t text:='sarberki-test'; acc text:='intake-test@sarberki.invalid'; p record; begin
 if coalesce(current_setting('sarberki.tm_install_project_ref',true),'')!~'^[a-z]{20}$'
 or coalesce(current_setting('sarberki.tm_backup_sha256',true),'')!~'^[a-f0-9]{64}$' then
  raise exception 'verified TEST project and fresh backup required';
 end if;
 if to_regclass('public.sc_deployment_profile') is not null then
  execute 'select environment,tenant_id,project_ref from public.sc_deployment_profile where singleton' into p;
  if p.project_ref is distinct from current_setting('sarberki.tm_install_project_ref',true) then raise exception 'install project does not match the deployment profile'; end if;
  t:=p.tenant_id;if p.environment='live' then acc:='intake-live@sarberki.invalid'; end if;
 end if;
 select count(*) into n from auth.users where lower(email)=acc;
 if n<>1 then raise exception 'intake account % missing: create it in Supabase Auth first',acc; end if;
 if exists(select 1 from public.sc_memberships m join auth.users u on u.id=m.user_id where lower(u.email)=acc) then
  raise exception 'the intake account must not have an operator membership';
 end if;
 insert into sc_intake_enable_target values(t,acc);
end $$;
insert into public.sc_intake_actors(tenant_id,user_id)
 select t.tenant_id,u.id from sc_intake_enable_target t join auth.users u on lower(u.email)=t.account on conflict do nothing;
commit;
