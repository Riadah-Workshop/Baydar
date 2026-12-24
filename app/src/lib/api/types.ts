import type { CropType, Form } from '../../content/catalog';
export type AppRole = 'member' | 'vet' | 'agronomist' | 'seller' | 'admin';
export type VerificationStatus = 'none' | 'pending' | 'verified' | 'rejected';
export type Irrigation = 'rainfed' | 'well' | 'river' | 'drip';
export type Species = 'cattle' | 'sheep' | 'goat' | 'poultry' | 'camel' | 'horse';
export type AnimalSex = 'male' | 'female' | 'group';
export type AnimalEventKind = 'vaccination' | 'treatment' | 'birth' | 'weight' | 'heat' | 'milk' | 'note';
export type RequestKind = 'vet' | 'agronomist';
export type RequestStatus = 'open' | 'accepted' | 'closed' | 'cancelled';

export type Profile = {
  id: string;
  full_name: string;
  phone: string | null; // sign-in phone
  email: string | null; // sign-in email
  email_verified_at?: string | null; // the owner typed a code sent to the email (migration 23)
  phone_verified_at?: string | null; // the owner typed a code sent to the phone
  contact_phone: string | null;
  notify_frost?: boolean;
  country?: string; // 'SY', 'JO', … (Syria when missing) // optional, typed by the user, shown to the pro after acceptance
  governorate: string | null;
  city?: string | null; // between the governorate and the village
  village: string | null;
  role: AppRole;
  verification_status: VerificationStatus;
  farms: boolean;
  raises_livestock: boolean;
  keeps_poultry: boolean;
  available: boolean;
  suspended: boolean;
  created_at: string;
};

export type Land = {
  id: string;
  owner_id: string;
  name: string;
  governorate: string | null;
  city?: string | null;
  village: string | null;
  area_dunam: number | null;
  irrigation: Irrigation;
  stability_zone: number | null;
  soil_ph: number | null;
  soil_ec: number | null;
  organic_matter: number | null;
  texture: 'clay' | 'loam' | 'sandy' | 'silty' | null;
  previous_crops: string[];
  latitude: number | null;
  longitude: number | null;
  created_at: string;
};
export type LandInput = Omit<Land, 'id' | 'owner_id' | 'created_at'>;

export type Animal = {
  id: string;
  owner_id: string;
  species: Species;
  tag: string;
  breed: string | null;
  sex: AnimalSex;
  birth_date: string | null;
  age_estimate_months: number | null;
  head_count: number;
  isolated: boolean;
  notes: string | null;
  id_method?: IdMethod;   // how the animal is marked
  eid?: string | null;    // electronic number (ear tag, bolus or chip), 15 digits ISO 11784
  tag_color?: string | null;
  created_at: string;
};
export type IdMethod = 'ear_tag' | 'ear_tag_rfid' | 'bolus' | 'microchip' | 'collar' | 'brand' | 'none';
export type AnimalInput = (Omit<Animal, 'id' | 'owner_id' | 'created_at' | 'isolated'>) & { id?: string }; // id chosen on the phone when saved offline

export type AnimalEvent = {
  id: string;
  animal_id: string;
  kind: AnimalEventKind;
  title: string;
  details: string | null;
  withdrawal_days: number | null;
  occurred_on: string | null;
  due_on: string | null;
  created_by: string | null;
  created_at: string;
};
export type AnimalEventInput = (Omit<AnimalEvent, 'id' | 'created_by' | 'created_at'>) & { id?: string }; // id chosen on the phone when saved offline

export type ServiceRequest = {
  id: string;
  requester_id: string;
  kind: RequestKind;
  urgent: boolean;
  animal_id: string | null;
  land_id: string | null;
  description: string;
  governorate: string | null;
  village: string | null;
  status: RequestStatus;
  assignee_id: string | null;
  accepted_at: string | null;
  closed_at: string | null;
  rating: number | null;
  created_at: string;
};
export type RequestInput = Pick<ServiceRequest, 'kind' | 'urgent' | 'animal_id' | 'land_id' | 'description'>;

export type Message = { id: string; request_id: string; sender_id: string | null; body: string; created_at: string };
export type Contact = { full_name: string; phone: string | null };
export type Broadcast = {
  id: string; country?: string | null; governorate: string | null; title: string; body: string;
  audience: 'all' | 'farmers' | 'livestock' | 'pros'; created_at: string;
};
export type AuditEntry = { id: number; actor_id: string | null; action: string; entity: string; entity_id: string | null; created_at: string };
export type AdminStats = Record<
  'users' | 'farmers' | 'livestock' | 'vets' | 'agronomists' | 'pending_verifications' |
  'open_requests' | 'accepted_requests' | 'closed_requests' | 'animals' | 'lands', number> & { poultry?: number; birds?: number };

export type SignUpMeta = {
  country?: string;
  full_name: string;
  governorate: string;
  city?: string;
  village?: string;
  role: Exclude<AppRole, 'admin'>;
  farms: boolean;
  raises_livestock: boolean;
  keeps_poultry: boolean;
  contact_phone?: string; // digits, optional (email sign-ups)
};

// ---- poultry
export type PoultryPurpose = 'layers' | 'breeders';
export type PoultrySystem = 'cage' | 'floor' | 'free_range';
export type Ventilation = 'natural' | 'fans' | 'tunnel';
export type PoultryHouse = {
  id: string;
  owner_id: string;
  name: string;
  purpose: PoultryPurpose;
  system: PoultrySystem;
  ventilation: Ventilation;
  breed: string | null;
  birds_placed: number;
  placed_on: string; // YYYY-MM-DD
  age_at_placement_weeks: number;
  length_m: number | null;
  width_m: number | null;
  governorate: string | null;
  notes: string | null;
  created_at: string;
};
export type PoultryHouseInput = Omit<PoultryHouse, 'id' | 'owner_id' | 'created_at'>;
export type PoultryLog = {
  id: string;
  house_id: string;
  owner_id: string;
  log_date: string;
  eggs: number;
  broken: number;
  deaths: number;
  feed_kg: number | null;
  water_l: number | null;
  note: string | null;
  created_at: string;
};
export type PoultryLogInput = Pick<PoultryLog, 'house_id' | 'log_date' | 'eggs' | 'broken' | 'deaths' | 'feed_kg' | 'water_l' | 'note'>;
export type HatchBatch = {
  id: string;
  owner_id: string;
  name: string;
  source_house_id: string | null;
  set_on: string;
  eggs_set: number;
  infertile: number | null;
  hatched: number | null;
  status: 'incubating' | 'done';
  notes: string | null;
  created_at: string;
};
export type HatchBatchInput = (Pick<HatchBatch, 'name' | 'source_house_id' | 'set_on' | 'eggs_set' | 'notes'>) & { id?: string }; // id chosen on the phone when saved offline
export type HatchBatchPatch = Partial<Pick<HatchBatch, 'infertile' | 'hatched' | 'status' | 'notes' | 'name' | 'source_house_id' | 'set_on' | 'eggs_set'>>;

// ---- land scan
export type LandPointKind = 'corner' | 'soil' | 'tree' | 'water' | 'rock' | 'entrance' | 'note';
export type LandPoint = {
  id: string;
  land_id: string;
  owner_id: string;
  kind: LandPointKind;
  seq: number;
  latitude: number;
  longitude: number;
  altitude_m: number | null;
  accuracy_m: number | null;
  note: string | null;
  photo_path: string | null;
  photo_url?: string | null; // resolved for display (signed URL, or local in demo)
  created_at: string;
};
export type LandPointInput = (Pick<LandPoint, 'land_id' | 'kind' | 'seq' | 'latitude' | 'longitude' | 'altitude_m' | 'accuracy_m' | 'note'>) & { id?: string }; // id chosen on the phone when saved offline
/** A photo taken on the phone: local file URI, and base64 for the demo backend only. */
export type PhotoInput = { uri: string; base64?: string | null };

// --- reporting abuse and blocking (the conversation inside a request, and a seller's shop page)
export type ReportReason = 'abuse' | 'fraud' | 'spam' | 'wrong_info' | 'other';
export type ReportContext = 'request' | 'shop';
export type ReportInput = { reported_id: string; context: ReportContext; request_id: string | null; reason: ReportReason; details: string | null };
export type AbuseReport = ReportInput & {
  id: string; reporter_id: string; status: 'open' | 'resolved'; created_at: string;
  // filled for the admin list
  reporter_name?: string; reported_name?: string; reported_suspended?: boolean;
};
export type BlockedUser = { blocked_id: string; full_name: string; created_at: string };

/** Errors shown to users are translated to Arabic here, never raw server text. */
export class AppError extends Error {
  constructor(public userMessage: string, public code?: string) {
    super(userMessage);
  }
}

// --- farm money (private to the owner)
export type MoneyKind = 'cost' | 'income';
export type MoneyScope = 'farm' | 'land' | 'herd' | 'poultry';
export type Currency = 'SYP' | 'IQD' | 'JOD' | 'LBP' | 'ILS' | 'SAR' | 'AED' | 'KWD' | 'QAR' | 'BHD' | 'OMR' | 'YER' | 'EGP' | 'USD' | 'EUR' | 'TRY';
export type MoneyUnit = 'kg' | 'ton' | 'litre' | 'egg' | 'tray' | 'head' | 'bag' | 'hour' | 'day' | 'dunam';
export type MoneyEntry = {
  id: string;
  owner_id: string;
  kind: MoneyKind;
  amount: number;
  currency: Currency;
  category: string;
  scope: MoneyScope;
  land_id: string | null;
  animal_id: string | null;
  house_id: string | null;
  quantity: number | null;
  unit: MoneyUnit | null;
  occurred_on: string; // YYYY-MM-DD
  note: string | null;
  created_at: string;
};
export type MoneyInput = Omit<MoneyEntry, 'id' | 'owner_id' | 'created_at'> & { id?: string };
export type MoneyFilter = { from?: string; to?: string; scope?: MoneyScope; targetId?: string };

// --- photo diagnosis
export type DiagnosisSubject = 'plant' | 'animal' | 'poultry';
export type DiagnosisCause = { name: string; likelihood: number; why: string };
export type DiagnosisResult = {
  usable: boolean;
  retake_tip: string | null;
  causes: DiagnosisCause[];
  first_steps: string[];
  prevent: string[];
  urgent: boolean;
  report_to_authorities: boolean;
  expert: 'vet' | 'agronomist' | null;
  summary: string;
  land_uses?: { what: string; how: string; duration: string }[]; // plants: what the land can give, how, how long
};
export type Diagnosis = {
  id: string;
  owner_id: string;
  subject: DiagnosisSubject;
  label: string | null;
  note: string | null;
  land_id: string | null;
  animal_id: string | null;
  house_id: string | null;
  photo_path: string | null;
  photo_url?: string | null; // temporary link to the private photo
  result: DiagnosisResult;
  created_at: string;
};
export type DiagnoseInput = Pick<Diagnosis, 'subject' | 'label' | 'note'> & Partial<Pick<Diagnosis, 'land_id' | 'animal_id' | 'house_id'>> & {
  image: string; // JPEG base64 (no data: prefix), at most 1280 px; uploaded to Storage first, then only its name is sent
  uri?: string; // local copy, for showing the photo right away
};

// --- Ask Baydar
export type Question = { id: string; owner_id: string; question: string; answer: string; spoken: boolean; created_at: string };

// --- Sellers of seeds, seedlings and flowers (shop + price list from the crop catalog)
export type ShopService = 'delivery' | 'fertilizer' | 'pesticides' | 'irrigation' | 'tools' | 'advice' | 'nursery' | 'grafting' | 'landscaping' | 'soil_test';
export type SellerShop = {
  seller_id: string;
  shop_name: string;
  country: string | null;
  governorate: string | null;
  city?: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  contact_phone: string | null; // the shop's number, shown to farmers on purpose
  whatsapp: boolean;
  hours: string | null;
  services: ShopService[];
  about: string | null;
  updated_at: string;
};
export type SellerShopInput = Omit<SellerShop, 'seller_id' | 'updated_at'>;
export type PriceItem = {
  id: string;
  seller_id: string;
  item_code: string;
  crop_type: CropType;
  form: Form;
  name: string;
  price: number | null;
  unit: string | null;
  currency: Currency | null;
  active: boolean;
};
export type PriceInput = Pick<PriceItem, 'item_code' | 'crop_type' | 'form' | 'name' | 'price' | 'unit' | 'currency'>;
export type ShopWithPrices = { shop: SellerShop; prices: PriceItem[] };
export type ShopFilter = { country?: string | null; type?: CropType | null; item?: string | null };
/** Verified vets and agronomists anyone signed in may see (no phone numbers: those come after a request is accepted). */
export type Professional = { id: string; full_name: string; role: 'vet' | 'agronomist'; governorate: string | null; village: string | null; available: boolean };
