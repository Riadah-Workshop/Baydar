import { router } from 'expo-router';
import React, { useState } from 'react';
import { ChangeEmailCard } from '../../../components/ChangeEmailCard';
import { SettingsScreen } from '../../../components/settings';
import { Banner, P } from '../../../components/ui';
import { useAuth } from '../../../lib/auth';

export default function ChangeEmail() {
  const { profile, refreshProfile } = useAuth();
  const [done, setDone] = useState<string | null>(null);
  if (!profile) return null;
  if (!profile.email || profile.phone) { router.replace('/account'); return null; }
  return (
    <SettingsScreen title="البريد الإلكتروني" intro={`تدخل الآن بـ ${profile.email}. للتغيير نطلب كلمة السر ورمزاً من البريدين، حتى لا يستطيع أحد نقل حسابك.`}>
      {done ? <Banner tone="good" text={`تغيّر بريدك إلى ${done}. استخدمه للدخول من الآن.`} /> : null}
      <ChangeEmailCard currentEmail={profile.email} onChanged={async (e) => { await refreshProfile(); setDone(e); }} />
      <P small muted>لا يصلك الرمز؟ انظر في مجلد الرسائل غير المرغوبة.</P>
    </SettingsScreen>
  );
}
