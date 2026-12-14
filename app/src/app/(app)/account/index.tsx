import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { Icon3D } from '../../../components/Icon3D';
import { DataExportCard } from '../../../components/DataExportCard';
import { Badge, Banner, Button, Card, Field, H1, H2, P, PasswordMeter, Screen } from '../../../components/ui';
import { PlacePicker } from '../../../components/PlacePicker';
import { ChangeEmailCard } from '../../../components/ChangeEmailCard';
import { api, offline } from '../../../lib/api';
import { resetDemoData } from '../../../lib/api/demoBackend';
import { useAuth } from '../../../lib/auth';
import { confirmAsync, notify } from '../../../lib/confirm';
import { checkPassword } from '../../../lib/password';
import { COUNTRIES, normalizePhone } from '../../../lib/phone';
import { showLogin } from '../../../lib/login';
import { colors } from '../../../lib/theme';
import { errorText } from '../../../lib/useLoad';

export default function Account() {
  const { profile, refreshProfile, signOut } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [country, setCountry] = useState(profile?.country ?? 'SY');
  const [gov, setGov] = useState(profile?.governorate ?? '');
  const [village, setVillage] = useState(profile?.village ?? '');
  const [contact, setContact] = useState(profile?.contact_phone ?? '');
  const [cur, setCur] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [licence, setLicence] = useState('');
  const [confirmDel, setConfirmDel] = useState('');
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  if (!profile) return null;
  const isPro = profile.role === 'vet' || profile.role === 'agronomist' || profile.role === 'seller';

  const run = async (key: string, fn: () => Promise<void>, ok: string) => {
    setBusy(key); setMsg(null);
    try { await fn(); setMsg({ t: ok, ok: true }); await refreshProfile(); }
    catch (e) { setMsg({ t: errorText(e), ok: false }); }
    finally { setBusy(null); }
  };

  const toggleActivity = (key: 'farms' | 'raises_livestock' | 'keeps_poultry') => {
    const next = { farms: profile.farms, raises_livestock: profile.raises_livestock, keeps_poultry: profile.keeps_poultry, [key]: !profile[key] };
    if (profile.role === 'member' && !next.farms && !next.raises_livestock && !next.keeps_poultry) { setMsg({ t: 'اختر نشاطاً واحداً على الأقل.', ok: false }); return; }
    run('act', async () => { await api.updateMyProfile(next); }, 'حُفظ. تغيّر الشريط السفلي حسب اختيارك. بياناتك السابقة محفوظة.');
  };

  // Unsent field records would be lost on sign-out: try to send them, then ask.
  const safeSignOut = async () => {
    await offline.sync();
    const n = offline.status().pending;
    if (n && !(await confirmAsync('تغييرات لم تُرسل', `${n} تغيير لم يصل إلى الخادم بعد (لا يوجد اتصال). إذا خرجت الآن ستضيع.`, 'اخرج وامسحها'))) return;
    await signOut();
  };
  // A lost or shared phone: end every session of the account, this one included.
  const signOutEverywhere = async () => {
    if (!(await confirmAsync('الخروج من كل الأجهزة', 'سيُطلب تسجيل الدخول من جديد على هذا الهاتف وعلى كل هاتف أو متصفح دخلت منه. استخدمه إن فقدت هاتفاً أو دخلت من جهاز غيرك.', 'اخرج من الكل'))) return;
    await offline.sync();
    const n = offline.status().pending;
    if (n && !(await confirmAsync('تغييرات لم تُرسل', `${n} تغيير لم يصل إلى الخادم بعد (لا يوجد اتصال). إذا خرجت الآن ستضيع.`, 'اخرج وامسحها'))) return;
    setBusy('all'); setMsg(null);
    try { await signOut({ everywhere: true }); } catch (e) { setMsg({ t: errorText(e), ok: false }); setBusy(null); }
  };
  return (
    <Screen size="form">
      <H1>حسابي</H1>
      <P small muted>{showLogin(profile.phone ?? profile.email ?? '')}</P>
      {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}

      <Card>
        <H2>نشاطاتي</H2>
        <P small muted>لا يظهر لك إلا ما تختاره.</P>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          {([['farms', 'wheat', 'أزرع أرضاً'], ['raises_livestock', 'sheep', 'أربي مواشي'], ['keeps_poultry', 'chicken', 'مدجنة أو فقاسة']] as const).map(([k, icon, t]) => {
            const on = profile[k];
            return (
              <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggleActivity(k)}
                style={{ flex: 1, minWidth: 96, borderRadius: 16, borderWidth: 3, borderColor: on ? colors.green : colors.line, backgroundColor: on ? colors.greenTint : colors.white, alignItems: 'center', padding: 10, gap: 4 }}>
                <Icon3D name={icon} size={56} />
                <Text style={{ fontWeight: '700', color: colors.ink }}>{t}</Text>
                <Text style={{ fontSize: 12, color: on ? colors.goodInk : colors.muted }}>{on ? 'مفعّل' : 'غير مفعّل'}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      {isPro ? (
        <Card>
          <H2>التوثيق المهني</H2>
          <Badge tone={profile.verification_status === 'verified' ? 'good' : profile.verification_status === 'rejected' ? 'bad' : 'warn'}
            label={{ verified: 'موثّق', pending: 'قيد المراجعة', rejected: 'مرفوض', none: 'غير موثّق' }[profile.verification_status]} />
          {profile.verification_status !== 'verified' ? (
            <>
              <Field label={profile.role === 'seller' ? 'رقم السجل التجاري أو رخصة المحل' : 'رقم بطاقة النقابة'} value={licence} onChangeText={setLicence} maxLength={60} />
              <Button title="أرسل للمراجعة" variant="secondary" loading={busy === 'lic'}
                onPress={() => licence.trim() ? run('lic', () => api.requestVerification(licence.trim()), 'أُرسل. ستراجع الإدارة طلبك.') : setMsg({ t: 'اكتب الرقم.', ok: false })} />
            </>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <P>متاح لاستقبال الطلبات</P>
              <Switch value={profile.available} onValueChange={(v) => run('av', async () => { await api.updateMyProfile({ available: v }); }, v ? 'أنت متاح الآن.' : 'لن تصلك طلبات جديدة.')} />
            </View>
          )}
        </Card>
      ) : null}

      {profile.role === 'member' ? (
        <Card onPress={() => router.push('/account/reminders')}>
          <H2>التذكيرات والتنبيهات</H2>
          <P small>اللقاحات، والفقاسة، وتسجيل الإنتاج، ومهام الأرض، والصقيع، وتذكيراتك الخاصة.</P>
        </Card>
      ) : null}

      <Card>
        <H2>معلوماتي</H2>
        <Field label="الاسم" value={name} onChangeText={setName} maxLength={80} />
        <PlacePicker country={country} region={gov || null} onCountry={(c) => { setCountry(c); setGov(''); }} onRegion={setGov} />
        <Field label="القرية" value={village} onChangeText={setVillage} maxLength={60} />
        {!profile.phone ? (
          <Field label="رقم للتواصل (اختياري)" value={contact} onChangeText={setContact} keyboardType="phone-pad" maxLength={20}
            hint="مع رمز الدولة، مثل 0933123456 لسوريا. يظهر للطبيب أو المهندس فقط بعد قبول طلبك." />
        ) : null}
        <Button title="احفظ" variant="secondary" loading={busy === 'info'}
          onPress={() => {
            const c = contact.trim() ? normalizePhone(contact, COUNTRIES.find((x) => x.code === country) ?? COUNTRIES[0]) : null;
            if (!profile.phone && contact.trim() && !c) { setMsg({ t: 'رقم التواصل غير صحيح، أو اتركه فارغاً.', ok: false }); return; }
            run('info', async () => {
              await api.updateMyProfile({ full_name: name.trim(), country, governorate: gov || null, village: village.trim() || null, ...(!profile.phone ? { contact_phone: c } : {}) });
            }, 'حُفظت معلوماتك.');
          }} />
      </Card>

      {profile.email && !profile.phone ? (
        <ChangeEmailCard currentEmail={profile.email} onChanged={async (e) => {
          await refreshProfile();
          setMsg({ t: `تغيّر بريدك إلى ${e}. استخدمه للدخول من الآن.`, ok: true });
        }} />
      ) : null}

      <Card>
        <H2>تغيير كلمة السر</H2>
        <Field label="كلمة السر الحالية" value={cur} onChangeText={setCur} secure textContentType="password" autoComplete="current-password" />
        <Field label="كلمة السر الجديدة" value={pw} onChangeText={setPw} secure textContentType="newPassword" autoComplete="new-password" />
        <PasswordMeter password={pw} phone={profile.phone ?? profile.email} />
        <Field label="أعد كتابتها" value={pw2} onChangeText={setPw2} secure textContentType="newPassword" autoComplete="new-password" error={pw2 && pw !== pw2 ? 'غير متطابقة' : null} />
        <Button title="غيّر كلمة السر" variant="secondary" loading={busy === 'pw'} onPress={() => {
          const c = checkPassword(pw, profile.phone ?? profile.email);
          if (!c.ok) { setMsg({ t: 'كلمة السر: ' + c.problems.join('، '), ok: false }); return; }
          if (pw !== pw2) { setMsg({ t: 'كلمتا السر غير متطابقتين.', ok: false }); return; }
          run('pw', async () => { await api.changePassword(profile.phone ?? profile.email ?? '', cur, pw); setCur(''); setPw(''); setPw2(''); }, 'تم تغيير كلمة السر.');
        }} />
      </Card>

      <DataExportCard />

      <Card>
        <H2>الخصوصية والأمان</H2>
        <P small>• رقمك لا يظهر لأي مختص قبل قبول طلبك.</P>
        <P small>• موقعك يظهر على مستوى القرية فقط.</P>
        <P small>• جلستك محفوظة بشكل مشفّر على هاتفك.</P>
        <P small>• تستطيع حذف حسابك وكل بياناتك في أي وقت.</P>
        <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
          <Text accessibilityRole="link" onPress={() => router.push('/privacy')} style={{ color: colors.green, fontWeight: '700', textDecorationLine: 'underline', paddingVertical: 6 }}>سياسة الخصوصية</Text>
          <Text accessibilityRole="link" onPress={() => router.push('/terms')} style={{ color: colors.green, fontWeight: '700', textDecorationLine: 'underline', paddingVertical: 6 }}>شروط الاستخدام</Text>
        </View>
      </Card>

      <Button title="تسجيل الخروج" variant="secondary" onPress={safeSignOut} />
      <Button title="تسجيل الخروج من كل الأجهزة" variant="ghost" loading={busy === 'all'} onPress={signOutEverywhere} />

      <Card style={{ borderColor: colors.badBg }}>
        <H2>حذف الحساب</H2>
        <P small>سيُحذف حسابك وأراضيك وقطيعك وطلباتك نهائياً ولا يمكن استعادتها. اكتب «حذف» للتأكيد.</P>
        <Field label="التأكيد" value={confirmDel} onChangeText={setConfirmDel} />
        <Button title="احذف حسابي نهائياً" variant="danger" disabled={confirmDel.trim() !== 'حذف'} loading={busy === 'del'}
          onPress={async () => {
            if (!(await confirmAsync('حذف الحساب', 'هل أنت متأكد؟ لا يمكن التراجع.', 'احذف'))) return;
            setBusy('del');
            try { await api.deleteAccount(); notify('حُذف حسابك'); } catch (e) { setMsg({ t: errorText(e), ok: false }); setBusy(null); }
          }} />
      </Card>

      {api.mode === 'demo' ? (
        <Button title="إعادة بيانات التجربة إلى البداية" variant="ghost" onPress={async () => {
          if (await confirmAsync('إعادة التجربة', 'ستُمسح كل بيانات التجربة على هذا الجهاز.')) { await resetDemoData(); await signOut(); if (typeof globalThis.location !== 'undefined') globalThis.location.reload(); }
        }} />
      ) : null}
    </Screen>
  );
}
