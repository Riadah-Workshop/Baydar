import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { DEFAULT_COUNTRY, PLACES } from '../content/places';

// The country a visitor picked on the homepage: it becomes the default at sign-up.
const KEY = 'baydar-country-v1';
const listeners = new Set<(c: string) => void>();
let current: string | null = null;

export async function loadSiteCountry() {
  if (current) return current;
  try { const v = await AsyncStorage.getItem(KEY); current = v && PLACES.some((p) => p.code === v) ? v : DEFAULT_COUNTRY; } catch { current = DEFAULT_COUNTRY; }
  return current;
}
export async function setSiteCountry(code: string) {
  current = code;
  listeners.forEach((l) => l(code));
  try { await AsyncStorage.setItem(KEY, code); } catch { /* memory only */ }
}
export function useSiteCountry(): [string, (c: string) => void] {
  const [c, setC] = useState(current ?? DEFAULT_COUNTRY);
  useEffect(() => {
    let alive = true;
    loadSiteCountry().then((v) => { if (alive) setC(v); });
    listeners.add(setC);
    return () => { alive = false; listeners.delete(setC); };
  }, []);
  return [c, (v) => { void setSiteCountry(v); }];
}
