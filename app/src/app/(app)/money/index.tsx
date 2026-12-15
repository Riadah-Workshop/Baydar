import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Banner, Button, Card, Chip, Columns, Empty, H1, H2, Loading, P, Row, Screen } from '../../../components/ui';
import { api, type Currency, type MoneyEntry, type MoneyScope } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { confirmAsync } from '../../../lib/confirm';
import { CATEGORY_LABEL, CURRENCIES, PERIOD_LABEL, SCOPE_LABEL, fmtMoney, periodRange, placeKey, summarize, unitPrice, type Period } from '../../../lib/money';
import { colors } from '../../../lib/theme';
import { Amount } from '../../../components/CurrencySign';
import { errorText, useLoad } from '../../../lib/useLoad';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
const SCOPES: MoneyScope[] = ['land', 'herd', 'poultry', 'farm'];

export default function Money() {
  const { profile } = useAuth();
  const params = useLocalSearchParams<{ scope?: MoneyScope; target?: string }>();
  const scope = params.scope && SCOPES.includes(params.scope) ? params.scope : undefined;
  const target = typeof params.target === 'string' ? params.target : undefined;
  const [period, setPeriod] = useState<Period>('season');
  const [error, setError] = useState<string | null>(null);

  const { data, loading, reload } = useLoad(async () => {
    const [entries, lands, houses] = await Promise.all([
      api.listMoney({ ...periodRange(period), scope, targetId: target }),
      profile?.farms ? api.listLands() : Promise.resolve([]),
      profile?.keeps_poultry ? api.listHouses() : Promise.resolve([]),
    ]);
    return { entries, lands, houses };
  }, [period, scope, target, profile?.farms, profile?.keeps_poultry]);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  const placeName = (key: string) => {
    const [kind, id] = key.split(':');
    if (kind === 'land') return id ? data?.lands.find((l) => l.id === id)?.name ?? 'أرض' : 'أرض محذوفة';
    if (kind === 'poultry') return id ? data?.houses.find((h) => h.id === id)?.name ?? 'عنبر' : 'المدجنة عامة';
    return SCOPE_LABEL[kind as MoneyScope];
  };
  const sum = data ? summarize(data.entries) : null;
  const currencies = sum ? (Object.keys(sum.byCurrency) as Currency[]) : [];
  const filterTitle = scope ? (target ? placeName(`${scope}:${target}`) : SCOPE_LABEL[scope]) : null;
  const q = scope ? `&scope=${scope}${target ? `&target=${target}` : ''}` : '';

  const remove = async (e: MoneyEntry) => {
    if (!(await confirmAsync('حذف السطر', `${CATEGORY_LABEL[e.category]}: ${fmtMoney(e.amount, e.currency)}`, 'احذف'))) return;
    try { await api.deleteMoney(e.id); reload(); } catch (x) { setError(errorText(x)); }
  };

  return (
    <Screen>
      {scope ? <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} /> : null}
      <H1>{filterTitle ? `حسابات ${filterTitle}` : 'حساباتي'}</H1>
      <P small muted>مصاريفك ومبيعاتك لا يراها أحد غيرك، ولا حتى إدارة بيدر.</P>
      {error ? <Banner tone="bad" text={error} /> : null}
      <View style={wrap}>{(Object.keys(PERIOD_LABEL) as Period[]).map((p) => <Chip key={p} label={PERIOD_LABEL[p]} selected={period === p} onPress={() => setPeriod(p)} />)}</View>
      <View style={wrap}>
        <Button title="+ مصروف" onPress={() => router.push(`/money/new?kind=cost${q}`)} />
        <Button title="+ بيع" variant="secondary" onPress={() => router.push(`/money/new?kind=income${q}`)} />
      </View>
      {loading && !data ? <Loading /> : null}

      <Columns flex={[1, 1]}>
        <>
          {currencies.map((c) => {
            const t = sum!.byCurrency[c]!;
            return (
              <Card key={c}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[{ v: t.income, l: 'المبيعات', col: colors.goodInk }, { v: t.cost, l: 'المصاريف', col: colors.badInk }].map((x) => (
                    <View key={x.l} style={{ flex: 1, alignItems: 'center' }}>
                      <Text style={{ fontSize: 13, color: colors.inkSoft }}>{x.l}</Text>
                      <Amount value={x.v} currency={c} size={17} color={x.col} />
                    </View>
                  ))}
                </View>
                <View style={{ alignItems: 'center', paddingTop: 6, gap: 2 }}>
                  <Text style={{ fontSize: 13, color: colors.inkSoft }}>{t.profit >= 0 ? 'الربح' : 'الخسارة'}</Text>
                  <Amount value={Math.abs(t.profit)} currency={c} size={26} weight="800" color={t.profit >= 0 ? colors.goodInk : colors.badInk} />
                </View>
              </Card>
            );
          })}
          {!scope && sum && Object.keys(sum.byPlace).length > 1 ? (
            <Card>
              <H2>الربح حسب المكان</H2>
              {Object.entries(sum.byPlace).map(([key, byCur]) => (
                <Row key={key} style={{ justifyContent: 'space-between' }}>
                  <P>{placeName(key)}</P>
                  <View style={{ alignItems: 'flex-end' }}>
                    {(Object.keys(byCur) as Currency[]).map((c) => (
                      <Amount key={c} value={Math.abs(byCur[c]!.profit)} currency={c} sign={byCur[c]!.profit < 0 ? '−' : undefined} color={byCur[c]!.profit >= 0 ? colors.goodInk : colors.badInk} />
                    ))}
                  </View>
                </Row>
              ))}
            </Card>
          ) : null}
          {currencies.map((c) => {
            const cats = Object.entries(sum!.byCategory[c] ?? {}).filter(([, v]) => v < 0).sort((a, b) => a[1] - b[1]);
            const total = cats.reduce((s, [, v]) => s - v, 0);
            return cats.length > 1 ? (
              <Card key={`cats-${c}`}>
                <H2>أين ذهبت المصاريف ({CURRENCIES.find((x) => x.code === c)?.label ?? c})</H2>
                {cats.map(([cat, v]) => (
                  <View key={cat} style={{ gap: 3 }}>
                    <Row style={{ justifyContent: 'space-between' }}><P small>{CATEGORY_LABEL[cat]}</P><P small>{Math.round((-v / total) * 100)}٪</P></Row>
                    <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.greenTint }}>
                      <View style={{ height: 6, borderRadius: 3, width: `${Math.max(2, (-v / total) * 100)}%`, backgroundColor: colors.wheat }} />
                    </View>
                  </View>
                ))}
              </Card>
            ) : null;
          })}
        </>
        <>
          <H2>السجل</H2>
          {data && !data.entries.length ? <Empty text="لا مصاريف ولا مبيعات في هذه الفترة." /> : null}
          {(data?.entries ?? []).map((e) => (
            <Card key={e.id}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontWeight: '700', color: colors.ink }}>{CATEGORY_LABEL[e.category]}{e.note ? ` · ${e.note}` : ''}</Text>
                  <P small muted>{e.occurred_on} · {placeName(placeKey(e))}{unitPrice(e) ? ` · ${unitPrice(e)}` : ''}</P>
                </View>
                <Amount value={e.amount} currency={e.currency} weight="800" sign={e.kind === 'cost' ? '−' : '+'} color={e.kind === 'cost' ? colors.badInk : colors.goodInk} />
              </Row>
              <Row>
                <Button title="تعديل" variant="ghost" onPress={() => router.push({ pathname: '/money/new', params: { id: e.id } })} />
                <Button title="حذف" variant="ghost" onPress={() => remove(e)} />
              </Row>
            </Card>
          ))}
        </>
      </Columns>
    </Screen>
  );
}
