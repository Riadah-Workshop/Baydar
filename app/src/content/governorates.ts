// Agricultural stability zones (source: GCSAR, FAO). The default per region is only a
// starting guess ("تقديري"); the farmer can change it, and the land screen explains the zones.
import { DEFAULT_COUNTRY, regionPoint, regionsOf } from './places';

/** Syria's governorates (kept for older code); other countries come from places.ts. */
export const GOVERNORATES: { name: string; defaultZone: number; lat: number; lon: number }[] =
  regionsOf('SY').map((r) => ({ name: r.name, defaultZone: r.zone, lat: r.lat, lon: r.lon }));

/** Weather point for a governorate of the given country (Syria if not given). */
export const govPoint = (name: string | null | undefined, country: string | null | undefined = DEFAULT_COUNTRY) => regionPoint(country, name);

export const ZONES: Record<number, string> = {
  1: 'الأولى: أكثر من 350 مم مطر',
  2: 'الثانية: 250–350 مم',
  3: 'الثالثة: نحو 250 مم',
  4: 'الرابعة: 200–250 مم (شعير ورعي)',
  5: 'الخامسة: البادية (أقل من 200 مم)',
};
