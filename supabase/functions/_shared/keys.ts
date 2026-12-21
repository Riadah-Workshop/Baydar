// The project's server key, for the functions' own calls to the database and Storage (never sent to the app).
// Supabase gives functions the new secret keys in SUPABASE_SECRET_KEYS (a JSON object, usually under "default")
// and the older service_role key in SUPABASE_SERVICE_ROLE_KEY. The new keys are not JWTs: they go in the
// apikey header only. Sent as "Authorization: Bearer" they are read as a broken JWT and refused.

type Get = (name: string) => string | undefined;

/** The secret key: the new one when the project has it, else the older service_role key. */
export function serverKey(get: Get = (k) => Deno.env.get(k)): string {
  try {
    const keys = JSON.parse(get('SUPABASE_SECRET_KEYS') ?? '') as Record<string, unknown> | null;
    if (keys && typeof keys === 'object') {
      if (typeof keys.default === 'string' && keys.default) return keys.default;
      const first = Object.values(keys).find((v) => typeof v === 'string' && v);
      if (typeof first === 'string') return first;
    }
  } catch { /* not set, or not JSON */ }
  return get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}

/** Headers that act as the server: a new key in apikey alone; the older JWT key also as the Bearer token. */
export function adminHeaders(key: string, json = true): Record<string, string> {
  const h: Record<string, string> = key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };
  if (json) h['Content-Type'] = 'application/json';
  return h;
}
