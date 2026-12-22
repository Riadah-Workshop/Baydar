import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Chip, Explain, Field, H1, H2, P, Screen } from '../../../components/ui';
import { api, type RequestKind } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { errorText, useLoad } from '../../../lib/useLoad';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };

export default function NewRequest() {
  const params = useLocalSearchParams<{ kind?: string; animal?: string; land?: string; urgent?: string; description?: string }>();
  const { profile } = useAuth();
  const [kind, setKind] = useState<RequestKind>(params.kind === 'agronomist' || (!profile?.raises_livestock && profile?.farms) ? 'agronomist' : 'vet');
  const [animalId, setAnimalId] = useState<string | null>(params.animal ?? null);
  const [landId, setLandId] = useState<string | null>(params.land ?? null);
  const [urgent, setUrgent] = useState(params.urgent === '1');
  const [text, setText] = useState(typeof params.description === 'string' ? params.description.slice(0, 900) : '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { data } = useLoad(async () => ({
    animals: profile?.raises_livestock ? await api.listAnimals() : [],
    lands: profile?.farms ? await api.listLands() : [],
  }), [profile?.id]);

  const send = async () => {
    if (text.trim().length < 3) { setError('صف المشكلة بكلمات قليلة.'); return; }
    setBusy(true); setError(null);
    try {
      const r = await api.createRequest({
        kind, urgent, description: text.trim(),
        animal_id: kind === 'vet' ? animalId : null, land_id: kind === 'agronomist' ? landId : null,
      });
      router.replace(`/requests/${r.id}`);
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>طلب جديد</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      <View style={wrap}>
        {profile?.raises_livestock || profile?.keeps_poultry ? <Chip label="طبيب بيطري" selected={kind === 'vet'} onPress={() => setKind('vet')} /> : null}
        {profile?.farms ? <Chip label="مهندس زراعي" selected={kind === 'agronomist'} onPress={() => setKind('agronomist')} /> : null}
      </View>
      {kind === 'vet' && data?.animals.length ? (
        <>
          <H2>أي حيوان؟ (اختياري)</H2>
          <View style={wrap}>{data.animals.map((a) => <Chip key={a.id} label={a.tag} selected={animalId === a.id} onPress={() => setAnimalId(animalId === a.id ? null : a.id)} />)}</View>
        </>
      ) : null}
      {kind === 'agronomist' && data?.lands.length ? (
        <>
          <H2>أي أرض؟ (اختياري)</H2>
          <View style={wrap}>{data.lands.map((l) => <Chip key={l.id} label={l.name} selected={landId === l.id} onPress={() => setLandId(landId === l.id ? null : l.id)} />)}</View>
        </>
      ) : null}
      <View style={wrap}>
        <Chip label="عادي" selected={!urgent} onPress={() => setUrgent(false)} />
        <Chip label="عاجل" selected={urgent} onPress={() => setUrgent(true)} />
      </View>
      <Field label="ما المشكلة؟" value={text} onChangeText={setText} multiline maxLength={2000} placeholder="مثال: حرارة مرتفعة وقلة أكل منذ يومين" style={{ minHeight: 100, textAlignVertical: 'top', padding: 12, fontSize: 16, flex: 1 }} />
      <Explain title="لمن يصل طلبي؟"><P small>يصل طلبك إلى المختصين الموثّقين في {profile?.governorate ?? 'منطقتك'}. لا يظهر رقمك لأحد قبل أن يقبل الطلب.</P></Explain>
      <Button title="أرسل الطلب" onPress={send} loading={busy} />
    </Screen>
  );
}
