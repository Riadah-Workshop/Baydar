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

import { parseNumber } from '../../src/lib/phone';
describe('numbers typed on any keyboard', () => {
  it('reads Arabic digits and the Arabic decimal sign', () => {
    expect(parseNumber('٦٫٩')).toBe(6.9);
    expect(parseNumber('٧٫٨')).toBe(7.8);
    expect(parseNumber('۱۲')).toBe(12);
  });
  it('reads commas as decimals or thousands', () => {
    expect(parseNumber('7,8')).toBe(7.8);
    expect(parseNumber('250,000')).toBe(250000);
    expect(parseNumber('٢٥٠٬٠٠٠')).toBe(250000);
    expect(parseNumber('1 250 000')).toBe(1250000);
  });
  it('rejects what is not a number', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('7.8.1')).toBeNull();
  });
});
