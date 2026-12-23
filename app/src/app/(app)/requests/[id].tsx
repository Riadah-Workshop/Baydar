import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { ReportBlock } from '../../../components/ReportBlock';
import { Badge, Banner, Button, Card, Chip, Field, H1, H2, Loading, P, Row, Screen } from '../../../components/ui';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { confirmAsync } from '../../../lib/confirm';
import { formatPhone, toLatinDigits } from '../../../lib/phone';
import { colors } from '../../../lib/theme';
import { errorText, useLoad } from '../../../lib/useLoad';
import { STATUS } from '../../../lib/requestStatus';

export default function RequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId, profile } = useAuth();
  const { data, loading, error, reload } = useLoad(async () => {
    const r = await api.getRequest(id!);
    if (!r) return null;
    const party = r.requester_id === userId || r.assignee_id === userId;
    const [contact, messages, animal] = await Promise.all([
      party ? api.requestContact(r.id) : Promise.resolve(null),
      party ? api.listMessages(r.id) : Promise.resolve([]),
      r.animal_id && (r.requester_id === userId || r.assignee_id === userId) ? api.getAnimal(r.animal_id) : Promise.resolve(null),
    ]);
    return { r, contact, messages, animal };
  }, [id, userId]);
  const [msg, setMsg] = useState('');
  const [tTitle, setTTitle] = useState('');
  const [tDays, setTDays] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading && !data) return <Screen><Loading /></Screen>;
  if (!data) return <Screen><Button title="→ رجوع" variant="ghost" onPress={() => router.back()} /><Banner tone="bad" text={error ?? 'الطلب غير متاح.'} /></Screen>;
  const { r, contact, messages, animal } = data;
  const amRequester = r.requester_id === userId;
  const amAssignee = r.assignee_id === userId;
  const otherId = amRequester ? r.assignee_id : amAssignee ? r.requester_id : null;
  const canAccept = r.status === 'open' && !amRequester && (profile?.role === r.kind) && profile?.verification_status === 'verified';

  const act = async (fn: () => Promise<void>, done?: string) => {
    setBusy(true); setErr(null); setOk(null);
    try { await fn(); if (done) setOk(done); await reload(); } catch (e) { setErr(errorText(e)); await reload(); }
    finally { setBusy(false); }
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <Row><Badge tone={r.urgent ? 'bad' : 'neutral'} label={r.urgent ? 'عاجل' : 'عادي'} /><Badge tone={STATUS[r.status].tone} label={STATUS[r.status].label} /></Row>
      <H1>{r.kind === 'vet' ? 'طلب طبيب بيطري' : 'طلب مهندس زراعي'}</H1>
      {err ? <Banner tone="bad" text={err} /> : null}
      {ok ? <Banner tone="good" text={ok} /> : null}
      <Card>
        <P>{r.description}</P>
        <P small muted>{[r.governorate, r.village].filter(Boolean).join(' · ')}</P>
        {animal ? <P small>الحيوان: {animal.tag}{animal.breed ? ` · ${animal.breed}` : ''}</P> : null}
      </Card>

      {canAccept ? <Button title="اقبل الطلب" onPress={() => act(() => api.acceptRequest(r.id), 'قبلت الطلب. ظهر لك رقم المربي.')} loading={busy} /> : null}
      {amRequester && r.status === 'open' ? (
        <>
          <Banner tone="good" text="أُرسل الطلب إلى المختصين الموثّقين في منطقتك. سيظهر اسم المختص هنا عند القبول." />
          <Button title="ألغِ الطلب" variant="danger" onPress={async () => { if (await confirmAsync('إلغاء الطلب', 'هل تريد إلغاء هذا الطلب؟')) act(() => api.cancelRequest(r.id)); }} />
        </>
      ) : null}

      {contact ? (
        <Card>
          <H2>{amRequester ? 'المختص' : 'صاحب الطلب'}: {contact.full_name}</H2>
          {contact.phone ? <Button title={`اتصال ${formatPhone(contact.phone)}`} onPress={() => Linking.openURL(`tel:+${contact.phone}`)} /> : null}
        </Card>
      ) : null}

      {(amRequester || amAssignee) && r.status !== 'open' ? (
        <Card>
          <H2>المحادثة</H2>
          {messages.length === 0 ? <P small muted>لا رسائل بعد.</P> : messages.map((m) => (
            <View key={m.id} style={{ alignSelf: m.sender_id === userId ? 'flex-start' : 'flex-end', backgroundColor: m.sender_id === userId ? colors.greenTint : colors.ground, borderRadius: 12, padding: 10, maxWidth: '85%' }}>
              <P small>{m.body}</P>
            </View>
          ))}
          {r.status === 'accepted' ? (
            <>
              <Field label="رسالة" value={msg} onChangeText={setMsg} maxLength={2000} />
              <Button title="أرسل" variant="secondary" onPress={() => { const b = msg.trim(); if (b) act(async () => { await api.sendMessage(r.id, b); setMsg(''); }); }} />
            </>
          ) : null}
        </Card>
      ) : null}

      {amAssignee && r.status === 'accepted' && animal ? (
        <Card>
          <H2>اكتب العلاج في سجل الحيوان</H2>
          <Field label="التشخيص والدواء" value={tTitle} onChangeText={setTTitle} maxLength={120} />
          <Field label="فترة السحب بالأيام (لا يُباع الحليب أو اللحم خلالها)" value={tDays} onChangeText={setTDays} keyboardType="number-pad" />
          <Button title="احفظ في سجل الحيوان" variant="secondary" onPress={() => {
            if (!tTitle.trim()) { setErr('اكتب التشخيص والدواء.'); return; }
            const days = parseInt(toLatinDigits(tDays), 10);
            act(async () => {
              await api.addAnimalEvent({ animal_id: animal.id, kind: 'treatment', title: tTitle.trim(), details: null, withdrawal_days: Number.isFinite(days) ? days : null, occurred_on: new Date().toISOString().slice(0, 10), due_on: null });
              setTTitle(''); setTDays('');
            }, 'حُفظ العلاج في سجل الحيوان.');
          }} />
        </Card>
      ) : null}

      {contact && otherId ? <ReportBlock userId={otherId} name={contact.full_name} context="request" requestId={r.id} onBlocked={reload} /> : null}

      {(amAssignee || amRequester) && r.status === 'accepted' ? <Button title="أنهِ الطلب" variant="secondary" onPress={() => act(() => api.closeRequest(r.id), 'اكتمل الطلب.')} /> : null}
      {amRequester && r.status === 'closed' ? (
        <Card>
          <H2>{r.rating ? `تقييمك: ${r.rating} من 5` : 'قيّم الخدمة'}</H2>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[1, 2, 3, 4, 5].map((n) => <Chip key={n} label={String(n)} selected={r.rating === n} onPress={() => act(() => api.rateRequest(r.id, n), 'شكراً لتقييمك.')} />)}
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}
