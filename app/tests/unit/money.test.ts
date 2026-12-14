import { describe, expect, it } from 'vitest';
import type { MoneyEntry } from '../../src/lib/api/types';
import { categoriesFor, fmtMoney, periodRange, placeKey, summarize, unitPrice } from '../../src/lib/money';

let n = 0;
const e = (p: Partial<MoneyEntry>): MoneyEntry => ({
  id: `m${++n}`, owner_id: 'u', kind: 'cost', amount: 100, currency: 'SYP', category: 'seed', scope: 'land', land_id: 'L1',
  animal_id: null, house_id: null, quantity: null, unit: null, occurred_on: '2026-10-01', note: null, created_at: '', ...p,
});

describe('farm money', () => {
  const rows = [
    e({ amount: 1000, category: 'seed' }),
    e({ amount: 500, category: 'fertilizer' }),
    e({ kind: 'income', amount: 4000, category: 'crop', occurred_on: '2027-06-20' }),
    e({ scope: 'herd', land_id: null, kind: 'income', amount: 300, category: 'milk', currency: 'USD' }),
    e({ scope: 'farm', land_id: null, amount: 200, category: 'transport', occurred_on: '2026-08-15' }),
  ];

  it('totals costs, income and profit, never mixing currencies', () => {
    const s = summarize(rows);
    expect(s.byCurrency.SYP).toEqual({ cost: 1700, income: 4000, profit: 2300 });
    expect(s.byCurrency.USD).toEqual({ cost: 0, income: 300, profit: 300 });
    expect(s.count).toBe(5);
  });

  it('splits profit by place and spending by category', () => {
    const s = summarize(rows);
    expect(s.byPlace['land:L1'].SYP!.profit).toBe(2500);
    expect(s.byPlace.farm.SYP!.profit).toBe(-200);
    expect(s.byPlace.herd.USD!.income).toBe(300);
    expect(s.byCategory.SYP).toMatchObject({ seed: -1000, fertilizer: -500, crop: 4000 });
  });

  it('keeps only the chosen dates', () => {
    const season = periodRange('season', new Date(2026, 11, 14));
    expect(season).toEqual({ from: '2026-09-01', to: '2027-08-31' });
    const s = summarize(rows, season.from, season.to);
    expect(s.count).toBe(4); // the August transport belongs to last season
    expect(periodRange('season', new Date(2027, 2, 1)).from).toBe('2026-09-01');
    expect(periodRange('month', new Date(2026, 1, 10))).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(periodRange('all')).toEqual({});
  });

  it('names a deleted field and a whole-poultry line', () => {
    expect(placeKey({ scope: 'land', land_id: null, house_id: null })).toBe('land:');
    expect(placeKey({ scope: 'poultry', land_id: null, house_id: null })).toBe('poultry:');
  });

  it('offers categories that fit the place', () => {
    expect(categoriesFor('income', 'poultry')).toContain('eggs');
    expect(categoriesFor('income', 'land')).not.toContain('eggs');
    expect(categoriesFor('cost', 'herd')).toContain('feed');
  });

  it('shows price per unit', () => {
    expect(unitPrice({ amount: 1600000, quantity: 800, unit: 'kg', currency: 'SYP' })).toContain('سعر الكغ');
    expect(unitPrice({ amount: 10, quantity: null, unit: null, currency: 'USD' })).toBeNull();
    expect(fmtMoney(1150, 'USD')).toContain('$');
  });
});
