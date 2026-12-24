import { router, useFocusEffect } from 'expo-router';
import React, { useCallback } from 'react';
import { Text, View } from 'react-native';
import { Icon3D } from '../../../components/Icon3D';
import { Badge, Banner, Button, Card, Empty, Explain, H1, H2, Loading, P, Row, Screen } from '../../../components/ui';
import { api } from '../../../lib/api';
import type { Land } from '../../../lib/api/types';
import { colors } from '../../../lib/theme';
import { useLoad } from '../../../lib/useLoad';

const IRR = { rainfed: 'بعلي', well: 'بئر', river: 'نهر', drip: 'تنقيط' } as const;
const dunams = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} دونم`;
const landsWord = (n: number) => (n === 1 ? 'أرض واحدة' : n === 2 ? 'أرضان' : n <= 10 ? `${n} أراضٍ` : `${n} أرضاً`);

function LandCard({ l }: { l: Land }) {
  const tested = l.soil_ph != null || l.soil_ec != null;
  const mapped = l.latitude != null;
  return (
    <Card onPress={() => router.push(`/land/${l.id}`)} accessibilityLabel={`${l.name}، افتح ملف الأرض`}>
      <Row>
        <Icon3D name="wheat" size={46} />
        <View style={{ flex: 1, gap: 2 }}>
          <H2>{l.name}</H2>
          <P small muted>{[l.governorate, l.city, l.village].filter(Boolean).join(' · ') || 'بلا مكان'}</P>
        </View>
        <Text style={{ color: colors.muted, fontSize: 20 }} accessibilityElementsHidden>‹</Text>
      </Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {l.area_dunam ? <Badge label={dunams(l.area_dunam)} /> : null}
        <Badge label={IRR[l.irrigation]} />
        <Badge tone={tested ? 'good' : 'warn'} label={tested ? (l.soil_ph != null ? `تربة pH ${l.soil_ph}` : 'تربة مفحوصة') : 'بلا فحص تربة'} />
        <Badge tone={mapped ? 'good' : 'neutral'} label={mapped ? 'محددة على الخريطة' : 'غير محددة على الخريطة'} />
      </View>
      {l.previous_crops.length ? <P small muted>زُرعت قبلاً: {l.previous_crops.length} محصول</P> : null}
    </Card>
  );
}

/** «أرضي»: every land the farmer has, always this list first (never the last land opened). */
export default function Lands() {
  const { data, loading, error, reload } = useLoad(() => api.listLands());
  useFocusEffect(useCallback(() => { reload(); }, [reload])); // back from adding or editing a land
  const total = (data ?? []).reduce((sum, l) => sum + (l.area_dunam ?? 0), 0);
  const untested = (data ?? []).filter((l) => l.soil_ph == null && l.soil_ec == null).length;
  return (
    <Screen>
      <H1>أرضي</H1>
      {data?.length ? <P muted>{landsWord(data.length)}{total ? ` · ${dunams(total)} معاً` : ''}</P> : null}
      {error ? <Banner tone="bad" text={error} /> : null}
      {loading && !data ? <Loading /> : null}
      <Button title={data?.length ? '＋ أضف أرضاً أخرى' : '＋ أضف أرضك الأولى'} onPress={() => router.push('/land/new')} />
      {data?.length === 0 ? <Empty text="لم تضف أرضاً بعد. أضف أرضك لترى ما يناسبها من زرع ومواعيده." /> : null}
      {untested ? <Banner text={untested === 1 ? 'أرض واحدة بلا فحص تربة: توصياتها تقريبية.' : `${landsWord(untested)} بلا فحص تربة: توصياتها تقريبية.`} /> : null}
      {data?.map((l) => <LandCard key={l.id} l={l} />)}
      <Explain title="كيف أستفيد من «أرضي»؟">
        {'أضف ما تشاء من الأراضي، ولكل أرض ملفها: مكانها على الخريطة، وفحص تربتها، وما يناسبها من زرع ومواعيده، وحساباتها.'}
        {'لا تتكرر أرض بالاسم نفسه أو بالمكان نفسه.'}
        {'اضغط على أي أرض لفتح ملفها وتعديله. وفحص التربة (الحموضة والملوحة) يجعل التوصيات أدق.'}
      </Explain>
    </Screen>
  );
}
