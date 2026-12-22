import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Icon3D } from '../../../components/Icon3D';
import { Badge, Button, Card, Chip, Confidence, Explain, H1, H2, P, Row, Screen } from '../../../components/ui';
import { GUIDES, ID_ADVICE, ID_METHODS } from '../../../content/animalGuide';
import { breedsFor } from '../../../content/breeds';
import { SPECIES, VACCINES, speciesInfo } from '../../../content/livestock';
import { countryOf } from '../../../content/places';
import type { Species } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { alignRight } from '../../../lib/theme';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };

/** Breeding guide per species (breeds, cheap feeding, prevention, production) and how to mark animals. */
export default function AnimalGuide() {
  const params = useLocalSearchParams<{ species?: Species; tab?: string }>();
  const { profile } = useAuth();
  const country = profile?.country ?? null;
  const [tab, setTab] = useState<Species | 'id'>(params.tab === 'id' ? 'id' : params.species ?? (country === 'SA' ? 'camel' : 'sheep'));
  const species = tab === 'id' ? null : tab;
  const guide = species ? GUIDES.find((g) => g.species === species) : null;

  return (
    <Screen>
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>دليل التربية</H1>
      <View style={wrap}>
        {SPECIES.filter((s) => s.id !== 'poultry').map((s) => <Chip key={s.id} label={s.name} selected={tab === s.id} onPress={() => setTab(s.id)} />)}
        <Chip label="🏷 الوسم" selected={tab === 'id'} onPress={() => setTab('id')} />
      </View>

      {species ? (
        <>
          <Row><Icon3D name={speciesInfo(species).icon} size={56} /><P style={{ flex: 1 }}>{guide?.intro}</P></Row>
          <Card>
            <H2>السلالات{country ? ` (الأشهر في ${countryOf(country).name} أولاً)` : ''}</H2>
            {breedsFor(species, country).map((b) => (
              <View key={b.name} style={{ gap: 2 }}>
                <Row>
                  <Text style={{ fontWeight: '700', flex: 1, ...alignRight }}>{b.name}</Text>
                  {country && b.countries.includes(country) ? <Badge tone="good" label="في بلدك" /> : null}
                </Row>
                <P small>{b.purpose}{b.note ? ` · ${b.note}` : ''}</P>
              </View>
            ))}
          </Card>
          {guide?.sections.map((sec) => (
            <Card key={sec.title}>
              <H2>{sec.title}</H2>
              {sec.points.map((x) => <P key={x} small>• {x}</P>)}
            </Card>
          ))}
          {VACCINES[species]?.length ? (
            <Card>
              <H2>اللقاحات</H2>
              {VACCINES[species]!.map((v) => <P key={v.name} small>• <Text style={{ fontWeight: '700' }}>{v.name}</Text>: {v.note}</P>)}
              <P small muted>نوع اللقاح وجرعته وتوقيته في منطقتك يحددها الطبيب البيطري وحملات الوزارة.</P>
            </Card>
          ) : null}
          {guide ? <Confidence value={guide.confidence} source="الفاو، المنظمة العالمية لصحة الحيوان، وزارات الزراعة، أبحاث جامعة الملك فيصل" /> : null}
        </>
      ) : (
        <>
          <Card>
            <H2>الطريقة الموصى بها</H2>
            {ID_ADVICE.map((x) => <P key={x} small>• {x}</P>)}
          </Card>
          {ID_METHODS.filter((m) => m.id !== 'none').map((m) => (
            <Card key={m.id}>
              <Row><H2>{m.name}</H2><Badge label={m.cost} /></Row>
              <P small>المدة: {m.lasts}</P>
              <P small>✓ {m.good}</P>
              <P small muted>✗ {m.bad}</P>
            </Card>
          ))}
          <Explain title="نتائج التجارب على طرق الوسم"><P small>في تجربة على الإبل لسنوات: تاغ الأذن الدائري قُرئ نحو 81% في السنة، والمستطيل 66%، والإلكتروني 94%، وكبسولة الكرش الكثيفة كانت الأدوم (مجلة علوم الحيوان 2016).</P></Explain>
          <Button title="🖨 اطبع ملصقات QR لقطيعك" onPress={() => router.push('/herd/labels')} />
          <Button title="📷 ابحث عن حيوان بالوسم" variant="secondary" onPress={() => router.push('/herd/scan')} />
        </>
      )}
    </Screen>
  );
}
