-- Rollback of phone-caller-limit.sql: the per-caller limit is removed; stored requests stay unchanged.
begin;
drop trigger if exists sc_intake_phone_limit on public.sc_test_mailbox_cases;
drop function if exists public.sc_intake_phone_limit();
commit;
