import { Link, router } from 'expo-router';
import React, { useState } from 'react';
import { Banner, Button, Field, H1, P, PhoneField, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { COUNTRIES, normalizePhone } from '../../lib/phone';
import { errorText } from '../../lib/useLoad';

export default function Login() {
  const [country, setCountry] = useState(COUNTRIES[0]);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const e164 = normalizePhone(phone, country);
    if (!e164) { setError('رقم الهاتف غير صحيح.'); return; }
    if (!password) { setError('أدخل كلمة السر.'); return; }
    setBusy(true); setError(null);
    try {
      await api.signIn(e164, password);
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
      <PhoneField value={phone} onChangeText={setPhone} country={country} onCountry={setCountry} />
      <Field label="كلمة السر" value={password} onChangeText={setPassword} secure textContentType="password" autoComplete="password" onSubmitEditing={submit} />
      <Button title="دخول" onPress={submit} loading={busy} />
      <Link href="/forgot" style={{ color: '#1F4D3A', fontWeight: '600', textAlign: 'center', padding: 12 }}>نسيت كلمة السر؟</Link>
      <P small muted>بعد 5 محاولات خاطئة يتوقف الدخول مؤقتاً لحماية حسابك.</P>
    </Screen>
  );
}
