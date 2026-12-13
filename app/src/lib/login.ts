// A sign-in identifier is either a phone number (digits, E.164 without "+") or an email address.
import { config } from './config';
import { formatPhone, toLatinDigits } from './phone';

export type LoginMethod = 'email' | 'phone';
export const isEmail = (login: string) => login.includes('@');

/** Lower-cased, trimmed email, or null if it does not look like one. */
export function normalizeEmail(input: string): string | null {
  const e = toLatinDigits(input).trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null;
}

/** How to show the identifier to its owner. */
export const showLogin = (login: string) => (isEmail(login) ? login : formatPhone(login));

/** Methods offered on this build, in display order. */
export const loginMethods = (): LoginMethod[] => config.authMethods;
