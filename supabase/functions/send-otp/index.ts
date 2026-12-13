// Supabase "Send SMS" Auth Hook: delivers sign-up and password-reset codes by WhatsApp, with SMS as backup.
// Deploy:  npx supabase functions deploy send-otp --no-verify-jwt
// Then:    Dashboard → Authentication → Hooks → Send SMS → HTTPS → this function's URL (see README).
import { Webhook } from 'npm:standardwebhooks@1.0.0';
import { type Channel, deliver, phoneHash, type OtpEnv } from './core.ts';

const env = (k: string) => Deno.env.get(k) ?? undefined;
const cfg: OtpEnv = {
  waToken: env('WHATSAPP_TOKEN'),
  waPhoneId: env('WHATSAPP_PHONE_NUMBER_ID'),
  waTemplate: env('WHATSAPP_TEMPLATE'),
  waLang: env('WHATSAPP_TEMPLATE_LANG'),
  waApiVersion: env('WHATSAPP_API_VERSION'),
  waBase: env('WHATSAPP_API_BASE'),
  ibBaseUrl: env('INFOBIP_BASE_URL'),
  ibKey: env('INFOBIP_API_KEY'),
  ibSender: env('INFOBIP_SENDER'),
};

const fail = (status: number, message: string) =>
  new Response(JSON.stringify({ error: { http_code: status, message } }), { status, headers: { 'Content-Type': 'application/json' } });

/** Ask the database which channel to use (WhatsApp first, SMS on a quick resend). WhatsApp if it cannot answer. */
async function nextChannel(hash: string): Promise<Channel> {
  const url = env('SUPABASE_URL'), key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return 'whatsapp';
  try {
    const r = await fetch(`${url}/rest/v1/rpc/otp_next_channel`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_phone_hash: hash }),
      signal: AbortSignal.timeout(800),
    });
    const ch = await r.json();
    return ch === 'sms' ? 'sms' : 'whatsapp';
  } catch {
    return 'whatsapp';
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return fail(405, 'method not allowed');
  const secret = env('SEND_SMS_HOOK_SECRET');
  if (!secret) return fail(500, 'hook secret not set');
  const payload = await req.text();
  let user: { phone?: string }, sms: { otp?: string };
  try {
    // Only Supabase Auth, holding the hook secret, can produce a valid signature.
    ({ user, sms } = new Webhook(secret.replace('v1,whsec_', '')).verify(payload, Object.fromEntries(req.headers)) as {
      user: { phone?: string }; sms: { otp?: string };
    });
  } catch {
    return fail(401, 'invalid signature');
  }
  if (!user?.phone || !sms?.otp) return fail(400, 'missing phone or code');

  try {
    const hash = await phoneHash(user.phone, env('OTP_HASH_SALT') ?? secret);
    const preferred = await nextChannel(hash);
    const tried = await deliver(user.phone, sms.otp, preferred, cfg, fetch);
    // Log the outcome only: never the phone number or the code.
    console.log(JSON.stringify({ preferred, tried: tried.map((t) => `${t.channel}:${t.ok ? 'ok' : t.detail}`) }));
    if (tried.some((t) => t.ok)) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    return fail(tried.length ? 502 : 500, tried.length ? 'تعذّر إرسال رمز التحقق. حاول بعد قليل.' : 'no delivery channel configured');
  } catch {
    return fail(400, 'bad request');
  }
});
