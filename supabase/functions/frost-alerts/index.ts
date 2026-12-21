// Daily frost alert. Deploy: npx supabase functions deploy frost-alerts --no-verify-jwt
// Then schedule it (README): Integrations → Cron → every day 15:00 UTC (18:00 Syria) → this URL with header x-cron-secret.
import { serverKey } from '../_shared/keys.ts';
import { runFrost } from './core.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

function same(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

Deno.serve(async (req) => {
  const secret = env('FROST_CRON_SECRET');
  if (req.method !== 'POST' || !secret || !same(req.headers.get('x-cron-secret') ?? '', secret)) {
    return new Response('forbidden', { status: 403 });
  }
  try {
    const result = await runFrost({
      supabaseUrl: env('SUPABASE_URL'),
      serviceKey: serverKey(),
      expoAccessToken: env('EXPO_ACCESS_TOKEN') || undefined,
      thresholdC: env('FROST_THRESHOLD_C') ? Number(env('FROST_THRESHOLD_C')) : undefined,
    });
    console.log('frost-alerts', JSON.stringify(result)); // counts only: no tokens or places
    return Response.json(result);
  } catch (e) {
    console.error('frost-alerts failed', (e as Error).message);
    return new Response('failed', { status: 500 });
  }
});
