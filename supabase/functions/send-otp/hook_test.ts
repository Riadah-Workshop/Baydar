// End-to-end check of the hook with fake WhatsApp and SMS servers:
//   deno test --allow-net --allow-env --allow-run --allow-read supabase/functions/send-otp/hook_test.ts
import { Webhook } from 'npm:standardwebhooks@1.0.0';
import { assertEquals } from 'jsr:@std/assert@1';

const SECRET_RAW = btoa('baydar-test-secret-0123456789abcdef');
const SECRET = `v1,whsec_${SECRET_RAW}`;
const HOOK_PORT = 8000, FAKE_PORT = 8792; // the hook listens on Deno.serve's default port
const seen: { path: string; body: any }[] = [];
let whatsappMode: 'ok' | 'error' = 'ok';
let channelFromDb: 'whatsapp' | 'sms' = 'whatsapp';

const fake = Deno.serve({ port: FAKE_PORT, onListen() {} }, async (req) => {
  const path = new URL(req.url).pathname;
  const body = await req.json().catch(() => null);
  seen.push({ path, body });
  if (path === '/rest/v1/rpc/otp_next_channel') return Response.json(channelFromDb);
  if (path.endsWith('/messages') && path.startsWith('/v23.0/')) {
    return whatsappMode === 'ok'
      ? Response.json({ messaging_product: 'whatsapp', messages: [{ id: 'wamid.TEST' }] })
      : Response.json({ error: { code: 132001, message: 'Template does not exist' } }, { status: 400 });
  }
  if (path === '/sms/3/messages') return Response.json({ bulkId: 'b', messages: [{ messageId: 'm', status: { groupName: 'PENDING' } }] });
  return new Response('nope', { status: 404 });
});

const hook = new Deno.Command(Deno.execPath(), {
  args: ['run', '--allow-net', '--allow-env', new URL('./index.ts', import.meta.url).pathname],
  env: {
    SEND_SMS_HOOK_SECRET: SECRET, OTP_HASH_SALT: 'salt', NO_PROXY: '127.0.0.1,localhost',
    SUPABASE_URL: `http://127.0.0.1:${FAKE_PORT}`, SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    WHATSAPP_TOKEN: 'wa-token', WHATSAPP_PHONE_NUMBER_ID: '1234567890', WHATSAPP_API_BASE: `http://127.0.0.1:${FAKE_PORT}`,
    INFOBIP_BASE_URL: `http://127.0.0.1:${FAKE_PORT}`, INFOBIP_API_KEY: 'ib-key',
  },
  stdout: 'piped', stderr: 'piped',
}).spawn();

async function call(body: unknown, sign = true) {
  const payload = JSON.stringify(body);
  const id = `msg_${crypto.randomUUID()}`, ts = new Date();
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (sign) {
    headers['webhook-id'] = id;
    headers['webhook-timestamp'] = String(Math.floor(ts.getTime() / 1000));
    headers['webhook-signature'] = new Webhook(SECRET_RAW).sign(id, ts, payload);
  }
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`http://127.0.0.1:${HOOK_PORT}/`, { method: 'POST', headers, body: payload }); return { status: r.status, body: await r.json() }; }
    catch { await new Promise((ok) => setTimeout(ok, 200)); }
  }
  throw new Error('hook did not start');
}
const event = { user: { id: 'u1', phone: '963911111111' }, sms: { otp: '482913' } };

Deno.test('sends the code by WhatsApp with the approved template', async () => {
  seen.length = 0; whatsappMode = 'ok'; channelFromDb = 'whatsapp';
  const r = await call(event);
  assertEquals(r.status, 200);
  const wa = seen.find((s) => s.path === '/v23.0/1234567890/messages')!;
  assertEquals(wa.body.to, '963911111111');
  assertEquals(wa.body.template.name, 'baydar_code');
  assertEquals(wa.body.template.language.code, 'ar');
  assertEquals(wa.body.template.components[0].parameters[0].text, '482913');
  assertEquals(wa.body.template.components[1].sub_type, 'url');
  assertEquals(seen.some((s) => s.path === '/sms/3/messages'), false);
  const rpc = seen.find((s) => s.path === '/rest/v1/rpc/otp_next_channel')!;
  assertEquals(rpc.body.p_phone_hash.length, 64); // only a hash reaches the database
});

Deno.test('falls back to SMS when WhatsApp refuses', async () => {
  seen.length = 0; whatsappMode = 'error'; channelFromDb = 'whatsapp';
  const r = await call(event);
  assertEquals(r.status, 200);
  const sms = seen.find((s) => s.path === '/sms/3/messages')!;
  assertEquals(sms.body.messages[0].destinations[0].to, '963911111111');
  assertEquals(sms.body.messages[0].content.text.includes('482913'), true);
});

Deno.test('a quick resend goes by SMS first', async () => {
  seen.length = 0; whatsappMode = 'ok'; channelFromDb = 'sms';
  const r = await call(event);
  assertEquals(r.status, 200);
  const paths = seen.map((s) => s.path).filter((p) => p !== '/rest/v1/rpc/otp_next_channel');
  assertEquals(paths, ['/sms/3/messages']);
});

Deno.test('rejects calls without a valid signature', async () => {
  seen.length = 0;
  const r = await call(event, false);
  assertEquals(r.status, 401);
  assertEquals(seen.length, 0);
});

Deno.test({ name: 'stop servers', sanitizeOps: false, sanitizeResources: false, fn: async () => {
  hook.kill(); await hook.status; await hook.stdout.cancel(); await hook.stderr.cancel(); await fake.shutdown();
} });
