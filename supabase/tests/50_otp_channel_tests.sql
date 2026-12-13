-- Migration 6 tests: channel choice for verification codes.
\set ON_ERROR_STOP on
set client_min_messages = warning;
grant usage on schema public to service_role; -- as on Supabase

do $$ begin
  assert not has_function_privilege('anon', 'public.otp_next_channel(text)', 'execute'), 'anon cannot call it';
  assert not has_function_privilege('authenticated', 'public.otp_next_channel(text)', 'execute'), 'signed-in users cannot call it';
  assert has_function_privilege('service_role', 'public.otp_next_channel(text)', 'execute'), 'the server function can';
  assert not has_schema_privilege('authenticated', 'private', 'usage'), 'private schema closed to users';
  assert not has_schema_privilege('anon', 'private', 'usage'), 'private schema closed to visitors';
end $$;

set role service_role;
do $$
declare a text := repeat('a', 64); b text := repeat('b', 64);
begin
  assert public.otp_next_channel(a) = 'whatsapp', 'first code goes by WhatsApp';
  assert public.otp_next_channel(a) = 'sms', 'quick resend goes by SMS';
  assert public.otp_next_channel(b) = 'whatsapp', 'another number is independent';
  begin
    perform public.otp_next_channel('123');
    raise exception 'FAIL: bad hash accepted';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;

-- After 10 minutes WhatsApp is tried again; after 24 hours the record is gone.
update private.otp_sends set created_at = now() - interval '11 minutes' where phone_hash = repeat('a', 64);
insert into private.otp_sends (phone_hash, channel, created_at) values (repeat('c', 64), 'sms', now() - interval '25 hours');
set role service_role;
do $$ begin assert public.otp_next_channel(repeat('a', 64)) = 'whatsapp', 'WhatsApp again after 10 minutes'; end $$;
reset role;
do $$ begin assert not exists (select 1 from private.otp_sends where phone_hash = repeat('c', 64)), 'records older than 24 hours are deleted'; end $$;
select 'ALL OTP CHANNEL TESTS PASSED' as result;
