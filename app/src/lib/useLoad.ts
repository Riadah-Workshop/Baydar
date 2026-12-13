import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppError } from './api';

/** Loads data whenever the screen comes into focus. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // The latest loader, so a reload always uses current values; it reloads when `deps` change.
  const fnRef = useRef(fn);
  useEffect(() => { fnRef.current = fn; });
  const key = JSON.stringify(deps);
  const load = useCallback(async () => {
    void key;
    setLoading(true);
    try {
      setData(await fnRef.current());
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [key]);
  // Focus covers coming back to a screen; the mount effect covers the first screen after sign-in,
  // where a focus event is not always sent. Runs closer than 1 second apart are merged.
  const last = useRef(0);
  const once = useCallback(() => {
    if (Date.now() - last.current < 1000) return;
    last.current = Date.now();
    load();
  }, [load]);
  useEffect(() => { last.current = 0; once(); }, [once]);
  useFocusEffect(once);
  return { data, error, loading, reload: load, setData };
}

export function errorText(e: unknown) {
  return e instanceof AppError ? e.userMessage : 'حدث خطأ غير متوقع. حاول مرة أخرى.';
}
