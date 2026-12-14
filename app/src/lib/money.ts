import type { Currency, MoneyEntry, MoneyKind, MoneyScope, MoneyUnit } from './api/types';

export const CURRENCIES: { code: Currency; label: string }[] = [
  { code: 'SYP', label: 'ليرة سورية' }, { code: 'IQD', label: 'دينار عراقي' }, { code: 'JOD', label: 'دينار أردني' },
  { code: 'LBP', label: 'ليرة لبنانية' }, { code: 'ILS', label: 'شيكل' }, { code: 'SAR', label: 'ريال سعودي' },
  { code: 'AED', label: 'درهم إماراتي' }, { code: 'KWD', label: 'دينار كويتي' }, { code: 'QAR', label: 'ريال قطري' },
  { code: 'BHD', label: 'دينار بحريني' }, { code: 'OMR', label: 'ريال عماني' }, { code: 'YER', label: 'ريال يمني' },
  { code: 'EGP', label: 'جنيه مصري' }, { code: 'USD', label: 'دولار' }, { code: 'EUR', label: 'يورو' }, { code: 'TRY', label: 'ليرة تركية' },
];
export const CURRENCY_SHORT: Record<Currency, string> = {
  SYP: 'ل.س', IQD: 'د.ع', JOD: 'د.أ', LBP: 'ل.ل', ILS: '₪', SAR: 'ر.س', AED: 'د.إ', KWD: 'د.ك', QAR: 'ر.ق', BHD: 'د.ب',
  OMR: 'ر.ع', YER: 'ر.ي', EGP: 'ج.م', USD: '$', EUR: '€', TRY: 'ل.ت',
};
/** The farmer's own currency first, then the dollar, then the rest. */
export const currenciesFor = (own: Currency) => [own, ...(own === 'USD' ? [] : ['USD' as Currency])]
  .map((c) => CURRENCIES.find((x) => x.code === c)!)
  .concat(CURRENCIES.filter((x) => x.code !== own && x.code !== 'USD'));

export const CATEGORY_LABEL: Record<string, string> = {
  seed: 'بذار وشتول', fertilizer: 'سماد', pesticide: 'مبيدات', irrigation: 'ري (ماء أو مازوت المضخة)', feed: 'علف', medicine: 'أدوية ولقاحات',
  vet: 'طبيب بيطري', labour: 'عمال', fuel: 'محروقات', rent: 'إيجار', equipment: 'معدات وصيانة', stock: 'شراء حيوانات أو صيصان', transport: 'نقل',
  crop: 'بيع محصول', milk: 'بيع حليب', eggs: 'بيع بيض', hatching_eggs: 'بيع بيض تفقيس', chicks: 'بيع صيصان', animal_sale: 'بيع حيوانات',
  bird_sale: 'بيع طيور', wool: 'صوف وجلود', manure: 'بيع سماد عضوي', support: 'دعم أو منحة', other: 'أخرى',
};

/** Which categories make sense for each place, so the list stays short. */
const COSTS: Record<MoneyScope, string[]> = {
  farm: ['labour', 'fuel', 'rent', 'equipment', 'transport', 'other'],
  land: ['seed', 'fertilizer', 'pesticide', 'irrigation', 'labour', 'fuel', 'rent', 'equipment', 'transport', 'other'],
  herd: ['feed', 'medicine', 'vet', 'stock', 'labour', 'fuel', 'transport', 'other'],
  poultry: ['feed', 'medicine', 'vet', 'stock', 'labour', 'fuel', 'equipment', 'transport', 'other'],
};
const INCOME: Record<MoneyScope, string[]> = {
  farm: ['support', 'other'],
  land: ['crop', 'support', 'other'],
  herd: ['milk', 'animal_sale', 'wool', 'manure', 'support', 'other'],
  poultry: ['eggs', 'hatching_eggs', 'chicks', 'bird_sale', 'manure', 'support', 'other'],
};
export const categoriesFor = (kind: MoneyKind, scope: MoneyScope) => (kind === 'cost' ? COSTS : INCOME)[scope];

export const UNIT_LABEL: Record<MoneyUnit, string> = {
  kg: 'كغ', ton: 'طن', litre: 'ليتر', egg: 'بيضة', tray: 'طبق', head: 'رأس', bag: 'كيس', hour: 'ساعة', day: 'يوم', dunam: 'دونم',
};
export const SCOPE_LABEL: Record<MoneyScope, string> = { farm: 'المزرعة عامة', land: 'أرض', herd: 'القطيع', poultry: 'المدجنة' };

export type Totals = { cost: number; income: number; profit: number };
const zero = (): Totals => ({ cost: 0, income: 0, profit: 0 });
const add = (t: Totals, e: MoneyEntry) => {
  if (e.kind === 'cost') t.cost += e.amount; else t.income += e.amount;
  t.profit = t.income - t.cost;
};

/** Key of the place a line belongs to: 'farm', 'herd', 'land:<id>', 'poultry:<id>' (or 'land:' if the field was deleted). */
export const placeKey = (e: Pick<MoneyEntry, 'scope' | 'land_id' | 'house_id'>) =>
  e.scope === 'land' ? `land:${e.land_id ?? ''}` : e.scope === 'poultry' ? `poultry:${e.house_id ?? ''}` : e.scope;

export type Summary = {
  byCurrency: Partial<Record<Currency, Totals>>; // amounts in different currencies are never added together
  byPlace: Record<string, Partial<Record<Currency, Totals>>>;
  byCategory: Partial<Record<Currency, Record<string, number>>>; // costs and income separately by sign: income positive, cost negative
  count: number;
};

export function summarize(entries: MoneyEntry[], from?: string, to?: string): Summary {
  const out: Summary = { byCurrency: {}, byPlace: {}, byCategory: {}, count: 0 };
  for (const e of entries) {
    if ((from && e.occurred_on < from) || (to && e.occurred_on > to)) continue;
    out.count++;
    add((out.byCurrency[e.currency] ??= zero()), e);
    add(((out.byPlace[placeKey(e)] ??= {})[e.currency] ??= zero()), e);
    const cats = (out.byCategory[e.currency] ??= {});
    cats[e.category] = (cats[e.category] ?? 0) + (e.kind === 'cost' ? -e.amount : e.amount);
  }
  return out;
}

export type Period = 'month' | 'season' | 'year' | 'all';
export const PERIOD_LABEL: Record<Period, string> = { month: 'هذا الشهر', season: 'هذا الموسم', year: 'هذه السنة', all: 'كل الوقت' };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/**
 * Date range of a period. The farming season in the region runs from autumn sowing
 * (1 September) to the end of summer harvest (31 August).
 */
export function periodRange(p: Period, today = new Date()): { from?: string; to?: string } {
  const y = today.getFullYear(), m = today.getMonth();
  if (p === 'month') return { from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0)) };
  if (p === 'year') return { from: `${y}-01-01`, to: `${y}-12-31` };
  if (p === 'season') { const start = m >= 8 ? y : y - 1; return { from: `${start}-09-01`, to: `${start + 1}-08-31` }; }
  return {};
}

/** 1250000 → «1,250,000» with Arabic digits; keeps up to 2 decimals. */
export const fmtMoney = (n: number, c: Currency) =>
  `${n.toLocaleString('ar', { maximumFractionDigits: 2 })} ${CURRENCY_SHORT[c]}`;

/** Price per unit, when a quantity was written: «سعر الكغ 1,250 ل.س». */
export const unitPrice = (e: Pick<MoneyEntry, 'amount' | 'quantity' | 'unit' | 'currency'>) =>
  e.quantity && e.unit ? `سعر ال${UNIT_LABEL[e.unit]} ${fmtMoney(Math.round((e.amount / e.quantity) * 100) / 100, e.currency)}` : null;
