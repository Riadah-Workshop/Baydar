import { CROPS, MONTHS, seasonIndex, taskFor } from './crops';
import { HOLSTEIN, SPECIES, VACCINES } from './livestock';
import { HATCH_STAGES, INCUBATION, LAYER_VACCINES } from './poultry';

/** Short spoken lessons built from Baydar's own guidance, read aloud on the phone (free, works offline). */
export type Lesson = { id: string; group: 'crops' | 'livestock' | 'poultry'; title: string; text: string; source?: string };

const list = (xs: number[]) => [...new Set(xs)].map((i) => MONTHS[i]).join(' و');

export function buildLessons(p: { farms?: boolean; raises_livestock?: boolean; keeps_poultry?: boolean }, now = new Date()): Lesson[] {
  const month = seasonIndex(now);
  const out: Lesson[] = [];
  if (p.farms) {
    for (const c of CROPS) {
      const t = taskFor(c, month);
      out.push({
        id: `crop-${c.code}`, group: 'crops', title: c.name, source: c.source,
        text: `${c.name}. ${c.kind === 'tree' ? 'يُغرس' : 'يُزرع'} في ${list(c.sow)}، ويُحصد في ${list(c.harvest)}. ${c.note} ` +
          `في ${MONTHS[month]}: ${t.title}. ${t.text}`,
      });
    }
  }
  if (p.raises_livestock) {
    for (const s of SPECIES) {
      const plan = VACCINES[s.id];
      if (!plan?.length) continue;
      out.push({
        id: `vacc-${s.id}`, group: 'livestock', title: `لقاحات ${s.name}`,
        text: `لقاحات ${s.name} في السنة. ` + plan.map((v) => `${v.name}: ${v.note}.`).join(' ') + ' راجع الطبيب البيطري في منطقتك للمواعيد الدقيقة.',
      });
    }
    out.push({
      id: 'holstein', group: 'livestock', title: 'الأبقار الهولندية', source: HOLSTEIN.source,
      text: `${HOLSTEIN.name}. ` + HOLSTEIN.facts.map((f) => `${f.k}: ${f.v}`).join(' ') + ' التغذية: ' + HOLSTEIN.feeding.join(' ') + ' الصحة: ' + HOLSTEIN.health.join(' '),
    });
  }
  if (p.keeps_poultry) {
    out.push({
      id: 'hatch', group: 'poultry', title: 'مراحل التفقيس',
      text: `التفقيس يستمر واحداً وعشرين يوماً. الحرارة ${INCUBATION.setterTemp} والرطوبة ${INCUBATION.setterRh}. ` +
        HATCH_STAGES.map((s) => `اليوم ${s.day}: ${s.title}. ${s.text}`).join(' '),
    });
    out.push({
      id: 'layer-vacc', group: 'poultry', title: 'برنامج تحصين البياض',
      text: 'برنامج تحصين الدجاج البياض. ' + LAYER_VACCINES.map((v) => `${v.age}: ${v.name}.`).join(' ') + ' عدّله مع الطبيب البيطري حسب منطقتك.',
    });
  }
  return out;
}

export const GROUP_LABEL: Record<Lesson['group'], string> = { crops: 'الزراعة', livestock: 'المواشي', poultry: 'الدواجن' };
