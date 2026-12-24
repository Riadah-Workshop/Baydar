import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon3D } from '../../components/Icon3D';
import { Banner, Button, Card, Field, H1, H2, P, PasswordMeter, PhoneField, Screen } from '../../components/ui';
import { PlacePicker } from '../../components/PlacePicker';
import { useSiteCountry } from '../../lib/siteCountry';
import { api, type SignUpMeta } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { isEmail, loginMethods, normalizeEmail } from '../../lib/login';
import { checkPassword } from '../../lib/password';
import { COUNTRIES, normalizePhone } from '../../lib/phone';
import { colors } from '../../lib/theme';
import { errorText } from '../../lib/useLoad';

// The five roles of Baydar. Farmers and livestock keepers are both "member" accounts (they may do both);
// vets, agronomists and seed sellers are reviewed by the admin before farmers see them.
type Who = 'farmer' | 'keeper' | 'vet' | 'agronomist' | 'seller';
const WHO: { id: Who; title: string; sub: string; emoji: string }[] = [
  { id: 'farmer', title: 'مزارع', sub: 'أزرع أرضاً: حبوب، خضار، فواكه، ورود…', emoji: '🌾' },
  { id: 'keeper', title: 'مربي مواشي ودواجن', sub: 'أغنام، ماعز، أبقار، إبل، دواجن، فقاسات', emoji: '🐑' },
  { id: 'vet', title: 'طبيب بيطري', sub: 'أستقبل طلبات المعالجة', emoji: '🩺' },
  { id: 'agronomist', title: 'مهندس زراعي', sub: 'أستقبل طلبات الاستشارة', emoji: '👨‍🌾' },
  { id: 'seller', title: 'بائع بذور وأشتال وورود', sub: 'أعرض متجري وموقعه وأسعاري', emoji: '🏪' },
];
const isMember = (w: Who) => w === 'farmer' || w === 'keeper';

export default function SignUp() {
  const [step, setStep] = useState(1);
  const [who, setWhoRaw] = useState<Who>('farmer');
  const [farms, setFarms] = useState(true);
  const [live, setLive] = useState(false);
  // picking a role ticks its main activity; the farmer can tick the others too
  const setWho = (w: Who) => { setWhoRaw(w); if (w === 'farmer') { setFarms(true); } if (w === 'keeper') { setLive(true); setFarms(false); } };
  const [poultry, setPoultry] = useState(false);
  const [name, setName] = useState('');
  const [siteCountry] = useSiteCountry();
  const [countryPicked, setCountry] = useState<string | null>(null);
  const country = countryPicked ?? siteCountry;
  // Email, phone or both (each optional when this build offers both). Sign-in is immediate; both are proven later.
  const methods = loginMethods();
  const { refreshProfile } = useAuth();
  const emailOn = methods.includes('email'), phoneOn = methods.includes('phone');
  const [email, setEmail] = useState('');
  const [gov, setGov] = useState('');
  const [city, setCity] = useState('');
  const [village, setVillage] = useState('');
  // The phone is also the number a vet or agronomist calls after accepting a request.
  const [cPicked, setCCountry] = useState<(typeof COUNTRIES)[number] | null>(null);
  const cCountry = cPicked ?? COUNTRIES.find((c) => c.code === country) ?? COUNTRIES[0];
  const [contact, setContact] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const emailNorm = email.trim() ? normalizeEmail(email) : null;
  const contactE164 = contact.trim() ? normalizePhone(contact, cCountry) : null;
  // Signs in with the email when there is one, else with the phone.
  const login = (emailOn ? emailNorm : null) ?? (phoneOn ? contactE164 : null);

  const next = () => {
    setError(null);
    if (step === 2 && isMember(who) && !farms && !live && !poultry) { setError('اختر نشاطاً واحداً على الأقل.'); return; }
    if (step === 3) {
      if (name.trim().length < 2) { setError('اكتب اسمك.'); return; }
      if (!gov) { setError('اختر المحافظة.'); return; }
    }
    setStep(step === 1 && !isMember(who) ? 3 : step + 1);
  };
  const back = () => { setError(null); if (step === 1) router.back(); else setStep(step === 3 && !isMember(who) ? 1 : step - 1); };

  const submit = async () => {
    setError(null);
    if (email.trim() && !emailNorm) { setError('البريد الإلكتروني غير صحيح.'); return; }
    if (contact.trim() && !contactE164) { setError('رقم الجوال غير صحيح، أو اتركه فارغاً.'); return; }
    if (!login) { setError(emailOn && phoneOn ? 'اكتب بريدك أو رقم جوالك، أو كليهما.' : emailOn ? 'اكتب بريدك الإلكتروني.' : 'اكتب رقم جوالك.'); return; }
    const pc = checkPassword(pw, login);
    if (!pc.ok) { setError('كلمة السر: ' + pc.problems.join('، ')); return; }
    if (pw !== pw2) { setError('كلمتا السر غير متطابقتين.'); return; }
    if (!agree) { setError('يجب الموافقة على سياسة الخصوصية وشروط الاستخدام.'); return; }
    const meta: SignUpMeta = {
      country, full_name: name.trim(), governorate: gov, city: city.trim() || undefined, village: village.trim() || undefined, role: isMember(who) ? 'member' : who,
      farms: isMember(who) ? farms : false, raises_livestock: isMember(who) ? live : false,
      keeps_poultry: isMember(who) && poultry,
      ...(isEmail(login) && contactE164 ? { contact_phone: contactE164 } : {}),
    };
    setBusy(true);
    try {
      const r = await api.signUp(login, pw, meta);
      // "Confirm email/phone" still on in Supabase: the code screen, as before.
      if (!r.signedIn) { router.push({ pathname: '/verify', params: { login } }); return; }
      // Both given: the phone becomes a second way in. If that fails it stays the contact number, and can be added from the account.
      if (isEmail(login) && contactE164 && phoneOn) {
        try { await api.addLogin('phone', contactE164); await refreshProfile(); } catch { /* added later from Account → email and phone */ }
      }
      // signed in: the root layout opens the app by itself
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={back} />
      <P small muted>إنشاء حساب · الخطوة {step} من 4</P>
      {error ? <Banner tone="bad" text={error} /> : null}

      {step === 1 && (
        <>
          <H1>من أنت؟</H1>
          {WHO.map((w) => (
            <Card key={w.id} onPress={() => setWho(w.id)} accessibilityLabel={w.title}
              style={who === w.id ? { borderColor: colors.green, borderWidth: 2, backgroundColor: colors.greenTint } : undefined}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Text style={{ fontSize: 30 }}>{w.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <H2>{w.title}</H2>
                  <P small muted>{w.sub}</P>
                </View>
              </View>
            </Card>
          ))}
          {!isMember(who) ? <P small muted>{who === 'seller'
            ? 'حسابات البائعين تُراجع قبل أن تظهر للمزارعين: سنطلب رقم السجل التجاري أو رخصة المحل بعد التسجيل.'
            : 'حسابات المختصين تُراجع قبل التفعيل: سنطلب رقم بطاقة النقابة بعد التسجيل.'}</P> : null}
          <Button title="متابعة" onPress={next} />
        </>
      )}

      {step === 2 && (
        <>
          <H1>ماذا تعمل؟</H1>
          <P muted>اختر كل ما ينطبق عليك. لن يظهر لك إلا ما تختاره، وتستطيع التغيير لاحقاً من حسابك.</P>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            {[
              { on: farms, set: setFarms, icon: 'wheat' as const, t: 'أزرع أرضاً', s: 'قمح، شعير، زيتون…' },
              { on: live, set: setLive, icon: 'sheep' as const, t: 'أربي مواشي', s: 'أغنام، أبقار، ماعز…' },
              { on: poultry, set: setPoultry, icon: 'chicken' as const, t: 'مدجنة أو فقاسة', s: 'بياض، أمهات، تفقيس' },
            ].map((x) => (
              <Pressable key={x.t} accessibilityRole="checkbox" accessibilityState={{ checked: x.on }} onPress={() => x.set(!x.on)}
                style={{ flex: 1, minWidth: 140, minHeight: 170, borderRadius: 18, borderWidth: 3, borderColor: x.on ? colors.green : colors.line,
                  backgroundColor: x.on ? colors.greenTint : colors.white, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 12 }}>
                <Icon3D name={x.icon} size={72} />
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>{x.t}</Text>
                <Text style={{ fontSize: 12, color: colors.muted }}>{x.s}</Text>
              </Pressable>
            ))}
          </View>
          <Button title="متابعة" onPress={next} />
        </>
      )}

      {step === 3 && (
        <>
          <H1>معلوماتك</H1>
          <Field label="الاسم" value={name} onChangeText={setName} textContentType="name" autoComplete="name" maxLength={80} />
          <PlacePicker country={country} region={gov || null} onCountry={(c) => { setCountry(c); setGov(''); }} onRegion={setGov}
            city={city} onCity={setCity} place={village} onPlace={setVillage} />
          <P small muted>نستخدم البلد والمحافظة لإيصال طلبك إلى أقرب المختصين، ولا نعرض موقعك الدقيق لأحد.</P>
          <Button title="متابعة" onPress={next} />
        </>
      )}

      {step === 4 && (
        <>
          <H1>{emailOn && phoneOn ? 'البريد أو الجوال، وكلمة السر' : emailOn ? 'البريد الإلكتروني وكلمة السر' : 'رقم الجوال وكلمة السر'}</H1>
          {emailOn && phoneOn ? <P small muted>اكتب بريدك أو رقم جوالك أو كليهما. تدخل فوراً، وتوثّقهما لاحقاً من حسابك.</P> : null}
          {emailOn ? (
            <Field label={phoneOn ? 'البريد الإلكتروني (اختياري)' : 'البريد الإلكتروني'} value={email} onChangeText={setEmail} keyboardType="email-address"
              autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" autoComplete="email" maxLength={254} textAlign="left" />
          ) : null}
          <PhoneField value={contact} onChangeText={setContact} country={cCountry} onCountry={setCCountry} />
          <P small muted>{emailOn ? 'رقم الهاتف اختياري. ' : ''}يظهر رقمك للطبيب أو المهندس فقط بعد أن يقبل طلبك، ليتصل بك.</P>
          <Field label="كلمة السر" value={pw} onChangeText={setPw} secure textContentType="newPassword" autoComplete="new-password"
            hint="8 أحرف أو أرقام على الأقل. جملة قصيرة تتذكرها أفضل من كلمة معقدة." />
          <PasswordMeter password={pw} phone={login} />
          <Field label="أعد كتابة كلمة السر" value={pw2} onChangeText={setPw2} secure textContentType="newPassword" autoComplete="new-password"
            error={pw2 && pw !== pw2 ? 'غير متطابقة' : null} />
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agree }} onPress={() => setAgree(!agree)}
            style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 44 }}>
            <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.green, backgroundColor: agree ? colors.green : colors.white, alignItems: 'center', justifyContent: 'center' }}>
              {agree ? <Text style={{ color: colors.white, fontWeight: '700' }}>✓</Text> : null}
            </View>
            <Text style={{ flex: 1, color: colors.inkSoft }}>أوافق على سياسة الخصوصية وشروط الاستخدام</Text>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
            <Text accessibilityRole="link" onPress={() => router.push('/privacy')} style={{ color: colors.green, fontWeight: '700', textDecorationLine: 'underline', paddingVertical: 6 }}>اقرأ سياسة الخصوصية</Text>
            <Text accessibilityRole="link" onPress={() => router.push('/terms')} style={{ color: colors.green, fontWeight: '700', textDecorationLine: 'underline', paddingVertical: 6 }}>اقرأ شروط الاستخدام</Text>
          </View>
          <Button title="إنشاء الحساب" onPress={submit} loading={busy} />
          <P small muted>تدخل إلى حسابك مباشرة. بعدها وثّق بريدك أو جوالك برمز يصل إليه، من «الحساب ← البريد والجوال»، لتستعيد حسابك إن نسيت كلمة السر.</P>
        </>
      )}
    </Screen>
  );
}
