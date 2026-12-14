import AsyncStorage from '@react-native-async-storage/async-storage';
import { describe, expect, it } from 'vitest';
import type { AuthListener, Backend } from '../../src/lib/api/backend';
import { createDemoBackend, DEMO_PASSWORD } from '../../src/lib/api/demoBackend';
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

describe('sign-in before the code was entered', () => {
  it('says the account is not confirmed yet, so the app can send a new code', async () => {
    await (AsyncStorage as unknown as { clear: () => Promise<void> }).clear();
    const api = createDemoBackend();
    await api.signUp('new@baydar.tech', DEMO_PASSWORD, { country: 'SY', full_name: 'جديد', governorate: 'حمص', role: 'member', farms: true, raises_livestock: false, keeps_poultry: false });
    await expect(api.signIn('new@baydar.tech', DEMO_PASSWORD)).rejects.toMatchObject({ code: 'not_confirmed' });
    await expect(api.signIn('new@baydar.tech', 'wrong-password')).rejects.toMatchObject({ code: 'invalid_credentials' });
  });
});
