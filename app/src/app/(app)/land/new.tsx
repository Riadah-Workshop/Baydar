import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Chip, Field, H1, H2, P, Screen } from '../../../components/ui';
import { ZONES } from '../../../content/governorates';
import { regionZone } from '../../../content/places';
import { PlacePicker } from '../../../components/PlacePicker';
import { CROPS } from '../../../content/crops';
import { api, type Irrigation, type Land } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { toLatinDigits } from '../../../lib/phone';
import { errorText } from '../../../lib/useLoad';
import { pickLocation } from '../../../lib/location';

const num = (s: string) => { const v = parseFloat(toLatinDigits(s).replace(',', '.')); return Number.isFinite(v) ? v : null; };
const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };

export default function NewLand() {
  const { profile } = useAuth();
  const [name, setName] = useState('');
  const [gov, setGov] = useState(profile?.governorate ?? '');
  const [village, setVillage] = useState(profile?.village ?? '');
  const [area, setArea] = useState('');
  const [irr, setIrr] = useState<Irrigation>('rainfed');
  const [zone, setZone] = useState<number>(regionZone(profile?.country, profile?.governorate) ?? 2);
  const [ph, setPh] = useState('');
  const [ec, setEc] = useState('');
  const [om, setOm] = useState('');
  const [texture, setTexture] = useState<Land['texture']>(null);
  const [prev, setPrev] = useState<string[]>([]);
  const [point, setPoint] = useState<{ lat: number; lon: number } | null>(null);
  const [locMsg, setLocMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setError(null);
    if (!name.trim()) { setError('اكتب اسماً للأرض، مثل «الحقل الشمالي».'); return; }
    const p = ph ? num(ph) : null, e = ec ? num(ec) : null;
    if (ph && (p == null || p < 3 || p > 11)) { setError('قيمة pH بين 3 و11.'); return; }
    if (ec && (e == null || e < 0 || e > 100)) { setError('قيمة الملوحة غير صحيحة.'); return; }
    setBusy(true);
    try {
      const land = await api.createLand({
        name: name.trim(), governorate: gov || null, village: village.trim() || null, area_dunam: area ? num(area) : null,
        irrigation: irr, stability_zone: zone, soil_ph: p, soil_ec: e, organic_matter: om ? num(om) : null,
        texture, previous_crops: prev, latitude: point?.lat ?? null, longitude: point?.lon ?? null,
      });
      router.replace(`/land/${land.id}`);
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>أرض جديدة</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      <Field label="اسم الأرض" value={name} onChangeText={setName} maxLength={60} />
      <PlacePicker lockCountry country={profile?.country ?? 'SY'} region={gov || null} regionTitle="المكان"
        onRegion={(r) => { setGov(r); setZone(regionZone(profile?.country, r) ?? zone); }} />
      <Field label="القرية (اختياري)" value={village} onChangeText={setVillage} />
      <Button title={point ? 'تم تحديد موقع الأرض ✓' : 'حدد موقع الأرض من هاتفي (اختياري)'} variant="secondary"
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
      <Field label="الملوحة EC (dS/m)" value={ec} onChangeText={setEc} keyboardType="decimal-pad" placeholder="مثال: 2.1" />
      <Field label="المادة العضوية %" value={om} onChangeText={setOm} keyboardType="decimal-pad" />
      <View style={wrap}>
        {([['clay', 'طينية'], ['loam', 'لومية'], ['sandy', 'رملية'], ['silty', 'سلتية']] as const).map(([k, t]) => (
          <Chip key={k} label={t} selected={texture === k} onPress={() => setTexture(texture === k ? null : k)} />
        ))}
      </View>
      <H2>ماذا زرعت العام الماضي؟</H2>
      <View style={wrap}>
        {CROPS.filter((c) => c.kind === 'field').map((c) => (
          <Chip key={c.code} label={c.name} selected={prev.includes(c.code)} onPress={() => setPrev(prev.includes(c.code) ? prev.filter((x) => x !== c.code) : [...prev, c.code])} />
        ))}
      </View>
      <Button title="احفظ واعرض التوصيات" onPress={save} loading={busy} />
    </Screen>
  );
}
