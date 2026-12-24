import AsyncStorage from '@react-native-async-storage/async-storage';
import { areaDunam, areaM2, centroid, duplicateText, sameLand, type Boundary } from '../landShape';
import type { AuthListener, Backend } from './backend';
import { AppError } from './types';
import type {
  AdminStats, Animal, AnimalEvent, AuditEntry, MoneyEntry, Question, Diagnosis, DiagnosisResult, DiagnosisSubject, Broadcast, HatchBatch, Land, LandPoint, Message, PoultryHouse, PoultryLog, Profile, ServiceRequest, SignUpMeta, PriceItem, SellerShop, AbuseReport,
} from './types';
import { isEmail } from '../login';

/**
 * Demo backend: local data on this device only, for trying Baydar without a
 * server. It enforces the same rules as the database (roles, ownership,
 * first-to-accept, protected fields) so the trial behaves like the real app.
 * Verification code for every SMS in demo mode: 123456.
 */
export const DEMO_CODE = '123456';
export const DEMO_PASSWORD = 'Baydar#2026';

/** Same rules as the database (migration 17): no two lands of one owner with the same name or on the same place. */
function notDuplicate(d: { lands: Land[]; points: LandPoint[] }, l: Land, checkName: boolean, checkPlace: boolean, poly?: Boundary) {
  const cornersOf = (id: string): Boundary => d.points.filter((x) => x.land_id === id && x.kind === 'corner').sort((a, b) => a.seq - b.seq).map((x) => [x.latitude, x.longitude]);
  for (const o of d.lands) {
    if (o.owner_id !== l.owner_id || o.id === l.id) continue;
    const what = sameLand({ ...l, corners: poly ?? [] }, { ...o, corners: cornersOf(o.id) }, checkName, checkPlace);
    if (what) throw new AppError(duplicateText(o.name, what), 'duplicate');
  }
}

const KEY = 'baydar-demo-v9';

type UserRec = { id: string; phone: string; pw: string; profile: Profile };
type DB = {
  users: UserRec[];
  lands: Land[];
  animals: Animal[];
  events: AnimalEvent[];
  requests: ServiceRequest[];
  messages: Message[];
  broadcasts: Broadcast[];
  audit: AuditEntry[];
  vdocs: { user_id: string; licence: string }[];
  houses: PoultryHouse[];
  plogs: PoultryLog[];
  batches: HatchBatch[];
  points: LandPoint[];
  money: MoneyEntry[];
  diagnoses?: Diagnosis[];
  questions?: Question[];
  shops?: SellerShop[];
  prices?: PriceItem[];
  reports?: AbuseReport[];
  blocks?: { blocker_id: string; blocked_id: string; created_at: string }[];
  session: string | null;
  pendingSignups: Record<string, { pw: string; meta: SignUpMeta }>;
  emailChanges?: Record<string, string>; // user id → new address waiting for its codes
  failed: Record<string, { count: number; until: number }>;
};

// Not a real password hash: demo data never leaves the device. The real app
// relies on Supabase Auth (bcrypt) and never stores passwords on the phone.
function weakHash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return 'd' + (h >>> 0).toString(16);
}
const now = () => new Date().toISOString();
const uuid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
const daysAgo = (d: number) => new Date(Date.now() - d * 864e5).toISOString();

/** A demo account is found by its phone or its email. */
const matches = (u: { phone: string; profile: Profile }, login: string) =>
  u.phone === login || (!!u.profile.phone && u.profile.phone === login) || (!!u.profile.email && u.profile.email === login);

function profile(id: string, phone: string | null, p: Partial<Profile>): Profile {
  return {
    id, phone, email: null, contact_phone: null, country: 'SY', full_name: 'مستخدم', governorate: 'الحسكة', village: null, role: 'member',
    verification_status: 'none', farms: false, raises_livestock: false, keeps_poultry: false, available: true, suspended: false,
    // the sample accounts have proven their sign-in address; new sign-ups pass nulls
    email_verified_at: p.email ? daysAgo(30) : null, phone_verified_at: phone ? daysAgo(30) : null,
    created_at: daysAgo(30), ...p,
  };
}

function seed(): DB {
  const farmer = 'demo-farmer', vet = 'demo-vet', agro = 'demo-agro', admin = 'demo-admin', vet2 = 'demo-vet2', poul = 'demo-poultry';
  const pw = weakHash(DEMO_PASSWORD);
  const users: UserRec[] = [
    { id: farmer, phone: '963911111111', pw, profile: profile(farmer, '963911111111', { full_name: 'أبو محمد', village: 'تل تمر', farms: true, raises_livestock: true }) },
    { id: vet, phone: '963933333333', pw, profile: profile(vet, '963933333333', { full_name: 'د. سامر', village: 'الحسكة', role: 'vet', verification_status: 'verified' }) },
    { id: agro, phone: '963944444444', pw, profile: profile(agro, '963944444444', { full_name: 'م. ليلى', village: 'القامشلي', role: 'agronomist', verification_status: 'verified' }) },
    { id: vet2, phone: '963955555555', pw, profile: profile(vet2, '963955555555', { full_name: 'د. نزار', role: 'vet', verification_status: 'pending', governorate: 'حلب' }) },
    { id: 'demo-email', phone: 'sami@baydar.tech', pw, profile: profile('demo-email', null, { full_name: 'سامي', email: 'sami@baydar.tech', contact_phone: '963966000111', governorate: 'حمص', village: 'تلكلخ', farms: true }) },
    { id: 'demo-saudi', phone: '966500000001', pw, profile: profile('demo-saudi', '966500000001', { full_name: 'أبو فهد', country: 'SA', governorate: 'القصيم', village: 'عنيزة', farms: true, raises_livestock: true }) },
    { id: poul, phone: '963922222222', pw, profile: profile(poul, '963922222222', { full_name: 'أبو خالد', governorate: 'حماة', village: 'السلمية', keeps_poultry: true }) },
    { id: admin, phone: '963900000000', pw, profile: profile(admin, '963900000000', { full_name: 'مدير بيدر', role: 'admin', governorate: null }) },
    { id: 'demo-seller', phone: '963988888888', pw, profile: profile('demo-seller', '963988888888', { full_name: 'مشتل الجزيرة', role: 'seller', verification_status: 'verified', village: 'تل تمر' }) },
    { id: 'demo-seller2', phone: '963977777777', pw, profile: profile('demo-seller2', '963977777777', { full_name: 'بذور الشام', role: 'seller', verification_status: 'verified', governorate: 'ريف دمشق', village: 'الزبداني' }) },
  ];
  const land: Land = {
    id: 'land-1', owner_id: farmer, name: 'حقل تل تمر', governorate: 'الحسكة', village: 'تل تمر', area_dunam: 40,
    irrigation: 'rainfed', stability_zone: 2, soil_ph: 7.8, soil_ec: 2.1, organic_matter: 1.2, texture: 'clay',
    previous_crops: ['wheat'], latitude: 36.652, longitude: 40.372, created_at: daysAgo(20),
  };
  const grove: Land = {
    id: 'land-2', owner_id: farmer, name: 'كرم الزيتون الجديد', governorate: 'ريف دمشق', village: 'الزبداني', area_dunam: 12,
    irrigation: 'well', stability_zone: 1, soil_ph: 7.6, soil_ec: 0.9, organic_matter: 1.8, texture: 'loam',
    previous_crops: [], latitude: 33.7255, longitude: 36.0915, created_at: daysAgo(5),
  };
  // Corners walked with GPS (demo). Two spots with notes; photos are added by the user.
  const pt = (id: string, land: string, kind: LandPoint['kind'], seq: number, lat: number, lon: number, note: string | null = null): LandPoint => ({
    id, land_id: land, owner_id: farmer, kind, seq, latitude: lat, longitude: lon, altitude_m: null, accuracy_m: 4, note, photo_path: null, created_at: daysAgo(4),
  });
  const points: LandPoint[] = [
    pt('lp-1', 'land-2', 'corner', 0, 33.72505, 36.09075), pt('lp-2', 'land-2', 'corner', 1, 33.72545, 36.09210),
    pt('lp-3', 'land-2', 'corner', 2, 33.72620, 36.09190), pt('lp-4', 'land-2', 'corner', 3, 33.72590, 36.09050),
    pt('lp-5', 'land-2', 'water', 10, 33.72530, 36.09110, 'البئر'), pt('lp-6', 'land-2', 'rock', 11, 33.72600, 36.09160, 'صخور ظاهرة'),
    pt('lp-7', 'land-1', 'corner', 0, 36.6510, 40.3705), pt('lp-8', 'land-1', 'corner', 1, 36.6512, 40.3733),
    pt('lp-9', 'land-1', 'corner', 2, 36.6526, 40.3732), pt('lp-10', 'land-1', 'corner', 3, 36.6525, 40.3704),
  ];
  const mk = (id: string, species: Animal['species'], tag: string, breed: string, sex: Animal['sex'], age: number, head = 1): Animal => ({
    id, owner_id: farmer, species, tag, breed, sex, birth_date: null, age_estimate_months: age, head_count: head,
    isolated: false, notes: null, created_at: daysAgo(15),
  });
  const animals = [
    mk('an-1', 'sheep', 'SY-0214', 'عواس', 'female', 24),
    mk('an-2', 'sheep', 'SY-0187', 'عواس', 'female', 36),
    mk('an-3', 'sheep', 'SY-0031', 'عواس', 'male', 18),
    mk('an-4', 'cattle', 'BQ-031', 'شامي', 'female', 60),
    mk('an-5', 'poultry', 'قن 1', 'بياض', 'group', 7, 25),
    mk('an-6', 'cattle', 'BQ-044', 'هولشتاين فريزيان (الهولندية)', 'female', 48),
    { ...mk('an-7', 'camel', 'مجهم-12', 'المجاهيم', 'female', 84), owner_id: 'demo-saudi', id_method: 'microchip' as const, eid: '682000000000112' },
    { ...mk('an-8', 'camel', 'وضحى-3', 'المغاتير (الوضح)', 'female', 60), owner_id: 'demo-saudi', id_method: 'microchip' as const, eid: '682000000000103', tag_color: 'أبيض' },
    { ...mk('an-9', 'sheep', 'نجدي 1–40', 'نجدي', 'group', 20, 40), owner_id: 'demo-saudi', tag_color: 'أصفر' },
  ];
  const events: AnimalEvent[] = [
    { id: 'ev-1', animal_id: 'an-1', kind: 'vaccination', title: 'طاعون المجترات الصغيرة (PPR)', details: null, withdrawal_days: null, occurred_on: '2026-04-12', due_on: null, created_by: farmer, created_at: daysAgo(240) },
    { id: 'ev-2', animal_id: 'an-1', kind: 'vaccination', title: 'التسمم المعوي', details: null, withdrawal_days: null, occurred_on: '2026-04-12', due_on: null, created_by: farmer, created_at: daysAgo(240) },
    { id: 'ev-3', animal_id: 'an-6', kind: 'birth', title: 'ولادة عجلة', details: null, withdrawal_days: null, occurred_on: daysAgo(55).slice(0, 10), due_on: null, created_by: farmer, created_at: daysAgo(55) },
    ...[0, 1, 2, 3, 4, 5, 6].map((i): AnimalEvent => {
      const kg = [24.5, 25, 23.8, 24.2, 22.9, 23.5, 24][i];
      return { id: `ev-m${i}`, animal_id: 'an-6', kind: 'milk', title: `${kg} كغ`, details: String(kg), withdrawal_days: null, occurred_on: daysAgo(i).slice(0, 10), due_on: null, created_by: farmer, created_at: daysAgo(i) };
    }),
  ];
  const houses: PoultryHouse[] = [
    { id: 'ph-1', owner_id: poul, name: 'العنبر 1', purpose: 'layers', system: 'cage', ventilation: 'tunnel', breed: 'هاي لاين براون',
      birds_placed: 12000, placed_on: daysAgo(15 * 7).slice(0, 10), age_at_placement_weeks: 17, length_m: 90, width_m: 12,
      governorate: 'حماة', notes: null, created_at: daysAgo(105) },
    { id: 'ph-2', owner_id: poul, name: 'عنبر الأمهات', purpose: 'breeders', system: 'floor', ventilation: 'fans', breed: 'أمهات لوهمان براون',
      birds_placed: 3000, placed_on: daysAgo(40 * 7).slice(0, 10), age_at_placement_weeks: 20, length_m: 60, width_m: 10,
      governorate: 'حماة', notes: 'ومعها 300 ديك', created_at: daysAgo(280) },
  ];
  const plogs: PoultryLog[] = [];
  for (let i = 1; i <= 30; i++) {
    // A small, believable dip in the last days so the advice has something to say.
    const dip = i <= 3 ? 0.05 : 0;
    const alive1 = 12000 - 3 * (120 - i);
    plogs.push({ id: `pl-1-${i}`, house_id: 'ph-1', owner_id: poul, log_date: daysAgo(i).slice(0, 10), eggs: Math.round(alive1 * (0.93 - dip + ((i * 7) % 5) / 500)),
      broken: 95 + (i % 4) * 10, deaths: 2 + (i % 3) + (i <= 3 ? 4 : 0), feed_kg: 1340 - (i <= 3 ? 60 : 0), water_l: i === 1 ? 2150 : 2700, note: null, created_at: daysAgo(i) });
    const alive2 = 3000 - (300 - i) * 0.15;
    plogs.push({ id: `pl-2-${i}`, house_id: 'ph-2', owner_id: poul, log_date: daysAgo(i).slice(0, 10), eggs: Math.round(alive2 * (0.83 + ((i * 3) % 4) / 400)),
      broken: 25 + (i % 3) * 4, deaths: i % 3 === 0 ? 1 : 0, feed_kg: 390, water_l: 800, note: null, created_at: daysAgo(i) });
  }
  const batches: HatchBatch[] = [
    { id: 'hb-1', owner_id: poul, name: 'دفعة 14', source_house_id: 'ph-2', set_on: daysAgo(12).slice(0, 10), eggs_set: 4800, infertile: 380, hatched: null, status: 'incubating', notes: null, created_at: daysAgo(12) },
    { id: 'hb-2', owner_id: poul, name: 'دفعة 13', source_house_id: 'ph-2', set_on: daysAgo(40).slice(0, 10), eggs_set: 4800, infertile: 520, hatched: 3700, status: 'done', notes: null, created_at: daysAgo(40) },
  ];
  const requests: ServiceRequest[] = [
    { id: 'rq-1', requester_id: farmer, kind: 'vet', urgent: true, animal_id: 'an-1', land_id: null,
      description: 'حرارة مرتفعة وقلة أكل منذ يومين، مع سعال خفيف.', governorate: 'الحسكة', village: 'تل تمر',
      status: 'open', assignee_id: null, accepted_at: null, closed_at: null, rating: null, created_at: daysAgo(0.01) },
  ];
  const broadcasts: Broadcast[] = [
    { id: 'bc-1', governorate: 'الحسكة', title: 'موسم زراعة الشعير', body: 'أكمل زراعة الشعير البعلي قبل نهاية كانون الأول، وتابع بطاقة الطقس لاختيار يوم قبل المطر.', audience: 'farmers', created_at: daysAgo(1) },
    { id: 'bc-2', governorate: null, title: 'تذكير: الجرعة المعززة للحمى القلاعية', body: 'موعدها تشرين الأول – تشرين الثاني. راجع طبيبك البيطري.', audience: 'livestock', created_at: daysAgo(3) },
  ];
  const shops: SellerShop[] = [
    { seller_id: 'demo-seller', shop_name: 'مشتل الجزيرة', country: 'SY', governorate: 'الحسكة', city: 'تل تمر', address: 'طريق الحسكة', latitude: 36.6545, longitude: 40.3712,
      contact_phone: '963988888888', whatsapp: true, hours: '7 صباحاً – 7 مساءً', services: ['delivery', 'fertilizer', 'advice', 'nursery'], about: 'بذور حبوب وخضار معقّمة، وأشتال فواكه وورود من مشتلنا.', updated_at: daysAgo(2) },
    { seller_id: 'demo-seller2', shop_name: 'بذور الشام', country: 'SY', governorate: 'ريف دمشق', city: 'الزبداني', address: 'السوق', latitude: 33.7247, longitude: 36.1001,
      contact_phone: '963977777777', whatsapp: true, hours: '8 صباحاً – 6 مساءً', services: ['pesticides', 'irrigation', 'tools'], about: null, updated_at: daysAgo(6) },
  ];
  const price = (seller: string, i: number, item_code: string, crop_type: PriceItem['crop_type'], form: PriceItem['form'], name: string, value: number, unit: string): PriceItem =>
    ({ id: `pr-${seller}-${i}`, seller_id: seller, item_code, crop_type, form, name, price: value, unit, currency: 'SYP', active: true });
  const prices: PriceItem[] = [
    price('demo-seller', 1, 'wheat', 'cereal', 'seed', 'قمح (حنطة)', 4500, 'كغ'),
    price('demo-seller', 2, 'barley', 'cereal', 'seed', 'شعير', 3800, 'كغ'),
    price('demo-seller', 3, 'lentil', 'legume', 'seed', 'عدس', 9000, 'كغ'),
    price('demo-seller', 4, 'chickpea', 'legume', 'seed', 'حمص', 11000, 'كغ'),
    price('demo-seller', 5, 'tomato', 'veg', 'seedling', 'طماطم (بندورة)', 350, 'شتلة'),
    price('demo-seller', 6, 'tomato', 'veg', 'seed', 'طماطم (بندورة)', 25000, 'ظرف'),
    price('demo-seller', 7, 'garden_rose', 'flower', 'seedling', 'ورد جوري (ورد الحدائق)', 9000, 'شتلة'),
    price('demo-seller', 8, 'olive', 'oilseed', 'sapling', 'زيتون', 15000, 'غرسة'),
    price('demo-seller2', 1, 'apple', 'fruit', 'sapling', 'تفاح', 18000, 'غرسة'),
    price('demo-seller2', 2, 'cherry', 'fruit', 'sapling', 'كرز', 20000, 'غرسة'),
    price('demo-seller2', 3, 'tulip', 'flower', 'bulb', 'توليب (خزامى هولندية)', 2500, 'بصلة'),
    price('demo-seller2', 4, 'potato', 'root', 'tuber', 'بطاطا (بطاطس)', 6000, 'كغ'),
  ];
  return {
    users, lands: [land, grove], animals, events, requests, messages: [], broadcasts, audit: [], vdocs: [], houses, plogs, batches, points, money: seedMoney(farmer, poul),
    shops, prices, session: null, pendingSignups: {}, failed: {},
  };
}

/** The trial has no AI: a few fixed answers so the screen can be tried. */
function sampleAnswer(q: string) {
  if (/قمح|شعير|زرع/.test(q)) return 'مثال تجريبي: ازرع القمح البعل بعد أول مطرة جيدة، عادة من منتصف تشرين الثاني إلى منتصف كانون الأول. حضّر الأرض بحراثة سطحية، واستخدم بذاراً محسّناً معقماً. اسأل مهندساً زراعياً في منطقتك عن الصنف الأنسب.';
  if (/لقاح|غنم|أغنام|ماعز|بقر/.test(q)) return 'مثال تجريبي: التزم بجدول اللقاحات في صفحة القطيع، وأهمها الحمى القلاعية وطاعون المجترات الصغيرة والتسمم المعوي. اسأل الطبيب البيطري عن المواعيد في منطقتك، ولا تعطِ دواءً دون استشارته.';
  if (/دجاج|بيض|مدجنة|صوص|صيصان/.test(q)) return 'مثال تجريبي: إذا قلّ البيض فجأة فراجع الماء أولاً، ثم العلف والإضاءة والحرارة. إذا رافق ذلك نفوق أو أعراض تنفسية فاعزل الطيور المريضة واتصل بالطبيب البيطري اليوم.';
  return 'مثال تجريبي: في النسخة الحقيقية يجيب بيدر عن أسئلة الزراعة والمواشي والدواجن بجواب قصير يناسب بلدك وموسمك، ويمكنك سماعه بصوت عالٍ.';
}

/** The trial has no AI: it shows a fixed example so the screens can be tried. */
function sampleDiagnosis(s: DiagnosisSubject): DiagnosisResult {
  if (s === 'plant') return {
    usable: true, retake_tip: null, urgent: false, report_to_authorities: false, expert: 'agronomist',
    summary: 'مثال تجريبي: البقع البنية ذات الحلقات على الأوراق السفلى تشبه اللفحة المبكرة.',
    causes: [
      { name: 'اللفحة المبكرة (ألترناريا)', likelihood: 65, why: 'بقع بنية بحلقات متداخلة تبدأ من الأوراق السفلى.' },
      { name: 'نقص البوتاسيوم', likelihood: 20, why: 'اصفرار حواف الأوراق قد يشبهها.' },
    ],
    first_steps: ['أزل الأوراق المصابة واحرقها، ولا تتركها في الأرض.', 'اسقِ عند الجذور صباحاً، لا على الأوراق.', 'استشر مهندساً قبل الرش، واتبع نشرة المبيد.'],
    prevent: ['دورة زراعية: لا تزرع البندورة أو البطاطا في المكان نفسه سنتين.', 'تباعد بين النباتات ليجف الهواء بينها.'],
    land_uses: [
      { what: 'قمح أو شعير بعد البندورة', how: 'ازرعه في الخريف ليقطع دورة الفطر في التربة سنة كاملة.', duration: '150–200 يوماً' },
      { what: 'حمص أو عدس في الموسم التالي', how: 'يضيف الآزوت للتربة ولا يصاب باللفحة نفسها.', duration: '100–150 يوماً' },
      { what: 'بندورة بصنف متحمّل بعد سنتين', how: 'اشترِ شتلات صنف مقاوم للألترناريا وازرعها بتباعد 50 سم.', duration: '60–80 يوماً من الشتل حتى أول قطفة' },
    ],
  };
  return {
    usable: true, retake_tip: null, urgent: s === 'poultry', report_to_authorities: false, expert: 'vet',
    summary: s === 'poultry' ? 'مثال تجريبي: خمول وتجمع الطيور قد يدل على مرض تنفسي أو برد.' : 'مثال تجريبي: الإسهال عند الحملان له أسباب عدة، أهمها الطفيليات والتسمم المعوي.',
    causes: s === 'poultry'
      ? [{ name: 'مرض تنفسي مزمن (مايكوبلازما)', likelihood: 45, why: 'عطاس وإفرازات من الأنف مع خمول.' }, { name: 'برد وسوء تهوية', likelihood: 30, why: 'تجمع الطيور قرب بعضها في ليلة باردة.' }]
      : [{ name: 'طفيليات معوية (كوكسيديا)', likelihood: 45, why: 'إسهال عند الصغار بعد الفطام.' }, { name: 'التسمم المعوي', likelihood: 30, why: 'شائع عند تغيير العلف فجأة.' }],
    first_steps: ['اعزل الحيوانات أو الطيور المريضة عن الباقي.', 'قدّم ماءً نظيفاً دائماً.', 'اطلب طبيباً بيطرياً، ولا تعطِ دواءً دون استشارته.'],
    prevent: ['التزم بجدول اللقاحات.', 'نظّف المكان والمعالف والمشارب.'],
  };
}

/** A season of sample money lines so the trial shows real-looking profit. */
function seedMoney(farmer: string, poul: string): MoneyEntry[] {
  const day = (n: number) => daysAgo(n).slice(0, 10);
  let i = 0;
  const m = (owner: string, kind: MoneyEntry['kind'], amount: number, category: string, scope: MoneyEntry['scope'], target: string | null, ago: number,
    quantity: number | null = null, unit: MoneyEntry['unit'] = null, note: string | null = null, currency: MoneyEntry['currency'] = 'SYP'): MoneyEntry => ({
    id: `mo-${++i}`, owner_id: owner, kind, amount, currency, category, scope,
    land_id: scope === 'land' ? target : null, animal_id: null, house_id: scope === 'poultry' ? target : null,
    quantity, unit, occurred_on: day(ago), note, created_at: daysAgo(ago),
  });
  return [
    m(farmer, 'cost', 1_600_000, 'seed', 'land', 'land-1', 70, 800, 'kg', 'قمح شام 6'),
    m(farmer, 'cost', 1_100_000, 'fertilizer', 'land', 'land-1', 65, 10, 'bag', 'يوريا'),
    m(farmer, 'cost', 600_000, 'fuel', 'land', 'land-1', 64, null, null, 'حراثة وبذار'),
    m(farmer, 'cost', 450_000, 'labour', 'land', 'land-2', 30, 6, 'day', 'تقليم الزيتون'),
    m(farmer, 'cost', 2_400_000, 'feed', 'herd', null, 20, 1, 'ton', 'شعير وكسبة'),
    m(farmer, 'cost', 180_000, 'medicine', 'herd', null, 15, null, null, 'لقاح التسمم المعوي'),
    m(farmer, 'income', 3_900_000, 'milk', 'herd', null, 3, 600, 'litre', 'حليب البقرة هولشتاين لشهر'),
    m(farmer, 'income', 2_200_000, 'animal_sale', 'herd', null, 9, 2, 'head', 'خروفان'),
    m(farmer, 'cost', 150_000, 'transport', 'farm', null, 9),
    m(poul, 'cost', 19_500_000, 'feed', 'poultry', 'ph-1', 25, 13, 'ton', 'علف بياض'),
    m(poul, 'cost', 1_200_000, 'medicine', 'poultry', 'ph-1', 18),
    m(poul, 'cost', 3_000_000, 'labour', 'farm', null, 5, 2, 'head', 'عاملان لشهر'),
    m(poul, 'income', 31_000_000, 'eggs', 'poultry', 'ph-1', 4, 9300, 'tray', 'بيض مائدة'),
    m(poul, 'income', 1_150, 'chicks', 'poultry', 'ph-2', 33, 3700, 'head', 'دفعة 13', 'USD'),
    m('demo-saudi', 'cost', 4_800, 'feed', 'herd', null, 14, 2, 'ton', 'شعير', 'SAR'),
    m('demo-saudi', 'cost', 1_200, 'irrigation', 'farm', null, 10, null, null, 'ديزل المضخة', 'SAR'),
    m('demo-saudi', 'income', 9_500, 'animal_sale', 'herd', null, 6, 5, 'head', 'خراف نعيمي', 'SAR'),
    m('demo-saudi', 'income', 2_300, 'milk', 'herd', null, 2, 400, 'litre', null, 'SAR'),
  ];
}

export function createDemoBackend(): Backend {
  let db: DB | null = null;
  const listeners = new Set<AuthListener>();

  const load = async (): Promise<DB> => {
    if (db) return db;
    try {
      const raw = await AsyncStorage.getItem(KEY);
      db = raw ? (JSON.parse(raw) as DB) : seed();
    } catch {
      db = seed();
    }
    return db;
  };
  const save = async () => {
    // Storage can be unavailable (private mode, sandboxed frames): keep working in memory.
    try { if (db) await AsyncStorage.setItem(KEY, JSON.stringify(db)); } catch { /* memory only */ }
  };
  const emit = () => listeners.forEach((l) => l(db?.session ?? null));
  const delay = () => new Promise((r) => setTimeout(r, 250));
  const audit = (d: DB, action: string, entity: string, entity_id: string | null) =>
    d.audit.unshift({ id: d.audit.length + 1, actor_id: d.session, action, entity, entity_id, created_at: now() });

  const me = async () => {
    const d = await load();
    const u = d.users.find((x) => x.id === d.session);
    if (!u) throw new AppError('انتهت الجلسة. سجّل الدخول مرة أخرى.', 'no_session');
    if (u.profile.suspended) throw new AppError('تم إيقاف حسابك. تواصل مع إدارة بيدر.', 'suspended');
    return { d, u, p: u.profile };
  };
  const isAdmin = (p: Profile) => p.role === 'admin' && !p.suspended;
  // blocks, as in the database: private to the blocker, and they cut both ways for messages and new requests
  const iBlocked = (d: DB, meId: string, other: string | null) => !!other && (d.blocks ?? []).some((b) => b.blocker_id === meId && b.blocked_id === other);
  const blockedBetween = (d: DB, a: string | null, b: string | null) => !!a && !!b && (iBlocked(d, a, b) || iBlocked(d, b, a));
  const isVerifiedPro = (p: Profile, kind: 'vet' | 'agronomist') =>
    p.role === kind && p.verification_status === 'verified' && !p.suspended;
  const canSee = (p: Profile, r: ServiceRequest) =>
    r.requester_id === p.id || r.assignee_id === p.id || isAdmin(p) ||
    (r.status === 'open' && isVerifiedPro(p, r.kind) && (!r.governorate || r.governorate === p.governorate));
  const proSeesAnimal = (d: DB, p: Profile, animalId: string) =>
    d.requests.some((r) => r.animal_id === animalId && r.assignee_id === p.id && (r.status === 'accepted' || r.status === 'closed'));
  const proSeesLand = (d: DB, p: Profile, landId: string) =>
    d.requests.some((r) => r.land_id === landId && r.assignee_id === p.id && (r.status === 'accepted' || r.status === 'closed'));

  const checkLock = (d: DB, phone: string) => {
    const f = d.failed[phone];
    if (f && f.until > Date.now()) {
      throw new AppError('محاولات كثيرة. انتظر دقيقة ثم حاول مرة أخرى.', 'rate_limited');
    }
  };
  const fail = (d: DB, phone: string) => {
    const f = d.failed[phone] ?? { count: 0, until: 0 };
    f.count += 1;
    if (f.count >= 5) { f.until = Date.now() + 60_000; f.count = 0; }
    d.failed[phone] = f;
  };

  /** A pending sign-up becomes an account and signs in (no address proven yet). */
  const createFromPending = (d: DB, phone: string) => {
    const pending = d.pendingSignups[phone];
    const id = uuid();
    const m = pending.meta;
    const role = m.role;
    const farms = role === 'member' && !m.farms && !m.raises_livestock && !m.keeps_poultry ? true : m.farms;
    const byEmail = isEmail(phone);
    d.users.push({
      id, phone, pw: pending.pw,
      profile: profile(id, byEmail ? null : phone, {
        email: byEmail ? phone : null, contact_phone: m.contact_phone ?? null,
        country: m.country ?? 'SY', full_name: m.full_name, governorate: m.governorate, city: m.city ?? null, village: m.village ?? null, role,
        verification_status: role === 'member' ? 'none' : 'pending', farms, raises_livestock: m.raises_livestock, keeps_poultry: role === 'member' && !!m.keeps_poultry,
        email_verified_at: null, phone_verified_at: null, created_at: now(),
      }),
    });
    delete d.pendingSignups[phone];
    d.session = id;
    audit(d, 'signup', 'profile', id);
  };

  return {
    mode: 'demo',

    async currentUserId() { return (await load()).session; },
    onAuthChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },

    async signUp(phone, password, meta) {
      await delay();
      const d = await load();
      if (d.users.some((u) => matches(u, phone))) throw new AppError(isEmail(phone) ? 'هذا البريد مسجّل مسبقاً. سجّل الدخول أو استعد كلمة السر.' : 'هذا الرقم مسجّل مسبقاً. سجّل الدخول أو استعد كلمة السر.', 'exists');
      // Like Supabase with "Confirm email/phone" off: signed in at once, the address is proven later.
      d.pendingSignups[phone] = { pw: weakHash(password), meta };
      createFromPending(d, phone);
      await save(); emit();
      return { signedIn: true };
    },
    async verifySignUp(phone, code) {
      await delay();
      const d = await load();
      if (!d.pendingSignups[phone] || code !== DEMO_CODE) throw new AppError('الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزاً جديداً.', 'bad_otp');
      createFromPending(d, phone);
      await save(); emit();
    },
    async resendSignUpCode() { await delay(); },
    async signIn(phone, password) {
      await delay();
      const d = await load();
      checkLock(d, phone);
      const u = d.users.find((x) => matches(x, phone));
      // Like Supabase: the right password for an account whose code was never entered.
      const pending = d.pendingSignups[phone];
      if (!u && pending && pending.pw === weakHash(password)) {
        throw new AppError(isEmail(phone) ? 'لم يتم تأكيد البريد بعد. أدخل الرمز الذي وصلك على بريدك.' : 'لم يتم تأكيد رقم الهاتف بعد. أدخل الرمز الذي وصلك.', 'not_confirmed');
      }
      if (!u || u.pw !== weakHash(password)) {
        fail(d, phone); await save();
        throw new AppError(isEmail(phone) ? 'البريد الإلكتروني أو كلمة السر غير صحيحة.' : 'رقم الهاتف أو كلمة السر غير صحيحة.', 'invalid_credentials');
      }
      delete d.failed[phone];
      d.session = u.id;
      await save(); emit();
    },
    async requestPasswordReset() { await delay(); /* same answer for any number */ },
    async verifyResetCode(phone, code) {
      await delay();
      const d = await load();
      const u = d.users.find((x) => matches(x, phone));
      if (!u || code !== DEMO_CODE) throw new AppError('الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزاً جديداً.', 'bad_otp');
      d.session = u.id;
      await save(); emit();
    },
    async setNewPassword(password) {
      const { d, u } = await me();
      if (u.pw === weakHash(password)) throw new AppError('كلمة السر الجديدة يجب أن تختلف عن القديمة.', 'same_password');
      u.pw = weakHash(password);
      audit(d, 'password_changed', 'profile', u.id);
      await save();
    },
    async requestEmailChange(currentEmail, password, newEmail) {
      await delay();
      const { d, u } = await me();
      if (u.profile.email !== currentEmail || u.pw !== weakHash(password)) throw new AppError('كلمة السر الحالية غير صحيحة.', 'invalid_credentials');
      if (d.users.some((x) => x.id !== u.id && matches(x, newEmail))) throw new AppError('هذا البريد مستخدم في حساب آخر.', 'exists');
      d.emailChanges = { ...d.emailChanges, [u.id]: newEmail };
      await save();
      return 'codes_sent';
    },
    async resendEmailChange() { await delay(); },
    async confirmEmailChange(currentEmail, currentCode, newEmail, newCode) {
      await delay();
      const { d, u } = await me();
      if (d.emailChanges?.[u.id] !== newEmail || u.profile.email !== currentEmail || currentCode !== DEMO_CODE || newCode !== DEMO_CODE) {
        throw new AppError('الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزاً جديداً.', 'bad_otp');
      }
      if (u.phone === currentEmail) u.phone = newEmail; // the demo keeps the login in `phone`
      u.profile = { ...u.profile, email: newEmail, email_verified_at: null };
      delete d.emailChanges[u.id];
      audit(d, 'login_changed', 'profile', u.id);
      await save(); emit();
    },
    async addLogin(kind, value) {
      await delay();
      const { d, u } = await me();
      if (d.users.some((x) => x.id !== u.id && matches(x, value))) {
        throw new AppError(kind === 'email' ? 'هذا البريد مستخدم في حساب آخر.' : 'هذا الرقم مستخدم في حساب آخر.', 'exists');
      }
      u.profile = kind === 'email'
        ? { ...u.profile, email: value, email_verified_at: null }
        : { ...u.profile, phone: value, phone_verified_at: null };
      audit(d, 'login_changed', 'profile', u.id);
      await save();
      return 'added';
    },
    async confirmAddLogin() { await delay(); },
    async sendContactCode(kind) {
      await delay();
      const { p } = await me();
      if (kind === 'email' && !p.email) throw new AppError('أضف بريدك أولاً.', 'no_email');
      if (kind === 'phone' && !p.phone) throw new AppError('أضف رقم جوالك أولاً.', 'no_phone');
    },
    async confirmContact(kind, code) {
      await delay();
      const { u } = await me();
      if (code !== DEMO_CODE) throw new AppError('الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزاً جديداً.', 'bad_otp');
      u.profile = kind === 'email' ? { ...u.profile, email_verified_at: now() } : { ...u.profile, phone_verified_at: now() };
      await save();
    },
    async changePassword(phone, current, next) {
      const { d, u } = await me();
      if (!matches(u, phone) || u.pw !== weakHash(current)) throw new AppError('كلمة السر الحالية غير صحيحة.', 'invalid_credentials');
      u.pw = weakHash(next);
      audit(d, 'password_changed', 'profile', u.id);
      await save();
    },
    async signOut(opts) {
      const d = await load();
      if (opts?.everywhere) audit(d, 'signed_out_everywhere', 'profile', d.session ?? '');
      d.session = null; await save(); emit();
    },
    async deleteAccount() {
      const { d, u } = await me();
      const id = u.id;
      d.users = d.users.filter((x) => x.id !== id);
      const myAnimals = new Set(d.animals.filter((a) => a.owner_id === id).map((a) => a.id));
      d.lands = d.lands.filter((x) => x.owner_id !== id);
      d.points = d.points.filter((x) => x.owner_id !== id);
      d.houses = d.houses.filter((x) => x.owner_id !== id);
      d.plogs = d.plogs.filter((x) => x.owner_id !== id);
      d.batches = d.batches.filter((x) => x.owner_id !== id);
      d.money = d.money.filter((x) => x.owner_id !== id);
      d.diagnoses = (d.diagnoses ?? []).filter((x) => x.owner_id !== id);
      d.animals = d.animals.filter((x) => x.owner_id !== id);
      d.events = d.events.filter((x) => !myAnimals.has(x.animal_id));
      d.requests = d.requests.filter((x) => x.requester_id !== id).map((r) => (r.assignee_id === id ? { ...r, assignee_id: null } : r));
      d.session = null;
      audit(d, 'account_deleted', 'profile', id);
      await save(); emit();
    },

    async getMyProfile() {
      const d = await load();
      return d.users.find((x) => x.id === d.session)?.profile ?? null;
    },
    async updateMyProfile(patch) {
      const { u } = await me();
      const next = { ...u.profile, ...patch };
      if (next.role === 'member' && !next.farms && !next.raises_livestock && !next.keeps_poultry) throw new AppError('اختر نشاطاً واحداً على الأقل.', 'invalid');
      u.profile = next;
      await save();
      return next;
    },
    async exportMyData() {
      const { d, u } = await me();
      const id = u.id;
      const myAnimals = new Set(d.animals.filter((a) => a.owner_id === id).map((a) => a.id));
      const myRequests = d.requests.filter((r) => r.requester_id === id || r.assignee_id === id);
      const reqIds = new Set(myRequests.map((r) => r.id));
      return {
        format: 'baydar-export-1',
        exported_at: now(),
        profile: u.profile,
        lands: d.lands.filter((x) => x.owner_id === id),
        land_points: d.points.filter((x) => x.owner_id === id),
        animals: d.animals.filter((x) => x.owner_id === id),
        animal_events: d.events.filter((x) => myAnimals.has(x.animal_id) || x.created_by === id),
        poultry_houses: d.houses.filter((x) => x.owner_id === id),
        poultry_logs: d.plogs.filter((x) => x.owner_id === id),
        hatch_batches: d.batches.filter((x) => x.owner_id === id),
        money_entries: d.money.filter((x) => x.owner_id === id),
        diagnoses: (d.diagnoses ?? []).filter((x) => x.owner_id === id),
        questions: (d.questions ?? []).filter((x) => x.owner_id === id),
        service_requests: myRequests,
        request_messages: d.messages.filter((m) => reqIds.has(m.request_id)),
        verification_documents: d.vdocs.filter((x) => x.user_id === id),
        abuse_reports: (d.reports ?? []).filter((x) => x.reporter_id === id),
        blocks: (d.blocks ?? []).filter((x) => x.blocker_id === id),
      };
    },
    async requestVerification(licence) {
      const { d, u } = await me();
      d.vdocs.push({ user_id: u.id, licence });
      await save();
    },

    async listLands() { const { d, p } = await me(); return d.lands.filter((l) => l.owner_id === p.id); },
    async getLand(id) {
      const { d, p } = await me();
      const l = d.lands.find((x) => x.id === id);
      return l && (l.owner_id === p.id || proSeesLand(d, p, id) || isAdmin(p)) ? l : null;
    },
    async updateLand(id, patch) {
      const { d, p } = await me();
      const l = d.lands.find((x) => x.id === id && x.owner_id === p.id);
      if (!l) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      if (patch.soil_ph != null && (patch.soil_ph < 3 || patch.soil_ph > 11)) throw new AppError('درجة الحموضة بين 3 و11.', 'invalid');
      const next = { ...l, ...patch, name: (patch.name ?? l.name).trim() };
      notDuplicate(d, next, next.name.toLowerCase() !== l.name.toLowerCase(), next.latitude !== l.latitude || next.longitude !== l.longitude);
      Object.assign(l, patch, { name: next.name }); await save(); return l;
    },
    async createLand(input) {
      const { d, p } = await me();
      const l: Land = { ...input, name: input.name.trim(), id: uuid(), owner_id: p.id, created_at: now() };
      notDuplicate(d, l, true, l.latitude != null);
      d.lands.unshift(l); await save(); return l;
    },
    async deleteLand(id) {
      const { d, p } = await me();
      if (!d.lands.some((l) => l.id === id && l.owner_id === p.id)) return;
      d.lands = d.lands.filter((l) => l.id !== id); d.points = d.points.filter((x) => x.land_id !== id); await save();
    },
    async setLandLocation(id, lat, lon) {
      const { d, p } = await me();
      const l = d.lands.find((x) => x.id === id && x.owner_id === p.id);
      if (!l) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      l.latitude = lat; l.longitude = lon; await save();
    },
    async listLandPoints(landId) {
      const { d, p } = await me();
      const l = d.lands.find((x) => x.id === landId);
      if (!l || !(l.owner_id === p.id || proSeesLand(d, p, landId) || isAdmin(p))) return [];
      return d.points.filter((x) => x.land_id === landId).sort((a, b) => a.seq - b.seq).map((x) => ({ ...x, photo_url: x.photo_path }));
    },
    async addLandPoint(input, photo) {
      const { d, p } = await me();
      if (!d.lands.some((l) => l.id === input.land_id && l.owner_id === p.id)) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      // Demo keeps a small JPEG inline on this device; the real app uploads it to private storage.
      const photo_path = photo ? (photo.base64 ? `data:image/jpeg;base64,${photo.base64}` : photo.uri) : null;
      const pt: LandPoint = { ...input, id: uuid(), owner_id: p.id, photo_path, created_at: now() };
      d.points.push(pt); await save(); return { ...pt, photo_url: photo_path };
    },
    async deleteLandPoint(id) { const { d, p } = await me(); d.points = d.points.filter((x) => !(x.id === id && x.owner_id === p.id)); await save(); },
    async listMyCorners() {
      const { d, p } = await me();
      return d.points.filter((x) => x.owner_id === p.id && x.kind === 'corner').sort((a, b) => a.seq - b.seq).map(({ land_id, seq, latitude, longitude }) => ({ land_id, seq, latitude, longitude }));
    },
    async replaceCorners(landId, corners) {
      const { d, p } = await me();
      const land = d.lands.find((l) => l.id === landId && l.owner_id === p.id);
      if (!land) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      if (!corners.length) { d.points = d.points.filter((x) => !(x.land_id === landId && x.kind === 'corner')); await save(); return; }
      if (corners.length < 3) throw new AppError('حدّد 3 زوايا على الأقل.', 'invalid');
      const poly: Boundary = corners.map((c) => [c.latitude, c.longitude]);
      if (areaM2(poly) < 20) throw new AppError('الزوايا متلاصقة: حدّد زوايا الأرض الحقيقية.', 'invalid');
      const [clat, clon] = centroid(poly);
      notDuplicate(d, { ...land, latitude: clat, longitude: clon }, false, true, poly);
      d.points = d.points.filter((x) => !(x.land_id === landId && x.kind === 'corner'));
      corners.forEach((c, i) => d.points.push({ ...c, seq: i, land_id: landId, kind: 'corner', id: uuid(), owner_id: p.id, note: c.note ?? null, photo_path: null, created_at: now() }));
      land.latitude = clat; land.longitude = clon; land.area_dunam = land.area_dunam ?? areaDunam(poly);
      await save();
    },

    async listAnimals() { const { d, p } = await me(); return d.animals.filter((a) => a.owner_id === p.id); },
    async getAnimal(id) {
      const { d, p } = await me();
      const a = d.animals.find((x) => x.id === id);
      return a && (a.owner_id === p.id || proSeesAnimal(d, p, id) || isAdmin(p)) ? a : null;
    },
    async createAnimal(input) {
      const { d, p } = await me();
      if (d.animals.some((a) => a.owner_id === p.id && a.tag === input.tag)) throw new AppError('هذا الرقم أو التاغ مستخدم مسبقاً.', 'duplicate');
      if (input.eid && d.animals.some((a) => a.owner_id === p.id && a.eid === input.eid)) throw new AppError('هذا الرقم الإلكتروني مسجل لحيوان آخر عندك.', 'duplicate');
      const a: Animal = { ...input, id: uuid(), owner_id: p.id, isolated: false, created_at: now() };
      d.animals.unshift(a); await save(); return a;
    },
    async updateAnimal(id, patch) {
      const { d, p } = await me();
      const a = d.animals.find((x) => x.id === id && x.owner_id === p.id);
      if (!a) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      if (patch.tag && d.animals.some((x) => x.owner_id === p.id && x.id !== id && x.tag === patch.tag)) throw new AppError('هذا الرقم أو التاغ مستخدم مسبقاً.', 'duplicate');
      if (patch.eid && d.animals.some((x) => x.owner_id === p.id && x.id !== id && x.eid === patch.eid)) throw new AppError('هذا الرقم الإلكتروني مسجل لحيوان آخر عندك.', 'duplicate');
      Object.assign(a, patch); await save(); return a;
    },
    async setAnimalIsolated(id, isolated) {
      const { d, p } = await me();
      const a = d.animals.find((x) => x.id === id && x.owner_id === p.id);
      if (!a) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      a.isolated = isolated; await save();
    },
    async deleteAnimal(id) { const { d, p } = await me(); d.animals = d.animals.filter((a) => !(a.id === id && a.owner_id === p.id)); await save(); },
    async listAnimalEvents(animalId) {
      const { d, p } = await me();
      const a = d.animals.find((x) => x.id === animalId);
      if (!a || !(a.owner_id === p.id || proSeesAnimal(d, p, animalId) || isAdmin(p))) return [];
      return d.events.filter((e) => e.animal_id === animalId).sort((x, y) => y.created_at.localeCompare(x.created_at));
    },
    async updateAnimalEvent(id, patch) {
      const { d, p } = await me();
      const e = d.events.find((x) => x.id === id && x.created_by === p.id);
      if (!e) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      Object.assign(e, patch); await save(); return e;
    },
    async deleteAnimalEvent(id) {
      const { d, p } = await me();
      if (!d.events.some((x) => x.id === id && x.created_by === p.id)) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      d.events = d.events.filter((x) => x.id !== id); await save();
    },
    async addAnimalEvent(input) {
      const { d, p } = await me();
      const a = d.animals.find((x) => x.id === input.animal_id);
      const allowed = a && (a.owner_id === p.id || ((input.kind === 'treatment' || input.kind === 'vaccination') && proSeesAnimal(d, p, a.id)));
      if (!allowed) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      const e: AnimalEvent = { ...input, id: uuid(), created_by: p.id, created_at: now() };
      d.events.unshift(e); await save(); return e;
    },

    async listRequests() {
      const { d, p } = await me();
      return d.requests.filter((r) => canSee(p, r) && !(r.status === 'open' && r.requester_id !== p.id && !isAdmin(p) && blockedBetween(d, r.requester_id, p.id)));
    },
    async getRequest(id) { const { d, p } = await me(); const r = d.requests.find((x) => x.id === id); return r && canSee(p, r) ? r : null; },
    async createRequest(input) {
      const { d, p } = await me();
      if (input.animal_id && !d.animals.some((a) => a.id === input.animal_id && a.owner_id === p.id)) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      const r: ServiceRequest = {
        ...input, id: uuid(), requester_id: p.id, governorate: p.governorate, village: p.village, status: 'open',
        assignee_id: null, accepted_at: null, closed_at: null, rating: null, created_at: now(),
      };
      d.requests.unshift(r); await save(); return r;
    },
    async acceptRequest(id) {
      const { d, p } = await me();
      const r = d.requests.find((x) => x.id === id);
      if (!r || blockedBetween(d, r.requester_id, p.id)) throw new AppError('الطلب غير موجود.', 'not_found');
      if (!isVerifiedPro(p, r.kind) || r.requester_id === p.id) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      if (r.status !== 'open') throw new AppError('أخذ مختص آخر هذا الطلب.', 'taken');
      r.status = 'accepted'; r.assignee_id = p.id; r.accepted_at = now();
      audit(d, 'accept_request', 'service_request', id);
      await save();
    },
    async closeRequest(id) {
      const { d, p } = await me();
      const r = d.requests.find((x) => x.id === id && (x.assignee_id === p.id || x.requester_id === p.id) && x.status === 'accepted');
      if (!r) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      r.status = 'closed'; r.closed_at = now(); await save();
    },
    async cancelRequest(id) {
      const { d, p } = await me();
      const r = d.requests.find((x) => x.id === id && x.requester_id === p.id && x.status === 'open');
      if (!r) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      r.status = 'cancelled'; r.closed_at = now(); await save();
    },
    async rateRequest(id, rating) {
      const { d, p } = await me();
      const r = d.requests.find((x) => x.id === id && x.requester_id === p.id && x.status === 'closed');
      if (!r) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      r.rating = Math.max(1, Math.min(5, Math.round(rating))); await save();
    },
    async requestContact(id) {
      const { d, p } = await me();
      const r = d.requests.find((x) => x.id === id);
      if (!r || !(r.status === 'accepted' || r.status === 'closed')) return null;
      if (r.requester_id !== p.id && r.assignee_id !== p.id) return null;
      const otherId = r.requester_id === p.id ? r.assignee_id : r.requester_id;
      const o = d.users.find((x) => x.id === otherId);
      return o ? { full_name: o.profile.full_name, phone: o.phone } : null;
    },
    async listMessages(requestId) {
      const { d, p } = await me();
      const r = d.requests.find((x) => x.id === requestId);
      if (!r || !(r.requester_id === p.id || r.assignee_id === p.id || isAdmin(p))) return [];
      return d.messages.filter((m) => m.request_id === requestId && !iBlocked(d, p.id, m.sender_id));
    },
    async sendMessage(requestId, body) {
      const { d, p } = await me();
      const r = d.requests.find((x) => x.id === requestId);
      if (!r || r.status !== 'accepted' || !(r.requester_id === p.id || r.assignee_id === p.id) || blockedBetween(d, r.requester_id, r.assignee_id)) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      d.messages.push({ id: uuid(), request_id: requestId, sender_id: p.id, body: body.slice(0, 2000), created_at: now() });
      await save();
    },

    // ---- poultry: owner only (admins read), same as the database rules
    async ask(question, spoken) {
      const { d, p } = await me();
      await new Promise((r) => setTimeout(r, 700));
      const q: Question = { id: uuid(), owner_id: p.id, question: question.trim(), answer: sampleAnswer(question), spoken, created_at: now() };
      d.questions = [q, ...(d.questions ?? [])].slice(0, 30); await save();
      return q;
    },
    async listQuestions() { const { d, p } = await me(); return (d.questions ?? []).filter((x) => x.owner_id === p.id); },
    async diagnose(input) {
      const { d, p } = await me();
      await new Promise((r) => setTimeout(r, 900));
      const today = (d.diagnoses ?? []).filter((x) => x.owner_id === p.id && Date.now() - Date.parse(x.created_at) < 864e5).length;
      if (today >= 10) throw new AppError('وصلت إلى حد الصور اليومي. حاول غداً، أو اطلب مختصاً من «طلباتي».', 'quota');
      const x: Diagnosis = {
        id: uuid(), owner_id: p.id, subject: input.subject, label: input.label, note: input.note,
        land_id: input.land_id ?? null, animal_id: input.animal_id ?? null, house_id: input.house_id ?? null,
        photo_path: null, photo_url: input.uri ?? null, result: sampleDiagnosis(input.subject), created_at: now(),
      };
      // the trial keeps the photo only in this session (it is not stored on the device)
      d.diagnoses = [{ ...x, photo_url: null }, ...(d.diagnoses ?? [])].slice(0, 30); await save();
      return x;
    },
    async listDiagnoses() { const { d, p } = await me(); return (d.diagnoses ?? []).filter((x) => x.owner_id === p.id); },
    async deleteDiagnosis(id) { const { d, p } = await me(); d.diagnoses = (d.diagnoses ?? []).filter((x) => !(x.id === id && x.owner_id === p.id)); await save(); },
    async diagnosisQuota() {
      const { d, p } = await me();
      return Math.max(0, 10 - (d.diagnoses ?? []).filter((x) => x.owner_id === p.id && Date.now() - Date.parse(x.created_at) < 864e5).length);
    },
    async registerPushToken() { /* the trial has no server alerts */ },
    async listMoney(filter = {}) {
      const { d, p } = await me(); // owner only: admins do not see anyone's money
      return d.money
        .filter((e) => e.owner_id === p.id)
        .filter((e) => (!filter.from || e.occurred_on >= filter.from) && (!filter.to || e.occurred_on <= filter.to))
        .filter((e) => !filter.scope || e.scope === filter.scope)
        .filter((e) => !filter.targetId || e.land_id === filter.targetId || e.house_id === filter.targetId || e.animal_id === filter.targetId)
        .sort((a, b) => (a.occurred_on === b.occurred_on ? b.created_at.localeCompare(a.created_at) : b.occurred_on.localeCompare(a.occurred_on)));
    },
    async updateMoney(id, patch) {
      const { d, p } = await me();
      const e = d.money.find((x) => x.id === id && x.owner_id === p.id);
      if (!e) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      Object.assign(e, patch); await save(); return e;
    },
    async addMoney(input) {
      const { d, p } = await me();
      if (!(input.amount > 0)) throw new AppError('اكتب المبلغ.', 'invalid');
      const mine = (input.land_id == null || d.lands.some((l) => l.id === input.land_id && l.owner_id === p.id)) &&
        (input.house_id == null || d.houses.some((h) => h.id === input.house_id && h.owner_id === p.id)) &&
        (input.animal_id == null || d.animals.some((a) => a.id === input.animal_id && a.owner_id === p.id));
      if (!mine) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      const e: MoneyEntry = { ...input, id: uuid(), owner_id: p.id, created_at: now() };
      d.money.unshift(e); await save(); return e;
    },
    async deleteMoney(id) {
      const { d, p } = await me();
      d.money = d.money.filter((e) => !(e.id === id && e.owner_id === p.id)); await save();
    },
    async listHouses() { const { d, p } = await me(); return d.houses.filter((h) => h.owner_id === p.id); },
    async getHouse(id) {
      const { d, p } = await me();
      const h = d.houses.find((x) => x.id === id);
      return h && (h.owner_id === p.id || isAdmin(p)) ? h : null;
    },
    async updateHouse(id, patch) {
      const { d, p } = await me();
      const h = d.houses.find((x) => x.id === id && x.owner_id === p.id);
      if (!h) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      Object.assign(h, patch); await save(); return h;
    },
    async createHouse(input) {
      const { d, p } = await me();
      if (!(input.birds_placed >= 1)) throw new AppError('اكتب عدد الطيور.', 'invalid');
      const h: PoultryHouse = { ...input, id: uuid(), owner_id: p.id, created_at: now() };
      d.houses.unshift(h); await save(); return h;
    },
    async deleteHouse(id) {
      const { d, p } = await me();
      if (!d.houses.some((h) => h.id === id && h.owner_id === p.id)) return;
      d.houses = d.houses.filter((h) => h.id !== id);
      d.plogs = d.plogs.filter((l) => l.house_id !== id);
      d.batches.forEach((b) => { if (b.source_house_id === id) b.source_house_id = null; });
      await save();
    },
    async listPoultryLogs(houseId, days = 60) {
      const { d, p } = await me();
      const h = d.houses.find((x) => x.id === houseId);
      if (!h || !(h.owner_id === p.id || isAdmin(p))) return [];
      return d.plogs.filter((l) => l.house_id === houseId).sort((a, b) => b.log_date.localeCompare(a.log_date)).slice(0, days);
    },
    async savePoultryLog(input) {
      const { d, p } = await me();
      const h = d.houses.find((x) => x.id === input.house_id && x.owner_id === p.id);
      if (!h) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      if (input.broken > input.eggs) throw new AppError('عدد المكسور أكبر من عدد البيض.', 'invalid');
      const old = d.plogs.find((l) => l.house_id === input.house_id && l.log_date === input.log_date);
      if (old) Object.assign(old, input);
      else d.plogs.push({ ...input, id: uuid(), owner_id: p.id, created_at: now() });
      await save();
    },
    async listHatchBatches() { const { d, p } = await me(); return d.batches.filter((b) => b.owner_id === p.id).sort((a, b) => b.set_on.localeCompare(a.set_on)); },
    async getHatchBatch(id) {
      const { d, p } = await me();
      const b = d.batches.find((x) => x.id === id);
      return b && (b.owner_id === p.id || isAdmin(p)) ? b : null;
    },
    async createHatchBatch(input) {
      const { d, p } = await me();
      if (input.source_house_id && !d.houses.some((h) => h.id === input.source_house_id && h.owner_id === p.id)) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      const b: HatchBatch = { ...input, id: uuid(), owner_id: p.id, infertile: null, hatched: null, status: 'incubating', created_at: now() };
      d.batches.unshift(b); await save(); return b;
    },
    async updateHatchBatch(id, patch) {
      const { d, p } = await me();
      const b = d.batches.find((x) => x.id === id && x.owner_id === p.id);
      if (!b) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      const next = { ...b, ...patch };
      if (next.infertile != null && next.infertile > next.eggs_set) throw new AppError('عدد البيض غير المخصب أكبر من المحضون.', 'invalid');
      if (next.hatched != null && next.hatched > next.eggs_set - (next.infertile ?? 0)) throw new AppError('عدد الفاقس أكبر من البيض المخصب.', 'invalid');
      Object.assign(b, next); await save();
    },
    async deleteHatchBatch(id) { const { d, p } = await me(); d.batches = d.batches.filter((b) => !(b.id === id && b.owner_id === p.id)); await save(); },

    async listBroadcasts() {
      const { d, p } = await me();
      const c = p.country ?? 'SY';
      return d.broadcasts.filter((b) => isAdmin(p) || ((!b.country || b.country === c) && (!b.governorate || b.governorate === p.governorate)));
    },

    async getMyShop() {
      const { d, p } = await me();
      return (d.shops ?? []).find((x) => x.seller_id === p.id) ?? null;
    },
    async saveMyShop(input) {
      await delay();
      const { d, p } = await me();
      if (p.role !== 'seller') throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      if (input.shop_name.trim().length < 2) throw new AppError('اكتب اسم المتجر.', 'invalid');
      const shop: SellerShop = { ...input, shop_name: input.shop_name.trim(), seller_id: p.id, updated_at: now() };
      d.shops = [...(d.shops ?? []).filter((x) => x.seller_id !== p.id), shop];
      await save();
      return shop;
    },
    async listMyPrices() {
      const { d, p } = await me();
      return (d.prices ?? []).filter((x) => x.seller_id === p.id);
    },
    async savePrices(type, rows) {
      await delay();
      const { d, p } = await me();
      if (p.role !== 'seller') throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      const old = (d.prices ?? []).filter((x) => x.seller_id === p.id && x.crop_type === type);
      const others = (d.prices ?? []).filter((x) => !(x.seller_id === p.id && x.crop_type === type));
      const fresh = rows.map((r) => ({ ...r, id: old.find((o) => o.item_code === r.item_code && o.form === r.form)?.id ?? uuid(), seller_id: p.id, active: true }));
      d.prices = [...others, ...fresh];
      await save();
    },
    async listShops(filter) {
      const { d, p } = await me();
      const listed = (id: string) => !iBlocked(d, p.id, id) && d.users.some((u) => u.id === id && u.profile.role === 'seller' && u.profile.verification_status === 'verified' && !u.profile.suspended);
      const out = (d.shops ?? [])
        .filter((x) => listed(x.seller_id) && (!filter.country || x.country === filter.country))
        .map((shop) => ({ shop, prices: (d.prices ?? []).filter((x) => x.seller_id === shop.seller_id && x.active
          && (!filter.type || x.crop_type === filter.type) && (!filter.item || x.item_code === filter.item)) }));
      return filter.type || filter.item ? out.filter((x) => x.prices.length) : out;
    },
    async getShop(sellerId) {
      const { d, p } = await me();
      const shop = (d.shops ?? []).find((x) => x.seller_id === sellerId);
      const u = d.users.find((x) => x.id === sellerId);
      if (!shop || !u || (sellerId !== p.id && !isAdmin(p) && (u.profile.verification_status !== 'verified' || u.profile.suspended || iBlocked(d, p.id, sellerId)))) return null;
      return { shop, prices: (d.prices ?? []).filter((x) => x.seller_id === sellerId && x.active) };
    },
    async listProfessionals(role) {
      const { d } = await me();
      return d.users.map((u) => u.profile)
        .filter((x) => x.role === role && x.verification_status === 'verified' && !x.suspended)
        .map((x) => ({ id: x.id, full_name: x.full_name, role, governorate: x.governorate, village: x.village, available: x.available }));
    },

    async reportUser(input) {
      const { d, p } = await me();
      const r = input.context === 'request' ? d.requests.find((x) => x.id === input.request_id) : null;
      const met = input.context === 'request'
        ? !!r && ((r.requester_id === p.id && r.assignee_id === input.reported_id) || (r.assignee_id === p.id && r.requester_id === input.reported_id))
        : (d.shops ?? []).some((x) => x.seller_id === input.reported_id);
      if (!met || input.reported_id === p.id) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      d.reports = d.reports ?? [];
      const same = d.reports.some((x) => x.status === 'open' && x.reporter_id === p.id && x.reported_id === input.reported_id && x.context === input.context && x.request_id === input.request_id);
      if (!same) d.reports.push({ ...input, details: input.details?.slice(0, 500) ?? null, id: uuid(), reporter_id: p.id, status: 'open', created_at: now() });
      await save();
    },
    async blockUser(userId) {
      const { d, p } = await me();
      if (userId === p.id) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      d.blocks = d.blocks ?? [];
      if (!iBlocked(d, p.id, userId)) d.blocks.push({ blocker_id: p.id, blocked_id: userId, created_at: now() });
      await save();
    },
    async unblockUser(userId) {
      const { d, p } = await me();
      d.blocks = (d.blocks ?? []).filter((b) => !(b.blocker_id === p.id && b.blocked_id === userId));
      await save();
    },
    async listBlocked() {
      const { d, p } = await me();
      return (d.blocks ?? []).filter((b) => b.blocker_id === p.id)
        .map((b) => ({ blocked_id: b.blocked_id, created_at: b.created_at, full_name: d.users.find((u) => u.id === b.blocked_id)?.profile.full_name ?? '—' }))
        .reverse();
    },

    async adminListReports() {
      const { d, p } = await me();
      if (!isAdmin(p)) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      const who = (id: string) => d.users.find((u) => u.id === id)?.profile;
      return (d.reports ?? []).filter((r) => r.status === 'open')
        .map((r) => ({ ...r, reporter_name: who(r.reporter_id)?.full_name, reported_name: who(r.reported_id)?.full_name, reported_suspended: who(r.reported_id)?.suspended }));
    },
    async adminResolveReport(id) {
      const { d, p } = await me();
      if (!isAdmin(p)) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      const r = (d.reports ?? []).find((x) => x.id === id && x.status === 'open');
      if (!r) throw new AppError('البلاغ غير موجود أو أُغلق.', 'not_found');
      r.status = 'resolved'; audit(d, 'resolve_report', 'abuse_report', id);
      await save();
    },

    async adminStats(): Promise<AdminStats> {
      const { d, p } = await me();
      if (!isAdmin(p)) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      const ps = d.users.map((u) => u.profile);
      return {
        users: ps.length,
        farmers: ps.filter((x) => x.farms).length,
        livestock: ps.filter((x) => x.raises_livestock).length,
        poultry: ps.filter((x) => x.keeps_poultry).length,
        birds: d.houses.reduce((s, h) => s + h.birds_placed, 0),
        vets: ps.filter((x) => x.role === 'vet' && x.verification_status === 'verified').length,
        agronomists: ps.filter((x) => x.role === 'agronomist' && x.verification_status === 'verified').length,
        pending_verifications: ps.filter((x) => x.verification_status === 'pending').length,
        open_requests: d.requests.filter((r) => r.status === 'open').length,
        accepted_requests: d.requests.filter((r) => r.status === 'accepted').length,
        closed_requests: d.requests.filter((r) => r.status === 'closed').length,
        animals: d.animals.reduce((s, a) => s + a.head_count, 0),
        lands: d.lands.length,
      };
    },
    async adminListUsers({ pendingOnly, search }) {
      const { d, p } = await me();
      if (!isAdmin(p)) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      let list = d.users.map((u) => u.profile);
      if (pendingOnly) list = list.filter((x) => x.verification_status === 'pending');
      if (search?.trim()) list = list.filter((x) => x.full_name.includes(search.trim()) || (x.phone ?? '').includes(search.trim()) || (x.email ?? '').includes(search.trim().toLowerCase()));
      return list;
    },
    async adminSetVerification(userId, status) {
      const { d, p } = await me();
      if (!isAdmin(p)) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      const u = d.users.find((x) => x.id === userId);
      if (u) { u.profile.verification_status = status; audit(d, 'admin_profile_change', 'profile', userId); }
      await save();
    },
    async adminSetSuspended(userId, suspended) {
      const { d, p } = await me();
      if (!isAdmin(p) || userId === p.id) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      const u = d.users.find((x) => x.id === userId);
      if (u) { u.profile.suspended = suspended; audit(d, 'admin_profile_change', 'profile', userId); }
      await save();
    },
    async adminCreateBroadcast(input) {
      const { d, p } = await me();
      if (!isAdmin(p)) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      d.broadcasts.unshift({ ...input, id: uuid(), created_at: now() });
      audit(d, 'broadcast', 'broadcast', null);
      await save();
    },
    async adminAudit() {
      const { d, p } = await me();
      if (!isAdmin(p)) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
      return d.audit.slice(0, 100);
    },
  };
}

export async function resetDemoData() {
  try { await AsyncStorage.removeItem(KEY); } catch { /* ignore */ }
}
