import { describe, expect, it } from 'vitest';
import { mapHtml, parseMapMsg } from '../../src/components/map/mapHtml';
import { areaDunam, centroid, contains, duplicateText, googleCornersUrl, googleMapsUrl, googlePinUrl, landKml, orderCorners, sameLand, sidesM, type Boundary } from '../../src/lib/landShape';

// about 100 m x 100 m near Hasakah (same field as the database test)
const north: Boundary = [[36.5, 40.75], [36.5, 40.75112], [36.5009, 40.75112], [36.5009, 40.75]];
const south: Boundary = [[36.499, 40.75], [36.499, 40.75112], [36.4999, 40.75112], [36.4999, 40.75]];

describe('land shape', () => {
  it('area, sides and centre of a field', () => {
    expect(areaDunam(north)).toBeGreaterThan(9.5); expect(areaDunam(north)).toBeLessThan(10.5);
    for (const s of sidesM(north)) { expect(s).toBeGreaterThan(95); expect(s).toBeLessThan(105); }
    expect(centroid(north)).toEqual([36.50045, 40.75056]);
  });
  it('puts 4 tapped corners in order so they never cross', () => {
    const crossed: Boundary = [north[0], north[2], north[1], north[3]]; // a bow tie
    expect(areaDunam(crossed)).toBeLessThan(1);
    expect(areaDunam(orderCorners(crossed))).toBeCloseTo(areaDunam(north), 1);
  });
  it('knows what is inside', () => {
    expect(contains(north, 36.50045, 40.75056)).toBe(true);
    expect(contains(north, 36.4995, 40.75056)).toBe(false);
  });
  it('finds the same land twice: name, shape over shape, point in shape, close points', () => {
    const base = { id: 'a', name: 'الحقل الشمالي', latitude: 36.50045, longitude: 40.75056, corners: north };
    expect(sameLand({ id: 'b', name: '  الحقل الشمالي ', latitude: null, longitude: null, corners: [] }, base)).toBe('name');
    expect(sameLand({ id: 'b', name: 'آخر', latitude: null, longitude: null, corners: [[36.50005, 40.75004], [36.50004, 40.7511], [36.50088, 40.75108], [36.50086, 40.75003]] }, base)).toBe('place');
    expect(sameLand({ id: 'b', name: 'نقطة', latitude: 36.5004, longitude: 40.7505, corners: [] }, base)).toBe('place');
    expect(sameLand({ id: 'b', name: 'الجنوبي', latitude: null, longitude: null, corners: south }, base)).toBeNull();
    const pt = { id: 'c', name: 'بئر', latitude: 36.6, longitude: 40.8, corners: [] };
    expect(sameLand({ id: 'd', name: 'قرب البئر', latitude: 36.60005, longitude: 40.80005, corners: [] }, pt)).toBe('place');
    expect(sameLand({ id: 'd', name: 'بعيد', latitude: 36.601, longitude: 40.8, corners: [] }, pt)).toBeNull();
    // a renamed land keeps its place without being its own duplicate
    expect(sameLand({ ...base, id: 'b', name: 'اسم جديد' }, base, true, false)).toBeNull();
    expect(duplicateText('الحقل الشمالي', 'place')).toContain('مسجلة مسبقاً');
  });
  it('opens in Google Maps and makes a KML file with the exact boundary', () => {
    expect(googleMapsUrl([36.50045, 40.75056])).toBe('https://www.google.com/maps/@?api=1&map_action=map&center=36.50045,40.75056&zoom=18&basemap=satellite');
    expect(googlePinUrl(north[1])).toBe('https://www.google.com/maps/search/?api=1&query=36.50000,40.75112');
    const k = landKml('حقل <تجربة> & ماء', north);
    expect(k).toContain('<Polygon>');
    expect(k).toContain('40.750000,36.500000,0 40.751120,36.500000,0'); // lon,lat order, ring
    expect(k.match(/40\.750000,36\.500000,0/g)!.length).toBe(3);    // first corner closes the ring + its pin
    expect(k).toContain('حقل &lt;تجربة&gt; &amp; ماء');
  });
  it('the Google Earth file shows every corner, each side\'s length and the area', () => {
    const k = landKml('حقل', north);
    for (let i = 1; i <= 4; i++) expect(k).toContain(`<name>${i}</name><description>الزاوية ${i}:`);
    const sides = sidesM(north).map((x) => `<name>${Math.round(x)} م</name>`);
    for (const s of sides) expect(k).toContain(s);
    expect(k).toContain(`<name>${areaDunam(north)} دونم</name>`);
    expect(k).toContain('المحيط');
  });
  it('all corners together in Google Maps: a closed walk through 4 corners (3 stops between, the phone limit)', () => {
    const g = googleCornersUrl(north);
    expect(g.shown).toBe(4);
    const u = new URL(g.url);
    expect(u.origin + u.pathname).toBe('https://www.google.com/maps/dir/');
    expect(u.searchParams.get('api')).toBe('1');
    expect(u.searchParams.get('origin')).toBe('36.50000,40.75000');
    expect(u.searchParams.get('destination')).toBe('36.50000,40.75000'); // back to the first corner
    expect(u.searchParams.get('waypoints')!.split('|')).toHaveLength(3);
    expect(u.searchParams.get('travelmode')).toBe('walking');
    const six: Boundary = [...north, [36.5012, 40.7516], [36.5014, 40.7505]];
    const g6 = googleCornersUrl(six);
    expect(g6.shown).toBe(5);
    expect(new URL(g6.url).searchParams.get('waypoints')!.split('|')).toHaveLength(3);
    expect(new URL(g6.url).searchParams.get('destination')).toBe('36.50120,40.75160');
  });
});

describe('map page', () => {
  it('builds the page with the start view and reads its messages', () => {
    const h = mapHtml({ center: [36.5, 40.75], zoom: 16, points: north, others: [{ name: 'الجنوبي', corners: south }], max: 4 });
    expect(h).toContain('leaflet@1.9.4'); expect(h).toContain('"zoom":16'); expect(h).toContain('الجنوبي');
    expect(parseMapMsg(JSON.stringify({ source: 'baydar-map', type: 'points', points: north }))).toEqual({ source: 'baydar-map', type: 'points', points: north });
    expect(parseMapMsg('{"type":"points"}')).toBeNull();
    expect(parseMapMsg('not json')).toBeNull();
  });
  it('measures like a measuring tool, and only looks in view mode', () => {
    const edit = mapHtml({ center: [36.5, 40.75], zoom: 16, points: north, others: [], max: 4 });
    expect(edit).toContain('id="undo"'); expect(edit).toContain("className: 'len'"); expect(edit).toContain("className: 'area'");
    const view = mapHtml({ center: [36.5, 40.75], zoom: 16, points: north, others: [], max: 4, view: true });
    expect(view).not.toContain('id="undo"'); expect(view).toContain('"view":true');
  });
});
