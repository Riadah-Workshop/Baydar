import React from 'react';
import { Linking, Modal, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { areaDunam, centroid, googleCornersUrl, googlePinUrl, sidesM, type Boundary } from '../../lib/landShape';
import { alignRight, colors } from '../../lib/theme';
import { Button, Chip } from '../ui';
import { LandMap } from './LandMap';

const metres = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)} كم` : `${Math.round(m)} م`);

/**
 * The land full screen on the satellite view: the shape with every corner numbered, each side's length on it and
 * the area in the middle (like a measuring tool), with the corners' coordinates and links to Google.
 */
export function LandViewer({ visible, title, corners, onKml, onClose }: {
  visible: boolean; title: string; corners: Boundary; onKml: () => void; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  if (corners.length < 3) return null;
  const sides = sidesM(corners);
  const perimeter = sides.reduce((a, x) => a + x, 0);
  const g = googleCornersUrl(corners);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <View style={{ flex: 1, backgroundColor: colors.ground, paddingTop: insets.top }}>
        <View style={{ paddingHorizontal: 16, paddingVertical: 10, gap: 2 }}>
          <Text style={{ fontSize: 19, fontWeight: '800', color: colors.ink, ...alignRight }}>{title}</Text>
          <Text style={{ fontSize: 14, color: colors.inkSoft, ...alignRight }} accessibilityLiveRegion="polite">
            {corners.length} زوايا · المساحة {areaDunam(corners).toLocaleString('ar')} دونم · المحيط {metres(perimeter)}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          {visible ? <LandMap init={{ center: centroid(corners), zoom: 17, points: corners, others: [], max: corners.length, view: true }} onMessage={() => undefined} /> : null}
        </View>
        <ScrollView style={{ maxHeight: 300, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.white }}
          contentContainerStyle={{ padding: 12, paddingBottom: 12 + insets.bottom, gap: 8 }}>
          {corners.map((c, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ flex: 1, color: colors.inkSoft, ...alignRight }}>
                الزاوية {i + 1}: {`\u2066${c[0].toFixed(6)}, ${c[1].toFixed(6)}\u2069`} · إلى {(i + 1) % corners.length + 1}: {metres(sides[i])}
              </Text>
              <Chip label="قوقل" selected={false} onPress={() => Linking.openURL(googlePinUrl(c))} />
            </View>
          ))}
          <Button title={`كل الزوايا كنقاط في خرائط قوقل${g.shown < corners.length ? ` (أول ${g.shown})` : ''}`} variant="secondary" onPress={() => Linking.openURL(g.url)} />
          <Button title="الشكل كاملاً بالقياسات في قوقل إيرث (KML)" variant="secondary" onPress={onKml} />
          <Button title="إغلاق" variant="ghost" onPress={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}
