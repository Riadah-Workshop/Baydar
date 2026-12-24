import React, { useState } from 'react';
import { SettingsScreen } from '../../../components/settings';
import { Banner, Button, Card, Field, P } from '../../../components/ui';
import { api } from '../../../lib/api';
import { forgetLogin } from '../../../lib/quickLogin';
import { confirmAsync, notify } from '../../../lib/confirm';
import { errorText } from '../../../lib/useLoad';

export default function DeleteAccount() {
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const del = async () => {
    if (!(await confirmAsync('حذف الحساب', 'هل أنت متأكد؟ لا يمكن التراجع.', 'احذف'))) return;
    setBusy(true); setErr(null);
    try { await api.deleteAccount(); await forgetLogin(); notify('حُذف حسابك'); } catch (e) { setErr(errorText(e)); setBusy(false); }
  };
  return (
    <SettingsScreen title="حذف الحساب">
      <Card>
        <P>سيُحذف حسابك وأراضيك وقطيعك ومدجنتك وحساباتك وطلباتك نهائياً، ولا يمكن استعادتها.</P>
        <P small muted>نصيحة: نزّل نسخة من بياناتك أولاً من «حسابي».</P>
      </Card>
      {err ? <Banner tone="bad" text={err} /> : null}
      <Field label="اكتب «حذف» للتأكيد" value={confirm} onChangeText={setConfirm} />
      <Button title="احذف حسابي نهائياً" variant="danger" disabled={confirm.trim() !== 'حذف'} loading={busy} onPress={del} />
    </SettingsScreen>
  );
}
