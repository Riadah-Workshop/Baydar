import { router } from 'expo-router';
import React from 'react';
import { Platform, View } from 'react-native';
import { Landing } from '../../components/Landing';
import { Logo } from '../../components/Logo';
import { Banner, Button, Card, H1, P, Screen } from '../../components/ui';
import { DEMO_CODE, DEMO_PASSWORD } from '../../lib/api/demoBackend';
import { api } from '../../lib/api';

export default function Welcome() {
  // On the web, visitors get the full public homepage; the phone app opens straight to sign-in.
  if (Platform.OS === 'web') return <Landing />;
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 12, paddingTop: 32 }}>
        <Logo size={120} />
        <H1>بيدر</H1>
        <P muted>من البذرة إلى البيدر: مرشدك في الزراعة وتربية المواشي.</P>
      </View>
      <View style={{ gap: 12, marginTop: 12 }}>
        <Button title="إنشاء حساب جديد" onPress={() => router.push('/signup')} />
        <Button title="تسجيل الدخول" variant="secondary" onPress={() => router.push('/login')} />
      </View>
      <View style={{ flexDirection: 'row', gap: 16, justifyContent: 'center' }}>
        <Button title="سياسة الخصوصية" variant="ghost" onPress={() => router.push('/privacy')} />
        <Button title="شروط الاستخدام" variant="ghost" onPress={() => router.push('/terms')} />
      </View>
      {api.mode === 'demo' ? (
        <Card>
          <Banner tone="good" text="نسخة تجريبية: البيانات تُحفظ على هذا الجهاز فقط، ولا تصل رسائل حقيقية." />
          <P small>رمز التحقق في التجربة: {DEMO_CODE}</P>
          <P small>حسابات جاهزة (كلمة السر لجميعها: {DEMO_PASSWORD})</P>
          <P small>• مزارع ومربي: 0911111111</P>
          <P small>• طبيب بيطري موثّق: 0933333333</P>
          <P small>• مهندسة زراعية موثّقة: 0944444444</P>
          <P small>• صاحب مدجنة وفقاسة: 0922222222</P>
          <P small>• بالبريد الإلكتروني: sami@baydar.tech</P>
          <P small>• مدير المنصة: 0900000000</P>
        </Card>
      ) : null}
    </Screen>
  );
}
