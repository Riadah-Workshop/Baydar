// Ground height around a plot from the Copernicus GLO-90 digital elevation model (ESA, 90 m),
// served free by the Open-Meteo Elevation API. Used to draw the land in 3D and to find its slope.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LatLon, XY } from './geo';
import { toLatLon } from './geo';

export type ElevationGrid = {
  source: 'copernicus' | 'snapshot' | 'flat';
  n: number;
  minX: number; maxX: number; minY: number; maxY: number; // local metres around the origin
  z: number[][]; // z[row j (south→north)][col i (west→east)], metres above sea level
};

const N = 10; // 10 × 10 = 100 points, the API's limit for one request

export function sampleZ(g: ElevationGrid, p: XY) {
  const fx = ((p.x - g.minX) / (g.maxX - g.minX || 1)) * (g.n - 1);
  const fy = ((p.y - g.minY) / (g.maxY - g.minY || 1)) * (g.n - 1);
  const i = Math.max(0, Math.min(g.n - 2, Math.floor(fx))), j = Math.max(0, Math.min(g.n - 2, Math.floor(fy)));
  const tx = Math.max(0, Math.min(1, fx - i)), ty = Math.max(0, Math.min(1, fy - j));
  const a = g.z[j][i], b = g.z[j][i + 1], c = g.z[j + 1][i], d = g.z[j + 1][i + 1];
  return a * (1 - tx) * (1 - ty) + b * tx * (1 - ty) + c * (1 - tx) * ty + d * tx * ty;
}

/** Least-squares plane over the grid: slope (%) and the downhill compass direction. */
export function slopeOf(g: ElevationGrid) {
  let sx = 0, sy = 0, sz = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0, k = 0;
  for (let j = 0; j < g.n; j++) for (let i = 0; i < g.n; i++) {
    const x = g.minX + ((g.maxX - g.minX) * i) / (g.n - 1), y = g.minY + ((g.maxY - g.minY) * j) / (g.n - 1), z = g.z[j][i];
    sx += x; sy += y; sz += z; sxx += x * x; syy += y * y; sxy += x * y; sxz += x * z; syz += y * z; k++;
  }
  const mx = sx / k, my = sy / k, mz = sz / k;
  const cxx = sxx / k - mx * mx, cyy = syy / k - my * my, cxy = sxy / k - mx * my, cxz = sxz / k - mx * mz, cyz = syz / k - my * mz;
  const det = cxx * cyy - cxy * cxy || 1;
  const a = (cxz * cyy - cyz * cxy) / det, b = (cyz * cxx - cxz * cxy) / det; // dz/dx, dz/dy
  const pct = Math.hypot(a, b) * 100;
  const downhill = ((Math.atan2(-a, -b) * 180) / Math.PI + 360) % 360; // bearing of steepest descent
  return { pct, downhill, relief: Math.max(...g.z.flat()) - Math.min(...g.z.flat()) };
}

function flat(b: { minX: number; maxX: number; minY: number; maxY: number }): ElevationGrid {
  return { source: 'flat', n: N, ...b, z: Array.from({ length: N }, () => Array(N).fill(0)) };
}

async function fromSnapshot(origin: LatLon): Promise<ElevationGrid | null> {
  if (process.env.EXPO_PUBLIC_WEATHER_SNAPSHOT !== '1' || typeof window === 'undefined') return null;
  try {
    const base = (window as any).__BAYDAR_BASE ?? window.location.href;
    const j = await (await fetch(new URL('elevation-snapshot.json', base).toString())).json();
    const hit = (j.grids as { lat: number; lon: number; grid: ElevationGrid }[]).find((g) => Math.abs(g.lat - origin.lat) < 0.003 && Math.abs(g.lon - origin.lon) < 0.003);
    return hit ? { ...hit.grid, source: 'snapshot' } : null;
  } catch { return null; }
}

/** Grid over the plot's bounds plus a margin, centred on `origin` (the plot centre). */
export async function getElevation(origin: LatLon, b: { minX: number; maxX: number; minY: number; maxY: number }): Promise<ElevationGrid> {
  const pad = Math.max(20, 0.2 * Math.max(b.maxX - b.minX, b.maxY - b.minY));
  const box = { minX: b.minX - pad, maxX: b.maxX + pad, minY: b.minY - pad, maxY: b.maxY + pad };
  const key = `baydar.elev.${origin.lat.toFixed(5)},${origin.lon.toFixed(5)},${Math.round(box.maxX - box.minX)},${Math.round(box.maxY - box.minY)}`;
  try { const c = await AsyncStorage.getItem(key); if (c) return JSON.parse(c); } catch { /* no cache */ }
  const lats: number[] = [], lons: number[] = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const ll = toLatLon({ x: box.minX + ((box.maxX - box.minX) * i) / (N - 1), y: box.minY + ((box.maxY - box.minY) * j) / (N - 1) }, origin);
    lats.push(+ll.lat.toFixed(6)); lons.push(+ll.lon.toFixed(6));
  }
  try {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 10000);
    const r = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lats.join(',')}&longitude=${lons.join(',')}`, { signal: c.signal });
    clearTimeout(t);
    const j = await r.json();
    if (!r.ok || !Array.isArray(j.elevation) || j.elevation.length !== N * N) throw new Error('bad');
    const z = Array.from({ length: N }, (_, row) => j.elevation.slice(row * N, row * N + N) as number[]);
    const grid: ElevationGrid = { source: 'copernicus', n: N, ...box, z };
    try { await AsyncStorage.setItem(key, JSON.stringify(grid)); } catch { /* full */ }
    return grid;
  } catch {
    return (await fromSnapshot(origin)) ?? flat(box);
  }
}
