// Turns live weather into concrete advice for a land, a herd or a poultry house.
// Every rule names its source. Confidence falls with forecast lead time.
import type { Irrigation, Species } from '../lib/api/types';
import type { HourPoint, Weather } from '../lib/weather';

export type Level = 'good' | 'info' | 'warn' | 'bad';
export type Advice = { id: string; level: Level; title: string; text: string; confidence: number; source: string };

const HOUR = 3600_000;
const fmtHour = (ms: number) => {
  const d = new Date(ms);
  const h = d.getHours();
  const day = new Date().getDate() === d.getDate() ? 'اليوم' : new Date(Date.now() + 86400000).getDate() === d.getDate() ? 'غداً' : 'بعد غد';
  return `${day} الساعة ${h % 12 || 12} ${h < 12 ? 'صباحاً' : 'مساءً'}`;
};
const WEEKDAY = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
/** "اليوم", "غداً" or the weekday, for a forecast day (YYYY-MM-DD). */
export function nightOf(w: Weather, date: string) {
  if (date === w.days[0]?.date) return 'الليلة';
  if (date === w.days[1]?.date) return 'ليلة الغد';
  return `ليلة ${WEEKDAY[new Date(date + 'T12:00:00').getDay()]}`;
}
const within = (w: Weather, hours: number) => w.hours.filter((x) => x.t <= Date.now() + hours * HOUR);
/** Forecast skill drops with lead time (ECMWF verification); never claim more than 90%. */
const conf = (leadHours: number, base = 90) => Math.max(50, Math.round(base - leadHours * 0.35));
const r1 = (x: number) => Math.round(x * 10) / 10;

// ---------------------------------------------------------------- heat-stress indices
/** NRC (1971) Temperature-Humidity Index for cattle, °C and % RH. */
export const thiCattle = (t: number, rh: number) => (1.8 * t + 32) - (0.55 - 0.0055 * rh) * (1.8 * t - 26);
/** Marai et al. (2007) THI for sheep and goats. */
export const thiSheep = (t: number, rh: number) => t - (0.31 - 0.31 * (rh / 100)) * (t - 14.4);

export type CattleType = 'dairy-high' | 'cattle';

function cattleHeat(w: Weather, dairyHigh: boolean): Advice | null {
  const next = within(w, 36);
  if (!next.length) return null;
  const peak = next.reduce((a, x) => (thiCattle(x.temp, x.rh) > thiCattle(a.temp, a.rh) ? x : a), next[0]);
  const thi = thiCattle(peak.temp, peak.rh);
  // Zimbelman et al. 2009: high-yielding Holsteins lose milk from THI 68; classic bands 72/80/90 (Armstrong 1994).
  const start = dairyHigh ? 68 : 72;
  if (thi < start) return null;
  const level: Level = thi >= 80 ? 'bad' : 'warn';
  const band = thi >= 90 ? 'خطر شديد' : thi >= 80 ? 'إجهاد شديد' : thi >= 72 ? 'إجهاد متوسط' : 'بداية إجهاد';
  return {
    id: 'thi-cattle', level, confidence: conf((peak.t - Date.now()) / HOUR, 85),
    title: `إجهاد حراري للأبقار: ${band} (مؤشر ${Math.round(thi)})`,
    text: `أعلى قيمة ${fmtHour(peak.t)}: ${Math.round(peak.temp)}° ورطوبة ${Math.round(peak.rh)}%. ` +
      (dairyHigh ? 'البقرة الهولندية الحلوب تتأثر من مؤشر 68، وقد ينخفض حليبها 10–25% وتقل خصوبتها. ' : '') +
      'ظلّل الحظيرة، ووفّر ماءً بارداً بلا حد (البقرة الحلوب قد تشرب أكثر من 100 لتر)، وقدّم العلف صباحاً باكراً ومساءً، وشغّل المراوح والرذاذ إن وُجدت، ولا تنقل الأبقار ولا تلقّحها في الظهيرة.',
    source: 'NRC 1971؛ Zimbelman وآخرون 2009؛ Armstrong 1994',
  };
}

function smallRuminantHeat(w: Weather): Advice | null {
  const next = within(w, 36);
  if (!next.length) return null;
  const peak = next.reduce((a, x) => (thiSheep(x.temp, x.rh) > thiSheep(a.temp, a.rh) ? x : a), next[0]);
  const thi = thiSheep(peak.temp, peak.rh);
  if (thi < 22.2) return null;
  const band = thi >= 25.6 ? 'إجهاد شديد جداً' : thi >= 23.3 ? 'إجهاد شديد' : 'إجهاد متوسط';
  return {
    id: 'thi-sheep', level: thi >= 23.3 ? 'bad' : 'warn', confidence: conf((peak.t - Date.now()) / HOUR, 80),
    title: `إجهاد حراري للأغنام والماعز: ${band}`,
    text: `أعلى قيمة ${fmtHour(peak.t)} (${Math.round(peak.temp)}°). ارعَ في الصباح الباكر والمساء، وأمّن ظلاً وماءً نظيفاً، وأجّل الجز والتغطيس والنقل.`,
    source: 'Marai وآخرون 2007 (Small Ruminant Research)',
  };
}

function poultryHeat(w: Weather): Advice | null {
  const next = within(w, 36);
  if (!next.length) return null;
  const peak = next.reduce((a, x) => (x.temp > a.temp ? x : a), next[0]);
  if (peak.temp < 30) return null;
  return {
    id: 'heat-poultry', level: peak.temp >= 35 ? 'bad' : 'warn', confidence: conf((peak.t - Date.now()) / HOUR, 85),
    title: `حرّ على الدجاج: ${Math.round(peak.temp)}° ${fmtHour(peak.t)}`,
    text: 'الدجاج البياض يرتاح بين 18 و24°. فوق 30° يقلّ الأكل وحجم البيض وتضعف القشرة، وفوق 35° قد ينفق. شغّل التهوية النفقية والتبريد بالخلايا المبللة، وقدّم ماءً بارداً مع فيتامين C والأملاح بإشراف الطبيب، وقدّم العلف في الساعات الباردة، ولا تزعج الطيور ظهراً.',
    source: 'دليل إدارة Hy-Line وLohmann للبياض؛ FAO Poultry Development Review',
  };
}

function coldForAnimals(w: Weather, species: Species[]): Advice | null {
  const cold = w.days.slice(0, 3).find((d) => d.tmin <= 0);
  if (!cold) return null;
  const young = species.some((s) => s === 'sheep' || s === 'goat' || s === 'cattle');
  return {
    id: 'cold-animals', level: cold.tmin <= -4 ? 'bad' : 'warn', confidence: conf(24, 85),
    title: `برد وصقيع: ${Math.round(cold.tmin)}° ${nightOf(w, cold.date)}`,
    text: (young ? 'أدخل المواليد الصغيرة إلى مكان مغلق جاف بلا تيار هوائي، وزِد الفرشة الجافة. ' : '') +
      'تأكد أن الماء لا يتجمد، وزِد العلف الخشن قليلاً لأن الحيوان يحتاج طاقة أكثر في البرد.',
    source: 'FAO: Animal welfare in cold conditions؛ إرشادات وزارة الزراعة السورية',
  };
}

/** Advice for a herd: by species, with high-yield Holstein thresholds if the farmer has them. */
export function livestockAdvice(w: Weather, species: Species[], hasHolstein: boolean): Advice[] {
  const out: (Advice | null)[] = [];
  if (species.includes('cattle')) out.push(cattleHeat(w, hasHolstein));
  if (species.includes('sheep') || species.includes('goat')) out.push(smallRuminantHeat(w));
  if (species.includes('poultry')) out.push(poultryHeat(w));
  out.push(coldForAnimals(w, species));
  const list = out.filter(Boolean) as Advice[];
  if (!list.length && species.length) {
    const t = within(w, 24);
    const max = Math.max(...t.map((x) => x.temp));
    list.push({ id: 'ok-animals', level: 'good', confidence: conf(12), title: 'الطقس مريح للحيوانات خلال اليوم', text: `أعلى حرارة متوقعة ${Math.round(max)}°. لا إجهاد حراري ولا صقيع.`, source: 'NRC 1971؛ Marai 2007' });
  }
  return list;
}

export function poultryHouseAdvice(w: Weather): Advice[] {
  const out = [poultryHeat(w)];
  const cold = w.days.slice(0, 3).find((d) => d.tmin <= 5);
  if (cold) out.push({
    id: 'cold-poultry', level: 'warn', confidence: conf(24, 85),
    title: `ليلة باردة على العنابر: ${Math.round(cold.tmin)}°`,
    text: 'اترك الحد الأدنى من التهوية مفتوحاً حتى لا تتراكم الأمونيا والرطوبة، ولا تغلق العنبر بالكامل. شغّل التدفئة للصيصان، وراقب ألا تتجمد خطوط الماء.',
    source: 'دليل إدارة Hy-Line للبياض (التهوية الدنيا)',
  });
  return out.filter(Boolean) as Advice[];
}

// ---------------------------------------------------------------- farming
/** Minimum soil temperature for germination, °C (FAO Ecocrop; Doorenbos & Pruitt). */
const GERMINATION_MIN: Record<string, number> = { wheat: 4, barley: 3, lentil: 5, chickpea: 5, cotton: 16 };
const GERM_NAME: Record<string, string> = { wheat: 'القمح', barley: 'الشعير', lentil: 'العدس', chickpea: 'الحمص', cotton: 'القطن' };

function sprayWindow(w: Weather): Advice {
  // Good hours: wind 3–15 km/h (no drift, no inversion), 5–28 °C, no rain now or in the next 4 hours.
  const hs = within(w, 48);
  const ok = (h: HourPoint, i: number) =>
    h.wind >= 3 && h.wind <= 15 && h.temp >= 5 && h.temp <= 28 && hs.slice(i, i + 5).every((x) => x.rain < 0.2);
  const first = hs.findIndex(ok);
  const src = 'FAO: Guidelines on good practice for ground application of pesticides (2001)';
  if (first < 0) return { id: 'spray', level: 'warn', title: 'لا وقت مناسباً للرش خلال يومين', text: 'الرياح قوية أو ساكنة جداً، أو هناك مطر أو حر. انتظر حتى يتحسن الطقس.', confidence: conf(24, 75), source: src };
  let len = 0;
  while (first + len < hs.length && ok(hs[first + len], first + len)) len++;
  const now = first === 0 && hs[0].t <= Date.now() + HOUR;
  return {
    id: 'spray', level: 'good', confidence: conf((hs[first].t - Date.now()) / HOUR, 80),
    title: now ? 'الوقت الآن مناسب للرش' : `أنسب وقت للرش: ${fmtHour(hs[first].t)}`,
    text: `لمدة نحو ${len} ساعة: رياح ${Math.round(hs[first].wind)} كم/س، وحرارة ${Math.round(hs[first].temp)}°، ولا مطر بعدها 4 ساعات. لا ترش والرياح فوق 15 كم/س حتى لا ينجرف المبيد.`,
    source: src,
  };
}

function frost(w: Weather, trees: boolean): Advice | null {
  const d = w.days.slice(0, 3).find((x) => x.tmin <= 2);
  if (!d) return null;
  const lead = (Date.parse(d.date) - Date.now()) / HOUR + 30;
  return {
    id: 'frost', level: d.tmin <= 0 ? 'bad' : 'warn', confidence: conf(lead, 85),
    title: `${d.tmin <= 0 ? 'صقيع' : 'خطر صقيع'}: ${Math.round(d.tmin)}° ${nightOf(w, d.date)}`,
    text: 'اسقِ الأرض نهاراً قبل الليلة الباردة (التربة الرطبة تحفظ الدفء)، وغطِّ الشتول الصغيرة، وأجّل الزراعة والتقليم والتسميد الآزوتي.' +
      (trees ? ' في الأشجار المزهرة (اللوز والمشمش) يتلف الزهر عند −2° تقريباً.' : ''),
    source: 'FAO: Frost protection, Snyder & de Melo-Abreu 2005',
  };
}

function heatCrops(w: Weather): Advice | null {
  const d = w.days.slice(0, 3).find((x) => x.tmax >= 35);
  if (!d) return null;
  return {
    id: 'heat-crops', level: d.tmax >= 40 ? 'bad' : 'warn', confidence: conf(30, 85),
    title: `موجة حر: ${Math.round(d.tmax)}°`,
    text: 'اسقِ فجراً أو مساءً لا ظهراً، ولا ترش ولا تسمّد في الحر. الحرارة فوق 35° وقت الإزهار تضعف العقد في القطن والخضار.',
    source: 'FAO Irrigation and Drainage Paper 56؛ FAO Ecocrop',
  };
}

function fungal(w: Weather, crops: string[]): Advice | null {
  // Leaf wetness proxy: RH ≥ 90% or rain, at 10–25 °C (Magarey et al. 2005).
  const wet = within(w, 48).filter((h) => (h.rh >= 90 || h.rain >= 0.2) && h.temp >= 10 && h.temp <= 25).length;
  if (wet < 6) return null;
  const names: string[] = [];
  if (crops.includes('olive')) names.push('عين الطاووس على الزيتون');
  if (crops.includes('wheat') || crops.includes('barley')) names.push('الأصداء على القمح والشعير');
  if (crops.includes('grape')) names.push('البياض الزغبي على العنب');
  if (crops.includes('apple')) names.push('جرب التفاح');
  return {
    id: 'fungal', level: wet >= 12 ? 'bad' : 'warn', confidence: conf(24, 70),
    title: `ظروف مناسبة للأمراض الفطرية (${wet} ساعة رطبة خلال يومين)`,
    text: `${names.length ? 'انتبه خاصة إلى: ' + names.join('، ') + '. ' : ''}افحص الأوراق، وإن لزم الرش الوقائي فاختر وقتاً جافاً بعد المطر. استشر المهندس الزراعي قبل أي مبيد.`,
    source: 'Magarey وآخرون 2005 (نموذج رطوبة الورقة)؛ المركز العربي أكساد',
  };
}

function water(w: Weather, irrigation: Irrigation, areaDunam: number | null): Advice {
  const days = w.days.slice(0, 7);
  const et0 = days.reduce((a, d) => a + d.et0, 0);
  const rain = days.reduce((a, d) => a + d.rain, 0);
  const effective = rain * 0.8; // FAO: about 80% of light/moderate rain is useful
  const deficit = Math.max(0, et0 - effective);
  const method = days[0]?.et0Method === 'fao56-pm' ? 'بطريقة FAO-56 بنمان-مونتيث' : 'بطريقة هارغريفز (FAO-56)';
  const src = 'FAO Irrigation and Drainage Paper 56 (Allen وآخرون 1998)';
  if (irrigation === 'rainfed') {
    return {
      id: 'water', level: rain >= 5 ? 'good' : 'info', confidence: conf(72, 85),
      title: rain >= 1 ? `مطر متوقع خلال الأسبوع: نحو ${r1(rain)} مم` : 'لا مطر يُذكر خلال الأسبوع',
      text: `التبخر المرجعي ${r1(et0)} مم ${method}. ${rain >= 5 ? 'أجّل التسميد الآزوتي إلى ما بعد المطر مباشرة ليستفيد منه الزرع.' : 'الأرض البعلية تعتمد على المطر؛ احفظ رطوبة التربة بالعزق الخفيف ومكافحة الأعشاب.'}`,
      source: src,
    };
  }
  const per = r1(deficit); // 1 mm over 1 dunam (1000 m²) = 1 m³
  return {
    id: 'water', level: deficit > 0 ? 'info' : 'good', confidence: conf(72, 85),
    title: deficit > 0 ? `حاجة الري هذا الأسبوع: نحو ${per} م³ لكل دونم` : 'المطر المتوقع يكفي هذا الأسبوع',
    text: `التبخر المرجعي ${r1(et0)} مم ${method}، والمطر المفيد ${r1(effective)} مم. ` +
      (areaDunam && deficit > 0 ? `لأرضك (${areaDunam} دونم): نحو ${Math.round(per * areaDunam)} م³. ` : '') +
      'هذا للمحصول المرجعي (عشب أخضر قصير): اضربه بمعامل محصولك، مثلاً 0.4–0.7 للزيتون، وحتى 1.15 للقمح وقت الإزهار.',
    source: src,
  };
}

function sowing(w: Weather, sowingNow: string[]): Advice | null {
  const soil = within(w, 72).map((h) => h.soil).filter((x): x is number => x != null);
  if (!soil.length) return null;
  const avg = soil.reduce((a, x) => a + x, 0) / soil.length;
  const items = sowingNow.filter((c) => GERMINATION_MIN[c] != null);
  if (!items.length) return null;
  const ok = items.filter((c) => avg >= GERMINATION_MIN[c]);
  const notYet = items.filter((c) => avg < GERMINATION_MIN[c]);
  return {
    id: 'sowing', level: ok.length ? 'good' : 'warn', confidence: conf(48, 75),
    title: `حرارة التربة ${r1(avg)}° على عمق 6 سم`,
    text: [
      ok.length ? `مناسبة لإنبات ${ok.map((c) => GERM_NAME[c]).join(' و')}.` : '',
      notYet.length ? `باردة على ${notYet.map((c) => `${GERM_NAME[c]} (يحتاج ${GERMINATION_MIN[c]}° على الأقل)`).join(' و')}.` : '',
    ].join(' '),
    source: 'FAO Ecocrop؛ Doorenbos & Kassam 1979',
  };
}

export type LandForWeather = { irrigation: Irrigation; area_dunam: number | null; previous_crops: string[] };

/** All advice for one land. `sowingNow` = crop codes whose sowing month is now; `crops` = what grows on it. */
export function farmAdvice(w: Weather, land: LandForWeather, crops: string[], sowingNow: string[]): Advice[] {
  const trees = crops.some((c) => ['olive', 'almond', 'apple', 'pistachio', 'grape', 'fig', 'pomegranate', 'citrus'].includes(c));
  const list = [frost(w, trees), heatCrops(w), fungal(w, crops), sowing(w, sowingNow), water(w, land.irrigation, land.area_dunam), sprayWindow(w)];
  const order: Record<Level, number> = { bad: 0, warn: 1, info: 2, good: 3 };
  return (list.filter(Boolean) as Advice[]).sort((a, b) => order[a.level] - order[b.level]);
}
