// Photo diagnosis for signed-in farmers. Deploy: npx supabase functions deploy diagnose
// Secrets: ANTHROPIC_API_KEY (required), DIAGNOSIS_MODEL (optional). Daily limit: app_settings.diagnoses_per_day.
// The app uploads the photo to the owner's private folder first and sends only its name (photo_path);
// older app builds send the photo itself (image), which still works.
import { adminHeaders, serverKey } from '../_shared/keys.ts';
import { modelCode } from '../_shared/model.ts';
import { askModel, invalid, ownPhoto, photoProblem, toBase64, type DiagnoseRequest, type LandContext } from './core.ts';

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

  const url = env('SUPABASE_URL'), service = serverKey(), key = env('ANTHROPIC_API_KEY');
  if (!key) return fail(503, 'not_configured', 'خدمة التشخيص غير مفعّلة بعد.');
  if (!service) return fail(503, 'not_configured', 'خدمة التشخيص غير مفعّلة بعد. (key)');
  const admin = adminHeaders(service);
  // each failed step says which one in brackets, so a farmer's screenshot tells us where it stopped
  const broke = (step: string, status: number) => {
    console.error('diagnose: step failed', step, status);
    return fail(500, 'server', `تعذّر التشخيص الآن. حاول بعد قليل. (${step} ${status})`);
  };

  // who is asking (the platform already checked the token is valid)
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: service, Authorization: `Bearer ${jwt}` } });
  if (!who.ok) return fail(401, 'no_session', 'انتهت الجلسة. سجّل الدخول مرة أخرى.');
  const userId = ((await who.json()) as { id?: string }).id;
  if (!userId) return fail(401, 'no_session', 'انتهت الجلسة. سجّل الدخول مرة أخرى.');

  const pr = await fetch(`${url}/rest/v1/profiles?id=eq.${userId}&select=suspended,governorate`, { headers: admin });
  if (!pr.ok) return broke('profile', pr.status);
  const profile = ((await pr.json()) as { suspended?: boolean; governorate?: string | null }[])[0];
  if (!profile) return fail(403, 'forbidden', 'لم نجد حسابك. سجّل الخروج ثم الدخول مرة أخرى.');
  if (profile.suspended) return fail(403, 'forbidden', 'حسابك موقوف. تواصل مع إدارة بيدر.');

  const bad = invalid(body);
  if (bad) return fail(400, 'invalid', bad);
  const stored = typeof body.photo_path === 'string' ? body.photo_path : null;
  if (stored && !ownPhoto(stored, userId)) return fail(403, 'forbidden', 'الصورة ليست من حسابك. صوّرها من جديد.');

  const q = await fetch(`${url}/rest/v1/rpc/diagnosis_quota_left`, { method: 'POST', headers: admin, body: JSON.stringify({ p_user: userId }) });
  if (!q.ok) return broke('quota', q.status);
  if ((await q.json()) <= 0) return fail(429, 'quota', 'وصلت إلى حد الصور اليومي. حاول غداً، أو اطلب مختصاً من «طلباتي».');

  // the photo: read back from the owner's folder, or as sent by an older app
  let image: string;
  if (stored) {
    const got = await fetch(`${url}/storage/v1/object/diagnosis-photos/${stored}`, { headers: adminHeaders(service, false) });
    if (!got.ok) {
      console.error('diagnose: step failed', 'photo', got.status);
      return fail(400, 'invalid', `لم تصل الصورة. حاول مرة أخرى. (photo ${got.status})`);
    }
    const bytes = new Uint8Array(await got.arrayBuffer());
    const problem = photoProblem(bytes);
    if (problem) return fail(400, 'invalid', problem);
    image = toBase64(bytes);
  } else {
    image = body.image as string;
  }

  // the field the photo comes from (the farmer's own only), so the advice fits the land
  let land: LandContext | null = null;
  if (body.subject === 'plant' && typeof body.land_id === 'string' && /^[0-9a-f-]{36}$/i.test(body.land_id)) {
    const lr = await fetch(`${url}/rest/v1/lands?id=eq.${body.land_id}&owner_id=eq.${userId}&select=area_dunam,irrigation,soil_ph,soil_ec,organic_matter,texture,previous_crops`, { headers: admin });
    if (lr.ok) land = ((await lr.json()) as LandContext[])[0] ?? null;
  }

  let answer;
  try {
    answer = await askModel({ subject: body.subject, label: body.label, note: body.note, image, governorate: profile.governorate ?? null, land }, { apiKey: key, model: env('DIAGNOSIS_MODEL') || undefined });
  } catch (e) {
    const code = modelCode(e);
    console.error('diagnose: model failed', code, (e as Error).message);
    return fail(502, 'model', `تعذّر التشخيص الآن. حاول بعد قليل. (model ${code})`);
  }

  // keep the photo privately in the owner's folder (already there when the app uploaded it), then the answer
  let photoPath: string | null = stored;
  if (!stored) {
    const path = `${userId}/${crypto.randomUUID()}.jpg`;
    const bin = atob(image);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const up = await fetch(`${url}/storage/v1/object/diagnosis-photos/${path}`, { method: 'POST', headers: { ...adminHeaders(service, false), 'Content-Type': 'image/jpeg' }, body: bytes });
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
    console.error('diagnose: step failed', 'save', ins.status);
    return fail(ins.status === 403 || ins.status === 400 ? 400 : 500, 'invalid', `تعذّر حفظ التشخيص. (save ${ins.status})`);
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
