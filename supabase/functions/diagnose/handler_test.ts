// The whole diagnose function with the database, Storage and the model faked: the stored-photo path and the older inline path.
// Run: deno test --allow-env supabase/functions/diagnose/handler_test.ts
import { assert, assertEquals } from 'jsr:@std/assert@1';

const ME = '00000000-0000-4000-8000-0000000000d1';
const PHOTO = `${ME}/7a1c2b3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d.jpg`;
const jpg = new Uint8Array(50_000).map((_, i) => (i * 13) & 255);
jpg.set([0xff, 0xd8, 0xff], 0);

Deno.env.set('SUPABASE_URL', 'https://db.test');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'eyJold.service.key');
Deno.env.set('SUPABASE_SECRET_KEYS', JSON.stringify({ default: 'sb_secret_test' }));
Deno.env.set('ANTHROPIC_API_KEY', 'model-key');

type Call = { url: string; method: string; body?: unknown; headers: Headers };
let calls: Call[] = [];
let quota = 5;
let stored = true;
let profileStatus = 200;
let modelAnswer: (() => Response) | null = null;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input), method = init?.method ?? 'GET';
  calls.push({ url, method, body: init?.body, headers: new Headers(init?.headers) });
  if (url.endsWith('/auth/v1/user')) return Response.json({ id: ME });
  if (url.includes('/rest/v1/profiles')) {
    return profileStatus === 200 ? Response.json([{ suspended: false, governorate: 'درعا' }]) : Response.json({ code: 'PGRST301', message: 'Expected 3 parts in JWT; got 1' }, { status: profileStatus });
  }
  if (url.endsWith('/rpc/diagnosis_quota_left')) return Response.json(quota);
  if (url.includes('/rest/v1/lands?')) {
    return Response.json(url.includes(`owner_id=eq.${ME}`) && url.includes('id=eq.11111111-2222-4333-8444-555555555555')
      ? [{ area_dunam: 40, irrigation: 'rainfed', soil_ph: 7.8, soil_ec: 2.1, organic_matter: 1.2, texture: 'clay', previous_crops: ['wheat'] }] : []);
  }
  if (url.includes('/storage/v1/object/diagnosis-photos/') && method === 'GET') return stored ? new Response(jpg) : new Response('not found', { status: 400 });
  if (url.includes('/storage/v1/object/diagnosis-photos/') && method === 'POST') return Response.json({ Key: 'x' });
  if (url.includes('api.anthropic.com')) {
    if (modelAnswer) return modelAnswer();
    return Response.json({ content: [{ type: 'tool_use', name: 'diagnosis', input: { usable: true, causes: [{ name: 'البياض الدقيقي', likelihood: 60, why: 'غبار أبيض' }], first_steps: ['أزل الأوراق'], prevent: [], urgent: false, report_to_authorities: false, expert: null, summary: 'فطر' } }] });
  }
  if (url.endsWith('/rest/v1/diagnoses')) return Response.json([{ ...JSON.parse(init!.body as string) }], { status: 201 });
  return new Response('unexpected ' + url, { status: 500 });
}) as typeof fetch;

let handler: (req: Request) => Promise<Response> = () => Promise.reject(new Error('not served'));
(Deno as unknown as { serve: (h: typeof handler) => void }).serve = (h) => { handler = h; };
await import('./index.ts');

const post = (body: unknown) => handler(new Request('https://fn.test/diagnose', {
  method: 'POST', headers: { Authorization: 'Bearer user-token', 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}));
const reset = () => { calls = []; quota = 5; stored = true; profileStatus = 200; modelAnswer = null; };

Deno.test('a photo stored by the app: read back, sent to the model as base64, kept under the same name', async () => {
  reset();
  const r = await post({ subject: 'plant', label: 'القمح', photo_path: PHOTO });
  assertEquals(r.status, 200);
  const row = await r.json();
  assertEquals(row.photo_path, PHOTO);
  assertEquals(row.result.causes[0].name, 'البياض الدقيقي');
  const model = calls.find((c) => c.url.includes('anthropic'))!;
  const sent = JSON.parse(model.body as string);
  assert(sent.messages[0].content[0].source.data.startsWith('/9j/'), 'the stored photo reached the model');
  assert(!calls.some((c) => c.method === 'POST' && c.url.includes('/storage/')), 'not uploaded a second time');
  assertEquals(r.headers.get('Access-Control-Allow-Origin'), '*');
});

Deno.test('someone else\'s photo is refused before any cost', async () => {
  reset();
  const r = await post({ subject: 'plant', photo_path: `00000000-0000-4000-8000-0000000000d2/7a1c2b3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d.jpg` });
  assertEquals(r.status, 403);
  assert(!calls.some((c) => c.url.includes('anthropic') || c.url.includes('/storage/')));
});

Deno.test('a photo that did not arrive in Storage gets a clear message', async () => {
  reset(); stored = false;
  const r = await post({ subject: 'animal', photo_path: PHOTO });
  assertEquals(r.status, 400);
  assertEquals((await r.json()).error.code, 'invalid');
  assert(!calls.some((c) => c.url.includes('anthropic')));
});

Deno.test('older app builds still send the photo itself', async () => {
  reset();
  let s = ''; for (const b of jpg) s += String.fromCharCode(b);
  const r = await post({ subject: 'plant', image: btoa(s) });
  assertEquals(r.status, 200);
  assert((await r.json()).photo_path.startsWith(`${ME}/`));
  assert(calls.some((c) => c.method === 'POST' && c.url.includes('/storage/')), 'kept in the owner folder');
});

Deno.test('the daily limit answers before the photo is read', async () => {
  reset(); quota = 0;
  const r = await post({ subject: 'plant', photo_path: PHOTO });
  assertEquals(r.status, 429);
  assert(!calls.some((c) => c.url.includes('/storage/') || c.url.includes('anthropic')));
});

Deno.test('the browser check before the request allows every header supabase-js may send', async () => {
  const r = await handler(new Request('https://fn.test/diagnose', { method: 'OPTIONS' }));
  const allowed = r.headers.get('Access-Control-Allow-Headers') ?? '';
  for (const h of ['authorization', 'apikey', 'content-type', 'x-client-info', 'x-retry-count', 'traceparent']) assert(allowed.includes(h), h);
});

Deno.test('acts as the server with the new secret key in apikey only, never as a Bearer token', async () => {
  reset();
  await post({ subject: 'plant', photo_path: PHOTO });
  const own = calls.filter((c) => c.url.startsWith('https://db.test') && !c.url.endsWith('/auth/v1/user'));
  assert(own.length >= 4);
  for (const c of own) {
    assertEquals(c.headers.get('apikey'), 'sb_secret_test', c.url);
    assertEquals(c.headers.get('Authorization'), null, c.url);
  }
  const who = calls.find((c) => c.url.endsWith('/auth/v1/user'))!;
  assertEquals(who.headers.get('Authorization'), 'Bearer user-token', 'the user is checked with their own token');
});

Deno.test('a failed step is named in the message instead of "no permission"', async () => {
  reset(); profileStatus = 401;
  const r = await post({ subject: 'plant', photo_path: PHOTO });
  assertEquals(r.status, 500);
  const msg = (await r.json()).error.message as string;
  assert(msg.includes('(profile 401)'), msg);
  assert(!calls.some((c) => c.url.includes('anthropic')));
});

Deno.test('a failed model answer says why: wrong key, empty balance, wrong model name', async () => {
  for (const [status, type, message, code] of [
    [401, 'authentication_error', 'invalid x-api-key', '(model 401 authentication)'],
    [400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.', '(model 400 credit)'],
    [404, 'not_found_error', 'model: claude-x', '(model 404 not_found)'],
  ] as const) {
    reset(); modelAnswer = () => Response.json({ type: 'error', error: { type, message } }, { status });
    const r = await post({ subject: 'plant', photo_path: PHOTO });
    assertEquals(r.status, 502);
    const msg = (await r.json()).error.message as string;
    assert(msg.includes(code), msg);
  }
});

Deno.test('a photo from one of the farmer\'s lands sends that land to the model', async () => {
  reset();
  const r = await post({ subject: 'plant', photo_path: PHOTO, land_id: '11111111-2222-4333-8444-555555555555' });
  assertEquals(r.status, 200);
  const land = calls.find((c) => c.url.includes('/rest/v1/lands?'))!;
  assert(land.url.includes(`owner_id=eq.${ME}`), 'only the farmer\'s own land');
  const sent = JSON.parse(calls.find((c) => c.url.includes('anthropic'))!.body as string);
  const text = sent.messages[0].content[1].text as string;
  assert(text.includes('المساحة 40 دونم') && text.includes('pH 7.8'), text);
  assert((await r.json()).result.land_uses !== undefined);
});

Deno.test('an animal photo does not look up a land', async () => {
  reset();
  await post({ subject: 'animal', photo_path: PHOTO, land_id: '11111111-2222-4333-8444-555555555555' });
  assert(!calls.some((c) => c.url.includes('/rest/v1/lands?')));
});
