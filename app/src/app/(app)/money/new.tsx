import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Chip, Field, H1, H2, Loading, P, Screen } from '../../../components/ui';
import { api, type Currency, type MoneyEntry, type MoneyKind, type MoneyScope, type MoneyUnit } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { CATEGORY_LABEL, SCOPE_LABEL, currenciesFor, UNIT_LABEL, categoriesFor, fmtMoney } from '../../../lib/money';
import { parseNumber, toLatinDigits } from '../../../lib/phone';
import { currencyOf } from '../../../content/places';
import { errorText, useLoad } from '../../../lib/useLoad';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
const num = parseNumber;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const SUGGESTED_UNITS: Record<string, MoneyUnit[]> = {
  seed: ['kg', 'bag'], fertilizer: ['bag', 'kg', 'ton'], feed: ['kg', 'ton', 'bag'], labour: ['day', 'hour', 'head'], fuel: ['litre'],
  rent: ['dunam'], stock: ['head'], crop: ['kg', 'ton'], milk: ['litre', 'kg'], eggs: ['tray', 'egg'], hatching_eggs: ['tray', 'egg'],
  chicks: ['head'], animal_sale: ['head', 'kg'], bird_sale: ['head', 'kg'], irrigation: ['litre', 'hour'],
};

/** New cost or sale, or `?id=` to edit one. */
export default function MoneyFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, loading } = useLoad(async () => (id ? (await api.listMoney()).find((e) => e.id === id) ?? null : null), [id]);
  if (id && loading && !data) return <Screen><Loading /></Screen>;
  if (id && !data) return <Screen><Banner tone="bad" text="السطر غير موجود." /></Screen>;
  return <MoneyForm initial={data ?? undefined} />;
}

function MoneyForm({ initial }: { initial?: MoneyEntry }) {
  const { profile } = useAuth();
  const params = useLocalSearchParams<{ kind?: MoneyKind; scope?: MoneyScope; target?: string }>();
  const scopes: MoneyScope[] = [
    ...(profile?.farms ? (['land'] as const) : []), ...(profile?.raises_livestock ? (['herd'] as const) : []),
    ...(profile?.keeps_poultry ? (['poultry'] as const) : []), 'farm',
  ];
  if (initial && !scopes.includes(initial.scope)) scopes.push(initial.scope);
  const [kind, setKind] = useState<MoneyKind>(initial?.kind ?? (params.kind === 'income' ? 'income' : 'cost'));
  const [scope, setScope] = useState<MoneyScope>(initial?.scope ?? (params.scope && scopes.includes(params.scope) ? params.scope : scopes[0]));
  const [target, setTarget] = useState<string | null>(initial ? initial.land_id ?? initial.house_id : typeof params.target === 'string' ? params.target : null);
  const [category, setCategory] = useState<string | null>(initial?.category ?? null);
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const own = currencyOf(profile?.country);
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? own);
  const [moreCurrencies, setMoreCurrencies] = useState(!!initial && initial.currency !== own && initial.currency !== 'USD');
  const [qty, setQty] = useState(initial?.quantity != null ? String(initial.quantity) : '');
  const [unit, setUnit] = useState<MoneyUnit | null>(initial?.unit ?? null);
  const [when, setWhen] = useState<'today' | 'yesterday' | 'other'>(initial ? 'other' : 'today');
  const [date, setDate] = useState(initial?.occurred_on ?? iso(new Date()));
  const [note, setNote] = useState(initial?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data } = useLoad(async () => ({
    lands: profile?.farms ? await api.listLands() : [],
    houses: profile?.keeps_poultry ? await api.listHouses() : [],
  }), [profile?.id]);
  const targets = scope === 'land' ? (data?.lands ?? []).map((l) => ({ id: l.id, name: l.name }))
    : scope === 'poultry' ? (data?.houses ?? []).map((h) => ({ id: h.id, name: h.name })) : [];
  const cats = categoriesFor(kind, scope);
  const units = category ? SUGGESTED_UNITS[category] ?? [] : [];

  const pickScope = (s: MoneyScope) => { setScope(s); setTarget(null); setCategory(null); setUnit(null); };
  const pickKind = (k: MoneyKind) => { setKind(k); setCategory(null); setUnit(null); };

  const save = async () => {
    setError(null);
    const a = num(amount), q = qty ? num(qty) : null;
    const day = when === 'today' ? iso(new Date()) : when === 'yesterday' ? iso(new Date(Date.now() - 864e5)) : toLatinDigits(date.trim());
    if (!category) { setError(kind === 'cost' ? 'اختر نوع المصروف.' : 'اختر ماذا بعت.'); return; }
    if (!a || a <= 0) { setError('اكتب المبلغ بالأرقام.'); return; }
    if (scope === 'land' && !target) { setError('اختر الأرض.'); return; }
    if (qty && (!q || q <= 0)) { setError('الكمية رقم أكبر من صفر، أو اتركها فارغة.'); return; }
    if (q && !unit) { setError('اختر وحدة الكمية.'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) { setError('اكتب التاريخ هكذا: 2026-12-14'); return; }
    setBusy(true);
    try {
      const fields = {
        kind, amount: a, currency, category, scope,
        land_id: scope === 'land' ? target : null, house_id: scope === 'poultry' ? target : null,
        animal_id: scope === 'herd' && initial?.scope === 'herd' ? initial.animal_id : null,
        quantity: q, unit: q ? unit : null, occurred_on: day, note: note.trim() || null,
      };
      if (initial) await api.updateMoney(initial.id, fields);
      else await api.addMoney(fields);
      router.back();
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };

  const ordered = currenciesFor(own);
  const shownCurrencies = moreCurrencies ? ordered : ordered.slice(0, 2);
  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>{initial ? (kind === 'cost' ? 'تعديل مصروف' : 'تعديل بيع') : kind === 'cost' ? 'مصروف جديد' : 'بيع جديد'}</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      <View style={wrap}>
        <Chip label="مصروف" selected={kind === 'cost'} onPress={() => pickKind('cost')} />
        <Chip label="بيع أو دخل" selected={kind === 'income'} onPress={() => pickKind('income')} />
      </View>

      <H2>على ماذا؟</H2>
      <View style={wrap}>{scopes.map((s) => <Chip key={s} label={SCOPE_LABEL[s]} selected={scope === s} onPress={() => pickScope(s)} />)}</View>
      {targets.length ? (
        <View style={wrap}>
          {scope === 'poultry' ? <Chip label="كل المدجنة" selected={!target} onPress={() => setTarget(null)} /> : null}
          {targets.map((t) => <Chip key={t.id} label={t.name} selected={target === t.id} onPress={() => setTarget(t.id)} />)}
        </View>
      ) : null}

      <H2>{kind === 'cost' ? 'نوع المصروف' : 'ماذا بعت؟'}</H2>
      <View style={wrap}>{cats.map((c) => <Chip key={c} label={CATEGORY_LABEL[c]} selected={category === c} onPress={() => { setCategory(c); setUnit(SUGGESTED_UNITS[c]?.[0] ?? null); }} />)}</View>

      <Field label="المبلغ" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="مثال: 250000"
        hint={num(amount) ? fmtMoney(num(amount)!, currency) : undefined} />
      <View style={wrap}>
        {shownCurrencies.map((c) => <Chip key={c.code} label={c.label} selected={currency === c.code} onPress={() => setCurrency(c.code)} />)}
        {!moreCurrencies ? <Chip label="عملة أخرى" onPress={() => setMoreCurrencies(true)} /> : null}
      </View>

      {units.length ? (
        <>
          <Field label="الكمية (اختياري)" value={qty} onChangeText={setQty} keyboardType="decimal-pad" hint="لتعرف سعر الوحدة وتقارنه بين المواسم." />
          <View style={wrap}>{units.map((u) => <Chip key={u} label={UNIT_LABEL[u]} selected={unit === u} onPress={() => setUnit(u)} />)}</View>
        </>
      ) : null}

      <H2>متى؟</H2>
      <View style={wrap}>
        <Chip label="اليوم" selected={when === 'today'} onPress={() => setWhen('today')} />
        <Chip label="أمس" selected={when === 'yesterday'} onPress={() => setWhen('yesterday')} />
        <Chip label="تاريخ آخر" selected={when === 'other'} onPress={() => setWhen('other')} />
      </View>
      {when === 'other' ? <Field label="التاريخ" value={date} onChangeText={setDate} placeholder="2026-12-14" textAlign="left" /> : null}

      <Field label="ملاحظة (اختياري)" value={note} onChangeText={setNote} maxLength={300} placeholder={kind === 'cost' ? 'مثال: سماد يوريا من التعاونية' : 'مثال: بيع للتاجر أبو أحمد'} />
      <P small muted>لا يرى هذه الأرقام أحد غيرك.</P>
      <Button title={initial ? 'احفظ التعديلات' : 'احفظ'} onPress={save} loading={busy} />
    </Screen>
  );
}
