import React from 'react';
import type { HowTo } from '../content/soilTests';
import { Explain, P } from './ui';

/** A folded "how do I measure this?" that opens the cheap, accurate method for one soil value. */
export function HowToBox({ how }: { how: HowTo }) {
  return (
    <Explain title={how.title}>
      <P small>✓ {how.best}</P>
      {how.steps.map((s, i) => <P key={s} small>{i + 1}. {s}</P>)}
      {how.tips.map((t) => <P key={t} small muted>• {t}</P>)}
    </Explain>
  );
}
