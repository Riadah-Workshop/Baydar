import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { ReportBlock } from '../../../components/ReportBlock';
import { ShopContact } from '../../../components/ShopContact';
import { Badge, Banner, Button, Card, H1, H2, Loading, P, Screen } from '../../../components/ui';
import { FORMS, TYPES, itemByCode } from '../../../content/catalog';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { SERVICES, priceText, shopSummary } from '../../../lib/shop';
import { useLoad } from '../../../lib/useLoad';

/** One shop: what the app says about it, how to reach it, and its full price list by type of planting. */
export default function ShopPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const { data, loading, error } = useLoad(() => api.getShop(id!), [id]);
  if (loading && !data) return <Screen><Loading /></Screen>;
  if (!data) return <Screen><Button title="→ رجوع" variant="ghost" onPress={() => router.back()} /><Banner tone="bad" text={error ?? 'المتجر غير موجود أو لم يُوثّق بعد.'} /></Screen>;
  const { shop, prices } = data;
  return (
    <Screen>
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>{shop.shop_name}</H1>
      <P>{shopSummary(shop, prices)}</P>
      <ShopContact s={shop} />
      {shop.services.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{shop.services.map((s) => <Badge key={s} label={SERVICES[s]} />)}</View>
      ) : null}
      {shop.about ? <P small muted>{shop.about}</P> : null}
      {TYPES.map((t) => {
        const rows = prices.filter((p) => p.crop_type === t.id);
        if (!rows.length) return null;
        return (
          <Card key={t.id}>
            <H2>{t.emoji} {t.name}</H2>
            {rows.map((p) => (
              <View key={p.id} style={{ gap: 2 }}>
                <P small>• {p.name} — {FORMS[p.form].name}: {priceText(p)}</P>
                {itemByCode(p.item_code) ? <P small muted>   ⏱ {itemByCode(p.item_code)!.cycle}</P> : null}
              </View>
            ))}
          </Card>
        );
      })}
      {!prices.length ? <P muted>لم يضف البائع أسعاراً بعد. اتصل به لتسأل.</P> : null}
      <P small muted>آخر تحديث: {shop.updated_at.slice(0, 10)}</P>
      {shop.seller_id !== userId ? <ReportBlock userId={shop.seller_id} name={shop.shop_name} context="shop" onBlocked={() => router.back()} /> : null}
    </Screen>
  );
}
