import React from 'react';
import { View } from 'react-native';
import { PLACES, countryOf, flagOf } from '../content/places';
import { Chip, H2, P } from './ui';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };

/** Country first, then that country's governorates (or regions). */
export function PlacePicker({ country, region, onCountry, onRegion, title = 'البلد', regionTitle, lockCountry, hint }: {
  country: string; region: string | null; onCountry?: (code: string) => void; onRegion: (name: string) => void;
  title?: string; regionTitle?: string; lockCountry?: boolean; hint?: string;
}) {
  const c = countryOf(country);
  return (
    <View style={{ gap: 10 }}>
      {!lockCountry ? (
        <>
          <H2>{title}</H2>
          <View style={wrap}>
            {PLACES.map((p) => <Chip key={p.code} label={`${flagOf(p.code)} ${p.name}`} selected={p.code === c.code} onPress={() => onCountry?.(p.code)} />)}
          </View>
        </>
      ) : null}
      <H2>{regionTitle ?? `${c.regionWord} في ${c.name}`}</H2>
      {hint ? <P small muted>{hint}</P> : null}
      <View style={wrap}>{c.regions.map((r) => <Chip key={r.name} label={r.name} selected={region === r.name} onPress={() => onRegion(r.name)} />)}</View>
    </View>
  );
}
