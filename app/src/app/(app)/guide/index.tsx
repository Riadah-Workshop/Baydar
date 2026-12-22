import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Badge, Banner, Button, Card, Chip, Explain, Field, H1, H2, P, Row, Screen } from '../../../components/ui';
import { CLIMATES, GROUPS, monthsText, plantsFor, type PlantGroup } from '../../../content/plants';
import { climateOf, countryOf, type Climate } from '../../../content/places';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { useLoad } from '../../../lib/useLoad';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };

/** Plant guide: what suits the farmer's land (climate, soil test, water) and when to sow it. */
export default function PlantGuide() {
  const { land: landId } = useLocalSearchParams<{ land?: string }>();
  const { profile } = useAuth();
  const { data: lands } = useLoad(async () => (profile?.farms ? api.listLands() : []), [profile?.farms]);
  const [landSel, setLandSel] = useState<string | null>(landId ?? null);
  const land = (lands ?? []).find((l) => l.id === (landSel ?? lands?.[0]?.id)) ?? null;
  const country = profile?.country ?? null;
  const gov = land?.governorate ?? profile?.governorate ?? null;
  const [climate, setClimate] = useState<Climate | null>(null);
  const clim = climate ?? climateOf(country, gov);
  const [group, setGroup] = useState<PlantGroup | null>(null);
  const [q, setQ] = useState('');
  const [onlyFit, setOnlyFit] = useState(true);

  const fits = useMemo(() => plantsFor(
    { country, governorate: gov, irrigation: land?.irrigation ?? null, soil_ph: land?.soil_ph ?? null, soil_ec: land?.soil_ec ?? null },
    group ?? undefined, clim,
  ), [country, gov, land, group, clim]);
  const shown = fits.filter((f) => (!onlyFit || f.ok) && (!q.trim() || f.plant.name.includes(q.trim()) || f.plant.varieties.some((v) => v.includes(q.trim()))));

  return (
    <Screen>
      <H1>دليل الزراعة</H1>
      <P small muted>{countryOf(country).name}{gov ? ` · ${gov}` : ''} · المناخ: {CLIMATES[clim]}</P>
      <View style={wrap}>{(Object.keys(CLIMATES) as Climate[]).map((c) => <Chip key={c} label={CLIMATES[c].split(' (')[0]} selected={clim === c} onPress={() => setClimate(c)} />)}</View>
      {lands && lands.length ? (
        <Card>
          <H2>أرضي</H2>
          <View style={wrap}>{lands.map((l) => <Chip key={l.id} label={l.name} selected={land?.id === l.id} onPress={() => setLandSel(l.id)} />)}</View>
          {land ? <P small muted>{land.soil_ph != null ? `حموضة ${land.soil_ph}` : 'بلا فحص حموضة'} · {land.soil_ec != null ? `ملوحة ${land.soil_ec} dS/m` : 'بلا فحص ملوحة'} · {land.irrigation === 'rainfed' ? 'بعلي' : 'مروي'}</P> : null}
          {land && land.soil_ph == null ? <Button title="أضف نتيجة فحص التربة لتوصية أدق" variant="ghost" onPress={() => router.push({ pathname: '/land/new', params: { id: land.id } })} /> : null}
        </Card>
      ) : <Banner tone="good" text="سجّل أرضك ونتيجة فحص التربة لتظهر لك النباتات المناسبة لها بالضبط." />}
      <View style={wrap}>
        <Chip label="الكل" selected={!group} onPress={() => setGroup(null)} />
        {GROUPS.map((g) => <Chip key={g.id} label={`${g.emoji} ${g.name}`} selected={group === g.id} onPress={() => setGroup(g.id)} />)}
      </View>
      <View style={wrap}>
        <Chip label="المناسب فقط" selected={onlyFit} onPress={() => setOnlyFit(true)} />
        <Chip label="كل ما يزرع في هذا المناخ" selected={!onlyFit} onPress={() => setOnlyFit(false)} />
      </View>
      <Field label="ابحث عن نبات أو صنف" value={q} onChangeText={setQ} placeholder="مثال: نخيل، ورد، بن، برحي" />
      {shown.length === 0 ? <P muted>لا شيء مناسب هنا. جرّب «كل ما يزرع في هذا المناخ» أو مجموعة أخرى.</P> : null}
      {shown.map(({ plant, window, ok, reasons }) => (
        <Card key={plant.code} onPress={() => router.push({ pathname: '/guide/[code]', params: { code: plant.code, climate: clim } })} accessibilityLabel={plant.name}>
          <Row>
            <Text style={{ fontSize: 28 }}>{GROUPS.find((g) => g.id === plant.group)!.emoji}</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <H2>{plant.name}</H2>
              <P small>الزراعة: {monthsText(window.sow, country)}{window.harvest.length ? ` · الحصاد: ${monthsText(window.harvest, country)}` : ''}</P>
              {reasons.length ? <P small muted>{reasons.join(' · ')}</P> : null}
            </View>
            <Badge tone={ok ? 'good' : 'warn'} label={ok ? 'يناسب' : 'انتبه'} />
          </Row>
        </Card>
      ))}
      <Explain title="عن المواعيد"><P small>المواعيد تقريبية لمزرعة نموذجية في هذا المناخ، وتتقدم أو تتأخر أسبوعين حسب الارتفاع والسنة. الإرشاد الزراعي في منطقتك هو المرجع الأخير.</P></Explain>
    </Screen>
  );
}
