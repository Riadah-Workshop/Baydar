import { describe, expect, it } from 'vitest';
import { animalIdFromScan, animalLink } from '../../src/lib/animalLink';
import { GUIDES, ID_METHODS } from '../../src/content/animalGuide';
import { BREEDS, breedsFor } from '../../src/content/breeds';
import { SPECIES } from '../../src/content/livestock';
import { PLACES, climateOf } from '../../src/content/places';
import { GROUPS, PLANTS, monthName, monthsText, plantsFor } from '../../src/content/plants';

describe('plant guide data', () => {
  it('every plant is complete and its months are real months', () => {
    const codes = new Set<string>();
    for (const p of PLANTS) {
      expect(codes.has(p.code), p.code).toBe(false); codes.add(p.code);
      expect(GROUPS.some((g) => g.id === p.group), p.code).toBe(true);
      expect(p.ph[0]).toBeLessThan(p.ph[1]);
      expect(p.ecMax).toBeGreaterThan(0);
      expect(p.confidence).toBeGreaterThanOrEqual(50);
      expect(Object.keys(p.windows).length, p.code).toBeGreaterThan(0);
      for (const w of Object.values(p.windows)) for (const m of [...w!.sow, ...w!.harvest]) expect(m >= 1 && m <= 12, `${p.code} ${m}`).toBe(true);
      for (const c of p.rainfed ?? []) expect(p.windows[c], `${p.code} rainfed in ${c}`).toBeTruthy();
    }
    for (const g of GROUPS) expect(PLANTS.some((p) => p.group === g.id), g.id).toBe(true);
  });

  it('places every governorate in a climate, with the known special cases', () => {
    for (const c of PLACES) for (const r of c.regions) expect(['med', 'cont', 'hot', 'high', 'trop']).toContain(climateOf(c.code, r.name));
    expect(climateOf('SA', 'عسير')).toBe('high');
    expect(climateOf('SA', 'جازان')).toBe('trop');
    expect(climateOf('SA', 'الرياض')).toBe('hot');
    expect(climateOf('SY', 'اللاذقية')).toBe('med');
    expect(climateOf('SY', 'حلب')).toBe('cont');
    expect(climateOf('YE', 'صنعاء')).toBe('high');
  });

  it('recommends coffee and Taif rose in the Saudi highlands, dates in Riyadh, not tea anywhere common', () => {
    const asir = plantsFor({ country: 'SA', governorate: 'عسير', irrigation: 'well', soil_ph: 6.3, soil_ec: 0.8 });
    expect(asir.find((f) => f.plant.code === 'coffee')?.ok).toBe(true);
    expect(asir.find((f) => f.plant.code === 'taif_rose')?.ok).toBe(true);
    const riyadh = plantsFor({ country: 'SA', governorate: 'الرياض', irrigation: 'drip', soil_ph: 8.0, soil_ec: 3.5 });
    expect(riyadh.find((f) => f.plant.code === 'date_palm')?.ok).toBe(true);
    expect(riyadh.find((f) => f.plant.code === 'coffee')).toBeUndefined();
    expect(riyadh.find((f) => f.plant.code === 'strawberry')?.ok).toBe(false); // too salty
    expect(riyadh[0].ok).toBe(true); // suitable first
    const tea = plantsFor({ country: 'SA', governorate: 'عسير', irrigation: 'well', soil_ph: 7.8, soil_ec: null }).find((f) => f.plant.code === 'tea');
    expect(tea?.ok).toBe(false); // alkaline soil
  });

  it('rain-fed land only gets plants that grow on rain', () => {
    const fits = plantsFor({ country: 'SY', governorate: 'حلب', irrigation: 'rainfed', soil_ph: 7.8, soil_ec: 1.0 }).filter((f) => f.ok);
    expect(fits.length).toBeGreaterThan(0);
    for (const f of fits) expect(f.plant.rainfed).toContain('cont');
  });

  it('writes month names the way each country says them', () => {
    expect(monthName(1, 'SY')).toBe('كانون الثاني');
    expect(monthName(1, 'SA')).toBe('يناير');
    expect(monthsText([10, 11, 12, 1], 'SA')).toBe('أكتوبر – يناير');
    expect(monthsText([3, 4, 9], 'SY')).toBe('آذار – نيسان، أيلول');
    expect(monthsText([], 'SY')).toBe('—');
    expect(monthsText([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 'SA')).toBe('كل السنة');
  });
});

describe('breeds and care guide', () => {
  it('lists breeds for every species, the country\'s own first', () => {
    for (const s of SPECIES) expect(s.breeds.length, s.id).toBeGreaterThan(1);
    const sa = breedsFor('camel', 'SA');
    expect(sa[0].countries).toContain('SA');
    expect(sa.map((b) => b.name)).toContain('المجاهيم');
    expect(breedsFor('sheep', 'SA')[0].countries).toContain('SA');
    expect(breedsFor('sheep', 'SY')[0].name).toBe('عواس');
    expect(new Set(BREEDS.map((b) => b.species + b.name)).size).toBe(BREEDS.length);
  });
  it('has a care guide for camels with vaccines and MERS advice', () => {
    const camel = GUIDES.find((g) => g.species === 'camel')!;
    const text = camel.sections.flatMap((s) => s.points).join(' ');
    expect(text).toContain('جدري الإبل');
    expect(text).toContain('ميرس');
    expect(ID_METHODS.map((m) => m.id)).toEqual(['ear_tag', 'ear_tag_rfid', 'bolus', 'microchip', 'collar', 'brand', 'none']);
  });
});

describe('QR labels', () => {
  it('reads the animal back from a scanned label', () => {
    const id = '3f2b8c1e-1234-4abc-9def-0123456789ab';
    expect(animalIdFromScan(animalLink(id))).toBe(id);
    expect(animalIdFromScan(id)).toBe(id);
    expect(animalIdFromScan('https://example.com/x')).toBeNull();
  });
});
