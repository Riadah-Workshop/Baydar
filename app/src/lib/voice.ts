import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useState } from 'react';

/** Arabic voice for the country (falls back to any Arabic voice the device has). */
export const arabicLocale = (country?: string | null) => `ar-${country && country !== 'PS' ? country : 'SA'}`;

/** Read text aloud on the device: free and works offline. `onEnd` runs when it finishes or is stopped. */
export function speak(text: string, country?: string | null, onEnd?: () => void) {
  void Speech.stop();
  Speech.speak(text.replace(/[*#_]/g, ''), { language: arabicLocale(country), rate: 0.95, onDone: onEnd, onStopped: onEnd, onError: onEnd });
}
export const stopSpeaking = () => Speech.stop();

/** Turn the farmer's speech into text, on the device (phones) or in the browser (Chrome, Edge, Safari). */
export function useListen(country?: string | null) {
  const [listening, setListening] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('result', (e) => setText(e.results[0]?.transcript ?? ''));
  useSpeechRecognitionEvent('error', (e) => {
    setListening(false);
    setError(e.error === 'not-allowed' ? 'اسمح لبيدر باستخدام الميكروفون من إعدادات الجهاز.'
      : e.error === 'no-speech' ? 'لم نسمع شيئاً. اقترب من الهاتف وحاول مرة أخرى.'
      : e.error === 'network' ? 'التعرف على الصوت يحتاج إنترنت على هذا الجهاز. اكتب سؤالك بدلاً من ذلك.'
      : 'تعذّر سماعك. اكتب سؤالك بدلاً من ذلك.');
  });
  const start = useCallback(async () => {
    setError(null); setText('');
    try {
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) { setError('هذا الجهاز لا يدعم التحدث. اكتب سؤالك، أو استخدم ميكروفون لوحة المفاتيح.'); return; }
      const p = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!p.granted) { setError('اسمح لبيدر باستخدام الميكروفون من إعدادات الجهاز.'); return; }
      ExpoSpeechRecognitionModule.start({ lang: arabicLocale(country), interimResults: true, continuous: false });
    } catch {
      setError('هذا الجهاز لا يدعم التحدث. اكتب سؤالك، أو استخدم ميكروفون لوحة المفاتيح.');
    }
  }, [country]);
  const stop = useCallback(() => { try { ExpoSpeechRecognitionModule.stop(); } catch { /* not started */ } }, []);
  return { listening, text, setText, error, start, stop };
}
