import React, { useState } from 'react';
import { View } from 'react-native';
import { SettingsGroup, SettingsRow, SettingsScreen } from '../../../components/settings';
import { Banner, Button, Card, H2, P } from '../../../components/ui';
import { useAiConsent } from '../../../lib/aiConsent';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { errorText, useLoad } from '../../../lib/useLoad';

export default function Privacy() {
  const { userId } = useAuth();
  const consent = useAiConsent(userId);
  const blocked = useLoad(() => api.listBlocked());
  const [err, setErr] = useState<string | null>(null);
  const unblock = async (id: string) => {
    setErr(null);
    try { await api.unblockUser(id); blocked.reload(); } catch (e) { setErr(errorText(e)); }
  };
  return (
    <SettingsScreen title="الخصوصية">
      <Card>
        <P small>• رقمك لا يظهر لأي مختص قبل قبول طلبك.</P>
        <P small>• موقعك يظهر على مستوى القرية فقط.</P>
        <P small>• صور أرضك ومواشيك في مكان خاص لا يراه إلا أنت والمختص الذي تطلبه.</P>
        <P small>• جلستك محفوظة بشكل مشفّر على هاتفك.</P>
        <P small>• تستطيع تنزيل بياناتك أو حذف حسابك وكل بياناتك في أي وقت.</P>
        <P small>• تستطيع التبليغ عن أي مختص أو متجر أساء إليك وحظره، من صفحة الطلب أو صفحة المتجر.</P>
      </Card>
      <Card>
        <H2>الذكاء الاصطناعي</H2>
        <P small>«التشخيص بالصورة» و«اسأل بيدر» يرسلان صورتك أو سؤالك إلى نموذج Claude من شركة Anthropic (الولايات المتحدة) ليكتب الجواب، دون اسمك أو رقمك أو بريدك.</P>
        {consent.state === 'yes' ? (
          <>
            <P small>وافقتَ على هذا الإرسال على هذا الهاتف.</P>
            <Button title="اسحب موافقتي" variant="danger" onPress={consent.withdraw} />
          </>
        ) : consent.state === 'no' ? (
          <P small muted>لم توافق بعد. سنسألك عند أول صورة أو سؤال، ولا يُرسل شيء قبل موافقتك.</P>
        ) : null}
      </Card>
      <Card>
        <H2>المحظورون</H2>
        {err ?? blocked.error ? <Banner tone="bad" text={(err ?? blocked.error)!} /> : null}
        {blocked.data && !blocked.data.length ? <P small muted>لم تحظر أحداً.</P> : null}
        {(blocked.data ?? []).map((b) => (
          <View key={b.blocked_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}><P>{b.full_name}</P></View>
            <Button title="ألغِ الحظر" variant="ghost" onPress={() => unblock(b.blocked_id)} />
          </View>
        ))}
      </Card>
      <SettingsGroup>
        <SettingsRow icon="doc" tint="#5B5B7A" title="سياسة الخصوصية" href="/privacy" />
        <SettingsRow icon="doc" tint="#5B5B7A" title="شروط الاستخدام" href="/terms" />
      </SettingsGroup>
    </SettingsScreen>
  );
}
