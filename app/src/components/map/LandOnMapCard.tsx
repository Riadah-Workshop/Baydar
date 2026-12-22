import React, { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import Svg, { Circle, Polygon, Text as SvgText } from 'react-native-svg';
import { govPoint } from '../../content/governorates';
import { api, type Land } from '../../lib/api';
import { areaDunam, centroid, googleMapsUrl, googlePinUrl, landKml, sidesM, type Boundary, type Corner } from '../../lib/landShape';
import { myLandPlaces } from '../../lib/myLands';
import { shareTextFile } from '../../lib/shareFile';
import { colors, alignRight } from '../../lib/theme';
import { errorText, useLoad } from '../../lib/useLoad';
import { Banner, Button, Card, Chip, Explain, H2, P } from '../ui';
import { BoundaryPicker } from './BoundaryPicker';

/** The land's outline drawn to scale, north up. */
function Outline({ b, size = 150 }: { b: Boundary; size?: number }) {
  const lat0 = b.reduce((s, p) => s + p[0], 0) / b.length, k = Math.cos((lat0 * Math.PI) / 180);
  const xy = b.map((p) => [p[1] * k, -p[0]]);
  const xs = xy.map((p) => p[0]), ys = xy.map((p) => p[1]);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
  const pad = 18, sc = (size - pad * 2) / span;
  const pts = xy.map((p) => [pad + (p[0] - Math.min(...xs)) * sc, pad + (p[1] - Math.min(...ys)) * sc]);
  return (
    <Svg width={size} height={size} accessibilityLabel="شكل الأرض">
      <Polygon points={pts.map((p) => p.join(',')).join(' ')} fill="#E5B45A55" stroke={colors.wheat} strokeWidth={2.5} />
      {pts.map((p, i) => (
        <React.Fragment key={i}>
          <Circle cx={p[0]} cy={p[1]} r={10} fill={colors.green} />
          <SvgText x={p[0]} y={p[1] + 4} fontSize={11} fontWeight="bold" fill="#fff" textAnchor="middle">{i + 1}</SvgText>
        </React.Fragment>
      ))}
      <SvgText x={size - 10} y={14} fontSize={11} fill={colors.muted} textAnchor="middle">ش</SvgText>
    </Svg>
  );
}

/** Land page: its boundary, links to open it in Google Maps / Google Earth, and editing on the map. */
export function LandOnMapCard({ land, onChanged }: { land: Land; onChanged: () => void }) {
  const { data: places, reload } = useLoad(() => myLandPlaces(), [land.id, land.latitude, land.longitude]);
  const corners = places?.find((x) => x.id === land.id)?.corners ?? [];
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const centre: Corner | null = corners.length >= 3 ? centroid(corners) : land.latitude != null && land.longitude != null ? [land.latitude, land.longitude] : null;
  const g = govPoint(land.governorate);
  const start: { c: Corner; z: number } = centre ? { c: centre, z: corners.length >= 3 ? 17 : 16 } : g ? { c: [g.lat, g.lon], z: 11 } : { c: [35, 38.5], z: 7 };

  const save = async (b: Boundary) => {
    setOpen(false); setMsg(null);
    try {
      await api.replaceCorners(land.id, b.map((c, i) => ({ seq: i, latitude: c[0], longitude: c[1], altitude_m: null, accuracy_m: null, note: null })));
      setMsg({ t: 'حُفظت حدود الأرض.', ok: true }); reload(); onChanged();
    } catch (e) { setMsg({ t: errorText(e), ok: false }); }
  };
  const kml = async () => {
    try {
      const name = `${land.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'ارض'}.kml`;
      await shareTextFile(name, landKml(land.name, corners, [land.governorate, land.village].filter(Boolean).join(' · ')), 'application/vnd.google-earth.kml+xml', 'com.google.earth.kml');
    } catch (e) { setMsg({ t: errorText(e), ok: false }); }
  };

  return (
    <Card>
      <H2>الأرض على الخريطة</H2>
      {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}
      {corners.length >= 3 ? (
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Outline b={corners} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontWeight: '800', fontSize: 18, color: colors.ink, ...alignRight }}>{areaDunam(corners).toLocaleString('ar')} دونم</Text>
            <P small>{corners.length} زوايا · الأضلاع {sidesM(corners).map((s) => s.toLocaleString('ar')).join(' / ')} م</P>
            <P small muted>المساحة من الزوايا، وقد تختلف قليلاً عن المسجلة.</P>
          </View>
        </View>
      ) : <Explain title="لم تُحدد حدود الأرض بعد"><P small>لم تُحدد حدود هذه الأرض بعد. حدّد زواياها الأربع على الخريطة لتُحسب مساحتها ويُعرف موقعها بالضبط.</P></Explain>}
      <Button title={corners.length >= 3 ? '🗺 عدّل الحدود على الخريطة' : '🗺 حدّد الأرض على الخريطة'} variant="secondary" onPress={() => setOpen(true)} />
      {centre ? <Button title="افتح الأرض في خرائط قوقل" variant="secondary" onPress={() => Linking.openURL(googleMapsUrl(centre))} /> : null}
      {corners.length >= 3 ? (
        <>
          <P small>افتح أي زاوية في قوقل:</P>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {corners.map((c, i) => <Chip key={i} label={`الزاوية ${i + 1}`} selected={false} onPress={() => Linking.openURL(googlePinUrl(c))} />)}
          </View>
          <Button title="ملف الأرض لقوقل إيرث (KML)" variant="ghost" onPress={kml} />
          <Explain title="ما الفرق بين قوقل وملف KML؟"><P small>خرائط قوقل تفتح الموقع فقط؛ ملف KML يُظهر حدود الأرض كاملة في Google Earth أو My Maps.</P></Explain>
        </>
      ) : null}
      <BoundaryPicker visible={open} title={land.name} center={start.c} zoom={start.z} initial={corners}
        others={(places ?? []).filter((x) => x.id !== land.id).map((x) => ({ name: x.name, corners: x.corners }))}
        onClose={() => setOpen(false)} onDone={save} />
    </Card>
  );
}
