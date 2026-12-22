import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Image, Platform, Pressable, Text, View } from 'react-native';
import { Land3D, pinColor } from '../../../../components/Land3D';
import { Banner, Button, Card, Chip, Columns, Explain, Field, H1, H2, Loading, P, Screen } from '../../../../components/ui';
import { useContentWidth } from '../../../../lib/layout';
import { api, type LandPoint } from '../../../../lib/api';
import { confirmAsync } from '../../../../lib/confirm';
import { area, rectangle } from '../../../../lib/geo';
import { KIND_LABEL, SPOT_LABELS, loadLandModel } from '../../../../lib/landModel';
import { parseNumber } from '../../../../lib/phone';
import { colors } from '../../../../lib/theme';
import { errorText, useLoad } from '../../../../lib/useLoad';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
const DIRS: [string, number][] = [['شمال – جنوب', 0], ['شرق – غرب', 90], ['شمال شرق – جنوب غرب', 45], ['شمال غرب – جنوب شرق', 135]];

async function here() {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== 'granted') throw new Error('perm');
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
  return pos.coords;
}

export default function ScanLand() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const w3d = useContentWidth(0.55);
  const { data: m, loading, error, reload } = useLoad(() => loadLandModel(id!), [id]);
  const [kind, setKind] = useState<LandPoint['kind']>('corner');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [len, setLen] = useState('');
  const [wid, setWid] = useState('');
  const [dir, setDir] = useState(0);

  if (loading && !m) return <Screen><Loading /></Screen>;
  if (!m) return <Screen><Banner tone="bad" text={error ?? 'الأرض غير موجودة.'} /></Screen>;
  const nextSeq = kind === 'corner' ? m.corners.length : 10 + m.spots.length;

  const save = async (withPhoto: boolean) => {
    setMsg(null); setBusy(withPhoto ? 'photo' : 'gps');
    try {
      let photo: { uri: string; base64?: string | null } | null = null;
      if (withPhoto) {
        const perm = Platform.OS === 'web' ? { granted: true } : await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) { setMsg({ t: 'لم يُسمح بالكاميرا. يمكنك السماح من إعدادات الهاتف.', ok: false }); return; }
        const r = await ImagePicker.launchCameraAsync({ quality: 0.5, base64: api.mode === 'demo', exif: false });
        if (r.canceled || !r.assets?.[0]) return;
        photo = { uri: r.assets[0].uri, base64: r.assets[0].base64 };
      }
      let c: Location.LocationObjectCoords;
      try { c = await here(); } catch {
        setMsg({ t: 'تعذّر تحديد موقعك. فعّل الموقع واسمح لبيدر به، أو ارسم الأرض بالأبعاد في الأسفل.', ok: false }); return;
      }
      const acc = c.accuracy ?? null;
      await api.addLandPoint({
        land_id: m.land.id, kind, seq: nextSeq, latitude: +c.latitude.toFixed(6), longitude: +c.longitude.toFixed(6),
        altitude_m: c.altitude != null ? Math.round(c.altitude * 10) / 10 : null, accuracy_m: acc != null ? Math.round(acc * 10) / 10 : null, note: note.trim() || null,
      }, photo);
      setNote('');
      setMsg({ t: acc != null && acc > 15 ? `أُضيفت، لكن الدقة ضعيفة (${Math.round(acc)} م). قف في مكان مكشوف لثوانٍ وأعد النقطة إن لزم.` : `أُضيفت النقطة${acc != null ? ` بدقة نحو ${Math.round(acc)} م` : ''}.`, ok: !(acc != null && acc > 15) });
      await reload();
    } catch (e) { setMsg({ t: errorText(e), ok: false }); } finally { setBusy(null); }
  };

  const drawRect = async () => {
    const L = parseNumber(len) ?? NaN, W = parseNumber(wid) ?? NaN;
    if (!(L > 1 && L < 5000 && W > 1 && W < 5000)) { setMsg({ t: 'اكتب الطول والعرض بالمتر.', ok: false }); return; }
    setBusy('rect'); setMsg(null);
    try {
      const c = m.corners.length ? m.origin : m.land.latitude != null && m.land.longitude != null ? { lat: m.land.latitude, lon: m.land.longitude } : m.origin;
      const cs = rectangle(c, L, W, dir);
      await api.replaceCorners(m.land.id, cs.map((p, i) => ({ seq: i, latitude: +p.lat.toFixed(6), longitude: +p.lon.toFixed(6), altitude_m: null, accuracy_m: null, note: null })));
      setMsg({ t: `رُسمت الأرض: ${Math.round(L * W).toLocaleString('ar')} م² (${(L * W / 1000).toFixed(1)} دونم) حول ${m.land.latitude != null ? 'موقع الأرض المحفوظ' : 'مركز المحافظة'}.`, ok: true });
      await reload();
    } catch (e) { setMsg({ t: errorText(e), ok: false }); } finally { setBusy(null); }
  };

  const finish = async () => {
    if (m.corners.length < 3) { setMsg({ t: 'تحتاج 3 زوايا على الأقل لرسم الأرض.', ok: false }); return; }
    try { await api.setLandLocation(m.land.id, +m.origin.lat.toFixed(5), +m.origin.lon.toFixed(5)); } catch { /* location is optional */ }
    router.replace(`/land/plan/${m.land.id}`);
  };
  const del = async (p: LandPoint) => {
    if (!(await confirmAsync('حذف النقطة', `حذف ${KIND_LABEL[p.kind]}${p.kind === 'corner' ? ` ${p.seq + 1}` : ''}؟`, 'احذف'))) return;
    try { await api.deleteLandPoint(p.id); await reload(); } catch (e) { setMsg({ t: errorText(e), ok: false }); }
  };

  return (
    <Screen>
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>مسح الأرض</H1>
      <Explain title="كيف أمسح أرضي؟"><P small>امشِ إلى كل زاوية من زوايا {m.land.name} بالترتيب حول الأرض، واضغط «أضف نقطة». صوّر أيضاً التربة والبئر والصخور والأشجار لتظهر على المجسم.</P></Explain>
      {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}

      <Columns flex={[11, 9]}>
      <>
      {m.grid && m.poly.length >= 3 ? (
        <>
          <Land3D poly={m.poly} grid={m.grid} stage="land" width={w3d} height={280}
            pins={[...m.corners.map((c, i) => ({ p: m.poly[i], label: String(i + 1), color: pinColor('corner') })),
              ...m.spots.map((s, i) => ({ p: s.p, label: SPOT_LABELS[i % SPOT_LABELS.length], color: pinColor(s.pt.kind), photo: !!s.pt.photo_url }))]} />
          <P small>المساحة المرسومة: {Math.round(area(m.poly)).toLocaleString('ar')} م² ({(area(m.poly) / 1000).toFixed(1)} دونم){m.land.area_dunam ? ` · المسجلة ${m.land.area_dunam} دونم` : ''}</P>
        </>
      ) : <Banner text={`أضف ${3 - m.corners.length} ${m.corners.length === 2 ? 'زاوية' : 'زوايا'} أخرى على الأقل ليظهر المجسم.`} />}

      {m.points.length ? (
        <Card>
          <H2>النقاط ({m.points.length})</H2>
          {m.points.map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: pinColor(p.kind), alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 11 }}>{p.kind === 'corner' ? p.seq + 1 : '•'}</Text>
              </View>
              {p.photo_url ? <Image source={{ uri: p.photo_url }} style={{ width: 44, height: 44, borderRadius: 8 }} accessibilityLabel="صورة النقطة" /> : null}
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', color: colors.ink }}>{KIND_LABEL[p.kind]}{p.note ? `: ${p.note}` : ''}</Text>
                <Text style={{ fontSize: 12, color: colors.muted }}>{p.accuracy_m != null ? `دقة ${Math.round(p.accuracy_m)} م` : 'مرسومة بالأبعاد'}{p.altitude_m != null ? ` · ارتفاع ${Math.round(p.altitude_m)} م` : ''}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="حذف النقطة" onPress={() => del(p)} style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: colors.badInk, fontWeight: '700' }}>حذف</Text>
              </Pressable>
            </View>
          ))}
        </Card>
      ) : null}
      </>
      <>
      <Card>
        <H2>نقطة جديدة</H2>
        <View style={wrap}>{(Object.keys(KIND_LABEL) as LandPoint['kind'][]).map((k) => <Chip key={k} label={KIND_LABEL[k]} selected={kind === k} onPress={() => setKind(k)} />)}</View>
        {kind !== 'corner' ? <Field label="وصف قصير (اختياري)" value={note} onChangeText={setNote} maxLength={200} placeholder="مثال: تربة حمراء عميقة" /> : null}
        <Button title={kind === 'corner' ? `أضف الزاوية ${m.corners.length + 1} من موقعي الآن` : `أضف «${KIND_LABEL[kind]}» من موقعي الآن`} onPress={() => save(false)} loading={busy === 'gps'} />
        <Button title="صوّر وأضف النقطة" variant="secondary" onPress={() => save(true)} loading={busy === 'photo'} />
        <Explain title="دقة الموقع وخصوصية الصور"><P small>دقة GPS الهاتف 3–10 م في مكان مكشوف. الصور تُحفظ في مكان خاص لا يراه إلا أنت والمختص الذي تطلبه.</P></Explain>
      </Card>


      <Card>
        <H2>لا تستطيع المشي حول الأرض؟ ارسمها بالأبعاد</H2>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="الطول (م)" value={len} onChangeText={setLen} keyboardType="decimal-pad" /></View>
          <View style={{ flex: 1 }}><Field label="العرض (م)" value={wid} onChangeText={setWid} keyboardType="decimal-pad" /></View>
        </View>
        <P small>اتجاه الطول</P>
        <View style={wrap}>{DIRS.map(([t, d]) => <Chip key={t} label={t} selected={dir === d} onPress={() => setDir(d)} />)}</View>
        <Button title="ارسم الأرض" variant="secondary" onPress={drawRect} loading={busy === 'rect'} />
        <Explain title="ماذا يفعل هذا الزر؟"><P small>يستبدل الزوايا الحالية بمستطيل حول موقع الأرض. المشي بالـ GPS أدق للأراضي غير المنتظمة.</P></Explain>
      </Card>

      <Button title="اعرض المجسم وخطة الزراعة" onPress={finish} />
      </>
      </Columns>
    </Screen>
  );
}
