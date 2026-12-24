// Marks the signed-in user's email or phone as proven, after they typed the code that was sent to it.
// The app sends the code itself (signInWithOtp with shouldCreateUser: false: the "Magic Link" email with {{ .Token }},
// or WhatsApp/SMS through the send-otp hook). This function checks the code with Supabase Auth using the server key,
// ends the extra session that the check opens, and sets profiles.email_verified_at or phone_verified_at.
// Deploy: npx supabase functions deploy confirm-contact   (the platform checks the user's token first)
import { adminHeaders, serverKey } from '../_shared/keys.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const fail = (status: number, code: string, message: string) => reply(status, { error: { code, message } });

type Kind = 'email' | 'phone';
type AuthUser = { id?: string; email?: string | null; phone?: string | null };

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail(405, 'method', 'POST only');
  let body: { kind?: unknown; code?: unknown };
  try { body = await req.json(); } catch { return fail(400, 'invalid', 'الطلب غير صحيح.'); }
  const kind = body.kind === 'email' || body.kind === 'phone' ? (body.kind as Kind) : null;
  const code = typeof body.code === 'string' ? body.code.replace(/\s/g, '') : '';
  if (!kind) return fail(400, 'invalid', 'الطلب غير صحيح.');
  if (!/^\d{6,10}$/.test(code)) return fail(400, 'invalid', 'أدخل الرمز المكوّن من 6 أرقام.');

  const url = env('SUPABASE_URL'), key = serverKey();
  if (!url || !key) return fail(503, 'not_configured', 'التوثيق غير متاح الآن. (key)');
  const broke = (step: string, status: number) => {
    console.error('confirm-contact: step failed', step, status);
    return fail(500, 'server', `تعذّر التوثيق الآن. حاول بعد قليل. (${step} ${status})`);
  };

  // who is asking (the platform already checked the token is valid)
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${jwt}` } });
  if (!who.ok) return fail(401, 'no_session', 'انتهت الجلسة. سجّل الدخول مرة أخرى.');
  const user = (await who.json()) as AuthUser;
  if (!user.id) return fail(401, 'no_session', 'انتهت الجلسة. سجّل الدخول مرة أخرى.');
  const address = kind === 'email' ? user.email : user.phone;
  if (!address) {
    return kind === 'email'
      ? fail(400, 'no_email', 'لا يوجد بريد في حسابك. أضفه أولاً.')
      : fail(400, 'no_phone', 'لا يوجد رقم جوال في حسابك. أضفه أولاً.');
  }

  // Auth checks the code. Only the apikey header: this is the public "verify" call, made by the server.
  const forwarded = req.headers.get('x-forwarded-for');
  const check = await fetch(`${url}/auth/v1/verify`, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json', ...(forwarded ? { 'X-Forwarded-For': forwarded } : {}) },
    body: JSON.stringify(kind === 'email' ? { type: 'email', email: address, token: code } : { type: 'sms', phone: address, token: code }),
  });
  if (check.status === 429) return fail(429, 'rate_limited', 'محاولات كثيرة. انتظر قليلاً ثم حاول.');
  if (check.status === 400 || check.status === 401 || check.status === 403 || check.status === 404 || check.status === 422) {
    return fail(400, 'bad_otp', 'الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزاً جديداً.');
  }
  if (!check.ok) return broke('verify', check.status);
  const session = (await check.json()) as { access_token?: string; user?: AuthUser };
  // The check signs in once more; end that extra session so it does not linger.
  if (session.access_token) {
    try {
      await fetch(`${url}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${session.access_token}` } });
    } catch { /* it ends by itself within the hour */ }
  }
  if (session.user?.id && session.user.id !== user.id) return fail(403, 'forbidden', 'هذا الرمز لحساب آخر.');

  const column = kind === 'email' ? 'email_verified_at' : 'phone_verified_at';
  const up = await fetch(`${url}/rest/v1/profiles?id=eq.${user.id}`, {
    method: 'PATCH',
    headers: { ...adminHeaders(key), Prefer: 'return=minimal' },
    body: JSON.stringify({ [column]: new Date().toISOString() }),
  });
  if (!up.ok) return broke('profile', up.status);
  return reply(200, { verified: true, kind });
}

// Any unexpected failure still answers in the app's shape.
Deno.serve(async (req) => {
  try {
    return await handle(req);
  } catch (e) {
    console.error('confirm-contact: crashed', (e as Error).name, (e as Error).message);
    return fail(500, 'server', 'حدث خطأ في الخادم. حاول بعد قليل.');
  }
});
