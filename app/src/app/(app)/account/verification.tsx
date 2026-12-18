import React, { useState } from 'react';
import { SettingsScreen } from '../../../components/settings';
import { Badge, Banner, Button, Field, P } from '../../../components/ui';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { errorText } from '../../../lib/useLoad';

const STATUS = { verified: ['موثّق', 'good'], pending: ['قيد المراجعة', 'warn'], rejected: ['مرفوض', 'bad'], none: ['غير موثّق', 'warn'] } as const;

export default function Verification() {
  const { profile, refreshProfile } = useAuth();
  const [licence, setLicence] = useState('');
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!profile) return null;
  const [label, tone] = STATUS[profile.verification_status];
  const send = async () => {
    if (!licence.trim()) { setMsg({ t: 'اكتب الرقم.', ok: false }); return; }
    setBusy(true); setMsg(null);
    try { await api.requestVerification(licence.trim()); await refreshProfile(); setMsg({ t: 'أُرسل. ستراجع الإدارة طلبك.', ok: true }); }
    catch (e) { setMsg({ t: errorText(e), ok: false }); } finally { setBusy(false); }
  };
  return (
    <SettingsScreen title="التوثيق المهني" intro="الموثّقون فقط تصلهم طلبات المزارعين.">
      <Badge tone={tone} label={label} />
      {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}
      {profile.verification_status === 'verified'
        ? <P>حسابك موثّق. تستطيع إيقاف استقبال الطلبات مؤقتاً من «حسابي».</P>
        : (
          <>
            <Field label={profile.role === 'seller' ? 'رقم السجل التجاري أو رخصة المحل' : 'رقم بطاقة النقابة'} value={licence} onChangeText={setLicence} maxLength={60} />
            <Button title="أرسل للمراجعة" onPress={send} loading={busy} />
          </>
        )}
    </SettingsScreen>
  );
}
