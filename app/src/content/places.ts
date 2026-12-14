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
