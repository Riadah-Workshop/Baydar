import { api, type Land } from './api';
import type { Boundary, LandPlace } from './landShape';

/** All my lands with their corners, for the map (other lands shown faintly) and the duplicate check. */
export async function myLandPlaces(): Promise<(LandPlace & { land: Land })[]> {
  const [lands, corners] = await Promise.all([api.listLands(), api.listMyCorners().catch(() => [])]);
  const by = new Map<string, Boundary>();
  for (const c of corners) { const b = by.get(c.land_id) ?? []; b.push([Number(c.latitude), Number(c.longitude)]); by.set(c.land_id, b); }
  return lands.map((l) => ({ id: l.id, name: l.name, latitude: l.latitude, longitude: l.longitude, corners: by.get(l.id) ?? [], land: l }));
}
