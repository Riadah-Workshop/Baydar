import { I18nManager, Platform, type TextStyle } from 'react-native';

export const colors = {
  ground: '#F6F4EC',
  card: '#FFFFFF',
  line: '#E2DDCE',
  ink: '#1C2B22',
  inkSoft: '#3E4C43',
  muted: '#55645A',
  green: '#1F4D3A',
  greenMid: '#2E7D5B',
  greenTint: '#EAF2E6',
  goodBg: '#E3F0E5',
  goodInk: '#1F5A3C',
  wheat: '#C8902E',
  warnBg: '#FBF1DC',
  warnInk: '#7A4E0E',
  badBg: '#F8E3DE',
  badInk: '#8C2F1E',
  white: '#FFFFFF',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export const radius = { sm: 10, md: 14, lg: 18 };
export const font = { small: 12.5, body: 15, title: 22, h2: 17 };

/**
 * Text alignment that works the same on phones and the website.
 * The app is right-to-left. On iPhone and Android, React Native mirrors textAlign in a right-to-left
 * layout ('right' is drawn on the LEFT, 'left' on the right), while the default (natural) alignment is
 * already right. On the website textAlign is not mirrored. So:
 *  - alignRight: text on the right (Arabic) — no textAlign on phones, 'right' on the web;
 *  - alignLeft: text on the left (English paragraphs) — 'right' on phones (mirrored to left), 'left' on the web.
 */
const web = Platform.OS === 'web';
export const alignRight: TextStyle = web ? { textAlign: 'right' } : {};
export const alignLeft: TextStyle = web ? { textAlign: 'left' } : { textAlign: I18nManager.isRTL ? 'right' : 'left' };
