import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { AdviceItem } from '../../../../components/WeatherCard';
import { Banner, Button, Card, Confidence, Explain, Field, H1, H2, Loading, P, Screen } from '../../../../components/ui';
import { HATCH_STAGES, INCUBATION, addDays, daysSince, hatchAdvice } from '../../../../content/poultry';
import { api } from '../../../../lib/api';
import { confirmAsync } from '../../../../lib/confirm';
import { toLatinDigits } from '../../../../lib/phone';
import { colors } from '../../../../lib/theme';
import { errorText, useLoad } from '../../../../lib/useLoad';

const fmt = (n: number) => Math.round(n).toLocaleString('ar');

export default function BatchDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: b, loading, error, reload } = useLoad(() => api.getHatchBatch(id!), [id]);
  useFocusEffect(useCallback(() => { reload(); }, [reload])); // back from editing
  const [infertile, setInfertile] = useState('');
  const [hatched, setHatched] = useState('');
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading && !b) return <Screen><Loading /></Screen>;
  if (!b) return <Screen><Banner tone="bad" text={error ?? 'الدفعة غير موجودة.'} /></Screen>;
  const day = daysSince(b.set_on);

  const save = async (patch: Parameters<typeof api.updateHatchBatch>[1], ok: string) => {
    setBusy(true); setMsg(null);
    try { await api.updateHatchBatch(b.id, patch); setMsg({ t: ok, ok: true }); setInfertile(''); setHatched(''); await reload(); }
    catch (e) { setMsg({ t: errorText(e), ok: false }); } finally { setBusy(false); }
  };
  const n = (s: string) => { const v = parseInt(toLatinDigits(s), 10); return Number.isFinite(v) && v >= 0 ? v : null; };
  const del = async () => {
    if (!(await confirmAsync('حذف الدفعة', 'سيُحذف سجل هذه الدفعة.', 'احذف'))) return;
    try { await api.deleteHatchBatch(b.id); router.back(); } catch (e) { setMsg({ t: errorText(e), ok: false }); }
  };

  return (
    <Screen>
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>{b.name}</H1>
      <Button title="✎ تعديل الدفعة" variant="secondary" onPress={() => router.push({ pathname: '/poultry/batch/new', params: { id: b.id } })} />
      <P small muted>{fmt(b.eggs_set)} بيضة · وُضعت {b.set_on} · {b.status === 'done' ? 'انتهت' : `اليوم ${day} من 21`}</P>
      {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}

      <Card>
        <H2>مراحل الدفعة</H2>
        {HATCH_STAGES.map((s) => {
          const done = b.status === 'done' || day > s.day;
          const now = b.status !== 'done' && day === s.day;
          return (
            <View key={s.day} style={{ flexDirection: 'row', gap: 10, paddingVertical: 6 }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
                backgroundColor: now ? colors.wheat : done ? colors.greenMid : colors.line }}>
                <Text style={{ color: now || done ? '#fff' : colors.inkSoft, fontWeight: '800', fontSize: 12 }}>{s.day}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontWeight: '700', color: colors.ink }}>{s.title}{now ? ' · اليوم' : ''}</Text>
                <P small muted>{addDays(b.set_on, s.day)}</P>
                {now || (!done && s.day - day <= 2) ? <P small>{s.text}</P> : null}
              </View>
            </View>
          );
        })}
      </Card>

      {hatchAdvice(b).map((a) => <AdviceItem key={a.id} a={a} />)}

      {b.status !== 'done' ? (
        <Card>
          {b.infertile == null ? (
            <>
              <H2>نتيجة الفحص الضوئي</H2>
              <Field label="عدد البيض الصافي (غير المخصب) الذي أخرجته" value={infertile} onChangeText={setInfertile} keyboardType="number-pad" />
              <Button title="احفظ الفحص" variant="secondary" loading={busy}
                onPress={() => { const v = n(infertile); if (v == null) setMsg({ t: 'اكتب رقماً صحيحاً.', ok: false }); else save({ infertile: v }, 'حُفظ. حسبنا نسبة الخصوبة.'); }} />
            </>
          ) : <P small>الصافي: {fmt(b.infertile)} بيضة · المخصب: {fmt(b.eggs_set - b.infertile)}</P>}
          <H2>عند الفقس</H2>
          <Field label="عدد الصيصان السليمة" value={hatched} onChangeText={setHatched} keyboardType="number-pad" />
          <Button title="سجّل الفقس وأغلق الدفعة" loading={busy}
            onPress={() => { const v = n(hatched); if (v == null) setMsg({ t: 'اكتب عدد الصيصان.', ok: false }); else save({ hatched: v, status: 'done' }, 'أُغلقت الدفعة. انظر التشخيص أعلاه.'); }} />
        </Card>
      ) : null}

      <Card>
        <H2>إعدادات الحاضنة والمفقس</H2>
        <P small>الحاضنة (0–18): {INCUBATION.setterTemp}، رطوبة {INCUBATION.setterRh}.</P>
        <P small>المفقس (18–21): {INCUBATION.hatcherTemp}، رطوبة {INCUBATION.hatcherRh}.</P>
        <P small>التقليب: {INCUBATION.turning}.</P>
        <P small>{INCUBATION.storage}</P>
        <Confidence value={80} source={INCUBATION.source} />
        <Explain title="ملاحظة عن الحاضنات"><P small>اتبع دليل الشركة المصنعة لحاضنتك إن اختلف؛ أرقام الحاضنات ذات المرحلة الواحدة تختلف قليلاً.</P></Explain>
      </Card>

      <Button title="حذف الدفعة" variant="danger" onPress={del} />
    </Screen>
  );
}
