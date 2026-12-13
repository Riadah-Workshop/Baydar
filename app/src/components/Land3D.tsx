// The plot drawn in 3D from its real elevation: shaded terrain, the boundary, marked spots, and the plan
// (rows, holes, trees). Pure SVG, so it works on iPhone, Android and the web with no GPU dependency.
// Drag sideways to turn it, up and down to tilt it.
import React, { useRef, useState } from 'react';
import { Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Polyline, Text as SvgText } from 'react-native-svg';
import type { ElevationGrid } from '../lib/elevation';
import { sampleZ } from '../lib/elevation';
import { inside, type XY } from '../lib/geo';
import { colors } from '../lib/theme';

export type Pin = { p: XY; label: string; color: string; photo?: boolean };
export type Stage3D = 'land' | 'layout' | 'planted';

const KIND_COLOR: Record<string, string> = { corner: '#1F4D3A', soil: '#8B5A2B', tree: '#2E7D5B', water: '#2D7FB8', rock: '#6B6B6B', entrance: '#C8902E', note: '#7A4E9E' };
export const pinColor = (kind: string) => KIND_COLOR[kind] ?? colors.ink;

function mix(a: [number, number, number], b: [number, number, number], t: number) {
  const c = a.map((x, i) => Math.round(x + (b[i] - x) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function Land3D({ poly, grid, pins = [], trees = [], rows = [], stage = 'planted', fieldCrop = false, width, height = 320 }: {
  poly: XY[]; grid: ElevationGrid; pins?: Pin[]; trees?: XY[]; rows?: [XY, XY][]; stage?: Stage3D; fieldCrop?: boolean; width: number; height?: number;
}) {
  const [angle, setAngle] = useState(-25);
  const [tilt, setTilt] = useState(55);
  // Drag state lives in a ref and is only touched in the touch handlers.
  const drag = useRef<{ x: number; y: number; a: number; t: number } | null>(null);

  const zs = grid.z.flat();
  const zMin = Math.min(...zs), zMax = Math.max(...zs);
  const relief = zMax - zMin;
  const span = Math.max(grid.maxX - grid.minX, grid.maxY - grid.minY);
  // Exaggerate height so gentle slopes are visible; say so on screen.
  const ex = relief < 0.5 ? 1 : Math.max(1, Math.min(4, (span * 0.12) / relief));
  const zAt = (p: XY) => (sampleZ(grid, p) - zMin) * ex;

  const th = (angle * Math.PI) / 180, ph = (tilt * Math.PI) / 180;
  const cosT = Math.cos(th), sinT = Math.sin(th), cosP = Math.cos(ph), sinP = Math.sin(ph);
  const cx0 = (grid.minX + grid.maxX) / 2, cy0 = (grid.minY + grid.maxY) / 2;
  const proj = (p: XY, z: number) => {
    const x = p.x - cx0, y = p.y - cy0;
    const xr = x * cosT - y * sinT, yr = x * sinT + y * cosT;
    return { X: xr, U: yr * cosP + z * sinP, D: yr };
  };
  // Fit to the box.
  const corners = [[grid.minX, grid.minY], [grid.maxX, grid.minY], [grid.maxX, grid.maxY], [grid.minX, grid.maxY]]
    .flatMap(([x, y]) => [proj({ x, y }, 0), proj({ x, y }, relief * ex)]);
  const minX = Math.min(...corners.map((c) => c.X)), maxX = Math.max(...corners.map((c) => c.X));
  const minU = Math.min(...corners.map((c) => c.U)), maxU = Math.max(...corners.map((c) => c.U));
  const s = Math.min((width - 24) / (maxX - minX || 1), (height - 36) / (maxU - minU || 1));
  const sx = (X: number) => width / 2 + (X - (minX + maxX) / 2) * s;
  const sy = (U: number) => height / 2 + 6 - (U - (minU + maxU) / 2) * s;
  const pt = (p: XY, lift = 0) => { const q = proj(p, zAt(p) + lift); return { x: sx(q.X), y: sy(q.U), d: q.D }; };

  // Terrain quads, far to near.
  const M = 16;
  const cells: { d: number; pts: string; fill: string }[] = [];
  const light = { x: -0.5, y: 0.6, z: 0.62 };
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const x0 = grid.minX + ((grid.maxX - grid.minX) * i) / M, x1 = grid.minX + ((grid.maxX - grid.minX) * (i + 1)) / M;
    const y0 = grid.minY + ((grid.maxY - grid.minY) * j) / M, y1 = grid.minY + ((grid.maxY - grid.minY) * (j + 1)) / M;
    const a = { x: x0, y: y0 }, b = { x: x1, y: y0 }, c = { x: x1, y: y1 }, d = { x: x0, y: y1 };
    const za = zAt(a), zb = zAt(b), zc = zAt(c), zd = zAt(d);
    const dzdx = ((zb - za) + (zc - zd)) / 2 / (x1 - x0), dzdy = ((zd - za) + (zc - zb)) / 2 / (y1 - y0);
    const n = Math.hypot(dzdx, dzdy, 1);
    const shade = Math.max(0, Math.min(1, (-dzdx * light.x - dzdy * light.y + light.z) / n));
    const mid = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    const inPlot = inside(mid, poly);
    const fill = inPlot
      ? (stage === 'planted' && fieldCrop ? mix([70, 120, 62], [168, 205, 130], shade) : mix([120, 92, 58], [205, 172, 120], shade))
      : mix([170, 165, 140], [232, 228, 210], shade);
    const P = [a, b, c, d].map((q, k) => { const r = proj(q, [za, zb, zc, zd][k]); return `${sx(r.X).toFixed(1)},${sy(r.U).toFixed(1)}`; }).join(' ');
    cells.push({ d: proj(mid, 0).D, pts: P, fill });
  }
  cells.sort((m, n) => n.d - m.d);

  const drape = (p: XY, q: XY, steps = 14, lift = 0.15) => Array.from({ length: steps + 1 }, (_, k) => {
    const r = pt({ x: p.x + ((q.x - p.x) * k) / steps, y: p.y + ((q.y - p.y) * k) / steps }, lift);
    return `${r.x.toFixed(1)},${r.y.toFixed(1)}`;
  }).join(' ');
  const boundary = poly.map((p, i) => drape(p, poly[(i + 1) % poly.length], 12, 0.3)).join(' ');

  const step = Math.max(1, Math.ceil(trees.length / 600));
  const shownTrees = trees.filter((_, i) => i % step === 0).map((p) => pt(p)).sort((a, b) => b.d - a.d);
  const crown = Math.max(2.2, Math.min(9, s * 1.6));

  const north = { x: width - 30, y: 30 };
  const nVec = { x: -sinT, y: -cosT * cosP }; // screen direction of north

  return (
    <View>
      <View
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e: GestureResponderEvent) => { drag.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, a: angle, t: tilt }; }}
        onResponderMove={(e: GestureResponderEvent) => {
          const d = drag.current;
          if (!d) return;
          setAngle(d.a + (e.nativeEvent.pageX - d.x) * 0.6);
          setTilt(Math.max(15, Math.min(80, d.t - (e.nativeEvent.pageY - d.y) * 0.3)));
        }}
        onResponderRelease={() => { drag.current = null; }}
        accessible accessibilityLabel="مجسم الأرض ثلاثي الأبعاد. اسحب لتدويره." style={{ borderRadius: 14, overflow: 'hidden', backgroundColor: '#EAF1F4' }}>
        <Svg width={width} height={height}>
          {cells.map((c, k) => <Polygon key={k} points={c.pts} fill={c.fill} stroke={c.fill} strokeWidth={0.6} />)}
          {stage !== 'land' && rows.map(([p, q], k) => (
            <Polyline key={`r${k}`} points={drape(p, q)} fill="none"
              stroke={fieldCrop ? (stage === 'planted' ? '#2F6B2A' : '#7A5A30') : 'rgba(255,255,255,0.75)'}
              strokeWidth={fieldCrop ? 1.6 : 1} strokeDasharray={fieldCrop ? undefined : '3 3'} />
          ))}
          <Polyline points={boundary} fill="none" stroke="#FFFFFF" strokeWidth={4} opacity={0.9} />
          <Polyline points={boundary} fill="none" stroke={colors.green} strokeWidth={2} />
          {stage === 'layout' && shownTrees.map((t, k) => <Ellipse key={`h${k}`} cx={t.x} cy={t.y} rx={crown * 0.55} ry={crown * 0.3} fill="#4A2F17" opacity={0.85} />)}
          {stage === 'planted' && shownTrees.map((t, k) => (
            <G key={`t${k}`}>
              <Ellipse cx={t.x + crown * 0.35} cy={t.y + 1} rx={crown * 0.8} ry={crown * 0.35} fill="rgba(0,0,0,0.18)" />
              <Line x1={t.x} y1={t.y} x2={t.x} y2={t.y - crown * 1.1} stroke="#5B3A1E" strokeWidth={Math.max(1, crown * 0.25)} />
              <Circle cx={t.x} cy={t.y - crown * 1.5} r={crown} fill="#3F7D3A" />
              <Circle cx={t.x - crown * 0.3} cy={t.y - crown * 1.8} r={crown * 0.5} fill="#7DB36A" />
            </G>
          ))}
          {pins.map((pin, k) => {
            const b = pt(pin.p);
            return (
              <G key={`p${k}`}>
                <Line x1={b.x} y1={b.y} x2={b.x} y2={b.y - 22} stroke={pin.color} strokeWidth={2} />
                <Circle cx={b.x} cy={b.y - 30} r={9} fill={pin.color} stroke="#fff" strokeWidth={pin.photo ? 3 : 1.5} />
                <SvgText x={b.x} y={b.y - 26.5} fontSize={10} fontWeight="700" fill="#fff" textAnchor="middle">{pin.label}</SvgText>
              </G>
            );
          })}
          <G>
            <Circle cx={north.x} cy={north.y} r={15} fill="rgba(255,255,255,0.85)" />
            <Path d={`M ${north.x + nVec.x * 11} ${north.y + nVec.y * 11} L ${north.x - nVec.y * 4} ${north.y + nVec.x * 4} L ${north.x + nVec.y * 4} ${north.y - nVec.x * 4} Z`} fill="#B33A2B" />
            <SvgText x={north.x} y={north.y + 26} fontSize={10} fill={colors.ink} textAnchor="middle">شمال</SvgText>
          </G>
        </Svg>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {[['↻', () => setAngle(angle - 45), 'تدوير يميناً'], ['↺', () => setAngle(angle + 45), 'تدوير يساراً'],
          [tilt > 40 ? 'من الأعلى' : 'مائل', () => setTilt(tilt > 40 ? 18 : 55), 'تغيير زاوية النظر']].map(([t, f, l]) => (
          <Pressable key={String(l)} accessibilityRole="button" accessibilityLabel={String(l)} onPress={f as () => void}
            style={{ minHeight: 40, minWidth: 44, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white }}>
            <Text style={{ color: colors.green, fontWeight: '700', fontSize: 15 }}>{String(t)}</Text>
          </Pressable>
        ))}
        <Text style={{ flex: 1, fontSize: 11.5, color: colors.muted }}>
          فرق الارتفاع {Math.round(relief)} م{ex > 1.05 ? ` · الارتفاع مكبّر ×${ex.toFixed(1)} للتوضيح` : ''}
        </Text>
      </View>
    </View>
  );
}
