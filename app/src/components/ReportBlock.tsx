import React, { useState } from 'react';
import { View } from 'react-native';
import { api, type ReportContext, type ReportReason } from '../lib/api';
import { confirmAsync } from '../lib/confirm';
import { errorText } from '../lib/useLoad';
import { Banner, Button, Card, Chip, Field, H2, P } from './ui';

export const REPORT_REASONS: Record<ReportReason, string> = {
  abuse: 'إساءة أو كلام غير لائق', fraud: 'احتيال أو خداع', spam: 'إزعاج أو إعلانات', wrong_info: 'معلومات خاطئة أو مضللة', other: 'سبب آخر',
};

/**
 * "Report" and "Block" for a person the user met in the app: the other side of a request, or a seller.
 * A report goes to Baydar's team; a block is private and takes effect at once.
 */
export function ReportBlock({ userId, name, context, requestId = null, onBlocked }: {
  userId: string; name: string; context: ReportContext; requestId?: string | null; onBlocked?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);

  const send = async () => {
    if (!reason) { setMsg({ t: 'اختر سبب البلاغ.', ok: false }); return; }
    setBusy(true); setMsg(null);
    try {
      await api.reportUser({ reported_id: userId, context, request_id: requestId, reason, details: details.trim() || null });
      setOpen(false); setReason(null); setDetails('');
      setMsg({ t: 'وصل بلاغك إلى فريق بيدر. نراجع البلاغات خلال 24 ساعة.', ok: true });
    } catch (e) { setMsg({ t: errorText(e), ok: false }); } finally { setBusy(false); }
  };
  const block = async () => {
    const what = context === 'shop' ? 'لن ترى متجره وأسعاره بعد الآن.' : 'لن تصلك رسائله، ولن يرى طلباتك الجديدة.';
    if (!(await confirmAsync(`حظر ${name}`, `${what} لا نخبره بالحظر، وتستطيع إلغاءه من «حسابي» ← «الخصوصية».`, 'احظر'))) return;
    setBusy(true); setMsg(null);
    try {
      await api.blockUser(userId);
      setMsg({ t: `حظرت ${name}.`, ok: true });
      onBlocked?.();
    } catch (e) { setMsg({ t: errorText(e), ok: false }); } finally { setBusy(false); }
  };

  return (
    <Card>
      <H2>هل أساء إليك؟</H2>
      {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}
      {open ? (
        <>
          <P small>ما سبب البلاغ عن {name}؟</P>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(Object.keys(REPORT_REASONS) as ReportReason[]).map((r) => <Chip key={r} label={REPORT_REASONS[r]} selected={reason === r} onPress={() => setReason(r)} />)}
          </View>
          <Field label="ماذا حدث؟ (اختياري)" value={details} onChangeText={setDetails} maxLength={500} multiline />
          <Button title="أرسل البلاغ" onPress={send} loading={busy} />
          <Button title="إلغاء" variant="ghost" onPress={() => { setOpen(false); setMsg(null); }} />
        </>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Button title="أبلّغ عن إساءة" variant="secondary" onPress={() => { setOpen(true); setMsg(null); }} />
          <Button title="احظر" variant="danger" onPress={block} loading={busy} />
        </View>
      )}
    </Card>
  );
}
