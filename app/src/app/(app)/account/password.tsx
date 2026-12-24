import React, { useState } from 'react';
import { SettingsScreen } from '../../../components/settings';
import { Banner, Button, Field, PasswordMeter } from '../../../components/ui';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { checkPassword } from '../../../lib/password';
import { updateSavedPassword } from '../../../lib/quickLogin';
import { errorText } from '../../../lib/useLoad';

export default function ChangePassword() {
  const { profile } = useAuth();
  const [cur, setCur] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!profile) return null;
  const login = profile.phone ?? profile.email ?? '';
  const save = async () => {
    setMsg(null);
    const c = checkPassword(pw, login);
    if (!cur) { setMsg({ t: 'اكتب كلمة السر الحالية.', ok: false }); return; }
    if (!c.ok) { setMsg({ t: 'كلمة السر: ' + c.problems.join('، '), ok: false }); return; }
    if (pw !== pw2) { setMsg({ t: 'كلمتا السر غير متطابقتين.', ok: false }); return; }
    setBusy(true);
    try { await api.changePassword(login, cur, pw); await updateSavedPassword(pw); setCur(''); setPw(''); setPw2(''); setMsg({ t: 'تم تغيير كلمة السر.', ok: true }); }
    catch (e) { setMsg({ t: errorText(e), ok: false }); } finally { setBusy(false); }
  };
  return (
    <SettingsScreen title="كلمة السر" intro="اختر كلمة سر طويلة يسهل عليك تذكرها، مثل ثلاث كلمات ورقم.">
      {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}
      <Field label="كلمة السر الحالية" value={cur} onChangeText={setCur} secure textContentType="password" autoComplete="current-password" />
      <Field label="كلمة السر الجديدة" value={pw} onChangeText={setPw} secure textContentType="newPassword" autoComplete="new-password" />
      <PasswordMeter password={pw} phone={login} />
      <Field label="أعد كتابتها" value={pw2} onChangeText={setPw2} secure textContentType="newPassword" autoComplete="new-password" error={pw2 && pw !== pw2 ? 'غير متطابقة' : null} />
      <Button title="غيّر كلمة السر" onPress={save} loading={busy} />
    </SettingsScreen>
  );
}
