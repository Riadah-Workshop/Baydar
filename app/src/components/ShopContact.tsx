import React from 'react';
import { Linking, View } from 'react-native';
import type { SellerShop } from '../lib/api/types';
import { formatPhone } from '../lib/phone';
import { shopMapUrl } from '../lib/shop';
import { Button } from './ui';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };

/** Call, WhatsApp and map buttons for a shop (its own number, shown on purpose). */
export function ShopContact({ s }: { s: SellerShop }) {
  return (
    <View style={wrap}>
      {s.contact_phone ? <Button title={`📞 ${formatPhone(s.contact_phone)}`} variant="secondary" onPress={() => Linking.openURL(`tel:+${s.contact_phone!.replace(/^\+/, '')}`)} /> : null}
      {s.contact_phone && s.whatsapp ? <Button title="واتساب" variant="secondary" onPress={() => Linking.openURL(`https://wa.me/${s.contact_phone!.replace(/^\+/, '')}`)} /> : null}
      <Button title="📍 الموقع" variant="ghost" onPress={() => Linking.openURL(shopMapUrl(s))} />
    </View>
  );
}
