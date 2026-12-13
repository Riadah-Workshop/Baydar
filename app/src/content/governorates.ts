// The 14 governorates and a rough default agricultural stability zone.
// The default is only a starting guess ("تقديري"); the farmer can change it,
// and the land screen explains the zones (source: GCSAR, FAO).
export const GOVERNORATES: { name: string; defaultZone: number; lat: number; lon: number }[] = [
  { name: 'دمشق', lat: 33.513, lon: 36.292, defaultZone: 3 },
  { name: 'ريف دمشق', lat: 33.57, lon: 36.4, defaultZone: 3 },
  { name: 'حلب', lat: 36.202, lon: 37.134, defaultZone: 2 },
  { name: 'إدلب', lat: 35.931, lon: 36.634, defaultZone: 1 },
  { name: 'حماة', lat: 35.132, lon: 36.757, defaultZone: 2 },
  { name: 'حمص', lat: 34.733, lon: 36.723, defaultZone: 2 },
  { name: 'اللاذقية', lat: 35.523, lon: 35.792, defaultZone: 1 },
  { name: 'طرطوس', lat: 34.889, lon: 35.887, defaultZone: 1 },
  { name: 'الحسكة', lat: 36.507, lon: 40.747, defaultZone: 2 },
  { name: 'الرقة', lat: 35.952, lon: 39.009, defaultZone: 4 },
  { name: 'دير الزور', lat: 35.336, lon: 40.141, defaultZone: 5 },
  { name: 'درعا', lat: 32.626, lon: 36.106, defaultZone: 2 },
  { name: 'السويداء', lat: 32.709, lon: 36.566, defaultZone: 1 },
  { name: 'القنيطرة', lat: 33.126, lon: 35.824, defaultZone: 1 },
];

/** Weather point for a governorate: its main city. A land with its own location uses that instead. */
export const govPoint = (name: string | null | undefined) => {
  const g = GOVERNORATES.find((x) => x.name === name);
  return g ? { lat: g.lat, lon: g.lon } : null;
};

export const ZONES: Record<number, string> = {
  1: 'الأولى: أكثر من 350 مم مطر',
  2: 'الثانية: 250–350 مم',
  3: 'الثالثة: نحو 250 مم',
  4: 'الرابعة: 200–250 مم (شعير ورعي)',
  5: 'الخامسة: البادية (أقل من 200 مم)',
};
