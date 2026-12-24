import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { duplicateText } from '../landShape';
import { AppState, Platform } from 'react-native';
import { config } from '../config';
import { secureStorage } from '../secureStorage';
import type { AuthListener, Backend } from './backend';
import { AppError } from './types';
import type {
  AdminStats, Animal, AnimalEvent, AuditEntry, Broadcast, Contact, Land, Message, Profile, ServiceRequest, HatchBatch, PoultryHouse, PoultryLog, LandPoint, MoneyEntry, Diagnosis, Question, PriceItem, Professional, SellerShop, AbuseReport, BlockedUser,
} from './types';
import { isEmail } from '../login';

const plus = (e164: string) => '+' + e164;

/** Translate server errors to Arabic. Never show raw server messages to users. */
/** File names only (not secrets): random v4-style id. */
const newId = () => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
};

/**
 * Calls an Edge Function and turns every failure into a clear Arabic message with a short code, so a farmer's
 * screenshot tells us what happened: our own { error: { code, message } } answers, the platform's answers
 * (expired session, the function out of time or memory, too large), and a real lost connection.
 * A dropped connection is tried once more; the answer can take up to a minute (the model reads the photo).
 */
export async function callFunction(sb: SupabaseClient, name: string, body: Record<string, unknown>, offlineText: string): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    const { data, error } = await sb.functions.invoke(name, { body, timeout: 90_000 });
    if (!error) return data;
    const kind = (error as { name?: string }).name;
    const ctx = (error as { context?: Response }).context;
    if (kind === 'FunctionsHttpError' && ctx && typeof ctx.status === 'number') {
      const status = ctx.status;
      const text = await ctx.text().catch(() => '');
      let j: { error?: { code?: string; message?: string }; code?: string | number; message?: string; msg?: string } | null = null;
      try { j = JSON.parse(text); } catch { /* not JSON */ }
      if (j?.error?.message) throw new AppError(j.error.message, j.error.code ?? 'unknown');
      const code = String(j?.code ?? status);
      if (status === 401) {
        // the platform refused the session token (expired or from an old key): refresh once and retry
        if (attempt === 0 && (await sb.auth.refreshSession()).data.session) continue;
        throw new AppError('انتهت الجلسة. سجّل الخروج ثم الدخول مرة أخرى.', 'no_session');
      }
      if (status === 413) throw new AppError('الصورة كبيرة جداً. صوّر من مسافة أقرب أو اختر صورة أصغر.', 'invalid');
      if (status === 546 || code.includes('WORKER')) throw new AppError(`الخادم مشغول الآن. حاول بعد دقيقة. (${code})`, 'unavailable');
      if (status === 504 || status === 408) throw new AppError(`تأخر الرد. حاول مرة أخرى. (${status})`, 'unavailable');
      throw new AppError(`تعذّر الآن. حاول بعد قليل. (رمز ${code})`, 'unknown');
    }
    if (kind === 'FunctionsRelayError') {
      if (attempt === 0) continue;
      throw new AppError('الخدمة متوقفة مؤقتاً على الخادم. حاول بعد قليل. (relay)', 'unavailable');
    }
    // FunctionsFetchError: the request did not get an answer (no signal, timeout, or the connection dropped)
    if (attempt === 0) continue;
    const why = String((ctx as unknown as { message?: string } | undefined)?.message ?? (error as Error).message ?? '').slice(0, 60);
    throw new AppError(why ? `${offlineText} (${why})` : offlineText, 'network');
  }
}

/** Base64 (as the photo picker gives it) to bytes. */
function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Uploads a diagnosis photo to the owner's private folder and returns its name, or null if it could not be
 * uploaded (no permission yet on an older server, no signal, or no answer within 40 seconds).
 */
export async function uploadDiagnosisPhoto(sb: SupabaseClient, owner: string, image: string, waitMs = 40_000): Promise<string | null> {
  try {
    const path = `${owner}/${newId()}.jpg`;
    const bytes = fromBase64(image);
    const upload = sb.storage.from('diagnosis-photos').upload(path, bytes.buffer as ArrayBuffer, { contentType: 'image/jpeg', upsert: false });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), waitMs); });
    const res = await Promise.race([upload, late]).finally(() => clearTimeout(timer));
    return res && !res.error ? path : null;
  } catch {
    return null;
  }
}

function toAppError(err: unknown): AppError {
  const e = err as { message?: string; code?: string; status?: number; name?: string; details?: string; hint?: string };
  const msg = (e?.message ?? '').toLowerCase();
  const code = e?.code ?? '';
  if (e?.status === 429 || msg.includes('rate limit') || msg.includes('too many'))
    return new AppError('محاولات كثيرة. انتظر دقيقة ثم حاول مرة أخرى.', 'rate_limited');
  if (msg.includes('invalid login credentials'))
    return new AppError('بيانات الدخول أو كلمة السر غير صحيحة.', 'invalid_credentials');
  if (msg.includes('email not confirmed'))
    return new AppError('لم يتم تأكيد البريد بعد. أدخل الرمز الذي وصلك على بريدك.', 'not_confirmed');
  if (msg.includes('email address not authorized') || msg.includes('error sending'))
    return new AppError('تعذّر إرسال البريد الآن. حاول لاحقاً أو استخدم طريقة دخول أخرى.', 'email_send');
  if (msg.includes('email') && msg.includes('invalid'))
    return new AppError('البريد الإلكتروني غير صحيح.', 'invalid_email');
  if (msg.includes('expired') || msg.includes('invalid otp') || msg.includes('token has expired') || msg.includes('otp'))
    return new AppError('الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزاً جديداً.', 'bad_otp');
  if (msg.includes('already registered') || msg.includes('already exists'))
    return new AppError('هذا الحساب مسجّل مسبقاً. سجّل الدخول أو استعد كلمة السر.', 'exists');
  if (msg.includes('phone not confirmed'))
    return new AppError('لم يتم تأكيد رقم الهاتف بعد. أدخل الرمز الذي وصلك.', 'not_confirmed');
  if (msg.includes('password') && (msg.includes('weak') || msg.includes('short') || msg.includes('characters')))
    return new AppError('كلمة السر ضعيفة. استخدم 8 أحرف على الأقل وتجنّب الكلمات الشائعة.', 'weak_password');
  if (msg.includes('same password') || msg.includes('different from the old'))
    return new AppError('كلمة السر الجديدة يجب أن تختلف عن القديمة.', 'same_password');
  if (msg.includes('no longer open')) return new AppError('أخذ مختص آخر هذا الطلب.', 'taken');
  if (code === '42501' || msg.includes('permission') || msg.includes('row-level security') || msg.includes('not allowed'))
    return new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
  // A column, table or function the app expects is missing: the server database is behind the app (an update was not applied yet).
  if (code === '42703' || code === '42P01' || code === '42883' || code === 'PGRST202' || code === 'PGRST204' || code === 'PGRST205')
    return new AppError('الخادم يحتاج تحديثاً لهذه الميزة الجديدة. حاول بعد قليل، وإن تكرر فأبلغ إدارة بيدر.', 'unavailable');
  if (code === 'BD001') return new AppError(duplicateText(e.details ?? '', e.hint === 'name' ? 'name' : 'place'), 'duplicate');
  if (code === '23505' && msg.includes('lands_owner_name')) return new AppError('عندك أرض بهذا الاسم. اختر اسماً آخر.', 'duplicate');
  if (code === '22023' && e.hint) return new AppError(e.hint, 'invalid');
  if (code === '23505') return new AppError('هذا الرقم أو التاغ مستخدم مسبقاً.', 'duplicate');
  if (code === '23514') return new AppError('بعض القيم غير صحيحة. راجع الحقول.', 'invalid');
  if (msg.includes('network') || msg.includes('fetch')) return new AppError('تعذّر الاتصال. تأكد من الإنترنت.', 'network');
  return new AppError('حدث خطأ غير متوقع. حاول مرة أخرى.', 'unknown');
}

const PRICE_COLS = 'id,seller_id,item_code,crop_type,form,name,price,unit,currency,active';

async function run<R extends { data: unknown; error: unknown }>(p: PromiseLike<R>): Promise<R['data']> {
  const { data, error } = await p;
  if (error) throw toAppError(error);
  return data;
}

/** Private buckets whose files sit in the owner's folder ("<user id>/..."). Storage does not cascade with the account. */
const USER_BUCKETS = ['verification', 'land-photos', 'diagnosis-photos'] as const;

/** Every file under a folder, sub-folders included (storage lists one level at a time). */
async function listFiles(sb: SupabaseClient, bucket: string, folder: string): Promise<string[]> {
  const out: string[] = [];
  const page = 1000;
  for (let offset = 0; ; offset += page) {
    const items = (await run(sb.storage.from(bucket).list(folder, { limit: page, offset }))) ?? [];
    for (const f of items) {
      const path = `${folder}/${f.name}`;
      // A folder has no id.
      if (!f.id) out.push(...(await listFiles(sb, bucket, path)));
      else out.push(path);
    }
    if (items.length < page) return out;
  }
}

/** An update or delete that matched no row: the record is not this user's (or no longer exists). */
function mine(rows: unknown): unknown {
  const list = rows as unknown[] | null;
  if (!list || !list.length) throw new AppError('لا تملك صلاحية لهذا الإجراء.', 'forbidden');
  return list[0];
}

export function createSupabaseBackend(): Backend {
  const sb: SupabaseClient = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: {
      storage: secureStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  // On phones, refresh the session only while the app is open (Supabase's advice for React Native):
  // a refresh timer in the background is cut by the system and can fail at the next start.
  if (Platform.OS !== 'web') {
    AppState.addEventListener('change', (s) => {
      if (s === 'active') void sb.auth.startAutoRefresh();
      else void sb.auth.stopAutoRefresh();
    });
  }

  // With no signal an expired session cannot refresh, but the farmer has not signed out:
  // keep working with the stored session (reads come from the phone, writes wait in the outbox).
  const storageKey = `sb-${new URL(config.supabaseUrl).hostname.split('.')[0]}-auth-token`;
  const sessionUser = async () => {
    const { data, error } = await sb.auth.getSession();
    if (data.session) return data.session.user.id;
    if (!error) return null;
    try { return (JSON.parse((await secureStorage.getItem(storageKey)) ?? 'null') as { user?: { id?: string } } | null)?.user?.id ?? null; } catch { return null; }
  };
  const uid = async () => {
    const id = await sessionUser();
    if (!id) throw new AppError('انتهت الجلسة. سجّل الدخول مرة أخرى.', 'no_session');
    return id;
  };

  return {
    mode: 'supabase',

    async currentUserId() {
      return sessionUser();
    },
    onAuthChange(cb: AuthListener) {
      const { data } = sb.auth.onAuthStateChange((_e, session) => cb(session?.user.id ?? null));
      return () => data.subscription.unsubscribe();
    },
    // Each call works with a phone number or an email address (see lib/login).
    // Email codes need the {{ .Token }} templates in supabase/templates (README).
    async signUp(login, password, meta) {
      const data = isEmail(login)
        ? await run(sb.auth.signUp({ email: login, password, options: { data: meta } }))
        : await run(sb.auth.signUp({ phone: plus(login), password, options: { data: meta, channel: 'sms' } }));
      // "Confirm email" / "Confirm phone" off in Supabase: a session comes back and the address is proven later.
      return { signedIn: !!data.session };
    },
    async verifySignUp(login, code) {
      if (isEmail(login)) await run(sb.auth.verifyOtp({ email: login, token: code, type: 'email' }));
      else await run(sb.auth.verifyOtp({ phone: plus(login), token: code, type: 'sms' }));
    },
    async resendSignUpCode(login) {
      if (isEmail(login)) await run(sb.auth.resend({ type: 'signup', email: login }));
      else await run(sb.auth.resend({ type: 'sms', phone: plus(login) }));
    },
    async signIn(login, password) {
      if (isEmail(login)) await run(sb.auth.signInWithPassword({ email: login, password }));
      else await run(sb.auth.signInWithPassword({ phone: plus(login), password }));
    },
    async requestPasswordReset(login) {
      // Same answer whether the account exists or not (prevents account enumeration).
      const { error } = isEmail(login)
        ? await sb.auth.resetPasswordForEmail(login)
        : await sb.auth.signInWithOtp({ phone: plus(login), options: { shouldCreateUser: false } });
      if (error && (error.status === 429 || /rate/i.test(error.message))) throw toAppError(error);
    },
    async verifyResetCode(login, code) {
      if (isEmail(login)) await run(sb.auth.verifyOtp({ email: login, token: code, type: 'recovery' }));
      else await run(sb.auth.verifyOtp({ phone: plus(login), token: code, type: 'sms' }));
    },
    async setNewPassword(password) {
      await run(sb.auth.updateUser({ password }));
    },
    async requestEmailChange(currentEmail, password, newEmail) {
      // Re-authenticate first, as for a password change (OWASP ASVS 2.1.5 / 3.7.1).
      await run(sb.auth.signInWithPassword({ email: currentEmail, password }));
      const { error } = await sb.auth.updateUser({ email: newEmail });
      if (error) {
        const e = error as { message?: string; code?: string };
        if (e.code === 'email_exists' || /already (been )?registered|already exists/i.test(e.message ?? '')) {
          throw new AppError('هذا البريد مستخدم في حساب آخر.', 'exists');
        }
        throw toAppError(error);
      }
      // With "Confirm email" off, Supabase changes the address at once (it must then be proven again).
      const now = (await sb.auth.getUser()).data.user?.email?.toLowerCase();
      return now === newEmail ? 'changed' : 'codes_sent';
    },
    async resendEmailChange(newEmail) {
      await run(sb.auth.resend({ type: 'email_change', email: newEmail }));
    },
    async confirmEmailChange(currentEmail, currentCode, newEmail, newCode) {
      const changed = async () => (await sb.auth.getUser()).data.user?.email?.toLowerCase() === newEmail;
      // The new address's code first: when "secure email change" is off in the dashboard it is the only code.
      await run(sb.auth.verifyOtp({ email: newEmail, token: newCode, type: 'email_change' }));
      if (await changed()) return;
      if (!currentCode) throw new AppError('أدخل أيضاً الرمز الذي وصل إلى بريدك الحالي.', 'bad_otp');
      await run(sb.auth.verifyOtp({ email: currentEmail, token: currentCode, type: 'email_change' }));
      if (!(await changed())) throw new AppError('لم يكتمل تغيير البريد. اطلب رمزين جديدين وحاول مرة أخرى.', 'bad_otp');
    },
    async addLogin(kind, value) {
      const { error } = await sb.auth.updateUser(kind === 'email' ? { email: value } : { phone: plus(value) });
      if (error) {
        const e = error as { message?: string; code?: string };
        if (e.code === 'email_exists' || e.code === 'phone_exists' || /already (been )?registered|already exists/i.test(e.message ?? '')) {
          throw new AppError(kind === 'email' ? 'هذا البريد مستخدم في حساب آخر.' : 'هذا الرقم مستخدم في حساب آخر.', 'exists');
        }
        throw toAppError(error);
      }
      const u = (await sb.auth.getUser()).data.user;
      const now = kind === 'email' ? u?.email?.toLowerCase() === value : u?.phone === value;
      return now ? 'added' : 'code_sent';
    },
    async confirmAddLogin(kind, value, code) {
      if (kind === 'email') await run(sb.auth.verifyOtp({ email: value, token: code, type: 'email_change' }));
      else await run(sb.auth.verifyOtp({ phone: plus(value), token: code, type: 'phone_change' }));
    },
    async sendContactCode(kind) {
      // A sign-in code for the account's own address, without making a new account. The email uses the
      // "Magic Link" template, which carries only {{ .Token }} (supabase/templates/magic_link.html).
      const u = (await sb.auth.getUser()).data.user;
      if (kind === 'email') {
        if (!u?.email) throw new AppError('أضف بريدك أولاً.', 'no_email');
        await run(sb.auth.signInWithOtp({ email: u.email, options: { shouldCreateUser: false } }));
      } else {
        if (!u?.phone) throw new AppError('أضف رقم جوالك أولاً.', 'no_phone');
        await run(sb.auth.signInWithOtp({ phone: plus(u.phone), options: { shouldCreateUser: false, channel: 'sms' } }));
      }
    },
    async confirmContact(kind, code) {
      await callFunction(sb, 'confirm-contact', { kind, code }, 'تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.');
    },
    async changePassword(login, current, next) {
      // Re-authenticate before changing the password (OWASP ASVS 2.1.5).
      if (isEmail(login)) await run(sb.auth.signInWithPassword({ email: login, password: current }));
      else await run(sb.auth.signInWithPassword({ phone: plus(login), password: current }));
      await run(sb.auth.updateUser({ password: next }));
    },
    async signOut(opts) {
      if (opts?.everywhere) {
        // Revokes every refresh token of the account on the server; other phones are signed out within the hour
        // (when their access token ends). Needs the connection, so failures are shown instead of signing out half-way.
        // signOut returns only { error }, so it can't go through run().
        const { error } = await sb.auth.signOut({ scope: 'global' });
        if (error) throw toAppError(error);
        return;
      }
      await sb.auth.signOut({ scope: 'local' });
    },
    async deleteAccount() {
      // Files first, while the user can still reach their own folder: verification documents,
      // land scan photos and diagnosis photos. If this fails the account stays, so the user can try again.
      const id = await uid();
      for (const bucket of USER_BUCKETS) {
        const paths = await listFiles(sb, bucket, id);
        for (let i = 0; i < paths.length; i += 100) await run(sb.storage.from(bucket).remove(paths.slice(i, i + 100)));
      }
      await run(sb.rpc('delete_my_account'));
      await sb.auth.signOut({ scope: 'local' });
    },

    async getMyProfile() {
      const id = await uid();
      return run(sb.from('profiles').select('*').eq('id', id).maybeSingle()) as Promise<Profile | null>;
    },
    async updateMyProfile(patch) {
      const id = await uid();
      return run(sb.from('profiles').update(patch).eq('id', id).select('*').single()) as Promise<Profile>;
    },
    async exportMyData() {
      const data = (await run(sb.rpc('export_my_data'))) as Record<string, unknown>;
      // Photos stay in private storage: add download links that work for 7 days.
      const withLinks = async (key: string, bucket: string, pathKey: string) => {
        const rows = (data[key] as Record<string, unknown>[] | undefined) ?? [];
        const paths = rows.map((r) => r[pathKey]).filter((p): p is string => typeof p === 'string' && !!p);
        if (!paths.length) return;
        const { data: links } = await sb.storage.from(bucket).createSignedUrls(paths, 7 * 24 * 3600);
        const byPath = new Map((links ?? []).map((l) => [l.path, l.signedUrl]));
        data[key] = rows.map((r) => (typeof r[pathKey] === 'string' && byPath.get(r[pathKey] as string) ? { ...r, photo_download_link: byPath.get(r[pathKey] as string) } : r));
      };
      await withLinks('land_points', 'land-photos', 'photo_path');
      await withLinks('diagnoses', 'diagnosis-photos', 'photo_path');
      await withLinks('verification_documents', 'verification', 'storage_path');
      return data;
    },
    async requestVerification(licenceNumber) {
      const id = await uid();
      await run(sb.from('verification_documents').insert({ user_id: id, doc_type: 'syndicate_card', licence_number: licenceNumber }));
    },

    async listLands() {
      return run(sb.from('lands').select('*').order('created_at', { ascending: false })) as Promise<Land[]>;
    },
    async getLand(id) {
      return run(sb.from('lands').select('*').eq('id', id).maybeSingle()) as Promise<Land | null>;
    },
    async updateLand(id, patch) {
      return mine(await run(sb.from('lands').update(patch).eq('id', id).select('*'))) as Land;
    },
    async createLand(input) {
      const owner_id = await uid();
      return run(sb.from('lands').insert({ ...input, owner_id }).select('*').single()) as Promise<Land>;
    },
    async deleteLand(id) {
      // Photos first (storage does not cascade), then the land; its points cascade.
      const pts = (await run(sb.from('land_points').select('photo_path').eq('land_id', id))) as { photo_path: string | null }[];
      const paths = pts.map((x) => x.photo_path).filter((x): x is string => !!x);
      if (paths.length) await sb.storage.from('land-photos').remove(paths);
      await run(sb.from('lands').delete().eq('id', id));
    },
    async setLandLocation(id, lat, lon) {
      await run(sb.from('lands').update({ latitude: lat, longitude: lon }).eq('id', id));
    },
    async listLandPoints(landId) {
      const pts = (await run(sb.from('land_points').select('*').eq('land_id', landId).order('seq'))) as LandPoint[];
      const withPhoto = pts.filter((x) => x.photo_path);
      if (withPhoto.length) {
        const { data } = await sb.storage.from('land-photos').createSignedUrls(withPhoto.map((x) => x.photo_path!), 3600);
        const byPath = new Map((data ?? []).map((s) => [s.path, s.signedUrl]));
        pts.forEach((x) => { x.photo_url = x.photo_path ? byPath.get(x.photo_path) ?? null : null; });
      }
      return pts;
    },
    async addLandPoint(input, photo) {
      const owner_id = await uid();
      let photo_path: string | null = null;
      if (photo) {
        const id = newId();
        photo_path = `${owner_id}/${input.land_id}/${id}.jpg`;
        const bytes = await (await fetch(photo.uri)).arrayBuffer();
        const { error } = await sb.storage.from('land-photos').upload(photo_path, bytes, { contentType: 'image/jpeg', upsert: false });
        if (error) throw new AppError('تعذّر رفع الصورة. تحقق من الإنترنت وحاول مرة أخرى.', 'upload');
      }
      return run(sb.from('land_points').insert({ ...input, owner_id, photo_path }).select('*').single()) as Promise<LandPoint>;
    },
    async deleteLandPoint(id) {
      const pt = (await run(sb.from('land_points').select('photo_path').eq('id', id).maybeSingle())) as { photo_path: string | null } | null;
      if (pt?.photo_path) await sb.storage.from('land-photos').remove([pt.photo_path]);
      await run(sb.from('land_points').delete().eq('id', id));
    },
    async listMyCorners() {
      const me = await uid();
      return run(sb.from('land_points').select('land_id,seq,latitude,longitude').eq('kind', 'corner').eq('owner_id', me).order('seq')) as Promise<{ land_id: string; seq: number; latitude: number; longitude: number }[]>;
    },
    async replaceCorners(landId, corners) {
      if (!corners.length) { await run(sb.from('land_points').delete().eq('land_id', landId).eq('kind', 'corner')); return; }
      // one step on the server: checks it is not another land, sets the centre and (if empty) the area
      await run(sb.rpc('set_land_corners', { p_land: landId, p_corners: corners.map((c) => ({ latitude: c.latitude, longitude: c.longitude, altitude_m: c.altitude_m ?? null, accuracy_m: c.accuracy_m ?? null })) }));
    },

    // ---- poultry
    async registerPushToken(token, platform) {
      await run(sb.rpc('register_push_token', { p_token: token, p_platform: platform }));
    },
    async diagnose(input) {
      const { uri: _uri, image, ...rest } = input;
      void _uri;
      // The photo goes to the farmer's own private folder first, and the server gets only its name: a photo
      // inside the request failed on some phones and browsers ("Load failed"). If the upload is refused
      // (a server not updated yet), the photo is sent inside the request as before.
      const owner = await sessionUser();
      const path = owner ? await uploadDiagnosisPhoto(sb, owner, image) : null;
      try {
        const data = await callFunction(sb, 'diagnose', path ? { ...rest, photo_path: path } : { ...rest, image }, 'تعذّر الاتصال بخدمة التشخيص. تأكد من الإنترنت وحاول مرة أخرى.');
        return { ...(data as Diagnosis), photo_url: input.uri ?? null };
      } catch (e) {
        // the server answered with a refusal: the photo is not needed. On a lost connection the answer may
        // still have been saved with it, so it stays.
        if (path && (e as AppError).code !== 'network') void sb.storage.from('diagnosis-photos').remove([path]).catch(() => undefined);
        throw e;
      }
    },
    async ask(question, spoken) {
      return (await callFunction(sb, 'ask', { question, spoken }, 'تعذّر الاتصال بخدمة الأسئلة. تأكد من الإنترنت وحاول مرة أخرى.')) as Question;
    },
    async listQuestions() {
      const id = await uid();
      return (await run(sb.from('questions').select('*').eq('owner_id', id).order('created_at', { ascending: false }).limit(50))) as Question[];
    },
    async listDiagnoses() {
      const id = await uid();
      const rows = (await run(sb.from('diagnoses').select('*').eq('owner_id', id).order('created_at', { ascending: false }).limit(50))) as Diagnosis[];
      const paths = rows.map((r) => r.photo_path).filter((p): p is string => !!p);
      if (!paths.length) return rows;
      const { data } = await sb.storage.from('diagnosis-photos').createSignedUrls(paths, 3600);
      const url = new Map((data ?? []).map((x) => [x.path, x.signedUrl]));
      return rows.map((r) => ({ ...r, photo_url: r.photo_path ? url.get(r.photo_path) ?? null : null }));
    },
    async deleteDiagnosis(id) {
      const row = (await run(sb.from('diagnoses').select('photo_path').eq('id', id).maybeSingle())) as { photo_path: string | null } | null;
      if (row?.photo_path) await sb.storage.from('diagnosis-photos').remove([row.photo_path]);
      await run(sb.from('diagnoses').delete().eq('id', id));
    },
    async diagnosisQuota() {
      return (await run(sb.rpc('my_diagnosis_quota'))) as number;
    },
    async listMoney(filter = {}) {
      const id = await uid();
      let q = sb.from('money_entries').select('*').eq('owner_id', id);
      if (filter.from) q = q.gte('occurred_on', filter.from);
      if (filter.to) q = q.lte('occurred_on', filter.to);
      if (filter.scope) q = q.eq('scope', filter.scope);
      if (filter.targetId && filter.scope === 'land') q = q.eq('land_id', filter.targetId);
      if (filter.targetId && filter.scope === 'poultry') q = q.eq('house_id', filter.targetId);
      if (filter.targetId && filter.scope === 'herd') q = q.eq('animal_id', filter.targetId);
      const rows = (await run(q.order('occurred_on', { ascending: false }).order('created_at', { ascending: false }).limit(2000))) as MoneyEntry[];
      // numeric columns arrive as strings
      return rows.map((r) => ({ ...r, amount: Number(r.amount), quantity: r.quantity == null ? null : Number(r.quantity) }));
    },
    async updateMoney(id, patch) {
      const r = mine(await run(sb.from('money_entries').update(patch).eq('id', id).select('*'))) as MoneyEntry;
      return { ...r, amount: Number(r.amount), quantity: r.quantity == null ? null : Number(r.quantity) };
    },
    async addMoney(input) {
      const owner_id = await uid();
      const r = (await run(sb.from('money_entries').insert({ ...input, owner_id }).select('*').single())) as MoneyEntry;
      return { ...r, amount: Number(r.amount), quantity: r.quantity == null ? null : Number(r.quantity) };
    },
    async deleteMoney(id) {
      await run(sb.from('money_entries').delete().eq('id', id));
    },
    async listHouses() {
      const id = await uid();
      return run(sb.from('poultry_houses').select('*').eq('owner_id', id).order('created_at', { ascending: false })) as Promise<PoultryHouse[]>;
    },
    async getHouse(id) {
      return run(sb.from('poultry_houses').select('*').eq('id', id).maybeSingle()) as Promise<PoultryHouse | null>;
    },
    async updateHouse(id, patch) {
      return mine(await run(sb.from('poultry_houses').update(patch).eq('id', id).select('*'))) as PoultryHouse;
    },
    async createHouse(input) {
      const owner_id = await uid();
      return run(sb.from('poultry_houses').insert({ ...input, owner_id }).select('*').single()) as Promise<PoultryHouse>;
    },
    async deleteHouse(id) {
      await run(sb.from('poultry_houses').delete().eq('id', id));
    },
    async listPoultryLogs(houseId, days = 60) {
      return run(sb.from('poultry_logs').select('*').eq('house_id', houseId).order('log_date', { ascending: false }).limit(days)) as Promise<PoultryLog[]>;
    },
    async savePoultryLog(input) {
      const owner_id = await uid();
      await run(sb.from('poultry_logs').upsert({ ...input, owner_id }, { onConflict: 'house_id,log_date' }));
    },
    async listHatchBatches() {
      const id = await uid();
      return run(sb.from('hatch_batches').select('*').eq('owner_id', id).order('set_on', { ascending: false })) as Promise<HatchBatch[]>;
    },
    async getHatchBatch(id) {
      return run(sb.from('hatch_batches').select('*').eq('id', id).maybeSingle()) as Promise<HatchBatch | null>;
    },
    async createHatchBatch(input) {
      const owner_id = await uid();
      return run(sb.from('hatch_batches').insert({ ...input, owner_id }).select('*').single()) as Promise<HatchBatch>;
    },
    async updateHatchBatch(id, patch) {
      await run(sb.from('hatch_batches').update(patch).eq('id', id));
    },
    async deleteHatchBatch(id) {
      await run(sb.from('hatch_batches').delete().eq('id', id));
    },

    async listAnimals() {
      const id = await uid();
      return run(sb.from('animals').select('*').eq('owner_id', id).order('created_at', { ascending: false })) as Promise<Animal[]>;
    },
    async getAnimal(id) {
      return run(sb.from('animals').select('*').eq('id', id).maybeSingle()) as Promise<Animal | null>;
    },
    async updateAnimal(id, patch) {
      return mine(await run(sb.from('animals').update(patch).eq('id', id).select('*'))) as Animal;
    },
    async createAnimal(input) {
      const owner_id = await uid();
      return run(sb.from('animals').insert({ ...input, owner_id }).select('*').single()) as Promise<Animal>;
    },
    async setAnimalIsolated(id, isolated) {
      await run(sb.from('animals').update({ isolated }).eq('id', id));
    },
    async deleteAnimal(id) {
      await run(sb.from('animals').delete().eq('id', id));
    },
    async listAnimalEvents(animalId) {
      return run(sb.from('animal_events').select('*').eq('animal_id', animalId).order('created_at', { ascending: false })) as Promise<AnimalEvent[]>;
    },
    async updateAnimalEvent(id, patch) {
      return mine(await run(sb.from('animal_events').update(patch).eq('id', id).select('*'))) as AnimalEvent;
    },
    async deleteAnimalEvent(id) {
      mine(await run(sb.from('animal_events').delete().eq('id', id).select('id')));
    },
    async addAnimalEvent(input) {
      const created_by = await uid();
      return run(sb.from('animal_events').insert({ ...input, created_by }).select('*').single()) as Promise<AnimalEvent>;
    },

    async listRequests() {
      return run(sb.from('service_requests').select('*').order('created_at', { ascending: false }).limit(200)) as Promise<ServiceRequest[]>;
    },
    async getRequest(id) {
      return run(sb.from('service_requests').select('*').eq('id', id).maybeSingle()) as Promise<ServiceRequest | null>;
    },
    async createRequest(input) {
      const requester_id = await uid();
      const me = (await run(sb.from('profiles').select('governorate, village').eq('id', requester_id).single())) as Pick<Profile, 'governorate' | 'village'>;
      return run(
        sb.from('service_requests')
          .insert({ ...input, requester_id, governorate: me.governorate, village: me.village })
          .select('*').single(),
      ) as Promise<ServiceRequest>;
    },
    async acceptRequest(id) { await run(sb.rpc('accept_request', { p_request_id: id })); },
    async closeRequest(id) { await run(sb.rpc('close_request', { p_request_id: id })); },
    async cancelRequest(id) { await run(sb.rpc('cancel_request', { p_request_id: id })); },
    async rateRequest(id, rating) { await run(sb.rpc('rate_request', { p_request_id: id, p_rating: rating })); },
    async requestContact(id) {
      const rows = (await run(sb.rpc('request_contact', { p_request_id: id }))) as Contact[];
      return rows?.[0] ?? null;
    },
    async listMessages(requestId) {
      return run(sb.from('request_messages').select('*').eq('request_id', requestId).order('created_at')) as Promise<Message[]>;
    },
    async sendMessage(requestId, body) {
      const sender_id = await uid();
      await run(sb.from('request_messages').insert({ request_id: requestId, sender_id, body }));
    },

    async listBroadcasts() {
      return run(sb.from('broadcasts').select('*').order('created_at', { ascending: false }).limit(20)) as Promise<Broadcast[]>;
    },

    async getMyShop() {
      const id = await uid();
      return run(sb.from('seller_shops').select('*').eq('seller_id', id).maybeSingle()) as Promise<SellerShop | null>;
    },
    async saveMyShop(input) {
      const seller_id = await uid();
      return run(sb.from('seller_shops').upsert({ ...input, seller_id }, { onConflict: 'seller_id' }).select('*').single()) as Promise<SellerShop>;
    },
    async listMyPrices() {
      const id = await uid();
      return run(sb.from('seller_products').select(PRICE_COLS).eq('seller_id', id).not('item_code', 'is', null).order('name')) as Promise<PriceItem[]>;
    },
    async savePrices(type, rows) {
      const seller_id = await uid();
      const place = (await run(sb.from('profiles').select('governorate').eq('id', seller_id).maybeSingle())) as { governorate: string | null } | null;
      // what is no longer ticked goes; what is ticked is added or updated (one row per item and form)
      const keep = new Set(rows.map((r) => `${r.item_code}|${r.form}`));
      const current = (await run(sb.from('seller_products').select('id,item_code,form').eq('seller_id', seller_id).eq('crop_type', type))) as { id: string; item_code: string; form: string }[];
      const gone = current.filter((c) => !keep.has(`${c.item_code}|${c.form}`)).map((c) => c.id);
      if (gone.length) await run(sb.from('seller_products').delete().in('id', gone));
      if (rows.length) {
        await run(sb.from('seller_products').upsert(
          rows.map((r) => ({ ...r, seller_id, category: 'seed', active: true, governorate: place?.governorate ?? null })),
          { onConflict: 'seller_id,item_code,form' },
        ));
      }
    },
    async listShops(filter) {
      let shops = sb.from('seller_shops').select('*').order('updated_at', { ascending: false }).limit(300);
      if (filter.country) shops = shops.eq('country', filter.country);
      const list = (await run(shops)) as SellerShop[];
      if (!list.length) return [];
      let q = sb.from('seller_products').select(PRICE_COLS).eq('active', true).not('item_code', 'is', null).in('seller_id', list.map((x) => x.seller_id));
      if (filter.type) q = q.eq('crop_type', filter.type);
      if (filter.item) q = q.eq('item_code', filter.item);
      const prices = (await run(q.order('name'))) as PriceItem[];
      const out = list.map((shop) => ({ shop, prices: prices.filter((p) => p.seller_id === shop.seller_id) }));
      return filter.type || filter.item ? out.filter((x) => x.prices.length) : out;
    },
    async getShop(sellerId) {
      const shop = (await run(sb.from('seller_shops').select('*').eq('seller_id', sellerId).maybeSingle())) as SellerShop | null;
      if (!shop) return null;
      const prices = (await run(sb.from('seller_products').select(PRICE_COLS).eq('seller_id', sellerId).eq('active', true).not('item_code', 'is', null).order('name'))) as PriceItem[];
      return { shop, prices };
    },
    async listProfessionals(role) {
      return run(sb.from('professionals').select('id,full_name,role,governorate,village,available').eq('role', role).order('full_name')) as Promise<Professional[]>;
    },

    async reportUser(input) {
      const reporter_id = await uid();
      const { error } = await sb.from('abuse_reports').insert({ ...input, reporter_id });
      // the same report is already waiting for the admins: nothing more to do
      if (error && (error as { code?: string }).code !== '23505') throw toAppError(error);
    },
    async blockUser(userId) {
      const blocker_id = await uid();
      await run(sb.from('user_blocks').upsert({ blocker_id, blocked_id: userId }, { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true }));
    },
    async unblockUser(userId) {
      const blocker_id = await uid();
      await run(sb.from('user_blocks').delete().eq('blocker_id', blocker_id).eq('blocked_id', userId));
    },
    async listBlocked() {
      return ((await run(sb.rpc('my_blocks'))) ?? []) as BlockedUser[];
    },

    async adminListReports() {
      const list = (await run(sb.from('abuse_reports').select('*').eq('status', 'open').order('created_at').limit(200))) as AbuseReport[];
      if (!list.length) return [];
      const ids = [...new Set(list.flatMap((r) => [r.reporter_id, r.reported_id]))];
      const people = (await run(sb.from('profiles').select('id,full_name,suspended').in('id', ids))) as { id: string; full_name: string; suspended: boolean }[];
      const by = new Map(people.map((p) => [p.id, p]));
      return list.map((r) => ({ ...r, reporter_name: by.get(r.reporter_id)?.full_name, reported_name: by.get(r.reported_id)?.full_name, reported_suspended: by.get(r.reported_id)?.suspended }));
    },
    async adminResolveReport(id) { await run(sb.rpc('admin_resolve_report', { p_report: id })); },

    async adminStats() { return run(sb.rpc('admin_stats')) as Promise<AdminStats>; },
    async adminListUsers({ pendingOnly, search }) {
      let q = sb.from('profiles').select('*').order('created_at', { ascending: false }).limit(200);
      if (pendingOnly) q = q.eq('verification_status', 'pending');
      if (search?.trim()) {
        const s = search.trim().replace(/[%,()]/g, '');
        q = q.or(`full_name.ilike.%${s}%,phone.ilike.%${s}%,email.ilike.%${s}%`);
      }
      return run(q) as Promise<Profile[]>;
    },
    async adminSetVerification(userId, status, note) {
      await run(sb.rpc('admin_set_verification', { p_user: userId, p_status: status, p_note: note ?? null }));
    },
    async adminSetSuspended(userId, suspended) {
      await run(sb.rpc('admin_set_suspended', { p_user: userId, p_suspended: suspended }));
    },
    async adminCreateBroadcast(input) {
      const author_id = await uid();
      await run(sb.from('broadcasts').insert({ ...input, author_id }));
    },
    async adminAudit() {
      return run(sb.from('audit_log').select('*').order('created_at', { ascending: false }).limit(100)) as Promise<AuditEntry[]>;
    },
  };
}
