import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { colors } from '../lib/theme';
import { Logo } from './Logo';
import { CurrencySign } from './CurrencySign';
import { countryOf, currencyOf, flagOf } from '../content/places';
import { TabIcon, type TabIconName } from './TabIcon';

const ROLE: Record<string, string> = { member: 'مزارع / مربي', vet: 'طبيب بيطري', agronomist: 'مهندس زراعي', seller: 'بائع', admin: 'مدير المنصة' };

type Route = { key: string; name: string };
type Props = {
  state: { index: number; routes: Route[] };
  descriptors: Record<string, { options: { title?: string; tabBarItemStyle?: unknown } }>;
  // Same props the router gives its own tab bar.
  emitter: { emit: (e: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented: boolean } };
  navigateToTab: (routeKey: string) => void;
};

const ICON: Record<string, TabIconName> = { index: 'home', land: 'land', herd: 'herd', poultry: 'poultry', requests: 'requests', admin: 'admin', account: 'account' };

/** Desktop side menu: the same sections as the phone's bottom tabs, with the logo and who is signed in. */
export function Sidebar({ state, descriptors, emitter, navigateToTab }: Props) {
  const { profile } = useAuth();
  return (
    <View accessibilityRole="menu" style={{ width: 248, backgroundColor: colors.white, borderLeftWidth: 1, borderLeftColor: colors.line, paddingVertical: 20, paddingHorizontal: 14, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, marginBottom: 18 }}>
        <Logo size={40} />
        <View>
          <Text style={{ fontSize: 20, fontWeight: '800', color: colors.green }}>بيدر</Text>
          <Text style={{ fontSize: 11.5, color: colors.muted }}>من البذرة إلى البيدر</Text>
        </View>
      </View>
      {state.routes.map((route, i) => {
        const { options } = descriptors[route.key];
        const hidden = (options.tabBarItemStyle as { display?: string } | undefined)?.display === 'none';
        if (hidden || !ICON[route.name]) return null;
        const focused = state.index === i;
        const onPress = () => {
          const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !e.defaultPrevented) navigateToTab(route.key);
        };
        return (
          <Pressable key={route.key} accessibilityRole="menuitem" accessibilityState={{ selected: focused }} accessibilityLabel={options.title} onPress={onPress}
            style={(st) => ({
              flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingHorizontal: 12, borderRadius: 12,
              backgroundColor: focused ? colors.greenTint : (st as { hovered?: boolean }).hovered ? '#F4F2EA' : 'transparent',
            })}>
            <TabIcon name={ICON[route.name]} color={focused ? colors.green : colors.muted} />
            <Text style={{ fontSize: 15, fontWeight: focused ? '800' : '600', color: focused ? colors.green : colors.inkSoft }}>{options.title}</Text>
          </Pressable>
        );
      })}
      <View style={{ flex: 1 }} />
      {profile ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 14, paddingHorizontal: 8, gap: 2 }}>
          <Text style={{ fontWeight: '700', color: colors.ink }} numberOfLines={1}>{profile.full_name}</Text>
          <Text style={{ fontSize: 12, color: colors.muted }}>{ROLE[profile.role]}{profile.governorate ? ` · ${profile.governorate}` : ''}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }} accessibilityLabel={`${countryOf(profile.country).name}، عملتك ${countryOf(profile.country).currency}`}>
            <Text>{flagOf(profile.country ?? 'SY')}</Text>
            <Text style={{ fontSize: 12, color: colors.muted }}>{countryOf(profile.country).name}</Text>
            <CurrencySign currency={currencyOf(profile.country)} size={14} color={colors.wheat} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
