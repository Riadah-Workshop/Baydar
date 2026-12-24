import { router } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { PlacePicker } from '../../../components/PlacePicker';
import { Banner, Button, Chip, Explain, Field, H1, H2, Loading, P, PhoneField, Screen } from '../../../components/ui';
import { api } from '../../../lib/api';
import type { SellerShop, ShopService } from '../../../lib/api/types';
import { useAuth } from '../../../lib/auth';
import { pickLocation } from '../../../lib/location';
import { COUNTRIES, normalizePhone } from '../../../lib/phone';
import { SERVICES, pointMapUrl } from '../../../lib/shop';
import { colors } from '../../../lib/theme';
import { errorText, useLoad } from '../../../lib/useLoad';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };

/** The seller's shop details: name, place, location, contact number, hours and services. */
export default function EditShop() {
  const { data: shop, loading } = useLoad(() => api.getMyShop());
  if (loading || shop === undefined) return <Screen><Loading /></Screen>;
  return <ShopForm shop={shop} />;
}

function ShopForm({ shop }: { shop: SellerShop | null }) {
  const { profile } = useAuth();
  const country = profile?.country ?? 'SY';
  const [name, setName] = useState(shop?.shop_name ?? profile?.full_name ?? '');
  const [gov, setGov] = useState<string | null>(shop ? shop.governorate : profile?.governorate ?? null);
  const [city, setCity] = useState(shop?.city ?? '');
  const [address, setAddress] = useState(shop?.address ?? '');
  const [point, setPoint] = useState<{ lat: number; lon: number } | null>(shop?.latitude != null && shop.longitude != null ? { lat: shop.latitude, lon: shop.longitude } : null);
  const [locMsg, setLocMsg] = useState<string | null>(null);
  const [phoneCountry, setPhoneCountry] = useState(COUNTRIES.find((c) => c.code === country) ?? COUNTRIES[0]);
  const [phone, setPhone] = useState(shop?.contact_phone ? `+${shop.contact_phone.replace(/^\+/, '')}` : '');
  const [whatsapp, setWhatsapp] = useState(shop?.whatsapp ?? true);
  const [hours, setHours] = useState(shop?.hours ?? '');
  const [services, setServices] = useState<ShopService[]>(shop?.services ?? []);
  const [about, setAbout] = useState(shop?.about ?? '');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const locate = async () => {
    setLocMsg('جارٍ تحديد الموقع…');
    const r = await pickLocation();
    setLocMsg(r.message);
    if (r.ok) setPoint(r.point);
  };
  const toggle = (s: ShopService) => setServices(services.includes(s) ? services.filter((x) => x !== s) : [...services, s]);

  const save = async () => {
    setErr(null);
    if (name.trim().length < 2) { setErr('اكتب اسم المتجر.'); return; }
    if (!gov) { setErr('اختر المحافظة.'); return; }
    const number = phone.trim() ? normalizePhone(phone, phoneCountry) : null;
    if (phone.trim() && !number) { setErr('رقم التواصل غير صحيح، أو اتركه فارغاً.'); return; }
    setBusy(true);
    try {
      await api.saveMyShop({
        shop_name: name.trim(), country, governorate: gov, city: city.trim() || null, address: address.trim() || null,
        latitude: point?.lat ?? null, longitude: point?.lon ?? null,
        contact_phone: number, whatsapp, hours: hours.trim() || null, services, about: about.trim() || null,
      });
      router.back();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>{shop ? 'بيانات المتجر' : 'أنشئ متجرك'}</H1>
      {err ? <Banner tone="bad" text={err} /> : null}
      <Field label="اسم المتجر أو المشتل" value={name} onChangeText={setName} maxLength={80} />
      <PlacePicker country={country} region={gov} onRegion={setGov} lockCountry
        city={city} onCity={setCity} place={address} onPlace={setAddress} placeLabel="العنوان (الحي، الشارع، علامة قريبة)" placeMax={200} />

      <H2>الموقع على الخريطة</H2>
      <Button title={point ? '📍 حدّث الموقع (وأنت في المتجر)' : '📍 حدد موقع المتجر وأنت فيه'} variant="secondary" onPress={locate} />
      {locMsg ? <P small muted>{locMsg}</P> : null}
      {point ? (
        <View style={wrap}>
          <Button title="افتح على الخريطة" variant="ghost" onPress={() => Linking.openURL(pointMapUrl(point.lat, point.lon))} />
          <Button title="احذف الموقع" variant="ghost" onPress={() => setPoint(null)} />
        </View>
      ) : null}

      <H2>رقم المتجر للتواصل</H2>
      <PhoneField value={phone} onChangeText={setPhone} country={phoneCountry} onCountry={setPhoneCountry} />
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: whatsapp }} onPress={() => setWhatsapp(!whatsapp)}
        style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 44 }}>
        <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.green, backgroundColor: whatsapp ? colors.green : colors.white, alignItems: 'center', justifyContent: 'center' }}>
          {whatsapp ? <Text style={{ color: colors.white, fontWeight: '700' }}>✓</Text> : null}
        </View>
        <Text style={{ flex: 1, color: colors.inkSoft }}>هذا الرقم عليه واتساب</Text>
      </Pressable>
      <Field label="الدوام" value={hours} onChangeText={setHours} maxLength={80} placeholder="مثال: 8 صباحاً – 8 مساءً، الجمعة عطلة" />

      <H2>الخدمات</H2>
      <View style={wrap}>{(Object.keys(SERVICES) as ShopService[]).map((s) => <Chip key={s} label={SERVICES[s]} selected={services.includes(s)} onPress={() => toggle(s)} />)}</View>
      <Field label="كلمة عن المتجر (اختياري)" value={about} onChangeText={setAbout} maxLength={300} multiline />

      <Button title="احفظ" onPress={save} loading={busy} />
      <Explain title="ما الذي يراه المزارع؟">
        {'اسم المتجر ومكانه وموقعه على الخريطة ورقم التواصل والدوام والخدمات، وما تبيعه بأسعاره.'}
        {'يكتب بيدر وصف المتجر بنفسه من اختياراتك، مثل: «يبيع بذور حبوب وأشتال خضار، ويقدّم توصيلاً».'}
        {'حدد الموقع وأنت داخل المتجر ليجدك المزارع على الخريطة ويعرف المسافة إليك.'}
      </Explain>
    </Screen>
  );
}
