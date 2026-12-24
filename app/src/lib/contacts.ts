// Whether the account's email and phone are proven (profiles.email_verified_at / phone_verified_at).
import type { Profile } from './api';

/** One line for the account screen: what is proven and what is not. */
export function contactsSummary(p: Profile): string {
  const part = (v: string | null, at: string | null | undefined, label: string) => (v ? `${label} ${at ? 'موثّق' : 'غير موثّق'}` : null);
  const parts = [part(p.email, p.email_verified_at, 'البريد'), part(p.phone, p.phone_verified_at, 'الجوال')].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'أضف بريدك أو جوالك';
}

/** Nothing proven yet: the home screen suggests doing it, so a forgotten password can be recovered. */
export const needsContactProof = (p: Profile) => !p.email_verified_at && !p.phone_verified_at;
