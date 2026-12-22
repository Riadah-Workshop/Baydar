import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Banner, Button, Card, Chip, Explain, Field, H1, H2, Loading, P, Screen } from '../../../components/ui';
import { FORMS, TYPES, itemsOfType, type CropType, type Form } from '../../../content/catalog';
import { currencyOf } from '../../../content/places';
import { api } from '../../../lib/api';
import type { PriceInput, PriceItem } from '../../../lib/api/types';
import { useAuth } from '../../../lib/auth';
import { CURRENCIES } from '../../../lib/money';
import { colors } from '../../../lib/theme';
import { errorText, useLoad } from '../../../lib/useLoad';

type Row = { on: boolean; price: string; unit: string };
const key = (code: string, form: Form) => `${code}|${form}`;
const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
const toNumber = (t: string) => Number(t.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[,،\s]/g, ''));

/** The seller's price list for one type of planting: tick what you sell, give each a price. Nothing typed by hand. */
export default function Prices() {
  const params = useLocalSearchParams<{ type?: string }>();
  const [type, setType] = useState<CropType>((TYPES.find((t) => t.id === params.type)?.id ?? 'cereal'));
  const { data: mine, loading, reload } = useLoad(() => api.listMyPrices());
  return (
    <Screen>
      <Button title="→ متجري" variant="ghost" onPress={() => router.back()} />
      <H1>ما أبيعه وأسعاره</H1>
      <View style={wrap}>{TYPES.map((x) => <Chip key={x.id} label={`${x.emoji} ${x.name}`} selected={type === x.id} onPress={() => setType(x.id)} />)}</View>
      {loading && !mine ? <Loading /> : null}
      {/* a new list for each type, started from what the seller already listed */}
      {mine ? <PriceList key={type} type={type} mine={mine} reload={reload} /> : null}
    </Screen>
  );
}

function PriceList({ type, mine, reload }: { type: CropType; mine: PriceItem[]; reload: () => Promise<unknown> | void }) {
  const { profile } = useAuth();
  const currency = currencyOf(profile?.country);
  const [rows, setRows] = useState<Record<string, Row>>(() => {
    const start: Record<string, Row> = {};
    for (const p of mine.filter((x) => x.crop_type === type)) {
      start[key(p.item_code, p.form)] = { on: true, price: p.price != null ? String(p.price) : '', unit: p.unit ?? FORMS[p.form].unit };
    }
    return start;
  });
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const items = useMemo(() => itemsOfType(type).filter((i) => !q.trim() || i.name.includes(q.trim())), [type, q]);
  const ticked = Object.values(rows).filter((r) => r.on).length;
  const set = (code: string, form: Form, patch: Partial<Row>) => setRows((r) => {
    const cur = r[key(code, form)] ?? { on: false, price: '', unit: FORMS[form].unit };
    return { ...r, [key(code, form)]: { ...cur, ...patch } };
  });

  const save = async () => {
    setMsg(null);
    const out: PriceInput[] = [];
    for (const item of itemsOfType(type)) {
      for (const form of item.forms) {
        const r = rows[key(item.code, form)];
        if (!r?.on) continue;
        const price = r.price.trim() ? toNumber(r.price) : null;
        if (price != null && (!Number.isFinite(price) || price < 0)) { setMsg({ t: `سعر ${item.name} (${FORMS[form].name}) غير صحيح.`, ok: false }); return; }
        out.push({ item_code: item.code, crop_type: type, form, name: item.name, price, unit: r.unit, currency });
      }
    }
    setBusy(true);
    try {
      await api.savePrices(type, out);
      await reload();
      setMsg({ t: out.length ? `حُفظ ${out.length} سعر.` : 'لم يبقَ شيء من هذا النوع في متجرك.', ok: true });
    } catch (e) {
      setMsg({ t: errorText(e), ok: false });
    } finally {
      setBusy(false);
    }
  };

  const t = TYPES.find((x) => x.id === type)!;
  return (
    <>
      <Explain title="كيف أضيف أسعاري؟">
        {'اختر نوع الزرع، ثم علّم ما تبيعه من كل صنف: بذور أو أشتال أو أبصال أو غراس، واكتب السعر واختر الوحدة.'}
        {`الأسعار بعملة بلدك: ${CURRENCIES.find((c) => c.code === currency)?.label ?? currency}. اترك السعر فارغاً ليظهر «السعر عند الطلب».`}
        {'غيّر السعر متى شئت واحفظ. ما تزيل علامته يختفي من متجرك.'}
      </Explain>
      <Field label={`ابحث في ${t.name}`} value={q} onChangeText={setQ} placeholder={t.examples} />
      {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}
      {items.map((item) => (
        <Card key={item.code}>
          <H2>{item.name}</H2>
          <P small muted>⏱ {item.cycle}</P>
          {item.forms.map((form) => {
            const r = rows[key(item.code, form)];
            return (
              <View key={form} style={{ gap: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.line }}>
                <Chip label={`${r?.on ? '✓ ' : ''}${FORMS[form].name}`} selected={!!r?.on} onPress={() => set(item.code, form, { on: !r?.on })} />
                {r?.on ? (
                  <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ color: colors.inkSoft }}>السعر</Text>
                      <TextInput
                        accessibilityLabel={`سعر ${item.name} ${FORMS[form].name}`}
                        value={r.price} onChangeText={(v) => set(item.code, form, { price: v })}
                        keyboardType="decimal-pad" placeholder="عند الطلب" placeholderTextColor="#8A938C"
                        style={{ flex: 1, minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 12, backgroundColor: colors.white, color: colors.ink, textAlign: 'left', writingDirection: 'ltr' }}
                      />
                    </View>
                    <View style={wrap}>{FORMS[form].units.map((u) => <Chip key={u} label={`/ ${u}`} selected={r.unit === u} onPress={() => set(item.code, form, { unit: u })} />)}</View>
                  </>
                ) : null}
              </View>
            );
          })}
        </Card>
      ))}
      <Button title={ticked ? `احفظ (${ticked})` : 'احفظ'} onPress={save} loading={busy} />
    </>
  );
}
