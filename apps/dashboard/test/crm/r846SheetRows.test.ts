/**
 * R-846 (C-84): the Quick buttons sheet lists the chosen buttons first, in the order Today shows them, then the
 * rest in catalogue order, so an arrow press visibly moves the row. A double tap cannot tick the row that slid
 * under the finger; a screen reader hears the new place.
 *
 * Tests first (G3): written before the build as expected-to-fail; the build turns them into plain tests.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import * as Q from '../../src/crm/logic/quickActions';
import { MAX_QUICK, QUICK_ACTIONS, moveQuick, normalizeQuick, toggleQuick, type QuickAction, type QuickActionId } from '../../src/crm/logic/quickActions';

interface SheetRow {
  action: QuickAction;
  on: boolean;
  at: number;
  groupStart: boolean;
}
// Built by R-846; read loosely so this file type-checks before the build.
const L = Q as unknown as {
  sheetRows: (ids: readonly QuickActionId[]) => SheetRow[];
  acceptToggle: (last: { id: QuickActionId; at: number } | null, id: QuickActionId, now: number) => boolean;
  placeWords: (label: string, ids: readonly QuickActionId[], id: QuickActionId) => string;
};
const sheetRows = (ids: readonly QuickActionId[]) => L.sheetRows(ids);
const labels = (ids: readonly QuickActionId[]) => sheetRows(ids).map((r) => r.action.label);
const CATALOGUE = QUICK_ACTIONS.map((a) => a.id);

describe('R-846 the sheet rows', () => {
  it.fails('S1 saved order first, then the rest in catalogue order', () => {
    expect(labels(['shop', 'dues'])).toEqual([
      'Shop orders', 'Collect dues', 'New member', 'Check in', 'New enquiry', 'Add expense', 'Invite poster', 'Workout plans',
    ]);
  });

  it.fails('S2 move up is seen: Shop orders above Check in', () => {
    const ids = moveQuick(normalizeQuick(null), 'shop', -1);
    expect(labels(ids).slice(0, 4)).toEqual(['New member', 'Collect dues', 'Shop orders', 'Check in']);
  });

  it.fails('S3 tick appends under the last chosen row, untick returns it to its catalogue place', () => {
    const ticked = toggleQuick(normalizeQuick(null), 'expense');
    expect(labels(ticked).slice(0, 6)).toEqual(['New member', 'Collect dues', 'Check in', 'Shop orders', 'Add expense', 'New enquiry']);
    const back = toggleQuick(ticked, 'expense');
    expect(labels(back)).toEqual(labels(normalizeQuick(null)));
    expect(labels(back).slice(4)).toEqual(['New enquiry', 'Add expense', 'Invite poster', 'Workout plans']);
  });

  it.fails('N2 on only for chosen rows; at is the place in the saved order', () => {
    const rows = sheetRows(['check-in', 'new-member']);
    expect(rows.map((r) => r.on)).toEqual([true, true, false, false, false, false, false, false]);
    expect(rows.map((r) => r.at)).toEqual([0, 1, -1, -1, -1, -1, -1, -1]);
  });

  it.fails('N7 groupStart only between two groups (not with nothing chosen, not with everything chosen)', () => {
    expect(sheetRows(['dues']).map((r) => r.groupStart)).toEqual([false, true, false, false, false, false, false, false]);
    expect(sheetRows([]).some((r) => r.groupStart)).toBe(false);
    // Six chosen: the two left over still sit under a line.
    expect(sheetRows(CATALOGUE.slice(0, MAX_QUICK)).findIndex((r) => r.groupStart)).toBe(MAX_QUICK);
  });

  it.fails('N1 200 random tick and move steps: chosen rows = saved order, the rest in catalogue order, none lost or repeated', () => {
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
  it.fails('N5 acceptToggle: a different row within 500 ms is ignored; the same row, or later, is taken', () => {
    expect(L.acceptToggle(null, 'dues', 1000)).toBe(true);
    expect(L.acceptToggle({ id: 'expense', at: 1000 }, 'new-enquiry', 1200)).toBe(false);
    expect(L.acceptToggle({ id: 'expense', at: 1000 }, 'expense', 1200)).toBe(true);
    expect(L.acceptToggle({ id: 'expense', at: 1000 }, 'new-enquiry', 1500)).toBe(true);
  });

  it.fails('N8 placeWords: the new place, or not on Today', () => {
    expect(L.placeWords('Shop orders', ['new-member', 'dues', 'shop', 'check-in'], 'shop')).toBe('Shop orders, place 3 of 4');
    expect(L.placeWords('Add expense', ['new-member'], 'expense')).toBe('Add expense, not on Today');
  });

  it.fails('N6 the sheet draws sheetRows, not the fixed catalogue list', () => {
    const src = readFileSync(fileURLToPath(new URL('../../src/crm/ui/QuickActions.tsx', import.meta.url)), 'utf8');
    expect(src).toMatch(/sheetRows\(ids\)\.map/);
    expect(src).not.toMatch(/QUICK_ACTIONS\.map/);
  });
});
