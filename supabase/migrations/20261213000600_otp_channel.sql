-- =====================================================================
-- Baydar · migration 6: which channel to use for a verification code.
--
-- Codes go by WhatsApp first (about 1 cent to Syria, versus 10–25 cents
-- for an SMS). If the same number asks again within 10 minutes, the first
-- code most likely did not arrive (no WhatsApp, or no internet), so the
-- resend goes by SMS. Only the send-otp server function calls this, with
-- the service key. Phone numbers are stored only as salted hashes, and
-- only for 24 hours. Run after 0005.
-- =====================================================================

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.otp_sends (
  phone_hash text not null check (char_length(phone_hash) = 64),
  channel text not null check (channel in ('whatsapp', 'sms')),
  created_at timestamptz not null default now()
);
create index if not exists otp_sends_lookup on private.otp_sends (phone_hash, created_at desc);

-- Returns 'whatsapp' or 'sms' and records the send. Called once per code.
create or replace function public.otp_next_channel(p_phone_hash text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  ch text;
begin
  if p_phone_hash is null or char_length(p_phone_hash) <> 64 then
    raise exception 'bad hash' using errcode = '22023';
  end if;
  delete from private.otp_sends where created_at < now() - interval '24 hours';
  if exists (
    select 1 from private.otp_sends
    where phone_hash = p_phone_hash and created_at > now() - interval '10 minutes'
  ) then
    ch := 'sms';
  else
    ch := 'whatsapp';
  end if;
  insert into private.otp_sends (phone_hash, channel) values (p_phone_hash, ch);
  return ch;
end;
$$;

revoke all on function public.otp_next_channel(text) from public, anon, authenticated;
grant execute on function public.otp_next_channel(text) to service_role;
