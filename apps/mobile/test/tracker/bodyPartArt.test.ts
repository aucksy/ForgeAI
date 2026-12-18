/** F438 part A, task 2.1: the generated tile art covers 6 parts x 2 figures, each with a lit muscle. */
import { describe, expect, it } from 'vitest';

import { BODY_VIEWS } from '@/tracker/catalog/bodyMapPaths';
import { PART_ART } from '@/tracker/catalog/bodyPartArt';
import { PART_ORDER } from '@/tracker/store/pickStore';

describe('bodyPartArt', () => {
  for (const figure of ['male', 'female'] as const) {
    for (const part of PART_ORDER) {
      it(`${figure} ${part}: a crop, one flag per path of its view, at least one lit`, () => {
        const art = PART_ART[figure][part];
        expect(art).toBeDefined();
        expect(art.viewBox.split(' ')).toHaveLength(4);
        expect(art.lit).toHaveLength(BODY_VIEWS[figure][art.side].parts.length);
        expect(art.lit.some(Boolean)).toBe(true);
      });
    }
  }
  it('the lit paths are the part\'s own muscles (Back lights the back view)', () => {
    const back = PART_ART.male.back;
    expect(back.side).toBe('back');
    const regions = BODY_VIEWS.male.back.parts.filter((_, i) => back.lit[i]).map((p) => p.region);
    expect(new Set(regions)).toEqual(new Set(regions.filter((r) => ['lats', 'upper_back', 'traps', 'lower_back'].includes(r))));
  });
});
