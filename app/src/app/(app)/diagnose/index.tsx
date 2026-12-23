import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { AiConsentCard } from '../../../components/AiConsent';
import { Banner, Button, Card, Chip, Columns, Explain, Field, H1, H2, P, Row, Screen } from '../../../components/ui';
import { ANIMAL_LABELS, PHOTO_TIPS, PLANT_LABELS, POULTRY_LABELS, SUBJECT_LABEL } from '../../../content/diagnosis';
import { api, type Diagnosis, type DiagnosisSubject } from '../../../lib/api';
import { useAiConsent } from '../../../lib/aiConsent';
import { useAuth } from '../../../lib/auth';
import { getPhoto, type Photo } from '../../../lib/photo';
import { errorText, useLoad } from '../../../lib/useLoad';
import { setLastDiagnosis } from '../../../lib/diagnosisCache';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
const SUBJECTS: DiagnosisSubject[] = ['plant', 'animal', 'poultry'];

export default function Diagnose() {
  const { profile, userId } = useAuth();
  const consent = useAiConsent(userId);
  // The trial build sends nothing anywhere, so it has nothing to ask permission for.
  const askConsent = api.mode !== 'demo' && consent.state !== 'yes';
  const params = useLocalSearchParams<{ subject?: DiagnosisSubject; label?: string; land?: string; animal?: string; house?: string }>();
  const first: DiagnosisSubject = params.subject && SUBJECTS.includes(params.subject) ? params.subject
    : profile?.farms ? 'plant' : profile?.keeps_poultry ? 'poultry' : 'animal';
  const [subject, setSubject] = useState<DiagnosisSubject>(first);
  const [label, setLabel] = useState(typeof params.label === 'string' ? params.label : '');
  const [note, setNote] = useState('');
  const [landId, setLandId] = useState<string | null>(typeof params.land === 'string' ? params.land : null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { data } = useLoad(async () => {
    const [history, left, lands] = await Promise.all([
      api.listDiagnoses().catch(() => [] as Diagnosis[]), api.diagnosisQuota().catch(() => null),
      profile?.farms ? api.listLands().catch(() => []) : Promise.resolve([]),
    ]);
    return { history, left, lands };
  });
  const labels = subject === 'plant' ? PLANT_LABELS : subject === 'animal' ? ANIMAL_LABELS : POULTRY_LABELS;

  const pick = async (from: 'camera' | 'library') => {
    setError(null);
    try { const p = await getPhoto(from); if (p) setPhoto(p); }
    catch { setError(from === 'camera' ? 'اسمح لبيدر باستخدام الكاميرا من إعدادات الهاتف، أو اختر صورة من المعرض.' : 'تعذّر فتح الصورة. جرّب صورة أخرى.'); }
  };
  const send = async () => {
    if (!photo) { setError('صوّر المشكلة أولاً.'); return; }
    setBusy(true); setError(null);
    try {
      const d = await api.diagnose({
        subject, label: label.trim() || null, note: note.trim() || null, image: photo.base64, uri: photo.uri,
        land_id: subject === 'plant' ? landId : null, animal_id: typeof params.animal === 'string' ? params.animal : null,
        house_id: typeof params.house === 'string' ? params.house : null,
      });
      setLastDiagnosis(d);
      setPhoto(null); setNote('');
      router.push(`/diagnose/${d.id}`);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };

  return (
    <Screen>
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>صوّر المشكلة</H1>
      <Explain title="ماذا يفعل التشخيص بالصورة؟"><P small>صوّر النبتة أو الحيوان أو الطير المريض، فيقترح بيدر الأسباب المحتملة وما تفعله أولاً.</P></Explain>
      {api.mode === 'demo' ? <Banner tone="warn" text="في النسخة التجريبية تظهر نتيجة مثال ثابتة، لا تحليل حقيقي للصورة." /> : null}
      {error ? <Banner tone="bad" text={error} /> : null}
      <Columns flex={[3, 2]}>
        <>
          {askConsent ? (consent.state === 'no' ? <AiConsentCard kind="photo" onAgree={consent.agree} /> : null) : (
          <Card>
            <H2>ماذا تصوّر؟</H2>
            <View style={wrap}>{SUBJECTS.map((s) => <Chip key={s} label={SUBJECT_LABEL[s]} selected={subject === s} onPress={() => { setSubject(s); setLabel(''); }} />)}</View>
            <View style={wrap}>{labels.map((l) => <Chip key={l} label={l} selected={label === l} onPress={() => setLabel(l)} />)}</View>
            <Field label={subject === 'plant' ? 'أو اكتب المحصول' : 'أو اكتب النوع'} value={label} onChangeText={setLabel} maxLength={60} />
            {subject === 'plant' && data?.lands.length ? (
              <>
                <H2>في أي أرض؟</H2>
                <View style={wrap}>
                  <Chip label="لا أحدد" selected={!landId} onPress={() => setLandId(null)} />
                  {data.lands.map((l) => <Chip key={l.id} label={l.name} selected={landId === l.id} onPress={() => setLandId(l.id)} />)}
                </View>
                <P small muted>مع الأرض يقترح بيدر أيضاً ما تستفيده منها وكيف، ومدة كل اقتراح.</P>
              </>
            ) : null}
            {PHOTO_TIPS[subject].map((t) => <P key={t} small muted>• {t}</P>)}
            {photo ? <Image source={{ uri: photo.uri }} style={{ width: '100%', aspectRatio: photo.width / photo.height || 1.33, borderRadius: 12 }} accessibilityLabel="الصورة المختارة" /> : null}
            <View style={wrap}>
              {Platform.OS !== 'web' ? <Button title={photo ? 'صورة أخرى' : 'صوّر الآن'} variant={photo ? 'secondary' : 'primary'} onPress={() => pick('camera')} /> : null}
              <Button title={Platform.OS === 'web' ? (photo ? 'اختر صورة أخرى' : 'اختر صورة') : 'من المعرض'} variant="secondary" onPress={() => pick('library')} />
            </View>
            <Field label="ماذا لاحظت؟ (اختياري)" value={note} onChangeText={setNote} maxLength={500} multiline
              placeholder={subject === 'plant' ? 'مثال: بقع بنية بدأت قبل أسبوع بعد المطر' : subject === 'animal' ? 'مثال: لا تأكل منذ يومين وحرارتها مرتفعة' : 'مثال: نفق 12 طيراً اليوم، وقلّ البيض'} />
            <Button title="شخّص الصورة" onPress={send} loading={busy} disabled={!photo} />
            {data?.left != null ? <P small muted>بقي لك اليوم {data.left} صور.</P> : null}
            <Explain title="عن دقة التشخيص وخصوصية الصورة"><P small>التشخيص بالصورة اقتراح وليس فحصاً. تُرسل الصورة إلى نموذج الذكاء الاصطناعي Claude (Anthropic) ليكتب التشخيص، دون اسمك أو رقمك أو بريدك، ولا يراها مستخدم آخر.</P></Explain>
          </Card>
          )}
        </>
        <>
          <H2>تشخيصاتي السابقة</H2>
          {data && !data.history.length ? <P muted>لا تشخيصات بعد.</P> : null}
          {(data?.history ?? []).map((d) => (
            <Card key={d.id} onPress={() => { setLastDiagnosis(d); router.push(`/diagnose/${d.id}`); }}>
              <Row>
                {d.photo_url ? <Image source={{ uri: d.photo_url }} style={{ width: 56, height: 56, borderRadius: 10 }} /> : null}
                <View style={{ flex: 1, gap: 2 }}>
                  <P>{d.result.causes[0]?.name ?? 'لم تتضح الصورة'}</P>
                  <P small muted>{SUBJECT_LABEL[d.subject]}{d.label ? ` · ${d.label}` : ''} · {d.created_at.slice(0, 10)}</P>
                </View>
              </Row>
            </Card>
          ))}
        </>
      </Columns>
    </Screen>
  );
}
