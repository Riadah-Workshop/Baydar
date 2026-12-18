import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon3D } from '../../../components/Icon3D';
import { SettingsScreen } from '../../../components/settings';
import { Banner } from '../../../components/ui';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { colors, alignRight } from '../../../lib/theme';
import { errorText } from '../../../lib/useLoad';

/** What I do: farming, livestock, poultry. Only these sections show in the app. */
export default function Activities() {
  const { profile, refreshProfile } = useAuth();
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  if (!profile) return null;
  const toggle = async (key: 'farms' | 'raises_livestock' | 'keeps_poultry') => {
    const next = { farms: profile.farms, raises_livestock: profile.raises_livestock, keeps_poultry: profile.keeps_poultry, [key]: !profile[key] };
    if (profile.role === 'member' && !next.farms && !next.raises_livestock && !next.keeps_poultry) { setMsg({ t: 'اختر نشاطاً واحداً على الأقل.', ok: false }); return; }
    setMsg(null);
    try { await api.updateMyProfile(next); await refreshProfile(); setMsg({ t: 'حُفظ. تغيّرت الأقسام حسب اختيارك، وبياناتك السابقة محفوظة.', ok: true }); }
    catch (e) { setMsg({ t: errorText(e), ok: false }); }
  };
  return (
    <SettingsScreen title="نشاطاتي" intro="لا يظهر لك في التطبيق إلا ما تختاره هنا.">
      {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}
      <View style={{ gap: 10 }}>
        {([['farms', 'wheat', 'أزرع أرضاً', 'أراضٍ، تحليل تربة، دليل الزراعة'], ['raises_livestock', 'sheep', 'أربي مواشي', 'أغنام، ماعز، أبقار، إبل، خيول'], ['keeps_poultry', 'chicken', 'مدجنة أو فقاسة', 'بيّاض، لاحم، تفقيس']] as const).map(([k, icon, t, sub]) => {
          const on = profile[k];
          return (
            <Pressable key={k} accessibilityRole="checkbox" accessibilityLabel={t} accessibilityState={{ checked: on }} onPress={() => toggle(k)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 2, borderColor: on ? colors.green : colors.line, backgroundColor: on ? colors.greenTint : colors.white, padding: 12 }}>
              <Icon3D name={icon} size={48} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', fontSize: 16, color: colors.ink, ...alignRight }}>{t}</Text>
                <Text style={{ fontSize: 13, color: colors.muted, ...alignRight }}>{sub}</Text>
              </View>
              <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: on ? colors.green : colors.line, backgroundColor: on ? colors.green : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {on ? <Text style={{ color: '#fff', fontWeight: '900' }}>✓</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </SettingsScreen>
  );
}
