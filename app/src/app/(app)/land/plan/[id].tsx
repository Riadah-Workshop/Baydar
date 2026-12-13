import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Land3D, pinColor, type Stage3D } from '../../../../components/Land3D';
import { Banner, Button, Card, Chip, Columns, Confidence, H1, H2, Loading, P, Screen } from '../../../../components/ui';
import { useContentWidth } from '../../../../lib/layout';
import { recommend } from '../../../../content/crops';
import { AGRO, dateWords, makePlan } from '../../../../content/planting';
import { govPoint } from '../../../../content/governorates';
import { KIND_LABEL, SPOT_LABELS, loadLandModel } from '../../../../lib/landModel';
import { colors } from '../../../../lib/theme';
import { useLoad } from '../../../../lib/useLoad';
import { getWeather, type Weather } from '../../../../lib/weather';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
const STAGES: { id: Stage3D; t: string }[] = [{ id: 'land', t: '1 · الأرض' }, { id: 'layout', t: '2 · التخطيط' }, { id: 'planted', t: '3 · بعد الزراعة' }];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export default function LandPlan() {
  const { id, crop: cropParam } = useLocalSearchParams<{ id: string; crop?: string }>();
  const w3d = useContentWidth(0.6);
  const { data: m, loading, error } = useLoad(() => loadLandModel(id!), [id]);
  const [cropCode, setCropCode] = useState<string | null>(cropParam ?? null);
  const [prepared, setPrepared] = useState(false);
  const [stage, setStage] = useState<Stage3D>('planted');
  const [weather, setWeather] = useState<Weather | null>(null);

  useEffect(() => {
    if (!m) return;
    const p = m.corners.length ? m.origin : govPoint(m.land.governorate);
    if (p) getWeather(p.lat, p.lon).then((r) => setWeather(r.weather)).catch(() => setWeather(null));
  }, [m]);

  if (loading && !m) return <Screen><Loading /></Screen>;
  if (!m) return <Screen><Banner tone="bad" text={error ?? 'الأرض غير موجودة.'} /></Screen>;
  if (m.poly.length < 3 || !m.grid) {
    return (
      <Screen>
        <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
        <H1>مجسم الأرض وخطة الزراعة</H1>
        <Banner text="امسح الأرض أولاً: حدد 3 زوايا على الأقل بالمشي أو بالأبعاد." />
        <Button title="امسح الأرض" onPress={() => router.replace(`/land/scan/${m.land.id}`)} />
      </Screen>
    );
  }

  const recs = recommend(m.land).filter((r) => AGRO[r.crop.code]);
  const code = cropCode ?? recs[0]?.crop.code;
  const rec = recs.find((r) => r.crop.code === code) ?? recs[0];
  const plan = rec ? makePlan({ crop: rec.crop, land: m.land, poly: m.poly, grid: m.grid, weather, prepared }) : null;
  const pins = m.spots.map((s, i) => ({ p: s.p, label: SPOT_LABELS[i % SPOT_LABELS.length], color: pinColor(s.pt.kind), photo: !!s.pt.photo_url }));
  const now = today();

  return (
    <Screen>
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>مجسم {m.land.name}</H1>
      <P small muted>اختر المحصول، ثم انتقل بين الخطوات لترى الأرض قبل وبعد. اسحب المجسم لتدويره.</P>

      <Columns flex={[3, 2]}>
      <>
      <View style={wrap}>
        {recs.slice(0, 8).map((r) => <Chip key={r.crop.code} label={`${r.crop.name} ${r.fit}%`} selected={rec?.crop.code === r.crop.code} onPress={() => setCropCode(r.crop.code)} />)}
      </View>

      <View style={wrap}>{STAGES.map((s) => <Chip key={s.id} label={s.t} selected={stage === s.id} onPress={() => setStage(s.id)} />)}</View>
      <Land3D poly={m.poly} grid={m.grid} pins={pins} trees={plan?.trees ?? []} rows={plan?.rows ?? []} stage={stage} fieldCrop={plan?.kind === 'field'} width={w3d} height={340} />
      <P small muted>
        {stage === 'land' ? 'الأرض كما هي، بارتفاعاتها الحقيقية والنقاط التي حددتها.'
          : stage === 'layout' ? (plan?.kind === 'tree' ? 'الخطوط المنقطة: اتجاه الصفوف. البقع البنية: مكان كل جورة.' : `الخطوط البنية: اتجاه البذار${plan && plan.rowsPerDrawn > 1 ? `؛ كل خط في الرسم يمثل نحو ${plan.rowsPerDrawn} خطاً حقيقياً` : ''}.`)
          : (plan?.kind === 'tree' ? 'الأشجار في أماكنها بعد الزراعة.' : 'الأرض بعد الإنبات.')}
      </P>

      {m.spots.length ? (
        <Card>
          <H2>النقاط على المجسم</H2>
          {m.spots.map((s, i) => (
            <View key={s.pt.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: pinColor(s.pt.kind), alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 11 }}>{SPOT_LABELS[i % SPOT_LABELS.length]}</Text>
              </View>
              {s.pt.photo_url ? <Image source={{ uri: s.pt.photo_url }} style={{ width: 40, height: 40, borderRadius: 8 }} /> : null}
              <P small style={{ flex: 1 }}>{KIND_LABEL[s.pt.kind]}{s.pt.note ? `: ${s.pt.note}` : ''}</P>
            </View>
          ))}
        </Card>
      ) : null}

      </>
      <>
      {plan ? (
        <>
          <Card>
            <H2>الأرض واتجاه الزراعة</H2>
            <P small>المساحة {Math.round(plan.areaM2).toLocaleString('ar')} م² ({plan.dunam.toFixed(1)} دونم) · الميل {plan.slopePct.toFixed(1)}% · فرق الارتفاع {Math.round(plan.relief)} م</P>
            <P><Text style={{ fontWeight: '700' }}>اتجاه الخطوط: {plan.rowText}. </Text>{plan.rowReason}</P>
            {plan.warnings.map((x) => <Banner key={x} text={x} />)}
            <P small muted>الارتفاعات من نموذج Copernicus الأوروبي (دقة 90 م){plan.elevSource === 'snapshot' ? '، محفوظة لصفحة التجربة' : ''}.</P>
          </Card>

          <Card style={{ borderColor: colors.green, borderWidth: 2 }}>
            <H2>متى تزرع؟</H2>
            <Chip label={prepared ? 'الأرض محضّرة ✓' : 'الأرض محضّرة؟'} selected={prepared} onPress={() => setPrepared(!prepared)} />
            {plan.best?.date ? (
              <>
                <Text style={{ fontSize: 20, fontWeight: '800', color: colors.green }}>{dateWords(plan.best.date)}</Text>
                <P>الوقت: {plan.best.time}</P>
                {plan.best.reasons.map((x) => <P key={x} small>• {x}</P>)}
              </>
            ) : plan.window.inside ? (
              <>
                <P>موسم الزراعة الآن، حتى {dateWords(plan.window.end)}.</P>
                {plan.best ? plan.best.reasons.map((x) => <P key={x} small>• {x}</P>) : <P small muted>جارٍ جلب الطقس لتحديد اليوم والساعة…</P>}
                {!prepared ? <P small>ابدأ التحضير من اليوم، وأقرب موعد للزراعة بعد التحضير: {dateWords(plan.steps.find((s) => s.title.startsWith('يوم'))?.date ?? plan.window.start)}.</P> : null}
              </>
            ) : (
              <P>موسم زراعة {rec.crop.name} يبدأ {dateWords(plan.window.start)} وينتهي {dateWords(plan.window.end)}.</P>
            )}
          </Card>

          <Card>
            <H2>الكميات المطلوبة</H2>
            {plan.quantities.map((q) => (
              <View key={q.label} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.line, gap: 2 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ color: colors.inkSoft, flex: 1 }}>{q.label}</Text>
                  <Text style={{ fontWeight: '800', color: colors.ink }}>{q.value}</Text>
                </View>
                {q.note ? <Text style={{ fontSize: 12, color: colors.muted }}>{q.note}</Text> : null}
              </View>
            ))}
            <P small><Text style={{ fontWeight: '700' }}>طريقة {plan.kind === 'tree' ? 'الزراعة' : 'البذار'}: </Text>{plan.method}{plan.depth ? ` العمق ${plan.depth}.` : ''}</P>
          </Card>

          <Card>
            <H2>الجدول بالتواريخ</H2>
            {plan.steps.map((s) => {
              const past = s.date < now;
              const isToday = s.date === now;
              return (
                <View key={s.title + s.date} style={{ flexDirection: 'row', gap: 10, paddingVertical: 6, opacity: past ? 0.55 : 1 }}>
                  <View style={{ width: 10, borderRadius: 5, backgroundColor: isToday ? colors.wheat : past ? colors.line : colors.greenMid }} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontWeight: '700', color: colors.ink }}>{s.title}{isToday ? ' · اليوم' : ''}</Text>
                    <Text style={{ fontSize: 12.5, color: colors.green, fontWeight: '600' }}>{dateWords(s.date)}{past ? ' (فات موعده: نفّذه الآن إن لم تفعل)' : ''}</Text>
                    <P small>{s.text}</P>
                  </View>
                </View>
              );
            })}
            <Confidence value={Math.min(plan.confidence, rec.confidence)} source={plan.sources} />
            <P small muted>خطة أولية من بيانات أرضك والطقس والمراجع. المهندس الزراعي يراجعها على الأرض، خاصة السماد حسب تحليل التربة.</P>
          </Card>

          <Button title="اطلب مهندساً زراعياً لمراجعة الخطة" variant="secondary"
            onPress={() => router.push({ pathname: '/requests/new', params: { kind: 'agronomist', land: m.land.id } })} />
        </>
      ) : <Banner text="لا خطة لهذا المحصول بعد." />}
      </>
      </Columns>
      <Button title="عدّل المسح أو أضف نقاطاً وصوراً" variant="ghost" onPress={() => router.push(`/land/scan/${m.land.id}`)} />
    </Screen>
  );
}
