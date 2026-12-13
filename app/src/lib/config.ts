// Values come from .env (EXPO_PUBLIC_* are safe to ship: the anon key is
// public by design; all protection is enforced by Row Level Security).
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const config = {
  supabaseUrl: url,
  supabaseAnonKey: anonKey,
  // Without a Supabase project the app runs in demo mode with local data.
  demoMode: !url || !anonKey,
};
