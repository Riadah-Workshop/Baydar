import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Platform, Text, View } from 'react-native';
import { hasPlaceholders, type Lang, type LegalDoc } from '../content/legal';
import { colors } from '../lib/theme';
import { Banner, Button, Card, Chip, H1, H2, P, Row, Screen } from './ui';

/** Privacy policy or terms, readable signed in or out, in Arabic (default) or English (?lang=en). */
export function LegalPage({ docs, other }: { docs: Record<Lang, LegalDoc>; other: { path: '/privacy' | '/terms'; ar: string; en: string } }) {
  const params = useLocalSearchParams<{ lang?: string }>();
  const lang: Lang = params.lang === 'en' ? 'en' : 'ar';
  const doc = docs[lang];
  const en = lang === 'en';
  // English reads left to right inside the right-to-left app.
  const dirProps = Platform.OS === 'web' ? ({ dir: en ? 'ltr' : 'rtl' } as object) : {};
  const textDir = en ? { writingDirection: 'ltr' as const, textAlign: 'left' as const } : undefined;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const setLang = (l: Lang) => router.setParams({ lang: l });

  return (
    <Screen size="form">
      <Button title={en ? '→ رجوع / Back' : '→ رجوع'} variant="ghost" onPress={back} />
      <Row style={{ gap: 8 }}>
        <Chip label="العربية" selected={!en} onPress={() => setLang('ar')} />
        <Chip label="English" selected={en} onPress={() => setLang('en')} />
      </Row>
      <View style={{ gap: 16 }} {...dirProps}>
        <H1>{doc.title}</H1>
        <P small muted style={textDir}>{doc.updated}</P>
        {hasPlaceholders(doc) ? (
          <Banner tone="warn" text={en ? 'Draft: some details are not filled in yet.' : 'مسودة: بعض التفاصيل لم تُستكمل بعد.'} />
        ) : null}
        {doc.intro.map((t) => <P key={t} style={textDir}>{t}</P>)}
        {doc.sections.map((s) => (
          <Card key={s.heading}>
            <H2>{s.heading}</H2>
            {s.body.map((t) => <P key={t} small style={textDir}>{t}</P>)}
          </Card>
        ))}
        <Text accessibilityRole="link" onPress={() => router.push({ pathname: other.path, params: en ? { lang: 'en' } : {} })}
          style={[{ color: colors.green, fontWeight: '700', textDecorationLine: 'underline', paddingVertical: 8 }, textDir]}>
          {en ? other.en : other.ar}
        </Text>
      </View>
    </Screen>
  );
}
