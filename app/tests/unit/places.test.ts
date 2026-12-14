import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLACES, countryOf, currencyOf, regionPoint, regionsOf } from '../../src/content/places';
import { CURRENCIES, currenciesFor } from '../../src/lib/money';
import { normalizePhone, COUNTRIES } from '../../src/lib/phone';

describe('countries and regions', () => {
  it('the server copy of the place list matches the app', () => {
    const a = readFileSync(new URL('../../src/content/places.json', import.meta.url), 'utf8');
    const b = readFileSync(new URL('../../../supabase/functions/_shared/places.json', import.meta.url), 'utf8');
    expect(b).toBe(a);
  });
  it('13 countries, each with regions inside the Middle East and a known currency', () => {
    expect(PLACES.map((c) => c.code)).toEqual(['SY', 'IQ', 'JO', 'LB', 'PS', 'SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'YE', 'EG']);
    for (const c of PLACES) {
      expect(c.regions.length).toBeGreaterThan(3);
      expect(new Set(c.regions.map((r) => r.name)).size).toBe(c.regions.length);
      expect(CURRENCIES.some((x) => x.code === c.currency)).toBe(true);
      for (const r of c.regions) {
        expect(r.lat).toBeGreaterThan(12); expect(r.lat).toBeLessThan(38);
        expect(r.lon).toBeGreaterThan(25); expect(r.lon).toBeLessThan(60);
        expect(r.zone).toBeGreaterThanOrEqual(1); expect(r.zone).toBeLessThanOrEqual(5);
      }
    }
  });
  it('a governorate is found in its own country only', () => {
    expect(regionPoint('JO', 'إربد')).toEqual({ lat: 32.556, lon: 35.85 });
    expect(regionPoint('SY', 'إربد')).toBeNull();
    expect(regionsOf('nope')).toBe(countryOf('SY').regions); // unknown → Syria
  });
  it('own currency first, then the dollar', () => {
    expect(currencyOf('SA')).toBe('SAR');
    expect(currenciesFor('SAR').slice(0, 2).map((c) => c.code)).toEqual(['SAR', 'USD']);
    expect(currenciesFor('USD')[0].code).toBe('USD');
  });
  it('every country has a phone format', () => {
    for (const c of PLACES) expect(COUNTRIES.some((x) => x.code === c.code)).toBe(true);
    const ae = COUNTRIES.find((x) => x.code === 'AE')!;
    expect(normalizePhone('050 123 4567', ae)).toBe('971501234567');
    const kw = COUNTRIES.find((x) => x.code === 'KW')!;
    expect(normalizePhone('5123 4567', kw)).toBe('96551234567');
  });
});
