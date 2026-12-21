import { assertEquals } from 'jsr:@std/assert@1';
import { adminHeaders, serverKey } from './keys.ts';

Deno.test('uses the new secret key when the project has one, else the older service_role key', () => {
  const env = (vars: Record<string, string>) => (k: string) => vars[k];
  assertEquals(serverKey(env({ SUPABASE_SECRET_KEYS: '{"default":"sb_secret_new"}', SUPABASE_SERVICE_ROLE_KEY: 'eyJold' })), 'sb_secret_new');
  assertEquals(serverKey(env({ SUPABASE_SECRET_KEYS: '{"functions":"sb_secret_named"}' })), 'sb_secret_named');
  assertEquals(serverKey(env({ SUPABASE_SECRET_KEYS: 'not json', SUPABASE_SERVICE_ROLE_KEY: 'eyJold' })), 'eyJold');
  assertEquals(serverKey(env({ SUPABASE_SERVICE_ROLE_KEY: 'eyJold' })), 'eyJold');
  assertEquals(serverKey(env({})), '');
});

Deno.test('a new key goes in apikey only; the older JWT key also as the Bearer token', () => {
  assertEquals(adminHeaders('sb_secret_new'), { apikey: 'sb_secret_new', 'Content-Type': 'application/json' });
  assertEquals(adminHeaders('eyJold', false), { apikey: 'eyJold', Authorization: 'Bearer eyJold' });
});
