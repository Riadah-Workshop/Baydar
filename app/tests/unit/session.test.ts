import AsyncStorage from '@react-native-async-storage/async-storage';
import { describe, expect, it } from 'vitest';
import type { AuthListener, Backend } from '../../src/lib/api/backend';
import { createDemoBackend, DEMO_CODE, DEMO_PASSWORD } from '../../src/lib/api/demoBackend';
import { withOffline, type Store } from '../../src/lib/api/offline';
import { AppError, type MoneyInput } from '../../src/lib/api/types';

function memStore(): Store & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k: string) => data.get(k) ?? null,
    setItem: async (k: string, v: string) => { data.set(k, v); },
    removeItem: async (k: string) => { data.delete(k); },
    getAllKeys: async () => [...data.keys()],
    multiRemove: async (keys: readonly string[]) => { keys.forEach((k) => data.delete(k)); },
  } as unknown as Store & { data: Map<string, string> };
}

/** Like Supabase: signing out (or deleting the account) tells the auth listeners before the call returns. */
function fakeAuthServer() {
  const s = { up: true, signOuts: [] as unknown[], listeners: new Set<AuthListener>() };
  const tell = () => s.listeners.forEach((l) => l(null));
  const backend = {
    mode: 'supabase',
    currentUserId: async () => 'u1',
    onAuthChange: (cb: AuthListener) => { s.listeners.add(cb); return () => { s.listeners.delete(cb); }; },
    signOut: async (opts?: { everywhere?: boolean }) => {
      if (opts?.everywhere && !s.up) throw new AppError('تعذّر الاتصال. تأكد من الإنترنت.', 'network');
      s.signOuts.push(opts ?? null); tell();
    },
    deleteAccount: async () => { tell(); },
    listMoney: async () => { if (!s.up) throw new AppError('تعذّر الاتصال. تأكد من الإنترنت.', 'network'); return []; },
    addMoney: async () => { throw new AppError('تعذّر الاتصال. تأكد من الإنترنت.', 'network'); },
  } as unknown as Backend;
  return { s, backend };
}

const entry: MoneyInput = { kind: 'cost', scope: 'farm', category: 'feed', amount: 10, currency: 'SYP', occurred_on: '2026-12-01', note: null } as unknown as MoneyInput;

async function signedIn() {
  const { s, backend: inner } = fakeAuthServer();
  const store = memStore();
  const { backend, offline } = withOffline(inner, store);
  backend.onAuthChange(() => {}); // the app always listens (lib/auth.tsx)
  await backend.currentUserId();
  await backend.listMoney(); // leaves a cached copy on the phone
  return { s, store, backend, offline };
}
const cached = (store: Map<string, string>) => [...store.keys()].filter((k) => k.startsWith('baydar-cache-v1:u1:'));

describe('sign out of all devices', () => {
  it('asks the server to end every session and wipes this phone', async () => {
    const { s, store, backend } = await signedIn();
    expect(cached(store.data).length).toBeGreaterThan(0);
    await backend.signOut({ everywhere: true });
    expect(s.signOuts).toEqual([{ everywhere: true }]);
    expect(cached(store.data)).toHaveLength(0);
  });

  it('keeps this phone signed in, with its unsent changes, when the server cannot be reached', async () => {
    const { s, store, backend, offline } = await signedIn();
    s.up = false;
    await backend.addMoney(entry); // waits in the outbox
    expect(offline.status().pending).toBe(1);
    await expect(backend.signOut({ everywhere: true })).rejects.toMatchObject({ code: 'network' });
    expect(offline.status().pending).toBe(1);
    expect(cached(store.data).length).toBeGreaterThan(0);
  });

  it('a normal sign-out still ends only this session', async () => {
    const { s, store, backend } = await signedIn();
    await backend.signOut();
    expect(s.signOuts).toEqual([null]);
    expect(cached(store.data)).toHaveLength(0);
  });
});

describe('deleting the account', () => {
  it('wipes the copy on the phone even though deletion signs out first', async () => {
    const { store, backend } = await signedIn();
    await backend.deleteAccount();
    expect(cached(store.data)).toHaveLength(0);
  });
});

describe('sign in first, prove the email or phone later', () => {
  const meta = { country: 'SY', full_name: 'جديد', governorate: 'حمص', role: 'member' as const, farms: true, raises_livestock: false, keeps_poultry: false };
  it('signs in at once with nothing proven, then proves each address with a code', async () => {
    await (AsyncStorage as unknown as { clear: () => Promise<void> }).clear();
    const api = createDemoBackend();
    expect(await api.signUp('new@baydar.tech', DEMO_PASSWORD, meta)).toEqual({ signedIn: true });
    let p = (await api.getMyProfile())!;
    expect([p.email, p.email_verified_at, p.phone_verified_at]).toEqual(['new@baydar.tech', null, null]);
    await expect(api.sendContactCode('phone')).rejects.toMatchObject({ code: 'no_phone' });
    await expect(api.confirmContact('email', '000000')).rejects.toMatchObject({ code: 'bad_otp' });
    await api.confirmContact('email', DEMO_CODE);
    expect((await api.getMyProfile())!.email_verified_at).toBeTruthy();
    // a phone added later is a second way in, not proven yet
    await expect(api.addLogin('phone', '963911111111')).rejects.toMatchObject({ code: 'exists' }); // a sample account's number
    expect(await api.addLogin('phone', '963944000555')).toBe('added');
    p = (await api.getMyProfile())!;
    expect([p.phone, p.phone_verified_at]).toEqual(['963944000555', null]);
    await api.signOut();
    await api.signIn('963944000555', DEMO_PASSWORD);
    expect(await api.currentUserId()).toBe(p.id);
    await expect(api.signIn('963944000555', 'wrong-password')).rejects.toMatchObject({ code: 'invalid_credentials' });
  });
});
