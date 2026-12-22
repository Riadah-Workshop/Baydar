import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { QrCode } from '../../../components/QrCode';
import { animalLink } from '../../../lib/animalLink';
import { Banner, Button, Chip, Explain, H1, Loading, P, Screen } from '../../../components/ui';
import { speciesInfo } from '../../../content/livestock';
import { api } from '../../../lib/api';
import { colors } from '../../../lib/theme';
import { useLoad } from '../../../lib/useLoad';

// When printing, only the labels are printed (no menus or buttons).
const PRINT_CSS = `@media print { body * { visibility: hidden !important; } [data-testid="labels-sheet"], [data-testid="labels-sheet"] * { visibility: visible !important; } [data-testid="labels-sheet"] { position: absolute; inset: 0 auto auto 0; } }`;

/** Printable QR labels: one per animal, with its tag number. `?ids=a,b` limits the sheet to those animals. */
export default function Labels() {
  const { ids } = useLocalSearchParams<{ ids?: string }>();
  const { data, loading, error } = useLoad(() => api.listAnimals());
  const [big, setBig] = useState(false);
  const only = ids ? ids.split(',') : null;
  const list = (data ?? []).filter((a) => !only || only.includes(a.id));
  const size = big ? 150 : 96;
  return (
    <Screen>
      <View style={{ gap: 12 }} testID="labels-controls">
        <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
        <H1>ملصقات الوسم</H1>
        <P small muted>
          اطبعها على ورق لاصق مقاوم للماء أو غلّفها بشريط شفاف، والصقها على القلادة أو التاغ أو بطاقة الحظيرة.
          مسح الرمز بكاميرا بيدر (أو أي كاميرا) يفتح سجل الحيوان.
        </P>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="صغير (للتاغ)" selected={!big} onPress={() => setBig(false)} />
          <Chip label="كبير (للقلادة والحظيرة)" selected={big} onPress={() => setBig(true)} />
        </View>
        {Platform.OS === 'web' ? <Button title="🖨 اطبع" onPress={() => window.print()} /> : <Explain title="كيف أطبع من الهاتف؟"><P small>على الهاتف: خذ لقطة شاشة واطبعها، أو افتح بيدر في متصفح الكمبيوتر للطباعة.</P></Explain>}
        {error ? <Banner tone="bad" text={error} /> : null}
      </View>
      {loading && !data ? <Loading /> : null}
      {Platform.OS === 'web' ? <style>{PRINT_CSS}</style> : null}
      <View testID="labels-sheet" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
        {list.map((a) => (
          <View key={a.id} style={{ alignItems: 'center', padding: 6, borderWidth: 1, borderColor: colors.line, borderRadius: 8, backgroundColor: '#fff' }}>
            <QrCode value={animalLink(a.id)} size={size} />
            <Text style={{ fontWeight: '800', fontSize: big ? 18 : 13, color: '#000' }}>{a.tag}</Text>
            <Text style={{ fontSize: big ? 13 : 10, color: '#000' }}>{speciesInfo(a.species).name}{a.eid ? ` · ${a.eid}` : ''}</Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}
