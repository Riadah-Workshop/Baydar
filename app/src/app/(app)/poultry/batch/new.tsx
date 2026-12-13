import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Card, Chip, Field, H1, H2, P, Screen } from '../../../../components/ui';
import { INCUBATION } from '../../../../content/poultry';
import { api } from '../../../../lib/api';
import { toLatinDigits } from '../../../../lib/phone';
import { errorText, useLoad } from '../../../../lib/useLoad';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };

export default function NewBatch() {
  const { data: houses } = useLoad(() => api.listHouses());
  const [name, setName] = useState('');
  const [eggs, setEggs] = useState('');
  const [daysAgo, setDaysAgo] = useState('0');
  const [source, setSource] = useState<string | null>(null);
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
      const b = await api.createHatchBatch({ name: name.trim(), eggs_set: n, source_house_id: source, notes: null, set_on: new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10) });
      router.replace(`/poultry/batch/${b.id}`);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>دفعة تفقيس جديدة</H1>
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
      <Button title="ابدأ الدفعة" onPress={save} loading={busy} />
    </Screen>
  );
}
