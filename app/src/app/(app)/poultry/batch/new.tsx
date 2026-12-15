import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Card, Chip, Field, H1, H2, Loading, P, Screen } from '../../../../components/ui';
import { INCUBATION } from '../../../../content/poultry';
import { api, type HatchBatch } from '../../../../lib/api';
import { toLatinDigits } from '../../../../lib/phone';
import { errorText, useLoad } from '../../../../lib/useLoad';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };

const daysSinceSet = (d: string) => Math.max(0, Math.round((Date.now() - Date.parse(d)) / 864e5));

/** New hatch batch, or `?id=` to edit its name, eggs, start day or source house. */
export default function BatchFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, loading } = useLoad(async () => (id ? api.getHatchBatch(id) : null), [id]);
  if (id && loading && !data) return <Screen><Loading /></Screen>;
  if (id && !data) return <Screen><Banner tone="bad" text="الدفعة غير موجودة." /></Screen>;
  return <BatchForm initial={data ?? undefined} />;
}

function BatchForm({ initial }: { initial?: HatchBatch }) {
  const { data: houses } = useLoad(() => api.listHouses());
  const [name, setName] = useState(initial?.name ?? '');
  const [eggs, setEggs] = useState(initial ? String(initial.eggs_set) : '');
  const startDays = initial ? String(daysSinceSet(initial.set_on)) : '0';
  const [daysAgo, setDaysAgo] = useState(startDays);
  const [source, setSource] = useState<string | null>(initial?.source_house_id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setError(null);
    const n = parseInt(toLatinDigits(eggs), 10), ago = parseInt(toLatinDigits(daysAgo || '0'), 10);
    if (!name.trim()) { setError('اكتب اسماً للدفعة، مثل «دفعة 15».'); return; }
    if (!Number.isFinite(n) || n < 1) { setError('اكتب عدد البيض الموضوع في الحاضنة.'); return; }
    if (!Number.isFinite(ago) || ago < 0 || ago > 25) { setError('منذ كم يوم وُضع البيض؟ بين 0 و25.'); return; }
    setBusy(true);
    try {
      const set_on = initial && daysAgo === startDays ? initial.set_on : new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10);
      if (initial) {
        if (initial.infertile != null && n < initial.infertile + (initial.hatched ?? 0)) { setError('عدد البيض أقل من غير المخصب والفاقس المسجلين.'); setBusy(false); return; }
        await api.updateHatchBatch(initial.id, { name: name.trim(), eggs_set: n, source_house_id: source, set_on });
        router.back(); return;
      }
      const b = await api.createHatchBatch({ name: name.trim(), eggs_set: n, source_house_id: source, notes: null, set_on });
      router.replace(`/poultry/batch/${b.id}`);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>{initial ? `تعديل ${initial.name}` : 'دفعة تفقيس جديدة'}</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      <Field label="اسم الدفعة" value={name} onChangeText={setName} maxLength={60} />
      <Field label="عدد البيض في الحاضنة" value={eggs} onChangeText={setEggs} keyboardType="number-pad" />
      <Field label="منذ كم يوم وُضع؟" value={daysAgo} onChangeText={setDaysAgo} keyboardType="number-pad" hint="0 إذا وضعته اليوم." />
      {houses?.some((h) => h.purpose === 'breeders') ? (
        <>
          <H2>من أي عنبر أمهات؟ (اختياري)</H2>
          <View style={wrap}>{houses.filter((h) => h.purpose === 'breeders').map((h) => <Chip key={h.id} label={h.name} selected={source === h.id} onPress={() => setSource(source === h.id ? null : h.id)} />)}</View>
        </>
      ) : null}
      <Card>
        <H2>قبل الوضع</H2>
        <P small>{INCUBATION.storage}</P>
        <P small>الحاضنة: حرارة {INCUBATION.setterTemp} ورطوبة {INCUBATION.setterRh}، وتقليب {INCUBATION.turning}.</P>
      </Card>
      <Button title={initial ? 'احفظ التعديلات' : 'ابدأ الدفعة'} onPress={save} loading={busy} />
    </Screen>
  );
}
