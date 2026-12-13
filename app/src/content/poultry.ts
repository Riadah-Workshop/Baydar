// Layer houses and hatcheries: standards, design rules and advice.
// Sources: Hy-Line Brown and Lohmann Brown-Classic management guides (performance standards);
// EU Directive 1999/74/EC (space per hen); FAO Poultry Development Review (2013);
// Aviagen/Cobb/Hy-Line hatchery guides; Petersime incubation guide.
// Curves are rounded averages of brown commercial layers, set a little lower for regional conditions.
import type { PoultryHouse, PoultryLog, PoultrySystem, Ventilation } from '../lib/api/types';
import type { Advice } from './agroWeather';

export const LAYER_BREEDS = ['هاي لاين براون', 'لوهمان براون', 'آيزا براون', 'نوفوجين براون', 'هاي لاين أبيض W-36', 'بلدي محسّن'];
export const SYSTEM_LABEL: Record<PoultrySystem, string> = { cage: 'أقفاص (بطاريات)', floor: 'أرضي (فرشة)', free_range: 'أرضي مع مسرح خارجي' };
export const VENT_LABEL: Record<Ventilation, string> = { natural: 'طبيعية (نوافذ وستائر)', fans: 'مراوح جانبية', tunnel: 'نفقية مع خلايا تبريد' };

const DAY = 864e5;
export const ageWeeks = (h: Pick<PoultryHouse, 'placed_on' | 'age_at_placement_weeks'>, at = Date.now()) =>
  Math.floor((at - Date.parse(h.placed_on + 'T00:00:00')) / (7 * DAY)) + h.age_at_placement_weeks;

/** Standard hen-day production (%) by age in weeks: brown layers, regional target. */
export function standardHD(week: number) {
  const pts: [number, number][] = [[17, 0], [18, 5], [19, 25], [20, 50], [21, 72], [22, 85], [23, 90], [24, 92], [26, 94], [30, 94], [40, 91], [50, 88], [60, 84], [70, 80], [80, 75], [90, 70]];
  if (week <= pts[0][0]) return 0;
  for (let i = 1; i < pts.length; i++) {
    if (week <= pts[i][0]) {
      const [w0, v0] = pts[i - 1], [w1, v1] = pts[i];
      return v0 + ((v1 - v0) * (week - w0)) / (w1 - w0);
    }
  }
  return 68;
}
/** Feed per hen per day (g) by age, brown layers. */
export const standardFeed = (week: number) => (week < 20 ? 90 : week < 24 ? 100 : week < 30 ? 112 : 115);

export type HouseKpi = {
  week: number;
  alive: number;
  hd: number | null; // last 7 days, %
  std: number;
  feedG: number | null; // g/hen/day last 7 days
  waterPerFeed: number | null;
  broken: number | null; // %
  mortWeek: number | null; // % last 7 days
  mortTotal: number; // % since placement
  eggsWeek: number;
  feedPerDozen: number | null; // kg feed per 12 eggs
};

export function houseKpi(h: PoultryHouse, logs: PoultryLog[]): HouseKpi {
  const week = ageWeeks(h);
  const deaths = logs.reduce((a, l) => a + l.deaths, 0);
  const alive = Math.max(0, h.birds_placed - deaths);
  const last = logs.slice(0, 7);
  const eggs = last.reduce((a, l) => a + l.eggs, 0);
  const feed = last.filter((l) => l.feed_kg != null);
  const water = last.filter((l) => l.water_l != null && l.feed_kg);
  const days = last.length;
  return {
    week, alive,
    hd: days && alive ? (eggs / days / alive) * 100 : null,
    std: standardHD(week),
    feedG: feed.length && alive ? (feed.reduce((a, l) => a + (l.feed_kg ?? 0), 0) / feed.length / alive) * 1000 : null,
    waterPerFeed: water.length ? water.reduce((a, l) => a + (l.water_l ?? 0), 0) / water.reduce((a, l) => a + (l.feed_kg ?? 0), 0) : null,
    broken: eggs ? (last.reduce((a, l) => a + l.broken, 0) / eggs) * 100 : null,
    mortWeek: days && alive ? (last.reduce((a, l) => a + l.deaths, 0) / alive) * 100 : null,
    mortTotal: (deaths / h.birds_placed) * 100,
    eggsWeek: eggs,
    feedPerDozen: eggs && feed.length === days ? feed.reduce((a, l) => a + (l.feed_kg ?? 0), 0) / (eggs / 12) : null,
  };
}

/** Advice from the house's own records. Newest log first. */
export function houseAdvice(h: PoultryHouse, logs: PoultryLog[]): Advice[] {
  const k = houseKpi(h, logs);
  const out: Advice[] = [];
  const src = 'أدلة إدارة Hy-Line وLohmann للبياض';
  if (!logs.length) {
    return [{ id: 'nolog', level: 'info', title: 'ابدأ السجل اليومي', text: 'سجّل كل يوم: البيض، والمكسور، والنافق، والعلف، والماء. بعد أسبوع نقارن إنتاجك بالمعيار ونعطيك توصيات.', confidence: 90, source: src }];
  }
  if (k.hd != null && k.week >= 22) {
    const gap = k.std - k.hd;
    if (gap > 5) out.push({
      id: 'hd-low', level: gap > 10 ? 'bad' : 'warn', confidence: 75, source: src,
      title: `الإنتاج ${k.hd.toFixed(1)}% أقل من المعيار (${k.std.toFixed(0)}%) بعمر ${k.week} أسبوعاً`,
      text: 'افحص بالترتيب: الماء (انسداد الحلمات، حرارة الماء)، والعلف (كمية الكالسيوم 3.8–4.2% والطاقة)، وبرنامج الإضاءة (لا تنقص ساعات الضوء أبداً وقت الإنتاج)، والحرارة، ثم الأمراض (نيوكاسل، البرونشيت المعدي، EDS). اطلب الطبيب إن ترافق النقص مع نفوق أو أعراض تنفسية.',
    });
    else out.push({ id: 'hd-ok', level: 'good', confidence: 75, source: src, title: `الإنتاج ${k.hd.toFixed(1)}%: ضمن المعيار لعمر ${k.week} أسبوعاً`, text: `المعيار لهذا العمر نحو ${k.std.toFixed(0)}%.` });
  }
  // Water is the earliest sign of trouble: a drop of 10%+ against the week before.
  const wToday = logs[0]?.water_l, wPrev = logs.slice(1, 8).filter((l) => l.water_l != null);
  if (wToday != null && wPrev.length >= 3) {
    const avg = wPrev.reduce((a, l) => a + (l.water_l ?? 0), 0) / wPrev.length;
    if (wToday < avg * 0.9) out.push({
      id: 'water-drop', level: 'bad', confidence: 80, source: src,
      title: `شرب الماء نقص ${Math.round((1 - wToday / avg) * 100)}% اليوم`,
      text: 'نقص الماء أول علامة لمرض أو عطل قبل نقص البيض بيوم أو يومين. افحص الخزان والحلمات والضغط، وراقب الطيور، واتصل بالطبيب إن لم تجد عطلاً.',
    });
  }
  if (k.mortWeek != null && k.mortWeek > 0.15) out.push({
    id: 'mort', level: k.mortWeek > 0.3 ? 'bad' : 'warn', confidence: 80, source: src,
    title: `نفوق ${k.mortWeek.toFixed(2)}% هذا الأسبوع`,
    text: 'المعتاد أقل من 0.1% في الأسبوع. افصل النافق فوراً، وشرّح عينة عند الطبيب البيطري أو المخبر لمعرفة السبب، وراجع التهوية والأمونيا.',
  });
  if (k.broken != null && k.broken > 2) out.push({
    id: 'broken', level: 'warn', confidence: 75, source: src,
    title: `البيض المكسور ${k.broken.toFixed(1)}%`,
    text: 'الهدف أقل من 1–2%. اجمع البيض مرتين يومياً على الأقل، وتحقق من الكالسيوم (حبيبات خشنة مساءً) وفيتامين D3، وانتبه إلى الحر وعمر القطيع، وافحص ميلان أرضية الأقفاص.',
  });
  if (k.feedG != null && k.week >= 20) {
    const std = standardFeed(k.week);
    if (k.feedG < std * 0.9) out.push({ id: 'feed-low', level: 'warn', confidence: 70, source: src, title: `الدجاجة تأكل ${Math.round(k.feedG)} غ يومياً`, text: `المتوقع نحو ${std} غ. قلة الأكل تأتي من الحر أو المرض أو نقص الإضاءة أو علف غير مستساغ.` });
  }
  if (k.waterPerFeed != null && (k.waterPerFeed < 1.6 || k.waterPerFeed > 2.6)) out.push({
    id: 'wf', level: 'info', confidence: 70, source: src,
    title: `نسبة الماء إلى العلف ${k.waterPerFeed.toFixed(1)}`,
    text: 'الطبيعي نحو 2 لتر ماء لكل كغ علف في الجو المعتدل، وأكثر في الحر. ارتفاعها الكبير قد يعني إسهالاً أو ملحاً زائداً، وانخفاضها مشكلة في الماء.',
  });
  return out;
}

/** Lighting by age (weeks): never reduce day length once laying starts. */
export function lightingFor(week: number) {
  if (week < 17) return 'مدة ثابتة 10 ساعات حتى بداية التحفيز.';
  if (week < 23) return `زد الإضاءة 15–30 دقيقة كل أسبوع من ${Math.min(14, 10 + (week - 16))} ساعة حتى تبلغ 16 ساعة. شدة 10–30 لوكس.`;
  return '16 ساعة ضوء ثابتة يومياً (شدة 10–30 لوكس). لا تنقصها أبداً خلال الإنتاج.';
}

/** Common layer vaccination outline in the region. The vet decides the actual program. */
export const LAYER_VACCINES: { age: string; name: string }[] = [
  { age: 'اليوم الأول (في الفقاسة)', name: 'ماريك + نيوكاسل والبرونشيت المعدي رذاذاً' },
  { age: '7–10 أيام', name: 'نيوكاسل + برونشيت (بالعين أو ماء الشرب)' },
  { age: '14 و21–24 يوماً', name: 'الغمبورو (جرعتان)' },
  { age: '4–5 أسابيع', name: 'نيوكاسل لاسوتا معززة' },
  { age: '6–8 أسابيع', name: 'جدري الطيور + التهاب الدماغ والنخاع (AE)' },
  { age: '10–12 أسبوعاً', name: 'نيوكاسل + برونشيت معززة' },
  { age: '16–18 أسبوعاً قبل الإنتاج', name: 'لقاح زيتي مقتول: نيوكاسل + برونشيت + متلازمة نقص البيض (EDS)' },
  { age: 'خلال الإنتاج', name: 'نيوكاسل حي كل 6–8 أسابيع حسب الوضع الوبائي في المنطقة' },
];

// ------------------------------------------------------------------ house designer
export type DesignInput = { birds: number; system: PoultrySystem; ventilation: Ventilation; width?: number };
export type Design = {
  areaM2: number; width: number; length: number; height: number;
  rows: number; feederM: number; nipples: number; nests: number | null; perchM: number | null;
  minAirM3h: number; maxAirM3h: number; fans: number; padM2: number | null;
  lamps: number; lampSpacing: number; waterLday: number; waterTankL: number; feedKgDay: number; siloT: number;
  notes: string[];
};

/**
 * Sizing for a layer house. Rules:
 * space: cages 750 cm²/hen in 4 tiers (EU 1999/74 enriched), floor 7 hens/m², free range 9/m² inside + 4 m² outside;
 * feeder 10 cm/hen; 1 nipple per 8 hens; nests 1 per 5 hens (floor); perch 15 cm/hen;
 * ventilation 0.7 (winter minimum) to 6 m³/h per kg live weight (hen ≈ 1.9 kg), tunnel at least 2 m/s air speed; 1.27 m fan ≈ 35,000 m³/h;
 * cooling pads: face velocity 1.8 m/s for 15 cm pads; light 20 lux ≈ one 9 W LED per 18 m²;
 * water 0.25 L/hen/day (double in heat), tank for 2 days; feed 0.115 kg/hen/day, silo for 7 days.
 */
export function designHouse({ birds, system, ventilation, width: w0 }: DesignInput): Design {
  const kg = birds * 1.9;
  // Cages: 750 cm²/hen over 4 tiers, cages fill about 45% of the floor (aisles, equipment).
  const area = system === 'cage' ? (birds * 0.075) / 4 / 0.45
    : system === 'floor' ? birds / 7 : birds / 9;
  const width = w0 ?? (ventilation === 'tunnel' ? 12 : ventilation === 'fans' ? 10 : 9);
  const length = Math.ceil(area / width);
  const height = ventilation === 'tunnel' ? 3 : 2.8;
  // Tunnel houses are sized for air speed (2 m/s over the birds through the cross-section), not only per kg.
  const maxAir = ventilation === 'tunnel' ? Math.max(kg * 6, width * height * 2 * 3600) : kg * (ventilation === 'natural' ? 3 : 6);
  const fans = ventilation === 'natural' ? 0 : Math.ceil(maxAir / 35000);
  const notes = [
    'اجعل طول العنبر من الشرق إلى الغرب، فلا تضرب الشمس الجدران الطويلة صيفاً.',
    'ابنِه في مكان مرتفع جاف بعيداً عن المداجن الأخرى 500 م على الأقل، مع سور ومغطس للأقدام ومدخل واحد.',
    ...(system === 'cage' ? ['الحساب لأقفاص من 4 طبقات بمساحة 750 سم² للدجاجة (المعيار الأوروبي). الأقفاص التقليدية الأضيق ترفع الإنتاج للمتر لكنها تزيد الإجهاد والنفوق.'] : []),
    'عزل السقف أهم من الجدران: 5–10 سم بولي يوريثان أو صوف صخري يخفّض حرارة الداخل صيفاً عدة درجات.',
  ];
  if (ventilation === 'natural') notes.push(`التهوية الطبيعية تناسب عنبراً لا يزيد عرضه عن 9–10 م، بنوافذ على الجانبين بمساحة نحو 10–15% من مساحة الأرض. في مناطق الحر الشديد تحتاج مراوح.`);
  if (ventilation === 'tunnel') notes.push('المراوح في جدار نهاية العنبر، وخلايا التبريد في الطرف المقابل، ليمرّ الهواء بسرعة 2–2.5 م/ث فوق الطيور في الحر.');
  if (length / width > 12) notes.push('العنبر طويل جداً: الهواء يسخن قبل وصوله للطرف الآخر. فكّر في عنبرين أو تهوية من المنتصف.');
  return {
    areaM2: Math.round(area), width, length, height,
    rows: system === 'cage' ? Math.max(2, Math.floor((width - 1.2) / 2.4)) : 0,
    feederM: Math.round(birds * 0.1), nipples: Math.ceil(birds / 8),
    nests: system === 'cage' ? null : Math.ceil(birds / 5), perchM: system === 'cage' ? null : Math.round(birds * 0.15),
    minAirM3h: Math.round(kg * 0.7), maxAirM3h: Math.round(maxAir), fans,
    padM2: ventilation === 'tunnel' ? Math.ceil(maxAir / 3600 / 1.8) : null,
    lamps: Math.ceil((width * length) / 18), lampSpacing: 3,
    waterLday: Math.round(birds * 0.25), waterTankL: Math.round(birds * 0.25 * 2 * 2), // 2 days at summer demand
    feedKgDay: Math.round(birds * 0.115), siloT: Math.round((birds * 0.115 * 7) / 100) / 10,
    notes,
  };
}

// ------------------------------------------------------------------ hatchery
export const INCUBATION = {
  setterTemp: '37.5–37.8°',
  setterRh: '50–55%',
  hatcherTemp: '36.9–37.2°',
  hatcherRh: '65–75%',
  turning: 'كل ساعة بزاوية 45° حتى اليوم 18، ثم يتوقف التقليب',
  storage: 'خزّن بيض التفقيس 3–7 أيام فقط بحرارة 15–18° ورطوبة 75%، والطرف المدبب للأسفل. أدفئه 6–8 ساعات قبل وضعه.',
  roosters: 'ديك لكل 10 دجاجات في الأمهات البياض.',
  source: 'Hy-Line وAviagen وPetersime: أدلة التفقيس',
};

export type HatchStage = { day: number; title: string; text: string };
export const HATCH_STAGES: HatchStage[] = [
  { day: 0, title: 'وضع البيض في الحاضنة', text: `حرارة ${INCUBATION.setterTemp} ورطوبة ${INCUBATION.setterRh}، وتقليب ${INCUBATION.turning}.` },
  { day: 7, title: 'الفحص الضوئي الأول', text: 'أخرج البيض الصافي (غير المخصب) والدموي، وسجّل عدده.' },
  { day: 14, title: 'فحص ثانٍ (اختياري)', text: 'أخرج البيض الذي مات جنينه: لا أوعية دموية ولا حركة.' },
  { day: 18, title: 'النقل إلى المفقس', text: `أوقف التقليب، وانقل البيض إلى المفقس بحرارة ${INCUBATION.hatcherTemp} ورطوبة ${INCUBATION.hatcherRh}.` },
  { day: 21, title: 'الفقس', text: 'أخرج الصيصان بعد أن يجف ريشها (نحو 21.5 يوماً)، وسجّل العدد.' },
];

export const daysSince = (date: string) => Math.floor((Date.now() - Date.parse(date + 'T00:00:00')) / DAY);
export const addDays = (date: string, n: number) => {
  const d = new Date(Date.parse(date + 'T12:00:00') + n * DAY);
  return d.toISOString().slice(0, 10);
};

/** Diagnosis of a finished or candled batch (industry targets: fertility > 90%, hatch of fertile > 85%). */
export function hatchAdvice(b: { eggs_set: number; infertile: number | null; hatched: number | null }): Advice[] {
  const out: Advice[] = [];
  const src = INCUBATION.source;
  if (b.infertile != null) {
    const fert = ((b.eggs_set - b.infertile) / b.eggs_set) * 100;
    out.push(fert >= 90
      ? { id: 'fert', level: 'good', title: `الخصوبة ${fert.toFixed(1)}%: جيدة`, text: 'الهدف أكثر من 90%.', confidence: 85, source: src }
      : { id: 'fert', level: fert < 80 ? 'bad' : 'warn', title: `الخصوبة ${fert.toFixed(1)}%: أقل من الهدف (90%)`, confidence: 75, source: src,
        text: `السبب غالباً في عنبر الأمهات لا في الحاضنة: نسبة الديوك (${INCUBATION.roosters})، وعمرها ونشاطها، والحر فوق 30°، والتغذية (فيتامين E والسيلينيوم)، والبيض المخزّن أكثر من 7 أيام.` });
  }
  if (b.hatched != null) {
    const fertile = b.eggs_set - (b.infertile ?? 0);
    const hof = fertile ? (b.hatched / fertile) * 100 : 0;
    const hot = (b.hatched / b.eggs_set) * 100;
    out.push(hof >= 85
      ? { id: 'hof', level: 'good', title: `فقس ${hof.toFixed(1)}% من المخصب (${hot.toFixed(1)}% من الكل)`, text: 'أداء جيد؛ الهدف أكثر من 85% من المخصب.', confidence: 85, source: src }
      : { id: 'hof', level: hof < 75 ? 'bad' : 'warn', title: `فقس ${hof.toFixed(1)}% من المخصب: أقل من الهدف (85%)`, confidence: 75, source: src,
        text: 'السبب غالباً في الحاضنة: ثبات الحرارة (ارتفاع نصف درجة يضر)، والرطوبة، والتقليب، والتهوية، وتخزين البيض قبل الوضع ونظافته. اكسر عينة من البيض غير الفاقس لترى عمر موت الجنين: مبكر = تخزين أو حرارة بداية، ومتأخر = رطوبة أو تهوية أو نقل.' });
  }
  return out;
}
