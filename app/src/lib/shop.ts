import { FORMS, TYPES, type CropType, type Form } from '../content/catalog';
import { CURRENCY_SHORT } from './money';
import type { PriceItem, SellerShop, ShopService } from './api/types';

export const SERVICES: Record<ShopService, string> = {
  delivery: 'توصيل',
  fertilizer: 'أسمدة',
  pesticides: 'مبيدات ومستلزمات وقاية',
  irrigation: 'مستلزمات ري',
  tools: 'أدوات ومعدات زراعية',
  advice: 'استشارة زراعية',
  nursery: 'مشتل (يُكثّر الأشتال بنفسه)',
  grafting: 'تطعيم الأشجار',
  landscaping: 'تنسيق حدائق',
  soil_test: 'فحص تربة',
};

const count = (n: number) => (n === 1 ? 'صنف واحد' : n === 2 ? 'صنفان' : n <= 10 ? `${n} أصناف` : `${n} صنفاً`);

/** The price as people say it: "4,500 ل.س / كغ". */
export function priceText(p: Pick<PriceItem, 'price' | 'unit' | 'currency'>) {
  if (p.price == null) return 'السعر عند الطلب';
  const n = p.price.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return `${n} ${p.currency ? CURRENCY_SHORT[p.currency] ?? p.currency : ''}${p.unit ? ` / ${p.unit}` : ''}`.replace(/\s+/g, ' ').trim();
}

/** What a shop sells, by type of planting: "حبوب: بذور (صنفان)". */
export function sellsLines(prices: PriceItem[]): string[] {
  const out: string[] = [];
  for (const t of TYPES) {
    const rows = prices.filter((p) => p.crop_type === t.id);
    if (!rows.length) continue;
    const forms = [...new Set(rows.map((r) => r.form))].map((f) => FORMS[f as Form].name).join(' و');
    out.push(`${t.name}: ${forms} (${count(new Set(rows.map((r) => r.item_code)).size)})`);
  }
  return out;
}

/** The shop described in plain sentences, written by the app from what the seller ticked. */
export function shopSummary(shop: SellerShop, prices: PriceItem[]): string {
  const where = [shop.governorate, shop.city, shop.address].filter(Boolean).join('، ');
  const parts = [`${shop.shop_name}${where ? ` في ${where}` : ''}.`];
  const sells = sellsLines(prices);
  if (sells.length) parts.push(`يبيع ${sells.join('؛ ')}.`);
  if (shop.services.length) parts.push(`ويقدّم: ${shop.services.map((s) => SERVICES[s].split(' (')[0]).join('، ')}.`);
  if (shop.hours) parts.push(`الدوام: ${shop.hours}.`);
  return parts.join(' ');
}

/** Distance in km between two points (great circle). */
export function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export const distanceText = (d: number) => (d < 1 ? 'أقل من 1 كم' : `${d < 10 ? d.toFixed(1) : Math.round(d)} كم`);

export const pointMapUrl = (lat: number, lon: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;

/** Maps link for the shop (pin on its location, or a search for its name and place). */
export function shopMapUrl(shop: SellerShop) {
  if (shop.latitude != null && shop.longitude != null) return pointMapUrl(shop.latitude, shop.longitude);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([shop.shop_name, shop.address, shop.governorate].filter(Boolean).join(' '))}`;
}

export const typeName = (t: CropType) => TYPES.find((x) => x.id === t)?.name ?? t;
