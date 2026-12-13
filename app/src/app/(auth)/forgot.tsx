import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Banner, Button, Field, H1, OtpInput, P, PasswordMeter, PhoneField, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { notify } from '../../lib/confirm';
import { checkPassword } from '../../lib/password';
import { COUNTRIES, formatPhone, normalizePhone } from '../../lib/phone';
import { errorText } from '../../lib/useLoad';

/** Forgot password: phone → code (WhatsApp, SMS on resend) → new password (OWASP forgot-password flow). */
export default function Forgot() {
  const { setResetInProgress } = useAuth();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [country, setCountry] = useState(COUNTRIES[0]);
  const [phone, setPhone] = useState('');
  const [e164, setE164] = useState('');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const sendCode = async () => {
    const n = normalizePhone(phone, country);
    if (!n) { setError('رقم الهاتف غير صحيح.'); return; }
    setBusy(true); setError(null);
    try {
      await api.requestPasswordReset(n);
      setE164(n);
      // Same message whether or not the number is registered.
      setInfo('إذا كان هذا الرقم مسجلاً في بيدر، سيصلك رمز على واتساب خلال دقيقة.');
      setStep(2);
      setWait(60);
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };

  const verify = async () => {
    if (code.length !== 6) { setError('أدخل الرمز المكوّن من 6 أرقام.'); return; }
    setBusy(true); setError(null);
    setResetInProgress(true);
    try { await api.verifyResetCode(e164, code); setStep(3); setInfo(null); }
    catch (e) { setResetInProgress(false); setError(errorText(e)); }
    finally { setBusy(false); }
  };

  const save = async () => {
    const pc = checkPassword(pw, e164);
    if (!pc.ok) { setError('كلمة السر: ' + pc.problems.join('، ')); return; }
    if (pw !== pw2) { setError('كلمتا السر غير متطابقتين.'); return; }
    setBusy(true); setError(null);
    try {
      await api.setNewPassword(pw);
      notify('تم تغيير كلمة السر', 'استخدم كلمة السر الجديدة في المرة القادمة.');
      setResetInProgress(false); // opens the app (already signed in)
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };

  const cancel = async () => {
    if (step === 3) { await api.signOut(); setResetInProgress(false); }
    router.back();
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={cancel} />
      <H1>استعادة كلمة السر</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      {info ? <Banner tone="good" text={info} /> : null}
      {step === 1 && (
        <>
          <P muted>أدخل رقم هاتفك المسجل وسنرسل لك رمزاً.</P>
          <PhoneField value={phone} onChangeText={setPhone} country={country} onCountry={setCountry} />
          <Button title="أرسل الرمز" onPress={sendCode} loading={busy} />
        </>
      )}
      {step === 2 && (
        <>
          <P muted>أدخل الرمز المرسل إلى {formatPhone(e164)}</P>
          <OtpInput value={code} onChange={setCode} />
          <Button title="تحقق" onPress={verify} loading={busy} />
          <Button title={wait > 0 ? `لم يصل؟ يمكنك طلبه برسالة نصية بعد ${wait} ثانية` : 'لم يصل؟ أرسله برسالة نصية'} variant="ghost" disabled={wait > 0 || busy}
            onPress={async () => {
              setError(null);
              try { await api.requestPasswordReset(e164); setWait(60); setInfo('إذا كان هذا الرقم مسجلاً، أرسلنا الرمز برسالة نصية.'); } catch (e) { setError(errorText(e)); }
            }} />
          <Button title="غيّر الرقم" variant="ghost" onPress={() => { setStep(1); setCode(''); setInfo(null); }} />
          {api.mode === 'demo' ? <P small muted>في النسخة التجريبية الرمز هو 123456</P> : null}
        </>
      )}
      {step === 3 && (
        <>
          <Field label="كلمة السر الجديدة" value={pw} onChangeText={setPw} secure textContentType="newPassword" autoComplete="password-new" />
          <PasswordMeter password={pw} phone={e164} />
          <Field label="أعد كتابتها" value={pw2} onChangeText={setPw2} secure textContentType="newPassword" error={pw2 && pw !== pw2 ? 'غير متطابقة' : null} />
          <Button title="احفظ كلمة السر" onPress={save} loading={busy} />
        </>
      )}
    </Screen>
  );
}
