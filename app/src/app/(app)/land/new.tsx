import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Chip, Field, H1, H2, Loading, P, Screen } from '../../../components/ui';
import { ZONES } from '../../../content/governorates';
import { regionZone } from '../../../content/places';
import { PlacePicker } from '../../../components/PlacePicker';
import { HowToBox } from '../../../components/HowToBox';
import { HOW_EC, HOW_OM, HOW_PH, HOW_TEXTURE, OM_LEVELS, omLevel } from '../../../content/soilTests';
import { CROPS } from '../../../content/crops';
import { api, type Irrigation, type Land } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { parseNumber } from '../../../lib/phone';
import { errorText, useLoad } from '../../../lib/useLoad';
import { pickLocation } from '../../../lib/location';

const num = parseNumber;
const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };

const str = (n: number | null | undefined) => (n == null ? '' : String(n));

/** New land, or `?id=` to edit one (name, place, water, soil test…). */
export default function LandFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, loading } = useLoad(async () => (id ? api.getLand(id) : null), [id]);
  if (id && loading && !data) return <Screen><Loading /></Screen>;
  if (id && !data) return <Screen><Banner tone="bad" text="الأرض غير موجودة." /></Screen>;
  return <LandForm initial={data ?? undefined} />;
}

function LandForm({ initial }: { initial?: Land }) {
  const { profile } = useAuth();
  const [name, setName] = useState(initial?.name ?? '');
  const [gov, setGov] = useState(initial ? initial.governorate ?? '' : profile?.governorate ?? '');
  const [village, setVillage] = useState(initial ? initial.village ?? '' : profile?.village ?? '');
  const [area, setArea] = useState(str(initial?.area_dunam));
  const [irr, setIrr] = useState<Irrigation>(initial?.irrigation ?? 'rainfed');
  const [zone, setZone] = useState<number>(initial?.stability_zone ?? regionZone(profile?.country, profile?.governorate) ?? 2);
  const [ph, setPh] = useState(str(initial?.soil_ph));
  const [ec, setEc] = useState(str(initial?.soil_ec));
  const [om, setOm] = useState(str(initial?.organic_matter));
  const [texture, setTexture] = useState<Land['texture']>(initial?.texture ?? null);
  const [prev, setPrev] = useState<string[]>(initial?.previous_crops ?? []);
  const [point, setPoint] = useState<{ lat: number; lon: number } | null>(
    initial?.latitude != null && initial.longitude != null ? { lat: initial.latitude, lon: initial.longitude } : null);
  const [locMsg, setLocMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setError(null);
    if (!name.trim()) { setError('اكتب اسماً للأرض، مثل «الحقل الشمالي».'); return; }
    const p = ph ? num(ph) : null, e = ec ? num(ec) : null;
    if (ph && (p == null || p < 3 || p > 11)) { setError('قيمة pH بين 3 و11.'); return; }
    if (ec && (e == null || e < 0 || e > 100)) { setError('قيمة الملوحة غير صحيحة.'); return; }
    const o = om ? num(om) : null, a = area ? num(area) : null;
    if (om && (o == null || o < 0 || o > 100)) { setError('المادة العضوية نسبة بين 0 و100.'); return; }
    if (area && (a == null || a <= 0)) { setError('المساحة رقم أكبر من صفر.'); return; }
    setBusy(true);
    try {
      const fields = {
        name: name.trim(), governorate: gov || null, village: village.trim() || null, area_dunam: a,
        irrigation: irr, stability_zone: zone, soil_ph: p, soil_ec: e, organic_matter: o,
        texture, previous_crops: prev, latitude: point?.lat ?? null, longitude: point?.lon ?? null,
      };
      if (initial) { await api.updateLand(initial.id, fields); router.back(); return; }
      const land = await api.createLand(fields);
      router.replace(`/land/${land.id}`);
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>{initial ? `تعديل ${initial.name}` : 'أرض جديدة'}</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      <Field label="اسم الأرض" value={name} onChangeText={setName} maxLength={60} />
      <PlacePicker lockCountry country={profile?.country ?? 'SY'} region={gov || null} regionTitle="المكان"
        onRegion={(r) => { setGov(r); setZone(regionZone(profile?.country, r) ?? zone); }} />
      <Field label="القرية (اختياري)" value={village} onChangeText={setVillage} />
      <Button title={point ? 'تم تحديد موقع الأرض ✓ (اضغط لتحديثه)' : 'حدد موقع الأرض من هاتفي (اختياري)'} variant="secondary"
        onPress={async () => { setLocMsg(null); const r = await pickLocation(); if (r.ok) setPoint(r.point); setLocMsg(r.message); }} />
      {locMsg ? <P small muted>{locMsg}</P> : <P small muted>قف في أرضك واضغط الزر ليكون الطقس والتوصيات لأرضك بالضبط. بدونه نستخدم طقس مركز المحافظة.</P>}
      <Field label="المساحة بالدونم (اختياري)" value={area} onChangeText={setArea} keyboardType="decimal-pad" />
      <H2>مصدر الماء</H2>
      <View style={wrap}>
        {([['rainfed', 'بعلي (مطر فقط)'], ['well', 'بئر'], ['river', 'نهر أو قناة'], ['drip', 'ري بالتنقيط']] as const).map(([k, t]) => (
          <Chip key={k} label={t} selected={irr === k} onPress={() => setIrr(k)} />
        ))}
      </View>
      <H2>منطقة الاستقرار</H2>
      <P small muted>اخترنا تقديراً حسب محافظتك. غيّرها إذا كنت تعرف منطقتك.</P>
      <View style={wrap}>{[1, 2, 3, 4, 5].map((z) => <Chip key={z} label={ZONES[z]} selected={zone === z} onPress={() => setZone(z)} />)}</View>
      <H2>تحليل التربة (اختياري لكنه يرفع دقة التوصية)</H2>
      <Field label="الحموضة pH" value={ph} onChangeText={setPh} keyboardType="decimal-pad" placeholder="مثال: 7.8" />
      <HowToBox how={HOW_PH} />
      <Field label="الملوحة EC (dS/m)" value={ec} onChangeText={setEc} keyboardType="decimal-pad" placeholder="مثال: 2.1" />
      <HowToBox how={HOW_EC} />
      <H2>المادة العضوية</H2>
      <P small muted>اختر التقدير الأقرب، أو اكتب الرقم من نتيجة المختبر.</P>
      <View style={wrap}>
        {OM_LEVELS.map((l, i) => (
          <Chip key={l.label} label={l.label} selected={omLevel(om ? num(om) : null) === i} onPress={() => setOm(String(l.value))} />
        ))}
      </View>
      {omLevel(om ? num(om) : null) != null ? <P small muted>{OM_LEVELS[omLevel(om ? num(om) : null)!].hint}</P> : null}
      <Field label="المادة العضوية % (من المختبر، اختياري)" value={om} onChangeText={setOm} keyboardType="decimal-pad" />
      <HowToBox how={HOW_OM} />
      <H2>نوع التربة</H2>
      <View style={wrap}>
        {([['clay', 'طينية'], ['loam', 'لومية'], ['sandy', 'رملية'], ['silty', 'سلتية']] as const).map(([k, t]) => (
          <Chip key={k} label={t} selected={texture === k} onPress={() => setTexture(texture === k ? null : k)} />
        ))}
      </View>
      <HowToBox how={HOW_TEXTURE} />
      <H2>ماذا زرعت العام الماضي؟</H2>
      <View style={wrap}>
        {CROPS.filter((c) => c.kind === 'field').map((c) => (
          <Chip key={c.code} label={c.name} selected={prev.includes(c.code)} onPress={() => setPrev(prev.includes(c.code) ? prev.filter((x) => x !== c.code) : [...prev, c.code])} />
        ))}
      </View>
      <Button title={initial ? 'احفظ التعديلات' : 'احفظ واعرض التوصيات'} onPress={save} loading={busy} />
    </Screen>
  );
}
