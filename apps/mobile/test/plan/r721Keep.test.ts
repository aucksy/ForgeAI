/**
 * R-721, found by G2 (docs/designs/R-721.md section 2, items 18-22): places written while the plan switch was off
 * that would hurt a member once it is on.
 * 18. A gym server error (or a retyped name, or a shared number) must not wipe gym Plus; only "not on the gym's
 *     list" or "no number linked" clear it.
 * 19. A member already in the gym who proves their number in Find my gym gets Plus at once (the invite screen for
 *     the same gym hands the proof in).
 * 20. The watch lock never arrives in the middle of an open workout; an unlock goes at once.
 * 21. The admin app's words name the routine limit among the extras.
 * 22. What's new can mark a line Android-only; the Plus help article says "On Android phones" (Find my gym's article
 *     is for every phone since R-1060 and names no Plus and no price).
 * Plus: Find my gym's own words match the privacy notice (one reply may come; the check is kept 2 days).
 * Tests first (G3): it.fails until the build.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { MembershipAnswer } from '@/shop/membership';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const MOBILE = join(__dirname, '..', '..');
const SRC = join(MOBILE, 'src');
const REPO = join(MOBILE, '..', '..');
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8');
const readRepo = (p: string): string => readFileSync(join(REPO, p), 'utf8');

/** The text of one entry in a list of objects keyed by `id: '<id>'` (up to the next `id: '`). */
function block(text: string, id: string): string {
  const at = text.indexOf(`id: '${id}'`);
  if (at < 0) return '';
  const next = text.indexOf("id: '", at + 5);
  return text.slice(at, next < 0 ? undefined : next);
}

const PREV = { memberId: 'm1', gymName: 'Iron Temple', endsOn: '2027-01-31', lockAfterEnd: true };
const err = (problem: string): MembershipAnswer => ({ ok: false, problem, gymName: 'Iron Temple' }) as MembershipAnswer;
const okAnswer: MembershipAnswer = {
  ok: true,
  gymName: 'Iron Temple',
  memberName: 'Test Member',
  day: '2026-12-15',
  current: { startsOn: '2026-12-01', endsOn: '2027-02-28' } as Any,
  next: null,
  lastEndedOn: null,
  visitsThisMonth: 3,
};

describe('R-721 item 18: gym Plus survives an answer that says nothing about the membership', () => {
  it('server offline, a retyped name or a shared number keep the last gym facts; the rest clear them', async () => {
    const P: Any = await import('@/plan/memberPlan');
    for (const problem of ['GYM_NOT_ONLINE', 'NAME_MISMATCH', 'SHARED_NUMBER']) {
      expect([problem, P.gymAfterAnswer(PREV, 'm1', err(problem), true)]).toEqual([problem, PREV]);
    }
    for (const problem of ['NOT_ON_ROSTER', 'NO_PHONE']) {
      expect([problem, P.gymAfterAnswer(PREV, 'm1', err(problem), true)]).toEqual([problem, null]);
    }
    // Kept only for the same gym link; nothing to keep = nothing.
    expect(P.gymAfterAnswer(PREV, 'm2', err('GYM_NOT_ONLINE'), true)).toBeNull();
    expect(P.gymAfterAnswer(null, 'm1', err('GYM_NOT_ONLINE'), true)).toBeNull();
    // A good answer is read as before.
    expect(P.gymAfterAnswer(PREV, 'm1', okAnswer, true)).toEqual({ memberId: 'm1', gymName: 'Iron Temple', endsOn: '2027-02-28', lockAfterEnd: true });
  });

  it('the store uses it', () => {
    expect(read('plan/memberPlanStore.ts')).toMatch(/gymAfterAnswer\(/);
  });
});

describe('R-721 item 19: Find my gym for a gym the member is already in', () => {
  it('the "already in" screen hands the number proof in', () => {
    expect(read('shop/InviteScreen.tsx')).toMatch(/claimIfJoined\(/);
  });
});

describe('R-721 item 20: no watch lock in the middle of a workout', () => {
  it('a lock waits while a workout is open; an unlock goes at once; nothing repeats', async () => {
    const P: Any = await import('@/plan/memberPlan');
    // [locked now, last sent, workout open] -> what to send
    const rows: [boolean, 'locked' | 'open' | null, boolean, 'lock' | 'unlock' | null][] = [
      [true, 'open', true, null],
      [true, null, true, null],
      [true, 'open', false, 'lock'],
      [true, null, false, 'lock'],
      [true, 'locked', false, null],
      [false, 'locked', true, 'unlock'],
      [false, 'locked', false, 'unlock'],
      [false, null, true, 'unlock'],
      [false, 'open', true, null],
      [false, 'open', false, null],
    ];
    for (const [locked, last, open, want] of rows) expect([locked, last, open, P.watchLockMove(locked, last, open)]).toEqual([locked, last, open, want]);
  });

  it('the plan sync asks whether a workout is open and checks again when it ends', () => {
    const s = read('plan/planSync.ts');
    expect(s).toMatch(/watchLockMove\(/);
    expect(s).toMatch(/useActiveWorkout/);
  });
});

describe('R-721 item 21: the admin app names the routine limit among the extras', () => {
  it('the lock card, its What\'s new line and its help article', () => {
    expect(readRepo('apps/dashboard/src/crm/logic/plusLock.ts')).toMatch(/routines/i);
    expect(block(readRepo('apps/dashboard/src/crm/logic/whatsNew.ts'), 'pending-plus-lock')).toMatch(/routines/i);
    expect(block(readRepo('deploy/panel/helpArticles.js'), 'plus-lock-admin')).toMatch(/routines/i);
  });
});

describe('R-721 item 22: Plus words never reach an iPhone member', () => {
  it('a What\'s new line can be Android-only', async () => {
    const W: Any = await import('@/lib/whatsNew');
    const lines = [{ text: 'a', androidOnly: true }, { text: 'b' }];
    expect(W.linesForPhone(lines, true).map((l: { text: string }) => l.text)).toEqual(['b']);
    expect(W.linesForPhone(lines, false).map((l: { text: string }) => l.text)).toEqual(['a', 'b']);
  });

  it('the Plus help article starts "On Android phones" and names no price', () => {
    const b = block(readRepo('deploy/panel/helpArticles.js'), 'mettleup-plus');
    expect(b).not.toBe('');
    expect(/On Android phones/.test(b)).toBe(true);
    // R-1405, R-1408: the gift stands there only for a member who sees the offer, with no number of places; it is not the price "for life".
    expect(b).toContain('If you see the free-for-life offer, finish 4 workouts in the app to get it.');
    expect(b).not.toMatch(/first 200/);
    expect(/₹|a month|a year|for life/.test(b)).toBe(false);
  });

  // R-1060: Find my gym now works on iPhone too, so its article is for every phone: it names no Plus and no price
  // (an iPhone member never reads a Plus promise there), and it no longer says "On Android phones".
  it('the Find my gym help article names no Plus and no price, on any phone', () => {
    const b = block(readRepo('deploy/panel/helpArticles.js'), 'find-my-gym-by-number');
    expect(b).not.toBe('');
    expect(/\bPlus\b/.test(b)).toBe(false);
    expect(/On Android phones/.test(b)).toBe(false);
    expect(/₹|a month|a year|for life/.test(b)).toBe(false);
  });
});

describe('R-721 Find my gym words match the privacy notice', () => {
  it('no "we never message you", no "not kept"; the 2-day keep is named', async () => {
    const F: Any = await import('@/shop/findGym');
    expect(F.FIND_GYM.how).not.toMatch(/never message you/i);
    expect(F.FIND_GYM.privacy).not.toMatch(/not kept/i);
    // R-1060 (D22): the line says what is true: the number finds the gym; a joined gym keeps it on her record.
    expect(F.FIND_GYM.privacy).toMatch(/only to find you on your gym’s member list/);
  });
});
