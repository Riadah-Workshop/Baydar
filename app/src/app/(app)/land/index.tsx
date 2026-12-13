import { router } from 'expo-router';
import React from 'react';
import { Banner, Button, Card, Empty, H1, H2, Loading, P, Screen } from '../../../components/ui';
import { api } from '../../../lib/api';
import { useLoad } from '../../../lib/useLoad';

const IRR = { rainfed: 'بعلي', well: 'بئر', river: 'نهر', drip: 'تنقيط' } as const;

export default function Lands() {
  const { data, loading, error } = useLoad(() => api.listLands());
  return (
    <Screen>
      <H1>أرضي</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      {loading && !data ? <Loading /> : null}
      {data?.length === 0 ? <Empty text="لم تضف أرضاً بعد." /> : null}
      {data?.map((l) => (
        <Card key={l.id} onPress={() => router.push(`/land/${l.id}`)} accessibilityLabel={l.name}>
          <H2>{l.name}</H2>
          <P small>{[l.governorate, l.village].filter(Boolean).join(' · ')}</P>
          <P small muted>{l.area_dunam ? `${l.area_dunam} دونم · ` : ''}{IRR[l.irrigation]}{l.soil_ph ? ` · pH ${l.soil_ph}` : ' · بلا تحليل تربة'}</P>
        </Card>
      ))}
      <Button title="أضف أرضاً" onPress={() => router.push('/land/new')} />
    </Screen>
  );
}
