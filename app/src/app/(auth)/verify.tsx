import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Banner, Button, H1, OtpInput, P, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { isEmail, showLogin } from '../../lib/login';
import { errorText } from '../../lib/useLoad';

export default function Verify() {
  const { login: loginParam, phone: phoneParam } = useLocalSearchParams<{ login?: string; phone?: string }>();
  const phone = loginParam ?? phoneParam ?? ''; // phone number or email
  const byEmail = isEmail(phone);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(60);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = async () => {
    if (code.length !== 6) { setError('أدخل الرمز المكوّن من 6 أرقام.'); return; }
    setBusy(true); setError(null);
    try { await api.verifySignUp(phone, code); } // the app opens automatically once verified
    catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };
  const resend = async () => {
    try { await api.resendSignUpCode(phone); setWait(60); setError(null); }
    catch (e) { setError(errorText(e)); }
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>أدخل رمز التحقق</H1>
      <P muted>{byEmail ? `أرسلنا رمز التحقق إلى بريدك ${showLogin(phone)}. إن لم تجده، افحص مجلد الرسائل غير المرغوب فيها.` : `أرسلنا رمز التحقق على واتساب إلى ${showLogin(phone)}`}</P>
      {error ? <Banner tone="bad" text={error} /> : null}
      <OtpInput value={code} onChange={setCode} />
      <Button title="تأكيد" onPress={submit} loading={busy} />
      {/* A resend within 10 minutes goes by SMS (no WhatsApp, or no internet on the phone). */}
      <Button title={byEmail
        ? (wait > 0 ? `إعادة الإرسال بعد ${wait} ثانية` : 'أعد إرسال الرمز')
        : (wait > 0 ? `لم يصل؟ يمكنك طلبه برسالة نصية بعد ${wait} ثانية` : 'لم يصل؟ أرسله برسالة نصية')} variant="ghost" disabled={wait > 0} onPress={resend} />
      {api.mode === 'demo' ? <P small muted>في النسخة التجريبية الرمز هو 123456</P> : null}
    </Screen>
  );
}
