// Photo diagnosis for signed-in farmers. Deploy: npx supabase functions deploy diagnose
// Secrets: ANTHROPIC_API_KEY (required), DIAGNOSIS_MODEL (optional). Daily limit: app_settings.diagnoses_per_day.
// The app uploads the photo to the owner's private folder first and sends only its name (photo_path);
// older app builds send the photo itself (image), which still works.
import { askModel, invalid, ownPhoto, photoProblem, toBase64, type DiagnoseRequest } from './core.ts';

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

type Body = Omit<DiagnoseRequest, 'image'> & { image?: string; photo_path?: string | null; land_id?: string | null; animal_id?: string | null; house_id?: string | null };

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail(405, 'method', 'POST only');
  // Read the whole request before anything else: an answer sent while the phone is still uploading can be lost on the way back.
  let body: Body;
  try { body = await req.json(); } catch { return fail(400, 'invalid', 'الطلب غير صحيح.'); }

  const url = env('SUPABASE_URL'), service = env('SUPABASE_SERVICE_ROLE_KEY'), key = env('ANTHROPIC_API_KEY');
  if (!key) return fail(503, 'not_configured', 'خدمة التشخيص غير مفعّلة بعد.');
  const admin = { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' };

  // who is asking (the platform already checked the token is valid)
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: service, Authorization: `Bearer ${jwt}` } });
  if (!who.ok) return fail(401, 'no_session', 'انتهت الجلسة. سجّل الدخول مرة أخرى.');
  const userId = ((await who.json()) as { id?: string }).id;
  if (!userId) return fail(401, 'no_session', 'انتهت الجلسة. سجّل الدخول مرة أخرى.');

  const pr = await fetch(`${url}/rest/v1/profiles?id=eq.${userId}&select=suspended,governorate`, { headers: admin });
  const profile = ((await pr.json()) as { suspended?: boolean; governorate?: string | null }[])[0];
  if (!profile || profile.suspended) return fail(403, 'forbidden', 'لا تملك صلاحية لهذا الإجراء.');

  const bad = invalid(body);
  if (bad) return fail(400, 'invalid', bad);
  const stored = typeof body.photo_path === 'string' ? body.photo_path : null;
  if (stored && !ownPhoto(stored, userId)) return fail(403, 'forbidden', 'لا تملك صلاحية لهذا الإجراء.');

  const q = await fetch(`${url}/rest/v1/rpc/diagnosis_quota_left`, { method: 'POST', headers: admin, body: JSON.stringify({ p_user: userId }) });
  if ((await q.json()) <= 0) return fail(429, 'quota', 'وصلت إلى حد الصور اليومي. حاول غداً، أو اطلب مختصاً من «طلباتي».');

  // the photo: read back from the owner's folder, or as sent by an older app
  let image: string;
  if (stored) {
    const got = await fetch(`${url}/storage/v1/object/diagnosis-photos/${stored}`, { headers: { apikey: service, Authorization: `Bearer ${service}` } });
    if (!got.ok) return fail(400, 'invalid', 'لم تصل الصورة. حاول مرة أخرى.');
    const bytes = new Uint8Array(await got.arrayBuffer());
    const problem = photoProblem(bytes);
    if (problem) return fail(400, 'invalid', problem);
    image = toBase64(bytes);
  } else {
    image = body.image as string;
  }

  let answer;
  try {
    answer = await askModel({ subject: body.subject, label: body.label, note: body.note, image, governorate: profile.governorate ?? null }, { apiKey: key, model: env('DIAGNOSIS_MODEL') || undefined });
  } catch (e) {
    console.error('diagnose: model failed', (e as Error).message);
    return fail(502, 'model', 'تعذّر التشخيص الآن. حاول بعد قليل.');
  }

  // keep the photo privately in the owner's folder (already there when the app uploaded it), then the answer
  let photoPath: string | null = stored;
  if (!stored) {
    const path = `${userId}/${crypto.randomUUID()}.jpg`;
    const bin = atob(image);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const up = await fetch(`${url}/storage/v1/object/diagnosis-photos/${path}`, { method: 'POST', headers: { ...admin, 'Content-Type': 'image/jpeg' }, body: bytes });
    photoPath = up.ok ? path : null;
  }
  const row = {
    id: crypto.randomUUID(), owner_id: userId, subject: body.subject, label: body.label ?? null, note: body.note ?? null,
    land_id: body.land_id ?? null, animal_id: body.animal_id ?? null, house_id: body.house_id ?? null,
    photo_path: photoPath, result: answer.result, model: answer.model,
  };
  const ins = await fetch(`${url}/rest/v1/diagnoses`, { method: 'POST', headers: { ...admin, Prefer: 'return=representation' }, body: JSON.stringify(row) });
  if (!ins.ok) {
    // a field, animal or house id that is not the user's own fails here (the trigger checks it)
    console.error('diagnose: save failed', ins.status);
    return fail(400, 'invalid', 'تعذّر حفظ التشخيص.');
  }
  console.log('diagnose ok', body.subject, stored ? 'stored' : 'inline'); // no photo, note or user id in the logs
  return reply(200, ((await ins.json()) as unknown[])[0]);
}

// Any unexpected failure still answers in the app's shape, so the farmer sees a clear message, not "no connection".
Deno.serve(async (req) => {
  const t0 = Date.now();
  try {
    const res = await handle(req);
    if (res.status >= 500) console.error('diagnose: failed', res.status, Date.now() - t0, 'ms');
    return res;
  } catch (e) {
    console.error('diagnose: crashed', (e as Error).name, (e as Error).message, Date.now() - t0, 'ms');
    return fail(500, 'server', 'حدث خطأ في الخادم. حاول بعد قليل.');
  }
});
