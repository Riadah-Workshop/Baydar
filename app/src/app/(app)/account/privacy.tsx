import React from 'react';
import { SettingsGroup, SettingsRow, SettingsScreen } from '../../../components/settings';
import { Button, Card, H2, P } from '../../../components/ui';
import { useAiConsent } from '../../../lib/aiConsent';
import { useAuth } from '../../../lib/auth';

export default function Privacy() {
  const { userId } = useAuth();
  const consent = useAiConsent(userId);
  return (
    <SettingsScreen title="الخصوصية">
      <Card>
        <P small>• رقمك لا يظهر لأي مختص قبل قبول طلبك.</P>
        <P small>• موقعك يظهر على مستوى القرية فقط.</P>
        <P small>• صور أرضك ومواشيك في مكان خاص لا يراه إلا أنت والمختص الذي تطلبه.</P>
        <P small>• جلستك محفوظة بشكل مشفّر على هاتفك.</P>
        <P small>• تستطيع تنزيل بياناتك أو حذف حسابك وكل بياناتك في أي وقت.</P>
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
      <SettingsGroup>
        <SettingsRow icon="doc" tint="#5B5B7A" title="سياسة الخصوصية" href="/privacy" />
        <SettingsRow icon="doc" tint="#5B5B7A" title="شروط الاستخدام" href="/terms" />
      </SettingsGroup>
    </SettingsScreen>
  );
}
