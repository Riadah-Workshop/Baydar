import { describe, expect, it } from 'vitest';
import type { Animal, AnimalEvent, HatchBatch, Land, PoultryHouse } from '../../src/lib/api/types';
import { DEFAULT_SETTINGS, at, buildReminders, whenLabel } from '../../src/lib/reminders';

const now = new Date(2026, 11, 14, 10, 0); // 14 Dec 2026, 10:00
const animal = (p: Partial<Animal>): Animal => ({ id: 'a1', owner_id: 'u', species: 'cattle', tag: 'B-7', breed: 'هولشتاين', sex: 'female', birth_date: null,
  age_estimate_months: 40, head_count: 1, isolated: false, created_at: '', ...p } as Animal);
const ev = (p: Partial<AnimalEvent>): AnimalEvent => ({ id: Math.random().toString(36), animal_id: 'a1', kind: 'note', title: 'x', details: null,
  withdrawal_days: null, occurred_on: '2026-12-01', due_on: null, created_by: 'u', created_at: '2026-12-01T00:00:00Z', ...p });

describe('reminders', () => {
  it('next dose and withdrawal end, at the morning time', () => {
    const r = buildReminders({ animals: [animal({})], events: [
      ev({ kind: 'vaccination', title: 'الحمى القلاعية', due_on: '2027-01-10' }),
      ev({ kind: 'treatment', title: 'أوكسي تتراسيكلين', occurred_on: '2026-12-12', withdrawal_days: 7 }),
      ev({ kind: 'vaccination', title: 'قديم', due_on: '2026-12-01' }),
    ] }, DEFAULT_SETTINGS, now);
    const due = r.find((x) => x.kind === 'due')!;
    expect(due.at).toEqual(new Date(2027, 0, 10, 8, 0));
    expect(due.body).toBe('الحمى القلاعية');
    expect(r.filter((x) => x.kind === 'due')).toHaveLength(1); // past dates dropped
    expect(r.find((x) => x.kind === 'withdrawal')!.at).toEqual(new Date(2026, 11, 19, 8, 0));
  });

  it('expected heat the day before, rolling forward cycles; breeding window after birth', () => {
    const heat = buildReminders({ animals: [animal({})], events: [ev({ kind: 'heat', occurred_on: '2026-11-10' })] }, DEFAULT_SETTINGS, now);
    // 10 Nov + 21 = 1 Dec (past) → 22 Dec; reminder on 21 Dec
    expect(heat.find((x) => x.kind === 'heat')!.at).toEqual(new Date(2026, 11, 21, 8, 0));
    const birth = buildReminders({ animals: [animal({})], events: [ev({ kind: 'heat', occurred_on: '2026-11-10' }), ev({ kind: 'birth', occurred_on: '2026-11-20' })] }, DEFAULT_SETTINGS, now);
    expect(birth.some((x) => x.kind === 'heat')).toBe(false); // gave birth after the heat
    expect(birth.find((x) => x.kind === 'breeding')!.at).toEqual(new Date(2027, 0, 9, 8, 0)); // +50 days
  });

  it('monthly vaccines for the species kept', () => {
    const r = buildReminders({ animals: [animal({ species: 'sheep' })], events: [] }, DEFAULT_SETTINGS, now);
    const v = r.filter((x) => x.kind === 'vaccine');
    expect(v.every((x) => x.at.getDate() === 1 && x.at.getHours() === 8)).toBe(true);
  });

  it('hatchery stages and the daily poultry record', () => {
    const batch = { id: 'b1', owner_id: 'u', name: 'دفعة 15', source_house_id: null, set_on: '2026-12-10', eggs_set: 4800, infertile: null, hatched: null,
      status: 'incubating', notes: null, created_at: '' } as HatchBatch;
    const r = buildReminders({ batches: [batch, { ...batch, id: 'b2', status: 'done' }], houses: [{ id: 'h1' } as PoultryHouse] }, DEFAULT_SETTINGS, now);
    const hatch = r.filter((x) => x.kind === 'hatch');
    expect(hatch.map((x) => x.at.getDate())).toEqual([17, 24, 28, 31]); // day 7, 14, 18, 21
    const log = r.find((x) => x.kind === 'poultry_log')!;
    expect(log.daily).toBe(true);
    expect(log.at.getHours()).toBe(19);
  });

  it('respects switched-off kinds and custom times', () => {
    const r = buildReminders({ houses: [{ id: 'h1' } as PoultryHouse] }, { ...DEFAULT_SETTINGS, off: { poultry_log: true } }, now);
    expect(r).toHaveLength(0);
  });

  it('field tasks on the 1st of the coming months', () => {
    const land = { id: 'l1', name: 'حقل تل تمر', irrigation: 'rainfed', stability_zone: 2, soil_ph: 7.8, soil_ec: 1, governorate: 'الحسكة', previous_crops: [] } as unknown as Land;
    const r = buildReminders({ lands: [land] }, DEFAULT_SETTINGS, now).filter((x) => x.kind === 'crop');
    expect(r.map((x) => x.at)).toEqual([new Date(2027, 0, 1, 8, 0), new Date(2027, 1, 1, 8, 0)]);
    expect(r[0].title).toContain('حقل تل تمر');
  });

  it('custom reminders repeat weekly or monthly from their first date', () => {
    const r = buildReminders({ custom: [
      { id: 'c1', title: 'ري', date: '2026-12-01', time: '06:00', repeat: 'weekly' },
      { id: 'c2', title: 'دفعة القرض', date: '2026-10-05', time: '08:00', repeat: 'monthly' },
      { id: 'c3', title: 'مرة', date: '2026-12-13', time: '08:00', repeat: 'none' },
    ] }, DEFAULT_SETTINGS, now);
    expect(r.map((x) => x.title)).toEqual(['ري', 'دفعة القرض']); // past one-off dropped
    expect(r[0].at).toEqual(new Date(2026, 11, 15, 6, 0));
    expect(r[1].at).toEqual(new Date(2027, 0, 5, 8, 0));
  });

  it('labels when', () => {
    expect(whenLabel(at('2026-12-14', '19:00'), now)).toBe('اليوم 19:00');
    expect(whenLabel(at('2026-12-15', '08:00'), now)).toBe('غداً 08:00');
    expect(whenLabel(at('2027-02-01', '08:00'), now)).toBe('2027-02-01 08:00');
  });
});
