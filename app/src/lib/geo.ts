// Small-area geometry for a farm plot: local metres around an origin (equirectangular, fine below ~10 km).
export type LatLon = { lat: number; lon: number };
export type XY = { x: number; y: number }; // x east, y north, metres

const M_PER_DEG_LAT = 110540;
const mPerDegLon = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);

export function toLocal(p: LatLon, o: LatLon): XY {
  return { x: (p.lon - o.lon) * mPerDegLon(o.lat), y: (p.lat - o.lat) * M_PER_DEG_LAT };
}
export function toLatLon(p: XY, o: LatLon): LatLon {
  return { lat: o.lat + p.y / M_PER_DEG_LAT, lon: o.lon + p.x / mPerDegLon(o.lat) };
}

export function centroidLL(pts: LatLon[]): LatLon {
  return { lat: pts.reduce((a, p) => a + p.lat, 0) / pts.length, lon: pts.reduce((a, p) => a + p.lon, 0) / pts.length };
}

export function area(poly: XY[]) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

export function bounds(poly: XY[]) {
  return {
    minX: Math.min(...poly.map((p) => p.x)), maxX: Math.max(...poly.map((p) => p.x)),
    minY: Math.min(...poly.map((p) => p.y)), maxY: Math.max(...poly.map((p) => p.y)),
  };
}

export function inside(p: XY, poly: XY[]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

function distSeg(p: XY, a: XY, b: XY) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
export function distToEdge(p: XY, poly: XY[]) {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, distSeg(p, poly[i], poly[(i + 1) % poly.length]));
  return d;
}

/** Segments of the infinite line through `o` with direction `dir` that lie inside the polygon. */
export function clipLine(o: XY, dir: XY, poly: XY[]): [XY, XY][] {
  const ts: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ex = b.x - a.x, ey = b.y - a.y;
    const den = dir.x * ey - dir.y * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((a.x - o.x) * ey - (a.y - o.y) * ex) / den;
    const u = ((a.x - o.x) * dir.y - (a.y - o.y) * dir.x) / den;
    if (u >= 0 && u < 1) ts.push(t);
  }
  ts.sort((m, n) => m - n);
  const out: [XY, XY][] = [];
  for (let i = 0; i + 1 < ts.length; i += 2) {
    out.push([{ x: o.x + dir.x * ts[i], y: o.y + dir.y * ts[i] }, { x: o.x + dir.x * ts[i + 1], y: o.y + dir.y * ts[i + 1] }]);
  }
  return out;
}

/** Unit vector for a compass bearing (0 = north, 90 = east). */
export const bearingVec = (deg: number): XY => ({ x: Math.sin((deg * Math.PI) / 180), y: Math.cos((deg * Math.PI) / 180) });

/** Four corners of a rectangle of `length` × `width` metres centred on `c`, long side along `bearing`. */
export function rectangle(c: LatLon, length: number, width: number, bearing: number): LatLon[] {
  const u = bearingVec(bearing), v = bearingVec(bearing + 90);
  const L = length / 2, W = width / 2;
  return [[-L, -W], [L, -W], [L, W], [-L, W]].map(([a, b]) => toLatLon({ x: u.x * a + v.x * b, y: u.y * a + v.y * b }, c));
}

export const COMPASS8 = ['الشمال', 'الشمال الشرقي', 'الشرق', 'الجنوب الشرقي', 'الجنوب', 'الجنوب الغربي', 'الغرب', 'الشمال الغربي'];
export const compass = (deg: number) => COMPASS8[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
/** A row direction (0–180°) in words, e.g. "شمال–جنوب". */
export function rowWords(deg: number) {
  const d = ((deg % 180) + 180) % 180;
  if (d < 22.5 || d >= 157.5) return 'شمال – جنوب';
  if (d < 67.5) return 'شمال شرق – جنوب غرب';
  if (d < 112.5) return 'شرق – غرب';
  return 'شمال غرب – جنوب شرق';
}
