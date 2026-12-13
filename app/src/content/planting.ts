// Planting and seeding plan for one crop on one surveyed plot: layout, quantities, best day and time, dated steps.
// Sources: GCSAR and the Syrian Ministry of Agriculture extension leaflets (seed rates, spacing);
// ICARDA (legumes, water harvesting «الأهلة»); FAO Soil conservation & FAO-56; IOC olive planting guides.
// Fertiliser figures are general starting points: a soil test changes them.
import type { Land } from '../lib/api/types';
import type { ElevationGrid } from '../lib/elevation';
import { slopeOf } from '../lib/elevation';
import { area, bearingVec, bounds, clipLine, distToEdge, inside, rowWords, type XY } from '../lib/geo';
import type { Weather } from '../lib/weather';
import type { Crop } from './crops';

type FieldAgro = {
  kind: 'field'; rowCm: number; inRowCm?: number; depth: string;
  seed: [number, number]; // kg/dunam rainfed, irrigated
  tsp: [number, number]; urea: [number, number]; // kg/dunam rainfed, irrigated (TSP 46% P2O5, urea 46% N)
  minSoil: number; method: string; extra?: string;
};
type TreeAgro = {
  kind: 'tree'; spacing: [[number, number], [number, number]]; // [rainfed [row, in-row], irrigated [row, in-row]] metres
  holeCm: number; manureKg: number; waterL: number; evergreen: boolean; method: string;
};

export const AGRO: Record<string, FieldAgro | TreeAgro> = {
  wheat: { kind: 'field', rowCm: 17, depth: '4–5 سم', seed: [15, 22], tsp: [8, 15], urea: [10, 30], minSoil: 4,
    method: 'بالبذّارة الآلية (السطّارة) على خطوط بينها 17 سم. إن نثرت يدوياً فزِد البذار 20% وغطِّه بالمسلفة.' },
  barley: { kind: 'field', rowCm: 17, depth: '3–5 سم', seed: [10, 14], tsp: [6, 10], urea: [6, 15], minSoil: 3,
    method: 'بالسطّارة على خطوط بينها 17 سم، أو نثراً مع زيادة 20% وتغطية.' },
  lentil: { kind: 'field', rowCm: 25, depth: '4–6 سم', seed: [12, 14], tsp: [8, 10], urea: [2, 3], minSoil: 5,
    method: 'بالسطّارة على خطوط بينها 25 سم.', extra: 'لقّح البذار بالبكتيريا العقدية (الرايزوبيوم) قبل الزراعة بساعات، في الظل.' },
  chickpea: { kind: 'field', rowCm: 35, depth: '5–8 سم', seed: [14, 16], tsp: [8, 10], urea: [2, 3], minSoil: 5,
    method: 'على خطوط بينها 35 سم، وبذرة كل 8–10 سم.', extra: 'استعمل صنفاً شتوياً مقاوماً للفحة (أسكوكيتا) وعقّم البذار بمبيد فطري.' },
  cotton: { kind: 'field', rowCm: 75, inRowCm: 20, depth: '3–5 سم', seed: [3, 3], tsp: [15, 15], urea: [40, 40], minSoil: 16,
    method: 'على خطوط بينها 75 سم، جورة كل 20 سم فيها 3–4 بذور، ثم يُترك نبات واحد بعد الخف.' },
  olive: { kind: 'tree', spacing: [[8, 8], [6, 6]], holeCm: 80, manureKg: 15, waterL: 30, evergreen: true,
    method: 'ضع الشتلة بعمقها في المشتل نفسه، وثبّتها بدعامة، واكبس التراب حولها، واسقِها مباشرة.' },
  almond: { kind: 'tree', spacing: [[7, 7], [6, 5]], holeCm: 70, manureKg: 15, waterL: 25, evergreen: false,
    method: 'ازرع الغرسة عارية الجذور وهي ساكنة، وقصّ الجذور المكسورة، واجعل منطقة التطعيم فوق التراب.' },
  pistachio: { kind: 'tree', spacing: [[8, 8], [7, 6]], holeCm: 70, manureKg: 10, waterL: 25, evergreen: false,
    method: 'ازرع الأصل (البطم) ثم يُطعَّم لاحقاً، أو غرسة مطعّمة جاهزة. ضع ذكراً لكل 8–10 إناث.' },
  apple: { kind: 'tree', spacing: [[5, 5], [4.5, 3.5]], holeCm: 70, manureKg: 20, waterL: 30, evergreen: false,
    method: 'ازرع الغرسة ساكنة، ومنطقة التطعيم فوق التراب بـ 10 سم، وقصّ رأسها على ارتفاع 80–90 سم.' },
  grape: { kind: 'tree', spacing: [[3, 2], [3, 1.5]], holeCm: 50, manureKg: 8, waterL: 15, evergreen: false,
    method: 'ازرع العقلة المجذّرة ساكنة، واترك عينين فوق التراب، وجهّز الأسلاك أو الدعامات.' },
  fig: { kind: 'tree', spacing: [[7, 7], [6, 5]], holeCm: 60, manureKg: 10, waterL: 20, evergreen: false,
    method: 'ازرع الغرسة ساكنة واسقِها، فالتين يتحمل الجفاف بعد أن يثبت.' },
  pomegranate: { kind: 'tree', spacing: [[5, 5], [5, 4]], holeCm: 60, manureKg: 10, waterL: 20, evergreen: false,
    method: 'ازرع الغرسة ساكنة، وربِّها على 3–4 سيقان.' },
  citrus: { kind: 'tree', spacing: [[7, 6], [6, 4]], holeCm: 70, manureKg: 15, waterL: 30, evergreen: true,
    method: 'ازرع الشتلة بالكتلة الترابية دون تفكيكها، ومنطقة التطعيم فوق التراب.' },
};

// Planting windows by season month index (0 = تشرين الأول). Trees: dormancy for deciduous, after rains for evergreen.
const TREE_WINDOW = { evergreen: [1, 2, 3, 4, 5], deciduous: [2, 3, 4] };

const GREG = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const DAY = 864e5;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const atNoon = (s: string) => new Date(s + 'T12:00:00');
export const dateWords = (s: string) => { const d = atNoon(s); return `${DAYS[d.getDay()]} ${d.getDate()} ${GREG[d.getMonth()]}`; };
const seasonIdx = (d: Date) => (d.getMonth() + 3) % 12;
const r1 = (x: number) => Math.round(x * 10) / 10;
const fmt = (n: number) => Math.round(n).toLocaleString('ar');

export type Qty = { label: string; value: string; note?: string };
export type Step = { date: string; title: string; text: string };
export type Plan = {
  kind: 'field' | 'tree';
  areaM2: number; dunam: number;
  slopePct: number; downhill: number; relief: number; elevSource: ElevationGrid['source'];
  rowBearing: number; rowText: string; rowReason: string;
  rowSpacingM: number; inRowM: number | null;
  trees: XY[]; // all positions (trees only)
  rows: [XY, XY][]; // drawn rows (a sample for field crops)
  rowsPerDrawn: number;
  quantities: Qty[];
  method: string; depth: string | null;
  warnings: string[];
  window: { inside: boolean; start: string; end: string };
  best: { date: string; time: string; reasons: string[] } | null;
  steps: Step[];
  confidence: number;
  sources: string;
};

function windowFor(crop: Crop, agro: FieldAgro | TreeAgro, today: Date) {
  const months = agro.kind === 'tree' ? (agro.evergreen ? TREE_WINDOW.evergreen : TREE_WINDOW.deciduous) : crop.sow;
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  let i = 0;
  while (i < 400 && !months.includes(seasonIdx(new Date(t0.getTime() + i * DAY)))) i++;
  if (i >= 400) return { inside: false, start: iso(t0), end: iso(t0) };
  let j = i;
  while (j < i + 400 && months.includes(seasonIdx(new Date(t0.getTime() + (j + 1) * DAY)))) j++;
  return { inside: i === 0, start: iso(new Date(t0.getTime() + i * DAY)), end: iso(new Date(t0.getTime() + j * DAY)) };
}

function bestDay(w: Weather | null, agro: FieldAgro | TreeAgro, irrigated: boolean, win: { inside: boolean; end: string }, from: string) {
  if (!w || from > win.end) return null;
  const days = w.days.filter((d) => d.date <= win.end && d.date >= from);
  if (!days.length) return { date: '', time: '', reasons: ['موعد الزراعة بعد أيام التوقعات المتاحة. سيحدد التطبيق اليوم والساعة الأنسب من الطقس قبل الموعد بأيام.'] };
  let best: { date: string; score: number; reasons: string[] } | null = null;
  days.forEach((d, i) => {
    const reasons: string[] = [];
    let score = 0;
    const prev = i > 0 ? days[i - 1].rain : 0;
    if (d.rain >= 8) return; // too wet to work the soil
    if (prev >= 15) return;
    const hours = w.hours.filter((h) => new Date(h.t).toDateString() === atNoon(d.date).toDateString());
    const morning = hours.filter((h) => { const hr = new Date(h.t).getHours(); return hr >= 7 && hr <= 11; });
    const wind = morning.length ? Math.max(...morning.map((h) => h.wind)) : null;
    if (wind != null && wind > 25) return;
    if (agro.kind === 'field') {
      const soil = hours.map((h) => h.soil).filter((x): x is number => x != null);
      if (soil.length) {
        const avg = soil.reduce((a, x) => a + x, 0) / soil.length;
        if (avg < agro.minSoil) return;
        reasons.push(`حرارة التربة نحو ${r1(avg)}° تكفي للإنبات`);
      }
      const coming = days.slice(i + 1, i + 5).reduce((a, x) => a + x.rain, 0);
      if (!irrigated && coming >= 5) { score += 3; reasons.push(`يُتوقع مطر نحو ${Math.round(coming)} مم بعدها بأيام: ازرع قبل المطر`); }
      if (irrigated) { score += 1; reasons.push('يوم جاف مناسب للعمل ثم الري'); }
    } else {
      if (d.tmax > 25 || d.tmin <= 0 || days.slice(i, i + 3).some((x) => x.tmin <= 0)) return;
      score += 2; reasons.push(`حرارة معتدلة (${Math.round(d.tmin)}°–${Math.round(d.tmax)}°) ولا صقيع بعدها`);
      if (days.slice(i + 1, i + 4).some((x) => x.rain >= 3)) { score += 1; reasons.push('مطر بعدها يساعد الشتلة على التثبت'); }
    }
    if (wind != null) reasons.push(`رياح الصباح ${Math.round(wind)} كم/س`);
    score -= i * 0.15; // sooner is better
    if (!best || score > best.score) best = { date: d.date, score, reasons };
  });
  if (!best) return { date: '', time: '', reasons: ['لا يوم مناسب في الأيام السبعة القادمة (مطر غزير أو برد أو رياح). أعد الفحص بعد أيام.'] };
  const b = best as { date: string; score: number; reasons: string[] };
  return {
    date: b.date,
    time: agro.kind === 'field' ? '7 – 11 صباحاً، حين تكون الرياح أهدأ والتربة رطبة' : '3 – 6 بعد العصر، أو باكراً قبل 10 صباحاً، ليقل تبخر الماء عن الشتلة',
    reasons: b.reasons,
  };
}

export function makePlan(input: {
  crop: Crop; land: Pick<Land, 'irrigation' | 'stability_zone'>; poly: XY[]; grid: ElevationGrid; weather: Weather | null; today?: Date;
  /** Land already ploughed / holes already dug: plant as soon as the weather allows. */
  prepared?: boolean;
}): Plan | null {
  const { crop, land, poly, grid, weather, prepared = false } = input;
  const agro = AGRO[crop.code];
  if (!agro || poly.length < 3) return null;
  const today = input.today ?? new Date();
  const irrigated = land.irrigation !== 'rainfed';
  const areaM2 = area(poly);
  const dunam = areaM2 / 1000;
  const { pct, downhill, relief } = slopeOf(grid);
  const warnings: string[] = [];

  // Row direction: on a slope follow the contour; on flat land north–south for even sun.
  const contour = pct >= 2;
  const rowBearing = contour ? (downhill + 90) % 180 : 0;
  const rowReason = contour
    ? `الأرض تنحدر نحو ${['الشمال', 'الشمال الشرقي', 'الشرق', 'الجنوب الشرقي', 'الجنوب', 'الجنوب الغربي', 'الغرب', 'الشمال الغربي'][Math.round(downhill / 45) % 8]} بميل ${r1(pct)}%: اجعل الخطوط على خطوط الكنتور (بعرض المنحدر) ليبقى ماء المطر في الأرض ولا تنجرف التربة.`
    : 'الأرض شبه مستوية: الخطوط شمال – جنوب ليتوزع ضوء الشمس على جانبي الخط طوال النهار.';
  if (agro.kind === 'tree' && pct >= 8 && pct < 25) warnings.push(`الميل ${r1(pct)}%: اعمل مصاطب (جلول) أو أحواضاً هلالية حول كل شجرة لحصاد ماء المطر.`);
  if (pct >= 25) warnings.push(`الميل ${r1(pct)}% شديد: لا يُنصح بالزراعة إلا على مصاطب حجرية، وإلا فاتركها للرعي والتحريج.`);
  if (agro.kind === 'field' && pct >= 12 && pct < 25) warnings.push(`الميل ${r1(pct)}% كبير على المحاصيل الحقلية: الانجراف عالٍ. الأشجار على مصاطب أنسب.`);
  if (agro.kind === 'tree' && !irrigated && !crop.rainfedZones.includes(land.stability_zone ?? 2)) warnings.push('أمطار منطقتك لا تكفي هذه الشجرة بلا ري.');
  if (grid.source === 'flat') warnings.push('لم نتمكن من جلب ارتفاعات الأرض، فعرضناها مستوية. أعد الفتح مع الإنترنت.');

  const u = bearingVec(rowBearing), v = bearingVec(rowBearing + 90);
  const b = bounds(poly);
  const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
  const half = Math.hypot(b.maxX - b.minX, b.maxY - b.minY) / 2 + 5;

  const win = windowFor(crop, agro, today);
  // Preparation takes time (holes 3 weeks, ploughing 10 days) unless it is already done.
  const prepDays = prepared ? 0 : agro.kind === 'tree' ? 21 : 10;
  const earliest = iso(new Date(Math.max(atNoon(win.start).getTime(), atNoon(iso(today)).getTime() + prepDays * DAY)));
  const best = bestDay(weather, agro, irrigated, win, earliest);
  const D = best?.date ? best.date : earliest;
  if (earliest > win.end) warnings.push('لم يبقَ وقت كافٍ للتحضير في هذا الموسم. خطط للموسم القادم أو ازرع بلا تأخير إن كانت الأرض جاهزة.');
  const at = (days: number) => iso(new Date(atNoon(D).getTime() + days * DAY));
  const harvestDate = () => {
    const m = crop.harvest[0];
    if (m == null) return null;
    const greg = (m + 9) % 12;
    const d0 = atNoon(D);
    let y = d0.getFullYear();
    if (greg <= d0.getMonth()) y += 1;
    return iso(new Date(y, greg, 1, 12));
  };

  if (agro.kind === 'tree') {
    const [row, inRow] = agro.spacing[irrigated ? 1 : 0];
    const setback = Math.max(3, row / 2);
    const trees: XY[] = [];
    for (let a = -half; a <= half; a += inRow) for (let c = -half; c <= half; c += row) {
      const p = { x: cx + u.x * a + v.x * c, y: cy + u.y * a + v.y * c };
      if (inside(p, poly) && distToEdge(p, poly) >= setback) trees.push(p);
    }
    const rows: [XY, XY][] = [];
    for (let c = -half; c <= half; c += row) rows.push(...clipLine({ x: cx + v.x * c, y: cy + v.y * c }, u, poly));
    const n = trees.length;
    const quantities: Qty[] = [
      { label: 'عدد الأشجار', value: `${fmt(n)} شجرة`, note: `${fmt(n / Math.max(dunam, 0.001))} شجرة لكل دونم` },
      { label: 'الشتول المطلوب شراؤها', value: `${fmt(Math.ceil(n * 1.05))} شتلة`, note: 'مع 5% احتياط لتعويض ما يموت' },
      { label: 'المسافات', value: `${row} م بين الخطوط × ${inRow} م بين الأشجار`, note: `${irrigated ? 'مروية' : 'بعلية'}، ومسافة ${setback} م عن حدود الأرض` },
      { label: 'الجور', value: `${fmt(n)} جورة`, note: `بعمق وعرض ${agro.holeCm} سم` },
      { label: 'السماد العضوي المتخمر', value: `${r1((n * agro.manureKg) / 1000)} طن`, note: `${agro.manureKg} كغ لكل جورة مخلوطة بالتراب السطحي` },
      { label: 'ماء رية الزراعة', value: `${r1((n * agro.waterL) / 1000)} م³`, note: `${agro.waterL} لتراً لكل شجرة` },
    ];
    const steps: Step[] = [
      { date: at(-21), title: 'حفر الجور', text: `علّم مكان كل شجرة بالحبل والأوتاد حسب المخطط، واحفر ${fmt(n)} جورة ${agro.holeCm}×${agro.holeCm} سم. افصل التراب السطحي عن العميق.` },
      { date: at(-10), title: 'تحضير الجور', text: `اخلط ${agro.manureKg} كغ سماداً عضوياً متخمراً مع التراب السطحي في كل جورة، واتركها للتهوية.` },
      { date: D, title: 'يوم الزراعة', text: `${agro.method} اسقِ كل شجرة ${agro.waterL} لتراً.` },
      { date: at(7), title: 'رية ثانية', text: 'إن لم تمطر، اسقِ كل شجرة مرة ثانية بالكمية نفسها.' },
      { date: at(21), title: 'رية ثالثة وفحص', text: 'اسقِ إن لم تمطر، وافحص الدعامات والربطات.' },
      { date: at(60), title: 'التعويض', text: 'استبدل الشتول الميتة من الاحتياط، ونظّف دائرة متر حول كل شجرة من الأعشاب.' },
      { date: at(150), title: 'أول صيف', text: irrigated ? 'رية كل 7–10 أيام في الحر.' : 'رية كل 2–3 أسابيع في الصيف الأول حتى تثبت الجذور، ثم تعتمد على المطر.' },
    ];
    if (prepared) steps.splice(0, 2);
    return {
      kind: 'tree', areaM2, dunam, slopePct: pct, downhill, relief, elevSource: grid.source,
      rowBearing, rowText: rowWords(rowBearing), rowReason, rowSpacingM: row, inRowM: inRow, trees, rows, rowsPerDrawn: 1,
      quantities, method: agro.method, depth: null, warnings, window: win, best, steps,
      confidence: 70, sources: 'وزارة الزراعة السورية وGCSAR؛ المجلس الدولي للزيتون؛ إيكاردا (الأهلة)؛ الفاو',
    };
  }

  // Field crop
  const k = irrigated ? 1 : 0;
  const spacing = agro.rowCm / 100;
  const rowsAll: [XY, XY][] = [];
  for (let c = -half; c <= half; c += spacing) rowsAll.push(...clipLine({ x: cx + v.x * c, y: cy + v.y * c }, u, poly));
  const totalLen = rowsAll.reduce((a, [p, q]) => a + Math.hypot(q.x - p.x, q.y - p.y), 0);
  const per = Math.max(1, Math.ceil(rowsAll.length / 28));
  const rows = rowsAll.filter((_, i) => i % per === 0);
  const seed = agro.seed[k] * dunam, tsp = agro.tsp[k] * dunam, urea = agro.urea[k] * dunam;
  const bags = (kg: number) => `${Math.ceil(kg / 50)} كيس 50 كغ`;
  const quantities: Qty[] = [
    { label: 'البذار', value: `${fmt(seed)} كغ`, note: `${agro.seed[k]} كغ لكل دونم (${irrigated ? 'مروي' : 'بعلي'})` },
    { label: 'المسافات والعمق', value: `${agro.rowCm} سم بين الخطوط${agro.inRowCm ? ` و${agro.inRowCm} سم بين الجور` : ''}`, note: `عمق البذر ${agro.depth}` },
    { label: 'سماد سوبر فوسفات ثلاثي 46%', value: `${fmt(tsp)} كغ`, note: `${agro.tsp[k]} كغ/دونم مع الحراثة قبل الزراعة · ${bags(tsp)}` },
    { label: 'سماد يوريا 46%', value: `${fmt(urea)} كغ`, note: `${agro.urea[k]} كغ/دونم على دفعات (انظر الجدول) · ${bags(urea)}` },
    { label: 'طول الخطوط', value: `${fmt(totalLen / 1000)} كم`, note: `${fmt(rowsAll.length)} خطاً تقريباً` },
  ];
  const steps: Step[] = [];
  if (crop.code === 'cotton') {
    steps.push(
      { date: at(-15), title: 'رية التحضير والحراثة', text: `رية غزيرة، ثم حراثة وتسوية وتخطيط الخطوط على ${agro.rowCm} سم، مع ${fmt(tsp)} كغ سوبر فوسفات.` },
      { date: D, title: 'يوم الزراعة', text: `${agro.method} بذار ${fmt(seed)} كغ.` },
      { date: at(20), title: 'الخف', text: 'اترك نباتاً واحداً قوياً في كل جورة.' },
      { date: at(30), title: 'الدفعة الأولى من اليوريا', text: `${fmt(urea / 3)} كغ، ثم الري.` },
      { date: at(50), title: 'الدفعة الثانية من اليوريا', text: `${fmt(urea / 3)} كغ مع بداية الإزهار.` },
      { date: at(70), title: 'الدفعة الثالثة من اليوريا', text: `${fmt(urea / 3)} كغ. الري كل 7–10 أيام حسب بطاقة الطقس.` },
    );
  } else {
    const legume = crop.code === 'lentil' || crop.code === 'chickpea';
    steps.push(
      { date: at(-10), title: 'تحضير الأرض', text: `حراثة متوسطة ثم تنعيم${contour ? ' بعرض المنحدر' : ''}، ونثر ${fmt(tsp)} كغ سوبر فوسفات قبل آخر حراثة.` },
      { date: D, title: 'يوم البذار', text: `${agro.method} الكمية ${fmt(seed)} كغ على عمق ${agro.depth}.${agro.extra ? ' ' + agro.extra : ''}` },
      { date: at(12), title: 'الإنبات', text: legume ? 'افحص انتظام الإنبات وأعد زراعة البقع الفارغة.' : 'افحص الإنبات: نحو 250–350 نباتاً في المتر المربع جيد. احمِ البادرات من الطيور.' },
    );
    if (legume) {
      steps.push(
        { date: at(30), title: 'التعشيب', text: 'عشّب يدوياً أو آلياً بين الخطوط؛ البقوليات ضعيفة أمام الأعشاب في أول 6 أسابيع.' },
        { date: at(60), title: 'المراقبة', text: crop.code === 'chickpea' ? 'افحص الأوراق بعد كل مطر: بقع بنية مع حلقات = لفحة الحمص؛ اطلب المهندس فوراً.' : 'راقب المنّ وأمراض الأوراق بعد الأمطار.' },
      );
      if (urea > 0) steps.splice(1, 0, { date: at(-1), title: 'سماد بادئ صغير', text: `${fmt(urea)} كغ يوريا فقط مع البذار، فالنبات يثبت الآزوت بنفسه.` });
    } else {
      steps.push(
        { date: at(40), title: 'الدفعة الأولى من اليوريا (الإشطاء)', text: `${fmt(urea / 2)} كغ، قبل مطر متوقع أو مع رية.` },
        { date: at(50), title: 'مكافحة الأعشاب', text: 'عند 3–5 أوراق للأعشاب. استشر المهندس في نوع المبيد وجرعته.' },
        { date: at(100), title: 'الدفعة الثانية من اليوريا (الاستطالة)', text: irrigated ? `${fmt(urea / 2)} كغ مع رية.` : `${fmt(urea / 2)} كغ فقط إن كان الموسم ماطراً، وإلا فوفّرها.` },
      );
    }
  }
  if (prepared) { const i = steps.findIndex((x) => x.title === 'تحضير الأرض' || x.title === 'رية التحضير والحراثة'); if (i >= 0) steps.splice(i, 1); }
  const hd = harvestDate();
  if (hd) steps.push({ date: hd, title: 'الحصاد', text: 'عند اصفرار النبات وجفاف الحب. لا تتأخر حتى لا يتساقط الحب.' });
  if (!irrigated && !crop.rainfedZones.includes(land.stability_zone ?? 2)) warnings.push('أمطار منطقتك لا تكفي هذا المحصول بلا ري.');

  return {
    kind: 'field', areaM2, dunam, slopePct: pct, downhill, relief, elevSource: grid.source,
    rowBearing, rowText: rowWords(rowBearing), rowReason, rowSpacingM: spacing, inRowM: agro.inRowCm ? agro.inRowCm / 100 : null,
    trees: [], rows, rowsPerDrawn: per, quantities, method: agro.method, depth: agro.depth, warnings, window: win, best, steps: steps.sort((a, b) => a.date.localeCompare(b.date)),
    confidence: 70, sources: 'GCSAR ووزارة الزراعة السورية (معدلات البذار)؛ إيكاردا؛ الفاو. السماد يتغير حسب تحليل التربة.',
  };
}
