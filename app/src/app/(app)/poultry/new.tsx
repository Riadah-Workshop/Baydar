import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Chip, Field, H1, H2, P, Screen } from '../../../components/ui';
import { GOVERNORATES } from '../../../content/governorates';
import { LAYER_BREEDS, SYSTEM_LABEL, VENT_LABEL } from '../../../content/poultry';
import { api, type PoultryPurpose, type PoultrySystem, type Ventilation } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { toLatinDigits } from '../../../lib/phone';
import { errorText } from '../../../lib/useLoad';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
const int = (s: string) => { const v = parseInt(toLatinDigits(s), 10); return Number.isFinite(v) ? v : null; };
const num = (s: string) => { const v = parseFloat(toLatinDigits(s).replace(',', '.')); return Number.isFinite(v) ? v : null; };
const today = () => new Date().toISOString().slice(0, 10);

export default function NewHouse() {
  const { profile } = useAuth();
  const [name, setName] = useState('');
  const [purpose, setPurpose] = useState<PoultryPurpose>('layers');
  const [system, setSystem] = useState<PoultrySystem>('cage');
  const [vent, setVent] = useState<Ventilation>('natural');
  const [breed, setBreed] = useState(LAYER_BREEDS[0]);
  const [birds, setBirds] = useState('');
  const [age, setAge] = useState('17');
  const [weeksAgo, setWeeksAgo] = useState('0');
  const [len, setLen] = useState('');
  const [wid, setWid] = useState('');
  const [gov, setGov] = useState(profile?.governorate ?? '');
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
      const h = await api.createHouse({
        name: name.trim(), purpose, system, ventilation: vent, breed: breed.trim() || null, birds_placed: b,
        placed_on: ago ? placed : today(), age_at_placement_weeks: a, length_m: len ? num(len) : null, width_m: wid ? num(wid) : null,
        governorate: gov || null, notes: null,
      });
      router.replace(`/poultry/${h.id}`);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>عنبر جديد</H1>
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
      <H2>المحافظة (للطقس)</H2>
      <View style={wrap}>{GOVERNORATES.map((g) => <Chip key={g.name} label={g.name} selected={gov === g.name} onPress={() => setGov(g.name)} />)}</View>
      <P small muted>بيانات عنبرك لا يراها إلا أنت (والإدارة عند الدعم الفني).</P>
      <Button title="احفظ العنبر" onPress={save} loading={busy} />
    </Screen>
  );
}
