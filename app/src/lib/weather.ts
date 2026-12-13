// Live weather for a point, from two public, reliable forecast services:
//  1. Open-Meteo (open-meteo.com): national weather-service models (ECMWF, DWD ICON, NOAA GFS…),
//     current conditions refreshed every 15 minutes, FAO-56 reference evapotranspiration, soil temperature.
//  2. MET Norway (api.met.no): the Norwegian Meteorological Institute's global forecast (ECMWF based),
//     used automatically if the first one does not answer.
// Both are free; Open-Meteo asks for attribution (CC BY 4.0), shown under every weather card.
// Privacy: only the point rounded to 2 decimals (about 1 km) is sent, never who is asking.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export type WeatherSource = 'open-meteo' | 'met-no' | 'snapshot';

export type HourPoint = {
  t: number; // epoch ms
  temp: number; // °C
  rh: number; // %
  wind: number; // km/h
  rain: number; // mm in this hour
  soil?: number | null; // °C at 6 cm
};

export type DayPoint = {
  date: string; // YYYY-MM-DD, local
  tmin: number;
  tmax: number;
  rain: number; // mm
  et0: number; // mm, FAO-56 reference evapotranspiration
  et0Method: 'fao56-pm' | 'hargreaves';
};

export type Weather = {
  source: WeatherSource;
  fetchedAt: number; // when this device got it
  lat: number;
  lon: number;
  elevation: number | null;
  current: { temp: number; rh: number; wind: number; windDir: number | null; rain: number; t: number };
  hours: HourPoint[]; // from now, about 72 hours
  days: DayPoint[]; // today + up to 6 days
};

export const SOURCE_LABEL: Record<WeatherSource, string> = {
  'open-meteo': 'Open-Meteo (نماذج ECMWF وDWD وNOAA)',
  'met-no': 'معهد الأرصاد النرويجي MET Norway',
  snapshot: 'لقطة محفوظة',
};

/** How often fresh data is fetched. Open-Meteo updates current conditions every 15 minutes. */
export const REFRESH_MS = 15 * 60 * 1000;
const MAX_STALE_MS = 24 * 60 * 60 * 1000;
const UA = 'Baydar/1.0 (free farmers app; contact: baydar.app)';

const round2 = (x: number) => Math.round(x * 100) / 100;
const key = (lat: number, lon: number) => `baydar.weather.${round2(lat)},${round2(lon)}`;
const localDate = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

// ---------------------------------------------------------------- Open-Meteo
export function parseOpenMeteo(j: any, now = Date.now()): Weather {
  const off = (j.utc_offset_seconds ?? 0) * 1000;
  // Open-Meteo gives local wall-clock times; turn them into real instants.
  const toMs = (s: string) => Date.parse(s + 'Z') - off;
  const h = j.hourly;
  const hours: HourPoint[] = h.time.map((s: string, i: number) => ({
    t: toMs(s),
    temp: h.temperature_2m[i],
    rh: h.relative_humidity_2m[i],
    wind: h.wind_speed_10m[i],
    rain: h.precipitation[i] ?? 0,
    soil: h.soil_temperature_6cm?.[i] ?? null,
  })).filter((x: HourPoint) => x.t >= now - 3600_000 && x.temp != null);
  const d = j.daily;
  const days: DayPoint[] = d.time.map((s: string, i: number) => ({
    date: s,
    tmin: d.temperature_2m_min[i],
    tmax: d.temperature_2m_max[i],
    rain: d.precipitation_sum[i] ?? 0,
    et0: d.et0_fao_evapotranspiration[i] ?? 0,
    et0Method: 'fao56-pm' as const,
  })).filter((x: DayPoint) => x.tmin != null);
  const c = j.current;
  return {
    source: 'open-meteo', fetchedAt: now, lat: j.latitude, lon: j.longitude, elevation: j.elevation ?? null,
    current: { temp: c.temperature_2m, rh: c.relative_humidity_2m, wind: c.wind_speed_10m, windDir: c.wind_direction_10m ?? null, rain: c.precipitation ?? 0, t: toMs(c.time) },
    hours: hours.slice(0, 72), days: days.slice(0, 7),
  };
}

async function fromOpenMeteo(lat: number, lon: number): Promise<Weather> {
  const q = [
    `latitude=${round2(lat)}`, `longitude=${round2(lon)}`, 'timezone=auto', 'forecast_days=7', 'wind_speed_unit=kmh',
    'current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_direction_10m',
    'hourly=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,soil_temperature_6cm',
    'daily=temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration',
  ].join('&');
  const r = await fetchWithTimeout(`https://api.open-meteo.com/v1/forecast?${q}`);
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.reason ?? `open-meteo ${r.status}`);
  return parseOpenMeteo(j);
}

// ---------------------------------------------------------------- MET Norway
/** FAO-56 eq. 21: extraterrestrial radiation Ra (MJ/m²/day) for a latitude and day of year. */
function extraterrestrialRadiation(latDeg: number, doy: number) {
  const phi = (latDeg * Math.PI) / 180;
  const dr = 1 + 0.033 * Math.cos((2 * Math.PI * doy) / 365);
  const delta = 0.409 * Math.sin((2 * Math.PI * doy) / 365 - 1.39);
  const ws = Math.acos(Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(delta))));
  return ((24 * 60) / Math.PI) * 0.082 * dr * (ws * Math.sin(phi) * Math.sin(delta) + Math.cos(phi) * Math.cos(delta) * Math.sin(ws));
}
/** FAO-56 eq. 52 (Hargreaves): used when the source gives no radiation data. */
export function hargreavesEt0(latDeg: number, date: string, tmin: number, tmax: number) {
  const d = new Date(date + 'T12:00:00Z');
  const doy = Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86400000);
  const ra = extraterrestrialRadiation(latDeg, doy);
  return Math.max(0, 0.0023 * 0.408 * ra * ((tmin + tmax) / 2 + 17.8) * Math.sqrt(Math.max(0, tmax - tmin)));
}

export function parseMetNo(j: any, now = Date.now()): Weather {
  const [lon, lat, elev] = j.geometry.coordinates;
  const series: any[] = j.properties.timeseries;
  const hours: HourPoint[] = series.map((s) => {
    const det = s.data.instant.details;
    return {
      t: Date.parse(s.time), temp: det.air_temperature, rh: det.relative_humidity, wind: det.wind_speed * 3.6,
      rain: s.data.next_1_hours?.details?.precipitation_amount ?? (s.data.next_6_hours?.details?.precipitation_amount ?? 0) / 6,
      soil: null,
    };
  });
  const byDay = new Map<string, HourPoint[]>();
  // Daily values from hourly data only while it is hourly (about 2.5 days), then 6-hourly steps.
  series.forEach((s, i) => {
    const day = localDate(hours[i].t);
    if (!byDay.has(day)) byDay.set(day, []);
    const six = s.data.next_1_hours ? null : s.data.next_6_hours?.details?.precipitation_amount;
    byDay.get(day)!.push({ ...hours[i], rain: six ?? hours[i].rain });
  });
  const days: DayPoint[] = [...byDay.entries()].filter(([, v]) => v.length >= 3).map(([date, v]) => {
    const tmin = Math.min(...v.map((x) => x.temp)), tmax = Math.max(...v.map((x) => x.temp));
    return { date, tmin, tmax, rain: v.reduce((a, x) => a + x.rain, 0), et0: hargreavesEt0(lat, date, tmin, tmax), et0Method: 'hargreaves' as const };
  }).filter((d) => d.date >= localDate(now)).slice(0, 7);
  const cur = hours.reduce((best, x) => (Math.abs(x.t - now) < Math.abs(best.t - now) ? x : best), hours[0]);
  const curDet = series[hours.indexOf(cur)].data.instant.details;
  return {
    source: 'met-no', fetchedAt: now, lat, lon, elevation: elev ?? null,
    current: { temp: cur.temp, rh: cur.rh, wind: cur.wind, windDir: curDet.wind_from_direction ?? null, rain: cur.rain, t: cur.t },
    hours: hours.filter((x) => x.t >= now - 3600_000 && x.t <= now + 72 * 3600_000), days,
  };
}

async function fromMetNo(lat: number, lon: number): Promise<Weather> {
  const headers: Record<string, string> = Platform.OS === 'web' ? {} : { 'User-Agent': UA };
  const r = await fetchWithTimeout(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${round2(lat)}&lon=${round2(lon)}`, { headers });
  if (!r.ok) throw new Error(`met.no ${r.status}`);
  return parseMetNo(await r.json());
}

// ---------------------------------------------------------------- snapshot (trial page only)
// The trial page runs where outside sites are blocked; it ships forecasts saved when it was published.
async function fromSnapshot(lat: number, lon: number): Promise<Weather> {
  if (process.env.EXPO_PUBLIC_WEATHER_SNAPSHOT !== '1' || typeof window === 'undefined') throw new Error('no snapshot');
  const base = (window as any).__BAYDAR_BASE ?? window.location.href;
  const r = await fetch(new URL('weather-snapshot.json', base).toString());
  const j = await r.json();
  const raw = j.points[`${round2(lat)},${round2(lon)}`] ?? Object.values(j.points)[0];
  // Read it as if it were now, so the forecast hours line up with the clock; the card says it is a snapshot.
  const w = parseMetNo(raw, Math.max(Date.now(), Date.parse(j.savedAt)));
  return { ...w, source: 'snapshot', fetchedAt: Date.parse(j.savedAt) };
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 10000) {
  const c = new AbortController();
  const id = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...init, signal: c.signal }); } finally { clearTimeout(id); }
}

// ---------------------------------------------------------------- public API
export type WeatherResult = { weather: Weather; stale: boolean };

/**
 * Fresh weather for a point: cached copy if under 15 minutes old, otherwise Open-Meteo,
 * then MET Norway. If both fail (no internet), the last copy up to 24 hours old is shown as «قديم».
 */
export async function getWeather(lat: number, lon: number, force = false): Promise<WeatherResult> {
  const k = key(lat, lon);
  let cached: Weather | null = null;
  try { const s = await AsyncStorage.getItem(k); cached = s ? JSON.parse(s) : null; } catch { cached = null; }
  if (!force && cached && cached.source !== 'snapshot' && Date.now() - cached.fetchedAt < REFRESH_MS) return { weather: cached, stale: false };
  for (const get of [fromOpenMeteo, fromMetNo]) {
    try {
      const w = await get(lat, lon);
      if (!w.hours.length || !w.days.length) throw new Error('empty');
      try { await AsyncStorage.setItem(k, JSON.stringify(w)); } catch { /* storage full or blocked */ }
      return { weather: w, stale: false };
    } catch { /* try the next source */ }
  }
  if (cached && cached.source !== 'snapshot' && Date.now() - cached.fetchedAt < MAX_STALE_MS) return { weather: cached, stale: true };
  return { weather: await fromSnapshot(lat, lon), stale: true };
}

export const COMPASS = ['شمال', 'شمال شرق', 'شرق', 'جنوب شرق', 'جنوب', 'جنوب غرب', 'غرب', 'شمال غرب'];
/** Wind "from" direction in words (meteorological convention: where it blows from). */
export const windFrom = (deg: number | null) => (deg == null ? '' : COMPASS[Math.round(deg / 45) % 8]);
