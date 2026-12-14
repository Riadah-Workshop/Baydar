import { router, useFocusEffect } from 'expo-router';
import React, { useCallback } from 'react';
import { Text, View } from 'react-native';
import { api, type Currency, type MoneyScope } from '../lib/api';
import { fmtMoney, periodRange, summarize } from '../lib/money';
import { colors } from '../lib/theme';
import { useLoad } from '../lib/useLoad';
import { Button, Card, H2, P } from './ui';
import { Amount } from './CurrencySign';

/** Small profit card for one field, the herd or one poultry house (this season). */
export function MoneyCard({ scope, targetId, title = 'الحسابات هذا الموسم', all }: { scope: MoneyScope; targetId?: string; title?: string; all?: boolean }) {
  const { data, reload } = useLoad(() => api.listMoney({ ...periodRange('season'), ...(all ? {} : { scope, targetId }) }), [scope, targetId, all]);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  const sum = data ? summarize(data) : null;
  const currencies = sum ? (Object.keys(sum.byCurrency) as Currency[]) : [];
  const q = all ? '' : `scope=${scope}${targetId ? `&target=${targetId}` : ''}`;
  return (
    <Card>
      <H2>{title}</H2>
      {!currencies.length ? <P small muted>سجّل المصاريف والمبيعات لترى ربحك.</P> : currencies.map((c) => {
        const t = sum!.byCurrency[c]!;
        return (
          <View key={c} style={{ gap: 2 }}>
            <P small>مصاريف {fmtMoney(t.cost, c)} · مبيعات {fmtMoney(t.income, c)}</P>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: t.profit >= 0 ? colors.goodInk : colors.badInk }}>{t.profit >= 0 ? 'ربح' : 'خسارة'}</Text>
              <Amount value={Math.abs(t.profit)} currency={c} size={18} weight="800" color={t.profit >= 0 ? colors.goodInk : colors.badInk} />
            </View>
          </View>
        );
      })}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button title="+ مصروف" variant="secondary" onPress={() => router.push(`/money/new?kind=cost${q ? `&${q}` : ''}`)} />
        <Button title="+ بيع" variant="secondary" onPress={() => router.push(`/money/new?kind=income${q ? `&${q}` : ''}`)} />
        <Button title="كل الحسابات" variant="ghost" onPress={() => router.push(q ? `/money?${q}` : '/money')} />
      </View>
    </Card>
  );
}
