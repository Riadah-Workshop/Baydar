import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Chip, Explain, H1, P, Screen } from '../../../components/ui';
import { GROUP_LABEL, buildLessons, type Lesson } from '../../../content/lessons';
import { useAuth } from '../../../lib/auth';
import { colors } from '../../../lib/theme';
import { speak, stopSpeaking } from '../../../lib/voice';

export default function Lessons() {
  const { profile } = useAuth();
  const lessons = useMemo(() => (profile ? buildLessons(profile) : []), [profile]);
  const groups = [...new Set(lessons.map((l) => l.group))];
  const [group, setGroup] = useState<Lesson['group'] | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => () => { void stopSpeaking(); }, []); // stop when leaving the screen
  const shown = lessons.filter((l) => !group || l.group === group);
  const play = (l: Lesson) => {
    if (playing === l.id) { void stopSpeaking(); setPlaying(null); return; }
    setPlaying(l.id);
    speak(l.text, profile?.country, () => setPlaying((p) => (p === l.id ? null : p)));
  };

  return (
    <Screen>
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>الدروس المسموعة</H1>
      <Explain title="عن الدروس المسموعة"><P small>دروس قصيرة من إرشادات بيدر، يقرؤها الهاتف بصوت عالٍ. تعمل بلا إنترنت ودون تكلفة.</P></Explain>
      {groups.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="الكل" selected={!group} onPress={() => setGroup(null)} />
          {groups.map((g) => <Chip key={g} label={GROUP_LABEL[g]} selected={group === g} onPress={() => setGroup(g)} />)}
        </View>
      ) : null}
      {shown.map((l) => (
        <Card key={l.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Button title={playing === l.id ? '■' : '▶'} variant={playing === l.id ? 'primary' : 'secondary'} onPress={() => play(l)} />
            <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: colors.ink }} onPress={() => setOpen(open === l.id ? null : l.id)}>{l.title}</Text>
          </View>
          {open === l.id ? <P small>{l.text}</P> : null}
          {open === l.id && l.source ? <P small muted>المصدر: {l.source}</P> : null}
        </Card>
      ))}
      <P small muted>إذا لم تسمع صوتاً على الآيفون، أطفئ الوضع الصامت.</P>
    </Screen>
  );
}
