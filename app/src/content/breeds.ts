import type { Species } from '../lib/api/types';

/**
 * Breeds of farm animals kept in the Arab Middle East, with the countries where each is common.
 * Only breeds named in official or research sources are listed:
 *  - Saudi sheep & goats: FAO/MEWA "Strategies for strengthening small ruminant breeding systems in KSA" (2022).
 *  - Najdi sheep: Oklahoma State University Breeds of Livestock.
 *  - Saudi cattle: Al-Atiyat et al., Animal Genetic Resources (Cambridge, 2015).
 *  - Saudi camels: Saudipedia; MEWA; Frontiers in Veterinary Science (2025).
 *  - Syria, Iraq, Jordan, Egypt: FAO DAD-IS breed lists, GCSAR (Syria).
 * `purpose` says what the breed is mainly kept for. `countries` empty = common everywhere.
 */
export type Breed = { name: string; species: Species; countries: string[]; purpose: string; note: string };

const GULF = ['SA', 'KW', 'QA', 'BH', 'AE', 'OM'];
const LEVANT = ['SY', 'LB', 'JO', 'PS'];

export const BREEDS: Breed[] = [
  // ---- Sheep
  { name: 'عواس', species: 'sheep', countries: [...LEVANT, 'IQ', 'SA', 'KW'], purpose: 'لحم وحليب وصوف', note: 'يسمى النعيمي في الخليج. أشهر سلالة في المنطقة، ذات إلية، تتحمل الجفاف وتعطي حليباً جيداً.' },
  { name: 'نجدي', species: 'sheep', countries: ['SA', 'KW', 'QA', 'BH', 'AE'], purpose: 'لحم', note: 'كبير الجسم، أسود الجسم أبيض الرأس، يلد في كل المواسم ويكثر فيه التوائم، ويتحمل الصحراء.' },
  { name: 'حرّي (حجازي)', species: 'sheep', countries: ['SA'], purpose: 'لحم', note: 'من غرب المملكة، صبور على الحر وقلة العلف.' },
  { name: 'رفيدي', species: 'sheep', countries: ['SA', 'YE'], purpose: 'لحم', note: 'من جنوب المملكة (عسير وجازان)، صغير إلى متوسط الحجم.' },
  { name: 'سواكني', species: 'sheep', countries: ['SA', 'AE', 'QA', 'KW'], purpose: 'لحم', note: 'أصله من السودان ويُستورد كثيراً للذبح.' },
  { name: 'عربي', species: 'sheep', countries: GULF, purpose: 'لحم', note: 'غنم الخليج المحلي، صغير الحجم وقوي التحمل.' },
  { name: 'حمداني', species: 'sheep', countries: ['IQ'], purpose: 'لحم وصوف', note: 'شمال العراق.' },
  { name: 'كرادي', species: 'sheep', countries: ['IQ'], purpose: 'لحم وصوف', note: 'إقليم كردستان.' },
  { name: 'برقي', species: 'sheep', countries: ['EG'], purpose: 'لحم', note: 'الساحل الشمالي الغربي في مصر، يتحمل الرعي الصحراوي.' },
  { name: 'أوسيمي', species: 'sheep', countries: ['EG'], purpose: 'لحم وصوف', note: 'الدلتا.' },
  { name: 'رحماني', species: 'sheep', countries: ['EG'], purpose: 'لحم', note: 'شمال الدلتا.' },
  // ---- Goats
  { name: 'شامي (دمشقي)', species: 'goat', countries: [...LEVANT, 'IQ', 'EG', ...GULF], purpose: 'حليب', note: 'أفضل ماعز حلوب في المنطقة، طويل الأذنين، يحتاج علفاً جيداً.' },
  { name: 'جبلي (أسود)', species: 'goat', countries: [...LEVANT, 'IQ'], purpose: 'لحم وشعر', note: 'ماعز البادية والجبال، قليل الكلفة وقوي.' },
  { name: 'عارضي', species: 'goat', countries: ['SA'], purpose: 'لحم وشعر', note: 'وسط المملكة (العارض)، أسود طويل الشعر، يتحمل الحر.' },
  { name: 'حجازي', species: 'goat', countries: ['SA'], purpose: 'لحم', note: 'غرب المملكة.' },
  { name: 'نجدي', species: 'goat', countries: ['SA', 'KW'], purpose: 'لحم', note: 'وسط وشمال المملكة.' },
  { name: 'زرايبي', species: 'goat', countries: ['EG'], purpose: 'حليب ولحم', note: 'يكثر فيه التوائم.' },
  { name: 'باطنة', species: 'goat', countries: ['OM', 'AE'], purpose: 'لحم', note: 'سهل الباطنة في عُمان.' },
  { name: 'ظفاري', species: 'goat', countries: ['OM'], purpose: 'لحم', note: 'محافظة ظفار.' },
  { name: 'مرعز', species: 'goat', countries: ['IQ'], purpose: 'شعر ناعم', note: 'شمال العراق.' },
  { name: 'بلدي', species: 'goat', countries: [], purpose: 'لحم وحليب', note: 'خليط محلي.' },
  // ---- Cattle
  { name: 'هولشتاين فريزيان (الهولندية)', species: 'cattle', countries: [], purpose: 'حليب', note: 'أعلى إنتاجاً للحليب، تحتاج تبريداً في الصيف وعلفاً متوازناً.' },
  { name: 'حساوي', species: 'cattle', countries: ['SA'], purpose: 'حليب ولحم', note: 'من الأحساء، صغيرة الحجم وتتحمل الحر والرطوبة.' },
  { name: 'جبلي (تهامي)', species: 'cattle', countries: ['SA', 'YE'], purpose: 'لحم وعمل', note: 'أبقار بسنام من جنوب غرب الجزيرة، قوية وقليلة الكلفة.' },
  { name: 'شامي', species: 'cattle', countries: ['SY', 'LB'], purpose: 'حليب', note: 'سلالة محلية حلوب.' },
  { name: 'عكشي', species: 'cattle', countries: ['SY'], purpose: 'لحم وحليب', note: 'صغيرة، تتحمل ظروف الجبال.' },
  { name: 'جنوبي', species: 'cattle', countries: ['IQ'], purpose: 'حليب ولحم', note: 'جنوب العراق.' },
  { name: 'بلدي مصري', species: 'cattle', countries: ['EG'], purpose: 'لحم وحليب', note: 'تتحمل الأمراض المحلية.' },
  { name: 'جاموس', species: 'cattle', countries: ['EG', 'IQ'], purpose: 'حليب دسم ولحم', note: 'يحتاج ماء للتبرد، حليبه عالي الدسم.' },
  { name: 'هجين هولندي', species: 'cattle', countries: [], purpose: 'حليب', note: 'هولشتاين × محلي، يجمع بين الإنتاج والتحمل.' },
  { name: 'محلي', species: 'cattle', countries: [], purpose: 'لحم وحليب', note: '' },
  // ---- Camels
  { name: 'المجاهيم', species: 'camel', countries: ['SA', 'KW', 'QA', 'AE', 'OM'], purpose: 'حليب', note: 'سوداء كبيرة الجسم، أكثر الإبل حليباً، من جنوب المملكة والربع الخالي.' },
  { name: 'المغاتير (الوضح)', species: 'camel', countries: ['SA', 'KW', 'QA'], purpose: 'جمال وحليب', note: 'بيضاء، من شمال المملكة، مطلوبة في مسابقات المزاين.' },
  { name: 'الحُمر', species: 'camel', countries: ['SA'], purpose: 'لحم وحليب', note: 'منها العمانية (الباطنية) والحرائر والحجازية (الحضنية).' },
  { name: 'الشُّعل', species: 'camel', countries: ['SA'], purpose: 'لحم وحليب', note: 'لونها بين الأحمر والأشقر.' },
  { name: 'الصُّفر', species: 'camel', countries: ['SA'], purpose: 'لحم وحليب', note: '' },
  { name: 'الشُّقح', species: 'camel', countries: ['SA'], purpose: 'جمال وحليب', note: '' },
  { name: 'الأوارك', species: 'camel', countries: ['SA', 'YE'], purpose: 'لحم', note: 'جنوب غرب المملكة.' },
  { name: 'السواحل', species: 'camel', countries: ['SA', 'YE'], purpose: 'حليب ولحم', note: 'ساحل تهامة، تتحمل الحر والرطوبة.' },
  { name: 'العوادي', species: 'camel', countries: ['SA'], purpose: 'لحم', note: '' },
  { name: 'عُماني', species: 'camel', countries: ['OM', 'AE'], purpose: 'سباق', note: 'خفيف وسريع.' },
  { name: 'سوداني (بشاري وعنافي)', species: 'camel', countries: ['SA', 'EG', 'AE', 'QA'], purpose: 'سباق ولحم', note: 'يُستورد من السودان.' },
  { name: 'عربي', species: 'camel', countries: [], purpose: 'لحم وحليب', note: 'إبل محلية من غير سلالة محددة.' },
  // ---- Poultry
  { name: 'بلدي', species: 'poultry', countries: [], purpose: 'بيض ولحم', note: 'يتحمل الأمراض، إنتاجه أقل.' },
  { name: 'فيومي', species: 'poultry', countries: ['EG'], purpose: 'بيض', note: 'دجاج مصري محلي مقاوم.' },
  { name: 'بياض تجاري (لوهمان، هايلاين، ISA)', species: 'poultry', countries: [], purpose: 'بيض', note: 'نحو 300 بيضة في السنة بالرعاية الجيدة.' },
  { name: 'لاحم تجاري (روس، كوب)', species: 'poultry', countries: [], purpose: 'لحم', note: 'يصل وزن الذبح في نحو 5–6 أسابيع.' },
  { name: 'رومي (ديك حبش)', species: 'poultry', countries: [], purpose: 'لحم', note: '' },
  { name: 'بط', species: 'poultry', countries: [], purpose: 'لحم وبيض', note: '' },
  { name: 'سمّان', species: 'poultry', countries: [], purpose: 'بيض ولحم', note: 'يفقس في نحو 17 يوماً.' },
  { name: 'حمام', species: 'poultry', countries: [], purpose: 'لحم', note: '' },
  // ---- Horses
  { name: 'عربي أصيل', species: 'horse', countries: [], purpose: 'ركوب وسباق وجمال', note: 'أرسانه المعروفة: كحيلان وصقلاوي وعبيان وحمداني وهدبان.' },
  { name: 'إنجليزي أصيل', species: 'horse', countries: [], purpose: 'سباق', note: '' },
  { name: 'بلدي', species: 'horse', countries: [], purpose: 'عمل', note: '' },
];

/** Breeds of a species, those common in the farmer's country first. */
export function breedsFor(species: Species, country: string | null | undefined): Breed[] {
  const all = BREEDS.filter((b) => b.species === species);
  const here = all.filter((b) => country && b.countries.includes(country));
  const rest = all.filter((b) => !here.includes(b) && (b.countries.length === 0 || !country));
  const far = all.filter((b) => !here.includes(b) && !rest.includes(b));
  return [...here, ...rest, ...far];
}
export const breedInfo = (species: Species, name: string | null | undefined) => BREEDS.find((b) => b.species === species && b.name === name);
