import { describe, expect, it } from 'vitest';
import type { Backend } from '../../src/lib/api/backend';
import { withOffline, type Store } from '../../src/lib/api/offline';
import { AppError, type MoneyEntry, type MoneyInput } from '../../src/lib/api/types';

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

/** A pretend server: `up` switches the connection; rows keep their ids so duplicates can be detected. */
function fakeServer() {
  const s = { up: true, money: [] as MoneyEntry[], animals: [] as { id: string; tag: string }[], calls: [] as string[], refuse: false };
  const net = () => { if (!s.up) throw new AppError('تعذّر الاتصال. تأكد من الإنترنت.', 'network'); };
  const backend = {
    mode: 'supabase',
    currentUserId: async () => 'u1',
    onAuthChange: () => () => {},
    signOut: async () => {},
    deleteAccount: async () => {},
    listMoney: async () => { net(); return [...s.money]; },
    addMoney: async (input: MoneyInput & { id: string }) => {
      net(); s.calls.push('addMoney');
      if (s.refuse) throw new AppError('بعض القيم غير صحيحة. راجع الحقول.', 'invalid');
      if (s.money.some((m) => m.id === input.id)) throw new AppError('dup', 'duplicate');
      const row = { ...input, owner_id: 'u1', created_at: 'now' } as MoneyEntry; s.money.push(row); return row;
    },
    deleteMoney: async (id: string) => { net(); s.money = s.money.filter((m) => m.id !== id); },
    createAnimal: async (input: { id: string; tag: string }) => { net(); s.calls.push(`animal:${input.tag}`); s.animals.push(input); return input; },
    addAnimalEvent: async (input: { id: string; animal_id: string }) => {
      net(); s.calls.push('event');
      if (!s.animals.some((a) => a.id === input.animal_id)) throw new AppError('no animal', 'forbidden');
      return input;
    },
    listAnimals: async () => { net(); return [...s.animals]; },
  } as unknown as Backend;
  return { s, backend };
}
const line = (p: Partial<MoneyInput> = {}): MoneyInput => ({ kind: 'cost', amount: 1000, currency: 'SYP', category: 'feed', scope: 'herd', land_id: null,
  animal_id: null, house_id: null, quantity: null, unit: null, occurred_on: '2026-12-14', note: null, ...p });

describe('offline layer', () => {
  it('shows the last saved copy when the connection drops', async () => {
    const { s, backend } = fakeServer();
    const store = memStore();
    const { backend: api, offline } = withOffline(backend, store);
    await api.currentUserId();
    await api.addMoney(line({ note: 'علف' }));
    expect((await api.listMoney({})).length).toBe(1);
    s.up = false;
    const cached = await api.listMoney({});
    expect(cached.map((m) => m.note)).toEqual(['علف']);
    expect(offline.status().online).toBe(false);
    await expect(api.listAnimals()).rejects.toThrow(); // never loaded before: nothing to show
  });

  it('keeps field records while offline, shows them at once, and sends them once', async () => {
    const { s, backend } = fakeServer();
    const store = memStore();
    const { backend: api, offline } = withOffline(backend, store);
    await api.currentUserId();
    s.up = false;
    const saved = await api.addMoney(line({ note: 'دواء' }));
    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(offline.status().pending).toBe(1);
    expect((await api.listMoney({})).map((m) => m.note)).toEqual(['دواء']); // visible before sending
    expect(JSON.parse(store.data.get('baydar-outbox-v1')!)).toHaveLength(1); // survives closing the app

    s.up = true;
    await offline.sync();
    await offline.sync();
    expect(s.money.map((m) => m.id)).toEqual([saved.id]); // same id, sent once
    expect(offline.status().pending).toBe(0);
  });

  it('a lost answer is not sent twice', async () => {
    const { s, backend } = fakeServer();
    const { backend: api, offline } = withOffline(backend, memStore());
    await api.currentUserId();
    s.up = false;
    const saved = await api.addMoney(line());
    s.up = true;
    s.money.push({ ...(line() as MoneyEntry), id: saved.id }); // it reached the server, the reply did not reach us
    await offline.sync();
    expect(s.money).toHaveLength(1);
    expect(offline.status().failed).toHaveLength(0);
  });

  it('sends in order, so an event waits for its new animal', async () => {
    const { s, backend } = fakeServer();
    const { backend: api, offline } = withOffline(backend, memStore());
    await api.currentUserId();
    s.up = false;
    const a = await api.createAnimal({ tag: 'B-9' } as never);
    s.up = true; // signal back, but the outbox is not empty: the event must queue behind the animal
    await api.addAnimalEvent({ animal_id: a.id, kind: 'milk', title: '20 كغ' } as never);
    await offline.sync();
    expect(s.calls).toEqual(['animal:B-9', 'event']);
    expect(offline.status().failed).toHaveLength(0);
  });

  it('reports a change the server refuses instead of retrying forever', async () => {
    const { s, backend } = fakeServer();
    const { backend: api, offline } = withOffline(backend, memStore());
    await api.currentUserId();
    s.up = false;
    await api.addMoney(line());
    s.up = true; s.refuse = true;
    await offline.sync();
    expect(offline.status().pending).toBe(0);
    expect(offline.status().failed[0].what).toBe('سطر حساب');
  });

  it('sign-out wipes this account\'s saved copies and outbox', async () => {
    const { s, backend } = fakeServer();
    const store = memStore();
    const { backend: api } = withOffline(backend, store);
    await api.currentUserId();
    await api.listMoney({});
    s.up = false;
    await api.addMoney(line());
    await api.signOut();
    expect([...store.data.keys()].filter((k) => k.startsWith('baydar-cache'))).toEqual([]);
    expect(JSON.parse(store.data.get('baydar-outbox-v1')!)).toEqual([]);
  });
});
