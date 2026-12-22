import { Tabs, router } from 'expo-router';
import React, { useEffect } from 'react';
import { onNotificationTap } from '../../lib/notify';
import { Sidebar } from '../../components/Sidebar';
import { TabIcon } from '../../components/TabIcon';
import { useWide } from '../../lib/layout';
import { useAuth } from '../../lib/auth';
import { colors } from '../../lib/theme';

/** Each user sees only the sections that match their activities and role. */
export default function AppTabs() {
  const { profile } = useAuth();
  const isPro = profile?.role === 'vet' || profile?.role === 'agronomist';
  const isAdmin = profile?.role === 'admin';
  const wide = useWide();
  // A tapped reminder opens the screen it is about.
  useEffect(() => onNotificationTap((route) => router.push(route as never)), []);
  const hasFarm = profile?.role === 'member' && !!(profile.farms || profile.raises_livestock || profile.keeps_poultry);
  return (
    <Tabs
      // On a computer the sections move to a side menu; phones keep the bottom tabs.
      tabBar={wide ? (props) => <Sidebar {...(props as unknown as React.ComponentProps<typeof Sidebar>)} /> : undefined}
      screenOptions={{
        headerShown: false,
        // 'left' is the start side: in right-to-left Arabic it renders on the right.
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarActiveTintColor: colors.green,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.line, minHeight: 60 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        // Leaving a section takes it back to its list: «أرضي» opens all the lands, not the last land seen.
        // (Tapping the section you are already in does the same.)
        popToTopOnBlur: true,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'الرئيسية', tabBarIcon: ({ color }) => <TabIcon name="home" color={String(color)} /> }} />
      <Tabs.Screen name="land" options={{ title: 'أرضي', href: profile?.farms ? undefined : null, tabBarIcon: ({ color }) => <TabIcon name="land" color={String(color)} /> }} />
      <Tabs.Screen name="herd" options={{ title: 'قطيعي', href: profile?.raises_livestock ? undefined : null, tabBarIcon: ({ color }) => <TabIcon name="herd" color={String(color)} /> }} />
      <Tabs.Screen name="poultry" options={{ title: 'مدجنتي', href: profile?.keeps_poultry ? undefined : null, tabBarIcon: ({ color }) => <TabIcon name="poultry" color={String(color)} /> }} />
      <Tabs.Screen name="requests" options={{ title: isPro ? 'الطلبات' : 'طلباتي', href: isAdmin || profile?.role === 'seller' ? null : undefined, tabBarIcon: ({ color }) => <TabIcon name="requests" color={String(color)} /> }} />
      {/* Money: in the side menu on computers; on phones it opens from the home screen and each section. */}
      <Tabs.Screen name="money" options={{ title: 'حساباتي', href: wide && hasFarm ? undefined : null, tabBarIcon: ({ color }) => <TabIcon name="money" color={String(color)} /> }} />
      <Tabs.Screen name="diagnose" options={{ title: 'صوّر المشكلة', href: wide && hasFarm ? undefined : null, tabBarIcon: ({ color }) => <TabIcon name="camera" color={String(color)} /> }} />
      <Tabs.Screen name="ask" options={{ title: 'اسأل بيدر', href: wide && hasFarm ? undefined : null, tabBarIcon: ({ color }) => <TabIcon name="mic" color={String(color)} /> }} />
      <Tabs.Screen name="shop" options={{ title: 'متجري', href: profile?.role === 'seller' ? undefined : null, tabBarIcon: ({ color }) => <TabIcon name="shop" color={String(color)} /> }} />
      {/* The directory of sellers, vets and agronomists: in the side menu on computers; on phones from the home screen and the land page. */}
      <Tabs.Screen name="sellers" options={{ title: 'البائعون والمختصون', href: wide && profile?.role !== 'admin' ? undefined : null, tabBarIcon: ({ color }) => <TabIcon name="people" color={String(color)} /> }} />
      <Tabs.Screen name="admin" options={{ title: 'الإدارة', href: isAdmin ? undefined : null, tabBarIcon: ({ color }) => <TabIcon name="admin" color={String(color)} /> }} />
      <Tabs.Screen name="guide" options={{ title: 'الدليل', href: null }} />
      <Tabs.Screen name="a/[id]" options={{ href: null }} />
      <Tabs.Screen name="account" options={{ title: 'حسابي', tabBarIcon: ({ color }) => <TabIcon name="account" color={String(color)} /> }} />
    </Tabs>
  );
}
