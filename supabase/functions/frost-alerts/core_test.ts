import { assert, assertEquals } from 'jsr:@std/assert@1';
import { frostMessage, groupPoints, runFrost, tonightMin } from './core.ts';

const met = (temps: [string, number][]) => ({ properties: { timeseries: temps.map(([time, t]) => ({ time, data: { instant: { details: { air_temperature: t } } } })) } });
const now = new Date('2026-12-14T15:00:00Z'); // 18:00 in Syria

Deno.test('tonight window ends at 09:00 Syria time', () => {
  const m = met([['2026-12-14T18:00:00Z', 3], ['2026-12-15T03:00:00Z', -2], ['2026-12-15T09:00:00Z', -6]]);
  assertEquals(tonightMin(m, now), -2); // the -6 at noon tomorrow is outside the night
  assertEquals(tonightMin({}, now), null);
});

Deno.test('fields close together share one forecast; no location uses the governorate centre', () => {
  const pts = groupPoints([
    { user_id: 'a', token: 'T1', place: 'السهل', latitude: 34.71, longitude: 36.72, governorate: 'حمص' },
    { user_id: 'b', token: 'T2', place: 'الكرم', latitude: 34.69, longitude: 36.68, governorate: 'حمص' },
    { user_id: 'c', token: 'T3', place: null, latitude: null, longitude: null, governorate: 'حماة' },
    { user_id: 'd', token: 'T4', place: null, latitude: null, longitude: null, governorate: 'مكان غير معروف' },
    { user_id: 'e', token: 'T5', place: null, latitude: null, longitude: null, governorate: 'إربد', country: 'JO' },
    { user_id: 'f', token: 'T6', place: null, latitude: null, longitude: null, governorate: 'إربد', country: 'SY' }, // no such governorate in Syria
  ]);
  assertEquals(pts.length, 3);
  assertEquals(pts[0].recipients.length, 2);
  assertEquals(pts[1].recipients[0].place, 'محافظة حماة');
  assertEquals(pts[2].lat, 32.6); // Irbid, Jordan
});

Deno.test('message wording', () => {
  assert(frostMessage(-1.6, 'السهل').title.startsWith('صقيع الليلة: -2°'));
  assert(frostMessage(0.8, 'السهل').title.startsWith('خطر صقيع'));
});

Deno.test('sends one alert per phone for its coldest place, and forgets uninstalled phones', async () => {
  const calls: { url: string; body?: string; method?: string }[] = [];
  const fake = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, body: init?.body as string | undefined, method: init?.method });
    if (url.endsWith('/rpc/frost_targets')) {
      return Response.json([
        { user_id: 'a', token: 'ExponentPushToken[cold]', place: 'السهل', latitude: 34.7, longitude: 36.7, governorate: 'حمص' },
        { user_id: 'a', token: 'ExponentPushToken[cold]', place: 'الجبل', latitude: 33.0, longitude: 36.5, governorate: 'السويداء' },
        { user_id: 'b', token: 'ExponentPushToken[gone]', place: 'الجبل', latitude: 33.0, longitude: 36.5, governorate: 'السويداء' },
        { user_id: 'c', token: 'ExponentPushToken[warm]', place: 'الساحل', latitude: 35.5, longitude: 35.8, governorate: 'اللاذقية' },
      ]);
    }
    if (url.includes('locationforecast')) {
      const lat = Number(new URL(url).searchParams.get('lat'));
      const t = lat === 34.7 ? 0.5 : lat === 33 ? -3 : 9;
      return Response.json(met([['2026-12-15T02:00:00Z', t]]));
    }
    if (url.includes('/push/send')) {
      const sent = JSON.parse(init!.body as string) as { to: string }[];
      return Response.json({ data: sent.map((m) => (m.to.includes('gone') ? { status: 'error', details: { error: 'DeviceNotRegistered' } } : { status: 'ok' })) });
    }
    if (url.includes('/push_tokens')) return new Response(null, { status: 204 });
    return new Response('?', { status: 404 });
  }) as typeof fetch;

  const r = await runFrost({ supabaseUrl: 'https://x.supabase.co', serviceKey: 'k' }, fake, now);
  assertEquals(r, { points: 3, checked: 3, sent: 2, removed: 1 });
  const push = JSON.parse(calls.find((c) => c.url.includes('/push/send'))!.body!) as { to: string; title: string; body: string }[];
  const cold = push.find((m) => m.to.includes('cold'))!;
  assert(cold.title.includes('-3°') && cold.body.includes('الجبل'), 'coldest place chosen');
  assert(!push.some((m) => m.to.includes('warm')), 'no alert where it is warm');
  assert(calls.some((c) => c.method === 'DELETE' && c.url.includes('gone')), 'uninstalled phone removed');
});
