import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { CATALOG, TYPES, formsText, type CatalogItem, type CropType } from '../content/catalog';
import { recommend } from '../content/crops';
import { AGRO } from '../content/planting';
import { monthsText, plantsFor, type PlantFit } from '../content/plants';
import type { Land } from '../lib/api/types';
import { colors } from '../lib/theme';
import { Badge, Button, Card, Chip, Explain, H2, P, Row } from './ui';

type Fit = { ok: boolean | null; text: string[] };

/** How one catalog item suits this land, from the detailed guide or the field-crop calendar when there is one. */
function fitOf(item: CatalogItem, land: Land, plantFits: PlantFit[], cropFits: ReturnType<typeof recommend>, country: string | null): Fit {
  const [kind, code] = (item.guide ?? '').split(':');
  if (kind === 'plant') {
    const f = plantFits.find((p) => p.plant.code === code);
    if (!f) return { ok: false, text: ['لا يُزرع عادة في مناخ منطقتك'] };
    return {
      ok: f.ok,
      text: [`الزراعة: ${monthsText(f.window.sow, country)}${f.window.harvest.length ? ` · الحصاد: ${monthsText(f.window.harvest, country)}` : ''}`, ...f.reasons],
    };
  }
  if (kind === 'crop') {
    const r = cropFits.find((c) => c.crop.code === code);
    if (!r) return { ok: null, text: [] };
    return { ok: r.fit >= 60, text: [`ملاءمة ${r.fit}%`, ...r.reasons.slice(0, 2)] };
  }
  void land;
  return { ok: null, text: [] };
}

/** «ماذا تريد أن تزرع؟»: the farmer picks a type of planting and sees each kind of it for this land. */
export function WhatToPlant({ land, country }: { land: Land; country: string | null }) {
  const [type, setType] = useState<CropType | null>(null);
  const plantFits = useMemo(() => plantsFor({ country, governorate: land.governorate, irrigation: land.irrigation, soil_ph: land.soil_ph, soil_ec: land.soil_ec }), [land, country]);
  const cropFits = useMemo(() => recommend(land), [land]);
  const items = useMemo(() => {
    if (!type) return [];
    const list = CATALOG.filter((c) => c.type === type).map((item) => ({ item, fit: fitOf(item, land, plantFits, cropFits, country) }));
    // what suits the land first, then what has no detailed guide yet, then what does not suit it
    const rank = (f: Fit) => (f.ok === true ? 0 : f.ok === null ? 1 : 2);
    return list.sort((a, b) => rank(a.fit) - rank(b.fit));
  }, [type, land, plantFits, cropFits, country]);
  const t = TYPES.find((x) => x.id === type);

  return (
    <Card>
      <H2>ماذا تريد أن تزرع في هذه الأرض؟</H2>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TYPES.map((x) => <Chip key={x.id} label={`${x.emoji} ${x.name}`} selected={type === x.id} onPress={() => setType(type === x.id ? null : x.id)} />)}
      </View>
      {!type ? <P small muted>اختر نوع الزرع لترى أصنافه، وما يناسب أرضك منها، ومدة كل صنف.</P> : null}
      {items.map(({ item, fit }) => (
        <View key={item.code} style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, gap: 4 }}>
          <Row>
            <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: colors.ink, fontSize: 15.5 }}>{item.name}</Text></View>
            {fit.ok === true ? <Badge tone="good" label="يناسب أرضك" /> : fit.ok === false ? <Badge tone="warn" label="انتبه" /> : <Badge label="اسأل المهندس" />}
          </Row>
          <P small>⏱ المدة: {item.cycle}</P>
          {fit.text.map((x) => <P key={x} small muted>• {x}</P>)}
          <P small muted>يُباع: {formsText(item.forms)}</P>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {item.guide?.startsWith('plant:') ? <Button title="الدليل الكامل" variant="ghost" onPress={() => router.push({ pathname: '/guide/[code]', params: { code: item.guide!.slice(6) } })} /> : null}
            {item.guide?.startsWith('crop:') && AGRO[item.guide.slice(5)] ? <Button title="خطة الزراعة على المجسم" variant="ghost" onPress={() => router.push({ pathname: '/land/plan/[id]', params: { id: land.id, crop: item.guide!.slice(5) } })} /> : null}
            <Button title="أين أشتريه؟" variant="ghost" onPress={() => router.push({ pathname: '/sellers', params: { type: item.type, item: item.code } })} />
          </View>
        </View>
      ))}
      {t ? <Button title={`بائعو ${t.name} قربك`} variant="secondary" onPress={() => router.push({ pathname: '/sellers', params: { type: t.id } })} /> : null}
      <Explain title="من أين هذه الأنواع والمدد؟">
        {'الأنواع حسب التصنيف الدولي للمحاصيل لمنظمة الأغذية والزراعة (الفاو)، وهو ما تعتمده وزارات الزراعة في المنطقة في إحصاءاتها.'}
        {'المدة هي المعتاد من الزرع أو الغرس حتى أول حصاد في مزرعة نموذجية، وتتغير بالصنف والمناخ.'}
        {'«يناسب أرضك» محسوب من مناخ منطقتك وفحص تربتك والري. «اسأل المهندس» يعني أن الصنف بلا دليل تفصيلي في بيدر بعد.'}
      </Explain>
    </Card>
  );
}
