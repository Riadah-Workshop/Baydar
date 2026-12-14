import { Platform } from 'react-native';
import { api, type Profile } from './api';
import { canNotify, loadCustom, loadSettings, permission, pushToken, syncReminders } from './notify';
import { buildReminders, type Reminder, type ReminderInput } from './reminders';
import { useLoad } from './useLoad';

/** Gather the farmer's records the reminders are built from (herd capped at 100 animals). */
export async function reminderInput(p: Profile): Promise<ReminderInput> {
  const [lands, animals, houses, batches, custom] = await Promise.all([
    p.farms ? api.listLands() : Promise.resolve([]),
    p.raises_livestock ? api.listAnimals() : Promise.resolve([]),
    p.keeps_poultry ? api.listHouses() : Promise.resolve([]),
    p.keeps_poultry ? api.listHatchBatches() : Promise.resolve([]),
    loadCustom(),
  ]);
  const events = (await Promise.all(animals.slice(0, 100).map((a) => api.listAnimalEvents(a.id).catch(() => [])))).flat();
  return { lands, animals, events, houses, batches, custom };
}

let lastToken: string | null = null;
/** Register this phone for server alerts (frost) once per app run. */
async function registerPhone() {
  if (api.mode !== 'supabase' || !canNotify) return;
  const token = await pushToken();
  if (!token || token === lastToken) return;
  try { await api.registerPushToken(token, Platform.OS === 'ios' ? 'ios' : 'android'); lastToken = token; } catch { /* try again next time */ }
}

/** Upcoming reminders; on phones it also reschedules the notifications whenever the screen opens. */
export function useReminders(profile: Profile | null, sync = true) {
  const { data, reload } = useLoad(async () => {
    const member = profile && profile.role === 'member' ? profile : null;
    const [input, settings] = await Promise.all([member ? reminderInput(member) : Promise.resolve(null), loadSettings()]);
    const list: Reminder[] = input ? buildReminders(input, settings) : [];
    const perm = await permission();
    if (sync && perm === 'granted' && input) { await syncReminders(list); await registerPhone(); }
    return { list, perm };
  }, [profile?.id, profile?.role, profile?.farms, profile?.raises_livestock, profile?.keeps_poultry, sync]);
  return { list: data?.list ?? null, perm: data?.perm ?? 'undetermined', refresh: reload };
}
