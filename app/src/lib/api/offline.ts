import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Backend } from './backend';
import { AppError } from './types';
import type { Animal, AnimalEvent, HatchBatch, LandPoint, MoneyEntry, PoultryLog } from './types';

/**
 * Offline layer around the real backend, for villages with weak or no signal.
 *
 * - Reads: every successful answer is kept on the phone; with no connection the last copy is shown.
 * - Writes the farmer makes in the field (records, milk, eggs, money, scan points…) are kept in an
 *   outbox and sent in the same order when the connection returns. Each new row gets its id on the
 *   phone, so sending twice never makes two rows.
 * - Until sent, the new rows already appear in the lists.
 * Everything is stored per account and wiped on sign-out.
 */

export type OfflineStatus = { online: boolean; pending: number; failed: { what: string; message: string }[]; syncing: boolean };
type Job = { id: string; method: QueuedMethod; args: unknown[]; at: string; owner: string };

const QUEUED = ['addMoney', 'deleteMoney', 'createAnimal', 'setAnimalIsolated', 'addAnimalEvent', 'savePoultryLog',
  'createHatchBatch', 'updateHatchBatch', 'addLandPoint'] as const;
type QueuedMethod = (typeof QUEUED)[number];
const CREATES: Partial<Record<QueuedMethod, true>> = { addMoney: true, createAnimal: true, addAnimalEvent: true, createHatchBatch: true, addLandPoint: true };
const WHAT: Record<QueuedMethod, string> = {
  addMoney: 'سطر حساب', deleteMoney: 'حذف سطر حساب', createAnimal: 'حيوان جديد', setAnimalIsolated: 'عزل حيوان', addAnimalEvent: 'سجل حيوان',
  savePoultryLog: 'سجل المدجنة', createHatchBatch: 'دفعة تفقيس', updateHatchBatch: 'تحديث دفعة', addLandPoint: 'نقطة أرض',
};
const READS = ['getMyProfile', 'listLands', 'getLand', 'listLandPoints', 'listMyCorners', 'listAnimals', 'getAnimal', 'listAnimalEvents', 'listHouses', 'getHouse',
  'listPoultryLogs', 'listHatchBatches', 'getHatchBatch', 'listRequests', 'getRequest', 'listMessages', 'listBroadcasts', 'listMoney', 'listDiagnoses', 'listQuestions'] as const;

const uuid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
const isNetwork = (e: unknown) => e instanceof AppError && e.code === 'network';

export type Store = Pick<typeof AsyncStorage, 'getItem' | 'setItem' | 'removeItem' | 'getAllKeys' | 'multiRemove'>;

export function withOffline(inner: Backend, store: Store = AsyncStorage) {
  let user: string | null = null;
  let jobs: Job[] = [];
  let loaded = false;
  const status: OfflineStatus = { online: true, pending: 0, failed: [], syncing: false };
  const listeners = new Set<(s: OfflineStatus) => void>();
  const emit = () => { status.pending = jobs.filter((j) => j.owner === user).length; listeners.forEach((l) => l({ ...status })); };
  const setOnline = (v: boolean) => { if (status.online !== v) { status.online = v; emit(); } };

  const OUTBOX = 'baydar-outbox-v1';
  const cacheKey = (method: string, args: unknown[]) => `baydar-cache-v1:${user}:${method}:${JSON.stringify(args)}`;
  const loadJobs = async () => {
    if (loaded) return;
    loaded = true;
    try { jobs = JSON.parse((await store.getItem(OUTBOX)) ?? '[]') as Job[]; } catch { jobs = []; }
    emit();
  };
  const saveJobs = async () => { try { await store.setItem(OUTBOX, JSON.stringify(jobs)); } catch { /* keep in memory */ } emit(); };
  const mine = () => jobs.filter((j) => j.owner === user);

  // ---- what the lists should already show before the outbox is sent
  const overlay = (method: string, args: unknown[], value: unknown): unknown => {
    const pend = mine();
    const created = <T,>(m: QueuedMethod) => pend.filter((j) => j.method === m).map((j) => j.args[0] as Partial<T> & { id: string });
    switch (method) {
      case 'listMoney': {
        const f = (args[0] ?? {}) as { from?: string; to?: string; scope?: string; targetId?: string };
        const gone = new Set(pend.filter((j) => j.method === 'deleteMoney').map((j) => j.args[0] as string));
        const add = (created<MoneyEntry>('addMoney') as MoneyEntry[]).filter((e) => (!f.from || e.occurred_on >= f.from) && (!f.to || e.occurred_on <= f.to) &&
          (!f.scope || e.scope === f.scope) && (!f.targetId || e.land_id === f.targetId || e.house_id === f.targetId || e.animal_id === f.targetId));
        const all: MoneyEntry[] = [...add.map((e) => ({ ...e, owner_id: user!, created_at: e.created_at ?? new Date().toISOString() })), ...((value as MoneyEntry[]) ?? [])];
        return dedupe(all).filter((e) => !gone.has(e.id)).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
      }
      case 'listAnimals': {
        const iso = new Map(pend.filter((j) => j.method === 'setAnimalIsolated').map((j) => [j.args[0] as string, j.args[1] as boolean]));
        const all = dedupe([...created<Animal>('createAnimal').map((a) => ({ isolated: false, owner_id: user!, created_at: new Date().toISOString(), ...a })), ...((value as Animal[]) ?? [])]);
        return all.map((a) => (iso.has(a.id) ? { ...a, isolated: iso.get(a.id)! } : a));
      }
      case 'getAnimal': {
        const id = args[0] as string;
        const a = (value as Animal | null) ?? (created<Animal>('createAnimal').find((x) => x.id === id) as Animal | undefined) ?? null;
        const iso = pend.filter((j) => j.method === 'setAnimalIsolated' && j.args[0] === id).pop();
        return a && iso ? { ...a, isolated: iso.args[1] as boolean } : a;
      }
      case 'listAnimalEvents': {
        const add = created<AnimalEvent>('addAnimalEvent').filter((e) => e.animal_id === args[0]).map((e) => ({ created_by: user, created_at: new Date().toISOString(), ...e }));
        return dedupe([...add, ...((value as AnimalEvent[]) ?? [])]).sort((a, b) => (b.occurred_on ?? '').localeCompare(a.occurred_on ?? ''));
      }
      case 'listPoultryLogs': {
        const add = pend.filter((j) => j.method === 'savePoultryLog' && (j.args[0] as PoultryLog).house_id === args[0]).map((j) => j.args[0] as Partial<PoultryLog> & { log_date: string });
        const byDay = new Map<string, PoultryLog>();
        for (const l of (value as PoultryLog[]) ?? []) byDay.set(l.log_date, l);
        for (const l of add) byDay.set(l.log_date, { ...byDay.get(l.log_date), id: `pending-${l.log_date}`, owner_id: user!, created_at: new Date().toISOString(), ...l } as PoultryLog);
        return [...byDay.values()].sort((a, b) => b.log_date.localeCompare(a.log_date));
      }
      case 'listHatchBatches':
      case 'getHatchBatch': {
        const patch = (b: HatchBatch) => pend.filter((j) => j.method === 'updateHatchBatch' && j.args[0] === b.id).reduce((x, j) => ({ ...x, ...(j.args[1] as object) }), b);
        const add = created<HatchBatch>('createHatchBatch').map((b) => ({ infertile: null, hatched: null, status: 'incubating', owner_id: user!, created_at: new Date().toISOString(), ...b }) as HatchBatch);
        if (method === 'getHatchBatch') {
          const b = (value as HatchBatch | null) ?? add.find((x) => x.id === args[0]) ?? null;
          return b ? patch(b) : null;
        }
        return dedupe([...add, ...((value as HatchBatch[]) ?? [])]).map(patch);
      }
      case 'listLandPoints': {
        const add = pend.filter((j) => j.method === 'addLandPoint' && (j.args[0] as LandPoint).land_id === args[0])
          .map((j) => ({ photo_path: null, photo_url: (j.args[1] as { uri?: string } | null)?.uri ?? null, owner_id: user!, created_at: new Date().toISOString(), ...(j.args[0] as Partial<LandPoint> & { id: string; seq: number }) }));
        return dedupe([...((value as LandPoint[]) ?? []), ...add]).sort((a, b) => a.seq - b.seq);
      }
      default:
        return value;
    }
  };
  const dedupe = <T extends { id: string },>(list: T[]) => { const seen = new Set<string>(); return list.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true))); };

  const read = (method: (typeof READS)[number]) => async (...args: unknown[]) => {
    await loadJobs();
    const fn = (inner[method] as (...a: unknown[]) => Promise<unknown>).bind(inner);
    try {
      const value = await fn(...args);
      setOnline(true);
      void store.setItem(cacheKey(method, args), JSON.stringify(value)).catch(() => {});
      if (mine().length) void sync();
      return overlay(method, args, value);
    } catch (e) {
      if (!isNetwork(e)) throw e;
      setOnline(false);
      const raw = await store.getItem(cacheKey(method, args)).catch(() => null);
      if (raw == null && !mine().length) throw e;
      return overlay(method, args, raw == null ? null : JSON.parse(raw));
    }
  };

  const enqueue = async (method: QueuedMethod, args: unknown[]) => {
    jobs.push({ id: uuid(), method, args, at: new Date().toISOString(), owner: user! });
    await saveJobs();
  };

  const write = (method: QueuedMethod) => async (...args: unknown[]) => {
    await loadJobs();
    const a = [...args];
    if (CREATES[method]) a[0] = { id: uuid(), ...(a[0] as object) }; // the phone names the row, so a resend is harmless
    const fn = (inner[method] as (...x: unknown[]) => Promise<unknown>).bind(inner);
    // Keep the order: while older changes wait, new ones wait behind them.
    if (mine().length) { await enqueue(method, a); void sync(); return optimistic(method, a); }
    try {
      const r = await fn(...a);
      setOnline(true);
      return r;
    } catch (e) {
      if (!isNetwork(e) || !user) throw e;
      setOnline(false);
      await enqueue(method, a);
      return optimistic(method, a);
    }
  };
  const optimistic = (method: QueuedMethod, a: unknown[]) =>
    CREATES[method] ? { owner_id: user, created_by: user, created_at: new Date().toISOString(), isolated: false, photo_path: null, ...(a[0] as object) } : undefined;

  let running: Promise<void> | null = null;
  /** Send the outbox in order. Stops at the first connection failure; a refused change is set aside and reported. */
  const sync = () => {
    if (running) return running;
    running = (async () => {
      await loadJobs();
      if (!mine().length) return;
      status.syncing = true; emit();
      try {
        for (const job of mine()) {
          const fn = (inner[job.method] as (...x: unknown[]) => Promise<unknown>).bind(inner);
          try {
            await fn(...job.args);
          } catch (e) {
            if (isNetwork(e)) { setOnline(false); break; }
            const already = CREATES[job.method] && e instanceof AppError && e.code === 'duplicate'; // sent before, answer lost
            if (!already) status.failed.push({ what: WHAT[job.method], message: e instanceof AppError ? e.userMessage : 'خطأ غير متوقع' });
          }
          jobs = jobs.filter((j) => j.id !== job.id);
          await saveJobs();
          setOnline(true);
        }
      } finally {
        status.syncing = false; emit();
      }
    })().finally(() => { running = null; });
    return running;
  };

  const wipe = async (u = user) => {
    jobs = jobs.filter((j) => j.owner !== u);
    await saveJobs();
    try {
      const keys = (await store.getAllKeys()).filter((k) => k.startsWith(`baydar-cache-v1:${u}:`));
      if (keys.length) await store.multiRemove(keys);
    } catch { /* nothing cached */ }
    status.failed = [];
  };

  const backend: Backend = { ...inner };
  for (const m of READS) (backend as unknown as Record<string, unknown>)[m] = read(m);
  for (const m of QUEUED) (backend as unknown as Record<string, unknown>)[m] = write(m);
  backend.currentUserId = async () => {
    const id = await inner.currentUserId();
    user = id;
    emit();
    return id;
  };
  backend.onAuthChange = (cb) => inner.onAuthChange((id) => { user = id; emit(); cb(id); });
  backend.signOut = async (opts) => {
    const u = user; // the sign-out below clears `user` through onAuthChange
    // Signing out everywhere needs the server: do it first, so a failure leaves this phone signed in and its outbox intact.
    if (opts?.everywhere) await inner.signOut(opts);
    await wipe(u);
    if (!opts?.everywhere) await inner.signOut();
    user = null; emit();
  };
  backend.deleteAccount = async () => { const u = user; await inner.deleteAccount(); await wipe(u); user = null; emit(); };

  return {
    backend,
    offline: {
      status: () => ({ ...status, pending: mine().length }),
      subscribe(cb: (s: OfflineStatus) => void) { listeners.add(cb); cb({ ...status, pending: mine().length }); return () => { listeners.delete(cb); }; },
      sync,
      clearFailed() { status.failed = []; emit(); },
    },
  };
}
