// «احفظ معلومات الدخول» and fingerprint / Face ID sign-in on phones.
// The sign-in name and password are kept in the iOS Keychain / Android Keystore of this phone only (never sent
// anywhere else, never in a backup to another phone). With fingerprint or face turned on, the saved password is
// only read after the phone confirms the owner's fingerprint or face (or its passcode).
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const KEY = 'baydar.saved-login.v1';
const OPTS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export type Saved = { login: string; password: string | null; biometric: boolean };
export type Biometric = { kind: 'face' | 'finger'; label: string } | null;

/** What this phone offers: Face ID, a fingerprint, or nothing (no scanner, or none set up). */
export async function biometric(): Promise<Biometric> {
  try {
    if (!(await LocalAuthentication.hasHardwareAsync()) || !(await LocalAuthentication.isEnrolledAsync())) return null;
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) return { kind: 'face', label: 'بصمة الوجه' };
    if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) return { kind: 'finger', label: 'البصمة' };
    return null;
  } catch {
    return null;
  }
}

export async function getSaved(): Promise<Saved | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY, OPTS);
    if (!raw) return null;
    const s = JSON.parse(raw) as Saved;
    return typeof s.login === 'string' ? s : null;
  } catch {
    return null;
  }
}

/** Remember the sign-in on this phone. The password is kept only for fingerprint / face sign-in (null: the sign-in name only). */
export async function saveLogin(login: string, password: string | null, biometricOn: boolean): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify({ login, password: biometricOn ? password : null, biometric: biometricOn && !!password } satisfies Saved), OPTS);
}

export async function forgetLogin(): Promise<void> {
  try { await SecureStore.deleteItemAsync(KEY, OPTS); } catch { /* nothing saved */ }
}

/** Ask for the fingerprint or face, then give back the saved sign-in (null if cancelled or nothing saved). */
export async function unlockSaved(label: string): Promise<{ login: string; password: string } | null> {
  const s = await getSaved();
  if (!s?.password) return null;
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: `ادخل إلى بيدر بـ${label}`, cancelLabel: 'إلغاء', fallbackLabel: 'رمز الهاتف' });
  return r.success ? { login: s.login, password: s.password } : null;
}


/** After a password change on this phone, keep the saved one in step (only if a password was saved). */
export async function updateSavedPassword(password: string): Promise<void> {
  const s = await getSaved();
  if (s?.password) await saveLogin(s.login, password, s.biometric);
}
