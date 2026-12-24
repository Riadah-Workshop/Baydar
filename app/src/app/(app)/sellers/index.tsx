import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { ShopContact } from '../../../components/ShopContact';
import { Badge, Banner, Button, Card, Chip, Empty, Explain, H1, H2, Loading, P, Row, Screen } from '../../../components/ui';
import { FORMS, TYPES, itemByCode, itemsOfType, type CropType } from '../../../content/catalog';
import { regionPoint } from '../../../content/places';
import { api } from '../../../lib/api';
import type { Professional } from '../../../lib/api/types';
import { useAuth } from '../../../lib/auth';
import { distanceText, km, priceText, shopSummary } from '../../../lib/shop';
import { useLoad } from '../../../lib/useLoad';

type Tab = 'sellers' | 'vet' | 'agronomist';
const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
const TABS: { id: Tab; label: string }[] = [
  { id: 'sellers', label: '🌱 بذور وأشتال وورود' },
  { id: 'vet', label: '🩺 أطباء بيطريون' },
  { id: 'agronomist', label: '👨‍🌾 مهندسون زراعيون' },
];

/** Where to buy seeds, seedlings and flowers, and which vets and agronomists are near: the farmer's directory. */
export default function Directory() {
  const params = useLocalSearchParams<{ tab?: string; type?: string; item?: string }>();
  const { profile } = useAuth();
  const country = profile?.country ?? 'SY';
  const [tab, setTab] = useState<Tab>(params.tab === 'vet' || params.tab === 'agronomist' ? params.tab : 'sellers');
  const [type, setType] = useState<CropType | null>((TYPES.find((t) => t.id === params.type)?.id) ?? null);
  const [item, setItem] = useState<string | null>(params.item && itemByCode(params.item) ? params.item : null);

  const { data: lands } = useLoad(async () => (profile?.farms ? api.listLands() : []), [profile?.farms]);
  const here = useMemo(() => {
    const l = (lands ?? []).find((x) => x.latitude != null && x.longitude != null);
    return l ? { lat: l.latitude!, lon: l.longitude! } : regionPoint(country, profile?.governorate);
  }, [lands, country, profile?.governorate]);

  const shops = useLoad(async () => (tab === 'sellers' ? api.listShops({ country, type, item }) : []), [tab, country, type, item]);
  const pros = useLoad(async () => (tab === 'sellers' ? [] as Professional[] : api.listProfessionals(tab)), [tab]);

  const myGov = profile?.governorate ?? null;
  const myCity = profile?.city ?? null;
  const sortedShops = useMemo(() => (shops.data ?? []).map((x) => ({
    ...x, d: here && x.shop.latitude != null && x.shop.longitude != null ? km(here, { lat: x.shop.latitude, lon: x.shop.longitude }) : null,
  })).sort((a, b) => Number(b.shop.governorate === myGov) - Number(a.shop.governorate === myGov)
    || Number(!!myCity && b.shop.city === myCity) - Number(!!myCity && a.shop.city === myCity)
    || (a.d ?? 1e9) - (b.d ?? 1e9)), [shops.data, here, myGov, myCity]);
  const sortedPros = useMemo(() => [...(pros.data ?? [])].sort((a, b) =>
    Number(b.governorate === profile?.governorate) - Number(a.governorate === profile?.governorate) || Number(b.available) - Number(a.available)), [pros.data, profile?.governorate]);

  const chosen = item ? itemByCode(item) : null;
  const isFarmer = profile?.role === 'member';

  return (
    <Screen>
      {router.canGoBack() ? <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} /> : null}
      <H1>البائعون والمختصون</H1>
      <View style={wrap}>{TABS.map((t) => <Chip key={t.id} label={t.label} selected={tab === t.id} onPress={() => setTab(t.id)} />)}</View>

      {tab === 'sellers' ? (
        <>
          <View style={wrap}>
            <Chip label="كل الأنواع" selected={!type} onPress={() => { setType(null); setItem(null); }} />
            {TYPES.map((t) => <Chip key={t.id} label={`${t.emoji} ${t.name}`} selected={type === t.id} onPress={() => { setType(t.id); setItem(null); }} />)}
          </View>
          {type ? (
            <View style={wrap}>
              <Chip label="كل الأصناف" selected={!item} onPress={() => setItem(null)} />
              {itemsOfType(type).map((i) => <Chip key={i.code} label={i.name} selected={item === i.code} onPress={() => setItem(i.code)} />)}
            </View>
          ) : null}
          {chosen ? <P muted>تبحث عن: {chosen.name} ({chosen.forms.map((f) => FORMS[f].name).join('، ')})</P> : null}
          {shops.error ? <Banner tone="bad" text={shops.error} /> : null}
          {shops.loading && !shops.data ? <Loading /> : null}
          {shops.data && !sortedShops.length ? <Empty text={chosen ? `لا بائع موثّقاً لـ${chosen.name} في بلدك بعد.` : 'لا بائعين موثّقين في بلدك بعد.'} /> : null}
          {sortedShops.map(({ shop, prices, d }) => (
            <Card key={shop.seller_id} onPress={() => router.push({ pathname: '/sellers/[id]', params: { id: shop.seller_id } })} accessibilityLabel={shop.shop_name}>
              <Row>
                <View style={{ flex: 1 }}><H2>{shop.shop_name}</H2></View>
                {d != null ? <Badge label={distanceText(d)} /> : null}
                {profile?.city && shop.city === profile.city ? <Badge tone="good" label="في مدينتك" />
                  : shop.governorate === profile?.governorate ? <Badge tone="good" label="في محافظتك" /> : null}
              </Row>
              <P small>{shopSummary(shop, type || item ? [] : prices)}</P>
              {(type || item) ? prices.slice(0, 6).map((p) => <P key={p.id} small>• {p.name} — {FORMS[p.form].name}: {priceText(p)}</P>) : null}
              {(type || item) && prices.length > 6 ? <P small muted>و{prices.length - 6} أسعار أخرى في صفحة المتجر.</P> : null}
              <ShopContact s={shop} />
            </Card>
          ))}
        </>
      ) : (
        <>
          {pros.error ? <Banner tone="bad" text={pros.error} /> : null}
          {pros.loading && !pros.data ? <Loading /> : null}
          {pros.data && !sortedPros.length ? <Empty text={tab === 'vet' ? 'لا أطباء بيطريين موثّقين بعد.' : 'لا مهندسين زراعيين موثّقين بعد.'} /> : null}
          {sortedPros.map((p) => (
            <Card key={p.id}>
              <Row>
                <View style={{ flex: 1 }}>
                  <H2>{p.full_name}</H2>
                  <P small muted>{[p.governorate, p.village].filter(Boolean).join(' · ')}</P>
                </View>
                <Badge tone={p.available ? 'good' : 'neutral'} label={p.available ? 'يستقبل الطلبات' : 'غير متاح الآن'} />
              </Row>
            </Card>
          ))}
          {isFarmer ? (
            <Button title={tab === 'vet' ? 'اطلب طبيباً بيطرياً' : 'اطلب مهندساً زراعياً'} onPress={() => router.push({ pathname: '/requests/new', params: { kind: tab } })} />
          ) : null}
        </>
      )}

      <Explain title="كيف يعمل هذا الدليل؟">
        {'البائعون مرتبون: من في محافظتك أولاً، ثم الأقرب إلى أرضك. لا يظهر إلا من وثّقته إدارة بيدر.'}
        {'الأسعار يكتبها البائع ويغيّرها متى شاء: تأكد منها بالاتصال قبل الذهاب.'}
        {'الأطباء والمهندسون لا تظهر أرقامهم هنا: أرسل طلباً، فيصل إلى الموثّقين في محافظتك، ويظهر الرقم بعد أن يقبل أحدهم.'}
      </Explain>
    </Screen>
  );
}
