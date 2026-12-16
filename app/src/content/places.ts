import type { Currency } from '../lib/api/types';
import data from './places.json';

/**
 * Countries of the Arab Middle East and their governorates (or regions, emirates, municipalities),
 * with the main city of each for weather. `zone` is a rough rainfall zone (1 wet … 5 desert) used
 * as a first guess for rain-fed farming; the farmer can change it.
 * The same file is copied for the server in supabase/functions/_shared/places.json (a test keeps them equal).
 */
export type Region = { name: string; lat: number; lon: number; zone: number };
export type CountryPlaces = { code: string; name: string; currency: Currency; symbol: string; regionWord: string; regions: Region[] };

export const PLACES = data as CountryPlaces[];
export const DEFAULT_COUNTRY = 'SY';
const FLAGS: Record<string, string> = { SY: '🇸🇾', IQ: '🇮🇶', JO: '🇯🇴', LB: '🇱🇧', PS: '🇵🇸', SA: '🇸🇦', AE: '🇦🇪', KW: '🇰🇼', QA: '🇶🇦', BH: '🇧🇭', OM: '🇴🇲', YE: '🇾🇪', EG: '🇪🇬' };
export const flagOf = (code: string | null | undefined) => FLAGS[code ?? ''] ?? '';

export const countryOf = (code: string | null | undefined) => PLACES.find((c) => c.code === code) ?? PLACES.find((c) => c.code === DEFAULT_COUNTRY)!;
export const regionsOf = (code: string | null | undefined) => countryOf(code).regions;
export const currencyOf = (code: string | null | undefined): Currency => countryOf(code).currency;

/** Weather point for a governorate: its main city. A land with its own location uses that instead. */
export function regionPoint(country: string | null | undefined, name: string | null | undefined) {
  const r = regionsOf(country).find((x) => x.name === name);
  return r ? { lat: r.lat, lon: r.lon } : null;
}
export const regionZone = (country: string | null | undefined, name: string | null | undefined) => regionsOf(country).find((x) => x.name === name)?.zone;

/**
 * Climate of a governorate, for planting calendars. Rough classes from the Köppen map of the region:
 *  med  = Mediterranean coast (mild rainy winter), cont = inland with frosty winters and hot summers,
 *  hot  = hot desert with warm winters, high = highlands above about 1500 m, trop = hot humid lowlands.
 */
export type Climate = 'med' | 'cont' | 'hot' | 'high' | 'trop';
const COUNTRY_CLIMATE: Record<string, Climate> = { SY: 'cont', IQ: 'hot', JO: 'cont', LB: 'med', PS: 'med', SA: 'hot', AE: 'hot', KW: 'hot', QA: 'hot', BH: 'hot', OM: 'hot', YE: 'hot', EG: 'hot' };
const REGION_CLIMATE: Record<string, Record<string, Climate>> = {
  SY: { 'اللاذقية': 'med', 'طرطوس': 'med' },
  IQ: { 'نينوى': 'cont', 'أربيل': 'cont', 'السليمانية': 'cont', 'دهوك': 'cont', 'حلبجة': 'cont', 'كركوك': 'cont' },
  JO: { 'العقبة': 'hot' },
  LB: { 'البقاع': 'cont', 'بعلبك الهرمل': 'cont' },
  PS: { 'أريحا والأغوار': 'hot' },
  SA: { 'عسير': 'high', 'الباحة': 'high', 'جازان': 'trop', 'تبوك': 'cont', 'حائل': 'cont', 'الحدود الشمالية': 'cont', 'الجوف': 'cont' },
  OM: { 'ظفار': 'trop' },
  YE: Object.fromEntries([
    ...['أمانة العاصمة', 'صنعاء', 'تعز', 'إب', 'ذمار', 'صعدة', 'حجة', 'عمران', 'المحويت', 'ريمة', 'البيضاء', 'الضالع'].map((n) => [n, 'high' as Climate]),
    ...['عدن', 'الحديدة', 'لحج', 'أبين', 'سقطرى'].map((n) => [n, 'trop' as Climate]),
  ]),
  EG: { 'الإسكندرية': 'med', 'مطروح': 'med', 'شمال سيناء': 'med' },
};
export function climateOf(country: string | null | undefined, region: string | null | undefined): Climate {
  const c = countryOf(country).code;
  return (region && REGION_CLIMATE[c]?.[region]) || COUNTRY_CLIMATE[c] || 'cont';
}
