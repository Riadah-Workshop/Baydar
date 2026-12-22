import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Card, Chip, Explain, Field, H1, H2, Loading, P, Screen } from '../../../components/ui';
import { SPECIES, TEETH_AGE } from '../../../content/livestock';
import { breedInfo, breedsFor } from '../../../content/breeds';
import { ID_METHODS } from '../../../content/animalGuide';
import { useAuth } from '../../../lib/auth';
import { api, type Animal, type AnimalSex, type IdMethod, type Species } from '../../../lib/api';
import { toLatinDigits } from '../../../lib/phone';
import { errorText, useLoad } from '../../../lib/useLoad';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
const TEETH_MONTHS = [6, 15, 24, 36, 48, 66];

/** New animal or group, or `?id=` to edit one. */
export default function AnimalFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, loading } = useLoad(async () => (id ? api.getAnimal(id) : null), [id]);
  if (id && loading && !data) return <Screen><Loading /></Screen>;
  if (id && !data) return <Screen><Banner tone="bad" text="الحيوان غير موجود." /></Screen>;
  return <AnimalForm initial={data ?? undefined} />;
}

function AnimalForm({ initial }: { initial?: Animal }) {
  const [species, setSpecies] = useState<Species>(initial?.species ?? 'sheep');
  const [tag, setTag] = useState(initial?.tag ?? '');
  const { profile } = useAuth();
  const country = profile?.country ?? null;
  const [breed, setBreed] = useState(initial ? initial.breed ?? '' : breedsFor('sheep', country)[0].name);
  const [idMethod, setIdMethod] = useState<IdMethod>(initial?.id_method ?? 'ear_tag');
  const [eid, setEid] = useState(initial?.eid ?? '');
  const [tagColor, setTagColor] = useState(initial?.tag_color ?? '');
  const [sex, setSex] = useState<AnimalSex>(initial && initial.sex !== 'group' ? initial.sex : 'female');
  const [age, setAge] = useState(initial?.age_estimate_months != null ? String(initial.age_estimate_months) : '');
  const [count, setCount] = useState(String(initial?.head_count ?? 1));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setError(null);
    if (!tag.trim()) { setError('اكتب رقم التاغ أو اسماً للحيوان أو المجموعة.'); return; }
    const chip = toLatinDigits(eid).replace(/\D/g, '');
    if (chip && chip.length !== 15) { setError('الرقم الإلكتروني للتاغ أو الشريحة 15 رقماً بالضبط.'); return; }
    const months = age ? parseInt(toLatinDigits(age), 10) : null;
    const heads = Math.max(1, parseInt(toLatinDigits(count), 10) || 1);
    setBusy(true);
    try {
      const fields = {
        species, tag: tag.trim(), breed: breed.trim() || null, sex: heads > 1 ? 'group' as const : sex, birth_date: initial?.birth_date ?? null,
        age_estimate_months: Number.isFinite(months as number) ? months : null, head_count: heads, notes: notes.trim() || null,
        id_method: idMethod, eid: chip || null, tag_color: tagColor.trim() || null,
      };
      if (initial) { await api.updateAnimal(initial.id, fields); router.back(); return; }
      const a = await api.createAnimal(fields);
      router.replace(`/herd/${a.id}`);
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>{initial ? `تعديل ${initial.tag}` : 'إضافة إلى القطيع'}</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      <View style={wrap}>{SPECIES.map((s) => <Chip key={s.id} label={s.name} selected={species === s.id} onPress={() => { setSpecies(s.id); setBreed(breedsFor(s.id, country)[0]?.name ?? ''); }} />)}</View>
      <Field label="رقم التاغ أو الاسم" value={tag} onChangeText={setTag} maxLength={40} placeholder="مثال: SY-0214" />
      <H2>السلالة</H2>
      <View style={wrap}>{breedsFor(species, country).map((b) => <Chip key={b.name} label={b.name} selected={breed === b.name} onPress={() => setBreed(b.name)} />)}</View>
      {breedInfo(species, breed) ? <P small muted>{breedInfo(species, breed)!.purpose} · {breedInfo(species, breed)!.note}</P> : null}
      <Field label="أو اكتب السلالة" value={breed} onChangeText={setBreed} />
      <H2>الوسم (كيف تميّزه)</H2>
      <View style={wrap}>{ID_METHODS.map((m) => <Chip key={m.id} label={m.name} selected={idMethod === m.id} onPress={() => setIdMethod(m.id)} />)}</View>
      {species === 'camel' && country === 'SA' ? <Banner tone="warn" text="الشريحة الإلكترونية إلزامية لكل الإبل في السعودية. اكتب رقمها هنا لتبحث عن الناقة به." /> : null}
      {idMethod === 'ear_tag_rfid' || idMethod === 'bolus' || idMethod === 'microchip' || eid ? (
        <Field label="الرقم الإلكتروني (15 رقماً)" value={eid} onChangeText={setEid} keyboardType="number-pad" maxLength={19} placeholder="682000000000000"
          hint="مكتوب على التاغ أو في جواز الإبل، أو انسخه من القارئ." />
      ) : null}
      {idMethod === 'ear_tag' || idMethod === 'ear_tag_rfid' || idMethod === 'collar' ? (
        <Field label="لون التاغ أو القلادة (اختياري)" value={tagColor} onChangeText={setTagColor} maxLength={20} placeholder="مثلاً: أصفر = مواليد هذه السنة" />
      ) : null}
      <H2>الجنس</H2>
      <View style={wrap}>
        <Chip label="أنثى" selected={sex === 'female'} onPress={() => setSex('female')} />
        <Chip label="ذكر" selected={sex === 'male'} onPress={() => setSex('male')} />
      </View>
      <Field label="العدد (للمجموعات مثل الدواجن)" value={count} onChangeText={setCount} keyboardType="number-pad" />
      <Field label="العمر بالأشهر (اختياري)" value={age} onChangeText={setAge} keyboardType="number-pad" />
      {species === 'sheep' || species === 'goat' || species === 'cattle' ? (
        <Card>
          <H2>لا تعرف العمر؟ عُدّ القواطع الدائمة في الفك السفلي</H2>
          <View style={wrap}>
            {TEETH_AGE.map((t, i) => (
              <Chip key={t.teeth} label={`${t.teeth}: ${species === 'cattle' ? t.cattle : t.sheep}`} onPress={() => setAge(String(species === 'cattle' ? Math.round(TEETH_MONTHS[i] * 1.3) : TEETH_MONTHS[i]))} />
            ))}
          </View>
          <Explain title="عن تقدير العمر"><P small>تقدير يختلف بنحو 6 أشهر حسب السلالة والتغذية (جامعات نيو مكسيكو وساوث داكوتا وميسيسيبي).</P></Explain>
        </Card>
      ) : null}
      <Field label="ملاحظات (اختياري)" value={notes} onChangeText={setNotes} multiline maxLength={1000} />
      <Button title={initial ? 'احفظ التعديلات' : 'احفظ'} onPress={save} loading={busy} />
    </Screen>
  );
}
