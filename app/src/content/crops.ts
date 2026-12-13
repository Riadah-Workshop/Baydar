import type { Icon3DName } from '../components/Icon3D';
import type { Land } from '../lib/api/types';

/**
 * Crop and tree knowledge used by the recommendation engine.
 * Months are indexed from October (0 = تشرين الأول) to September (11 = أيلول),
 * matching the Syrian agricultural season.
 * Sources (see the Baydar guide for full references):
 *  - Sowing/harvest: USDA FAS, FAO Syria crop calendar, ICARDA (chickpea).
 *  - Zones: GCSAR / FAO agricultural stability zones.
 *  - Salinity thresholds (ECe, dS/m): FAO Irrigation & Drainage Paper 29 (Ayers & Westcot),
 *    approximate where the crop is not listed there.
 */
export type Stage = 'sow' | 'grow' | 'harvest' | 'rest';

export type Crop = {
  code: string;
  name: string;
  kind: 'field' | 'tree';
  icon?: Icon3DName;
  rainfedZones: number[];        // zones where it grows without irrigation
  needsIrrigation?: boolean;     // never rainfed (e.g. cotton)
  coastalOnly?: boolean;         // needs mild winters (citrus)
  ph: [number, number];
  salinityMax: number;           // ECe dS/m before yield loss becomes serious
  sow: number[];
  harvest: number[];
  confidence: number;            // 0..100 for the calendar & requirements
  source: string;
  note: string;
  tasks?: Partial<Record<number, string>>; // month-specific advice
};

export const MONTHS = [
  'تشرين الأول', 'تشرين الثاني', 'كانون الأول', 'كانون الثاني', 'شباط', 'آذار',
  'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول',
];
export const MONTHS_SHORT = ['ت١', 'ت٢', 'ك١', 'ك٢', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول'];

/** Calendar month (0 = January) → season index (0 = October). */
export const seasonIndex = (date = new Date()) => (date.getMonth() + 3) % 12;

export const CROPS: Crop[] = [
  { code: 'barley', name: 'الشعير', kind: 'field', icon: 'barley', rainfedZones: [1, 2, 3, 4], ph: [6, 8.5], salinityMax: 8,
    sow: [0, 1, 2], harvest: [7, 8], confidence: 90, source: 'USDA والفاو',
    note: 'يتحمل قلة المطر والملوحة، ويُحصد قبل القمح بنحو أسبوعين.' },
  { code: 'wheat', name: 'القمح', kind: 'field', icon: 'wheat', rainfedZones: [1, 2], ph: [6, 8.2], salinityMax: 6,
    sow: [0, 1, 2], harvest: [8, 9, 10], confidence: 90, source: 'USDA والفاو',
    note: 'المحصول الاستراتيجي الأول. في المنطقة الثانية يتأثر كثيراً بتأخر المطر.' },
  { code: 'lentil', name: 'العدس', kind: 'field', icon: 'lentil', rainfedZones: [1, 2], ph: [6, 8], salinityMax: 1.5,
    sow: [1, 2], harvest: [7], confidence: 70, source: 'إيكاردا',
    note: 'بقولية تثبّت الآزوت: ممتازة بعد سنة قمح أو شعير.' },
  { code: 'chickpea', name: 'الحمص الشتوي', kind: 'field', icon: 'chickpea', rainfedZones: [1, 2], ph: [6, 8.5], salinityMax: 1.5,
    sow: [2, 3], harvest: [7, 8], confidence: 85, source: 'إيكاردا',
    note: 'الأصناف الشتوية المقاومة للفحة رفعت الإنتاج 18% في المناطق الجافة و32% في غيرها.' },
  { code: 'cotton', name: 'القطن', kind: 'field', icon: 'cotton', rainfedZones: [], needsIrrigation: true, ph: [6, 8.5], salinityMax: 7.7,
    sow: [6, 7], harvest: [11, 0, 1], confidence: 70, source: 'تقويم الفاو',
    note: 'محصول صيفي يحتاج رياً منتظماً.' },
  { code: 'olive', name: 'الزيتون', kind: 'tree', rainfedZones: [1, 2], ph: [6.5, 8.5], salinityMax: 4,
    sow: [], harvest: [0, 1, 2, 3, 4], confidence: 80, source: 'وزارة الزراعة، CIHEAM، الفاو',
    note: 'أكثر من 70 صنفاً في سوريا؛ الزيتي والصوراني والدعيبلي والخضيري والقيسي نحو 90% منها.',
    tasks: {
      1: 'حراثة بعد القطاف لقتل عذارى ذبابة الزيتون في التربة.',
      3: 'التقليم بعد انتهاء القطاف وفتح قلب الشجرة للضوء.',
      4: 'التسميد حسب تحليل التربة قبل الإزهار.',
      6: 'الإزهار: أهم وقت لرية تكميلية إن توفر الماء.',
      8: 'علّق مصائد مراقبة ذبابة الزيتون.',
      9: 'تابع المصائد وتدخّل مبكراً عند ارتفاع الإصابة.',
    } },
  { code: 'pistachio', name: 'الفستق الحلبي', kind: 'tree', rainfedZones: [1, 2, 3], ph: [7, 8.5], salinityMax: 6,
    sow: [], harvest: [9, 10], confidence: 80, source: 'وزارة الزراعة عبر عنب بلدي',
    note: 'الجفاف يُسقط البراعم الثمرية؛ الشجرة الجديدة قد تحتاج 12 سنة لتثمر.' },
  { code: 'apple', name: 'التفاح', kind: 'tree', rainfedZones: [1], ph: [6, 7.5], salinityMax: 1,
    sow: [], harvest: [10, 11, 0], confidence: 75, source: 'وزارة الزراعة، الإسكوا',
    note: 'محصول المناطق المرتفعة: السويداء وريف دمشق وحمص.' },
  { code: 'grape', name: 'العنب', kind: 'tree', rainfedZones: [1, 2], ph: [6, 8], salinityMax: 1.5,
    sow: [], harvest: [10, 11, 0], confidence: 75, source: 'الإسكوا',
    note: 'أكبر مساحة فاكهة في السويداء.' },
  { code: 'almond', name: 'اللوز', kind: 'tree', rainfedZones: [1, 2], ph: [6.5, 8.5], salinityMax: 1.5,
    sow: [], harvest: [9, 10], confidence: 70, source: 'الإسكوا',
    note: 'يزهر مبكراً فيتأثر بصقيع الربيع.' },
  { code: 'fig', name: 'التين', kind: 'tree', rainfedZones: [1, 2, 3], ph: [6, 8.5], salinityMax: 4,
    sow: [], harvest: [9, 10, 11], confidence: 65, source: 'خبرة عامة، يحتاج مراجعة محلية',
    note: 'يتحمل الجفاف نسبياً.' },
  { code: 'pomegranate', name: 'الرمان', kind: 'tree', rainfedZones: [1], ph: [6, 8.5], salinityMax: 4,
    sow: [], harvest: [11, 0, 1], confidence: 65, source: 'خبرة عامة، يحتاج مراجعة محلية',
    note: 'يتحمل الملوحة المعتدلة.' },
  { code: 'citrus', name: 'الحمضيات', kind: 'tree', icon: 'citrus', rainfedZones: [1], coastalOnly: true, ph: [6, 7.5], salinityMax: 1.7,
    sow: [], harvest: [1, 2, 3, 4, 5, 6], confidence: 70, source: 'خبرة عامة، يحتاج تأكيداً من وزارة الزراعة',
    note: 'تحتاج شتاءً دافئاً وماءً وفيراً كالساحل.' },
];

const COASTAL = ['اللاذقية', 'طرطوس'];

export type Recommendation = {
  crop: Crop;
  fit: number;          // 0..100
  reasons: string[];
  confidence: number;   // lowered when soil data is missing
};

export function recommend(land: Pick<Land, 'irrigation' | 'stability_zone' | 'soil_ph' | 'soil_ec' | 'governorate' | 'previous_crops'>): Recommendation[] {
  const irrigated = land.irrigation !== 'rainfed';
  const zone = land.stability_zone ?? 2;
  const hasSoil = land.soil_ph != null || land.soil_ec != null;

  return CROPS.map((crop) => {
    let fit = 100;
    const reasons: string[] = [];

    if (crop.needsIrrigation && !irrigated) { fit -= 80; reasons.push('يحتاج رياً منتظماً وأرضك بعلية'); }
    else if (!irrigated && !crop.rainfedZones.includes(zone)) {
      fit -= 55; reasons.push(`أمطار منطقتك (${zone}) لا تكفيه بلا ري`);
    } else if (!irrigated) reasons.push('يناسب أمطار منطقتك');
    else reasons.push('الري متوفر');

    if (crop.coastalOnly && !COASTAL.includes(land.governorate ?? '')) { fit -= 60; reasons.push('يحتاج شتاءً دافئاً كالساحل'); }

    if (land.soil_ph != null) {
      if (land.soil_ph < crop.ph[0] - 0.3 || land.soil_ph > crop.ph[1] + 0.3) { fit -= 25; reasons.push(`حموضة التربة ${land.soil_ph} خارج المناسب (${crop.ph[0]}–${crop.ph[1]})`); }
      else if (land.soil_ph < crop.ph[0] || land.soil_ph > crop.ph[1]) { fit -= 10; reasons.push('حموضة التربة على الحد'); }
    }
    if (land.soil_ec != null) {
      if (land.soil_ec > crop.salinityMax * 1.5) { fit -= 35; reasons.push('ملوحة التربة عالية عليه'); }
      else if (land.soil_ec > crop.salinityMax) { fit -= 15; reasons.push('ملوحة التربة قد تخفض الإنتاج'); }
      else if (crop.salinityMax >= 6) reasons.push('يتحمل ملوحة تربتك');
    }

    // Rotation: avoid cereal after cereal, favour legumes after cereals.
    const prev = land.previous_crops ?? [];
    const cereals = ['wheat', 'barley'];
    const legumes = ['lentil', 'chickpea'];
    if (crop.kind === 'field' && prev.length) {
      if (cereals.includes(crop.code) && prev.some((p) => cereals.includes(p))) { fit -= 10; reasons.push('زرعت حبوباً العام الماضي: البقوليات أفضل للدورة'); }
      if (legumes.includes(crop.code) && prev.some((p) => cereals.includes(p))) { fit += 8; reasons.push('مناسب للدورة بعد الحبوب'); }
    }

    const confidence = Math.round(crop.confidence * (hasSoil ? 1 : 0.8));
    return { crop, fit: Math.max(0, Math.min(100, fit)), reasons, confidence };
  }).sort((a, b) => b.fit - a.fit);
}

export function stageOf(crop: Crop, i: number): Stage {
  if (crop.sow.includes(i)) return 'sow';
  if (crop.harvest.includes(i)) return 'harvest';
  if (crop.kind === 'tree') return 'grow';
  const first = crop.sow[0] ?? 0;
  const last = crop.harvest[0] ?? 0;
  const inSeason = first <= last ? i > first && i < last : i > first || i < last;
  return inSeason ? 'grow' : 'rest';
}

export const STAGE_TEXT: Record<Stage, { title: string; text: string; color: string }> = {
  sow: { title: 'وقت الزراعة', text: 'ازرع بعد أول مطرة جيدة، واستخدم بذاراً معتمداً، وسمّد حسب تحليل التربة.', color: '#2E7D5B' },
  grow: { title: 'وقت النمو والعناية', text: 'راقب الأعشاب والآفات، واطلب مهندساً إذا رأيت أعراضاً غريبة.', color: '#A7C9A0' },
  harvest: { title: 'وقت الحصاد / القطاف', text: 'احصد عند اكتمال النضج، وخزّن المحصول في مكان جاف ونظيف.', color: '#C8902E' },
  rest: { title: 'الأرض في راحة', text: 'حضّر الأرض للموسم القادم وخطط للدورة الزراعية.', color: '#E7E2D3' },
};

export function taskFor(crop: Crop, monthIdx: number) {
  const stage = stageOf(crop, monthIdx);
  return { stage, title: STAGE_TEXT[stage].title, text: crop.tasks?.[monthIdx] ?? STAGE_TEXT[stage].text };
}

export const cropByCode = (code: string) => CROPS.find((c) => c.code === code);
