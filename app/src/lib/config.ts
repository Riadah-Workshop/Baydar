// Values come from .env (EXPO_PUBLIC_* are safe to ship: the anon key is
// public by design; all protection is enforced by Row Level Security).
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

const demoMode = !url || !anonKey;

// Sign-in methods offered: "email", "phone" or "email,phone" (EXPO_PUBLIC_AUTH_METHODS).
// Email is the default; turn phone on once WhatsApp codes are set up. The demo shows both.
const methods = (process.env.EXPO_PUBLIC_AUTH_METHODS ?? 'email')
  .split(',').map((m) => m.trim()).filter((m): m is 'email' | 'phone' => m === 'email' || m === 'phone');

export const config = {
  supabaseUrl: url,
  supabaseAnonKey: anonKey,
  // Without a Supabase project the app runs in demo mode with local data.
  demoMode,
  authMethods: (demoMode ? ['phone', 'email'] : methods.length ? [...new Set(methods)] : ['email']) as ('email' | 'phone')[],
};
