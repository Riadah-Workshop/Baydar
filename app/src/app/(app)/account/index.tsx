// حسابي: a short, grouped menu. Each row opens its own screen (my details, activities, password, email…),
// so nothing is spread open on one long page. Same pattern as the settings of iOS, WhatsApp and Google apps.
import Constants from 'expo-constants';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, Switch, Text, View } from 'react-native';
import { SettingsGroup, SettingsRow } from '../../../components/settings';
import { Banner, H1, Screen } from '../../../components/ui';
import { countryOf } from '../../../content/places';
import { api, offline } from '../../../lib/api';
import { resetDemoData } from '../../../lib/api/demoBackend';
import { useAuth } from '../../../lib/auth';
import { confirmAsync } from '../../../lib/confirm';
import { contactsSummary } from '../../../lib/contacts';
import { showLogin } from '../../../lib/login';
import { colors, alignRight } from '../../../lib/theme';
import { errorText } from '../../../lib/useLoad';

const VERIFY = { verified: 'موثّق', pending: 'قيد المراجعة', rejected: 'مرفوض — أعد الإرسال', none: 'غير موثّق' } as const;
const ROLE = { member: '', vet: 'طبيب بيطري', agronomist: 'مهندس زراعي', seller: 'بائع بذور وأشتال', admin: 'الإدارة' } as const;

export default function Account() {
  const { profile, refreshProfile, signOut } = useAuth();
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!profile) return null;
  const isPro = profile.role === 'vet' || profile.role === 'agronomist' || profile.role === 'seller';
  const login = showLogin(profile.phone ?? profile.email ?? '');
  const place = [countryOf(profile.country).name, profile.governorate, profile.city, profile.village].filter(Boolean).join(' · ');
  const acts = [profile.farms && 'أزرع أرضاً', profile.raises_livestock && 'أربي مواشي', profile.keeps_poultry && 'مدجنة أو فقاسة'].filter(Boolean).join(' · ');
  const initial = (profile.full_name ?? '').trim().charAt(0) || '؟';

  // Unsent field records would be lost on sign-out: try to send them, then ask.
  const unsentOk = async () => {
    await offline.sync();
    const n = offline.status().pending;
    return !n || confirmAsync('تغييرات لم تُرسل', `${n} تغيير لم يصل إلى الخادم بعد (لا يوجد اتصال). إذا خرجت الآن ستضيع.`, 'اخرج وامسحها');
  };
  const safeSignOut = async () => { if (await unsentOk()) await signOut(); };
  // A lost or shared phone: end every session of the account, this one included.
  const signOutEverywhere = async () => {
    if (!(await confirmAsync('الخروج من كل الأجهزة', 'سيُطلب تسجيل الدخول من جديد على هذا الهاتف وعلى كل هاتف أو متصفح دخلت منه. استخدمه إن فقدت هاتفاً أو دخلت من جهاز غيرك.', 'اخرج من الكل'))) return;
    if (!(await unsentOk())) return;
    setBusy(true); setMsg(null);
    try { await signOut({ everywhere: true }); } catch (e) { setMsg({ t: errorText(e), ok: false }); setBusy(false); }
  };
  const setAvailable = async (v: boolean) => {
    setMsg(null);
    try { await api.updateMyProfile({ available: v }); await refreshProfile(); setMsg({ t: v ? 'أنت متاح الآن.' : 'لن تصلك طلبات جديدة.', ok: true }); }
    catch (e) { setMsg({ t: errorText(e), ok: false }); }
  };

  return (
    <Screen size="form">
      <H1>حسابي</H1>
      {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}

      {/* who I am: tap to edit */}
      <Pressable accessibilityRole="button" accessibilityLabel={`${profile.full_name ?? ''}، ${login}، عدّل معلوماتي`} onPress={() => router.push('/account/info')}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: pressed ? colors.greenTint : colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 14 })}>
        <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>{initial}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 19, fontWeight: '800', color: colors.ink, ...alignRight }} numberOfLines={1}>{profile.full_name || 'بلا اسم'}</Text>
          <Text style={{ fontSize: 13.5, color: colors.muted, ...alignRight }} numberOfLines={1}>{login}{ROLE[profile.role] ? ` · ${ROLE[profile.role]}` : ''}</Text>
          {place ? <Text style={{ fontSize: 13, color: colors.muted, ...alignRight }} numberOfLines={1}>{place}</Text> : null}
        </View>
        <Text style={{ color: colors.green, fontWeight: '700' }}>تعديل</Text>
      </Pressable>

      {profile.role === 'member' ? (
        <SettingsGroup title="نشاطي">
          <SettingsRow icon="leaf" title="نشاطاتي" value={acts || 'لم تختر نشاطاً'} href="/account/activities" />
          <SettingsRow icon="bell" tint={colors.wheat} title="التذكيرات والتنبيهات" value="اللقاحات والفقاسة والصقيع ومهام الأرض" href="/account/reminders" />
        </SettingsGroup>
      ) : null}

      {isPro ? (
        <SettingsGroup title="عملي">
          <SettingsRow icon="badge" tint={colors.green} title={profile.role === 'seller' ? 'توثيق المتجر' : 'التوثيق المهني'} value={VERIFY[profile.verification_status]} href="/account/verification" />
          {profile.role === 'seller' ? <SettingsRow icon="leaf" tint={colors.green} title="متجري وأسعاري" value="الموقع والخدمات وما تبيعه" href="/shop" /> : null}
          {profile.verification_status === 'verified' && profile.role !== 'seller' ? (
            <SettingsRow icon="bell" tint={colors.wheat} title="متاح لاستقبال الطلبات" value={profile.available ? 'تصلك الطلبات الجديدة' : 'لا تصلك طلبات جديدة'}
              right={<Switch value={profile.available} onValueChange={setAvailable} accessibilityLabel="متاح لاستقبال الطلبات" />} />
          ) : null}
        </SettingsGroup>
      ) : null}

      <SettingsGroup title="الدخول والأمان">
        <SettingsRow icon="mail" tint="#3B6FA0" title="البريد والجوال" value={contactsSummary(profile)} href="/account/contacts" />
        {Platform.OS !== 'web' ? <SettingsRow icon="lock" tint={colors.green} title="الدخول بالبصمة أو بصمة الوجه" value="أسرع وأكثر أماناً على هذا الهاتف" href="/account/quick-login" /> : null}
        <SettingsRow icon="lock" tint="#5B5B7A" title="كلمة السر" value="غيّرها في أي وقت" href="/account/password" />
        <SettingsRow icon="devices" tint="#5B5B7A" title="الخروج من كل الأجهزة" value="إن فقدت هاتفاً أو دخلت من جهاز غيرك" onPress={busy ? undefined : signOutEverywhere} />
      </SettingsGroup>

      <SettingsGroup title="بياناتي والخصوصية">
        <SettingsRow icon="download" tint={colors.greenMid} title="تنزيل نسخة من بياناتي" value="ملف فيه كل ما سجّلته" href="/account/data" />
        <SettingsRow icon="shield" tint={colors.greenMid} title="الخصوصية" value="من يرى بياناتك، وسياسة الخصوصية والشروط" href="/account/privacy" />
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow icon="logout" title="تسجيل الخروج" onPress={safeSignOut} danger />
      </SettingsGroup>

      <SettingsGroup footer="يُحذف الحساب وكل بياناته نهائياً بعد تأكيدك.">
        <SettingsRow icon="trash" title="حذف الحساب" href="/account/delete" danger />
      </SettingsGroup>

      {api.mode === 'demo' ? (
        <SettingsGroup title="نسخة التجربة">
          <SettingsRow icon="refresh" tint={colors.muted} title="إعادة بيانات التجربة إلى البداية" onPress={async () => {
            if (await confirmAsync('إعادة التجربة', 'ستُمسح كل بيانات التجربة على هذا الجهاز.')) { await resetDemoData(); await signOut(); if (typeof globalThis.location !== 'undefined') globalThis.location.reload(); }
          }} />
        </SettingsGroup>
      ) : null}

      <Text style={{ textAlign: 'center', color: colors.muted, fontSize: 12.5, marginTop: 6 }}>بيدر · الإصدار {Constants.expoConfig?.version ?? ''}</Text>
    </Screen>
  );
}
