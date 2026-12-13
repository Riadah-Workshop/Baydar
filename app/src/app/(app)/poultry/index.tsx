import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { Icon3D } from '../../../components/Icon3D';
import { Badge, Banner, Button, Card, Columns, Empty, H1, H2, Loading, P, Row, Screen } from '../../../components/ui';
import { HATCH_STAGES, SYSTEM_LABEL, daysSince, houseKpi } from '../../../content/poultry';
import { api } from '../../../lib/api';
import { colors } from '../../../lib/theme';
import { useLoad } from '../../../lib/useLoad';

const fmt = (n: number) => Math.round(n).toLocaleString('ar');

export default function Poultry() {
  const { data, loading, error } = useLoad(async () => {
    const [houses, batches] = await Promise.all([api.listHouses(), api.listHatchBatches()]);
    const logs = await Promise.all(houses.map((h) => api.listPoultryLogs(h.id, 120)));
    return { houses: houses.map((h, i) => ({ h, k: houseKpi(h, logs[i]) })), batches };
  });

  const eggsWeek = (data?.houses ?? []).reduce((s, x) => s + x.k.eggsWeek, 0);
  const alive = (data?.houses ?? []).reduce((s, x) => s + x.k.alive, 0);

  return (
    <Screen>
      <H1>مدجنتي</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      {loading && !data ? <Loading /> : null}

      {data?.houses.length ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[
            { v: fmt(alive), t: 'طير حي' },
            { v: fmt(eggsWeek / 30), t: 'طبق هذا الأسبوع' },
            { v: String(data.batches.filter((b) => b.status === 'incubating').length), t: 'دفعة في الحاضنة' },
          ].map((x) => (
            <View key={x.t} style={{ flex: 1, backgroundColor: colors.white, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 10, alignItems: 'center' }}>
              <Text style={{ fontSize: 22, fontWeight: '800', color: colors.green }}>{x.v}</Text>
              <Text style={{ fontSize: 12, color: colors.inkSoft }}>{x.t}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Columns flex={[1, 1]}>
      <>
      <H2>العنابر</H2>
      {data && !data.houses.length ? <Empty text="لا عنابر بعد. أضف عنبرك الأول، أو صمّم عنبراً جديداً." /> : null}
      {data?.houses.map(({ h, k }) => {
        const gap = k.hd != null && k.week >= 22 ? k.std - k.hd : 0;
        return (
          <Card key={h.id} onPress={() => router.push(`/poultry/${h.id}`)} accessibilityLabel={h.name}>
            <Row>
              <Icon3D name="chicken" size={44} />
              <View style={{ flex: 1, gap: 2 }}>
                <H2>{h.name}</H2>
                <P small>{h.purpose === 'breeders' ? 'أمهات (بيض تفقيس)' : 'بياض مائدة'} · {SYSTEM_LABEL[h.system]} · عمر {k.week} أسبوعاً</P>
                <P small muted>{fmt(k.alive)} طير{k.hd != null ? ` · إنتاج ${k.hd.toFixed(1)}% (المعيار ${k.std.toFixed(0)}%)` : ''}</P>
              </View>
              {k.hd == null ? <Badge label="بلا سجل" /> : gap > 5 ? <Badge tone="warn" label="أقل من المعيار" /> : <Badge tone="good" label="جيد" />}
            </Row>
          </Card>
        );
      })}
      <Button title="أضف عنبراً" onPress={() => router.push('/poultry/new')} />
      <Button title="صمّم مدجنة جديدة" variant="secondary" onPress={() => router.push('/poultry/design')} />

      </>
      <>
      <H2>الفقاسة</H2>
      {data && !data.batches.length ? <Empty text="لا دفعات تفقيس بعد." /> : null}
      {data?.batches.map((b) => {
        const day = daysSince(b.set_on);
        const next = HATCH_STAGES.find((s) => s.day >= day);
        return (
          <Card key={b.id} onPress={() => router.push(`/poultry/batch/${b.id}`)} accessibilityLabel={b.name}>
            <Row>
              <View style={{ flex: 1, gap: 2 }}>
                <H2>{b.name}</H2>
                <P small>{fmt(b.eggs_set)} بيضة · {b.status === 'done' ? 'انتهت' : `اليوم ${day} من 21`}</P>
                {b.status === 'incubating' && next ? <P small muted>التالي: {next.title}{next.day > day ? ` بعد ${next.day - day} يوم` : ' اليوم'}</P> : null}
              </View>
              {b.status === 'done'
                ? <Badge tone="good" label={b.hatched != null ? `فقس ${fmt(b.hatched)}` : 'منتهية'} />
                : <Badge tone={next && next.day === day ? 'warn' : 'neutral'} label={next && next.day === day ? 'مهمة اليوم' : 'في الحاضنة'} />}
            </Row>
            {b.status === 'incubating' ? (
              <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden', marginTop: 6 }}>
                <View style={{ width: `${Math.min(100, (day / 21) * 100)}%`, height: 8, backgroundColor: colors.wheat }} />
              </View>
            ) : null}
          </Card>
        );
      })}
      <Button title="دفعة تفقيس جديدة" variant="secondary" onPress={() => router.push('/poultry/batch/new')} />
      </>
      </Columns>
      <Button title="اطلب طبيباً بيطرياً" variant="ghost" onPress={() => router.push({ pathname: '/requests/new', params: { kind: 'vet' } })} />
    </Screen>
  );
}
