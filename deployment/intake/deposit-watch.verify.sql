-- Read-only verification after deployment/intake/deposit-watch.sql.
do $$ declare f text; d text; begin
 foreach f in array array['public.sc_deposit_watch(text)','public.sc_deposit_notice(text,text)'] loop
  if to_regprocedure(f) is null then raise exception 'VERIFY FAIL: function missing %',f; end if;
  d:=pg_get_functiondef(to_regprocedure(f));
  if position('sc_intake_actor(p_tenant)' in d)=0 then raise exception 'VERIFY FAIL: intake guard missing in %',f; end if;
  if position('email' in d)>0 or position('phone' in d)>0 or position('''name''' in d)>0 then raise exception 'VERIFY FAIL: personal field in %',f; end if;
  if not has_function_privilege('authenticated',f,'execute') then raise exception 'VERIFY FAIL: authenticated execute missing %',f; end if;
  if has_function_privilege('anon',f,'execute') then raise exception 'VERIFY FAIL: anon can execute %',f; end if;
 end loop;
 if to_regclass('public.sc_deposit_notices') is null then raise exception 'VERIFY FAIL: table missing'; end if;
 if not (select relrowsecurity from pg_class where oid='public.sc_deposit_notices'::regclass) then raise exception 'VERIFY FAIL: RLS off'; end if;
 if has_table_privilege('authenticated','public.sc_deposit_notices','select') or has_table_privilege('anon','public.sc_deposit_notices','select') then raise exception 'VERIFY FAIL: table readable'; end if;
end $$;
select 'VERIFY PASS' as result,(select count(*) from public.sc_cases) as cases,(select count(*) from public.sc_deposit_notices) as notices;
