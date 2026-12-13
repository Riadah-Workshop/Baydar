import { Tabs } from 'expo-router';
import React from 'react';
import { TabIcon } from '../../components/TabIcon';
import { useAuth } from '../../lib/auth';
import { colors } from '../../lib/theme';

/** Each user sees only the sections that match their activities and role. */
export default function AppTabs() {
  const { profile } = useAuth();
  const isPro = profile?.role === 'vet' || profile?.role === 'agronomist';
  const isAdmin = profile?.role === 'admin';
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.green,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.line, minHeight: 60 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'الرئيسية', tabBarIcon: ({ color }) => <TabIcon name="home" color={String(color)} /> }} />
      <Tabs.Screen name="land" options={{ title: 'أرضي', href: profile?.farms ? undefined : null, tabBarIcon: ({ color }) => <TabIcon name="land" color={String(color)} /> }} />
      <Tabs.Screen name="herd" options={{ title: 'قطيعي', href: profile?.raises_livestock ? undefined : null, tabBarIcon: ({ color }) => <TabIcon name="herd" color={String(color)} /> }} />
      <Tabs.Screen name="poultry" options={{ title: 'مدجنتي', href: profile?.keeps_poultry ? undefined : null, tabBarIcon: ({ color }) => <TabIcon name="poultry" color={String(color)} /> }} />
      <Tabs.Screen name="requests" options={{ title: isPro ? 'الطلبات' : 'طلباتي', href: isAdmin || profile?.role === 'seller' ? null : undefined, tabBarIcon: ({ color }) => <TabIcon name="requests" color={String(color)} /> }} />
      <Tabs.Screen name="admin" options={{ title: 'الإدارة', href: isAdmin ? undefined : null, tabBarIcon: ({ color }) => <TabIcon name="admin" color={String(color)} /> }} />
      <Tabs.Screen name="account" options={{ title: 'حسابي', tabBarIcon: ({ color }) => <TabIcon name="account" color={String(color)} /> }} />
    </Tabs>
  );
}
