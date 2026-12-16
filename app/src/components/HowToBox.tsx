import React, { useState } from 'react';
import { View } from 'react-native';
import type { HowTo } from '../content/soilTests';
import { colors } from '../lib/theme';
import { Button, P } from './ui';

/** A "how do I measure this?" link that opens the cheap, accurate method for one soil value. */
export function HowToBox({ how }: { how: HowTo }) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Button title={(open ? '▾ ' : '◂ ') + how.title} variant="ghost" onPress={() => setOpen(!open)} />
      {open ? (
        <View style={{ gap: 6, padding: 12, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line }}>
          <P small>✓ {how.best}</P>
          {how.steps.map((s, i) => <P key={s} small>{i + 1}. {s}</P>)}
          {how.tips.map((t) => <P key={t} small muted>• {t}</P>)}
        </View>
      ) : null}
    </View>
  );
}
