import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon3D } from '../../../components/Icon3D';
import { Badge, Banner, Button, Card, Columns, Empty, H1, H2, Loading, P, Row, Screen } from '../../../components/ui';
import { MoneyCard } from '../../../components/MoneyCard';
import { seasonIndex } from '../../../content/crops';
import { SPECIES, VACCINES, ageLabel, isHolstein, speciesInfo } from '../../../content/livestock';
import { api, type Species } from '../../../lib/api';
import { colors } from '../../../lib/theme';
import { useLoad } from '../../../lib/useLoad';
import { useAuth } from '../../../lib/auth';
import { govPoint } from '../../../content/governorates';
import { livestockAdvice } from '../../../content/agroWeather';
import { WeatherCard } from '../../../components/WeatherCard';

export default function Herd() {
  const { data, loading, error } = useLoad(() => api.listAnimals());
  const [filter, setFilter] = useState<Species | null>(null);
  const month = seasonIndex();
  const counts = (s: Species) => (data ?? []).filter((a) => a.species === s).reduce((n, a) => n + a.head_count, 0);
  const list = (data ?? []).filter((a) => !filter || a.species === filter);
  const { profile } = useAuth();
  const point = govPoint(profile?.governorate, profile?.country);
  const kinds = [...new Set((data ?? []).map((a) => a.species))];
  const holstein = (data ?? []).some((a) => a.species === 'cattle' && isHolstein(a.breed));

  return (
    <Screen>
      <H1>قطيعي</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      <Columns flex={[3, 2]}>
      <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {SPECIES.map((s) => {
          const on = filter === s.id;
          return (
            <Pressable key={s.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setFilter(on ? null : s.id)}
              style={{ width: '31%', borderRadius: 14, borderWidth: 2, borderColor: on ? colors.green : colors.line, backgroundColor: on ? colors.greenTint : colors.white, alignItems: 'center', paddingVertical: 8, gap: 2 }}>
              <Icon3D name={s.icon} size={52} />
              <Text style={{ fontWeight: '700', color: colors.ink }}>{s.name}</Text>
              <Text style={{ fontSize: 12, color: colors.inkSoft }}>{counts(s.id)} رأس</Text>
            </Pressable>
          );
        })}
      </View>
      {loading && !data ? <Loading /> : null}
      {data && list.length === 0 ? <Empty text="لا حيوانات مسجلة هنا بعد." /> : null}
      {list.map((a) => {
        const due = (VACCINES[a.species] ?? []).filter((v) => v.months.includes(month));
        return (
          <Card key={a.id} onPress={() => router.push(`/herd/${a.id}`)} accessibilityLabel={`${a.tag} ${a.breed ?? ''}`}>
            <Row>
              <Icon3D name={speciesInfo(a.species).icon} size={40} />
              <View style={{ flex: 1, gap: 2 }}>
                <H2>{a.tag}{a.breed ? ` · ${a.breed}` : ''}</H2>
                <P small>{a.head_count > 1 ? `${a.head_count} رأس` : ageLabel(a.age_estimate_months)}</P>
              </View>
              {a.isolated ? <Badge tone="warn" label="معزول" /> : due.length ? <Badge tone="warn" label="لقاح مستحق" /> : <Badge tone="good" label="سليم" />}
            </Row>
          </Card>
        );
      })}
      <Button title="أضف حيواناً أو مجموعة" onPress={() => router.push('/herd/new')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <View style={{ flexGrow: 1 }}><Button title="📷 ابحث بالوسم" variant="secondary" onPress={() => router.push('/herd/scan')} /></View>
        <View style={{ flexGrow: 1 }}><Button title="🖨 ملصقات QR" variant="secondary" onPress={() => router.push('/herd/labels')} /></View>
        <View style={{ flexGrow: 1 }}><Button title="📘 دليل التربية" variant="secondary" onPress={() => router.push({ pathname: '/guide/animals', params: filter ? { species: filter } : {} })} /></View>
      </View>
      </>
      <>
      {point && kinds.length ? (
        <WeatherCard lat={point.lat} lon={point.lon} title="الطقس وراحة القطيع" place={`مركز محافظة ${profile?.governorate}`}
          advise={(w) => livestockAdvice(w, kinds, holstein)} />
      ) : null}
      </>
      </Columns>
      <MoneyCard scope="herd" title="حسابات القطيع هذا الموسم" />
    </Screen>
  );
}
