import { describe, expect, it } from 'vitest';
import { HOW_EC, HOW_OM, HOW_PH, HOW_TEXTURE, OM_LEVELS, omLevel } from '../../src/content/soilTests';

describe('soil test notes', () => {
  it('has a method for every value', () => {
    for (const h of [HOW_PH, HOW_EC, HOW_OM, HOW_TEXTURE]) { expect(h.best.length).toBeGreaterThan(20); expect(h.steps.length).toBeGreaterThan(0); }
  });
  it('organic matter choices map back to their level', () => {
    OM_LEVELS.forEach((l, i) => expect(omLevel(l.value)).toBe(i));
    expect(omLevel(null)).toBeNull();
    expect(omLevel(0.8)).toBe(0); expect(omLevel(3)).toBe(1); expect(omLevel(3.5)).toBe(2);
  });
});
