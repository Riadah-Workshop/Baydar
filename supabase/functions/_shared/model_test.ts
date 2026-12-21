import { assertEquals } from 'jsr:@std/assert@1';
import { modelCode, modelError, postMessages } from './model.ts';

const answer = (status: number, type: string, message: string) => Response.json({ type: 'error', error: { type, message } }, { status });

Deno.test('a failed answer names its cause in a short code', async () => {
  assertEquals((await modelError(answer(401, 'authentication_error', 'invalid x-api-key'))).code, '401 authentication');
  assertEquals((await modelError(answer(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.'))).code, '400 credit');
  assertEquals((await modelError(answer(404, 'not_found_error', 'model: claude-x'))).code, '404 not_found');
  assertEquals((await modelError(new Response('<html>', { status: 502 }))).code, '502');
  assertEquals(modelCode(await modelError(answer(529, 'overloaded_error', 'Overloaded'))), '529 overloaded');
  assertEquals(modelCode(new DOMException('The signal has been aborted', 'TimeoutError')), 'timeout');
  assertEquals(modelCode(new TypeError('error sending request')), 'network');
});

Deno.test('a busy service is tried once more; anything else is not', async () => {
  let n = 0;
  const busyThenOk = (() => Promise.resolve(++n === 1 ? answer(529, 'overloaded_error', 'Overloaded') : Response.json({ ok: true }))) as typeof fetch;
  const r = await postMessages('https://model.test/v1/messages', { headers: {}, body: '{}', timeoutMs: 1000 }, busyThenOk, 1);
  assertEquals([r.status, n], [200, 2]);
  n = 0;
  const wrongKey = (() => Promise.resolve((++n, answer(401, 'authentication_error', 'invalid x-api-key')))) as typeof fetch;
  const w = await postMessages('https://model.test/v1/messages', { headers: {}, body: '{}', timeoutMs: 1000 }, wrongKey, 1);
  assertEquals([w.status, n], [401, 1]);
  await w.body?.cancel();
});
