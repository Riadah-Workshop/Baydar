// Fingerprint / Face ID sign-in on this phone: turn it on (asks the password once) or off (forgets what was saved).
import React, { useEffect, useState } from 'react';
import { SettingsScreen } from '../../../components/settings';
import { Banner, Button, Field, P } from '../../../components/ui';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { biometric, forgetLogin, getSaved, saveLogin, unlockSaved, type Biometric, type Saved } from '../../../lib/quickLogin';
import { errorText } from '../../../lib/useLoad';

export default function QuickLogin() {
  const { profile } = useAuth();
  const [bio, setBio] = useState<Biometric | undefined>(undefined);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const [b, s] = await Promise.all([biometric(), getSaved()]);
      if (alive) { setBio(b); setSaved(s); }
    })();
    return () => { alive = false; };
  }, []);
  if (!profile || bio === undefined) return null;
  const login = profile.email ?? profile.phone ?? '';
  const on = !!saved?.biometric && !!saved.password;

  const turnOn = async () => {
    if (!bio) return;
    if (!pw) { setMsg({ t: 'اكتب كلمة السر.', ok: false }); return; }
    setBusy(true); setMsg(null);
    try {
      await api.signIn(login, pw); // checks the password (same account, a fresh session)
      await saveLogin(login, pw, true);
      // make sure the fingerprint or face works on this phone before relying on it
      if (!(await unlockSaved(bio.label))) { await forgetLogin(); setMsg({ t: `لم يكتمل التحقق بـ${bio.label}. حاول مرة أخرى.`, ok: false }); return; }
      setPw(''); setSaved(await getSaved());
      setMsg({ t: `تم. في المرة القادمة ادخل بـ${bio.label} من شاشة الدخول.`, ok: true });
    } catch (e) { setMsg({ t: errorText(e), ok: false }); }
    finally { setBusy(false); }
  };
  const turnOff = async () => {
    await forgetLogin();
    setSaved(null);
    setMsg({ t: 'أوقفنا الدخول السريع وحذفنا ما كان محفوظاً على هذا الهاتف.', ok: true });
  };

  return (
    <SettingsScreen title={bio ? `الدخول بـ${bio.label}` : 'الدخول السريع'}
      intro="تُحفظ معلومات الدخول على هذا الهاتف فقط، في المكان المحمي بقفل الهاتف، ولا تُرسل إلى أي جهة.">
      {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}
      {!bio ? (
        <P>هذا الهاتف لا يدعم البصمة أو بصمة الوجه، أو لم تُضِفها في إعدادات الهاتف بعد.</P>
      ) : on ? (
        <>
          <P>مفعّل على هذا الهاتف لـ {saved?.login}.</P>
          <Button title="أوقفه واحذف المعلومات المحفوظة" variant="secondary" onPress={turnOff} />
        </>
      ) : (
        <>
          <P>اكتب كلمة سرك مرة واحدة، ثم ادخل بعدها بـ{bio.label}.</P>
          <Field label="كلمة السر" value={pw} onChangeText={setPw} secure textContentType="password" autoComplete="current-password" onSubmitEditing={turnOn} />
          <Button title={`فعّل الدخول بـ${bio.label}`} onPress={turnOn} loading={busy} />
        </>
      )}
      {saved && !on ? (
        <Button title="احذف معلومات الدخول المحفوظة" variant="ghost" onPress={turnOff} />
      ) : null}
    </SettingsScreen>
  );
}
