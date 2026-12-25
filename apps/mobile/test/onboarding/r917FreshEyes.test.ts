/**
 * R-917 fresh-eyes findings (6 Dec 2026, feel review a6fafd57cfcd255da on phone run 47626599069), fixed by family:
 *  1. inv-04: "Switch to <gym>" sat under Android's bottom bar. Cause: the shared page shell (components/ui/Screen,
 *     a frozen file) pads the bottom by a fixed space only, never the system bar's height (edge-to-edge Android).
 *     Family: every R-917 page drawn in that shell with its last button at the bottom (join / switch on a gym link,
 *     "Verify your gym membership", the welcome's "Restore from a backup"). Each now ends above the bar through the shared frame (R-934).
 *  2. inv-f2-not-on-roster: the line said "then scan again" above a "Check in" button that tries again. Family: every
 *     check-in line shown above a "Check in" button (not on the list, too many tries, offline, no answer).
 *  3. ue-01: "Erase all data?" for a member never signed in said the workouts cannot come back, with no next step.
 *     It now says how to keep a copy first.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { eraseConfirmBody, ERASE_WORDS } from '@/onboarding/eraseWords';
import { checkInErrorText, problemText } from '@/shop/checkIn';

const SRC = path.resolve(__dirname, '../../src');
const read = (rel: string): string => readFileSync(path.join(SRC, rel), 'utf8');

describe(`R-917 fresh eyes 1: the last button clears the phone's bottom bar`, () => {
  // R-934 (6 Dec 2026): the per-page BottomBarSpace became one rule in the shared page frame (components/ui/Screen,
  // lib/screenBottom.ts; test/components/ui/r934ScreenEnd.test.ts). These pages keep it through the frame.
  it.each([
    ['shop/InviteScreen.tsx'],
    ['app/verify-gym.tsx'],
    ['shop/CheckInScreen.tsx'],
  ])('%s is a scrolling page in the shared frame, which ends above the bar', (file) => {
    const s = read(file);
    expect(s).not.toContain('BottomBarSpace');
    expect(s).toMatch(/<Screen[\s>]/);
    expect(s).not.toMatch(/<Screen[^>]*scroll=\{false\}/);
  });
  it(`the welcome's "Restore from a backup" page is a scrolling page in the shared frame`, () => {
    const w = read('onboarding/components/WelcomeScreen.tsx');
    const start = w.search(/if \(restoring\) \{\s*return \(/);
    expect(start).toBeGreaterThan(0);
    expect(w.slice(start, start + 200)).toMatch(/<Screen>/);
  });
  it(`the welcome's own scroll keeps adding the bar's height (through the shared hook)`, () => {
    expect(read('onboarding/components/WelcomeScreen.tsx')).toContain('paddingBottom: space.xxl + bottomInset');
  });
});

describe('R-917 fresh eyes 2: a check-in line under a "Check in" button says to tap it, not to scan again', () => {
  it('not on the gym\'s list names the number and the button', () => {
    expect(problemText({ problem: 'NOT_ON_ROSTER', gymName: 'G', phone: '+919876500003' })).toBe(
      "The gym does not have +91 98765 00003 on its member list yet. Ask the front desk to add it, then tap Check in.",
    );
  });
  it('too many tries, offline and no answer: tap Check in', () => {
    expect(problemText({ problem: 'TOO_MANY', gymName: 'G', phone: null })).toBe('You tried to check in too many times. Wait one minute, then tap Check in.');
    expect(checkInErrorText({ kind: 'offline' } as never)).toBe('Your phone is offline. Check in at the front desk, or tap Check in when you are back online.');
    expect(checkInErrorText({ kind: 'timeout' } as never)).toBe('We could not reach the gym. Wait a moment, then tap Check in.');
  });
  it('no line shown above a Check in button says "scan again"', () => {
    for (const p of ['NOT_ON_ROSTER', 'TOO_MANY', 'DESK_CHECK'] as const) {
      expect(problemText({ problem: p, gymName: 'G', phone: '+919876500003' })).not.toMatch(/scan again/i);
    }
    for (const kind of ['offline', 'timeout', 'other'] as const) {
      expect(checkInErrorText({ kind } as never)).not.toMatch(/scan again/i);
    }
  });
});

describe('R-917 words pass: the verify wait names the message, not a gym search', () => {
  it('uses its own line on the verify screen', async () => {
    const { GYM_FIRST_WORDS } = await import('@/onboarding/gymFirst');
    expect(GYM_FIRST_WORDS.verifyWaitingBody).toBe('After you send the WhatsApp message, come back here. We verify your number as soon as the message arrives.');
    const v = read('shop/VerifyMembership.tsx');
    expect(v).toContain('body={GYM_FIRST_WORDS.verifyWaitingBody}');
    expect(v).not.toContain('body={FIND_GYM.waitingBody}');
  });
});

describe('R-917 fresh eyes 3: "Erase all data?" never ends without a next step', () => {
  const base = { withCoach: false, driveUsed: false, healthConnectUsed: false, gymNote: '', hasMedia: false, unsent: false };
  it('never signed in: says the workouts cannot come back, then how to keep a copy first', () => {
    const body = eraseConfirmBody({ ...base, scope: null, neverSaved: true });
    expect(body).toContain(ERASE_WORDS.neverSaved);
    expect(body.endsWith(ERASE_WORDS.keepCopyFirst)).toBe(true);
    expect(ERASE_WORDS.keepCopyFirst).toBe('To save a backup file first, tap Cancel, then go to Settings, Backup and restore.');
  });
  it('the copy line shows only with the "cannot bring them back" line', () => {
    expect(eraseConfirmBody({ ...base, scope: null, neverSaved: false })).not.toContain(ERASE_WORDS.keepCopyFirst);
    expect(eraseConfirmBody({ ...base, scope: 'phone', neverSaved: true })).not.toContain(ERASE_WORDS.keepCopyFirst);
    expect(eraseConfirmBody({ ...base, scope: null, neverSaved: true, driveUsed: true })).not.toContain(ERASE_WORDS.keepCopyFirst);
  });
});

describe('R-917 iPhone smallxl (TF-032): "Join gym" opens the verify step at its title', () => {
  it('the welcome scrolls back to the top once the verify page comes, like every other step change', () => {
    const w = read('onboarding/components/WelcomeScreen.tsx');
    // verify-tap-answers (D3): the page itself, not the join that is held: the tap on the button holds it.
    const at = w.indexOf('const verifyPage = ');
    expect(at).toBeGreaterThan(0);
    const effect = w.slice(at, w.indexOf('[verifyPage]', at) + 20);
    expect(effect).toContain('scrollRef.current?.scrollTo({ y: 0, animated: false })');
    // R-1023: a held Quiet list join names its own screen; every other join the verify title.
    expect(effect).toContain('const joinTitle = heldGym ? JOIN_QUIET_WORDS.title(heldGym) : GYM_FIRST_WORDS.verifyTitle;');
    // Welcome back with no gym code never went to its title before: its own title is said.
    expect(effect).toContain('const title = backVerifyShown && back ? backWords(back, true).title : joinTitle;');
    // Said when she is in the app: the page often comes while WhatsApp covers it (review of verify-tap-answers).
    expect(effect).toContain("if (AppState.currentState === 'active') return say();");
    expect(effect).toContain("if (s !== 'active') return;");
    expect(effect).toContain('return () => sub.remove();');
    expect(effect).toContain('[verifyPage]');
    expect(w).not.toContain('[joinedCode]');
  });
});
