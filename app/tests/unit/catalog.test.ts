import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOG, FORMS, TYPES, itemByCode, itemsOfType } from '../../src/content/catalog';
import { cropByCode } from '../../src/content/crops';
import { plantByCode } from '../../src/content/plants';
import type { PriceItem, SellerShop } from '../../src/lib/api/types';
import { distanceText, km, priceText, sellsLines, shopSummary } from '../../src/lib/shop';

const migration = readFileSync(join(__dirname, '../../../supabase/migrations/20261222002000_seller_shops.sql'), 'utf8');
const listIn = (sql: string, column: string) => {
  const m = new RegExp(`${column} in\\s*\\(([^)]*)\\)`).exec(sql);
  return (m ? m[1] : '').split(',').map((x) => x.trim().replace(/'/g, '')).filter(Boolean).sort();
};

describe('crop catalog (FAO crop classification)', () => {
  it('has every type the farmer asked for, each with items', () => {
    for (const t of TYPES) expect(itemsOfType(t.id).length, t.name).toBeGreaterThan(0);
    const names = TYPES.map((t) => t.name).join(' ');
    for (const word of ['حبوب', 'حنطة', 'خضار', 'فواكه', 'بقوليات', 'زهور', 'ورود', 'أعلاف']) expect(names).toContain(word);
    for (const code of ['wheat', 'barley', 'lentil', 'chickpea', 'tomato', 'garden_rose', 'tulip', 'carnation', 'olive', 'date_palm', 'cotton', 'sugar_beet', 'alfalfa']) {
      expect(itemByCode(code), code).toBeTruthy();
    }
  });

  it('codes are unique, every item can be sold in some form and says how long it takes', () => {
    expect(new Set(CATALOG.map((c) => c.code)).size).toBe(CATALOG.length);
    for (const c of CATALOG) {
      expect(c.forms.length, c.code).toBeGreaterThan(0);
      expect(c.cycle.length, c.code).toBeGreaterThan(4);
      expect(c.code).toMatch(/^[a-z_]{2,40}$/);
    }
  });

  it('every guide link opens an existing guide page or field-crop calendar', () => {
    for (const c of CATALOG.filter((x) => x.guide)) {
      const [kind, code] = c.guide!.split(':');
      if (kind === 'plant') expect(plantByCode(code), c.code).toBeTruthy();
      else expect(cropByCode(code), c.code).toBeTruthy();
    }
  });

  it('the database accepts exactly the app\'s types and forms', () => {
    expect(listIn(migration, 'crop_type')).toEqual(TYPES.map((t) => t.id).sort());
    expect(listIn(migration, 'form')).toEqual((Object.keys(FORMS)).sort());
  });
});

describe('seller shop text', () => {
  const shop: SellerShop = {
    seller_id: 's', shop_name: 'مشتل الجزيرة', country: 'SY', governorate: 'الحسكة', address: 'تل تمر', latitude: 36.65, longitude: 40.37,
    contact_phone: '963988888888', whatsapp: true, hours: '7 صباحاً – 7 مساءً', services: ['delivery', 'fertilizer'], about: null, updated_at: '2026-12-20',
  };
  const p = (item_code: string, crop_type: PriceItem['crop_type'], form: PriceItem['form'], price: number | null, unit = 'كغ'): PriceItem =>
    ({ id: item_code + form, seller_id: 's', item_code, crop_type, form, name: item_code, price, unit, currency: 'SYP', active: true });
  const prices = [p('wheat', 'cereal', 'seed', 4500), p('barley', 'cereal', 'seed', 3800), p('tomato', 'veg', 'seedling', 350, 'شتلة'), p('tomato', 'veg', 'seed', null, 'ظرف')];

  it('describes the shop by itself from what the seller ticked', () => {
    expect(sellsLines(prices)).toEqual(['حبوب (حنطة وشعير وذرة): بذور (صنفان)', 'خضار: أشتال وبذور (صنف واحد)']);
    const text = shopSummary(shop, prices);
    expect(text).toContain('مشتل الجزيرة في الحسكة، تل تمر.');
    expect(text).toContain('يبيع حبوب');
    expect(text).toContain('ويقدّم: توصيل، أسمدة.');
    expect(text).toContain('الدوام: 7 صباحاً – 7 مساءً.');
  });

  it('prices and distances read naturally', () => {
    expect(priceText(prices[0])).toBe('4,500 ل.س / كغ');
    expect(priceText(prices[3])).toBe('السعر عند الطلب');
    const d = km({ lat: 36.65, lon: 40.37 }, { lat: 36.5, lon: 40.75 });
    expect(d).toBeGreaterThan(35); expect(d).toBeLessThan(40);
    expect(distanceText(0.4)).toBe('أقل من 1 كم');
    expect(distanceText(3.26)).toBe('3.3 كم');
  });
});
