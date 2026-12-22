import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Image, Text, View } from 'react-native';
import { Banner, Button, Card, Columns, H1, H2, Loading, P, Screen } from '../../../components/ui';
import { SUBJECT_LABEL } from '../../../content/diagnosis';
import { api } from '../../../lib/api';
import { confirmAsync } from '../../../lib/confirm';
import { lastDiagnosis } from '../../../lib/diagnosisCache';
import { colors } from '../../../lib/theme';
import { useLoad } from '../../../lib/useLoad';

export default function DiagnosisResult() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: loaded, loading } = useLoad(async () => lastDiagnosis(id) ?? (await api.listDiagnoses()).find((d) => d.id === id) ?? null, [id]);
  const d = lastDiagnosis(id) ?? loaded;
  if (!d && loading) return <Screen><Loading /></Screen>;
  if (!d) return <Screen><Banner tone="bad" text="التشخيص غير موجود." /></Screen>;
  const r = d.result;
  const expert = r.expert ?? (d.subject === 'plant' ? 'agronomist' : 'vet');
  const ask = () => router.push({
    pathname: '/requests/new',
    params: {
      kind: expert, urgent: r.urgent ? '1' : '0',
      description: `تشخيص بالصورة (${SUBJECT_LABEL[d.subject]}${d.label ? `، ${d.label}` : ''}): ${r.causes.map((c) => `${c.name} ${c.likelihood}٪`).join('، ') || 'غير واضح'}.${d.note ? ` ملاحظتي: ${d.note}` : ''}`.slice(0, 900),
      ...(d.animal_id ? { animal: d.animal_id } : {}), ...(d.land_id ? { land: d.land_id } : {}),
    },
  });
  const del = async () => {
    if (!(await confirmAsync('حذف التشخيص', 'ستُحذف الصورة والنتيجة.', 'احذف'))) return;
    await api.deleteDiagnosis(d.id); router.back();
  };

  return (
    <Screen>
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>النتيجة</H1>
      {r.report_to_authorities ? <Banner tone="bad" text="قد يكون مرضاً معدياً يجب الإبلاغ عنه. اعزل المصاب، ولا تلمسه بيدين عاريتين، واتصل بمديرية الزراعة (الصحة الحيوانية) أو بطبيب بيطري اليوم." /> : null}
      {r.urgent && !r.report_to_authorities ? <Banner tone="bad" text="الحالة قد تكون عاجلة: اطلب مختصاً الآن." /> : null}
      {!r.usable ? <Banner tone="warn" text={`الصورة غير واضحة. ${r.retake_tip ?? ''}`} /> : null}
      <Columns flex={[2, 3]}>
        <>
          {d.photo_url ? <Image source={{ uri: d.photo_url }} style={{ width: '100%', aspectRatio: 1.33, borderRadius: 14 }} accessibilityLabel="صورة التشخيص" /> : null}
          <P small muted>{SUBJECT_LABEL[d.subject]}{d.label ? ` · ${d.label}` : ''} · {d.created_at.slice(0, 10)}</P>
          {d.note ? <P small>ملاحظتك: {d.note}</P> : null}
        </>
        <>
          {r.summary ? <P>{r.summary}</P> : null}
          <Card>
            <H2>الأسباب المحتملة</H2>
            {r.causes.length ? r.causes.map((c) => (
              <View key={c.name} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontWeight: '700', color: colors.ink, flex: 1 }}>{c.name}</Text>
                  <Text style={{ color: colors.inkSoft }}>{c.likelihood}٪</Text>
                </View>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.greenTint }}>
                  <View style={{ height: 6, borderRadius: 3, width: `${c.likelihood}%`, backgroundColor: c.likelihood >= 60 ? colors.greenMid : colors.wheat }} />
                </View>
                {c.why ? <P small muted>{c.why}</P> : null}
              </View>
            )) : <P muted>لم يظهر سبب واضح في الصورة.</P>}
          </Card>
          {r.first_steps.length ? <Card><H2>ماذا تفعل الآن</H2>{r.first_steps.map((x) => <P key={x}>• {x}</P>)}</Card> : null}
          {r.prevent.length ? <Card><H2>لتجنّبه لاحقاً</H2>{r.prevent.map((x) => <P key={x} small>• {x}</P>)}</Card> : null}
          {r.land_uses?.length ? (
            <Card>
              <H2>{d.land_id ? 'ما تستفيده من هذه الأرض' : 'كيف تستفيد من أرضك'}</H2>
              {r.land_uses.map((u, i) => (
                <View key={u.what} style={{ gap: 2, paddingTop: i ? 8 : 0, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                  <Text style={{ fontWeight: '700', color: colors.ink }}>{i + 1}. {u.what}</Text>
                  <P small>{u.how}</P>
                  <P small muted>⏱ المدة: {u.duration}</P>
                </View>
              ))}
              {d.land_id ? <Button title="ما يناسب هذه الأرض ومدة كل صنف" variant="ghost" onPress={() => router.push(`/land/${d.land_id}`)} /> : null}
            </Card>
          ) : null}
          <Button title={expert === 'vet' ? 'اطلب طبيباً بيطرياً بهذه النتيجة' : 'اطلب مهندساً زراعياً بهذه النتيجة'} variant={r.urgent ? 'primary' : 'secondary'} onPress={ask} />
          <P small muted>هذا اقتراح من صورة، وليس تشخيصاً مؤكداً. لا تستعمل دواءً أو مبيداً إلا حسب النشرة وبعد استشارة مختص.</P>
          <Button title="حذف التشخيص" variant="ghost" onPress={del} />
        </>
      </Columns>
    </Screen>
  );
}
