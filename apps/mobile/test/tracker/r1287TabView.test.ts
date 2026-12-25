/**
 * R-1287 (task 1.4, design 3.3): what the Workout tab draws, as one decision without a screen. The table of the
 * design row by row: the open workout first, one grey place while the phone does not answer, a way to train after
 * 3 seconds at the latest, and never a guess about a workout that nobody has read yet.
 */
import { describe, expect, it } from 'vitest';

import { PLACE_FAIL_MS, type Phase } from '@/lib/firstView';
import { workoutTabView, type TabFacts } from '@/tracker/lib/workoutTabView';

const OK = { up: 'ok', kinds: 'ok', folders: 'ok' } as const;
const WAIT = { up: 'wait', kinds: 'wait', folders: 'wait' } as const;
const facts = (f: Partial<TabFacts> = {}): TabFacts => ({
  phase: 'shown',
  msSinceOpen: 400,
  answers: OK,
  draft: 'none',
  saved: 'none',
  notice: null,
  wod: false,
  ...f,
});
const PHASES: Phase[] = ['quiet', 'grey', 'shown'];

describe('the phases', () => {
  it('quiet: the title and the heading only', () => {
    expect(workoutTabView(facts({ phase: 'quiet', msSinceOpen: 100, answers: WAIT, draft: 'reading', notice: 'whatsNew', wod: true }))).toEqual({
      upNext: 'nothing', card: null, bodyPart: 'nothing', routines: 'nothing', savedCard: false, notice: null, wod: false, above: false,
    });
  });
  it('grey: one grey place and the grey bars, no card yet', () => {
    expect(workoutTabView(facts({ phase: 'grey', msSinceOpen: 400, answers: WAIT, draft: 'reading', notice: 'whatsNew', wod: true }))).toEqual({
      upNext: 'grey', card: null, bodyPart: 'nothing', routines: 'bars', savedCard: false, notice: null, wod: false, above: false,
    });
  });
  it('shown and all answered: everything', () => {
    expect(workoutTabView(facts({ notice: 'whatsNew', wod: true }))).toEqual({
      upNext: 'card', card: 'plan', bodyPart: 'drawn', routines: 'list', savedCard: false, notice: 'whatsNew', wod: true, above: true,
    });
  });
});

describe('an open workout comes first', () => {
  it.each(PHASES)('opening or active in the phase "%s": Resume at once, no body-part card, no workout of the gym', (phase) => {
    for (const draft of ['opening', 'active'] as const) {
      const v = workoutTabView(facts({ phase, draft, answers: WAIT, msSinceOpen: 0, wod: true }));
      expect(v.upNext).toBe('card');
      expect(v.card).toBe('open');
      expect(v.bodyPart).toBe('nothing');
      expect(v.wod).toBe(false);
    }
  });
  it.each(PHASES)('an edit left open in the phase "%s": its card at once', (phase) => {
    const v = workoutTabView(facts({ phase, draft: 'editing', answers: WAIT }));
    expect([v.upNext, v.card, v.bodyPart]).toEqual(['card', 'editing', 'nothing']);
  });
  it('failed reads never take Resume away', () => {
    const v = workoutTabView(facts({ draft: 'opening', answers: { up: 'failed', kinds: 'failed', folders: 'failed' }, msSinceOpen: 9000 }));
    expect([v.upNext, v.card, v.routines]).toEqual(['card', 'open', 'failed']);
  });
});

describe('the saved workout is slow to read', () => {
  it('never "Start" while nobody knows whether one is open: the place stays grey, also after 3 seconds', () => {
    for (const phase of PHASES) {
      for (const msSinceOpen of [0, 900, PLACE_FAIL_MS, 60_000]) {
        const v = workoutTabView(facts({ phase, msSinceOpen, draft: 'reading' }));
        expect(v.card).toBeNull();
        expect(v.upNext).toBe(phase === 'quiet' ? 'nothing' : 'grey');
        expect(v.savedCard).toBe(false);
      }
    }
  });
  it('the ways to train below it are there', () => {
    const v = workoutTabView(facts({ draft: 'reading', msSinceOpen: 900 }));
    expect([v.bodyPart, v.routines]).toEqual(['drawn', 'list']);
  });
  it('"Your earlier workout is saved" only when the phone knows it, then in each phase', () => {
    for (const phase of PHASES) {
      expect(workoutTabView(facts({ phase, saved: 'unread' })).savedCard).toBe(true);
      expect(workoutTabView(facts({ phase, saved: 'kept' })).savedCard).toBe(true);
      expect(workoutTabView(facts({ phase, saved: 'none', draft: 'reading', msSinceOpen: 9000 })).savedCard).toBe(false);
    }
  });
});

describe('one read is late, each one alone', () => {
  it.each(['up', 'kinds'] as const)('"%s": the one grey place, and the body-part card waits', (key) => {
    const v = workoutTabView(facts({ answers: { ...OK, [key]: 'wait' }, msSinceOpen: 800 }));
    expect([v.upNext, v.card, v.bodyPart, v.routines]).toEqual(['grey', null, 'nothing', 'list']);
  });
  it('"folders": the grey bars under Routines, and a grey place for a body-part card that needs the routines', () => {
    const v = workoutTabView(facts({ answers: { ...OK, folders: 'wait' }, msSinceOpen: 800 }));
    expect([v.upNext, v.card, v.bodyPart, v.routines]).toEqual(['card', 'plan', 'grey', 'bars']);
  });
  it('just before 3 seconds it still waits', () => {
    const v = workoutTabView(facts({ answers: WAIT, msSinceOpen: PLACE_FAIL_MS - 1 }));
    expect([v.upNext, v.bodyPart, v.routines]).toEqual(['grey', 'nothing', 'bars']);
  });
});

describe('the way to train never stays away', () => {
  it('after 3 seconds without an answer: no Up next, the card "Train by body part", "Couldn\'t load your routines"', () => {
    const v = workoutTabView(facts({ answers: WAIT, msSinceOpen: PLACE_FAIL_MS }));
    expect([v.upNext, v.card, v.bodyPart, v.routines]).toEqual(['nothing', null, 'drawn', 'failed']);
  });
  it.each([
    ['up', ['nothing', null, 'drawn', 'list']],
    ['kinds', ['card', 'plan', 'drawn', 'list']],
    ['folders', ['card', 'plan', 'drawn', 'failed']],
  ] as const)('"%s" alone, late or failed: its own place only', (key, want) => {
    for (const f of [facts({ answers: { ...OK, [key]: 'wait' }, msSinceOpen: PLACE_FAIL_MS }), facts({ answers: { ...OK, [key]: 'failed' }, msSinceOpen: 200 })]) {
      const v = workoutTabView(f);
      expect([v.upNext, v.card, v.bodyPart, v.routines]).toEqual(want);
    }
  });
});
