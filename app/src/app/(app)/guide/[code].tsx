import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { Banner, Button, Card, Confidence, H1, H2, P, Screen } from '../../../components/ui';
import { CLIMATES, GROUPS, monthsText, plantByCode } from '../../../content/plants';
import { climateOf, type Climate } from '../../../content/places';
import { useAuth } from '../../../lib/auth';

const WATER = { low: 'قليل', mid: 'متوسط', high: 'كثير' };

export default function PlantPage() {
  const { code, climate } = useLocalSearchParams<{ code: string; climate?: Climate }>();
  const { profile } = useAuth();
  const p = plantByCode(code ?? '');
  if (!p) return <Screen><Banner tone="bad" text="النبات غير موجود." /></Screen>;
  const country = profile?.country ?? null;
  const clim = climate && p.windows[climate] ? climate : climateOf(country, profile?.governorate);
  const line = (k: string, v?: string) => (v ? <P small><Text style={{ fontWeight: '700' }}>{k}: </Text>{v}</P> : null);
  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>{GROUPS.find((g) => g.id === p.group)!.emoji} {p.name}</H1>
      {p.note ? <Banner tone="warn" text={p.note} /> : null}
      <Card>
        <H2>المواعيد حسب المناخ</H2>
        {(Object.keys(p.windows) as Climate[]).map((c) => {
          const w = p.windows[c]!;
          return (
            <View key={c} style={{ gap: 2, opacity: c === clim ? 1 : 0.7 }}>
              <P small><Text style={{ fontWeight: '700' }}>{CLIMATES[c]}{c === clim ? ' ← منطقتك' : ''}</Text></P>
              <P small>الزراعة: {monthsText(w.sow, country)}{w.harvest.length ? ` · الحصاد: ${monthsText(w.harvest, country)}` : ''}{w.note ? ` · ${w.note}` : ''}</P>
            </View>
          );
        })}
        {p.windows[clim] ? null : <Banner text="لا يُنصح بزراعته في مناخ منطقتك." />}
      </Card>
      <Card>
        <H2>متطلباته</H2>
        {line('حموضة التربة (pH)', `${p.ph[0]} – ${p.ph[1]}`)}
        {line('أعلى ملوحة قبل أن ينقص الإنتاج', `${p.ecMax} dS/m`)}
        {line('الماء', WATER[p.water])}
        {line('ينمو على المطر بلا ري في', (p.rainfed ?? []).map((c) => CLIMATES[c].split(' (')[0]).join('، ') || 'لا — يحتاج ري')}
        {line('أصناف', p.varieties.join('، '))}
      </Card>
      <Card>
        <H2>طريقة الزراعة والعناية</H2>
        {line('الزراعة', p.method)}
        {line('العناية', p.care)}
        {line('التلقيح (الإزهار والعقد)', p.pollination)}
        {line(p.group === 'legume' || p.group === 'forage' ? 'لقاح البذور أو التطعيم' : 'التطعيم والإكثار', p.inoculation)}
        {line('أهم الآفات', p.pests)}
        <P small muted>استخدم المبيدات المسجلة في بلدك فقط وبجرعة الملصق، واحترم مدة الأمان قبل القطف.</P>
      </Card>
      <Confidence value={p.confidence} source="الفاو، مراكز البحوث الزراعية، وزارات الزراعة — التفاصيل في كود المصدر" />
      <Button title="📷 صوّر مشكلة في هذا النبات" variant="secondary" onPress={() => router.push('/diagnose')} />
    </Screen>
  );
}
