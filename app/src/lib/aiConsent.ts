import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

/**
 * Permission to send a diagnosis photo or a question to the AI provider (Anthropic).
 * Apple's review guideline 5.1.2(i) asks for a clear in-app notice and an explicit yes before personal data
 * goes to a third-party AI. The answer is kept on this phone, per account, and can be withdrawn in «حسابي ← الخصوصية».
 */
const key = (userId: string) => `baydar.aiConsent.v1.${userId}`;

export type AiConsent = 'loading' | 'yes' | 'no';

export function useAiConsent(userId: string | null | undefined) {
  const [saved, setSaved] = useState<{ id: string; value: 'yes' | 'no' } | null>(null);
  useEffect(() => {
    let live = true;
    if (!userId) return;
    const set = (value: 'yes' | 'no') => { if (live) setSaved({ id: userId, value }); };
    AsyncStorage.getItem(key(userId)).then((v) => set(v === 'yes' ? 'yes' : 'no'), () => set('no'));
    return () => { live = false; };
  }, [userId]);
  const state: AiConsent = !userId ? 'no' : saved?.id === userId ? saved.value : 'loading';
  const agree = useCallback(() => {
    if (!userId) return;
    setSaved({ id: userId, value: 'yes' });
    AsyncStorage.setItem(key(userId), 'yes').catch(() => { /* asked again next time */ });
  }, [userId]);
  const withdraw = useCallback(() => {
    if (!userId) return;
    setSaved({ id: userId, value: 'no' });
    AsyncStorage.removeItem(key(userId)).catch(() => { /* stays until storage works again */ });
  }, [userId]);
  return { state, agree, withdraw };
}
