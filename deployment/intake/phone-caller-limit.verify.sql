-- Read-only verification after deployment/intake/phone-caller-limit.sql.
do $$ declare d text; begin
 if to_regprocedure('public.sc_intake_phone_limit()') is null then raise exception 'VERIFY FAIL: function missing'; end if;
 d:=pg_get_functiondef(to_regprocedure('public.sc_intake_phone_limit()'));
 if position('>=3' in d)=0 or position('>=30' in d)=0 or position('interval ''1 hour''' in d)=0 then raise exception 'VERIFY FAIL: limit missing'; end if;
 if not exists(select 1 from pg_trigger where tgname='sc_intake_phone_limit' and tgrelid='public.sc_test_mailbox_cases'::regclass and not tgisinternal)
  then raise exception 'VERIFY FAIL: trigger missing'; end if;
 if has_function_privilege('authenticated','public.sc_intake_phone_limit()','execute') then raise exception 'VERIFY FAIL: callable directly'; end if;
end $$;
select 'VERIFY PASS' as result,(select count(*) from public.sc_test_mailbox_cases where mailbox_id='intake:phone') as phone_requests;
