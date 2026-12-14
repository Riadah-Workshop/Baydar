import { govPoint } from '../content/governorates';
import { api, type Land, type LandPoint } from './api';
import { getElevation, type ElevationGrid } from './elevation';
import { bounds, centroidLL, toLocal, type LatLon, type XY } from './geo';

export type LandModel = {
  land: Land;
  points: LandPoint[];
  corners: LandPoint[];
  origin: LatLon;
  poly: XY[];
  spots: { pt: LandPoint; p: XY }[];
  grid: ElevationGrid | null;
};

export const KIND_LABEL: Record<LandPoint['kind'], string> = {
  corner: 'زاوية', soil: 'تربة', tree: 'شجرة', water: 'ماء أو بئر', rock: 'صخور', entrance: 'مدخل', note: 'ملاحظة',
};

export const SPOT_LABELS = ['أ', 'ب', 'ج', 'د', 'ه', 'و', 'ز', 'ح', 'ط', 'ي'];

/** The land, its walked points in local metres, and the elevation under it (when it has at least 3 corners). */
export async function loadLandModel(id: string): Promise<LandModel | null> {
  const land = await api.getLand(id);
  if (!land) return null;
  const [points, me] = await Promise.all([api.listLandPoints(id), api.getMyProfile().catch(() => null)]);
  const corners = points.filter((p) => p.kind === 'corner').sort((a, b) => a.seq - b.seq);
  const ll = corners.map((c) => ({ lat: c.latitude, lon: c.longitude }));
  const origin = ll.length ? centroidLL(ll)
    : land.latitude != null && land.longitude != null ? { lat: land.latitude, lon: land.longitude }
    : govPoint(land.governorate, me?.country) ?? { lat: 34.8, lon: 38.9 };
  const poly = ll.map((p) => toLocal(p, origin));
  const spots = points.filter((p) => p.kind !== 'corner').map((pt) => ({ pt, p: toLocal({ lat: pt.latitude, lon: pt.longitude }, origin) }));
  const grid = poly.length >= 3 ? await getElevation(origin, bounds(poly)) : null;
  return { land, points, corners, origin, poly, spots, grid };
}
