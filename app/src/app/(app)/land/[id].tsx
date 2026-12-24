import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon3D } from '../../../components/Icon3D';
import { Banner, Button, Card, Columns, Confidence, Explain, H1, H2, Loading, P, Row, Screen } from '../../../components/ui';
import { MoneyCard } from '../../../components/MoneyCard';
import { MONTHS, MONTHS_SHORT, STAGE_TEXT, recommend, seasonIndex, stageOf, taskFor, type Recommendation } from '../../../content/crops';
import { ZONES, govPoint } from '../../../content/governorates';
import { farmAdvice } from '../../../content/agroWeather';
import { WeatherCard } from '../../../components/WeatherCard';
import { LandOnMapCard } from '../../../components/map/LandOnMapCard';
import { WhatToPlant } from '../../../components/WhatToPlant';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { confirmAsync } from '../../../lib/confirm';
import { colors } from '../../../lib/theme';
import { errorText, useLoad } from '../../../lib/useLoad';

function Avatar({ r }: { r: Recommendation }) {
  if (r.crop.icon) return <Icon3D name={r.crop.icon} size={44} />;
  return (
    <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.greenTint, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontWeight: '700', color: colors.green, fontSize: 18 }}>{r.crop.name.replace('ال', '').charAt(0)}</Text>
    </View>
  );
}

export default function LandDetail() {
  const { profile } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: land, loading, error, reload } = useLoad(() => api.getLand(id!), [id]);
  useFocusEffect(useCallback(() => { reload(); }, [reload])); // back from editing
  const [open, setOpen] = useState<string | null>(null);
  const [month, setMonth] = useState(seasonIndex());
  const [err, setErr] = useState<string | null>(null);

  if (loading && !land) return <Screen><Loading /></Screen>;
  if (!land) return <Screen><Banner tone="bad" text={error ?? 'الأرض غير موجودة.'} /></Screen>;

  const recs = recommend(land);
  const point = land.latitude != null && land.longitude != null ? { lat: land.latitude, lon: land.longitude } : govPoint(land.governorate, profile?.country);
  const now = seasonIndex();
  const growing = [...new Set([...land.previous_crops, ...recs.filter((r) => r.fit >= 60).slice(0, 4).map((r) => r.crop.code)])];
  const sowingNow = recs.filter((r) => r.fit >= 40 && stageOf(r.crop, now) === 'sow').map((r) => r.crop.code);
  const del = async () => {
    if (!(await confirmAsync('حذف الأرض', 'سيُحذف هذا السجل نهائياً.', 'احذف'))) return;
    try { await api.deleteLand(land.id); router.back(); } catch (e) { setErr(errorText(e)); }
  };

  return (
    <Screen>
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>{land.name}</H1>
      <P small muted>{[land.governorate, land.city, land.village].filter(Boolean).join(' · ')} · منطقة {ZONES[land.stability_zone ?? 2]}</P>
      {err ? <Banner tone="bad" text={err} /> : null}
      <Button title="✎ تعديل الأرض وتحليل التربة" variant="secondary" onPress={() => router.push({ pathname: '/land/new', params: { id: land.id } })} />
      {land.soil_ph == null && land.soil_ec == null
        ? <Banner text="بلا تحليل تربة: التوصيات تقريبية. حلّل تربتك في أقرب مخبر زراعي، ثم أضف النتيجة من «تعديل الأرض»." />
        : <P small muted>تحليل التربة: {[land.soil_ph != null && `pH ${land.soil_ph}`, land.soil_ec != null && `الملوحة ${land.soil_ec} dS/m`, land.organic_matter != null && `مادة عضوية ${land.organic_matter}٪`].filter(Boolean).join(' · ')}</P>}

      <Columns flex={[2, 3]}>
      <>
      <Card onPress={() => router.push(`/land/plan/${land.id}`)} accessibilityLabel="مجسم الأرض ثلاثي الأبعاد وخطة الزراعة"
        style={{ backgroundColor: colors.green, borderColor: colors.green }}>
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 17 }}>مجسم الأرض ثلاثي الأبعاد وخطة الزراعة</Text>
        <Text style={{ color: '#E3F0E5', fontSize: 13.5 }}>امسح أرضك بالهاتف وصوّر نقاطها، لترى طريقة الزرع والبذار والكميات والتواريخ على المجسم.</Text>
      </Card>

      <LandOnMapCard land={land} onChanged={reload} />

      {point ? (
        <WeatherCard lat={point.lat} lon={point.lon} title="الطقس الآن وما يعنيه لأرضك"
          place={land.latitude != null ? 'موقع الأرض المحدد' : `مركز محافظة ${land.governorate}`}
          advise={(w) => farmAdvice(w, land, growing, sowingNow)} />
      ) : <Banner text="اختر محافظة الأرض ليظهر الطقس والتوصيات المبنية عليه." />}
      </>

      <>
      <WhatToPlant land={land} country={profile?.country ?? null} />
      <H2>المحاصيل والأشجار المناسبة لأرضك</H2>
      <Explain title="كيف أقرأ هذه القائمة؟"><P small>اضغط على أي محصول لترى موسمه وما تفعله كل شهر.</P></Explain>
      {recs.map((r) => {
        const isOpen = open === r.crop.code;
        const color = r.fit >= 70 ? colors.greenMid : r.fit >= 40 ? colors.wheat : colors.badInk;
        return (
          <Card key={r.crop.code} onPress={() => setOpen(isOpen ? null : r.crop.code)} accessibilityLabel={`${r.crop.name} ملاءمة ${r.fit}%`}
            style={isOpen ? { borderColor: colors.green, borderWidth: 2 } : undefined}>
            <Row>
              <Avatar r={r} />
              <View style={{ flex: 1, gap: 4 }}>
                <H2>{r.crop.name}</H2>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden' }}>
                  <View style={{ width: `${r.fit}%`, height: 8, backgroundColor: color }} />
                </View>
                <P small>ملاءمة {r.fit}%</P>
              </View>
            </Row>
            {isOpen ? (
              <View style={{ gap: 10, marginTop: 6 }}>
                {r.reasons.map((x) => <P key={x} small>• {x}</P>)}
                <P small muted>{r.crop.note}</P>
                <Confidence value={r.confidence} source={r.crop.source} />
                <Button title={`خطة زراعة ${r.crop.name} على المجسم`} variant="secondary" onPress={() => router.push({ pathname: '/land/plan/[id]', params: { id: land.id, crop: r.crop.code } })} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {MONTHS_SHORT.map((m, i) => {
                    const st = stageOf(r.crop, i);
                    return (
                      <Pressable key={m} accessibilityRole="button" accessibilityLabel={`${MONTHS[i]}: ${STAGE_TEXT[st].title}`} onPress={() => setMonth(i)}
                        style={{ width: '15%', minWidth: 46, minHeight: 52, borderRadius: 10, borderWidth: 2, borderColor: i === month ? colors.ink : colors.line, padding: 4, alignItems: 'center', gap: 4, backgroundColor: colors.white }}>
                        <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.ink }}>{m}</Text>
                        <View style={{ width: '100%', height: 14, borderRadius: 4, backgroundColor: STAGE_TEXT[st].color }} />
                      </Pressable>
                    );
                  })}
                </View>
                <View style={{ backgroundColor: colors.ground, borderRadius: 12, padding: 12, gap: 4 }}>
                  <Text style={{ fontWeight: '700', color: colors.ink }}>{MONTHS[month]} · {taskFor(r.crop, month).title}</Text>
                  <P small>{taskFor(r.crop, month).text}</P>
                </View>
              </View>
            ) : null}
          </Card>
        );
      })}
      </>
      </Columns>
      <Button title="صوّر مشكلة في هذه الأرض" variant="secondary" onPress={() => router.push({ pathname: '/diagnose', params: { subject: 'plant', land: id } })} />
      <MoneyCard scope="land" targetId={id} title="حسابات هذه الأرض هذا الموسم" />
      <Button title="اطلب مهندساً زراعياً لهذه الأرض" variant="secondary"
        onPress={() => router.push({ pathname: '/requests/new', params: { kind: 'agronomist', land: land.id } })} />
      <Button title="حذف الأرض" variant="danger" onPress={del} />
    </Screen>
  );
}
