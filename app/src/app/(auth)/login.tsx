import { Link, router } from 'expo-router';
import { useSiteCountry } from '../../lib/siteCountry';
import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { LoginInput, useLoginInput } from '../../components/LoginInput';
import { Banner, Button, Checkbox, Field, H1, P, Screen } from '../../components/ui';
import { api, AppError } from '../../lib/api';
import { biometric, forgetLogin, getSaved, saveLogin, unlockSaved, type Biometric, type Saved } from '../../lib/quickLogin';
import { errorText } from '../../lib/useLoad';

export default function Login() {
  const [siteCountry] = useSiteCountry();
  const id = useLoginInput(siteCountry);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Signed up but never typed the code: offer a new one instead of a dead end.
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // «احفظ معلومات الدخول»: the sign-in name on this phone or browser; on a phone with a fingerprint or face
  // scanner, also the password, read back only after the scanner confirms the owner (lib/quickLogin).
  const [saved, setSaved] = useState<Saved | null>(null);
  const [bio, setBio] = useState<Biometric>(null);
  const [remember, setRemember] = useState(false);
  const [useBio, setUseBio] = useState(true);
  const { fill } = id;

  useEffect(() => {
    let alive = true;
    void (async () => {
      const [s, b] = await Promise.all([getSaved(), biometric()]);
      if (!alive) return;
      setSaved(s); setBio(b);
      if (s) { fill(s.login); setRemember(true); setUseBio(s.biometric || !s.password); }
    })();
    return () => { alive = false; };
    // once, when the screen opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const afterSignIn = async (login: string, pw: string) => {
    if (remember) await saveLogin(login, bio && useBio ? pw : null, !!bio && useBio);
    else await forgetLogin();
  };

  const submit = async () => {
    if (!id.login) { setError(id.invalidText); return; }
    if (!password) { setError('أدخل كلمة السر.'); return; }
    setBusy(true); setError(null); setUnconfirmed(null);
    try {
      await api.signIn(id.login, password);
      await afterSignIn(id.login, password);
    } catch (e) {
      setError(errorText(e));
      if (e instanceof AppError && e.code === 'not_confirmed') setUnconfirmed(id.login);
    } finally {
      setBusy(false);
    }
  };

  const quick = async () => {
    if (!bio) return;
    setError(null);
    const creds = await unlockSaved(bio.label);
    if (!creds) return; // cancelled
    setBusy(true);
    try {
      await api.signIn(creds.login, creds.password);
    } catch (e) {
      if (e instanceof AppError && e.code === 'invalid_credentials') {
        // the password was changed elsewhere: forget it, keep the name
        await saveLogin(creds.login, null, false);
        setSaved(await getSaved());
        setError('كلمة السر المحفوظة لم تعد صحيحة. ادخل بكلمة السر مرة واحدة لتحفظها من جديد.');
      } else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const canQuick = !!bio && !!saved?.biometric && !!saved.password;
  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>تسجيل الدخول</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      {unconfirmed ? (
        <Button title="أرسل رمز التأكيد من جديد" variant="secondary" loading={busy} onPress={async () => {
          setBusy(true);
          try { await api.resendSignUpCode(unconfirmed); router.push({ pathname: '/verify', params: { login: unconfirmed } }); }
          catch (e) { setError(errorText(e)); }
          finally { setBusy(false); }
        }} />
      ) : null}
      {canQuick ? (
        <>
          <Button title={`ادخل بـ${bio.label}`} onPress={quick} loading={busy} />
          <P small muted style={{ textAlign: 'center' }}>أو اكتب كلمة السر:</P>
        </>
      ) : null}
      <LoginInput state={id} />
      <Field label="كلمة السر" value={password} onChangeText={setPassword} secure textContentType="password" autoComplete="current-password" onSubmitEditing={submit} />
      <Checkbox label={Platform.OS === 'web' ? 'احفظ معلومات الدخول على هذا المتصفح' : 'احفظ معلومات الدخول على هذا الهاتف'} checked={remember} onChange={setRemember} />
      {remember && bio ? <Checkbox label={`وادخل بـ${bio.label} في المرة القادمة`} checked={useBio} onChange={setUseBio} /> : null}
      <Button title="دخول" variant={canQuick ? 'secondary' : 'primary'} onPress={submit} loading={busy} />
      <Link href="/forgot" style={{ color: '#1F4D3A', fontWeight: '600', textAlign: 'center', padding: 12 }}>نسيت كلمة السر؟</Link>
      <P small muted>بعد 5 محاولات خاطئة يتوقف الدخول مؤقتاً لحماية حسابك.{remember && Platform.OS === 'web' ? ' يحفظ المتصفح كلمة السر إن سمحت له.' : ''}</P>
    </Screen>
  );
}
