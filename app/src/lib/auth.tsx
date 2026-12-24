import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { api, type Profile } from './api';

type AuthState = {
  ready: boolean;
  userId: string | null;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  signOut: (opts?: { everywhere?: boolean }) => Promise<void>;
  /** True while the user is setting a new password after a reset code. */
  resetInProgress: boolean;
  setResetInProgress: (v: boolean) => void;
};

const Ctx = createContext<AuthState | null>(null);

// Sign out automatically after a long time in the background on a shared phone.
const IDLE_LIMIT_MS = 30 * 24 * 3600 * 1000;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [resetInProgress, setResetInProgress] = useState(false);
  const backgroundAt = useRef<number | null>(null);

  const loadProfile = useCallback(async (id: string | null) => {
    if (!id) { setProfile(null); return; }
    try {
      const p = await api.getMyProfile();
      if (p?.suspended) { await api.signOut(); setProfile(null); setUserId(null); return; }
      setProfile(p);
    } catch {
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const id = await api.currentUserId();
      if (!alive) return;
      setUserId(id);
      await loadProfile(id);
      setReady(true);
    })();
    const off = api.onAuthChange(async (id) => {
      setUserId(id);
      await loadProfile(id);
    });
    const sub = AppState.addEventListener('change', async (s) => {
      if (s === 'background') backgroundAt.current = Date.now();
      if (s === 'active' && backgroundAt.current && Date.now() - backgroundAt.current > IDLE_LIMIT_MS) {
        await api.signOut();
      }
    });
    return () => { alive = false; off(); sub.remove(); };
  }, [loadProfile]);

  const value = useMemo<AuthState>(() => ({
    ready,
    userId,
    profile,
    // the signed-in user as of now, not of this render (a screen may call it right after signing in)
    refreshProfile: async () => loadProfile(await api.currentUserId()),
    signOut: async (opts) => { await api.signOut(opts); },
    resetInProgress,
    setResetInProgress,
  }), [ready, userId, profile, loadProfile, resetInProgress]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be inside AuthProvider');
  return v;
}
