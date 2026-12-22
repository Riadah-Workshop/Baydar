import { router, useFocusEffect } from 'expo-router';
import React, { useCallback } from 'react';
import { View } from 'react-native';
import { Badge, Banner, Button, Card, Explain, H1, H2, Loading, P, Row, Screen } from '../../../components/ui';
import { TYPES } from '../../../content/catalog';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { shopSummary } from '../../../lib/shop';
import { useLoad } from '../../../lib/useLoad';

/** «متجري»: the seller's shop as farmers will see it, and the way to its details and price list. */
export default function MyShop() {
  const { profile } = useAuth();
  const { data, loading, error, reload } = useLoad(async () => {
    const [shop, prices] = await Promise.all([api.getMyShop(), api.listMyPrices()]);
    return { shop, prices };
  });
  useFocusEffect(useCallback(() => { reload(); }, [reload])); // back from editing
  if (!profile) return null;
  const status = profile.verification_status;
  const shop = data?.shop ?? null;
  const prices = data?.prices ?? [];

  return (
    <Screen>
      <H1>متجري</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      {loading && !data ? <Loading /> : null}
      {status === 'verified'
        ? <Banner tone="good" text="متجرك موثّق ويظهر للمزارعين في بلدك." />
        : status === 'pending'
          ? <Banner text="حسابك قيد المراجعة: جهّز متجرك وأسعارك الآن، ويظهر للمزارعين بعد أن توثّقه الإدارة." />
          : (
            <>
              <Banner text="لم يُوثّق حسابك بعد. أرسل رقم السجل التجاري أو رخصة المحل لتظهر للمزارعين." />
              <Button title="أرسل رقم السجل للتوثيق" variant="secondary" onPress={() => router.push('/account/verification')} />
            </>
          )}

      {data && !shop ? (
        <Card>
          <H2>أنشئ متجرك</H2>
          <P small>اكتب اسم المتجر ومكانه ورقم التواصل والخدمات، ثم اختر ما تبيعه من القوائم. يكتب بيدر وصف متجرك بنفسه.</P>
          <Button title="ابدأ" onPress={() => router.push('/shop/edit')} />
        </Card>
      ) : null}

      {shop ? (
        <Card>
          <H2>{shop.shop_name}</H2>
          <P small>{shopSummary(shop, prices)}</P>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Badge tone={shop.latitude != null ? 'good' : 'warn'} label={shop.latitude != null ? 'موقعه على الخريطة' : 'بلا موقع على الخريطة'} />
            <Badge tone={shop.contact_phone ? 'good' : 'warn'} label={shop.contact_phone ? 'رقم التواصل ظاهر' : 'بلا رقم تواصل'} />
            <Badge tone={prices.length ? 'good' : 'warn'} label={prices.length ? `${prices.length} سعر` : 'لا أسعار بعد'} />
          </View>
          <Button title="✎ بيانات المتجر وموقعه وخدماته" variant="secondary" onPress={() => router.push('/shop/edit')} />
          {status === 'verified' ? <Button title="كيف يراه المزارع" variant="ghost" onPress={() => router.push({ pathname: '/sellers/[id]', params: { id: shop.seller_id } })} /> : null}
        </Card>
      ) : null}

      {shop ? (
        <>
          <H2>ما أبيعه وأسعاره</H2>
          {TYPES.map((t) => {
            const n = prices.filter((p) => p.crop_type === t.id).length;
            return (
              <Card key={t.id} onPress={() => router.push({ pathname: '/shop/prices', params: { type: t.id } })} accessibilityLabel={`${t.name}: ${n} سعر`}>
                <Row>
                  <P>{t.emoji}</P>
                  <View style={{ flex: 1 }}><H2>{t.name}</H2><P small muted>{t.examples}</P></View>
                  {n ? <Badge tone="good" label={`${n}`} /> : <Badge label="أضف" />}
                </Row>
              </Card>
            );
          })}
        </>
      ) : null}

      <Explain title="كيف يعمل متجري؟">
        {'يجد المزارع متجرك عندما يبحث عن بذور أو أشتال صنف معيّن، أو من صفحة أرضه عند «أين أشتريه؟».'}
        {'الأنواع والأصناف مرتبة حسب التصنيف الدولي للمحاصيل (الفاو) الذي تعتمده وزارات الزراعة، فلا تكتب شيئاً بيدك: اختر النوع، وعلّم الأصناف، واكتب السعر.'}
        {'رقم المتجر الذي تكتبه يظهر للمزارعين. رقم دخولك إلى بيدر يبقى خاصاً.'}
      </Explain>
    </Screen>
  );
}
