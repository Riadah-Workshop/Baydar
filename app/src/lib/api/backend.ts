import type {
  AdminStats, Animal, AnimalEvent, AnimalEventInput, AnimalInput, AuditEntry, Broadcast, Contact,
  Land, LandInput, Message, MoneyEntry, Diagnosis, DiagnoseInput, Question, MoneyFilter, MoneyInput, HatchBatch, HatchBatchInput, LandPoint, LandPointInput, PhotoInput, HatchBatchPatch, PoultryHouse, PoultryHouseInput, PoultryLog, PoultryLogInput, Profile, RequestInput, ServiceRequest, SignUpMeta, VerificationStatus,
} from './types';

export type AuthListener = (userId: string | null) => void;

/** One interface, two implementations: Supabase (real) and Demo (local). */
export interface Backend {
  readonly mode: 'supabase' | 'demo';
  // --- auth
  currentUserId(): Promise<string | null>;
  onAuthChange(cb: AuthListener): () => void;
  // `login` is either a phone number (digits, E.164 without +) or an email address.
  signUp(login: string, password: string, meta: SignUpMeta): Promise<void>; // sends a 6-digit code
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
  requestEmailChange(currentEmail: string, password: string, newEmail: string): Promise<void>; // checks the password, sends the codes
  resendEmailChange(newEmail: string): Promise<void>;
  confirmEmailChange(currentEmail: string, currentCode: string, newEmail: string, newCode: string): Promise<void>;
  // --- profile
  getMyProfile(): Promise<Profile | null>;
  updateMyProfile(patch: Partial<Pick<Profile, 'full_name' | 'governorate' | 'village' | 'farms' | 'raises_livestock' | 'keeps_poultry' | 'available' | 'contact_phone' | 'notify_frost' | 'country'>>): Promise<Profile>;
  registerPushToken(token: string, platform: 'ios' | 'android'): Promise<void>; // for server alerts such as frost
  requestVerification(licenceNumber: string): Promise<void>;
  /** Everything the account holds, as one JSON document (right of access). Needs the connection. */
  exportMyData(): Promise<Record<string, unknown>>;
  // --- land
  listLands(): Promise<Land[]>;
  getLand(id: string): Promise<Land | null>;
  createLand(input: LandInput): Promise<Land>;
  deleteLand(id: string): Promise<void>;
  setLandLocation(id: string, lat: number, lon: number): Promise<void>;
  listLandPoints(landId: string): Promise<LandPoint[]>; // ordered by seq, photo_url resolved
  addLandPoint(input: LandPointInput, photo?: PhotoInput | null): Promise<LandPoint>;
  deleteLandPoint(id: string): Promise<void>;
  replaceCorners(landId: string, corners: Omit<LandPointInput, 'land_id' | 'kind'>[]): Promise<void>; // drawn by dimensions
  // --- animals
  listAnimals(): Promise<Animal[]>;
  getAnimal(id: string): Promise<Animal | null>;
  createAnimal(input: AnimalInput): Promise<Animal>;
  setAnimalIsolated(id: string, isolated: boolean): Promise<void>;
  deleteAnimal(id: string): Promise<void>;
  listAnimalEvents(animalId: string): Promise<AnimalEvent[]>;
  addAnimalEvent(input: AnimalEventInput): Promise<AnimalEvent>;
  // --- poultry
  listHouses(): Promise<PoultryHouse[]>;
  getHouse(id: string): Promise<PoultryHouse | null>;
  createHouse(input: PoultryHouseInput): Promise<PoultryHouse>;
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
  // --- admin
  adminStats(): Promise<AdminStats>;
  adminListUsers(filter: { pendingOnly?: boolean; search?: string }): Promise<Profile[]>;
  adminSetVerification(userId: string, status: VerificationStatus, note?: string): Promise<void>;
  adminSetSuspended(userId: string, suspended: boolean): Promise<void>;
  adminCreateBroadcast(input: Pick<Broadcast, 'title' | 'body' | 'governorate' | 'audience' | 'country'>): Promise<void>;
  adminAudit(): Promise<AuditEntry[]>;
}
