import React, { useState } from 'react';
import { PlacePicker } from '../../../components/PlacePicker';
import { SettingsScreen } from '../../../components/settings';
import { Banner, Button, Field } from '../../../components/ui';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { COUNTRIES, normalizePhone } from '../../../lib/phone';
import { errorText } from '../../../lib/useLoad';

/** My details: name, place, and (for email accounts) a phone number for contact. */
export default function MyInfo() {
  const { profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [country, setCountry] = useState(profile?.country ?? 'SY');
  const [gov, setGov] = useState(profile?.governorate ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [village, setVillage] = useState(profile?.village ?? '');
  const [contact, setContact] = useState(profile?.contact_phone ?? '');
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!profile) return null;
  const save = async () => {
    setMsg(null);
    if (!name.trim()) { setMsg({ t: 'اكتب اسمك.', ok: false }); return; }
    const c = contact.trim() ? normalizePhone(contact, COUNTRIES.find((x) => x.code === country) ?? COUNTRIES[0]) : null;
    if (!profile.phone && contact.trim() && !c) { setMsg({ t: 'رقم التواصل غير صحيح، أو اتركه فارغاً.', ok: false }); return; }
    setBusy(true);
    try {
      await api.updateMyProfile({ full_name: name.trim(), country, governorate: gov || null, city: city.trim() || null, village: village.trim() || null, ...(!profile.phone ? { contact_phone: c } : {}) });
      await refreshProfile(); setMsg({ t: 'حُفظت معلوماتك.', ok: true });
    } catch (e) { setMsg({ t: errorText(e), ok: false }); } finally { setBusy(false); }
  };
  return (
    <SettingsScreen title="معلوماتي" intro="اسمك ومكانك يحددان الطقس والتوصيات والعملة.">
      {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}
      <Field label="الاسم" value={name} onChangeText={setName} maxLength={80} />
      <PlacePicker country={country} region={gov || null} onCountry={(c) => { setCountry(c); setGov(''); }} onRegion={setGov}
        city={city} onCity={setCity} place={village} onPlace={setVillage} />
      {!profile.phone ? (
        <Field label="رقم للتواصل (اختياري)" value={contact} onChangeText={setContact} keyboardType="phone-pad" maxLength={20}
          hint="مع رمز الدولة، مثل 0933123456 لسوريا. يظهر للطبيب أو المهندس فقط بعد قبول طلبك." />
      ) : null}
      <Button title="احفظ" onPress={save} loading={busy} />
    </SettingsScreen>
  );
}
