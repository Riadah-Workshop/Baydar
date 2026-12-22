import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Icon3D } from '../../../components/Icon3D';
import { QrCode } from '../../../components/QrCode';
import { animalLink } from '../../../lib/animalLink';
import { idMethodName } from '../../../content/animalGuide';
import { breedInfo } from '../../../content/breeds';
import { Badge, Banner, Button, Card, Chip, Confidence, Divider, Explain, Field, H1, H2, Loading, P, Row, Screen } from '../../../components/ui';
import { MONTHS, seasonIndex } from '../../../content/crops';
import { HOLSTEIN, VACCINES, ageLabel, expectedMilk, isHolstein, milkAdvice, speciesInfo } from '../../../content/livestock';
import { parseNumber, toLatinDigits } from '../../../lib/phone';
import { colors } from '../../../lib/theme';
import { api, type AnimalEvent, type AnimalEventKind } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { confirmAsync } from '../../../lib/confirm';
import { errorText, useLoad } from '../../../lib/useLoad';

const KIND: Record<AnimalEventKind, string> = { vaccination: 'لقاح', treatment: 'علاج', birth: 'ولادة', weight: 'وزن', heat: 'شبق', milk: 'حليب', note: 'ملاحظة' };

export default function AnimalDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const { data, loading, error, reload } = useLoad(async () => {
    const a = await api.getAnimal(id!);
    return a ? { a, events: await api.listAnimalEvents(a.id) } : null;
  }, [id]);
  const [kind, setKind] = useState<AnimalEventKind>('vaccination');
  const [title, setTitle] = useState('');
  const [nextIn, setNextIn] = useState<number | null>(null); // days until the next dose or check
  const [wd, setWd] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [milk, setMilk] = useState('');
  useFocusEffect(useCallback(() => { reload(); }, [reload])); // back from editing
  // editing one record in place (only records you wrote yourself)
  const [editing, setEditing] = useState<AnimalEvent | null>(null);
  const [eTitle, setETitle] = useState('');
  const [eDate, setEDate] = useState('');
  const [eDue, setEDue] = useState('');
  const startEdit = (e: AnimalEvent) => { setEditing(e); setETitle(e.title); setEDate(e.occurred_on ?? ''); setEDue(e.due_on ?? ''); setErr(null); };
  const saveEdit = async () => {
    if (!editing) return;
    const d = toLatinDigits(eDate.trim()), due = toLatinDigits(eDue.trim());
    const ok = (x: string) => !x || (/^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x)));
    if (!eTitle.trim()) { setErr('اكتب ما حدث.'); return; }
    if (!ok(d) || !ok(due)) { setErr('اكتب التاريخ هكذا: 2026-12-15'); return; }
    try {
      await api.updateAnimalEvent(editing.id, { title: eTitle.trim().slice(0, 120), occurred_on: d || null, due_on: due || null });
      setEditing(null); await reload();
    } catch (x) { setErr(errorText(x)); }
  };
  const removeEvent = async (e: AnimalEvent) => {
    if (!(await confirmAsync('حذف من السجل', e.title, 'احذف'))) return;
    try { await api.deleteAnimalEvent(e.id); await reload(); } catch (x) { setErr(errorText(x)); }
  };
  const [showFacts, setShowFacts] = useState(false);
  const [now] = useState(() => Date.now());
  const month = seasonIndex();

  if (loading && !data) return <Screen><Loading /></Screen>;
  if (!data) return <Screen><Banner tone="bad" text={error ?? 'السجل غير موجود.'} /></Screen>;
  const { a, events } = data;
  const mine = a.owner_id === userId;
  const info = speciesInfo(a.species);
  const plan = VACCINES[a.species] ?? [];
  const dairy = a.species === 'cattle' && isHolstein(a.breed);
  const milkEvents = events.filter((e) => e.kind === 'milk' && e.details).slice(0, 7);
  const milkAvg = milkEvents.length ? milkEvents.reduce((s, e) => s + Number(e.details), 0) / milkEvents.length : null;
  const lastBirth = events.find((e) => e.kind === 'birth');
  const dim = lastBirth ? Math.floor((now - Date.parse((lastBirth.occurred_on ?? lastBirth.created_at.slice(0, 10)) + 'T00:00:00')) / 864e5) : null;
  const milkTip = milkAvg != null ? milkAdvice(milkAvg, dim) : null;
  const addMilk = async () => {
    const kg = parseNumber(milk) ?? NaN;
    if (!Number.isFinite(kg) || kg <= 0 || kg > 80) { setErr('اكتب كمية الحليب بالكيلو، بين 0 و80.'); return; }
    setBusy(true); setErr(null);
    try {
      await api.addAnimalEvent({ animal_id: a.id, kind: 'milk', title: `${kg} كغ`, details: String(kg), withdrawal_days: null, occurred_on: new Date().toISOString().slice(0, 10), due_on: null });
      setMilk(''); await reload();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };

  const addEvent = async () => {
    if (!title.trim()) { setErr('اكتب ما حدث، مثل اسم اللقاح.'); return; }
    setBusy(true); setErr(null);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const due = nextIn ? new Date(Date.now() + nextIn * 864e5).toISOString().slice(0, 10) : null;
      const w = kind === 'treatment' && wd ? parseInt(toLatinDigits(wd), 10) : NaN;
      await api.addAnimalEvent({ animal_id: a.id, kind, title: title.trim(), details: null, withdrawal_days: Number.isFinite(w) && w > 0 && w <= 365 ? w : null, occurred_on: today, due_on: due });
      setTitle(''); setNextIn(null); setWd(''); await reload();
    } catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  };
  const toggleIsolate = async () => {
    try { await api.setAnimalIsolated(a.id, !a.isolated); await reload(); } catch (e) { setErr(errorText(e)); }
  };
  const del = async () => {
    if (!(await confirmAsync('حذف السجل', 'سيُحذف الحيوان وكل سجلاته.', 'احذف'))) return;
    try { await api.deleteAnimal(a.id); router.back(); } catch (e) { setErr(errorText(e)); }
  };

  return (
    <Screen>
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <Row><Icon3D name={info.icon} size={64} /><View style={{ flex: 1 }}><H1>{a.tag}</H1><P small>{info.name}{a.breed ? ` · ${a.breed}` : ''}</P></View></Row>
      {err ? <Banner tone="bad" text={err} /> : null}
      {mine ? <Button title="✎ تعديل بيانات الحيوان" variant="secondary" onPress={() => router.push({ pathname: '/herd/new', params: { id: a.id } })} /> : null}
      {a.isolated ? <Banner text="معزول عن القطيع: راقبه يومياً واستخدم أدوات منفصلة." /> : null}
      {a.notes ? <P small muted>{a.notes}</P> : null}
      <Card>
        <P>العمر: {ageLabel(a.age_estimate_months)}{a.head_count > 1 ? ` · ${a.head_count} رأس` : ''}</P>
        {info.gestationDays ? <P small muted>مدة الحمل نحو {info.gestationDays} يوماً</P> : null}
        {info.incubationDays ? <P small muted>مدة التفريخ {info.incubationDays} يوماً</P> : null}
        {breedInfo(a.species, a.breed) ? <P small muted>السلالة: {breedInfo(a.species, a.breed)!.purpose} · {breedInfo(a.species, a.breed)!.note}</P> : null}
        <Button title="📘 دليل التربية: التغذية الرخيصة والوقاية والإنتاج" variant="ghost" onPress={() => router.push({ pathname: '/guide/animals', params: { species: a.species } })} />
      </Card>
      <Card>
        <Row>
          <QrCode value={animalLink(a.id)} size={104} />
          <View style={{ flex: 1, gap: 4 }}>
            <H2>الوسم</H2>
            <P small>{idMethodName(a.id_method ?? 'ear_tag')}{a.tag_color ? ` · ${a.tag_color}` : ''}</P>
            {a.eid ? <P small>الرقم الإلكتروني: {a.eid}</P> : null}
            <Explain title="ما فائدة هذا الرمز؟"><P small>اطبع هذا الرمز والصقه على القلادة أو بطاقة الحظيرة: مسحه بالكاميرا يفتح هذا السجل.</P></Explain>
          </View>
        </Row>
        <Button title="🖨 اطبع ملصق هذا الحيوان" variant="secondary" onPress={() => router.push({ pathname: '/herd/labels', params: { ids: a.id } })} />
      </Card>

      {dairy ? (
        <Card>
          <H2>حليب هذه البقرة</H2>
          {milkTip ? <Banner tone={milkTip.level === 'warn' ? 'warn' : 'good'} text={milkTip.text} /> : <Explain title="كيف نقارن الحليب؟"><P small>سجّل حليب كل يوم لنقارنه بالمتوقع لبقرة هولندية في مثل مرحلتها.</P></Explain>}
          {milkEvents.length ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 90 }} accessibilityLabel={`آخر ${milkEvents.length} أيام من الحليب`}>
              {[...milkEvents].reverse().map((e) => {
                const kg = Number(e.details);
                const exp = dim != null ? expectedMilk(dim) : null;
                return (
                  <View key={e.id} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                    <Text style={{ fontSize: 11, color: colors.inkSoft }}>{kg}</Text>
                    <View style={{ width: '100%', height: Math.max(4, (kg / 40) * 64), borderRadius: 4, backgroundColor: exp && kg < exp * 0.8 ? colors.wheat : colors.greenMid }} />
                  </View>
                );
              })}
            </View>
          ) : null}
          {mine ? (
            <Row>
              <View style={{ flex: 1 }}><Field label="حليب اليوم (كغ)" value={milk} onChangeText={setMilk} keyboardType="decimal-pad" placeholder="مثال: 24" /></View>
            </Row>
          ) : null}
          {mine ? <Button title="سجّل الحليب" variant="secondary" onPress={addMilk} loading={busy} /> : null}
          <Button title={showFacts ? 'إخفاء دليل الأبقار الهولندية' : 'دليل الأبقار الهولندية: التغذية والتلقيح والصحة'} variant="ghost" onPress={() => setShowFacts(!showFacts)} />
          {showFacts ? (
            <View style={{ gap: 8 }}>
              {HOLSTEIN.facts.map((f) => <P key={f.k} small><Text style={{ fontWeight: '700' }}>{f.k}: </Text>{f.v}</P>)}
              <H2>التغذية</H2>
              {HOLSTEIN.feeding.map((x) => <P key={x} small>• {x}</P>)}
              <H2>الصحة</H2>
              {HOLSTEIN.health.map((x) => <P key={x} small>• {x}</P>)}
              <Confidence value={HOLSTEIN.confidence} source={HOLSTEIN.source} />
            </View>
          ) : null}
        </Card>
      ) : null}

      {plan.length ? (
        <Card>
          <H2>جدول اللقاحات المقترح</H2>
          {plan.map((v) => (
            <Row key={v.name}>
              <View style={{ flex: 1 }}><P small>{v.name}</P><P small muted>{v.note}</P></View>
              {v.months.length === 0 ? <Badge label="حسب العمر" /> : v.months.includes(month) ? <Badge tone="warn" label={`موعده ${MONTHS[month]}`} /> : null}
            </Row>
          ))}
          <P small muted>من برنامج التحصين في سوريا. نوع اللقاح وجرعته يحددهما الطبيب البيطري دائماً.</P>
        </Card>
      ) : <Banner text="جدول لقاحات هذا النوع قيد المراجعة مع الأطباء البيطريين. استشر طبيبك." />}

      <Card>
        <H2>السجل</H2>
        {events.length === 0 ? <P small muted>لا سجلات بعد.</P> : events.map((e) => (
          <View key={e.id} style={{ gap: 2 }}>
            {editing?.id === e.id ? (
              <View style={{ gap: 6 }}>
                <Field label="ما حدث" value={eTitle} onChangeText={setETitle} maxLength={120} />
                <Field label="التاريخ" value={eDate} onChangeText={setEDate} placeholder="2026-12-15" textAlign="left" />
                <Field label="الموعد التالي (اختياري)" value={eDue} onChangeText={setEDue} placeholder="2027-01-15" textAlign="left" />
                <Row><Button title="احفظ" onPress={saveEdit} /><Button title="إلغاء" variant="ghost" onPress={() => setEditing(null)} /></Row>
              </View>
            ) : (
              <>
                <Row><Badge label={KIND[e.kind]} /><P small style={{ flex: 1 }}>{e.title}</P></Row>
                <P small muted>{e.occurred_on ?? e.created_at.slice(0, 10)}{e.due_on ? ` · الموعد التالي ${e.due_on}` : ''}{e.withdrawal_days ? ` · فترة سحب ${e.withdrawal_days} يوم: لا يُباع الحليب أو اللحم خلالها` : ''}</P>
                {e.created_by === userId ? (
                  <Row>
                    <Button title="تعديل" variant="ghost" onPress={() => startEdit(e)} />
                    <Button title="حذف" variant="ghost" onPress={() => removeEvent(e)} />
                  </Row>
                ) : null}
              </>
            )}
            <Divider />
          </View>
        ))}
        {mine ? (
          <View style={{ gap: 8, marginTop: 6 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {(Object.keys(KIND) as AnimalEventKind[]).filter((k) => k !== 'milk').map((k) => <Chip key={k} label={KIND[k]} selected={kind === k} onPress={() => setKind(k)} />)}
            </View>
            <Field label="ماذا حدث؟" value={title} onChangeText={setTitle} maxLength={120} placeholder="مثال: لقاح الحمى القلاعية" />
            {kind === 'vaccination' || kind === 'treatment' ? (
              <>
                <P small muted>ذكّرني بالجرعة التالية:</P>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {[{ d: null, l: 'لا' }, { d: 7, l: 'بعد أسبوع' }, { d: 21, l: 'بعد 3 أسابيع' }, { d: 30, l: 'بعد شهر' }, { d: 182, l: 'بعد 6 أشهر' }, { d: 365, l: 'بعد سنة' }].map((x) => (
                    <Chip key={x.l} label={x.l} selected={nextIn === x.d} onPress={() => setNextIn(x.d)} />
                  ))}
                </View>
              </>
            ) : null}
            {kind === 'treatment' ? <Field label="فترة السحب بالأيام (من نشرة الدواء)" value={wd} onChangeText={setWd} keyboardType="number-pad" hint="لا تبع الحليب أو اللحم قبل انتهائها. سنذكّرك يوم انتهائها." /> : null}
            <Button title="أضف إلى السجل" variant="secondary" onPress={addEvent} loading={busy} />
          </View>
        ) : null}
      </Card>

      {mine ? (
        <>
          <Button title="اطلب طبيباً بيطرياً" onPress={() => router.push({ pathname: '/requests/new', params: { kind: 'vet', animal: a.id } })} />
          <Button title={a.isolated ? 'أعده إلى القطيع' : 'اعزل هذا الحيوان'} variant="secondary" onPress={toggleIsolate} />
          <Button title="حذف السجل" variant="danger" onPress={del} />
        </>
      ) : null}
      <Button title="صوّر المشكلة" variant="secondary" onPress={() => router.push({ pathname: '/diagnose', params: { subject: 'animal', animal: a.id, label: speciesInfo(a.species).name } })} />
    </Screen>
  );
}
