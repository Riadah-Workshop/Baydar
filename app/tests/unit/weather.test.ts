import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../fixtures/metno-hasakah.json';
import { farmAdvice, livestockAdvice, nightOf, poultryHouseAdvice, thiCattle, thiSheep } from '../../src/content/agroWeather';
import { hargreavesEt0, parseMetNo, parseOpenMeteo, windFrom, type Weather } from '../../src/lib/weather';

// Real MET Norway forecast for Al-Hasakah, saved 2026-12-13.
const NOW = Date.parse('2026-12-13T06:30:00Z');

/** A synthetic Open-Meteo answer: hot, dry, steady wind, 72 hourly steps from `t0`. */
function hotOpenMeteo(t0: number) {
  const iso = (ms: number) => new Date(ms + 3 * 3600e3).toISOString().slice(0, 16); // local time, UTC+3
  const hours = Array.from({ length: 72 }, (_, i) => t0 + i * 3600e3);
  const days = Array.from({ length: 7 }, (_, d) => iso(t0 + d * 864e5).slice(0, 10));
  return {
    latitude: 35.13, longitude: 36.76, elevation: 300, utc_offset_seconds: 10800,
    current: { time: iso(t0), temperature_2m: 36, relative_humidity_2m: 40, precipitation: 0, wind_speed_10m: 8, wind_direction_10m: 315 },
    hourly: {
      time: hours.map(iso),
      temperature_2m: hours.map((_, i) => 30 + 8 * Math.sin((i / 24) * 2 * Math.PI)),
      relative_humidity_2m: hours.map(() => 45), precipitation: hours.map(() => 0),
      wind_speed_10m: hours.map(() => 9), soil_temperature_6cm: hours.map(() => 24),
    },
    daily: {
      time: days, temperature_2m_max: days.map(() => 38), temperature_2m_min: days.map(() => 22),
      precipitation_sum: days.map(() => 0), et0_fao_evapotranspiration: days.map(() => 7),
    },
  };
}

describe('weather parsing', () => {
  it('reads a MET Norway forecast into hours and days', () => {
    const w = parseMetNo(fixture, NOW);
    expect(w.source).toBe('met-no');
    expect(w.hours.length).toBeGreaterThan(24);
    expect(w.days.length).toBeGreaterThanOrEqual(5);
    expect(w.current.temp).toBeGreaterThan(-20);
    expect(w.current.temp).toBeLessThan(45);
    for (const d of w.days) {
      expect(d.tmin).toBeLessThanOrEqual(d.tmax);
      expect(d.et0).toBeGreaterThanOrEqual(0);
      expect(d.et0).toBeLessThan(12);
      expect(d.et0Method).toBe('hargreaves');
    }
  });

  it('turns Open-Meteo local times into real instants', () => {
    const t0 = Date.parse('2026-07-10T09:00:00Z');
    const w = parseOpenMeteo(hotOpenMeteo(t0), t0);
    expect(w.hours[0].t).toBe(t0);
    expect(w.current.t).toBe(t0);
    expect(w.days).toHaveLength(7);
    expect(w.days[0].et0Method).toBe('fao56-pm');
  });

  it('Hargreaves ET0 is plausible for a Syrian July day', () => {
    const et = hargreavesEt0(36, '2026-07-15', 22, 38);
    expect(et).toBeGreaterThan(5);
    expect(et).toBeLessThan(9);
  });

  it('names the wind direction it blows from', () => {
    expect(windFrom(0)).toBe('شمال');
    expect(windFrom(270)).toBe('غرب');
    expect(windFrom(null)).toBe('');
  });
});

describe('frost night names', () => {
  it('says tonight, tomorrow night or the weekday, never a raw date', () => {
    const w = parseMetNo(fixture, NOW);
    expect(nightOf(w, w.days[0].date)).toBe('الليلة');
    expect(nightOf(w, w.days[1].date)).toBe('ليلة الغد');
    expect(nightOf(w, w.days[3].date)).toMatch(/^ليلة (الأحد|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت)$/);
  });
});

describe('heat-stress indices', () => {
  it('NRC cattle THI', () => expect(thiCattle(30, 60)).toBeCloseTo(79.8, 0));
  it('Marai sheep THI', () => expect(thiSheep(30, 60)).toBeCloseTo(28.07, 1));
});

describe('advice from weather', () => {
  let hot: Weather;
  beforeEach(() => {
    const t0 = Date.parse('2026-07-10T06:00:00Z');
    vi.useFakeTimers();
    vi.setSystemTime(t0);
    hot = parseOpenMeteo(hotOpenMeteo(t0), t0);
  });
  afterEach(() => vi.useRealTimers());

  const irrigated = { irrigation: 'well' as const, area_dunam: 40, previous_crops: ['wheat'] };

  it('warns about a heat wave and sizes irrigation from ET0 minus rain', () => {
    const adv = farmAdvice(hot, irrigated, ['cotton'], ['cotton']);
    expect(adv.find((a) => a.id === 'heat-crops')).toBeTruthy();
    const water = adv.find((a) => a.id === 'water')!;
    expect(water.title).toContain('49'); // 7 days × 7 mm, no rain → 49 m³ per dunam
    expect(water.text).toContain('1960'); // × 40 dunam
  });

  it('says cotton can germinate at 24° soil', () => {
    const sow = farmAdvice(hot, irrigated, ['cotton'], ['cotton']).find((a) => a.id === 'sowing')!;
    expect(sow.level).toBe('good');
  });

  it('flags heat stress for Holstein cows and laying hens', () => {
    expect(livestockAdvice(hot, ['cattle'], true).find((a) => a.id === 'thi-cattle')?.level).toBe('bad');
    expect(poultryHouseAdvice(hot).find((a) => a.id === 'heat-poultry')).toBeTruthy();
  });

  it('sorts the most serious advice first', () => {
    const order = { bad: 0, warn: 1, info: 2, good: 3 };
    const levels = farmAdvice(hot, irrigated, ['olive'], []).map((a) => order[a.level]);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
  });

  it('keeps every confidence between 50 and 90', () => {
    for (const a of [...farmAdvice(hot, irrigated, ['wheat'], ['wheat']), ...livestockAdvice(hot, ['cattle', 'sheep', 'poultry'], false)]) {
      expect(a.confidence).toBeGreaterThanOrEqual(50);
      expect(a.confidence).toBeLessThanOrEqual(90);
      expect(a.source.length).toBeGreaterThan(3);
    }
  });
});

describe('advice from a real December forecast', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
  afterEach(() => vi.useRealTimers());

  it('gives water and spraying advice for a rain-fed field', () => {
    const w = parseMetNo(fixture, NOW);
    const ids = farmAdvice(w, { irrigation: 'rainfed', area_dunam: 40, previous_crops: ['wheat'] }, ['wheat'], ['wheat']).map((a) => a.id);
    expect(ids).toContain('water');
    expect(ids).toContain('spray');
  });
});
