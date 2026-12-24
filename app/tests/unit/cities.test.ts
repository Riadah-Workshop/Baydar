import { describe, expect, it } from 'vitest';
import { CITIES, citiesOf, placeText } from '../../src/content/cities';
import { PLACES } from '../../src/content/places';

describe('cities of every region', () => {
  it('every region of every country has its cities, and nothing else is listed', () => {
    for (const c of PLACES) {
      expect(CITIES[c.code], c.name).toBeTruthy();
      for (const r of c.regions) {
        const list = citiesOf(c.code, r.name);
        expect(list.length, `${c.name} / ${r.name}`).toBeGreaterThan(0);
        expect(new Set(list).size, `${c.name} / ${r.name} has a city twice`).toBe(list.length);
        for (const x of list) expect(x.trim().length).toBeGreaterThan(1);
      }
      expect(Object.keys(CITIES[c.code]).sort()).toEqual(c.regions.map((r) => r.name).sort());
    }
    expect(Object.keys(CITIES).sort()).toEqual(PLACES.map((c) => c.code).sort());
  });
  it('knows the cities people asked about, and shows a place in order', () => {
    expect(citiesOf('SA', 'المنطقة الشرقية')).toContain('الدمام');
    expect(citiesOf('SY', 'الحسكة')).toContain('القامشلي');
    expect(citiesOf('SY', 'مكان غير موجود')).toEqual([]);
    expect(placeText('المنطقة الشرقية', 'الأحساء (الهفوف)', '', null, 'المبرز')).toBe('المنطقة الشرقية · الأحساء (الهفوف) · المبرز');
  });
});
