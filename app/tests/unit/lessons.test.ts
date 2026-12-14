import { describe, expect, it, vi } from 'vitest';
vi.mock('expo-speech', () => ({ speak: vi.fn(), stop: vi.fn(async () => {}) }));
vi.mock('expo-speech-recognition', () => ({ ExpoSpeechRecognitionModule: {}, useSpeechRecognitionEvent: () => {} }));
import { buildLessons } from '../../src/content/lessons';
import { arabicLocale } from '../../src/lib/voice';

describe('spoken lessons', () => {
  it('only the lessons for what the farmer does', () => {
    const farm = buildLessons({ farms: true }, new Date(2026, 10, 15));
    expect(farm.every((l) => l.group === 'crops')).toBe(true);
    expect(farm.find((l) => l.title === 'القمح')?.text).toContain('تشرين الثاني');
    const poultry = buildLessons({ keeps_poultry: true });
    expect(poultry.map((l) => l.id)).toEqual(['hatch', 'layer-vacc']);
    const herd = buildLessons({ raises_livestock: true });
    expect(herd.some((l) => l.id === 'vacc-sheep')).toBe(true);
    expect(herd.some((l) => l.id === 'holstein')).toBe(true);
  });
  it('lessons are plain text, readable aloud', () => {
    for (const l of buildLessons({ farms: true, raises_livestock: true, keeps_poultry: true })) {
      expect(l.text.length).toBeGreaterThan(40);
      expect(l.text).not.toMatch(/[*#|<>]/);
      expect(l.text).not.toContain('undefined');
    }
  });
  it('Arabic voice of the country', () => {
    expect(arabicLocale('EG')).toBe('ar-EG');
    expect(arabicLocale('PS')).toBe('ar-SA');
    expect(arabicLocale(null)).toBe('ar-SA');
  });
});
