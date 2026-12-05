/**
 * R-846 (C-84): the Quick buttons sheet lists the chosen buttons first, in the order Today shows them, then the
 * rest in catalogue order, so an arrow press visibly moves the row. A double tap cannot tick the row that slid
 * under the finger; a screen reader hears the new place.
 *
 * Written first (G3) as expected-to-fail; plain tests since the build (G4).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  MAX_QUICK,
  QUICK_ACTIONS,
  acceptToggle,
  moveQuick,
  normalizeQuick,
  placeWords,
  sheetRows,
  toggleQuick,
  type QuickActionId,
} from '../../src/crm/logic/quickActions';
import * as QA from '../../src/crm/logic/quickActions';

const labels = (ids: readonly QuickActionId[]) => sheetRows(ids).map((r) => r.action.label);
const CATALOGUE = QUICK_ACTIONS.map((a) => a.id);

describe('R-846 the sheet rows', () => {
  it('S1 saved order first, then the rest in catalogue order', () => {
    expect(labels(['shop', 'dues'])).toEqual([
      'Shop orders', 'Collect dues', 'New member', 'Check in', 'New enquiry', 'Add expense', 'Invite poster', 'Workout plans',
    ]);
  });

  it('S2 move up is seen: Shop orders above Check in', () => {
    const ids = moveQuick(normalizeQuick(null), 'shop', -1);
    expect(labels(ids).slice(0, 4)).toEqual(['New member', 'Collect dues', 'Shop orders', 'Check in']);
  });

  it('S3 tick appends under the last chosen row, untick returns it to its catalogue place', () => {
    const ticked = toggleQuick(normalizeQuick(null), 'expense');
    expect(labels(ticked).slice(0, 6)).toEqual(['New member', 'Collect dues', 'Check in', 'Shop orders', 'Add expense', 'New enquiry']);
    const back = toggleQuick(ticked, 'expense');
    expect(labels(back)).toEqual(labels(normalizeQuick(null)));
    expect(labels(back).slice(4)).toEqual(['New enquiry', 'Add expense', 'Invite poster', 'Workout plans']);
  });

  it('N2 on only for chosen rows; at is the place in the saved order', () => {
    const rows = sheetRows(['check-in', 'new-member']);
    expect(rows.map((r) => r.on)).toEqual([true, true, false, false, false, false, false, false]);
    expect(rows.map((r) => r.at)).toEqual([0, 1, -1, -1, -1, -1, -1, -1]);
  });

  it('N7 groupStart only between two groups (not with nothing chosen, not with everything chosen)', () => {
    expect(sheetRows(['dues']).map((r) => r.groupStart)).toEqual([false, true, false, false, false, false, false, false]);
    expect(sheetRows([]).some((r) => r.groupStart)).toBe(false);
    // Six chosen: the two left over still sit under a line.
    expect(sheetRows(CATALOGUE.slice(0, MAX_QUICK)).findIndex((r) => r.groupStart)).toBe(MAX_QUICK);
  });

  it('N1 200 random tick and move steps: chosen rows = saved order, the rest in catalogue order, none lost or repeated', () => {
    let seed = 846;
    const rnd = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    let ids = normalizeQuick(null);
    for (let step = 0; step < 200; step++) {
      const id = CATALOGUE[rnd(CATALOGUE.length)]!;
      const kind = rnd(3);
      ids = kind === 0 ? toggleQuick(ids, id) : moveQuick(ids, id, kind === 1 ? -1 : 1);
      const rows = sheetRows(ids);
      expect(rows).toHaveLength(CATALOGUE.length);
      expect(new Set(rows.map((r) => r.action.id)).size).toBe(CATALOGUE.length);
      expect(rows.filter((r) => r.on).map((r) => r.action.id)).toEqual(ids);
      expect(rows.slice(0, ids.length).every((r) => r.on)).toBe(true);
      const rest = rows.filter((r) => !r.on).map((r) => r.action.id);
      expect(rest).toEqual(CATALOGUE.filter((x) => !ids.includes(x)));
    }
  });
});

describe('R-846 taps and the screen reader', () => {
  it('N5 acceptToggle: a different row within 500 ms is ignored; the same row, or later, is taken', () => {
    expect(acceptToggle(null, 'dues', 1000)).toBe(true);
    expect(acceptToggle({ id: 'expense', at: 1000 }, 'new-enquiry', 1200)).toBe(false);
    expect(acceptToggle({ id: 'expense', at: 1000 }, 'expense', 1200)).toBe(true);
    expect(acceptToggle({ id: 'expense', at: 1000 }, 'new-enquiry', 1500)).toBe(true);
  });

  // Code review (high), 3 Dec 2026: two quick taps on one arrow moved the row and then moved it back, because the
  // second tap landed on the arrow of the row that slid under the finger. The second tap now moves the same row on.
  it('moveTarget: a quick second tap in the same direction moves the row that just moved', () => {
    const { moveTarget } = QA;
    expect(moveTarget(null, 'new-member', 1, 1000)).toBe('new-member');
    expect(moveTarget({ id: 'new-member', dir: 1, at: 1000 }, 'dues', 1, 1200)).toBe('new-member');
    expect(moveTarget({ id: 'new-member', dir: 1, at: 1000 }, 'dues', -1, 1200)).toBe(null);
    expect(moveTarget({ id: 'new-member', dir: 1, at: 1000 }, 'dues', 1, 1600)).toBe('dues');
    expect(moveTarget({ id: 'new-member', dir: 1, at: 1000 }, 'new-member', -1, 1200)).toBe('new-member');
  });

  it('N8 placeWords: the new place, or not on Today', () => {
    expect(placeWords('Shop orders', ['new-member', 'dues', 'shop', 'check-in'], 'shop')).toBe('Shop orders, place 3 of 4');
    expect(placeWords('Add expense', ['new-member'], 'expense')).toBe('Add expense, not on Today');
  });

  it('N6 the sheet draws sheetRows, not the fixed catalogue list', () => {
    const src = readFileSync(fileURLToPath(new URL('../../src/crm/ui/QuickActions.tsx', import.meta.url)), 'utf8');
    expect(src).toMatch(/sheetRows\(ids\)\.map/);
    expect(src).not.toMatch(/QUICK_ACTIONS\.map/);
  });

  // R-921: a tap from before Done never steers a tap after "Change buttons" opens the sheet again. CI 47562527391
  // (attempt 1): a keyboard move of Shop orders, Done, reopen and a tap on New member's arrow inside 500 ms moved
  // Shop orders on, because the last move outlived the closed sheet. Code review: the screen-reader line did too.
  it('R-921 the sheet opens only through openSheet, which forgets every memory of the last open', () => {
    const src = readFileSync(fileURLToPath(new URL('../../src/crm/ui/QuickActions.tsx', import.meta.url)), 'utf8');
    expect(src.match(/setEditing\(true\)/g), 'one place opens the sheet').toHaveLength(1);
    const body = src.match(/const openSheet = \(\) => \{([\s\S]*?)\r?\n  \};/);
    expect(body, 'openSheet is a block').not.toBeNull();
    for (const reset of [/lastMove\.current = null;/, /lastTick\.current = null;/, /setSaid\(''\);/, /setFocusNext\(null\);/]) {
      expect(body![1]).toMatch(reset);
    }
    expect(body![1].trim().endsWith('setEditing(true);'), 'the sheet opens after the memories are cleared').toBe(true);
    expect(src).toMatch(/onClick=\{openSheet\}/);
  });
});
