import { MONTHS, recommend, seasonIndex, taskFor } from '../content/crops';
import { VACCINES, speciesInfo } from '../content/livestock';
import { HATCH_STAGES } from '../content/poultry';
import type { Animal, AnimalEvent, HatchBatch, Land, PoultryHouse } from './api/types';

/**
 * Reminders are worked out on the phone from the farmer's own records, so they
 * work without internet. Notifications are scheduled locally (no server, no cost);
 * the website shows the same list on the home screen.
 */
export type ReminderKind = 'vaccine' | 'due' | 'withdrawal' | 'heat' | 'breeding' | 'hatch' | 'poultry_log' | 'crop' | 'custom';

export type Reminder = {
  id: string; // stable, so rescheduling replaces rather than duplicates
  at: Date;
  title: string;
  body: string;
  kind: ReminderKind;
  route?: string;
  daily?: boolean; // repeats every day at the same time
};

export type CustomReminder = { id: string; title: string; date: string; time: string; repeat: 'none' | 'weekly' | 'monthly' };

export type ReminderSettings = {
  off: Partial<Record<ReminderKind, boolean>>; // a kind is on unless switched off
  morning: string; // 'HH:MM' for date reminders
  evening: string; // 'HH:MM' for the daily poultry record
};
export const DEFAULT_SETTINGS: ReminderSettings = { off: {}, morning: '08:00', evening: '19:00' };

export const KIND_LABEL: Record<ReminderKind, string> = {
  vaccine: 'لقاحات الشهر للقطيع',
  due: 'مواعيد الجرعات والعلاج',
  withdrawal: 'انتهاء فترة السحب (الحليب واللحم)',
  heat: 'موعد الشبق المتوقع',
  breeding: 'موعد التلقيح بعد الولادة',
  hatch: 'مراحل الفقاسة (الفحص والنقل والفقس)',
  poultry_log: 'تسجيل إنتاج المدجنة كل مساء',
  crop: 'مهام الأرض أول كل شهر',
  custom: 'تذكيراتي الخاصة',
};

export type ReminderInput = {
  lands?: Land[];
  animals?: Animal[];
  events?: AnimalEvent[];
  houses?: PoultryHouse[];
  batches?: HatchBatch[];
  custom?: CustomReminder[];
};

const DAY = 864e5;
const HEAT_CYCLE: Partial<Record<Animal['species'], number>> = { cattle: 21, sheep: 17, goat: 21, horse: 21, camel: 28 };
const BREEDING_AFTER_BIRTH: Partial<Record<Animal['species'], number>> = { cattle: 50, sheep: 45, goat: 45 };

const hm = (s: string) => { const [h, m] = s.split(':').map(Number); return [Number.isFinite(h) ? h : 8, Number.isFinite(m) ? m : 0]; };
/** Local date-time from 'YYYY-MM-DD' and 'HH:MM'. */
export function at(date: string, time: string) {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, m] = hm(time);
  return new Date(y, mo - 1, d, h, m, 0, 0);
}
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plusDays = (date: string, n: number) => ymd(new Date(at(date, '12:00').getTime() + n * DAY));
const firstOfMonth = (now: Date, ahead: number) => ymd(new Date(now.getFullYear(), now.getMonth() + ahead, 1));
const name = (a: Animal) => a.tag || speciesInfo(a.species).name;

/** Every reminder from now on, soonest first. `horizonDays` limits how far ahead. */
export function buildReminders(input: ReminderInput, settings: ReminderSettings = DEFAULT_SETTINGS, now = new Date(), horizonDays = 120): Reminder[] {
  const out: Reminder[] = [];
  const on = (k: ReminderKind) => !settings.off[k];
  const until = now.getTime() + horizonDays * DAY;
  const push = (r: Reminder) => { if (r.daily || (r.at.getTime() > now.getTime() && r.at.getTime() <= until)) out.push(r); };
  const animals = input.animals ?? [];
  const byAnimal = new Map<string, (AnimalEvent & { occurred_on: string })[]>();
  for (const e0 of input.events ?? []) {
    const e = { ...e0, occurred_on: e0.occurred_on ?? e0.created_at.slice(0, 10) };
    byAnimal.set(e.animal_id, [...(byAnimal.get(e.animal_id) ?? []), e]);
  }

  // Vaccines of the coming months, on the 1st at the morning time.
  if (on('vaccine') && animals.length) {
    const species = [...new Set(animals.map((a) => a.species))];
    for (let ahead = 1; ahead <= 3; ahead++) {
      const date = firstOfMonth(now, ahead);
      const idx = seasonIndex(at(date, '12:00'));
      const due = species.flatMap((s) => (VACCINES[s] ?? []).filter((v) => v.months.includes(idx)).map((v) => `${speciesInfo(s).name}: ${v.name}`));
      if (due.length) push({ id: `vaccine-${date}`, at: at(date, settings.morning), kind: 'vaccine', route: '/herd',
        title: `لقاحات ${MONTHS[idx]}`, body: due.slice(0, 4).join(' · ') + (due.length > 4 ? ` و${due.length - 4} غيرها` : '') });
    }
  }

  for (const a of animals) {
    const evs = (byAnimal.get(a.id) ?? []).slice().sort((x, y) => x.occurred_on.localeCompare(y.occurred_on));
    for (const e of evs) {
      if (on('due') && e.due_on) push({ id: `due-${e.id}`, at: at(e.due_on, settings.morning), kind: 'due', route: `/herd/${a.id}`,
        title: `موعد ${e.kind === 'vaccination' ? 'الجرعة التالية' : 'المتابعة'}: ${name(a)}`, body: e.title });
      if (on('withdrawal') && e.kind === 'treatment' && e.withdrawal_days) push({ id: `wd-${e.id}`, at: at(plusDays(e.occurred_on, e.withdrawal_days), settings.morning),
        kind: 'withdrawal', route: `/herd/${a.id}`, title: `انتهت فترة السحب: ${name(a)}`, body: `بعد علاج «${e.title}» يمكنك من اليوم بيع الحليب واللحم.` });
    }
    const lastHeat = [...evs].reverse().find((e) => e.kind === 'heat');
    const lastBirth = [...evs].reverse().find((e) => e.kind === 'birth');
    const cycle = HEAT_CYCLE[a.species];
    // Expected next heat, the day before, unless a birth came after it.
    if (on('heat') && cycle && lastHeat && (!lastBirth || lastBirth.occurred_on < lastHeat.occurred_on)) {
      let next = plusDays(lastHeat.occurred_on, cycle);
      while (at(next, settings.morning).getTime() - DAY <= now.getTime()) next = plusDays(next, cycle);
      push({ id: `heat-${a.id}-${next}`, at: at(plusDays(next, -1), settings.morning), kind: 'heat', route: `/herd/${a.id}`,
        title: `راقب الشبق غداً: ${name(a)}`, body: `آخر شبق سُجّل في ${lastHeat.occurred_on}. إن ظهر ولم تلقّحها، سجّله في سجلها.` });
    }
    const wait = BREEDING_AFTER_BIRTH[a.species];
    if (on('breeding') && wait && lastBirth && a.sex !== 'male') push({ id: `breed-${lastBirth.id}`, at: at(plusDays(lastBirth.occurred_on, wait), settings.morning),
      kind: 'breeding', route: `/herd/${a.id}`, title: `بدأ موعد التلقيح: ${name(a)}`, body: `مرّ ${wait} يوماً على الولادة. راقب الشبق وجهّز التلقيح.` });
  }

  // Hatchery: candling, move to hatcher, hatch day.
  if (on('hatch')) for (const b of input.batches ?? []) {
    if (b.status !== 'incubating') continue;
    for (const s of HATCH_STAGES.filter((x) => x.day > 0)) push({ id: `hatch-${b.id}-${s.day}`, at: at(plusDays(b.set_on, s.day), settings.morning),
      kind: 'hatch', route: `/poultry/batch/${b.id}`, title: `${b.name}: ${s.title} (اليوم ${s.day})`, body: s.text });
  }

  // Daily poultry record, every evening.
  if (on('poultry_log') && (input.houses ?? []).length) {
    const today = ymd(now);
    const t = at(today, settings.evening);
    push({ id: 'poultry-log', at: t.getTime() > now.getTime() ? t : at(plusDays(today, 1), settings.evening), kind: 'poultry_log', route: '/poultry', daily: true,
      title: 'سجّل إنتاج اليوم', body: 'البيض والمكسور والنافق والعلف والماء: دقيقة واحدة تكشف المرض مبكراً.' });
  }

  // Field tasks on the 1st of each coming month, for the best crop of each field.
  if (on('crop')) for (const l of input.lands ?? []) {
    const top = recommend(l)[0];
    if (!top) continue;
    for (let ahead = 1; ahead <= 2; ahead++) {
      const date = firstOfMonth(now, ahead);
      const idx = seasonIndex(at(date, '12:00'));
      const task = taskFor(top.crop, idx);
      push({ id: `crop-${l.id}-${date}`, at: at(date, settings.morning), kind: 'crop', route: `/land/${l.id}`,
        title: `${l.name} في ${MONTHS[idx]}`, body: `${top.crop.name}: ${task.title}` });
    }
  }

  // The farmer's own reminders (irrigation, payments, market day…).
  if (on('custom')) for (const c of input.custom ?? []) {
    let d = c.date;
    if (c.repeat !== 'none') {
      let guard = 0;
      while (at(d, c.time).getTime() <= now.getTime() && guard++ < 600) {
        d = c.repeat === 'weekly' ? plusDays(d, 7) : ymd(new Date(at(d, '12:00').getFullYear(), at(d, '12:00').getMonth() + 1, at(c.date, '12:00').getDate()));
      }
    }
    push({ id: `custom-${c.id}-${d}`, at: at(d, c.time), kind: 'custom', title: c.title, body: c.repeat === 'weekly' ? 'كل أسبوع' : c.repeat === 'monthly' ? 'كل شهر' : 'تذكير' });
  }

  return out.sort((x, y) => x.at.getTime() - y.at.getTime());
}

/** «اليوم 08:00»، «غداً 19:00»، «الخميس 08:00»، «2027-01-01 08:00». */
export function whenLabel(d: Date, now = new Date()) {
  const t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const days = Math.round((at(ymd(d), '12:00').getTime() - at(ymd(now), '12:00').getTime()) / DAY);
  if (days === 0) return `اليوم ${t}`;
  if (days === 1) return `غداً ${t}`;
  if (days > 1 && days < 7) return `${['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][d.getDay()]} ${t}`;
  return `${ymd(d)} ${t}`;
}
