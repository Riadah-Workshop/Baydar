// Frost alerts: once each afternoon, warn farmers whose field (or governorate) may freeze tonight.
// Pure logic with an injected fetch, so it can be tested without the network.

export type Target = { user_id: string; token: string; place: string | null; latitude: number | null; longitude: number | null; governorate: string | null; country?: string | null };
export type FrostEnv = {
  supabaseUrl: string;
  serviceKey: string;
  expoAccessToken?: string;
  thresholdC?: number; // warn at or below this (default 1 °C: ground frost starts near 2 °C air)
  metBase?: string;
  expoBase?: string;
  userAgent?: string;
};
type Fetch = typeof fetch;

import places from '../_shared/places.json' with { type: 'json' };

// Main city of each governorate, per country (the same list as the app), for users without a field location.
const CENTRES = new Map<string, [number, number]>();
for (const c of places as { code: string; regions: { name: string; lat: number; lon: number }[] }[]) {
  for (const r of c.regions) CENTRES.set(`${c.code}|${r.name}`, [r.lat, r.lon]);
}
export const centreOf = (country: string | null | undefined, governorate: string | null | undefined) =>
  governorate ? CENTRES.get(`${country ?? 'SY'}|${governorate}`) : undefined;

export type Point = { key: string; lat: number; lon: number; recipients: { token: string; place: string }[] };

/** One forecast per 0.1° square (about 10 km), however many fields share it. */
export function groupPoints(targets: Target[]): Point[] {
  const map = new Map<string, Point>();
  for (const t of targets) {
    const c = t.latitude != null && t.longitude != null ? [t.latitude, t.longitude] : centreOf(t.country, t.governorate);
    if (!c) continue;
    const lat = Math.round(c[0] * 10) / 10, lon = Math.round(c[1] * 10) / 10;
    const key = `${lat},${lon}`;
    const p = map.get(key) ?? { key, lat, lon, recipients: [] };
    p.recipients.push({ token: t.token, place: t.place ?? `محافظة ${t.governorate}` });
    map.set(key, p);
  }
  return [...map.values()];
}

/** Lowest air temperature from now until 09:00 Syria time (06:00 UTC) the next morning. */
export function tonightMin(met: unknown, now = new Date()): number | null {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + (now.getUTCHours() >= 6 ? 1 : 0), 6));
  const series = (met as { properties?: { timeseries?: { time: string; data?: { instant?: { details?: { air_temperature?: number } } } }[] } })?.properties?.timeseries ?? [];
  let min: number | null = null;
  for (const s of series) {
    const t = Date.parse(s.time);
    const v = s.data?.instant?.details?.air_temperature;
    if (t < now.getTime() - 36e5 || t > end.getTime() || typeof v !== 'number') continue;
    min = min == null ? v : Math.min(min, v);
  }
  return min;
}

export function frostMessage(minC: number, place: string) {
  const t = Math.round(minC);
  return {
    title: t <= 0 ? `صقيع الليلة: ${t}°` : `خطر صقيع الليلة: ${t}°`,
    body: `أدنى حرارة متوقعة في ${place}. غطِّ الشتول والخضار، واسقِ الأرض قبل المغيب، وأدخل الصغار من الحيوانات، وأغلق فتحات المدجنة ليلاً.`,
  };
}

const json = (r: Response) => r.json().catch(() => null);

export async function runFrost(env: FrostEnv, f: Fetch = fetch, now = new Date()) {
  const threshold = env.thresholdC ?? 1;
  const auth = { apikey: env.serviceKey, Authorization: `Bearer ${env.serviceKey}`, 'Content-Type': 'application/json' };
  const tr = await f(`${env.supabaseUrl}/rest/v1/rpc/frost_targets`, { method: 'POST', headers: auth, body: '{}' });
  if (!tr.ok) throw new Error(`frost_targets failed: ${tr.status}`);
  const points = groupPoints(((await json(tr)) ?? []) as Target[]);

  // the coldest place for each phone
  const worst = new Map<string, { min: number; place: string }>();
  let checked = 0;
  for (const p of points) {
    const r = await f(`${env.metBase ?? 'https://api.met.no'}/weatherapi/locationforecast/2.0/compact?lat=${p.lat}&lon=${p.lon}`, {
      headers: { 'User-Agent': env.userAgent ?? 'Baydar/1.0 (https://baydar.tech)' },
    });
    if (!r.ok) continue;
    checked++;
    const min = tonightMin(await json(r), now);
    if (min == null || min > threshold) continue;
    for (const x of p.recipients) {
      const w = worst.get(x.token);
      if (!w || min < w.min) worst.set(x.token, { min, place: x.place });
    }
  }

  const messages = [...worst.entries()].map(([to, w]) => ({ to, sound: 'default', channelId: 'alerts', priority: 'high', data: { route: '/' }, ...frostMessage(w.min, w.place) }));
  const gone: string[] = [];
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100);
    const r = await f(`${env.expoBase ?? 'https://exp.host'}/--/api/v2/push/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(env.expoAccessToken ? { Authorization: `Bearer ${env.expoAccessToken}` } : {}) },
      body: JSON.stringify(batch),
    });
    const tickets = ((await json(r)) as { data?: { status: string; details?: { error?: string } }[] } | null)?.data ?? [];
    tickets.forEach((t, j) => { if (t.details?.error === 'DeviceNotRegistered') gone.push(batch[j].to); });
  }
  // phones that uninstalled the app stop receiving
  if (gone.length) {
    await f(`${env.supabaseUrl}/rest/v1/push_tokens?token=in.(${gone.map((t) => `"${t}"`).join(',')})`, { method: 'DELETE', headers: auth });
  }
  return { points: points.length, checked, sent: messages.length, removed: gone.length };
}
