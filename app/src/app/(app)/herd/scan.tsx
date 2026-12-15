import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { animalIdFromScan } from '../../../lib/animalLink';
import { Banner, Button, Card, Field, H1, H2, P, Screen } from '../../../components/ui';
import { ID_ADVICE } from '../../../content/animalGuide';
import { api, type Animal } from '../../../lib/api';
import { toLatinDigits } from '../../../lib/phone';
import { errorText } from '../../../lib/useLoad';

/** Find an animal: scan its QR label with the camera, or type its tag or electronic number (from a Bluetooth reader). */
export default function Scan() {
  const [permission, requestPermission] = useCameraPermissions();
  const [camera, setCamera] = useState(false);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Animal[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const done = useRef(false);

  const open = (id: string) => router.push({ pathname: '/herd/[id]', params: { id } });
  const onScan = ({ data }: { data: string }) => {
    if (done.current) return;
    const id = animalIdFromScan(data);
    if (id) { done.current = true; setCamera(false); open(id); }
    else setErr('هذا الرمز ليس ملصق حيوان من بيدر.');
  };
  const search = async () => {
    setErr(null);
    const text = toLatinDigits(q).trim();
    if (!text) return;
    const id = animalIdFromScan(text);
    if (id) { open(id); return; }
    try {
      const digits = text.replace(/\D/g, '');
      const all = await api.listAnimals();
      const hits = all.filter((a) => (digits.length >= 6 && a.eid?.includes(digits)) || a.tag.toLowerCase().includes(text.toLowerCase()));
      if (hits.length === 1) { open(hits[0].id); return; }
      setFound(hits);
    } catch (e) { setErr(errorText(e)); }
  };
  const startCamera = async () => {
    setErr(null);
    const p = permission?.granted ? permission : await requestPermission();
    if (!p.granted) { setErr('اسمح لبيدر باستخدام الكاميرا لقراءة الملصق، أو اكتب الرقم.'); return; }
    done.current = false; setCamera(true);
  };

  return (
    <Screen size="form">
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>ابحث عن حيوان</H1>
      {err ? <Banner tone="bad" text={err} /> : null}
      {camera ? (
        <View style={{ height: 320, borderRadius: 16, overflow: 'hidden' }}>
          <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScan} />
        </View>
      ) : null}
      <Button title={camera ? 'أغلق الكاميرا' : '📷 امسح ملصق QR'} variant={camera ? 'secondary' : 'primary'} onPress={() => (camera ? setCamera(false) : startCamera())} />
      <Field label="أو اكتب رقم التاغ أو الرقم الإلكتروني" value={q} onChangeText={setQ} onSubmitEditing={search} returnKeyType="search" placeholder="SY-0214 أو 682000000000112" />
      <Button title="ابحث" variant="secondary" onPress={search} />
      {found ? (
        found.length ? found.map((a) => <Card key={a.id} onPress={() => open(a.id)}><H2>{a.tag}</H2><P small>{a.breed ?? ''}{a.eid ? ` · ${a.eid}` : ''}</P></Card>)
          : <P muted>لا يوجد حيوان بهذا الرقم في قطيعك.</P>
      ) : null}
      <Card>
        <H2>أفضل طريقة وسم رخيصة ودائمة</H2>
        {ID_ADVICE.map((x) => <P key={x} small>• {x}</P>)}
        <Button title="قارن طرق الوسم" variant="ghost" onPress={() => router.push({ pathname: '/guide/animals', params: { tab: 'id' } })} />
      </Card>
    </Screen>
  );
}
