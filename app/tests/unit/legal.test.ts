import { describe, expect, it } from 'vitest';
import { PRIVACY, TERMS, TO_FILL, hasPlaceholders, type LegalDoc } from '../../src/content/legal';

const texts = (d: LegalDoc) => [d.title, d.updated, ...d.intro, ...d.sections.flatMap((s) => [s.heading, ...s.body])];

describe('privacy policy and terms', () => {
  for (const [name, docs] of [['privacy', PRIVACY], ['terms', TERMS]] as const) {
    it(`${name}: Arabic and English have the same sections`, () => {
      expect(docs.ar.sections.length).toBe(docs.en.sections.length);
      docs.ar.sections.forEach((s, i) => {
        expect(s.body.length).toBeGreaterThan(0);
        expect(s.body.length).toBe(docs.en.sections[i].body.length);
      });
    });
    it(`${name}: every placeholder is closed and marked the same way`, () => {
      for (const d of [docs.ar, docs.en]) {
        for (const t of texts(d)) {
          const open = t.split(TO_FILL).length - 1;
          if (open) expect(t.match(/\[TO FILL: [^\]]+\]/g)?.length).toBe(open);
        }
      }
    });
    it(`${name}: keys are unique (texts are used as React keys)`, () => {
      for (const d of [docs.ar, docs.en]) {
        expect(new Set(d.sections.map((s) => s.heading)).size).toBe(d.sections.length);
        for (const s of d.sections) expect(new Set(s.body).size).toBe(s.body.length);
      }
    });
  }
  it('the draft notice shows while anything is left to fill in', () => {
    expect(hasPlaceholders(PRIVACY.ar)).toBe(true);
    expect(hasPlaceholders({ title: 'x', updated: 'y', intro: [], sections: [] })).toBe(false);
  });
});
