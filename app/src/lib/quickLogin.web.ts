// On the website the browser's own password manager saves the password (the fields say what they are), and
// «احفظ معلومات الدخول» keeps only the sign-in name on this browser. Fingerprint and face sign-in are phone-only.
export type Saved = { login: string; password: string | null; biometric: boolean };
export type Biometric = { kind: 'face' | 'finger'; label: string } | null;

const KEY = 'baydar.saved-login.v1';
const store = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

export async function biometric(): Promise<Biometric> { return null; }

export async function getSaved(): Promise<Saved | null> {
  try {
    const login = store()?.getItem(KEY);
    return login ? { login, password: null, biometric: false } : null;
  } catch {
    return null;
  }
}

export async function saveLogin(login: string, _password: string | null, _biometric: boolean): Promise<void> {
  void _password; void _biometric;
  try { store()?.setItem(KEY, login); } catch { /* private mode */ }
}

export async function forgetLogin(): Promise<void> {
  try { store()?.removeItem(KEY); } catch { /* private mode */ }
}

export async function unlockSaved(_label: string): Promise<{ login: string; password: string } | null> { void _label; return null; }


export async function updateSavedPassword(_password: string): Promise<void> { void _password; }
