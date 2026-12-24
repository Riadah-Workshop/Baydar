import React, { useState } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps, type ViewStyle, type StyleProp,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COUNTRIES, type Country } from '../lib/phone';
import { STRENGTH_LABEL, checkPassword } from '../lib/password';
import { colors, font, radius, space } from '../lib/theme';
import { FORM_MAX, PAGE_MAX, useWide } from '../lib/layout';
import { OfflineBar } from './OfflineBar';

export function Screen({ children, scroll = true, padded = true, size = 'page' }: {
  children: React.ReactNode; scroll?: boolean; padded?: boolean;
  /** 'page' grows to the desktop width; 'form' stays narrow so fields remain easy to read. */
  size?: 'page' | 'form';
}) {
  const wide = useWide();
  const max = size === 'form' ? FORM_MAX : wide ? PAGE_MAX : 720;
  const inner = (
    <View style={[{ gap: space.lg, width: '100%', maxWidth: max, alignSelf: 'center' }, padded && { padding: wide ? 28 : space.lg, paddingBottom: 40 }]}>
      {children}
    </View>
  );
  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <OfflineBar />
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">{inner}</ScrollView> : inner}
    </SafeAreaView>
  );
}

/**
 * Side-by-side columns on wide screens, stacked on phones. Each child is one column;
 * wrap several items in a fragment to keep them in the same column.
 */
export function Columns({ children, flex = [1, 1] }: { children: React.ReactNode; flex?: number[] }) {
  const wide = useWide();
  // Drop columns that render nothing (e.g. a fragment whose items are all hidden for this user).
  const cols = React.Children.toArray(children).filter((c) =>
    !(React.isValidElement(c) && c.type === React.Fragment && React.Children.toArray((c.props as { children?: React.ReactNode }).children).length === 0));
  if (!wide) return <>{cols}</>;
  return (
    <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
      {cols.map((c, i) => <View key={i} style={{ flex: flex[i] ?? 1, minWidth: 0, gap: space.lg }}>{c}</View>)}
    </View>
  );
}

/** Cards in a grid: one column on phones, `cols` on wide screens. */
export function Grid({ children, cols = 2 }: { children: React.ReactNode; cols?: number }) {
  const wide = useWide();
  const items = React.Children.toArray(children);
  if (!wide) return <>{items}</>;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
      {items.map((c, i) => <View key={i} style={{ width: `${100 / cols - 2}%`, flexGrow: 1, minWidth: 0 }}>{c}</View>)}
    </View>
  );
}

export const H1 = ({ children }: { children: React.ReactNode }) => <Text accessibilityRole="header" style={s.h1}>{children}</Text>;
export const H2 = ({ children }: { children: React.ReactNode }) => <Text accessibilityRole="header" style={s.h2}>{children}</Text>;
export const P = ({ children, muted, small, style }: { children: React.ReactNode; muted?: boolean; small?: boolean; style?: object }) => (
  <Text style={[s.p, muted && { color: colors.muted }, small && { fontSize: font.small }, style]}>{children}</Text>
);

export function Button({
  title, onPress, variant = 'primary', loading, disabled, accessibilityHint,
}: {
  title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean; disabled?: boolean; accessibilityHint?: string;
}) {
  const v = variants[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [s.btn, v.box, (disabled || loading) && { opacity: 0.55 }, pressed && { opacity: 0.85 }]}
    >
      {loading ? <ActivityIndicator color={v.text.color} /> : <Text style={[s.btnText, v.text]}>{title}</Text>}
    </Pressable>
  );
}

const variants = {
  primary: { box: { backgroundColor: colors.green }, text: { color: colors.white } },
  secondary: { box: { backgroundColor: colors.white, borderWidth: 2, borderColor: colors.green }, text: { color: colors.green } },
  danger: { box: { backgroundColor: colors.white, borderWidth: 2, borderColor: colors.badInk }, text: { color: colors.badInk } },
  ghost: { box: { backgroundColor: 'transparent', minHeight: 44 }, text: { color: colors.green } },
};

export function Field({ label, error, hint, secure, ...props }: TextInputProps & { label: string; error?: string | null; hint?: string; secure?: boolean }) {
  const [hidden, setHidden] = useState(!!secure);
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <View style={[s.inputWrap, !!error && { borderColor: colors.badInk }]}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor="#8A938C"
          style={s.input}
          secureTextEntry={hidden}
          autoCorrect={false}
          {...props}
        />
        {secure ? (
          <Pressable accessibilityRole="button" accessibilityLabel={hidden ? 'إظهار كلمة السر' : 'إخفاء كلمة السر'} onPress={() => setHidden(!hidden)} style={s.eye}>
            <Text style={{ color: colors.green, fontWeight: '600' }}>{hidden ? 'إظهار' : 'إخفاء'}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text> : hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

export function PhoneField({ value, onChangeText, country, onCountry, error }: {
  value: string; onChangeText: (t: string) => void; country: Country; onCountry: (c: Country) => void; error?: string | null;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>رقم الهاتف</Text>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <View style={[s.inputWrap, { flex: 1 }, !!error && { borderColor: colors.badInk }]}>
          <TextInput
            accessibilityLabel="رقم الهاتف"
            value={value}
            onChangeText={onChangeText}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            placeholder={country.code === 'SY' ? '09xx xxx xxx' : 'رقم الهاتف'}
            placeholderTextColor="#8A938C"
            style={[s.input, { textAlign: 'left', writingDirection: 'ltr' }]}
          />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`رمز الدولة ${country.name}`} onPress={() => setOpen(!open)} style={[s.inputWrap, s.dial]}>
          <Text style={{ fontWeight: '700', color: colors.ink }}>{'+' + country.dial}</Text>
        </Pressable>
      </View>
      {open ? (
        <View style={s.chipsWrap}>
          {COUNTRIES.map((c) => (
            <Chip key={c.code} label={`${c.name} +${c.dial}`} selected={c.code === country.code} onPress={() => { onCountry(c); setOpen(false); }} />
          ))}
        </View>
      ) : null}
      {error ? <Text style={s.error}>{error}</Text> : null}
    </View>
  );
}

export function PasswordMeter({ password, phone }: { password: string; phone?: string | null }) {
  if (!password) return null;
  const r = checkPassword(password, phone);
  const colorsBy = [colors.badInk, colors.wheat, colors.greenMid, colors.green];
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: r.ok && r.strength > i ? colorsBy[r.strength] : colors.line }} />
        ))}
      </View>
      {r.ok ? <P small muted>قوة كلمة السر: {STRENGTH_LABEL[r.strength]}</P> : r.problems.map((p) => <Text key={p} style={s.error}>• {p}</Text>)}
    </View>
  );
}

export function OtpInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <TextInput
      accessibilityLabel="رمز التحقق"
      value={value}
      onChangeText={(t) => onChange(t.replace(/[^\d٠-٩]/g, '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).slice(0, 6))}
      keyboardType="number-pad"
      textContentType="oneTimeCode"
      autoComplete="sms-otp"
      maxLength={6}
      placeholder="• • • • • •"
      placeholderTextColor="#B0B7B1"
      style={s.otp}
    />
  );
}

export function Card({ children, style, onPress, accessibilityLabel }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [s.card, style, pressed && { opacity: 0.9 }]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[s.card, style]}>{children}</View>;
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[s.chip, selected && { backgroundColor: colors.greenTint, borderColor: colors.green }]}
    >
      <Text style={{ color: colors.ink, fontWeight: selected ? '700' : '500' }}>{label}</Text>
    </Pressable>
  );
}

/** A tick box with its label; the whole row is the touch target. */
export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={label} onPress={() => onChange(!checked)}
      style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 44 }}>
      <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.green, backgroundColor: checked ? colors.green : colors.white, alignItems: 'center', justifyContent: 'center' }}>
        {checked ? <Text style={{ color: colors.white, fontWeight: '700' }}>✓</Text> : null}
      </View>
      <Text style={{ flex: 1, color: colors.inkSoft }}>{label}</Text>
    </Pressable>
  );
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'good' | 'warn' | 'bad' | 'neutral' }) {
  const t = {
    good: [colors.goodBg, colors.goodInk], warn: [colors.warnBg, colors.warnInk],
    bad: [colors.badBg, colors.badInk], neutral: ['#EEF0EC', colors.inkSoft],
  }[tone];
  return <Text style={[s.badge, { backgroundColor: t[0], color: t[1] }]}>{label}</Text>;
}

export function Confidence({ value, source }: { value: number; source?: string }) {
  const tone = value >= 80 ? 'good' : value >= 60 ? 'warn' : 'bad';
  const word = value >= 80 ? 'ثقة عالية' : value >= 60 ? 'ثقة متوسطة' : 'ثقة منخفضة';
  return (
    <View style={{ gap: 4 }}>
      <Badge tone={tone} label={`${word} ${value}%`} />
      {source ? <P small muted>المصدر: {source}</P> : null}
    </View>
  );
}

export function Banner({ text, tone = 'warn' }: { text: string; tone?: 'good' | 'warn' | 'bad' }) {
  const t = { good: [colors.goodBg, colors.goodInk], warn: [colors.warnBg, colors.warnInk], bad: [colors.badBg, colors.badInk] }[tone];
  return (
    <View accessibilityRole="alert" style={[s.banner, { backgroundColor: t[0] }]}>
      <Text style={{ color: t[1], fontSize: 14, lineHeight: 22 }}>{text}</Text>
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space.sm }, style]}>{children}</View>;
}

export function Loading() {
  return <View style={{ padding: 40, alignItems: 'center' }}><ActivityIndicator color={colors.green} size="large" /></View>;
}

export function Empty({ text }: { text: string }) {
  return <View style={{ padding: 24, alignItems: 'center' }}><P muted>{text}</P></View>;
}

/**
 * A short explanation folded away: a small «ⓘ title ▾» line the farmer taps to read it, and taps again to hide.
 * Every how-to and background text in the app sits in one of these, so screens show the work first.
 */
export function Explain({ title = 'شرح', children, open: startOpen = false }: { title?: string; children: React.ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const body = React.Children.map(children, (c) => (typeof c === 'string' ? <P small>{c}</P> : c));
  return (
    <View style={s.explain}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={title}
        onPress={() => setOpen(!open)} style={s.explainHead} hitSlop={6}>
        <Text style={s.explainIcon}>ⓘ</Text>
        <Text style={s.explainTitle}>{title}</Text>
        <Text style={s.explainArrow}>{open ? '▴' : '▾'}</Text>
      </Pressable>
      {open ? <View style={s.explainBody}>{body}</View> : null}
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.line }} />;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ground },
  h1: { fontSize: font.title, fontWeight: '700', color: colors.ink },
  h2: { fontSize: font.h2, fontWeight: '700', color: colors.ink },
  p: { fontSize: font.body, lineHeight: 24, color: colors.inkSoft },
  btn: { minHeight: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.lg },
  btnText: { fontSize: 16, fontWeight: '700' },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink },
  inputWrap: { minHeight: 50, borderWidth: 1, borderColor: '#C9C3B2', borderRadius: radius.sm, backgroundColor: '#FBFAF6', flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, minHeight: 48, paddingHorizontal: space.md, fontSize: 16, color: colors.ink },
  eye: { paddingHorizontal: space.md, minHeight: 44, justifyContent: 'center' },
  dial: { paddingHorizontal: space.md, justifyContent: 'center', minWidth: 76 },
  error: { color: colors.badInk, fontSize: 13 },
  hint: { color: colors.muted, fontSize: 12.5 },
  otp: { minHeight: 64, borderWidth: 2, borderColor: colors.green, borderRadius: radius.md, backgroundColor: colors.white, fontSize: 28, letterSpacing: 10, textAlign: 'center', color: colors.ink, writingDirection: 'ltr' },
  explain: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, overflow: 'hidden' },
  explainHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 12 },
  explainIcon: { color: colors.green, fontSize: 15, fontWeight: '700' },
  explainTitle: { flex: 1, color: colors.inkSoft, fontSize: 13.5, fontWeight: '600' },
  explainArrow: { color: colors.muted, fontSize: 13 },
  explainBody: { gap: 6, paddingHorizontal: 12, paddingBottom: 12, paddingTop: 2 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.lg, gap: space.sm },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, justifyContent: 'center' },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  badge: { alignSelf: 'flex-start', fontSize: 12.5, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  banner: { borderRadius: radius.md, padding: space.md },
});

export const ui = s;
