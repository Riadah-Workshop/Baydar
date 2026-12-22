import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { AdviceItem, WeatherCard } from '../../../components/WeatherCard';
import { Banner, Button, Card, Columns, Confidence, Divider, Explain, Field, H1, H2, Loading, P, Row, Screen } from '../../../components/ui';
import { MoneyCard } from '../../../components/MoneyCard';
import { poultryHouseAdvice } from '../../../content/agroWeather';
import { govPoint } from '../../../content/governorates';
import { LAYER_VACCINES, SYSTEM_LABEL, VENT_LABEL, ageWeeks, designHouse, houseAdvice, houseKpi, lightingFor, standardHD } from '../../../content/poultry';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { confirmAsync } from '../../../lib/confirm';
import { parseNumber, toLatinDigits } from '../../../lib/phone';
import { colors } from '../../../lib/theme';
import { errorText, useLoad } from '../../../lib/useLoad';

const int = (s: string) => { const v = parseInt(toLatinDigits(s), 10); return Number.isFinite(v) ? v : null; };
const num = parseNumber;
const today = () => {
  const d = new Date(), p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const fmt = (n: number) => Math.round(n).toLocaleString('ar');

function Stat({ v, t, tone }: { v: string; t: string; tone?: 'warn' | 'good' }) {
  return (
    <View style={{ width: '48%', backgroundColor: colors.ground, borderRadius: 12, padding: 10, gap: 2 }}>
      <Text style={{ fontSize: 20, fontWeight: '800', color: tone === 'warn' ? colors.warnInk : colors.green }}>{v}</Text>
      <Text style={{ fontSize: 12.5, color: colors.inkSoft }}>{t}</Text>
    </View>
  );
}

export default function HouseDetail() {
  const { profile } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, loading, error, reload } = useLoad(async () => {
    const h = await api.getHouse(id!);
    return h ? { h, logs: await api.listPoultryLogs(h.id, 120) } : null;
  }, [id]);
  useFocusEffect(useCallback(() => { reload(); }, [reload])); // back from editing
  const [eggs, setEggs] = useState('');
  const [broken, setBroken] = useState('');
  const [deaths, setDeaths] = useState('');
  const [feed, setFeed] = useState('');
  const [water, setWater] = useState('');
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [showVacc, setShowVacc] = useState(false);

  if (loading && !data) return <Screen><Loading /></Screen>;
  if (!data) return <Screen><Banner tone="bad" text={error ?? 'العنبر غير موجود.'} /></Screen>;
  const { h, logs } = data;
  const k = houseKpi(h, logs);
  const advice = houseAdvice(h, logs);
  const point = govPoint(h.governorate, profile?.country);
  const loggedToday = logs[0]?.log_date === today();
  const last14 = logs.slice(0, 14).reverse();
  const spec = h.length_m && h.width_m ? designHouse({ birds: h.birds_placed, system: h.system, ventilation: h.ventilation, width: h.width_m }) : null;
  const area = h.length_m && h.width_m ? h.length_m * h.width_m : null;

  const saveLog = async () => {
    setMsg(null);
    const e = int(eggs), b = int(broken || '0'), d = int(deaths || '0');
    if (e == null || e < 0) { setMsg({ t: 'اكتب عدد البيض المجموع اليوم.', ok: false }); return; }
    if (b == null || d == null || b < 0 || d < 0) { setMsg({ t: 'الأرقام غير صحيحة.', ok: false }); return; }
    if (b > e) { setMsg({ t: 'المكسور أكثر من البيض المجموع.', ok: false }); return; }
    if (e > k.alive * 1.05) { setMsg({ t: `عدد البيض أكبر من عدد الدجاج الحي (${fmt(k.alive)}). راجع الرقم.`, ok: false }); return; }
    setBusy(true);
    try {
      await api.savePoultryLog({ house_id: h.id, log_date: today(), eggs: e, broken: b, deaths: d, feed_kg: feed ? num(feed) : null, water_l: water ? num(water) : null, note: null });
      setEggs(''); setBroken(''); setDeaths(''); setFeed(''); setWater('');
      setMsg({ t: 'حُفظ سجل اليوم. التوصيات تحدّثت.', ok: true });
      await reload();
    } catch (err) { setMsg({ t: errorText(err), ok: false }); } finally { setBusy(false); }
  };
  const del = async () => {
    if (!(await confirmAsync('حذف العنبر', 'سيُحذف العنبر وكل سجلاته اليومية.', 'احذف'))) return;
    try { await api.deleteHouse(h.id); router.back(); } catch (e) { setMsg({ t: errorText(e), ok: false }); }
  };

  return (
    <Screen>
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>{h.name}</H1>
      <Button title="✎ تعديل العنبر" variant="secondary" onPress={() => router.push({ pathname: '/poultry/new', params: { id: h.id } })} />
      <P small muted>{h.purpose === 'breeders' ? 'أمهات' : 'بياض'} · {h.breed ?? 'سلالة غير محددة'} · {SYSTEM_LABEL[h.system]} · تهوية {VENT_LABEL[h.ventilation]}</P>
      {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}

      <Columns flex={[1, 1]}>
      <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
        <Stat v={`${k.week} أسبوع`} t="عمر القطيع" />
        <Stat v={fmt(k.alive)} t={`طير حي من ${fmt(h.birds_placed)}`} />
        <Stat v={k.hd != null ? `${k.hd.toFixed(1)}%` : '—'} t={`إنتاج آخر 7 أيام (المعيار ${k.std.toFixed(0)}%)`} tone={k.hd != null && k.week >= 22 && k.std - k.hd > 5 ? 'warn' : 'good'} />
        <Stat v={k.feedPerDozen != null ? `${k.feedPerDozen.toFixed(2)} كغ` : '—'} t="علف لكل 12 بيضة" />
        <Stat v={`${k.mortTotal.toFixed(1)}%`} t="النفوق منذ الإدخال" tone={k.mortTotal > 5 ? 'warn' : 'good'} />
        <Stat v={k.broken != null ? `${k.broken.toFixed(1)}%` : '—'} t="البيض المكسور" tone={k.broken != null && k.broken > 2 ? 'warn' : 'good'} />
      </View>

      {last14.length >= 3 ? (
        <Card>
          <H2>الإنتاج اليومي مقابل المعيار</H2>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 110 }} accessibilityLabel="رسم الإنتاج اليومي لآخر أسبوعين">
            {last14.map((l) => {
              const deathsBefore = logs.filter((x) => x.log_date <= l.log_date).reduce((s, x) => s + x.deaths, 0);
              const hd = (l.eggs / Math.max(1, h.birds_placed - deathsBefore)) * 100;
              const std = standardHD(ageWeeks(h, Date.parse(l.log_date + 'T12:00:00')));
              return (
                <View key={l.id} style={{ flex: 1, height: 100, justifyContent: 'flex-end' }}>
                  <View style={{ position: 'absolute', left: 0, right: 0, bottom: `${std}%`, height: 2, backgroundColor: colors.ink }} />
                  <View style={{ height: `${Math.min(100, hd)}%`, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: hd < std - 5 ? colors.wheat : colors.greenMid }} />
                </View>
              );
            })}
          </View>
          <Explain title="كيف أقرأ الرسم؟"><P small>الأعمدة: نسبة الإنتاج كل يوم. الخط الأسود: معيار السلالة لعمرها. الأصفر أقل من المعيار بأكثر من 5 نقاط.</P></Explain>
        </Card>
      ) : null}

      <Card>
        <H2>{loggedToday ? 'سجل اليوم محفوظ: يمكنك تعديله' : 'سجل اليوم'}</H2>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="البيض المجموع" value={eggs} onChangeText={setEggs} keyboardType="number-pad" /></View>
          <View style={{ flex: 1 }}><Field label="منه مكسور" value={broken} onChangeText={setBroken} keyboardType="number-pad" /></View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="النافق" value={deaths} onChangeText={setDeaths} keyboardType="number-pad" /></View>
          <View style={{ flex: 1 }}><Field label="العلف (كغ)" value={feed} onChangeText={setFeed} keyboardType="decimal-pad" /></View>
        </View>
        <Field label="الماء (لتر، من العداد)" value={water} onChangeText={setWater} keyboardType="decimal-pad" hint="الماء أول ما ينقص عند المرض، فسجّله يومياً إن أمكن." />
        <Button title="احفظ سجل اليوم" onPress={saveLog} loading={busy} />
      </Card>

      </>
      <>
      <H2>توصيات من سجلاتك</H2>
      {advice.map((a) => <AdviceItem key={a.id} a={a} />)}

      {point ? (
        <WeatherCard lat={point.lat} lon={point.lon} title="الطقس وأثره على العنبر" place={`مركز محافظة ${h.governorate}`} advise={poultryHouseAdvice} />
      ) : null}

      <Card>
        <H2>برنامج الإضاءة لعمر {k.week} أسبوعاً</H2>
        <P small>{lightingFor(k.week)}</P>
        <Divider />
        <Button title={showVacc ? 'إخفاء برنامج التحصين' : 'برنامج التحصين المعتاد للبياض'} variant="ghost" onPress={() => setShowVacc(!showVacc)} />
        {showVacc ? (
          <View style={{ gap: 6 }}>
            {LAYER_VACCINES.map((v) => (
              <Row key={v.age}><View style={{ width: 120 }}><P small muted>{v.age}</P></View><View style={{ flex: 1 }}><P small>{v.name}</P></View></Row>
            ))}
            <P small muted>البرنامج الفعلي يضعه الطبيب البيطري حسب الأمراض المنتشرة في منطقتك وتعليمات وزارة الزراعة.</P>
          </View>
        ) : null}
        <Confidence value={75} source="أدلة Hy-Line وLohmann؛ FAO" />
      </Card>

      {spec && area ? (
        <Card>
          <H2>فحص تصميم العنبر</H2>
          <P small>المساحة {fmt(area)} م². الموصى به لـ {fmt(h.birds_placed)} طير بهذا النظام: نحو {fmt(spec.areaM2)} م².</P>
          {area < spec.areaM2 * 0.9 ? <Banner text="العنبر مزدحم: الكثافة العالية ترفع الحرارة والأمونيا والنفوق وتخفض الإنتاج." /> : <Banner tone="good" text="المساحة كافية لعدد الطيور." />}
          <P small>الحلمات المطلوبة: {fmt(spec.nipples)} · المعالف: {fmt(spec.feederM)} م{spec.fans ? ` · المراوح (1.27 م): ${spec.fans}` : ''}</P>
        </Card>
      ) : null}

      </>
      </Columns>
      <Button title="صوّر طيراً مريضاً" variant="secondary" onPress={() => router.push({ pathname: '/diagnose', params: { subject: 'poultry', house: id } })} />
      <MoneyCard scope="poultry" targetId={id} title="حسابات هذا العنبر هذا الموسم" />
      <Button title="اطلب طبيباً بيطرياً لهذا العنبر" variant="secondary" onPress={() => router.push({ pathname: '/requests/new', params: { kind: 'vet' } })} />
      <Button title="حذف العنبر" variant="danger" onPress={del} />
    </Screen>
  );
}
