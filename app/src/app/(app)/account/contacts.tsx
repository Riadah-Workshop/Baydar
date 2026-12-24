// Email and phone: add either one as a way in, and prove each with a 6-digit code sent to it
// (profiles.email_verified_at / phone_verified_at, set by the confirm-contact function).
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { SettingsRow, SettingsScreen } from '../../../components/settings';
import { Badge, Banner, Button, Card, Explain, Field, H2, OtpInput, P, PhoneField } from '../../../components/ui';
import { api, AppError, type Profile } from '../../../lib/api';
import type { ContactKind } from '../../../lib/api/backend';
import { useAuth } from '../../../lib/auth';
import { loginMethods, normalizeEmail } from '../../../lib/login';
import { COUNTRIES, formatPhone, normalizePhone } from '../../../lib/phone';
import { errorText } from '../../../lib/useLoad';

const NAME: Record<ContactKind, string> = { email: 'البريد الإلكتروني', phone: 'رقم الجوال' };

export default function Contacts() {
  const { profile, refreshProfile } = useAuth();
  useFocusEffect(useCallback(() => { void refreshProfile(); }, [refreshProfile]));
  if (!profile) return null;
  const methods = loginMethods();
  const showPhone = methods.includes('phone') || !!profile.phone;
  const showEmail = methods.includes('email') || !!profile.email;
  return (
    <SettingsScreen title="البريد والجوال" intro="وثّق بريدك أو جوالك برمز يصل إليه. بهما تستعيد حسابك إن نسيت كلمة السر، ونتواصل معك بأمان.">
      {showEmail ? <ContactCard kind="email" profile={profile} onChanged={refreshProfile} /> : null}
      {showPhone ? <ContactCard kind="phone" profile={profile} onChanged={refreshProfile} /> : (
        <P small muted>التوثيق بالجوال يُتاح قريباً. رقم التواصل الذي يراه الطبيب أو المهندس تغيّره من «معلوماتي».</P>
      )}
      {profile.email ? <SettingsRow icon="mail" tint="#3B6FA0" title="تغيير البريد الإلكتروني" value={profile.email} href="/account/email" /> : null}
    </SettingsScreen>
  );
}

function ContactCard({ kind, profile, onChanged }: { kind: ContactKind; profile: Profile; onChanged: () => Promise<void> }) {
  const value = kind === 'email' ? profile.email : profile.phone;
  const verified = kind === 'email' ? profile.email_verified_at : profile.phone_verified_at;
  // idle → code (proving) ; add → addCode (Supabase asked for a code before adding)
  const [stage, setStage] = useState<'idle' | 'code' | 'addCode'>('idle');
  const [code, setCode] = useState('');
  const [typed, setTyped] = useState('');
  const [country, setCountry] = useState<(typeof COUNTRIES)[number]>(COUNTRIES.find((c) => c.code === (profile.country ?? 'SY')) ?? COUNTRIES[0]);
  const [pending, setPending] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const act = async (f: () => Promise<void>) => {
    setBusy(true); setMsg(null);
    try { await f(); } catch (e) { setMsg({ t: errorText(e), ok: false }); } finally { setBusy(false); }
  };
  const send = () => act(async () => {
    await api.sendContactCode(kind);
    setCode(''); setStage('code'); setWait(60);
  });
  const confirm = () => act(async () => {
    if (code.length < 6) throw new AppError('أدخل الرمز المكوّن من 6 أرقام.', 'invalid');
    await api.confirmContact(kind, code);
    setStage('idle'); setCode('');
    await onChanged();
    setMsg({ t: kind === 'email' ? 'تم توثيق بريدك.' : 'تم توثيق رقم جوالك.', ok: true });
  });
  const add = () => act(async () => {
    const v = kind === 'email' ? normalizeEmail(typed) : normalizePhone(typed, country);
    if (!v) throw new AppError(kind === 'email' ? 'البريد الإلكتروني غير صحيح.' : 'رقم الجوال غير صحيح.', 'invalid');
    const r = await api.addLogin(kind, v);
    if (r === 'code_sent') { setPending(v); setCode(''); setStage('addCode'); setWait(60); return; }
    setTyped('');
    await onChanged();
    setMsg({ t: kind === 'email' ? 'أضفنا بريدك، وتستطيع الدخول به. وثّقه الآن.' : 'أضفنا رقمك، وتستطيع الدخول به. وثّقه الآن.', ok: true });
  });
  const confirmAdd = () => act(async () => {
    if (!pending || code.length < 6) throw new AppError('أدخل الرمز المكوّن من 6 أرقام.', 'invalid');
    await api.confirmAddLogin(kind, pending, code);
    setStage('idle'); setCode(''); setPending(null); setTyped('');
    await onChanged();
  });

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <H2>{NAME[kind]}</H2>
        {value ? <Badge label={verified ? '✓ موثّق' : 'غير موثّق'} tone={verified ? 'good' : 'warn'} /> : null}
      </View>
      {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}
      {value ? (
        <>
          <P>{kind === 'email' ? value : formatPhone(value)}</P>
          {!verified && stage === 'idle' ? (
            <Button title="أرسل رمز التوثيق" variant="secondary" onPress={send} loading={busy} />
          ) : null}
          {stage === 'code' ? (
            <>
              <P small>{kind === 'email' ? 'اكتب الرمز الذي وصل إلى بريدك.' : 'اكتب الرمز الذي وصلك على واتساب أو برسالة نصية.'}</P>
              <OtpInput value={code} onChange={setCode} />
              <Button title="وثّق" onPress={confirm} loading={busy} />
              <Button title={wait > 0 ? `إعادة الإرسال بعد ${wait} ثانية` : 'أعد إرسال الرمز'} variant="ghost" disabled={wait > 0 || busy} onPress={send} />
              {kind === 'email' ? <Explain title="لم يصلك الرمز؟"><P small>افحص مجلد الرسائل غير المرغوب فيها. الرمز صالح لمدة ساعة.</P></Explain> : null}
            </>
          ) : null}
        </>
      ) : stage === 'addCode' ? (
        <>
          <P small>اكتب الرمز الذي وصل إلى {kind === 'email' ? pending : formatPhone(pending)}.</P>
          <OtpInput value={code} onChange={setCode} />
          <Button title="أضف وثبّت" onPress={confirmAdd} loading={busy} />
          <Button title="إلغاء" variant="ghost" onPress={() => { setStage('idle'); setPending(null); setCode(''); }} />
        </>
      ) : (
        <>
          <P small muted>{kind === 'email' ? 'أضف بريدك لتدخل به أيضاً وتستعيد حسابك عند الحاجة.' : 'أضف رقمك لتدخل به أيضاً وتستعيد حسابك عند الحاجة.'}</P>
          {kind === 'email' ? (
            <Field label="البريد الإلكتروني" value={typed} onChangeText={setTyped} keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
              textContentType="emailAddress" autoComplete="email" maxLength={254} textAlign="left" />
          ) : (
            <PhoneField value={typed} onChangeText={setTyped} country={country} onCountry={setCountry} />
          )}
          <Button title={kind === 'email' ? 'أضف البريد' : 'أضف الرقم'} variant="secondary" onPress={add} loading={busy} />
        </>
      )}
      {api.mode === 'demo' && (stage === 'code' || stage === 'addCode') ? <P small muted>في النسخة التجريبية الرمز هو 123456</P> : null}
    </Card>
  );
}
