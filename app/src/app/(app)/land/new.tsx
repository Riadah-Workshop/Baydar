import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Chip, Explain, Field, H1, H2, Loading, P, Screen } from '../../../components/ui';
import { ZONES, govPoint } from '../../../content/governorates';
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
import { BoundaryPicker } from '../../../components/map/BoundaryPicker';
import { areaDunam, centroid, duplicateText, sameLand, type Boundary, type Corner } from '../../../lib/landShape';
import { myLandPlaces } from '../../../lib/myLands';
import { AppError } from '../../../lib/api/types';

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
  const [city, setCity] = useState(initial ? initial.city ?? '' : profile?.city ?? '');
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
  // corners: picked on the map (or walked earlier with GPS); `null` until loaded when editing
  const { data: places } = useLoad(() => myLandPlaces(), []);
  const mineBefore = initial ? places?.find((x) => x.id === initial.id)?.corners ?? [] : [];
  const [corners, setCorners] = useState<Boundary | null>(null);
  const shape = corners ?? mineBefore;
  const [mapOpen, setMapOpen] = useState(false);
  const others = (places ?? []).filter((x) => x.id !== initial?.id);
  const mapCenter: { c: Corner; z: number } = shape.length >= 3 ? { c: centroid(shape), z: 17 }
    : point ? { c: [point.lat, point.lon], z: 16 }
    : (() => { const g = govPoint(gov, profile?.country); return g ? { c: [g.lat, g.lon] as Corner, z: 11 } : { c: [35.0, 38.5] as Corner, z: 7 }; })();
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
    const where = corners && corners.length >= 3 ? centroid(corners) : point ? [point.lat, point.lon] as Corner : null;
    // the same land twice? (the server checks again)
    const nameChanged = !initial || name.trim().toLowerCase() !== initial.name.trim().toLowerCase();
    const placeChanged = !initial || corners != null || where?.[0] !== initial.latitude || where?.[1] !== initial.longitude;
    for (const o of others) {
      const what = sameLand({ id: initial?.id ?? '', name, latitude: where?.[0] ?? null, longitude: where?.[1] ?? null, corners: corners ?? [] }, o, nameChanged, placeChanged);
      if (what) { setError(duplicateText(o.name, what)); return; }
    }
    setBusy(true);
    const cornerRows = (b: Boundary) => b.map((c, i) => ({ seq: i, latitude: c[0], longitude: c[1], altitude_m: null, accuracy_m: null, note: null }));
    try {
      const fields = {
        name: name.trim(), governorate: gov || null, city: city.trim() || null, village: village.trim() || null, area_dunam: a,
        irrigation: irr, stability_zone: zone, soil_ph: p, soil_ec: e, organic_matter: o,
        texture, previous_crops: prev, latitude: where?.[0] ?? null, longitude: where?.[1] ?? null,
      };
      if (initial) {
        await api.updateLand(initial.id, fields);
        if (corners) await api.replaceCorners(initial.id, cornerRows(corners));
        router.back(); return;
      }
      const land = await api.createLand(fields);
      if (corners) {
        try { await api.replaceCorners(land.id, cornerRows(corners)); }
        catch (err) {
          // the corners were refused (e.g. they cover another land): do not leave a half-saved land behind
          if (!(err instanceof AppError && err.code === 'network')) await api.deleteLand(land.id).catch(() => {});
          throw err;
        }
      }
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
      <PlacePicker lockCountry country={profile?.country ?? 'SY'} region={gov || null}
        onRegion={(r) => { setGov(r); setZone(regionZone(profile?.country, r) ?? zone); }}
        city={city} onCity={setCity} place={village} onPlace={setVillage} placeLabel="اسم المكان (القرية أو الحي) — اختياري" />
      <Button title={point ? 'تم تحديد موقع الأرض ✓ (اضغط لتحديثه)' : 'حدد موقع الأرض من هاتفي (اختياري)'} variant="secondary"
        onPress={async () => { setLocMsg(null); const r = await pickLocation(); if (r.ok) setPoint(r.point); setLocMsg(r.message); }} />
      {locMsg ? <P small muted>{locMsg}</P> : <Explain title="لماذا أحدد موقعي الآن؟"><P small>قف في أرضك واضغط الزر ليكون الطقس والتوصيات لأرضك بالضبط. بدونه نستخدم طقس مركز المحافظة.</P></Explain>}
      <H2>حدود الأرض على الخريطة</H2>
      {shape.length >= 3 ? (
        <>
          <Banner tone="good" text={`محددة بـ ${shape.length} زوايا · نحو ${areaDunam(shape).toLocaleString('ar')} دونم${corners ? ' · ستُحفظ مع الأرض' : ''}`} />
          <Button title="🗺 عدّل الحدود على الخريطة" variant="secondary" onPress={() => setMapOpen(true)} />
          <Button title="امسح الحدود" variant="ghost" onPress={() => setCorners([])} />
        </>
      ) : (
        <>
          <Button title="🗺 حدّد زوايا الأرض الأربع على الخريطة" variant="secondary" onPress={() => setMapOpen(true)} />
          <Explain title="لست في أرضك الآن؟"><P small>لست في أرضك الآن؟ اضغط على زواياها الأربع على صورة القمر الصناعي، فنحسب المساحة ونحدد موقعها.</P></Explain>
        </>
      )}
      <BoundaryPicker visible={mapOpen} title={name.trim() || 'أرض جديدة'} center={mapCenter.c} zoom={mapCenter.z} initial={shape}
        others={others.map((x) => ({ name: x.name, corners: x.corners }))} onClose={() => setMapOpen(false)}
        onDone={(b) => { setCorners(b); setMapOpen(false); if (!area || (initial && shape.length >= 3 && num(area) === areaDunam(shape))) setArea(String(areaDunam(b))); }} />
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
      {error ? <Banner tone="bad" text={error} /> : null}
      <Button title={initial ? 'احفظ التعديلات' : 'احفظ واعرض التوصيات'} onPress={save} loading={busy} />
    </Screen>
  );
}
