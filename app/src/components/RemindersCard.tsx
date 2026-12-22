import { router } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import type { Profile } from '../lib/api';
import { canNotify } from '../lib/notify';
import { whenLabel } from '../lib/reminders';
import { colors } from '../lib/theme';
import { useReminders } from '../lib/useReminders';
import { Button, Card, Explain, H2, P } from './ui';

/** The next few reminders on the home screen (and the place to switch notifications on). */
export function RemindersCard({ profile }: { profile: Profile }) {
  const { list, perm } = useReminders(profile);
  const [limit] = useState(() => Date.now() + 14 * 864e5);
  const soon = (list ?? []).filter((r) => r.at.getTime() < limit).slice(0, 3);
  if (!list || (!soon.length && perm === 'granted')) return null;
  return (
    <Card>
      <H2>التذكيرات القادمة</H2>
      {soon.length ? soon.map((r) => (
        <View key={r.id} style={{ gap: 1 }}>
          <Text style={{ fontWeight: '700', color: colors.ink }} onPress={() => r.route && router.push(r.route as never)}>{r.title}</Text>
          <P small muted>{whenLabel(r.at)}</P>
        </View>
      )) : <P small muted>لا تذكيرات في الأسبوعين القادمين.</P>}
      {canNotify && perm !== 'granted' ? <P small>فعّل التنبيهات لتصلك على الهاتف حتى لو كان التطبيق مغلقاً.</P> : null}
      {!canNotify ? <Explain title="أين تظهر التذكيرات؟"><P small>على الموقع تظهر التذكيرات هنا فقط. في تطبيق الهاتف تصلك تنبيهاً.</P></Explain> : null}
      <Button title={canNotify && perm !== 'granted' ? 'فعّل التنبيهات' : 'كل التذكيرات'} variant="secondary" onPress={() => router.push('/account/reminders')} />
    </Card>
  );
}
