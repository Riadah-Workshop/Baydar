import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Badge, Banner, Button, Card, Chip, Empty, Field, H1, H2, Loading, P, Row, Screen } from '../../../components/ui';
import { PLACES, countryOf, flagOf } from '../../../content/places';
import { REPORT_REASONS } from '../../../components/ReportBlock';
import { api, type AbuseReport, type Broadcast, type Profile } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { confirmAsync } from '../../../lib/confirm';
import { formatPhone } from '../../../lib/phone';
import { colors } from '../../../lib/theme';
import { useWide } from '../../../lib/layout';
import { errorText, useLoad } from '../../../lib/useLoad';

type Tab = 'overview' | 'reports' | 'users' | 'broadcast' | 'audit';
const ROLE = { member: 'مزارع/مربي', vet: 'طبيب بيطري', agronomist: 'مهندس زراعي', seller: 'بائع', admin: 'مدير' } as const;
const STAT_LABEL: Record<string, string> = {
  users: 'المستخدمون', farmers: 'مزارعون', livestock: 'مربو مواشي', poultry: 'أصحاب مداجن', birds: 'طيور في العنابر', vets: 'أطباء موثّقون', agronomists: 'مهندسون موثّقون',
  pending_verifications: 'بانتظار التوثيق', open_requests: 'طلبات مفتوحة', accepted_requests: 'طلبات قيد المعالجة',
  closed_requests: 'طلبات مكتملة', animals: 'رؤوس مواشي', lands: 'أراضٍ مسجلة',
};

function UserRow({ u, onChange, me }: { u: Profile; onChange: () => void; me: string | null }) {
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => { try { await fn(); onChange(); } catch (e) { setErr(errorText(e)); } };
  return (
    <Card>
      <Row>
        <View style={{ flex: 1 }}><H2>{u.full_name}</H2><P small muted>{u.phone ? formatPhone(u.phone) : u.email ?? '—'} · {flagOf(u.country)} {u.governorate ?? '—'}</P></View>
        <Badge label={ROLE[u.role]} />
      </Row>
      <Row>
        {u.verification_status !== 'none' ? <Badge tone={u.verification_status === 'verified' ? 'good' : u.verification_status === 'pending' ? 'warn' : 'bad'}
          label={{ pending: 'قيد المراجعة', verified: 'موثّق', rejected: 'مرفوض', none: '' }[u.verification_status]} /> : null}
        {u.suspended ? <Badge tone="bad" label="موقوف" /> : null}
      </Row>
      {err ? <Banner tone="bad" text={err} /> : null}
      {u.verification_status === 'pending' ? (
        <Row>
          <View style={{ flex: 1 }}><Button title="وثّق" onPress={() => run(() => api.adminSetVerification(u.id, 'verified'))} /></View>
          <View style={{ flex: 1 }}><Button title="ارفض" variant="danger" onPress={() => run(() => api.adminSetVerification(u.id, 'rejected'))} /></View>
        </Row>
      ) : null}
      {u.id !== me ? (
        <Button title={u.suspended ? 'أعد تفعيل الحساب' : 'أوقف الحساب'} variant="ghost"
          onPress={async () => { if (await confirmAsync(u.suspended ? 'إعادة التفعيل' : 'إيقاف الحساب', u.full_name)) run(() => api.adminSetSuspended(u.id, !u.suspended)); }} />
      ) : null}
    </Card>
  );
}

function ReportRow({ r, onChange }: { r: AbuseReport; onChange: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => { try { await fn(); onChange(); } catch (e) { setErr(errorText(e)); } };
  return (
    <Card>
      <Row>
        <View style={{ flex: 1 }}><H2>{r.reported_name ?? '—'}</H2><P small muted>{r.context === 'shop' ? 'بلاغ عن متجر' : 'بلاغ في محادثة طلب'} · {r.created_at.slice(0, 10)}</P></View>
        <Badge tone="warn" label={REPORT_REASONS[r.reason]} />
      </Row>
      {r.details ? <P small>{r.details}</P> : null}
      <P small muted>المبلِّغ: {r.reporter_name ?? '—'}</P>
      {r.reported_suspended ? <Badge tone="bad" label="الحساب موقوف" /> : null}
      {err ? <Banner tone="bad" text={err} /> : null}
      <Row>
        {!r.reported_suspended ? (
          <View style={{ flex: 1 }}><Button title="أوقف الحساب" variant="danger"
            onPress={async () => { if (await confirmAsync('إيقاف الحساب', r.reported_name ?? '')) run(async () => { await api.adminSetSuspended(r.reported_id, true); await api.adminResolveReport(r.id); }); }} /></View>
        ) : null}
        <View style={{ flex: 1 }}><Button title="أغلق البلاغ" variant="secondary" onPress={() => run(() => api.adminResolveReport(r.id))} /></View>
      </Row>
    </Card>
  );
}

export default function Admin() {
  const wide = useWide();
  const { userId } = useAuth();
  const [tab, setTab] = useState<Tab>('overview');
  const [search, setSearch] = useState('');
  const stats = useLoad(() => api.adminStats());
  const pending = useLoad(() => api.adminListUsers({ pendingOnly: true }));
  const users = useLoad(() => api.adminListUsers({ search }), [search]);
  const audit = useLoad(() => api.adminAudit());
  const reports = useLoad(() => api.adminListReports());
  const [bTitle, setBTitle] = useState('');
  const [bBody, setBBody] = useState('');
  const [bCountry, setBCountry] = useState<string | null>(null);
  const [bGov, setBGov] = useState<string | null>(null);
  const [bAud, setBAud] = useState<Broadcast['audience']>('all');
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const refresh = () => { stats.reload(); pending.reload(); users.reload(); audit.reload(); reports.reload(); };

  const sendBroadcast = async () => {
    if (bTitle.trim().length < 2 || bBody.trim().length < 2) { setMsg({ t: 'اكتب العنوان والنص.', ok: false }); return; }
    try {
      await api.adminCreateBroadcast({ title: bTitle.trim(), body: bBody.trim(), governorate: bGov, audience: bAud, country: bCountry });
      setBTitle(''); setBBody(''); setMsg({ t: 'أُرسل التنبيه.', ok: true }); audit.reload();
    } catch (e) { setMsg({ t: errorText(e), ok: false }); }
  };

  return (
    <Screen>
      <H1>لوحة الإدارة</H1>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {([['overview', 'نظرة عامة'], ['reports', 'البلاغات'], ['users', 'المستخدمون'], ['broadcast', 'تنبيه عام'], ['audit', 'سجل التدقيق']] as const).map(([k, t]) => (
          <Chip key={k} label={t} selected={tab === k} onPress={() => setTab(k)} />
        ))}
      </View>

      {tab === 'overview' && (
        <>
          {stats.error ? <Banner tone="bad" text={stats.error} /> : null}
          {reports.data?.length ? <Banner tone="warn" text={`بلاغات مفتوحة بانتظار المراجعة: ${reports.data.length}. افتح «البلاغات».`} /> : null}
          {stats.loading && !stats.data ? <Loading /> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {stats.data && Object.entries(stats.data).map(([k, v]) => (
              <View key={k} style={{ width: wide ? '23.5%' : '48%', backgroundColor: colors.white, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 12 }}>
                <Text style={{ fontSize: 24, fontWeight: '700', color: colors.green }}>{v}</Text>
                <Text style={{ fontSize: 12.5, color: colors.inkSoft }}>{STAT_LABEL[k] ?? k}</Text>
              </View>
            ))}
          </View>
          <H2>بانتظار التوثيق</H2>
          {pending.data?.length === 0 ? <Empty text="لا طلبات توثيق." /> : null}
          {pending.data?.map((u) => <UserRow key={u.id} u={u} me={userId} onChange={refresh} />)}
        </>
      )}

      {tab === 'reports' && (
        <>
          <P small muted>بلاغات المستخدمين عن إساءة. راجعها خلال 24 ساعة: أوقف الحساب المسيء، أو أغلق البلاغ إن لم يكن في محله.</P>
          {reports.error ? <Banner tone="bad" text={reports.error} /> : null}
          {reports.loading && !reports.data ? <Loading /> : null}
          {reports.data?.length === 0 ? <Empty text="لا بلاغات مفتوحة." /> : null}
          {reports.data?.map((r) => <ReportRow key={r.id} r={r} onChange={refresh} />)}
        </>
      )}

      {tab === 'users' && (
        <>
          <Field label="ابحث بالاسم أو الرقم" value={search} onChangeText={setSearch} />
          {users.loading && !users.data ? <Loading /> : null}
          {users.data?.map((u) => <UserRow key={u.id} u={u} me={userId} onChange={refresh} />)}
        </>
      )}

      {tab === 'broadcast' && (
        <>
          {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}
          <Field label="العنوان" value={bTitle} onChangeText={setBTitle} maxLength={120} />
          <Field label="النص" value={bBody} onChangeText={setBBody} maxLength={2000} multiline style={{ minHeight: 90, textAlignVertical: 'top', padding: 12, fontSize: 16, flex: 1 }} />
          <H2>لمن؟</H2>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {([['all', 'الجميع'], ['farmers', 'المزارعون'], ['livestock', 'مربو المواشي'], ['pros', 'المختصون']] as const).map(([k, t]) => (
              <Chip key={k} label={t} selected={bAud === k} onPress={() => setBAud(k)} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="كل البلدان" selected={bCountry === null} onPress={() => { setBCountry(null); setBGov(null); }} />
            {PLACES.map((c) => <Chip key={c.code} label={`${flagOf(c.code)} ${c.name}`} selected={bCountry === c.code} onPress={() => { setBCountry(c.code); setBGov(null); }} />)}
          </View>
          {bCountry ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label={`كل ${countryOf(bCountry).name}`} selected={bGov === null} onPress={() => setBGov(null)} />
              {countryOf(bCountry).regions.map((g) => <Chip key={g.name} label={g.name} selected={bGov === g.name} onPress={() => setBGov(g.name)} />)}
            </View>
          ) : null}
          <Button title="أرسل التنبيه" onPress={sendBroadcast} />
        </>
      )}

      {tab === 'audit' && (
        <>
          {audit.error ? <Banner tone="bad" text={audit.error} /> : null}
          {audit.data?.length === 0 ? <Empty text="السجل فارغ." /> : null}
          {audit.data?.map((a) => (
            <Card key={a.id}><P small>{a.action} · {a.entity}</P><P small muted>{a.created_at.replace('T', ' ').slice(0, 16)}</P></Card>
          ))}
        </>
      )}
    </Screen>
  );
}
