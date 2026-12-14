import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Banner, Button, Card, Chip, Columns, Field, H1, H2, P, Row, Screen } from '../../../components/ui';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { askPermission, canNotify, loadCustom, loadSettings, saveCustom, saveSettings, testNotification } from '../../../lib/notify';
import { toLatinDigits } from '../../../lib/phone';
import { DEFAULT_SETTINGS, KIND_LABEL, whenLabel, type CustomReminder, type ReminderKind, type ReminderSettings } from '../../../lib/reminders';
import { colors } from '../../../lib/theme';
import { useReminders } from '../../../lib/useReminders';
import { errorText } from '../../../lib/useLoad';

const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const MORNINGS = ['06:00', '07:00', '08:00', '09:00'];
const EVENINGS = ['17:00', '18:00', '19:00', '20:00', '21:00'];

export default function Reminders() {
  const { profile, refreshProfile } = useAuth();
  const { list, perm, refresh } = useReminders(profile);
  const [settings, setSettings] = useState<ReminderSettings>(DEFAULT_SETTINGS);
  const [custom, setCustom] = useState<CustomReminder[]>([]);
  const [title, setTitle] = useState('');
  const [day, setDay] = useState<'today' | 'tomorrow' | 'other'>('tomorrow');
  const [date, setDate] = useState(() => ymd(new Date(Date.now() + 864e5)));
  const [time, setTime] = useState('08:00');
  const [repeat, setRepeat] = useState<CustomReminder['repeat']>('none');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => { loadSettings().then(setSettings); loadCustom().then(setCustom); }, []);

  const kinds: ReminderKind[] = [
    ...(profile?.raises_livestock ? (['vaccine', 'due', 'withdrawal', 'heat', 'breeding'] as const) : []),
    ...(profile?.keeps_poultry ? (['hatch', 'poultry_log'] as const) : []),
    ...(profile?.farms ? (['crop'] as const) : []),
    'custom',
  ];
  const update = async (s: ReminderSettings) => { setSettings(s); await saveSettings(s); refresh(); };
  const enable = async () => {
    const p = await askPermission();
    setNote(p === 'granted' ? 'تم. ستصلك التذكيرات على هذا الهاتف.' : 'لم يُسمح بالتنبيهات. افتح إعدادات الهاتف ← بيدر ← الإشعارات.');
    refresh();
  };
  const addCustom = async () => {
    setError(null);
    const d = day === 'today' ? ymd(new Date()) : day === 'tomorrow' ? ymd(new Date(Date.now() + 864e5)) : toLatinDigits(date.trim());
    if (!title.trim()) { setError('اكتب التذكير، مثل «ري الحقل الشمالي».'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) { setError('اكتب التاريخ هكذا: 2026-12-20'); return; }
    const next = [...custom, { id: Math.random().toString(36).slice(2, 10), title: title.trim().slice(0, 80), date: d, time, repeat }];
    setCustom(next); await saveCustom(next); setTitle(''); refresh();
  };
  const removeCustom = async (id: string) => { const next = custom.filter((c) => c.id !== id); setCustom(next); await saveCustom(next); refresh(); };
  const setFrost = async (v: boolean) => {
    try { await api.updateMyProfile({ notify_frost: v }); await refreshProfile(); } catch (e) { setError(errorText(e)); }
  };

  return (
    <Screen>
      <Button title="→ رجوع" variant="ghost" onPress={() => router.back()} />
      <H1>التذكيرات</H1>
      {error ? <Banner tone="bad" text={error} /> : null}
      {note ? <Banner tone="good" text={note} /> : null}
      <Columns flex={[1, 1]}>
        <>
          {canNotify ? (
            <Card>
              <H2>التنبيهات على هذا الهاتف</H2>
              {perm === 'granted' ? <P small>مفعّلة. تُحسب من سجلاتك وتصلك حتى بلا إنترنت.</P> : <P small>غير مفعّلة بعد.</P>}
              <View style={wrap}>
                {perm !== 'granted' ? <Button title="فعّل التنبيهات" onPress={enable} /> : <Button title="جرّب تنبيهاً" variant="secondary" onPress={testNotification} />}
              </View>
            </Card>
          ) : <Banner tone="warn" text="على الموقع تظهر التذكيرات في هذه الصفحة وفي الرئيسية فقط. حمّل تطبيق الهاتف لتصلك تنبيهاً." />}

          {api.mode === 'supabase' && profile ? (
            <Card>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}><H2>تنبيه الصقيع الليلة</H2><P small muted>كل يوم الساعة 6 مساءً إذا توقعنا صقيعاً في أرضك أو محافظتك.</P></View>
                <Switch value={profile.notify_frost !== false} onValueChange={setFrost} trackColor={{ true: colors.greenMid, false: colors.line }} accessibilityLabel="تنبيه الصقيع" />
              </Row>
            </Card>
          ) : null}

          <Card>
            <H2>ماذا يصلني؟</H2>
            {kinds.map((k) => (
              <Row key={k} style={{ justifyContent: 'space-between' }}>
                <P style={{ flex: 1 }}>{KIND_LABEL[k]}</P>
                <Switch value={!settings.off[k]} onValueChange={(v) => update({ ...settings, off: { ...settings.off, [k]: !v } })}
                  trackColor={{ true: colors.greenMid, false: colors.line }} accessibilityLabel={KIND_LABEL[k]} />
              </Row>
            ))}
            <P small muted>وقت تذكيرات المواعيد:</P>
            <View style={wrap}>{MORNINGS.map((t) => <Chip key={t} label={t} selected={settings.morning === t} onPress={() => update({ ...settings, morning: t })} />)}</View>
            {profile?.keeps_poultry ? (
              <>
                <P small muted>وقت تذكير تسجيل الإنتاج:</P>
                <View style={wrap}>{EVENINGS.map((t) => <Chip key={t} label={t} selected={settings.evening === t} onPress={() => update({ ...settings, evening: t })} />)}</View>
              </>
            ) : null}
          </Card>

          <Card>
            <H2>تذكير خاص</H2>
            <Field label="ذكّرني بـ" value={title} onChangeText={setTitle} maxLength={80} placeholder="مثال: ري الحقل الشمالي" />
            <View style={wrap}>
              <Chip label="اليوم" selected={day === 'today'} onPress={() => setDay('today')} />
              <Chip label="غداً" selected={day === 'tomorrow'} onPress={() => setDay('tomorrow')} />
              <Chip label="تاريخ آخر" selected={day === 'other'} onPress={() => setDay('other')} />
            </View>
            {day === 'other' ? <Field label="التاريخ" value={date} onChangeText={setDate} textAlign="left" placeholder="2026-12-20" /> : null}
            <View style={wrap}>{['06:00', '08:00', '12:00', '16:00', '19:00'].map((t) => <Chip key={t} label={t} selected={time === t} onPress={() => setTime(t)} />)}</View>
            <View style={wrap}>
              <Chip label="مرة واحدة" selected={repeat === 'none'} onPress={() => setRepeat('none')} />
              <Chip label="كل أسبوع" selected={repeat === 'weekly'} onPress={() => setRepeat('weekly')} />
              <Chip label="كل شهر" selected={repeat === 'monthly'} onPress={() => setRepeat('monthly')} />
            </View>
            <Button title="أضف التذكير" variant="secondary" onPress={addCustom} />
            {custom.map((c) => (
              <Row key={c.id} style={{ justifyContent: 'space-between' }}>
                <P small style={{ flex: 1 }}>{c.title} · {c.date} {c.time}{c.repeat === 'weekly' ? ' · أسبوعياً' : c.repeat === 'monthly' ? ' · شهرياً' : ''}</P>
                <Button title="حذف" variant="ghost" onPress={() => removeCustom(c.id)} />
              </Row>
            ))}
          </Card>
        </>
        <>
          <H2>القادم</H2>
          {list && !list.length ? <P muted>لا تذكيرات قادمة. أضف لقاحاً بموعد جرعة تالية، أو دفعة تفقيس، أو تذكيراً خاصاً.</P> : null}
          {(list ?? []).slice(0, 40).map((r) => (
            <Card key={r.id} onPress={r.route ? () => router.push(r.route as never) : undefined}>
              <Text style={{ fontWeight: '700', color: colors.ink }}>{r.title}</Text>
              <P small>{r.body}</P>
              <P small muted>{r.daily ? `كل يوم ${whenLabel(r.at).split(' ').pop()}` : whenLabel(r.at)}</P>
            </Card>
          ))}
        </>
      </Columns>
    </Screen>
  );
}
