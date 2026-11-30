/**
 * R-699 (G5 review): the "See each exercise" link on the workout summary's kg card and on the "against last
 * time" note carries no count. The count came from the compared rows, which also hold exercises left out today,
 * so "See each exercise (6)" sat under a workout of 5. This locks the fix on both links.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const read = (p: string): string => readFileSync(join(__dirname, '../..', p), 'utf8');

describe('R-699: the "See each exercise" link shows no count', () => {
  for (const f of ['src/tracker/components/KgHeroCard.tsx', 'src/tracker/components/CompareNote.tsx']) {
    it(f, () => {
      const text = read(f);
      expect(text).toContain("'See each exercise'");
      expect(text).not.toMatch(/See each exercise \(/);
      expect(text).not.toMatch(/See each exercise[^\n]*rows\.length/);
    });
  }
});
