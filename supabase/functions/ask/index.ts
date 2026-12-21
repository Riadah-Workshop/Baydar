// Ask Baydar. Deploy: npx supabase functions deploy ask   (uses the same ANTHROPIC_API_KEY secret as diagnose)
// Optional: ASK_MODEL. Daily limit: app_settings.questions_per_day.
import { askModel, invalid } from './core.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const cors = {
  'Access-Control-Allow-Origin': '*',
  // every header supabase-js may send (its own list), so a browser's check before the request never blocks it
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const fail = (status: number, code: string, message: string) => reply(status, { error: { code, message } });

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail(405, 'method', 'POST only');
  const url = env('SUPABASE_URL'), service = env('SUPABASE_SERVICE_ROLE_KEY'), key = env('ANTHROPIC_API_KEY');
  if (!key) return fail(503, 'not_configured', 'خدمة الأسئلة غير مفعّلة بعد.');
  const admin = { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' };

  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: service, Authorization: `Bearer ${jwt}` } });
  const userId = who.ok ? ((await who.json()) as { id?: string }).id : undefined;
  if (!userId) return fail(401, 'no_session', 'انتهت الجلسة. سجّل الدخول مرة أخرى.');
  const pr = await fetch(`${url}/rest/v1/profiles?id=eq.${userId}&select=suspended,country,governorate,farms,raises_livestock,keeps_poultry`, { headers: admin });
  const p = ((await pr.json()) as { suspended?: boolean; country?: string; governorate?: string; farms?: boolean; raises_livestock?: boolean; keeps_poultry?: boolean }[])[0];
  if (!p || p.suspended) return fail(403, 'forbidden', 'لا تملك صلاحية لهذا الإجراء.');

  let body: { question: string; spoken?: boolean };
  try { body = await req.json(); } catch { return fail(400, 'invalid', 'الطلب غير صحيح.'); }
  const bad = invalid(body);
  if (bad) return fail(400, 'invalid', bad);

  const q = await fetch(`${url}/rest/v1/rpc/question_quota_left`, { method: 'POST', headers: admin, body: JSON.stringify({ p_user: userId }) });
  if ((await q.json()) <= 0) return fail(429, 'quota', 'وصلت إلى حد الأسئلة اليومي. حاول غداً.');

  let out;
  try {
    out = await askModel(body.question, { country: p.country, governorate: p.governorate, farms: p.farms, livestock: p.raises_livestock, poultry: p.keeps_poultry },
      { apiKey: key, model: env('ASK_MODEL') || undefined });
  } catch (e) {
    console.error('ask: model failed', (e as Error).message);
    return fail(502, 'model', 'تعذّر الجواب الآن. حاول بعد قليل.');
  }
  const ins = await fetch(`${url}/rest/v1/questions`, {
    method: 'POST', headers: { ...admin, Prefer: 'return=representation' },
    body: JSON.stringify({ owner_id: userId, question: body.question.trim(), answer: out.answer, spoken: body.spoken === true, model: out.model }),
  });
  if (!ins.ok) return fail(500, 'save', 'تعذّر حفظ الجواب.');
  console.log('ask ok'); // no question, answer or user in the logs
  return reply(200, ((await ins.json()) as unknown[])[0]);
}

// Any unexpected failure still answers in the app's shape, so the farmer sees a clear message, not "no connection".
Deno.serve(async (req) => {
  const t0 = Date.now();
  try {
    const res = await handle(req);
    if (res.status >= 500) console.error('ask: failed', res.status, Date.now() - t0, 'ms');
    return res;
  } catch (e) {
    console.error('ask: crashed', (e as Error).name, (e as Error).message, Date.now() - t0, 'ms');
    return fail(500, 'server', 'حدث خطأ في الخادم. حاول بعد قليل.');
  }
});
