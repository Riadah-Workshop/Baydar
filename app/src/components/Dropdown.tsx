import React, { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { alignRight, colors, radius, space } from '../lib/theme';

export type Option = { value: string; label: string; icon?: string };

/**
 * A field that opens a list to pick one value from (a drop-down). Long lists get a search box at the top.
 * Picked from a sheet that slides up, so it works the same on phones and on the website.
 */
export function Dropdown({ label, value, options, onChange, placeholder = 'اختر', disabled, searchAt = 9, footer }: {
  label: string; value: string | null; options: Option[]; onChange: (value: string) => void;
  placeholder?: string; disabled?: boolean; searchAt?: number; footer?: Option; // footer: e.g. «مدينة أخرى»
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const insets = useSafeAreaInsets();
  const chosen = options.find((o) => o.value === value) ?? (footer && footer.value === value ? footer : null);
  const shown = useMemo(() => {
    const t = q.trim();
    return t ? options.filter((o) => o.label.includes(t)) : options;
  }, [q, options]);
  const pick = (v: string) => { onChange(v); setOpen(false); setQ(''); };

  return (
    <View style={{ gap: 6 }}>
      <Text style={st.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${chosen ? chosen.label : placeholder}`}
        accessibilityHint="يفتح قائمة للاختيار"
        accessibilityState={{ disabled: !!disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [st.box, disabled && { opacity: 0.5 }, pressed && { backgroundColor: colors.greenTint }]}>
        <Text style={[st.value, !chosen && { color: '#8A938C' }]} numberOfLines={1}>
          {chosen ? `${chosen.icon ? `${chosen.icon} ` : ''}${chosen.label}` : placeholder}
        </Text>
        <Text style={st.arrow} accessibilityElementsHidden importantForAccessibility="no">▾</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={st.shade} onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="إغلاق القائمة" />
        <View style={[st.sheet, { paddingBottom: insets.bottom + space.md }]}>
          <View style={st.head}>
            <Text style={st.title}>{label}</Text>
            <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="إغلاق" hitSlop={10}>
              <Text style={st.close}>إغلاق</Text>
            </Pressable>
          </View>
          {options.length >= searchAt ? (
            <TextInput value={q} onChangeText={setQ} placeholder="ابحث…" placeholderTextColor="#8A938C" accessibilityLabel={`ابحث في ${label}`}
              autoCorrect={false} style={st.search} />
          ) : null}
          <FlatList
            data={footer ? [...shown, footer] : shown}
            keyExtractor={(o) => o.value}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={st.empty}>لا نتيجة. {footer ? `اختر «${footer.label}».` : ''}</Text>}
            renderItem={({ item }) => {
              const on = item.value === value;
              return (
                <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={item.label}
                  onPress={() => pick(item.value)} style={({ pressed }) => [st.row, on && st.rowOn, pressed && { backgroundColor: colors.greenTint }]}>
                  <Text style={[st.rowText, on && { fontWeight: '800', color: colors.green }]}>{item.icon ? `${item.icon}  ` : ''}{item.label}</Text>
                  {on ? <Text style={{ color: colors.green, fontWeight: '800' }}>✓</Text> : null}
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  label: { fontSize: 14, fontWeight: '600', color: colors.ink, ...alignRight },
  box: { minHeight: 50, borderWidth: 1, borderColor: '#C9C3B2', borderRadius: radius.sm, backgroundColor: '#FBFAF6', flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, gap: 8 },
  value: { flex: 1, fontSize: 16, color: colors.ink, ...alignRight },
  arrow: { color: colors.green, fontSize: 16 },
  shade: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { maxHeight: '78%', backgroundColor: colors.ground, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingTop: space.md, paddingHorizontal: space.md, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink, flex: 1, ...alignRight },
  close: { color: colors.green, fontWeight: '700', fontSize: 15 },
  search: { minHeight: 46, borderWidth: 1, borderColor: '#C9C3B2', borderRadius: radius.sm, backgroundColor: colors.white, paddingHorizontal: space.md, fontSize: 16, color: colors.ink },
  row: { minHeight: 50, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, borderRadius: radius.sm, gap: 8 },
  rowOn: { backgroundColor: colors.greenTint },
  rowText: { flex: 1, fontSize: 16, color: colors.ink, ...alignRight },
  empty: { color: colors.muted, padding: space.md, ...alignRight },
});
