import { describe, expect, it } from 'vitest';
import { isEmail, normalizeEmail, showLogin } from '../../src/lib/login';

describe('sign-in identifier', () => {
  it('normalises emails and rejects non-emails', () => {
    expect(normalizeEmail('  Sami@Baydar.Tech ')).toBe('sami@baydar.tech');
    expect(normalizeEmail('sami@baydar')).toBeNull();
    expect(normalizeEmail('0933123456')).toBeNull();
    expect(normalizeEmail('a b@c.de')).toBeNull();
  });

  it('tells emails from phone numbers', () => {
    expect(isEmail('sami@baydar.tech')).toBe(true);
    expect(isEmail('963933123456')).toBe(false);
  });

  it('shows an email as typed and a phone in readable form', () => {
    expect(showLogin('sami@baydar.tech')).toBe('sami@baydar.tech');
    expect(showLogin('963933123456')).toContain('963');
  });
});
