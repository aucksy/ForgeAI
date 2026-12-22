/**
 * F438 lab (owner, 19 Dec 2026): "You have two rows of pills. One let them select the body part or the muscle, and
 * another let them select the type of equipment ... I want to see these two rows of pills somehow used in the
 * current implementation." "Pick exercises" gets the routine "Add exercise" screen's two pill rows. Fails on the old
 * code: no equipment row, pickSections took no equipment, and there was no "All body parts" pill.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { CATALOG } from '@/tracker/catalog/exerciseCatalog';
import { partExercises } from '@/tracker/lib/partExercises';
import { ALL_GEAR_WORD, ALL_PARTS_WORD, GEAR_ORDER, noGearLine, pickGears, pickSections, pillScrollTo } from '@/tracker/lib/pickScreenData';
import { usePickStore } from '@/tracker/store/pickStore';

const LIBRARY = CATALOG.map((e) => ({
  id: e.key,
  name: e.name,
  muscles: { primary: [...e.primary], secondary: [...e.secondary] },
  catalogKey: e.key,
  equipment: e.equipment as string,
}));
const src = readFileSync(join(__dirname, '..', '..', 'src/app/session/pick.tsx'), 'utf8');

describe('F438 lab: the equipment row on "Pick exercises"', () => {
  it('his case: Chest and Arms, Dumbbell on -> every row in both sections is a dumbbell exercise, most common first', () => {
    const s = pickSections(LIBRARY, new Set(), ['chest', 'arm'], new Set(), 'dumbbell');
    expect(s.map((x) => x.part)).toEqual(['chest', 'arm']);
    for (const sec of s) {
      expect(sec.data.length).toBeGreaterThan(0);
      expect(sec.data.every((e) => e.equipment === 'dumbbell')).toBe(true);
      const order = partExercises(LIBRARY.filter((e) => e.equipment === 'dumbbell'), sec.part, new Set()).slice(0, sec.data.length);
      expect(sec.data.map((e) => e.id)).toEqual(order.map((e) => e.id));
    }
  });

  it('still works: no equipment chosen gives the same sections as before (5 each and See all)', () => {
    const before = pickSections(LIBRARY, new Set(), ['chest', 'arm'], new Set());
    const now = pickSections(LIBRARY, new Set(), ['chest', 'arm'], new Set(), null);
    expect(now).toEqual(before);
    expect(now.every((x) => x.data.length === 5 && x.more)).toBe(true);
  });

  it('negative: a part with none of that equipment keeps its heading with no rows and no See all', () => {
    const noCable = LIBRARY.filter((e) => e.equipment !== 'cable');
    const core = pickSections(noCable, new Set(), ['core'], new Set(), 'cable')[0];
    expect(core.part).toBe('core');
    expect(core.data).toEqual([]);
    expect(core.more).toBe(false);
    expect(noGearLine('core')).toBe('None of the core exercises use this equipment. Tap “All equipment” to see them again.');
  });

  it('the pills: only equipment some body-part exercise uses, in the routine screen order', () => {
    const g = pickGears(LIBRARY, new Set());
    expect(g.length).toBeGreaterThan(1);
    expect(g).toEqual(GEAR_ORDER.filter((x) => g.includes(x)));
    expect(g).toContain('dumbbell');
    expect(pickGears(LIBRARY.filter((e) => e.equipment !== 'cable'), new Set())).not.toContain('cable');
  });

  it('the words (member-words, 19 Dec 2026)', () => {
    expect(ALL_PARTS_WORD).toBe('All body parts');
    expect(ALL_GEAR_WORD).toBe('All equipment');
  });

  it('"All body parts" clears the ticks and keeps the picks', () => {
    usePickStore.setState({ parts: ['chest', 'arm'], picks: ['a', 'b'] });
    usePickStore.getState().clearParts();
    expect(usePickStore.getState().parts).toEqual([]);
    expect(usePickStore.getState().picks).toEqual(['a', 'b']);
    usePickStore.getState().clear();
  });

  it('release review, 22 Dec 2026: a chosen pill cut at the edge ("Dumb") is moved whole into view', () => {
    // Pixel width 360: Dumbbell starts at 270 and is 105 wide, so 15 + the 16 edge is missing.
    expect(pillScrollTo({ x: 270, w: 105 }, { x: 0, w: 360 }, 16)).toBe(31);
    // Cut on the left after a scroll.
    expect(pillScrollTo({ x: 16, w: 120 }, { x: 40, w: 360 }, 16)).toBe(0);
    // Negative: a whole pill never moves the row; an unmeasured row never moves.
    expect(pillScrollTo({ x: 150, w: 90 }, { x: 0, w: 360 }, 16)).toBeNull();
    expect(pillScrollTo({ x: 10, w: 90 }, { x: 0, w: 360 }, 16)).toBeNull();
    expect(pillScrollTo({ x: 270, w: 105 }, { x: 0, w: 0 }, 16)).toBeNull();
    expect(src).toContain('if (g) showGearPill(g);');
  });

  it('the screen draws both rows with hidden test names, and the search keeps the equipment', () => {
    expect(src).toContain('testID="pick-chip-all"');
    expect(src).toContain('testID="pick-gear-all"');
    expect(src).toContain('testID={`pick-gear-${g}`}');
    expect(src).toContain('testID={`pick-chip-${p}`}');
    expect(src).toContain('equipment: gear }');
    expect(src).toContain('pickSections(all, hidden, parts, expanded, gear)');
    expect(src).toContain('{noGearLine(section.part)}');
  });
});
