import React, { useRef, useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { areaDunam, orderCorners, sidesM, type Boundary, type Corner } from '../../lib/landShape';
import { pickLocation } from '../../lib/location';
import { colors } from '../../lib/theme';
import { Banner, Button } from '../ui';
import { LandMap, type LandMapHandle } from './LandMap';
import type { MapMsg } from './mapHtml';

/**
 * Full-screen map to mark a land's 4 corners: tap on the satellite view, drag to adjust, or stand on a corner
 * and add it from the phone's GPS. Returns the corners in order around the land.
 */
export function BoundaryPicker({ visible, title, center, zoom, initial, others, onDone, onClose }: {
  visible: boolean; title: string; center: Corner; zoom: number; initial: Boundary;
  others: { name: string; corners: Boundary }[];
  onDone: (corners: Boundary) => void; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const map = useRef<LandMapHandle>(null);
  const [pts, setPts] = useState<Boundary>(initial);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const max = Math.max(4, initial.length);
  const onMessage = (m: MapMsg) => {
    if (m.type === 'points') { setPts(m.points); setMsg(null); }
    if (m.type === 'error') setMsg({ t: 'الخريطة تحتاج إلى الإنترنت. أغلقها وسجّل الزوايا بالمشي إليها، أو عد حين يتوفر الاتصال.', ok: false });
  };
  const here = async () => {
    setBusy(true);
    const r = await pickLocation();
    setBusy(false);
    if (!r.ok) { setMsg({ t: r.message, ok: false }); return; }
    map.current?.send({ type: 'add', lat: r.point.lat, lon: r.point.lon });
  };
  const ready = pts.length >= 3 && pts.length >= Math.min(4, max);
  const shape = pts.length === 4 ? orderCorners(pts) : pts; // 4 picked corners are put in order; walked ones keep theirs
  const area = pts.length >= 3 ? areaDunam(shape) : null;
  const sides = pts.length === 4 ? sidesM(shape) : null;
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <View style={{ flex: 1, backgroundColor: colors.ground, paddingTop: insets.top }}>
        <View style={{ paddingHorizontal: 16, paddingVertical: 10, gap: 2 }}>
          <Text style={{ fontSize: 19, fontWeight: '800', color: colors.ink, textAlign: 'right' }}>{title}</Text>
          <Text style={{ fontSize: 13.5, color: colors.muted, textAlign: 'right' }}>اضغط على زوايا الأرض الأربع على صورة القمر الصناعي. أراضيك الأخرى تظهر بخط متقطع.</Text>
        </View>
        <View style={{ flex: 1 }}>
          {visible ? <LandMap ref={map} init={{ center, zoom, points: initial, others, max }} onMessage={onMessage} /> : null}
        </View>
        <View style={{ padding: 12, paddingBottom: 12 + insets.bottom, gap: 8, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.white }}>
          {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}
          <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink, textAlign: 'right' }} accessibilityLiveRegion="polite">
            {pts.length < 4 ? `الزوايا: ${pts.length} من 4` : `المساحة نحو ${area?.toLocaleString('ar')} دونم${sides ? ` · الأضلاع ${sides.map((s) => s.toLocaleString('ar')).join(' / ')} م` : ''}`}
          </Text>
          <Button title="📍 أنا واقف على زاوية: أضفها من موقعي" variant="secondary" onPress={here} loading={busy} disabled={pts.length >= max} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button title="إلغاء" variant="ghost" onPress={onClose} /></View>
            <View style={{ flex: 2 }}><Button title="احفظ الحدود" onPress={() => onDone(shape)} disabled={!ready} /></View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
