import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Advice, Level } from '../content/agroWeather';
import { colors } from '../lib/theme';
import { REFRESH_MS, SOURCE_LABEL, getWeather, windFrom, type Weather } from '../lib/weather';
import { Card, Confidence, Explain, H2, P } from './ui';

const LEVEL: Record<Level, { bg: string; ink: string; mark: string }> = {
  bad: { bg: '#FBE4E0', ink: '#8E2A1B', mark: '!' },
  warn: { bg: '#FBF1DC', ink: '#7A5512', mark: '!' },
  info: { bg: '#E8F0F4', ink: '#22465A', mark: 'i' },
  good: { bg: '#E3F1E8', ink: '#1F4D3A', mark: '✓' },
};
const DAY = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function ago(ms: number) {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (m < 1) return 'الآن';
  if (m < 60) return `قبل ${m} دقيقة`;
  const h = Math.round(m / 60);
  return h < 24 ? `قبل ${h} ساعة` : `قبل ${Math.round(h / 24)} يوم`;
}

export function AdviceItem({ a }: { a: Advice }) {
  const [open, setOpen] = useState(false);
  const l = LEVEL[a.level];
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={a.title} onPress={() => setOpen(!open)}
      style={{ backgroundColor: l.bg, borderRadius: 12, padding: 12, gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: l.ink, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>{l.mark}</Text>
        </View>
        <Text style={{ flex: 1, fontWeight: '700', color: l.ink, fontSize: 14.5 }}>{a.title}</Text>
      </View>
      {open ? (
        <>
          <Text style={{ color: colors.ink, fontSize: 14, lineHeight: 22 }}>{a.text}</Text>
          <Confidence value={a.confidence} source={a.source} />
        </>
      ) : null}
    </Pressable>
  );
}

/**
 * Live weather for a point plus the advice computed from it.
 * Refreshes when the screen is opened and every 15 minutes while it stays open.
 */
export function WeatherCard({ lat, lon, title, place, advise, limit }: {
  lat: number; lon: number; title: string; place?: string;
  advise: (w: Weather) => Advice[]; limit?: number;
}) {
  const [w, setW] = useState<Weather | null>(null);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const alive = useRef(true);

  const load = useCallback(async (force = false) => {
    setBusy(true);
    try {
      const r = await getWeather(lat, lon, force);
      if (!alive.current) return;
      setW(r.weather); setStale(r.stale); setFailed(false);
    } catch {
      if (alive.current) setFailed(true);
    } finally {
      if (alive.current) setBusy(false);
    }
  }, [lat, lon]);

  // Load on mount (first screen after sign-in gets no focus event), again on focus, then every 15 minutes.
  const last = useRef(0);
  const once = useCallback(() => {
    if (Date.now() - last.current < 1000) return;
    last.current = Date.now();
    load();
  }, [load]);
  useEffect(() => {
    alive.current = true;
    last.current = 0;
    once();
    const id = setInterval(() => load(), REFRESH_MS);
    return () => { alive.current = false; clearInterval(id); };
  }, [once, load]);
  useFocusEffect(once);

  const advice = w ? advise(w) : [];
  const shown = limit ? advice.slice(0, limit) : advice;

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <H2>{title}</H2>
          {place ? <P small muted>{place}</P> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="تحديث الطقس" onPress={() => load(true)} disabled={busy}
          style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1.5, borderColor: colors.line, justifyContent: 'center' }}>
          <Text style={{ color: colors.green, fontWeight: '700' }}>{busy ? '…' : 'تحديث'}</Text>
        </Pressable>
      </View>

      {!w && failed ? <P small>تعذّر جلب الطقس. تحقق من الإنترنت ثم اضغط «تحديث».</P> : null}
      {!w && !failed ? <P small muted>جارٍ جلب الطقس…</P> : null}

      {w ? (
        <>
          <View accessible accessibilityLabel={`الحرارة ${Math.round(w.current.temp)} درجة، الرطوبة ${Math.round(w.current.rh)} بالمئة`}
            style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
            <Text style={{ fontSize: 44, fontWeight: '800', color: colors.ink, lineHeight: 50 }}>{Math.round(w.current.temp)}°</Text>
            <View style={{ gap: 2, paddingBottom: 6 }}>
              <Text style={{ color: colors.ink, fontSize: 15 }}>الرطوبة {Math.round(w.current.rh)}%</Text>
              <Text style={{ color: colors.inkSoft, fontSize: 13.5 }}>
                رياح {Math.round(w.current.wind)} كم/س{w.current.windDir != null ? ` من ${windFrom(w.current.windDir)}` : ''}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 6 }}>
            {w.days.slice(0, 5).map((d, i) => (
              <View key={d.date} style={{ flex: 1, alignItems: 'center', backgroundColor: colors.ground, borderRadius: 10, paddingVertical: 6, gap: 1 }}>
                <Text style={{ fontSize: 11.5, color: colors.inkSoft }}>{i === 0 ? 'اليوم' : DAY[new Date(d.date + 'T12:00:00').getDay()]}</Text>
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink }}>{Math.round(d.tmax)}°</Text>
                <Text style={{ fontSize: 12, color: colors.inkSoft }}>{Math.round(d.tmin)}°</Text>
                <Text style={{ fontSize: 11, color: d.rain >= 1 ? '#22465A' : colors.muted }}>{d.rain >= 1 ? `${Math.round(d.rain)} مم` : '—'}</Text>
              </View>
            ))}
          </View>

          {shown.map((a) => <AdviceItem key={a.id} a={a} />)}
          {limit && advice.length > limit ? <P small muted>و{advice.length - limit} توصيات أخرى في صفحة الأرض.</P> : null}

          <P small muted>
            {w.source === 'snapshot'
              ? `لقطة محفوظة ${ago(w.fetchedAt)} من MET Norway، لأن صفحة التجربة لا تتصل بمواقع خارجية. في التطبيق تتحدث كل 15 دقيقة.`
              : `${stale ? 'آخر بيانات محفوظة، بلا إنترنت الآن' : 'محدّث'} ${ago(w.fetchedAt)} · المصدر: ${SOURCE_LABEL[w.source]}${w.source === 'open-meteo' ? ' · CC BY 4.0' : ''}`}
          </P>
          <Explain title="عن دقة الطقس"><P small>توقعات نماذج جوية لمنطقتك (دقة نحو 1–10 كم)، لا قياس من داخل أرضك. محطة أو حساس في الأرض يعطي دقة أعلى.</P></Explain>
        </>
      ) : null}
    </Card>
  );
}
