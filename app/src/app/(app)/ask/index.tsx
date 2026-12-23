import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AiConsentCard } from '../../../components/AiConsent';
import { Banner, Button, Card, Columns, Field, H1, H2, P, Screen } from '../../../components/ui';
import { api, type Question } from '../../../lib/api';
import { useAiConsent } from '../../../lib/aiConsent';
import { useAuth } from '../../../lib/auth';
import { colors } from '../../../lib/theme';
import { errorText, useLoad } from '../../../lib/useLoad';
import { speak, stopSpeaking, useListen } from '../../../lib/voice';

const EXAMPLES = ['متى أزرع القمح في منطقتي؟', 'كيف أعرف أن النعجة قريبة من الولادة؟', 'لماذا قلّ البيض هذا الأسبوع؟', 'كيف أحمي الشتول من الصقيع؟'];

export default function Ask() {
  const { profile, userId } = useAuth();
  const consent = useAiConsent(userId);
  // The trial build sends nothing anywhere, so it has nothing to ask permission for.
  const askConsent = api.mode !== 'demo' && consent.state !== 'yes';
  const country = profile?.country ?? 'SY';
  const mic = useListen(country);
  const [typed, setTyped] = useState<string | null>(null);
  const question = typed ?? mic.text;
  const [answer, setAnswer] = useState<Question | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { data: history, reload } = useLoad(() => api.listQuestions().catch(() => [] as Question[]));

  const read = (q: Question) => {
    if (reading === q.id) { void stopSpeaking(); setReading(null); return; }
    setReading(q.id);
    speak(q.answer, country, () => setReading((r) => (r === q.id ? null : r)));
  };
  const send = async (text = question) => {
    if (text.trim().length < 2) { setError('قل سؤالك أو اكتبه.'); return; }
    mic.stop();
    setBusy(true); setError(null);
    try {
      const a = await api.ask(text.trim(), typed == null && !!mic.text);
      setAnswer(a); setTyped(null); mic.setText('');
      read(a); // answers are read aloud straight away; tap again to stop
      reload();
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };

  return (
    <Screen>
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>اسأل بيدر</H1>
      <P muted>قل سؤالك عن الزراعة أو المواشي أو الدواجن، واسمع الجواب.</P>
      {api.mode === 'demo' ? <Banner tone="warn" text="في النسخة التجريبية الأجوبة أمثلة ثابتة." /> : null}
      {error || mic.error ? <Banner tone="bad" text={(error ?? mic.error)!} /> : null}
      <Columns flex={[3, 2]}>
        <>
          {askConsent ? (consent.state === 'no' ? <AiConsentCard kind="question" onAgree={consent.agree} /> : null) : (
          <Card>
            <View style={{ alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={mic.listening ? 'أوقف الاستماع' : 'اضغط وتكلّم'}
                onPress={() => (mic.listening ? mic.stop() : (setTyped(null), void mic.start()))}
                style={({ pressed }) => ({ width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: mic.listening ? colors.badInk : colors.green, opacity: pressed ? 0.85 : 1,
                  borderWidth: mic.listening ? 6 : 0, borderColor: colors.badBg })}>
                <Text style={{ fontSize: 40 }}>🎙️</Text>
              </Pressable>
              <Text style={{ color: colors.inkSoft, fontWeight: '700' }}>{mic.listening ? 'أسمعك… اضغط للإيقاف' : 'اضغط وتكلّم'}</Text>
            </View>
            <Field label="سؤالك" value={question} onChangeText={setTyped} multiline maxLength={600} placeholder="أو اكتب سؤالك هنا" />
            <Button title="أرسل السؤال" onPress={() => send()} loading={busy} disabled={!question.trim()} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {EXAMPLES.map((x) => (
                <Pressable key={x} onPress={() => { setTyped(x); }} accessibilityRole="button"
                  style={{ borderRadius: 999, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.card }}>
                  <Text style={{ color: colors.inkSoft }}>{x}</Text>
                </Pressable>
              ))}
            </View>
          </Card>
          )}
          {answer ? (
            <Card>
              <H2>{answer.question}</H2>
              <P>{answer.answer}</P>
              <Button title={reading === answer.id ? '■ أوقف القراءة' : '🔊 استمع'} variant="secondary" onPress={() => read(answer)} />
            </Card>
          ) : null}
          <P small muted>الأجوبة إرشادية ولا تغني عن الطبيب البيطري والمهندس الزراعي. لا تستعمل دواءً أو مبيداً إلا حسب النشرة.</P>
          <Button title="🎧 الدروس المسموعة" variant="secondary" onPress={() => router.push('/ask/lessons')} />
        </>
        <>
          <H2>أسئلتي السابقة</H2>
          {history && !history.length ? <P muted>لا أسئلة بعد.</P> : null}
          {(history ?? []).filter((q) => q.id !== answer?.id).map((q) => (
            <Card key={q.id}>
              <Text style={{ fontWeight: '700', color: colors.ink }}>{q.question}</Text>
              <P small>{q.answer}</P>
              <Button title={reading === q.id ? '■ أوقف' : '🔊 استمع'} variant="ghost" onPress={() => read(q)} />
            </Card>
          ))}
        </>
      </Columns>
    </Screen>
  );
}
