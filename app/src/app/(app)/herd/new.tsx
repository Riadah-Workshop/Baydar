import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Card, Chip, Field, H1, H2, P, Screen } from '../../../components/ui';
import { SPECIES, TEETH_AGE } from '../../../content/livestock';
import { api, type AnimalSex, type Species } from '../../../lib/api';
import { toLatinDigits } from '../../../lib/phone';
import { errorText } from '../../../lib/useLoad';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
const TEETH_MONTHS = [6, 15, 24, 36, 48, 66];

export default function NewAnimal() {
  const [species, setSpecies] = useState<Species>('sheep');
  const [tag, setTag] = useState('');
  const [breed, setBreed] = useState('عواس');
  const [sex, setSex] = useState<AnimalSex>('female');
  const [age, setAge] = useState('');
  const [count, setCount] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const info = SPECIES.find((s) => s.id === species)!;

  const save = async () => {
    setError(null);
    if (!tag.trim()) { setError('اكتب رقم التاغ أو اسماً للحيوان أو المجموعة.'); return; }
    const months = age ? parseInt(toLatinDigits(age), 10) : null;
    const heads = Math.max(1, parseInt(toLatinDigits(count), 10) || 1);
    setBusy(true);
    try {
      const a = await api.createAnimal({
        species, tag: tag.trim(), breed: breed.trim() || null, sex: heads > 1 ? 'group' : sex, birth_date: null,
        age_estimate_months: Number.isFinite(months as number) ? months : null, head_count: heads, notes: null,
      });
      router.replace(`/herd/${a.id}`);
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>إضافة إلى القطيع</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      <View style={wrap}>{SPECIES.map((s) => <Chip key={s.id} label={s.name} selected={species === s.id} onPress={() => { setSpecies(s.id); setBreed(s.breeds[0]); }} />)}</View>
      <Field label="رقم التاغ أو الاسم" value={tag} onChangeText={setTag} maxLength={40} placeholder="مثال: SY-0214" />
      <H2>السلالة</H2>
      <View style={wrap}>{info.breeds.map((b) => <Chip key={b} label={b} selected={breed === b} onPress={() => setBreed(b)} />)}</View>
      <Field label="أو اكتب السلالة" value={breed} onChangeText={setBreed} />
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
          <P small muted>تقدير يختلف بنحو 6 أشهر حسب السلالة والتغذية (جامعات نيو مكسيكو وساوث داكوتا وميسيسيبي).</P>
        </Card>
      ) : null}
      <Button title="احفظ" onPress={save} loading={busy} />
    </Screen>
  );
}
