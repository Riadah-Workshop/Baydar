// Password policy following NIST SP 800-63B and OWASP ASVS v4 (2.1):
// at least 8 characters, at most 72 (bcrypt limit), no forced composition
// rules, but reject common/guessable passwords and ones built from the phone.
const COMMON = new Set([
  '12345678', '123456789', '1234567890', '87654321', '11111111', '00000000', '12341234', '11223344',
  'password', 'password1', 'qwertyui', 'qwerty123', 'iloveyou', 'abcd1234', 'aaaaaaaa', 'asdfghjk',
  'baydar123', 'baydar2026', 'syria123', 'syria1234', 'سوريا123', 'محمد1234', '123123123', 'admin123',
]);

export type PasswordCheck = { ok: boolean; problems: string[]; strength: 0 | 1 | 2 | 3 };

export function checkPassword(pw: string, phoneE164?: string | null): PasswordCheck {
  const problems: string[] = [];
  if (pw.length < 8) problems.push('8 أحرف أو أرقام على الأقل');
  if (pw.length > 72) problems.push('72 حرفاً كحد أقصى');
  if (COMMON.has(pw.toLowerCase())) problems.push('كلمة سر شائعة وسهلة التخمين');
  if (/^(.)\1+$/.test(pw)) problems.push('لا تكرر نفس الحرف');
  if (phoneE164) {
    const tail = phoneE164.slice(-7);
    if (tail && pw.includes(tail)) problems.push('لا تستخدم رقم هاتفك');
  }
  let strength: 0 | 1 | 2 | 3 = 0;
  if (problems.length === 0) {
    const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/, /[؀-ۿ]/].filter((r) => r.test(pw)).length;
    strength = pw.length >= 12 || kinds >= 3 ? 3 : kinds >= 2 ? 2 : 1;
  }
  return { ok: problems.length === 0, problems, strength };
}

export const STRENGTH_LABEL = ['ضعيفة', 'مقبولة', 'جيدة', 'قوية'] as const;
