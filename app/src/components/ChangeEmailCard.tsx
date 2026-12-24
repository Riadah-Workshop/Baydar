// Change the sign-in email: password first, so a stolen session alone cannot move the account to another mailbox.
// With "Confirm email" off the address changes at once and is proven afterwards (Account → email and phone);
// with it on, Supabase asks for a code from the current address and one from the new address first.
import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { normalizeEmail } from '../lib/login';
import { errorText } from '../lib/useLoad';
import { Banner, Button, Card, Explain, Field, H2, OtpInput, P } from './ui';

export function ChangeEmailCard({ currentEmail, onChanged }: { currentEmail: string; onChanged: (newEmail: string) => void | Promise<void> }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [typed, setTyped] = useState('');
  const [password, setPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [oldCode, setOldCode] = useState('');
  const [newCode, setNewCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async () => {
    const e = normalizeEmail(typed);
    if (!e) { setError('البريد الإلكتروني غير صحيح.'); return; }
    if (e === currentEmail) { setError('هذا هو بريدك الحالي.'); return; }
    if (!password) { setError('أدخل كلمة السر الحالية.'); return; }
    setBusy(true); setError(null);
    try {
      const r = await api.requestEmailChange(currentEmail, password, e);
      if (r === 'changed') { setTyped(''); setPassword(''); await onChanged(e); return; }
      setNewEmail(e); setPassword(''); setStep(2); setWait(60);
    } catch (x) { setError(errorText(x)); }
    finally { setBusy(false); }
  };

  const confirm = async () => {
    if (newCode.length !== 6) { setError('أدخل الرمز المكوّن من 6 أرقام الذي وصل إلى البريد الجديد.'); return; }
    if (oldCode && oldCode.length !== 6) { setError('رمز البريد الحالي من 6 أرقام.'); return; }
    setBusy(true); setError(null);
    try {
      await api.confirmEmailChange(currentEmail, oldCode, newEmail, newCode);
      const done = newEmail;
      setStep(1); setTyped(''); setOldCode(''); setNewCode(''); setNewEmail('');
      await onChanged(done);
    } catch (x) { setError(errorText(x)); }
    finally { setBusy(false); }
  };

  return (
    <Card>
      <H2>تغيير البريد الإلكتروني</H2>
      {error ? <Banner tone="bad" text={error} /> : null}
      {step === 1 ? (
        <>
          <P small muted>بريدك الحالي: {currentEmail}. نطلب كلمة سرك الحالية أولاً حتى لا يستطيع أحد غيرك نقل حسابك، ثم توثّق البريد الجديد برمز يصل إليه.</P>
          <Field label="البريد الجديد" value={typed} onChangeText={setTyped} keyboardType="email-address" autoCapitalize="none"
            textContentType="emailAddress" autoComplete="email" maxLength={254} textAlign="left" />
          <Field label="كلمة السر الحالية" value={password} onChangeText={setPassword} secure textContentType="password" autoComplete="current-password" />
          <Button title="أرسل رمزي التأكيد" variant="secondary" onPress={send} loading={busy} />
        </>
      ) : (
        <>
          <Explain title="لم يصلك الرمز؟"><P small>افحص البريدين، ومجلد الرسائل غير المرغوب فيها أيضاً. كل رمز صالح لمدة ساعة.</P></Explain>
          <P small>الرمز الذي وصل إلى بريدك الحالي ({currentEmail})</P>
          <OtpInput value={oldCode} onChange={setOldCode} />
          <P small>الرمز الذي وصل إلى البريد الجديد ({newEmail})</P>
          <OtpInput value={newCode} onChange={setNewCode} />
          <Button title="أكّد البريد الجديد" variant="secondary" onPress={confirm} loading={busy} />
          <Button title={wait > 0 ? `إعادة الإرسال بعد ${wait} ثانية` : 'أعد إرسال الرمزين'} variant="ghost" disabled={wait > 0 || busy}
            onPress={async () => {
              setError(null);
              try { await api.resendEmailChange(newEmail); setWait(60); } catch (x) { setError(errorText(x)); }
            }} />
          <Button title="إلغاء" variant="ghost" onPress={() => { setStep(1); setOldCode(''); setNewCode(''); setError(null); }} />
          {api.mode === 'demo' ? <P small muted>في النسخة التجريبية الرمزان هما 123456</P> : null}
        </>
      )}
    </Card>
  );
}
