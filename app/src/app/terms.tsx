import React from 'react';
import { LegalPage } from '../components/LegalPage';
import { TERMS } from '../content/legal';

/** Public page (signed in or out): https://baydar.tech/terms */
export default function Terms() {
  return <LegalPage docs={TERMS} other={{ path: '/privacy', ar: 'اقرأ سياسة الخصوصية', en: 'Read the Privacy Policy' }} />;
}
