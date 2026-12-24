import type {
  AdminStats, Animal, AnimalEvent, AnimalEventInput, AnimalInput, AuditEntry, Broadcast, Contact,
  Land, LandInput, Message, MoneyEntry, Diagnosis, DiagnoseInput, Question, MoneyFilter, MoneyInput, HatchBatch, HatchBatchInput, LandPoint, LandPointInput, PhotoInput, HatchBatchPatch, PoultryHouse, PoultryHouseInput, PoultryLog, PoultryLogInput, Profile, RequestInput, ServiceRequest, SignUpMeta, VerificationStatus,
  AbuseReport, BlockedUser, ReportInput,
  PriceInput, PriceItem, Professional, SellerShop, SellerShopInput, ShopFilter, ShopWithPrices,
} from './types';
import type { CropType } from '../../content/catalog';

export type ContactKind = 'email' | 'phone';
export type AuthListener = (userId: string | null) => void;

/** One interface, two implementations: Supabase (real) and Demo (local). */
export interface Backend {
  readonly mode: 'supabase' | 'demo';
  // --- auth
  currentUserId(): Promise<string | null>;
  onAuthChange(cb: AuthListener): () => void;
  // `login` is either a phone number (digits, E.164 without +) or an email address.
  /** Signed in at once when sign-up confirmation is off (the email or phone is proven later); else a 6-digit code was sent. */
  signUp(login: string, password: string, meta: SignUpMeta): Promise<{ signedIn: boolean }>;
  verifySignUp(login: string, code: string): Promise<void>;
  resendSignUpCode(login: string): Promise<void>;
  signIn(login: string, password: string): Promise<void>;
  requestPasswordReset(login: string): Promise<void>; // sends a code
  verifyResetCode(login: string, code: string): Promise<void>; // signs in temporarily
  setNewPassword(password: string): Promise<void>;
  changePassword(login: string, current: string, next: string): Promise<void>;
  /** `everywhere` also ends the sessions on the user's other phones and browsers. */
  signOut(opts?: { everywhere?: boolean }): Promise<void>;
  deleteAccount(): Promise<void>;
  // Email accounts change their address with a code sent to the current address and one sent to the new one
  // (Supabase "secure email change"). Nothing changes until the codes are entered.
  requestEmailChange(currentEmail: string, password: string, newEmail: string): Promise<'changed' | 'codes_sent'>; // checks the password; 'changed' at once when email confirmation is off
  resendEmailChange(newEmail: string): Promise<void>;
  confirmEmailChange(currentEmail: string, currentCode: string, newEmail: string, newCode: string): Promise<void>;
  // --- proving the email and phone after sign-in (profiles.email_verified_at / phone_verified_at)
  /** Adds an email or phone to the account as a second way in. 'added' at once, or 'code_sent' when Supabase still wants a code first. */
  addLogin(kind: ContactKind, value: string): Promise<'added' | 'code_sent'>;
  confirmAddLogin(kind: ContactKind, value: string, code: string): Promise<void>;
  /** Sends a 6-digit code to the account's email (email) or phone (WhatsApp or SMS). */
  sendContactCode(kind: ContactKind): Promise<void>;
  confirmContact(kind: ContactKind, code: string): Promise<void>;
  // --- profile
  getMyProfile(): Promise<Profile | null>;
  updateMyProfile(patch: Partial<Pick<Profile, 'full_name' | 'governorate' | 'city' | 'village' | 'farms' | 'raises_livestock' | 'keeps_poultry' | 'available' | 'contact_phone' | 'notify_frost' | 'country'>>): Promise<Profile>;
  registerPushToken(token: string, platform: 'ios' | 'android'): Promise<void>; // for server alerts such as frost
  requestVerification(licenceNumber: string): Promise<void>;
  /** Everything the account holds, as one JSON document (right of access). Needs the connection. */
  exportMyData(): Promise<Record<string, unknown>>;
  // --- land
  listLands(): Promise<Land[]>;
  getLand(id: string): Promise<Land | null>;
  createLand(input: LandInput): Promise<Land>;
  updateLand(id: string, patch: Partial<LandInput>): Promise<Land>; // owner only
  deleteLand(id: string): Promise<void>;
  setLandLocation(id: string, lat: number, lon: number): Promise<void>;
  listLandPoints(landId: string): Promise<LandPoint[]>; // ordered by seq, photo_url resolved
  addLandPoint(input: LandPointInput, photo?: PhotoInput | null): Promise<LandPoint>;
  deleteLandPoint(id: string): Promise<void>;
  replaceCorners(landId: string, corners: Omit<LandPointInput, 'land_id' | 'kind'>[]): Promise<void>; // map, GPS walk or dimensions; [] clears
  listMyCorners(): Promise<{ land_id: string; seq: number; latitude: number; longitude: number }[]>; // corners of all my lands
  // --- animals
  listAnimals(): Promise<Animal[]>;
  getAnimal(id: string): Promise<Animal | null>;
  createAnimal(input: AnimalInput): Promise<Animal>;
  updateAnimal(id: string, patch: Partial<Omit<AnimalInput, 'id'>>): Promise<Animal>; // owner only
  setAnimalIsolated(id: string, isolated: boolean): Promise<void>;
  deleteAnimal(id: string): Promise<void>;
  listAnimalEvents(animalId: string): Promise<AnimalEvent[]>;
  addAnimalEvent(input: AnimalEventInput): Promise<AnimalEvent>;
  updateAnimalEvent(id: string, patch: Partial<Pick<AnimalEvent, 'kind' | 'title' | 'details' | 'withdrawal_days' | 'occurred_on' | 'due_on'>>): Promise<AnimalEvent>; // its author only
  deleteAnimalEvent(id: string): Promise<void>; // its author only
  // --- poultry
  listHouses(): Promise<PoultryHouse[]>;
  getHouse(id: string): Promise<PoultryHouse | null>;
  createHouse(input: PoultryHouseInput): Promise<PoultryHouse>;
  updateHouse(id: string, patch: Partial<PoultryHouseInput>): Promise<PoultryHouse>; // owner only
  deleteHouse(id: string): Promise<void>;
  listPoultryLogs(houseId: string, days?: number): Promise<PoultryLog[]>; // newest first
  savePoultryLog(input: PoultryLogInput): Promise<void>; // one per house per day: saving again replaces it
  listHatchBatches(): Promise<HatchBatch[]>;
  getHatchBatch(id: string): Promise<HatchBatch | null>;
  createHatchBatch(input: HatchBatchInput): Promise<HatchBatch>;
  updateHatchBatch(id: string, patch: HatchBatchPatch): Promise<void>;
  deleteHatchBatch(id: string): Promise<void>;
  // --- farm money (owner only, not even admins)
  listMoney(filter?: MoneyFilter): Promise<MoneyEntry[]>; // newest first
  addMoney(input: MoneyInput): Promise<MoneyEntry>;
  updateMoney(id: string, patch: Partial<Omit<MoneyInput, 'id'>>): Promise<MoneyEntry>;
  deleteMoney(id: string): Promise<void>;
  // --- photo diagnosis (needs internet; limited per day)
  diagnose(input: DiagnoseInput): Promise<Diagnosis>;
  listDiagnoses(): Promise<Diagnosis[]>; // newest first, photo_url resolved
  deleteDiagnosis(id: string): Promise<void>;
  diagnosisQuota(): Promise<number>; // photos left today
  // --- Ask Baydar (needs internet; limited per day)
  ask(question: string, spoken: boolean): Promise<Question>;
  listQuestions(): Promise<Question[]>;
  // --- requests
  listRequests(): Promise<ServiceRequest[]>;
  getRequest(id: string): Promise<ServiceRequest | null>;
  createRequest(input: RequestInput): Promise<ServiceRequest>;
  acceptRequest(id: string): Promise<void>;
  closeRequest(id: string): Promise<void>;
  cancelRequest(id: string): Promise<void>;
  rateRequest(id: string, rating: number): Promise<void>;
  requestContact(id: string): Promise<Contact | null>;
  listMessages(requestId: string): Promise<Message[]>;
  sendMessage(requestId: string, body: string): Promise<void>;
  // --- broadcasts
  listBroadcasts(): Promise<Broadcast[]>;

  // --- sellers (shop and price list) and the directory farmers use
  getMyShop(): Promise<SellerShop | null>;
  saveMyShop(input: SellerShopInput): Promise<SellerShop>; // seller only; works while under review
  listMyPrices(): Promise<PriceItem[]>;
  savePrices(type: CropType, rows: PriceInput[]): Promise<void>; // replaces the seller's list for this type of planting
  listShops(filter: ShopFilter): Promise<ShopWithPrices[]>; // verified sellers; with type/item only those that sell it
  getShop(sellerId: string): Promise<ShopWithPrices | null>;
  listProfessionals(role: 'vet' | 'agronomist'): Promise<Professional[]>; // verified, not suspended
  // --- reporting abuse and blocking
  reportUser(input: ReportInput): Promise<void>; // goes to the admins; one open report per person and place
  blockUser(userId: string): Promise<void>; // private: the other person is not told
  unblockUser(userId: string): Promise<void>;
  listBlocked(): Promise<BlockedUser[]>;
  // --- admin
  adminListReports(): Promise<AbuseReport[]>; // open reports, oldest first
  adminResolveReport(id: string): Promise<void>;
  adminStats(): Promise<AdminStats>;
  adminListUsers(filter: { pendingOnly?: boolean; search?: string }): Promise<Profile[]>;
  adminSetVerification(userId: string, status: VerificationStatus, note?: string): Promise<void>;
  adminSetSuspended(userId: string, suspended: boolean): Promise<void>;
  adminCreateBroadcast(input: Pick<Broadcast, 'title' | 'body' | 'governorate' | 'audience' | 'country'>): Promise<void>;
  adminAudit(): Promise<AuditEntry[]>;
}
