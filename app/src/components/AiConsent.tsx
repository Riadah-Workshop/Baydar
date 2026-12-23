import { router } from 'expo-router';
import React from 'react';
import { Text } from 'react-native';
import { colors } from '../lib/theme';
import { Button, Card, H2, P } from './ui';

/** Shown before the first photo diagnosis or question: what goes to the AI provider, and a clear yes or no. */
export function AiConsentCard({ kind, onAgree }: { kind: 'photo' | 'question'; onAgree: () => void }) {
  return (
    <Card>
      <H2>قبل أن تبدأ: موافقتك على استخدام الذكاء الاصطناعي</H2>
      <P>{kind === 'photo'
        ? 'ليشخّص بيدر صورتك، يرسلها إلى خدمة ذكاء اصطناعي خارجية: نموذج Claude من شركة Anthropic (الولايات المتحدة).'
        : 'ليجيب بيدر عن سؤالك، يرسله إلى خدمة ذكاء اصطناعي خارجية: نموذج Claude من شركة Anthropic (الولايات المتحدة).'}</P>
      <P small>• ما يُرسل: {kind === 'photo' ? 'الصورة، ونوع النبات أو الحيوان، وملاحظتك، ومحافظتك، والشهر.' : 'نص سؤالك، وبلدك، ومحافظتك، ونوع نشاطك، وتاريخ اليوم.'}</P>
      <P small>• ما لا يُرسل: اسمك، ورقم هاتفك، وبريدك الإلكتروني.</P>
      <P small>• الغرض: كتابة {kind === 'photo' ? 'التشخيص' : 'الجواب'} لك فقط.</P>
      <P small>• تستطيع سحب موافقتك في أي وقت من «حسابي» ← «الخصوصية».</P>
      <Text accessibilityRole="link" onPress={() => router.push('/privacy')}
        style={{ color: colors.green, fontWeight: '700', textDecorationLine: 'underline', paddingVertical: 4 }}>اقرأ سياسة الخصوصية</Text>
      <Button title="أوافق على الإرسال" onPress={onAgree} />
      <Button title="لا أوافق" variant="ghost" onPress={() => router.back()} />
    </Card>
  );
}
