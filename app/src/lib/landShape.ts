/**
 * Land shapes as corners [lat, lon] (4 when picked on the map, more when walked with GPS). Same maths as the
 * database (migration 17), so the app can show the area and warn about a duplicate before saving; the
 * database still has the last word. Also: links to open a land in Google Maps, and its KML file for Google Earth.
 */
export type Corner = [number, number]; // [lat, lon]
export type Boundary = Corner[];

const r5 = (x: number) => Math.round(x * 1e5) / 1e5;

export function centroid(b: Boundary): Corner {
  return [r5(b.reduce((s, p) => s + p[0], 0) / b.length), r5(b.reduce((s, p) => s + p[1], 0) / b.length)];
}

/** Puts the corners in order around their centre, so the 4 points never make a crossed "bow tie". */
export function orderCorners(b: Boundary): Boundary {
  const [clat, clon] = [b.reduce((s, p) => s + p[0], 0) / b.length, b.reduce((s, p) => s + p[1], 0) / b.length];
  return [...b].sort((p, q) => Math.atan2(p[0] - clat, p[1] - clon) - Math.atan2(q[0] - clat, q[1] - clon));
}

/** Area in m² on a local flat projection (a field is small enough for this to be exact to well under 1%). */
export function areaM2(b: Boundary): number {
  const lat0 = b.reduce((s, p) => s + p[0], 0) / b.length;
  const k = 111320 * Math.cos((lat0 * Math.PI) / 180);
  let s = 0;
  for (let i = 0; i < b.length; i++) {
    const [y1, x1] = [b[i][0] * 110540, b[i][1] * k];
    const [y2, x2] = [b[(i + 1) % b.length][0] * 110540, b[(i + 1) % b.length][1] * k];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}
export const areaDunam = (b: Boundary) => Math.round(areaM2(b) / 10) / 100;

/** Side lengths in metres, for showing the field's size. */
export function sidesM(b: Boundary): number[] {
  const lat0 = b.reduce((s, p) => s + p[0], 0) / b.length;
  const k = 111320 * Math.cos((lat0 * Math.PI) / 180);
  return b.map((p, i) => {
    const q = b[(i + 1) % b.length];
    return Math.round(Math.hypot((q[1] - p[1]) * k, (q[0] - p[0]) * 110540));
  });
}

export function contains(b: Boundary, lat: number, lon: number): boolean {
  let inside = false;
  for (let i = 0, j = b.length - 1; i < b.length; j = i++) {
    const [yi, xi] = b[i], [yj, xj] = b[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function validBoundary(b: unknown): b is Boundary {
  return Array.isArray(b) && b.length >= 3 && b.every((p) => Array.isArray(p) && p.length === 2 &&
    typeof p[0] === 'number' && typeof p[1] === 'number' && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180);
}

export type LandPlace = { id: string; name: string; latitude: number | null; longitude: number | null; corners: Boundary };
/**
 * Is the new land (`a`) the same as an existing one (`b`)? Same rules as the database: same name (ignoring case
 * and spaces), a centre inside the other's corners, corners that enclose the other's centre, or two points
 * a few metres apart. `name` / `place` says which, so the message can be clear.
 */
export function sameLand(a: LandPlace, b: LandPlace, checkName = true, checkPlace = true): 'name' | 'place' | null {
  if (checkName && a.name.trim().toLowerCase() === b.name.trim().toLowerCase()) return 'name';
  if (!checkPlace) return null;
  const ca = a.corners.length >= 3 ? centroid(a.corners) : a.latitude != null && a.longitude != null ? [a.latitude, a.longitude] as Corner : null;
  if (!ca) return null;
  if (b.corners.length >= 3 && contains(b.corners, ca[0], ca[1])) return 'place';
  if (b.latitude != null && b.longitude != null) {
    if (a.corners.length >= 3 && contains(a.corners, b.latitude, b.longitude)) return 'place';
    if (Math.abs(ca[0] - b.latitude) < 0.00014 && Math.abs(ca[1] - b.longitude) < 0.00017) return 'place';
  }
  return null;
}
export const duplicateText = (other: string, what: 'name' | 'place') =>
  what === 'name' ? `عندك أرض اسمها «${other}». اختر اسماً آخر لهذه الأرض.` : `هذه الأرض مسجلة مسبقاً باسم «${other}». افتحها وعدّلها بدل إضافتها مرة ثانية.`;

// ----------------------------------------------------------------------------- Google Maps / Earth
const ll = (p: Corner) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`;
/** Opens Google Maps on the land, satellite view. Google Maps links cannot draw a shape; the KML file can. */
export const googleMapsUrl = (c: Corner) => `https://www.google.com/maps/@?api=1&map_action=map&center=${ll(c)}&zoom=18&basemap=satellite`;
/** Opens one corner as a pin in Google Maps (and in the Google Maps app on phones). */
export const googlePinUrl = (c: Corner) => `https://www.google.com/maps/search/?api=1&query=${ll(c)}`;

/**
 * All the corners together in Google Maps. A Google Maps link cannot draw a shape, so the corners go in as the
 * stops of a walk: each corner shows as a lettered point (A, B, C…) on the map, and the lines between them are
 * walking routes, not the land's edges. Google allows 3 stops in between on phones, so a 4-corner land is shown
 * as a closed loop (back to the first corner) and a 5-corner land open; larger lands show their first 5 corners.
 */
export function googleCornersUrl(b: Boundary): { url: string; shown: number } {
  const pts = b.slice(0, 5);
  const closed = pts.length <= 4;
  const dest = closed ? pts[0] : pts[pts.length - 1];
  const mid = closed ? pts.slice(1) : pts.slice(1, -1);
  const url = `https://www.google.com/maps/dir/?api=1&origin=${ll(pts[0])}&destination=${ll(dest)}`
    + (mid.length ? `&waypoints=${mid.map(ll).join('%7C')}` : '') + '&travelmode=walking';
  return { url, shown: pts.length };
}

const esc = (s: string) => s.replace(/[<>&"']/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[ch]!);
/**
 * The land as a KML file: Google Earth (phone, web or desktop) and Google My Maps open it with the exact boundary,
 * every corner as a numbered point with its coordinates, each side's length on it, and the area in the middle.
 */
export function landKml(name: string, b: Boundary, note = ''): string {
  const pos = (p: Corner) => `${p[1].toFixed(6)},${p[0].toFixed(6)},0`;
  const ring = [...b, b[0]].map(pos).join(' ');
  const sides = sidesM(b);
  const area = areaDunam(b);
  const perimeter = Math.round(sides.reduce((a, x) => a + x, 0));
  const lengthText = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)} كم` : `${Math.round(m)} م`);
  const corners = b.map((p, i) => `
    <Placemark><name>${i + 1}</name><description>الزاوية ${i + 1}: ${p[0].toFixed(6)}, ${p[1].toFixed(6)}</description><styleUrl>#corner</styleUrl><Point><coordinates>${pos(p)}</coordinates></Point></Placemark>`).join('');
  const lengths = b.map((p, i) => {
    const q = b[(i + 1) % b.length];
    return `
    <Placemark><name>${lengthText(sides[i])}</name><description>الضلع ${i + 1}–${(i + 1) % b.length + 1}</description><styleUrl>#length</styleUrl><Point><coordinates>${pos([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2])}</coordinates></Point></Placemark>`;
  }).join('');
  const c = centroid(b);
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${esc(name)}</name>
    <description>${esc(`${note ? `${note} · ` : ''}${b.length} زوايا · المساحة ${area} دونم · المحيط ${perimeter} م · من تطبيق بيدر`)}</description>
    <Style id="land"><LineStyle><color>ff5ab4e5</color><width>3</width></LineStyle><PolyStyle><color>4d5ab4e5</color></PolyStyle></Style>
    <Style id="corner"><IconStyle><color>ff5ab4e5</color><scale>1.0</scale></IconStyle><LabelStyle><scale>1.1</scale></LabelStyle></Style>
    <Style id="length"><IconStyle><scale>0</scale></IconStyle><LabelStyle><color>ffffffff</color><scale>0.9</scale></LabelStyle></Style>
    <Style id="area"><IconStyle><scale>0</scale></IconStyle><LabelStyle><color>ff5ab4e5</color><scale>1.2</scale></LabelStyle></Style>
    <Placemark>
      <name>${esc(name)}</name>
      <description>${esc(`المساحة ${area} دونم · المحيط ${perimeter} م · الأضلاع ${sides.map((x) => Math.round(x)).join(' / ')} م`)}</description>
      <styleUrl>#land</styleUrl>
      <Polygon><outerBoundaryIs><LinearRing><coordinates>${ring}</coordinates></LinearRing></outerBoundaryIs></Polygon>
    </Placemark>
    <Placemark><name>${area} دونم</name><styleUrl>#area</styleUrl><Point><coordinates>${pos(c)}</coordinates></Point></Placemark>${corners}${lengths}
  </Document>
</kml>
`;
}
