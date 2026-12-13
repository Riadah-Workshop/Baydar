import { describe, expect, it } from 'vitest';
import { cropByCode } from '../../src/content/crops';
import { AGRO, makePlan } from '../../src/content/planting';
import type { ElevationGrid } from '../../src/lib/elevation';
import { sampleZ, slopeOf } from '../../src/lib/elevation';
import { area, centroidLL, clipLine, inside, rectangle, rowWords, toLatLon, toLocal } from '../../src/lib/geo';

const TODAY = new Date('2026-12-13T10:00:00');
const square = [{ x: -50, y: -50 }, { x: 50, y: -50 }, { x: 50, y: 50 }, { x: -50, y: 50 }]; // 1 ha = 10 dunam
const grid = (z: (i: number, j: number) => number): ElevationGrid => ({
  source: 'copernicus', n: 10, minX: -70, maxX: 70, minY: -70, maxY: 70,
  z: Array.from({ length: 10 }, (_, j) => Array.from({ length: 10 }, (_, i) => z(i, j))),
});
const flat = { ...grid(() => 500), source: 'flat' as const };
// Rises 10% to the north: 140 m across 9 steps.
const northRise = grid((_, j) => 500 + j * (140 / 9) * 0.1);

describe('geometry', () => {
  it('round-trips local metres and lat/lon', () => {
    const o = { lat: 33.72, lon: 36.09 };
    const p = toLatLon({ x: 120, y: -80 }, o);
    const back = toLocal(p, o);
    expect(back.x).toBeCloseTo(120, 3);
    expect(back.y).toBeCloseTo(-80, 3);
  });

  it('measures area and containment', () => {
    expect(area(square)).toBe(10000);
    expect(inside({ x: 0, y: 0 }, square)).toBe(true);
    expect(inside({ x: 60, y: 0 }, square)).toBe(false);
  });

  it('draws a rectangle of the right size', () => {
    const c = { lat: 36.65, lon: 40.37 };
    const r = rectangle(c, 300, 120, 90);
    const o = centroidLL(r);
    expect(area(r.map((p) => toLocal(p, o)))).toBeCloseTo(36000, -1);
  });

  it('clips a line to the plot', () => {
    const seg = clipLine({ x: 0, y: 0 }, { x: 0, y: 1 }, square);
    expect(seg).toHaveLength(1);
    expect(Math.abs(seg[0][1].y - seg[0][0].y)).toBeCloseTo(100, 6);
  });

  it('describes row directions', () => {
    expect(rowWords(0)).toBe('شمال – جنوب');
    expect(rowWords(90)).toBe('شرق – غرب');
    expect(rowWords(180)).toBe('شمال – جنوب');
  });
});

describe('elevation', () => {
  it('finds slope and downhill direction', () => {
    const s = slopeOf(northRise);
    expect(s.pct).toBeCloseTo(10, 1);
    expect(s.downhill).toBeCloseTo(180, 0);
  });

  it('interpolates inside the grid', () => {
    expect(sampleZ(northRise, { x: 0, y: -70 })).toBeCloseTo(500, 6);
    expect(sampleZ(northRise, { x: 0, y: 70 })).toBeCloseTo(514, 6);
  });
});

describe('planting plan', () => {
  it('has agronomy for every crop the app recommends', () => {
    for (const code of ['wheat', 'barley', 'lentil', 'chickpea', 'cotton', 'olive', 'almond', 'pistachio', 'apple', 'grape', 'fig', 'pomegranate', 'citrus']) {
      expect(AGRO[code]).toBeTruthy();
    }
  });

  it('sizes rain-fed wheat on 10 dunam', () => {
    const p = makePlan({ crop: cropByCode('wheat')!, land: { irrigation: 'rainfed', stability_zone: 2 }, poly: square, grid: flat, weather: null, today: TODAY })!;
    expect(p.kind).toBe('field');
    expect(p.dunam).toBe(10);
    expect(p.quantities.find((q) => q.label === 'البذار')!.value).toMatch(/150|١٥٠/);
    expect(p.rowText).toBe('شمال – جنوب');
    expect(p.window.inside).toBe(true);
    expect(p.steps.at(-1)!.title).toBe('الحصاد');
    expect(p.warnings.some((w) => w.includes('مستوية'))).toBe(true); // flat grid means no elevation data
  });

  it('lays olive trees on the contour of a slope and asks for terraces', () => {
    const p = makePlan({ crop: cropByCode('olive')!, land: { irrigation: 'rainfed', stability_zone: 1 }, poly: square, grid: northRise, weather: null, today: TODAY })!;
    expect(p.rowText).toBe('شرق – غرب');
    expect(p.warnings.some((w) => w.includes('مصاطب'))).toBe(true);
    // 8 × 8 m with a 4 m setback inside 100 × 100 m.
    expect(p.trees.length).toBeGreaterThanOrEqual(100);
    expect(p.trees.length).toBeLessThanOrEqual(169);
    for (const t of p.trees) expect(inside(t, square)).toBe(true);
  });

  it('schedules hole digging three weeks before planting unless already prepared', () => {
    const base = { crop: cropByCode('olive')!, land: { irrigation: 'well' as const, stability_zone: 1 }, poly: square, grid: flat, weather: null, today: TODAY };
    const p = makePlan(base)!;
    const dig = p.steps.find((s) => s.title === 'حفر الجور')!;
    const plant = p.steps.find((s) => s.title === 'يوم الزراعة')!;
    expect(dig.date).toBe('2026-12-13');
    expect(plant.date).toBe('2027-01-03');
    const ready = makePlan({ ...base, prepared: true })!;
    expect(ready.steps.find((s) => s.title === 'حفر الجور')).toBeUndefined();
    expect(ready.steps[0].title).toBe('يوم الزراعة');
  });

  it('waits for the summer window for cotton', () => {
    const p = makePlan({ crop: cropByCode('cotton')!, land: { irrigation: 'well', stability_zone: 2 }, poly: square, grid: flat, weather: null, today: TODAY })!;
    expect(p.window.inside).toBe(false);
    expect(p.window.start).toBe('2027-04-01');
    expect(p.window.end).toBe('2027-05-31');
  });
});
