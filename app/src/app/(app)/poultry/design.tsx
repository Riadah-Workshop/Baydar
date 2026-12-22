import { router } from 'expo-router';
import React, { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { Button, Card, Chip, Confidence, Explain, Field, H1, H2, P, Screen } from '../../../components/ui';
import { SYSTEM_LABEL, VENT_LABEL, designHouse, type Design } from '../../../content/poultry';
import type { PoultrySystem, Ventilation } from '../../../lib/api';
import { toLatinDigits } from '../../../lib/phone';
import { colors } from '../../../lib/theme';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
const fmt = (n: number) => Math.round(n).toLocaleString('ar');

/** Top view of the house: long axis east–west, fans at the west end, pads at the east end (tunnel). */
function Plan({ d, system, vent, width }: { d: Design; system: PoultrySystem; vent: Ventilation; width: number }) {
  const W = width, H = Math.max(140, Math.min(220, (W * d.width) / d.length + 60));
  const pad = 30, iw = W - pad * 2, ih = H - 60;
  const rows = system === 'cage' ? d.rows : 0;
  const lampsX = Math.min(14, Math.max(3, Math.round(d.length / d.lampSpacing / 2)));
  return (
    <Svg width={W} height={H} accessibilityLabel={`مخطط علوي لعنبر ${d.length} في ${d.width} متر`}>
      <Rect x={pad} y={28} width={iw} height={ih} rx={6} fill="#FFFFFF" stroke={colors.ink} strokeWidth={2} />
      {Array.from({ length: rows }).map((_, i) => {
        const y = 28 + ((i + 1) * ih) / (rows + 1) - 6;
        return <Rect key={i} x={pad + 18} y={y} width={iw - 36} height={12} rx={3} fill={colors.wheat} opacity={0.75} />;
      })}
      {system !== 'cage' ? (
        <G>
          <Rect x={pad + 12} y={36} width={iw - 24} height={10} rx={3} fill={colors.wheat} opacity={0.7} />
          <Rect x={pad + 12} y={28 + ih - 18} width={iw - 24} height={10} rx={3} fill={colors.wheat} opacity={0.7} />
          <Line x1={pad + 20} y1={28 + ih / 2} x2={pad + iw - 20} y2={28 + ih / 2} stroke={colors.greenMid} strokeWidth={3} strokeDasharray="6 6" />
        </G>
      ) : null}
      {Array.from({ length: lampsX }).map((_, i) => (
        <Circle key={i} cx={pad + ((i + 0.5) * iw) / lampsX} cy={28 + ih / 2} r={3.5} fill="#F2C94C" stroke={colors.ink} strokeWidth={0.8} />
      ))}
      {vent !== 'natural' ? (
        Array.from({ length: Math.min(8, Math.max(1, d.fans)) }).map((_, i, a) => (
          <Rect key={i} x={pad - 10} y={28 + ((i + 0.5) * ih) / a.length - 7} width={10} height={14} rx={2} fill={colors.green} />
        ))
      ) : (
        <G>
          <Line x1={pad + 10} y1={28} x2={pad + iw - 10} y2={28} stroke="#7FB3D5" strokeWidth={4} strokeDasharray="14 10" />
          <Line x1={pad + 10} y1={28 + ih} x2={pad + iw - 10} y2={28 + ih} stroke="#7FB3D5" strokeWidth={4} strokeDasharray="14 10" />
        </G>
      )}
      {vent === 'tunnel' ? <Rect x={pad + iw} y={34} width={8} height={ih - 12} fill="#7FB3D5" /> : null}
      <SvgText x={pad} y={18} fontSize={11} fill={colors.inkSoft}>غرب</SvgText>
      <SvgText x={pad + iw - 22} y={18} fontSize={11} fill={colors.inkSoft}>شرق</SvgText>
      <SvgText x={W / 2 - 40} y={H - 10} fontSize={12} fill={colors.ink}>{`${d.length} م × ${d.width} م`}</SvgText>
    </Svg>
  );
}

export default function Designer() {
  const { width } = useWindowDimensions();
  const [birds, setBirds] = useState('10000');
  const [system, setSystem] = useState<PoultrySystem>('cage');
  const [vent, setVent] = useState<Ventilation>('tunnel');
  const n = parseInt(toLatinDigits(birds), 10);
  const valid = Number.isFinite(n) && n >= 100 && n <= 500000;
  const d = valid ? designHouse({ birds: n, system, ventilation: vent }) : null;
  const planW = Math.min(width, 720) - 64;

  const rows: [string, string][] = d ? [
    ['المساحة', `${fmt(d.areaM2)} م²`],
    ['الأبعاد', `${d.length} م طولاً × ${d.width} م عرضاً، ارتفاع ${d.height} م`],
    ...(system === 'cage' ? [['صفوف الأقفاص', `${d.rows} صفوف بطول العنبر`] as [string, string]] : []),
    ['المعالف', `${fmt(d.feederM)} م (10 سم لكل طير)`],
    ['الحلمات', `${fmt(d.nipples)} حلمة (واحدة لكل 8 طيور)`],
    ...(d.nests ? [['أعشاش البيض', `${fmt(d.nests)} عش (عش لكل 5 دجاجات)`] as [string, string]] : []),
    ...(d.perchM ? [['المجاثم', `${fmt(d.perchM)} م`] as [string, string]] : []),
    ['التهوية', `من ${fmt(d.minAirM3h)} م³/ساعة شتاءً إلى ${fmt(d.maxAirM3h)} م³/ساعة صيفاً`],
    ...(d.fans ? [['المراوح', `${d.fans} مروحة قطر 1.27 م (نحو 35,000 م³/ساعة لكل منها)`] as [string, string]] : []),
    ...(d.padM2 ? [['خلايا التبريد', `${d.padM2} م² بسماكة 15 سم`] as [string, string]] : []),
    ['الإضاءة', `${d.lamps} لمبة LED قدرة 9 واط تقريباً، بين كل لمبتين ${d.lampSpacing} م (20 لوكس)`],
    ['الماء', `${fmt(d.waterLday)} لتر يومياً، وخزان ${fmt(d.waterTankL)} لتر (يومان في الصيف)`],
    ['العلف', `${fmt(d.feedKgDay)} كغ يومياً، وصومعة ${d.siloT} طن (أسبوع)`],
  ] : [];

  return (
    <Screen>
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>صمّم مدجنة بياض</H1>
      <Explain title="ماذا تحسب هذه الصفحة؟"><P small>اكتب عدد الطيور واختر النظام، فنحسب لك المساحة والمعدات والتهوية والإضاءة.</P></Explain>
      <Field label="عدد الدجاج" value={birds} onChangeText={setBirds} keyboardType="number-pad" error={!valid ? 'بين 100 و500,000' : null} />
      <H2>النظام</H2>
      <View style={wrap}>{(Object.keys(SYSTEM_LABEL) as PoultrySystem[]).map((k) => <Chip key={k} label={SYSTEM_LABEL[k]} selected={system === k} onPress={() => setSystem(k)} />)}</View>
      <H2>التهوية</H2>
      <View style={wrap}>{(Object.keys(VENT_LABEL) as Ventilation[]).map((k) => <Chip key={k} label={VENT_LABEL[k]} selected={vent === k} onPress={() => setVent(k)} />)}</View>

      {d ? (
        <>
          <Card>
            <H2>المخطط من الأعلى</H2>
            <Plan d={d} system={system} vent={vent} width={planW} />
            <Explain title="مفتاح الألوان"><P small>الأخضر: المراوح · الأزرق: خلايا التبريد أو النوافذ · الأصفر: صفوف الأقفاص أو المعالف · النقاط: اللمبات.</P></Explain>
          </Card>
          <Card>
            <H2>المواصفات</H2>
            {rows.map(([k, v]) => (
              <View key={k} style={{ flexDirection: 'row', gap: 8, paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: colors.line }}>
                <P small style={{ width: 110, fontWeight: '700' }}>{k}</P>
                <P small style={{ flex: 1 }}>{v}</P>
              </View>
            ))}
          </Card>
          <Card>
            <H2>نصائح البناء</H2>
            {d.notes.map((x) => <P key={x} small>• {x}</P>)}
            <Confidence value={70} source="توجيه الاتحاد الأوروبي 1999/74؛ أدلة Hy-Line وLohmann؛ FAO Poultry Housing" />
            <Explain title="عن هذا التصميم"><P small>هذا تصميم أولي للتخطيط والتكلفة. التنفيذ يحتاج مهندساً إنشائياً ومورّد معدات معتمداً.</P></Explain>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
