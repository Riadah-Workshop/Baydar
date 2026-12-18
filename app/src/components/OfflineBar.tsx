import React, { useEffect, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { offline, type OfflineStatus } from '../lib/api';
import { colors, alignRight } from '../lib/theme';

/** Sends waiting changes when the app comes back to the front, and every 30 seconds while some wait. */
let started = false;
function startSyncLoop() {
  if (started) return;
  started = true;
  AppState.addEventListener('change', (s) => { if (s === 'active') void offline.sync(); });
  setInterval(() => { if (offline.status().pending) void offline.sync(); }, 30_000);
}

/** A thin line at the top of each screen: no connection, changes waiting, or changes refused. */
export function OfflineBar() {
  const [s, setS] = useState<OfflineStatus>(offline.status());
  useEffect(() => { startSyncLoop(); return offline.subscribe(setS); }, []);
  if (s.online && !s.pending && !s.failed.length) return null;
  const text = s.failed.length
    ? `لم يُقبل ${s.failed.length === 1 ? s.failed[0].what : `${s.failed.length} تغييرات`}: ${s.failed[0].message} (اضغط للإخفاء)`
    : !s.online
      ? `بلا إنترنت: تعرض آخر نسخة محفوظة${s.pending ? ` · ${s.pending} بانتظار الإرسال` : ''}. ما تسجّله يُحفظ ويُرسل عند عودة الاتصال.`
      : s.syncing ? `يُرسل ${s.pending} تغيير…` : `${s.pending} بانتظار الإرسال`;
  const bad = s.failed.length > 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={text} onPress={() => (bad ? offline.clearFailed() : void offline.sync())}>
      <View style={{ backgroundColor: bad ? colors.badBg : colors.warnBg, paddingVertical: 8, paddingHorizontal: 14 }}>
        <Text style={{ color: bad ? colors.badInk : colors.warnInk, fontSize: 13, fontWeight: '600', ...alignRight }}>{text}</Text>
      </View>
    </Pressable>
  );
}
