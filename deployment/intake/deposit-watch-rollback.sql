-- Rollback of deposit-watch.sql: the two functions and the notice table go; sc_deposit_alerts is untouched.
begin;
drop function if exists public.sc_deposit_notice(text,text);
drop function if exists public.sc_deposit_watch(text);
drop table if exists public.sc_deposit_notices;
commit;
