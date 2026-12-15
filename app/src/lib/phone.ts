export type Country = { code: string; dial: string; name: string; localPrefix?: string; nationalLength: number };

export const COUNTRIES: Country[] = [
  { code: 'SY', dial: '963', name: 'سوريا', localPrefix: '0', nationalLength: 9 },
  { code: 'IQ', dial: '964', name: 'العراق', localPrefix: '0', nationalLength: 10 },
  { code: 'JO', dial: '962', name: 'الأردن', localPrefix: '0', nationalLength: 9 },
  { code: 'LB', dial: '961', name: 'لبنان', localPrefix: '0', nationalLength: 8 },
  { code: 'PS', dial: '970', name: 'فلسطين', localPrefix: '0', nationalLength: 9 },
  { code: 'SA', dial: '966', name: 'السعودية', localPrefix: '0', nationalLength: 9 },
  { code: 'AE', dial: '971', name: 'الإمارات', localPrefix: '0', nationalLength: 9 },
  { code: 'KW', dial: '965', name: 'الكويت', localPrefix: '', nationalLength: 8 },
  { code: 'QA', dial: '974', name: 'قطر', localPrefix: '', nationalLength: 8 },
  { code: 'BH', dial: '973', name: 'البحرين', localPrefix: '', nationalLength: 8 },
  { code: 'OM', dial: '968', name: 'عُمان', localPrefix: '', nationalLength: 8 },
  { code: 'YE', dial: '967', name: 'اليمن', localPrefix: '0', nationalLength: 9 },
  { code: 'EG', dial: '20', name: 'مصر', localPrefix: '0', nationalLength: 10 },
  { code: 'TR', dial: '90', name: 'تركيا', localPrefix: '0', nationalLength: 10 },
];

const ARABIC_DIGITS: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

export function toLatinDigits(input: string): string {
  return input.replace(/[٠-٩۰-۹]/g, (d) => ARABIC_DIGITS[d] ?? d);
}

/** Returns E.164 without "+" (e.g. "963912345678") or null if invalid. */
export function normalizePhone(raw: string, country: Country): string | null {
  let digits = toLatinDigits(raw).replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  else if (digits.startsWith('00')) digits = digits.slice(2);
  else {
    if (country.localPrefix && digits.startsWith(country.localPrefix)) digits = digits.slice(country.localPrefix.length);
    digits = country.dial + digits;
  }
  const match = COUNTRIES.find((c) => digits.startsWith(c.dial));
  if (!match) return null;
  const national = digits.slice(match.dial.length);
  if (national.length !== match.nationalLength || !/^\d+$/.test(national)) return null;
  return digits;
}

export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return '';
  // Left-to-right isolate so "+963…" keeps its order inside Arabic text.
  return '\u2066+' + e164 + '\u2069';
}

/**
 * Reads a number typed on any keyboard: Arabic or Persian digits, the Arabic decimal sign «٫»,
 * the Arabic thousands sign «٬», spaces, and a comma used either as a decimal sign («7,8») or
 * between thousands («250,000»). Returns null when it is not a number.
 */
export function parseNumber(input: string): number | null {
  let s = toLatinDigits(input).trim().replace(/[\s٬ ]/g, '').replace(/[٫،]/g, '.');
  if (s.includes(',')) s = !s.includes('.') && /^-?\d+,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const v = parseFloat(s);
  return Number.isFinite(v) ? v : null;
}
