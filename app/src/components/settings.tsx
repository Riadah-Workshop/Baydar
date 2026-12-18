// Settings-style building blocks for "حسابي": grouped rows that open their own screen, like the settings of
// iOS, WhatsApp or Google apps. Each row is one tap target (at least 56 pt), with an icon, a title, an optional
// short value, and a chevron pointing forward (left, in Arabic).
import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '../lib/theme';
import { Button, H1, P, Screen } from './ui';

export type SettingsIconName = 'user' | 'leaf' | 'bell' | 'badge' | 'mail' | 'lock' | 'devices' | 'download' | 'shield' | 'logout' | 'trash' | 'refresh' | 'doc';

export function SettingsIcon({ name, tint }: { name: SettingsIconName; tint: string }) {
  const p = { stroke: '#fff', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <View style={[st.icon, { backgroundColor: tint }]}>
      <Svg width={18} height={18} viewBox="0 0 24 24">
        {name === 'user' && <><Circle {...p} cx={12} cy={8} r={4} /><Path {...p} d="M4 21c1-4 4-6 8-6s7 2 8 6" /></>}
        {name === 'leaf' && <Path {...p} d="M12 21V9 M12 13c-3 0-5-2-5-5 3 0 5 2 5 5z M12 13c3 0 5-2 5-5-3 0-5 2-5 5z M5 21h14" />}
        {name === 'bell' && <Path {...p} d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z M10 20a2 2 0 0 0 4 0" />}
        {name === 'badge' && <Path {...p} d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4" />}
        {name === 'mail' && <><Rect {...p} x={3} y={5} width={18} height={14} rx={2} /><Path {...p} d="M3 7l9 6 9-6" /></>}
        {name === 'lock' && <><Rect {...p} x={5} y={11} width={14} height={10} rx={2} /><Path {...p} d="M8 11V8a4 4 0 0 1 8 0v3" /></>}
        {name === 'devices' && <><Rect {...p} x={3} y={4} width={13} height={10} rx={1.5} /><Rect {...p} x={15} y={9} width={6} height={11} rx={1.5} /><Path {...p} d="M6 18h7" /></>}
        {name === 'download' && <Path {...p} d="M12 4v11 M7 10l5 5 5-5 M5 20h14" />}
        {name === 'shield' && <Path {...p} d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />}
        {name === 'doc' && <><Path {...p} d="M6 3h8l4 4v14H6z" /><Path {...p} d="M9 12h6M9 16h6" /></>}
        {name === 'logout' && <Path {...p} d="M10 5H5v14h5 M14 8l-4 4 4 4 M10 12h10" />}
        {name === 'trash' && <Path {...p} d="M5 7h14 M9 7V4h6v3 M7 7l1 13h8l1-13" />}
        {name === 'refresh' && <Path {...p} d="M20 11a8 8 0 1 0-2.3 5.7 M20 5v6h-6" />}
      </Svg>
    </View>
  );
}

function Chevron() {
  // forward in a right-to-left layout points left
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      <Path d="M15 5l-7 7 7 7" stroke={colors.muted} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** A titled group of rows on one white card, separated by thin lines. */
export function SettingsGroup({ title, footer, children }: { title?: string; footer?: string; children: React.ReactNode }) {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={{ gap: 6 }}>
      {title ? <Text style={st.groupTitle} accessibilityRole="header">{title}</Text> : null}
      <View style={st.group}>
        {rows.map((r, i) => (
          <React.Fragment key={i}>
            {i > 0 ? <View style={st.sep} /> : null}
            {r}
          </React.Fragment>
        ))}
      </View>
      {footer ? <Text style={st.footer}>{footer}</Text> : null}
    </View>
  );
}

/**
 * One row. With `href` or `onPress` it is a button with a chevron (`href` opens a screen); with `right` it
 * shows that instead (a switch, for example). `danger` makes it red, for sign-out and delete.
 */
export function SettingsRow({ icon, tint = colors.greenMid, title, value, href, onPress, right, danger, testID }: {
  icon?: SettingsIconName; tint?: string; title: string; value?: string | null; href?: string; onPress?: () => void;
  right?: React.ReactNode; danger?: boolean; testID?: string;
}) {
  const go = href ? () => router.push(href as never) : onPress;
  const body = (
    <>
      {icon ? <SettingsIcon name={icon} tint={danger ? colors.badInk : tint} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[st.title, danger && { color: colors.badInk }]} numberOfLines={1}>{title}</Text>
        {value ? <Text style={st.value} numberOfLines={2}>{value}</Text> : null}
      </View>
      {right ?? (go && !danger ? <Chevron /> : null)}
    </>
  );
  if (!go) return <View style={st.row} testID={testID}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={value ? `${title}، ${value}` : title} onPress={go} testID={testID}
      style={({ pressed }) => [st.row, pressed && { backgroundColor: colors.ground }]}>
      {body}
    </Pressable>
  );
}

/** A sub-screen of the account: back, a title, a one-line explanation, then its content. */
export function SettingsScreen({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <Screen size="form">
      <Button title="→ حسابي" variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace('/account'))} />
      <H1>{title}</H1>
      {intro ? <P small muted>{intro}</P> : null}
      {children}
    </Screen>
  );
}

const st = StyleSheet.create({
  icon: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  group: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  groupTitle: { fontSize: 13, fontWeight: '700', color: colors.muted, textAlign: 'right', paddingHorizontal: 6 },
  footer: { fontSize: 12.5, color: colors.muted, textAlign: 'right', paddingHorizontal: 6, lineHeight: 19 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingHorizontal: 14, paddingVertical: 10 },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginStart: 58 },
  title: { fontSize: 16, fontWeight: '600', color: colors.ink, textAlign: 'right' },
  value: { fontSize: 13, color: colors.muted, textAlign: 'right' },
});
