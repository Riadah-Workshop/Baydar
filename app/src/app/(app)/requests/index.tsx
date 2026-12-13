import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Badge, Banner, Button, Card, Empty, H1, H2, Loading, P, Row, Screen } from '../../../components/ui';
import { api, type ServiceRequest } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { useLoad } from '../../../lib/useLoad';
import { STATUS } from '../../../lib/requestStatus';


function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return `قبل ${Math.max(1, m)} دقيقة`;
  const h = Math.round(m / 60);
  return h < 24 ? `قبل ${h} ساعة` : `قبل ${Math.round(h / 24)} يوم`;
}

function RequestCard({ r }: { r: ServiceRequest }) {
  return (
    <Card onPress={() => router.push(`/requests/${r.id}`)} accessibilityLabel={r.description}>
      <Row>
        <Badge tone={r.urgent ? 'bad' : 'neutral'} label={r.urgent ? 'عاجل' : 'عادي'} />
        <Badge tone={STATUS[r.status].tone} label={STATUS[r.status].label} />
        <View style={{ flex: 1 }} />
        <P small muted>{ago(r.created_at)}</P>
      </Row>
      <P>{r.description}</P>
      <P small muted>{r.kind === 'vet' ? 'طبيب بيطري' : 'مهندس زراعي'}{r.village ? ` · ${r.village}` : ''}</P>
    </Card>
  );
}

export default function Requests() {
  const { profile } = useAuth();
  const { data, loading, error } = useLoad(() => api.listRequests(), [profile?.id]);
  const isPro = profile?.role === 'vet' || profile?.role === 'agronomist';

  if (isPro) {
    const open = (data ?? []).filter((r) => r.status === 'open');
    const mine = (data ?? []).filter((r) => r.assignee_id === profile?.id);
    return (
      <Screen>
        <H1>طلبات المعالجة</H1>
        {profile?.verification_status !== 'verified' ? <Banner text="ستظهر لك الطلبات بعد توثيق حسابك من الإدارة." /> : null}
        {error ? <Banner tone="bad" text={error} /> : null}
        {loading && !data ? <Loading /> : null}
        <H2>طلبات مفتوحة في منطقتك</H2>
        <P small muted>أول مختص يقبل الطلب يأخذه.</P>
        {open.length ? open.map((r) => <RequestCard key={r.id} r={r} />) : <Empty text="لا طلبات مفتوحة الآن." />}
        <H2>طلباتي</H2>
        {mine.length ? mine.map((r) => <RequestCard key={r.id} r={r} />) : <Empty text="لم تقبل أي طلب بعد." />}
      </Screen>
    );
  }

  return (
    <Screen>
      <H1>طلباتي</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      {loading && !data ? <Loading /> : null}
      {data?.length === 0 ? <Empty text="لم ترسل أي طلب بعد." /> : null}
      {data?.map((r) => <RequestCard key={r.id} r={r} />)}
      {profile?.raises_livestock || profile?.keeps_poultry ? <Button title="اطلب طبيباً بيطرياً" onPress={() => router.push({ pathname: '/requests/new', params: { kind: 'vet' } })} /> : null}
      {profile?.farms ? <Button title="اطلب مهندساً زراعياً" variant="secondary" onPress={() => router.push({ pathname: '/requests/new', params: { kind: 'agronomist' } })} /> : null}
    </Screen>
  );
}
