import { Link, router } from 'expo-router';
import { useSiteCountry } from '../../lib/siteCountry';
import React, { useState } from 'react';
import { LoginInput, useLoginInput } from '../../components/LoginInput';
import { Banner, Button, Field, H1, P, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { errorText } from '../../lib/useLoad';

export default function Login() {
  const [siteCountry] = useSiteCountry();
  const id = useLoginInput(siteCountry);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!id.login) { setError(id.invalidText); return; }
    if (!password) { setError('أدخل كلمة السر.'); return; }
    setBusy(true); setError(null);
    try {
      await api.signIn(id.login, password);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>تسجيل الدخول</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      <LoginInput state={id} />
      <Field label="كلمة السر" value={password} onChangeText={setPassword} secure textContentType="password" autoComplete="password" onSubmitEditing={submit} />
      <Button title="دخول" onPress={submit} loading={busy} />
      <Link href="/forgot" style={{ color: '#1F4D3A', fontWeight: '600', textAlign: 'center', padding: 12 }}>نسيت كلمة السر؟</Link>
      <P small muted>بعد 5 محاولات خاطئة يتوقف الدخول مؤقتاً لحماية حسابك.</P>
    </Screen>
  );
}
