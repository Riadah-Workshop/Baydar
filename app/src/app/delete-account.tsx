import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Button, Card, Divider, H1, H2, P, Screen } from '../components/ui';
import { useAuth } from '../lib/auth';
import { alignLeft } from '../lib/theme';

/**
 * Public page, signed in or out: https://baydar.tech/delete-account
 * Google Play asks every app with accounts for a web address where people can delete their account and data
 * without the app installed. Deletion itself happens in "My account" (the same screen in the app and on the website).
 * Keep this text in line with deleteAccount() and delete_my_account() when either changes.
 */
const ltr = { ...alignLeft, writingDirection: 'ltr' } as const;

export default function DeleteAccount() {
  const { userId } = useAuth();
  const go = () => router.push(userId ? '/account' : '/login');
  return (
    <Screen size="form">
      <H1>حذف حساب بيدر وبياناتك</H1>
      <Card>
        <H2>الخطوات</H2>
        <P>1. سجّل الدخول إلى بيدر من هذا الموقع أو من التطبيق.</P>
        <P>2. افتح «حسابي» ثم انزل إلى «حذف الحساب».</P>
        <P>3. اكتب كلمة «حذف» ثم اضغط «احذف حسابي نهائياً» وأكّد.</P>
        <P small muted>نسيت كلمة السر؟ اختر «نسيت كلمة السر؟» في صفحة الدخول ليصلك رمز، ثم احذف الحساب.</P>
        <Button title={userId ? 'افتح «حسابي»' : 'تسجيل الدخول'} onPress={go} />
      </Card>
      <Card>
        <H2>ما يُحذف</H2>
        <P small>حسابك وملفك، وأراضيك ونقاطها وصورها، وحيواناتك وسجلاتها، ومداجنك ودفعات التفقيس، وحساباتي، وتشخيص الصور وصوره، وأسئلة «اسأل بيدر»، وطلباتك ورسائلها، ووثائق التوثيق، وهواتفك المسجلة للتنبيهات. ويُمسح ما حُفظ من بياناتك على الجهاز الذي حذفت منه.</P>
        <H2>ما يبقى</H2>
        <P small>سطر في سجل الأمان يذكر أن حساباً حُذف (برقمه الداخلي فقط). وإن كنت طبيباً أو مهندساً تبقى الطلبات التي قبلتها عند أصحابها، ورسائلك فيها وما أضفته إلى سجلات حيواناتهم، دون اسمك. وقد تبقى نسخ في النسخ الاحتياطية لدى مزود الاستضافة مدة محدودة ثم تُمحى.</P>
        <P small muted>الحذف فوري ولا يمكن التراجع عنه. تريد نسخة من بياناتك أولاً؟ من «حسابي» اختر «نزّل نسخة من بياناتي».</P>
      </Card>

      <Divider />
      <View style={{ gap: 8 }}>
        <H2>Delete your Baydar account and data</H2>
        <P style={ltr}>1. Sign in to Baydar on this website or in the app.</P>
        <P style={ltr}>2. Open “حسابي” (My account) and scroll to “حذف الحساب” (Delete account).</P>
        <P style={ltr}>3. Type “حذف” and press “احذف حسابي نهائياً”, then confirm. Forgot your password? Use “نسيت كلمة السر؟” on the sign-in page first.</P>
        <P small style={ltr}>Deleted at once: your account and profile, lands with their points and photos, animals and their records, poultry houses and hatch batches, farm money, photo diagnoses, questions, your requests and their messages, verification documents and registered phones. Kept: one security-log line that an account was deleted (internal id only); for vets and agronomists, requests they handled stay with the farmers without their name; copies may remain in the hosting provider’s backups for a limited time.</P>
        <P small muted style={ltr}>Want a copy first? In “حسابي”, choose “نزّل نسخة من بياناتي” (Download my data).</P>
      </View>
    </Screen>
  );
}
