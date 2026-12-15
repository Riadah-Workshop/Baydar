import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Chip, Field, H1, H2, Loading, P, Screen } from '../../../components/ui';
import { PlacePicker } from '../../../components/PlacePicker';
import { LAYER_BREEDS, SYSTEM_LABEL, VENT_LABEL } from '../../../content/poultry';
import { api, type PoultryHouse, type PoultryPurpose, type PoultrySystem, type Ventilation } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { parseNumber, toLatinDigits } from '../../../lib/phone';
import { errorText, useLoad } from '../../../lib/useLoad';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
const int = (s: string) => { const v = parseInt(toLatinDigits(s), 10); return Number.isFinite(v) ? v : null; };
const num = parseNumber;
const today = () => new Date().toISOString().slice(0, 10);

const weeksSince = (date: string) => Math.max(0, Math.round((Date.now() - Date.parse(date)) / (7 * 864e5)));

/** New poultry house, or `?id=` to edit one. */
export default function HouseFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, loading } = useLoad(async () => (id ? api.getHouse(id) : null), [id]);
  if (id && loading && !data) return <Screen><Loading /></Screen>;
  if (id && !data) return <Screen><Banner tone="bad" text="العنبر غير موجود." /></Screen>;
  return <HouseForm initial={data ?? undefined} />;
}

function HouseForm({ initial }: { initial?: PoultryHouse }) {
  const { profile } = useAuth();
  const [name, setName] = useState(initial?.name ?? '');
  const [purpose, setPurpose] = useState<PoultryPurpose>(initial?.purpose ?? 'layers');
  const [system, setSystem] = useState<PoultrySystem>(initial?.system ?? 'cage');
  const [vent, setVent] = useState<Ventilation>(initial?.ventilation ?? 'natural');
  const [breed, setBreed] = useState(initial ? initial.breed ?? '' : LAYER_BREEDS[0]);
  const [birds, setBirds] = useState(initial ? String(initial.birds_placed) : '');
  const [age, setAge] = useState(String(initial?.age_at_placement_weeks ?? 17));
  const startWeeks = initial ? String(weeksSince(initial.placed_on)) : '0';
  const [weeksAgo, setWeeksAgo] = useState(startWeeks);
  const [len, setLen] = useState(initial?.length_m != null ? String(initial.length_m) : '');
  const [wid, setWid] = useState(initial?.width_m != null ? String(initial.width_m) : '');
  const [gov, setGov] = useState(initial ? initial.governorate ?? '' : profile?.governorate ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setError(null);
    const b = int(birds), a = int(age), ago = int(weeksAgo) ?? 0;
    if (!name.trim()) { setError('اكتب اسماً للعنبر، مثل «العنبر 1».'); return; }
    if (!b || b < 1) { setError('اكتب عدد الطيور عند الإدخال.'); return; }
    if (a == null || a < 0 || a > 100) { setError('عمر الطيور عند الإدخال بالأسابيع، بين 0 و100.'); return; }
    if (ago < 0 || ago > 120) { setError('منذ كم أسبوع دخلت الطيور؟ بين 0 و120.'); return; }
    setBusy(true);
    try {
      const placed = new Date(Date.now() - ago * 7 * 864e5).toISOString().slice(0, 10);
      const fields = {
        name: name.trim(), purpose, system, ventilation: vent, breed: breed.trim() || null, birds_placed: b,
        // keep the exact placement date unless the weeks were changed
        placed_on: initial && weeksAgo === startWeeks ? initial.placed_on : ago ? placed : today(),
        age_at_placement_weeks: a, length_m: len ? num(len) : null, width_m: wid ? num(wid) : null,
        governorate: gov || null, notes: initial?.notes ?? null,
      };
      if (initial) { await api.updateHouse(initial.id, fields); router.back(); return; }
      const h = await api.createHouse(fields);
      router.replace(`/poultry/${h.id}`);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>{initial ? `تعديل ${initial.name}` : 'عنبر جديد'}</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      <Field label="اسم العنبر" value={name} onChangeText={setName} maxLength={60} />
      <H2>نوع الإنتاج</H2>
      <View style={wrap}>
        <Chip label="بياض مائدة" selected={purpose === 'layers'} onPress={() => setPurpose('layers')} />
        <Chip label="أمهات (بيض تفقيس)" selected={purpose === 'breeders'} onPress={() => { setPurpose('breeders'); setSystem('floor'); }} />
      </View>
      <H2>نظام التربية</H2>
      <View style={wrap}>{(Object.keys(SYSTEM_LABEL) as PoultrySystem[]).map((k) => <Chip key={k} label={SYSTEM_LABEL[k]} selected={system === k} onPress={() => setSystem(k)} />)}</View>
      <H2>التهوية</H2>
      <View style={wrap}>{(Object.keys(VENT_LABEL) as Ventilation[]).map((k) => <Chip key={k} label={VENT_LABEL[k]} selected={vent === k} onPress={() => setVent(k)} />)}</View>
      <H2>السلالة</H2>
      <View style={wrap}>{LAYER_BREEDS.map((x) => <Chip key={x} label={x} selected={breed === x} onPress={() => setBreed(x)} />)}</View>
      <Field label="أو اكتب السلالة" value={breed} onChangeText={setBreed} maxLength={60} />
      <Field label="عدد الطيور عند الإدخال" value={birds} onChangeText={setBirds} keyboardType="number-pad" placeholder="مثال: 10000"
        hint={purpose === 'breeders' ? 'اكتب عدد الدجاجات فقط، فالديوك لا تبيض. اكتب عدد الديوك في الملاحظات.' : undefined} />
      <Field label="عمرها عند الإدخال (أسبوع)" value={age} onChangeText={setAge} keyboardType="number-pad" hint="الفرّوج البياض يدخل العنبر عادة بعمر 16–18 أسبوعاً." />
      <Field label="منذ كم أسبوع دخلت؟" value={weeksAgo} onChangeText={setWeeksAgo} keyboardType="number-pad" hint="0 إذا دخلت هذا الأسبوع." />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Field label="الطول (م)" value={len} onChangeText={setLen} keyboardType="decimal-pad" /></View>
        <View style={{ flex: 1 }}><Field label="العرض (م)" value={wid} onChangeText={setWid} keyboardType="decimal-pad" /></View>
      </View>
      <PlacePicker lockCountry country={profile?.country ?? 'SY'} region={gov || null} regionTitle="المكان (للطقس)" onRegion={setGov} />
      <P small muted>بيانات عنبرك لا يراها إلا أنت (والإدارة عند الدعم الفني).</P>
      <Button title={initial ? 'احفظ التعديلات' : 'احفظ العنبر'} onPress={save} loading={busy} />
    </Screen>
  );
}
