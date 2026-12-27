/**
 * R-1277 (D-32): "What my gym can see" always has a way in, and each switch that is on can be switched off, also when the
 * gym has no leaderboard and also when the phone is offline. The page itself is drawn in gymSeesPage.test.ts.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { usesBannedWord } from '@/lib/words';
import { BOARD_WORDS } from '@/shop/boardWords';
import { gymSeesParts, gymSeesSub, type GymSeesInput, type GymSeesParts } from '@/shop/gymSeesParts';

const src = (f: string): string => readFileSync(resolve(__dirname, '../../src', f), 'utf8');
/** Every question has ended with no answer (offline), and each switch is off. */
const QUIET: GymSeesInput = {
  board: 'none', matesLive: false, nameOn: false, sharing: false, trainersOn: false, machinesOn: false, machines: null, machinesAsked: true, trainer: false, ended: true,
};
const NONE: GymSeesParts = { card: false, name: false, mates: false, machines: false, trainers: false, notLive: false, nothing: false, asking: false };

describe('a gym with no leaderboard', () => {
  const HIDDEN: GymSeesInput = { ...QUIET, board: 'hidden', machines: false };

  it('that has the trainer view: the trainers switch, and that the leaderboard is not switched on', () => {
    expect(gymSeesParts({ ...HIDDEN, trainer: true })).toEqual({ ...NONE, trainers: true, notLive: true });
  });

  it('with Busy machines on: its switch shows, also when the member switched it off', () => {
    expect(gymSeesParts({ ...HIDDEN, machines: true })).toEqual({ ...NONE, card: true, machines: true, notLive: true });
  });

  it('with Busy machines off: no switch for it, though the choice of the member is on', () => {
    expect(gymSeesParts({ ...HIDDEN, machinesOn: true })).toEqual({ ...NONE, notLive: true });
  });

  it('the row in Settings shows, with a line that is true', () => {
    expect(gymSeesSub(false, false)).toBe('What you share with your gym');
    expect(gymSeesSub(false, true)).toBe('What you share with your gym');
    const rows = src('components/settings/GymSettings.tsx');
    expect(rows).toContain('gymSeesSub(boardLive, showName)');
    // The row hangs on nothing: it is there for each member with a gym.
    expect(rows).not.toMatch(/\{boardLive \? \(/);
  });
});

describe('the phone is offline', () => {
  it('each switch that is on shows', () => {
    expect(gymSeesParts({ ...QUIET, nameOn: true })).toEqual({ ...NONE, card: true, name: true });
    expect(gymSeesParts({ ...QUIET, trainersOn: true })).toEqual({ ...NONE, trainers: true });
    expect(gymSeesParts({ ...QUIET, machinesOn: true })).toEqual({ ...NONE, card: true, machines: true });
  });

  it('gym mates: the name switch shows with it, because its line names that switch', () => {
    expect(gymSeesParts({ ...QUIET, sharing: true })).toEqual({ ...NONE, card: true, name: true, mates: true });
  });

  it('nothing is on: the page says what to do, and nothing about the leaderboard (nobody knows)', () => {
    expect(gymSeesParts(QUIET)).toEqual({ ...NONE, nothing: true });
    expect(BOARD_WORDS.nothingToSwitch).toBe(
      'There is nothing to switch on or off here right now. If your phone is offline, open this page again when you are online.',
    );
    expect(usesBannedWord(BOARD_WORDS.nothingToSwitch)).toBe(false);
  });
});

describe('the gym has not answered yet', () => {
  it('no switch is on: the page says that it asks, never "nothing" too early', () => {
    expect(BOARD_WORDS.asking).toBe('Asking your gym…');
    expect(gymSeesParts({ ...QUIET, board: 'waiting', ended: false })).toEqual({ ...NONE, asking: true });
    expect(gymSeesParts({ ...QUIET, board: 'waiting' })).toEqual({ ...NONE, asking: true });
    expect(gymSeesParts({ ...QUIET, ended: false })).toEqual({ ...NONE, asking: true });
  });

  it('a switch that is on shows at once', () => {
    expect(gymSeesParts({ ...QUIET, board: 'waiting', ended: false, trainersOn: true })).toEqual({ ...NONE, trainers: true });
    // The gym may still say that it has no Busy machines.
    expect(gymSeesParts({ ...QUIET, board: 'waiting', machinesAsked: false, ended: false, machinesOn: true })).toEqual({ ...NONE, asking: true });
  });
});

describe('the question about Busy machines ended with no answer (code read, 28 Dec 2026)', () => {
  it('its switch shows while it is on, whatever the leaderboard answered: the next answer of the gym would send', () => {
    for (const board of ['waiting', 'live', 'hidden', 'none'] as const) {
      expect([board, gymSeesParts({ ...QUIET, board, machinesOn: true }).machines]).toEqual([board, true]);
      expect([board, gymSeesParts({ ...QUIET, board }).machines]).toEqual([board, false]);
      // Not asked to the end: the gym may still say that it has none.
      expect([board, gymSeesParts({ ...QUIET, board, machinesOn: true, machinesAsked: false }).machines]).toEqual([board, false]);
      expect([board, gymSeesParts({ ...QUIET, board, machinesOn: true, machines: false }).machines]).toEqual([board, false]);
    }
  });
});

describe('a gym with a leaderboard (as before)', () => {
  const live: GymSeesInput = { ...QUIET, board: 'live', machines: false, machinesOn: true };

  it('the name switch, and the other switches that the gym has', () => {
    expect(gymSeesParts(live)).toEqual({ ...NONE, card: true, name: true });
    expect(gymSeesParts({ ...live, matesLive: true, machines: true, trainer: true })).toEqual({ ...NONE, card: true, name: true, mates: true, machines: true, trainers: true });
    expect(gymSeesParts({ ...live, sharing: true })).toEqual({ ...NONE, card: true, name: true, mates: true });
  });

  it('the line of the row', () => {
    expect(gymSeesSub(true, true)).toBe(BOARD_WORDS.seesRowSubOn);
    expect(gymSeesSub(true, false)).toBe(BOARD_WORDS.seesRowSub);
  });
});
