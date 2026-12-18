import React from 'react';
import { SettingsGroup, SettingsRow, SettingsScreen } from '../../../components/settings';
import { Card, P } from '../../../components/ui';

export default function Privacy() {
  return (
    <SettingsScreen title="الخصوصية">
      <Card>
        <P small>• رقمك لا يظهر لأي مختص قبل قبول طلبك.</P>
        <P small>• موقعك يظهر على مستوى القرية فقط.</P>
        <P small>• صور أرضك ومواشيك في مكان خاص لا يراه إلا أنت والمختص الذي تطلبه.</P>
        <P small>• جلستك محفوظة بشكل مشفّر على هاتفك.</P>
        <P small>• تستطيع تنزيل بياناتك أو حذف حسابك وكل بياناتك في أي وقت.</P>
      </Card>
      <SettingsGroup>
        <SettingsRow icon="doc" tint="#5B5B7A" title="سياسة الخصوصية" href="/privacy" />
        <SettingsRow icon="doc" tint="#5B5B7A" title="شروط الاستخدام" href="/terms" />
      </SettingsGroup>
    </SettingsScreen>
  );
}
