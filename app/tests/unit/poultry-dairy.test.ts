import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectedMilk, isHolstein, milkAdvice } from '../../src/content/livestock';
import { addDays, designHouse, hatchAdvice, houseAdvice, houseKpi, lightingFor, standardHD } from '../../src/content/poultry';
import type { PoultryHouse, PoultryLog } from '../../src/lib/api/types';

const NOW = new Date('2026-12-13T09:00:00');
const day = (n: number) => { const d = new Date(NOW.getTime() - n * 864e5); return d.toISOString().slice(0, 10); };

const house = (over: Partial<PoultryHouse> = {}): PoultryHouse => ({
  id: 'h', owner_id: 'o', name: 'العنبر 1', purpose: 'layers', system: 'cage', ventilation: 'tunnel', breed: null,
  birds_placed: 10000, placed_on: day(15 * 7), age_at_placement_weeks: 17, length_m: null, width_m: null,
  governorate: null, notes: null, created_at: '', ...over,
});
const logs = (n: number, f: (i: number) => Partial<PoultryLog>): PoultryLog[] =>
  Array.from({ length: n }, (_, i) => ({
    id: String(i), house_id: 'h', owner_id: 'o', log_date: day(i), eggs: 9300, broken: 60, deaths: 1,
    feed_kg: 1150, water_l: 2300, note: null, created_at: '', ...f(i),
  }));

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
afterEach(() => vi.useRealTimers());

describe('layer house', () => {
  it('follows the brown-layer production curve', () => {
    expect(standardHD(17)).toBe(0);
    expect(standardHD(30)).toBeGreaterThan(90);
    expect(standardHD(70)).toBeLessThan(82);
  });

  it('computes age, hen-day production and feed per dozen', () => {
    const k = houseKpi(house(), logs(7, () => ({})));
    expect(k.week).toBe(32);
    expect(k.alive).toBe(9993);
    expect(k.hd).toBeCloseTo((9300 / 9993) * 100, 1);
    expect(k.feedPerDozen).toBeCloseTo(1150 / (9300 / 12), 2);
  });

  it('is quiet on a healthy week', () => {
    const ids = houseAdvice(house(), logs(8, () => ({}))).map((a) => a.id);
    expect(ids).toEqual(['hd-ok']);
  });

  it('catches low production, a water drop, mortality and broken eggs', () => {
    const ids = houseAdvice(house(), logs(8, (i) => ({ eggs: 8000, broken: 300, deaths: 5, water_l: i === 0 ? 1800 : 2300 }))).map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(['hd-low', 'water-drop', 'mort', 'broken']));
  });

  it('asks for the first log when there is none', () => {
    expect(houseAdvice(house(), [])[0].id).toBe('nolog');
  });

  it('never cuts light during lay', () => {
    expect(lightingFor(40)).toContain('16 ساعة');
  });
});

describe('house designer', () => {
  it('sizes a 10,000-hen tunnel cage house', () => {
    const d = designHouse({ birds: 10000, system: 'cage', ventilation: 'tunnel' });
    expect(d.nipples).toBe(1250);
    expect(d.feederM).toBe(1000);
    expect(d.fans).toBeGreaterThanOrEqual(7); // air speed 2 m/s through a 12 × 3 m section
    expect(d.padM2).toBeGreaterThan(0);
    expect(d.nests).toBeNull();
  });

  it('adds nests and perches for floor systems', () => {
    const d = designHouse({ birds: 5000, system: 'floor', ventilation: 'natural' });
    expect(d.nests).toBe(1000);
    expect(d.perchM).toBe(750);
    expect(d.fans).toBe(0);
    expect(d.areaM2).toBe(714);
  });
});

describe('hatchery', () => {
  it('diagnoses fertility and hatch of fertile', () => {
    expect(hatchAdvice({ eggs_set: 1000, infertile: 50, hatched: 850 }).map((a) => a.level)).toEqual(['good', 'good']);
    expect(hatchAdvice({ eggs_set: 1000, infertile: 150, hatched: 700 }).map((a) => a.level)).toEqual(['warn', 'warn']);
    expect(hatchAdvice({ eggs_set: 1000, infertile: 250, hatched: 500 }).map((a) => a.level)).toEqual(['bad', 'bad']);
  });

  it('dates transfer and hatch from the set day', () => {
    expect(addDays('2026-12-01', 18)).toBe('2026-12-19');
    expect(addDays('2026-12-01', 21)).toBe('2026-12-22');
  });
});

describe('Holstein dairy', () => {
  it('recognises the breed by its local names', () => {
    expect(isHolstein('هولشتاين فريزيان (الهولندية)')).toBe(true);
    expect(isHolstein('بقرة هولندية')).toBe(true);
    expect(isHolstein('شامي')).toBe(false);
  });

  it('peaks around 24 kg near day 50 and falls by day 305', () => {
    expect(expectedMilk(50)!).toBeCloseTo(24, 0);
    expect(expectedMilk(305)!).toBeLessThan(13);
    expect(expectedMilk(0)).toBeNull();
  });

  it('warns when milk is 20% under the curve and reminds about breeding', () => {
    expect(milkAdvice(15, 50).level).toBe('warn');
    const ok = milkAdvice(24, 60);
    expect(ok.level).toBe('good');
    expect(ok.text).toContain('التلقيح');
  });
});
