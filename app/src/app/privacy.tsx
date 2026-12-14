import React from 'react';
import { LegalPage } from '../components/LegalPage';
import { PRIVACY } from '../content/legal';

/** Public page (signed in or out): https://baydar.tech/privacy */
export default function Privacy() {
  return <LegalPage docs={PRIVACY} other={{ path: '/terms', ar: 'اقرأ شروط الاستخدام', en: 'Read the Terms of Use' }} />;
}
