/**
 * R-1000 (A-63, 12 Dec 2026): "Set up your gym" ticks kept with the gym. The merge the admin app runs between this
 * browser's copy and the gym server's (the same rules as supabase 0155 owner_save_setup_state): ticks only add; link
 * shared only turns on; "move this list down" and "Not now" each take the newer change by their own time; a field never
 * changed on this browser (no time) never beats a set one (G2 A5).
 */
import { describe, expect, it } from 'vitest';

import { EMPTY_SETUP, mergeSetup, sameSetup, setupFromServer, stampChanges, type SetupState } from '../../src/crm/logic/setupState';

const s = (p: Partial<SetupState>): SetupState => ({ ...EMPTY_SETUP, ...p });

describe('the server answer', () => {
  it('reads a good answer and drops what is odd', () => {
    expect(setupFromServer({ ticked: ['staff', 'poster', 'members', 3], hidden: true, hiddenAt: 5, pageNotNow: false, pageNotNowAt: 0, linkShared: true })).toEqual(
      s({ ticked: ['poster', 'staff'], hidden: true, hiddenAt: 5, linkShared: true }),
    );
    expect(setupFromServer(null)).toBeNull();
    expect(setupFromServer('x')).toBeNull();
    expect(setupFromServer([])).toBeNull();
  });
});

describe('R-1424: the tick of a skipped location step', () => {
  it('S8: it is read, kept and added like every hand tick; the mark of the server is no part of the choices', () => {
    const answer = setupFromServer({ ticked: ['location', 'poster'], hidden: false, hiddenAt: 0, pageNotNow: false, pageNotNowAt: 0, linkShared: false, locationTick: true });
    expect(answer).toEqual(s({ ticked: ['location', 'poster'] }));
    expect(mergeSetup(s({ ticked: ['location'] }), s({ ticked: ['brand'] })).ticked).toEqual(['brand', 'location']);
  });
});

describe('the merge', () => {
  it('ticks only add, from both sides', () => {
    expect(mergeSetup(s({ ticked: ['staff'] }), s({ ticked: ['brand', 'poster'] })).ticked).toEqual(['brand', 'poster', 'staff']);
  });

  it('a fresh phone (nothing chosen) never undoes the laptop\'s choices', () => {
    const laptop = s({ ticked: ['staff'], hidden: true, hiddenAt: 1000, pageNotNow: true, pageNotNowAt: 900, linkShared: true });
    const fresh = s({});
    expect(mergeSetup(fresh, laptop)).toEqual(laptop);
    expect(mergeSetup(laptop, fresh)).toEqual(laptop);
  });

  it('the newer change wins, each field by its own time', () => {
    const a = s({ hidden: true, hiddenAt: 1000, pageNotNow: false, pageNotNowAt: 3000 });
    const b = s({ hidden: false, hiddenAt: 2000, pageNotNow: true, pageNotNowAt: 2500 });
    const m = mergeSetup(a, b);
    expect(m.hidden).toBe(false);
    expect(m.hiddenAt).toBe(2000);
    expect(m.pageNotNow).toBe(false);
    expect(m.pageNotNowAt).toBe(3000);
  });

  it('link shared only turns on', () => {
    expect(mergeSetup(s({ linkShared: true }), s({ linkShared: false })).linkShared).toBe(true);
  });

  it('is the same both ways round (two devices agree)', () => {
    const a = s({ ticked: ['brand'], hidden: true, hiddenAt: 7, linkShared: false });
    const b = s({ ticked: ['timings'], pageNotNow: true, pageNotNowAt: 9, linkShared: true });
    expect(sameSetup(mergeSetup(a, b), mergeSetup(b, a))).toBe(true);
  });
});

describe('a change on this browser gets its time', () => {
  it('only the field that changed is stamped', () => {
    const before = s({ hidden: false, hiddenAt: 0, pageNotNow: true, pageNotNowAt: 50 });
    const after = stampChanges(before, s({ hidden: true, hiddenAt: 0, pageNotNow: true, pageNotNowAt: 50 }), 1234);
    expect(after.hiddenAt).toBe(1234);
    expect(after.pageNotNowAt).toBe(50);
  });
  it('a tick alone stamps nothing', () => {
    const before = s({});
    expect(stampChanges(before, s({ ticked: ['staff'] }), 99)).toEqual(s({ ticked: ['staff'] }));
  });
});
