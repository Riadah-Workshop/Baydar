import React, { useState } from 'react';
import { View } from 'react-native';
import { citiesOf } from '../content/cities';
import { PLACES, countryOf, flagOf } from '../content/places';
import { Dropdown } from './Dropdown';
import { Field, P } from './ui';

const OTHER = '__other__';

/**
 * A place in four steps, each a drop-down that opens after the one before: the country, then its regions
 * (governorates, emirates…), then that region's cities, then the place's own name typed in (village,
 * neighbourhood, anything). A city that is not in the list is typed in after «مدينة أخرى».
 * Screens that need fewer steps leave out onCity / onPlace.
 */
export function PlacePicker({ country, region, city, place, onCountry, onRegion, onCity, onPlace, title = 'البلد', regionTitle, lockCountry, hint, placeLabel, placeMax = 60 }: {
  country: string; region: string | null; onCountry?: (code: string) => void; onRegion: (name: string) => void;
  city?: string | null; onCity?: (name: string) => void;
  place?: string; onPlace?: (text: string) => void; placeLabel?: string; placeMax?: number;
  title?: string; regionTitle?: string; lockCountry?: boolean; hint?: string;
}) {
  const c = countryOf(country);
  const cities = citiesOf(c.code, region);
  const listed = !!city && cities.includes(city);
  // a typed city that is not in the list (or the farmer chose «مدينة أخرى»)
  const [typing, setTyping] = useState(!!city && !listed);
  const otherShown = typing || (!!city && !listed);

  return (
    <View style={{ gap: 12 }}>
      {!lockCountry ? (
        <Dropdown label={title} value={c.code} placeholder="اختر البلد"
          options={PLACES.map((p) => ({ value: p.code, label: p.name, icon: flagOf(p.code) }))}
          onChange={(code) => { if (code !== c.code) { onCountry?.(code); onCity?.(''); setTyping(false); } }} />
      ) : null}
      <Dropdown label={regionTitle ?? `${c.regionWord} في ${c.name}`} value={region} placeholder={`اختر ${c.regionWord}`}
        options={c.regions.map((r) => ({ value: r.name, label: r.name }))}
        onChange={(name) => { if (name !== region) { onRegion(name); onCity?.(''); setTyping(false); } }} />
      {hint ? <P small muted>{hint}</P> : null}
      {onCity ? (
        <>
          <Dropdown label="المدينة" value={otherShown ? OTHER : city || null} disabled={!region}
            placeholder={region ? 'اختر المدينة' : `اختر ${c.regionWord} أولاً`}
            options={cities.map((x) => ({ value: x, label: x }))}
            footer={{ value: OTHER, label: 'مدينة أخرى (اكتبها)' }}
            onChange={(v) => { if (v === OTHER) { setTyping(true); onCity(''); } else { setTyping(false); onCity(v); } }} />
          {otherShown ? <Field label="اسم المدينة" value={city ?? ''} onChangeText={onCity} maxLength={60} /> : null}
        </>
      ) : null}
      {onPlace ? (
        <Field label={placeLabel ?? 'اسم المكان (قرية، حي، أي اسم) — اختياري'} value={place ?? ''} onChangeText={onPlace} maxLength={placeMax} />
      ) : null}
    </View>
  );
}
