// The whole confirm-contact function with Supabase Auth and the database faked.
// Run: deno test --allow-env supabase/functions/confirm-contact/handler_test.ts
import { assert, assertEquals } from 'jsr:@std/assert@1';

const ME = '00000000-0000-4000-8000-0000000000c1';
Deno.env.set('SUPABASE_URL', 'https://db.test');
Deno.env.set('SUPABASE_SECRET_KEYS', JSON.stringify({ default: 'sb_secret_test' }));

type Call = { url: string; method: string; body?: string; headers: Headers };
let calls: Call[] = [];
let me: { id: string; email: string | null; phone: string | null } = { id: ME, email: 'farmer@example.com', phone: null };
let verifyStatus = 200;
let verifiedUser = ME;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input), method = init?.method ?? 'GET';
  calls.push({ url, method, body: init?.body as string | undefined, headers: new Headers(init?.headers) });
  if (url.endsWith('/auth/v1/user')) return Response.json(me);
  if (url.endsWith('/auth/v1/verify')) {
    if (verifyStatus !== 200) return Response.json({ code: 'otp_expired', msg: 'Token has expired or is invalid' }, { status: verifyStatus });
    return Response.json({ access_token: 'extra-session', refresh_token: 'r', user: { id: verifiedUser } });
  }
  if (url.includes('/auth/v1/logout')) return new Response(null, { status: 204 });
  if (url.includes('/rest/v1/profiles') && method === 'PATCH') return new Response(null, { status: 204 });
  return new Response('unexpected ' + url, { status: 500 });
}) as typeof fetch;

let handler: (req: Request) => Promise<Response> = () => Promise.reject(new Error('not served'));
(Deno as unknown as { serve: (h: typeof handler) => void }).serve = (h) => { handler = h; };
await import('./index.ts');

const post = (body: unknown) => handler(new Request('https://fn.test/confirm-contact', {
  method: 'POST', headers: { Authorization: 'Bearer user-token', 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.9' }, body: JSON.stringify(body),
}));
const reset = () => { calls = []; me = { id: ME, email: 'farmer@example.com', phone: null }; verifyStatus = 200; verifiedUser = ME; };

Deno.test('a right email code: checked with Auth, the extra session ended, the profile marked', async () => {
  reset();
  const r = await post({ kind: 'email', code: '123 456' });
  assertEquals(r.status, 200);
  assertEquals(await r.json(), { verified: true, kind: 'email' });
  const verify = calls.find((c) => c.url.endsWith('/auth/v1/verify'))!;
  assertEquals(JSON.parse(verify.body!), { type: 'email', email: 'farmer@example.com', token: '123456' });
  assertEquals(verify.headers.get('apikey'), 'sb_secret_test');
  assertEquals(verify.headers.get('Authorization'), null, 'the secret key is never sent as a Bearer token');
  assertEquals(verify.headers.get('X-Forwarded-For'), '203.0.113.9');
  const logout = calls.find((c) => c.url.includes('/logout'))!;
  assertEquals(logout.headers.get('Authorization'), 'Bearer extra-session');
  const patch = calls.find((c) => c.method === 'PATCH')!;
  assert(patch.url.endsWith(`/rest/v1/profiles?id=eq.${ME}`));
  assert('email_verified_at' in JSON.parse(patch.body!));
  assertEquals(r.headers.get('Access-Control-Allow-Origin'), '*');
});

Deno.test('a phone code goes to Auth as an SMS code', async () => {
  reset();
  me = { id: ME, email: null, phone: '963977000111' };
  const r = await post({ kind: 'phone', code: '654321' });
  assertEquals(r.status, 200);
  assertEquals(JSON.parse(calls.find((c) => c.url.endsWith('/verify'))!.body!), { type: 'sms', phone: '963977000111', token: '654321' });
  assert('phone_verified_at' in JSON.parse(calls.find((c) => c.method === 'PATCH')!.body!));
});

Deno.test('a wrong or old code: clear message, nothing marked', async () => {
  reset();
  verifyStatus = 403;
  const r = await post({ kind: 'email', code: '000000' });
  assertEquals(r.status, 400);
  assertEquals((await r.json()).error.code, 'bad_otp');
  assert(!calls.some((c) => c.method === 'PATCH'));
});

Deno.test('too many tries', async () => {
  reset();
  verifyStatus = 429;
  const r = await post({ kind: 'email', code: '000000' });
  assertEquals(r.status, 429);
  assertEquals((await r.json()).error.code, 'rate_limited');
});

Deno.test('no phone on the account: asked to add one, Auth not called', async () => {
  reset();
  const r = await post({ kind: 'phone', code: '123456' });
  assertEquals(r.status, 400);
  assertEquals((await r.json()).error.code, 'no_phone');
  assert(!calls.some((c) => c.url.endsWith('/verify')));
});

Deno.test('bad input is refused before any call', async () => {
  reset();
  for (const body of [{ kind: 'email', code: '12' }, { kind: 'fax', code: '123456' }, { code: '123456' }]) {
    assertEquals((await post(body)).status, 400);
  }
  assertEquals(calls.length, 0);
});

Deno.test('a code that opened someone else\'s session marks nothing', async () => {
  reset();
  verifiedUser = '00000000-0000-4000-8000-0000000000c2';
  const r = await post({ kind: 'email', code: '123456' });
  assertEquals(r.status, 403);
  assert(!calls.some((c) => c.method === 'PATCH'));
  assert(calls.some((c) => c.url.includes('/logout')), 'the extra session is still ended');
});
