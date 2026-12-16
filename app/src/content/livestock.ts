import type { Icon3DName } from '../components/Icon3D';
import type { Species } from '../lib/api/types';
import { BREEDS } from './breeds';

const names = (s: Species) => BREEDS.filter((b) => b.species === s).map((b) => b.name);

export const SPECIES: { id: Species; name: string; icon: Icon3DName; breeds: string[]; gestationDays?: number; incubationDays?: number }[] = [
  { id: 'sheep', name: 'أغنام', icon: 'sheep', breeds: names('sheep'), gestationDays: 150 },
  { id: 'goat', name: 'ماعز', icon: 'goat', breeds: names('goat'), gestationDays: 150 },
  { id: 'cattle', name: 'أبقار', icon: 'cow', breeds: names('cattle'), gestationDays: 283 },
  { id: 'poultry', name: 'دواجن', icon: 'chicken', breeds: names('poultry'), incubationDays: 21 },
  { id: 'camel', name: 'جمال', icon: 'camel', breeds: names('camel'), gestationDays: 390 },
  { id: 'horse', name: 'خيول', icon: 'horse', breeds: names('horse'), gestationDays: 340 },
];

export const speciesInfo = (s: Species) => SPECIES.find((x) => x.id === s)!;

export type VaccinePlan = { name: string; months: number[]; note: string; confidence: number };

// Season months: 0 = تشرين الأول … 11 = أيلول.
// Sheep & goats: NE Syria sheep programme 2022 + WOAH Syria FMD/PPR reports.
// Vaccine type and dose are always decided by the veterinarian.
export const VACCINES: Partial<Record<Species, VaccinePlan[]>> = {
  sheep: [
    { name: 'التسمم المعوي (C وD)', months: [6], note: 'نيسان', confidence: 85 },
    { name: 'طاعون المجترات الصغيرة (PPR)', months: [6, 7], note: 'نيسان – أيار · إلزامي ومجاني', confidence: 90 },
    { name: 'البروسيلا', months: [6, 7], note: 'نيسان – أيار · ينتقل للإنسان', confidence: 85 },
    { name: 'الحمى القلاعية', months: [6, 0, 1], note: 'جرعة في نيسان ومعززة في تشرين', confidence: 90 },
    { name: 'جدري الأغنام', months: [8, 9, 10], note: 'حزيران – آب', confidence: 85 },
  ],
  goat: [
    { name: 'طاعون المجترات الصغيرة (PPR)', months: [6, 7], note: 'نيسان – أيار · إلزامي ومجاني', confidence: 85 },
    { name: 'التسمم المعوي', months: [6], note: 'نيسان', confidence: 75 },
    { name: 'الحمى القلاعية', months: [6, 0, 1], note: 'جرعة في نيسان ومعززة في تشرين', confidence: 80 },
  ],
  // Camels: WOAH Terrestrial Manual (camelpox) and MEWA campaigns. Timing follows the ministry's campaign in each area.
  camel: [
    { name: 'جدري الإبل', months: [], note: 'الحي المضعف يحمي 6 سنوات على الأقل، والمعطل سنة · للحيران من عمر 6 أشهر حسب الطبيب', confidence: 85 },
    { name: 'التسمم المعوي (كلوستريديا)', months: [], note: 'مرة في السنة، وقبل التسمين', confidence: 70 },
    { name: 'حملة الوزارة', months: [], note: 'تطعيمات مجانية تحددها وزارة البيئة في منطقتك', confidence: 80 },
  ],
  cattle: [
    { name: 'الحمى القلاعية', months: [6, 0, 1], note: 'مرتان في السنة · إلزامي ومجاني', confidence: 90 },
    { name: 'الجلد العقدي (LSD)', months: [5, 6], note: 'آذار – نيسان قبل موسم الحشرات · مرة في السنة', confidence: 75 },
    { name: 'البروسيلا للعجلات', months: [], note: 'مرة واحدة بعمر 3–8 أشهر · ينتقل للإنسان عبر الحليب', confidence: 80 },
  ],
};

export const TEETH_AGE: { teeth: string; sheep: string; cattle: string }[] = [
  { teeth: '8 أسنان حليبية', sheep: 'أقل من سنة', cattle: 'أقل من 18 شهراً' },
  { teeth: '2 دائمة', sheep: 'سنة – سنة ونصف', cattle: 'نحو سنتين' },
  { teeth: '4 دائمة', sheep: 'سنتان', cattle: 'نحو 3 سنوات' },
  { teeth: '6 دائمة', sheep: '3 سنوات', cattle: 'نحو 4 سنوات' },
  { teeth: '8 دائمة', sheep: '4 سنوات', cattle: '5 سنوات' },
  { teeth: '8 مع تآكل', sheep: 'أكثر من 5 سنوات', cattle: 'أكثر من 6 سنوات' },
];

export function ageLabel(months: number | null | undefined) {
  if (months == null) return 'غير معروف';
  if (months < 12) return `${months} شهر`;
  const y = Math.floor(months / 12), m = months % 12;
  return m ? `${y} سنة و${m} شهر` : `${y} سنة`;
}

// ---------------------------------------------------------------------------------------
// Holstein-Friesian («الأبقار الهولندية»): the main dairy breed on Syrian dairy farms.
// Numbers are for good management in the region, not the higher figures of European herds.
// Sources: FAO Dairy Production and Products; NRC Nutrient Requirements of Dairy Cattle (2001);
// GCSAR cattle research (Syria); Wood (1967) lactation curve.
export const isHolstein = (breed: string | null | undefined) => !!breed && /هولشتاين|هولندي|فريزيان|holstein|friesian/i.test(breed);

export const HOLSTEIN = {
  name: 'هولشتاين فريزيان (الأبقار الهولندية)',
  facts: [
    { k: 'إنتاج الحليب', v: '4500–7000 كغ في الموسم (305 أيام) بإدارة جيدة في المنطقة؛ ذروة 25–35 كغ يومياً بعد 6–8 أسابيع من الولادة.' },
    { k: 'وزن البقرة', v: '550–650 كغ.' },
    { k: 'أول تلقيح', v: 'بعمر 13–15 شهراً عندما تبلغ نحو 360–380 كغ، لتلد أول مرة بعمر 22–25 شهراً.' },
    { k: 'بعد الولادة', v: 'التلقيح التالي بعد 50–90 يوماً؛ الهدف ولادة كل 12–13 شهراً. فترة الحمل نحو 280 يوماً.' },
    { k: 'التجفيف', v: 'أوقف الحلب قبل الولادة التالية بـ 60 يوماً لتستعيد الضرع قوتها.' },
    { k: 'الماء', v: 'نحو 4–5 لترات لكل كغ حليب، أي 80–120 لتراً يومياً، وأكثر في الصيف.' },
  ],
  feeding: [
    'المادة الجافة: نحو 3–3.5% من وزنها يومياً (18–22 كغ للبقرة الحلوب).',
    'العلف الخشن (تبن، دريس، سيلاج، برسيم) لا يقل عن 40–50% من المادة الجافة حفاظاً على الكرش.',
    'المركز: نحو 1 كغ لكل 2–2.5 كغ حليب فوق حاجة الحفاظ، مقسوماً على وجبتين أو ثلاث.',
    'أملاح معدنية وكالسيوم دائماً، وقلل الكالسيوم في آخر أسبوعين قبل الولادة لتجنب حمى الحليب.',
  ],
  health: [
    'التهاب الضرع: افحص الحليب الأول من كل ربع قبل الحلب، ونظّف الحلمات وغطّسها بعد الحلب.',
    'حمى الحليب والكيتوزية في أول أسبوعين بعد الولادة: راقب الأكل والوقوف.',
    'العرج: نظّف الأرض، وقلّم الأظلاف مرتين في السنة.',
    'حساسة للحر أكثر من الأبقار الشامية: الإجهاد الحراري يبدأ عند مؤشر 68 (انظر بطاقة الطقس).',
  ],
  source: 'FAO؛ NRC 2001؛ الهيئة العامة للبحوث العلمية الزراعية GCSAR',
  confidence: 80,
};

/** Wood (1967) lactation curve y = a·t^b·e^(−ct), set for about 5,500 kg in 305 days (regional good management). */
export function expectedMilk(daysInMilk: number) {
  if (daysInMilk < 1 || daysInMilk > 400) return null;
  const a = 13, b = 0.21, c = 0.0042;
  return a * Math.pow(daysInMilk, b) * Math.exp(-c * daysInMilk);
}

/** Simple, actionable reading of the last week of milk records. */
export function milkAdvice(avgKg: number, daysInMilk: number | null): { level: 'good' | 'warn' | 'info'; text: string } {
  if (daysInMilk == null) return { level: 'info', text: `متوسط آخر أسبوع ${avgKg.toFixed(1)} كغ يومياً. سجّل تاريخ الولادة («ولادة» في السجل) لنقارن مع المتوقع.` };
  const exp = expectedMilk(daysInMilk);
  if (exp == null) return { level: 'info', text: `مرّ ${daysInMilk} يوماً على الولادة: موعد التجفيف قد حان إن كانت عشاراً.` };
  const ratio = avgKg / exp;
  const base = `اليوم ${daysInMilk} من موسم الحليب. المتوقع نحو ${exp.toFixed(0)} كغ، ومتوسطها ${avgKg.toFixed(1)} كغ.`;
  if (ratio < 0.8) return { level: 'warn', text: `${base} أقل من المتوقع بأكثر من 20%: افحص الضرع (التهاب خفي)، والماء، وطاقة العلف المركز، والإجهاد الحراري، واطلب الطبيب إن نقص فجأة.` };
  const extra = daysInMilk >= 45 && daysInMilk <= 90 ? ' هذا وقت التلقيح: راقب علامات الشبق صباحاً ومساءً.' : daysInMilk > 305 ? ' اقترب موعد التجفيف.' : '';
  return { level: 'good', text: `${base} إنتاج جيد.${extra}` };
}
