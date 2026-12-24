/**
 * R-917 (G3, tests first): new member onboarding from the approved prototype (owner, Sat 5 Dec 2026 ~18:15 IST).
 * Pushed as it.fails so main stays green; the slice 1 build turned the last two into a plain `it`.
 * One test per "Sees" / "Must NOT see" line of docs/designs/R-917.md section 4 that pure code can prove.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const SRC = path.resolve(__dirname, '../../src');
const read = (rel: string): string => readFileSync(path.join(SRC, rel), 'utf8');

// Dynamic imports: until the build, the new modules do not exist, so each test fails (it.fails passes).
const gymFirst = () => import('@/onboarding/gymFirst');

describe('R-917 where a new start goes (gymFirstStart)', () => {
  it('a gym code waiting on a new phone opens the join screen, never phone sign-in first (A)', async () => {
    const { gymFirstStart } = await gymFirst();
    expect(gymFirstStart({ codeWaiting: 'RAMS01', setUp: false, linkedGymCode: null })).toBe('join');
  });
  it('no code on a new phone opens the plain welcome (G)', async () => {
    const { gymFirstStart } = await gymFirst();
    expect(gymFirstStart({ codeWaiting: null, setUp: false, linkedGymCode: null })).toBe('main');
  });
  it('a set-up member with the same gym code changes nothing', async () => {
    const { gymFirstStart } = await gymFirst();
    expect(gymFirstStart({ codeWaiting: 'RAMS01', setUp: true, linkedGymCode: 'RAMS01' })).toBe('none');
  });
  it('a set-up member of another gym gets the switch choice, never a silent move (E, F324)', async () => {
    const { gymFirstStart } = await gymFirst();
    expect(gymFirstStart({ codeWaiting: 'NEWG01', setUp: true, linkedGymCode: 'RAMS01' })).toBe('switch');
  });
  it('a set-up person with no gym gets the join screen for the code', async () => {
    const { gymFirstStart } = await gymFirst();
    expect(gymFirstStart({ codeWaiting: 'RAMS01', setUp: true, linkedGymCode: null })).toBe('join');
  });
});

describe('R-917 the verify answer (verifyOutcome)', () => {
  it('a linked number is found and lands on the Gym tab, whatever the plan (A, B, C)', async () => {
    const { verifyOutcome } = await gymFirst();
    expect(verifyOutcome({ ok: true, gymName: 'Rams Gym' })).toBe('found');
  });
  it('a number not on the list shows "Not on <gym>\'s list yet" (D)', async () => {
    const { verifyOutcome } = await gymFirst();
    expect(verifyOutcome({ ok: false, problem: 'NOT_ON_ROSTER' })).toBe('notOnList');
  });
  it('no answer (offline / timeout) checks the membership instead of reusing the proof (G2 A1)', async () => {
    const { verifyOutcome } = await gymFirst();
    expect(verifyOutcome({ ok: false, problem: 'OFFLINE' })).toBe('checkMembership');
  });
  it('a bad proof is an error with a try-again, never "not on the list"', async () => {
    const { verifyOutcome } = await gymFirst();
    expect(verifyOutcome({ ok: false, problem: 'BAD_PROOF' })).toBe('error');
  });
});

describe('R-917 the gym check also signs in (owner 18:50 addition 1)', () => {
  it('signs in a not-signed-in adult with the checked number', async () => {
    const { signInAfterVerify } = await gymFirst();
    expect(signInAfterVerify({ signedIn: false, under18: false })).toBe(true);
  });
  it('never for an under-18 member (nothing saved on the server)', async () => {
    const { signInAfterVerify } = await gymFirst();
    expect(signInAfterVerify({ signedIn: false, under18: true })).toBe(false);
  });
  it('never changes an account that is already signed in', async () => {
    const { signInAfterVerify } = await gymFirst();
    expect(signInAfterVerify({ signedIn: true, under18: false })).toBe(false);
  });
});

describe('R-917 the words on the new screens (from the approved prototype)', () => {
  it('join screen words', async () => {
    const { GYM_FIRST_WORDS: W } = await gymFirst();
    expect(W.joinTitle('Rams Gym')).toBe('Join Rams Gym');
    expect(W.codeLine('RAMS01')).toBe('Gym code RAMS01');
    expect(W.joinButton).toBe('Join gym');
    expect(W.notYourGym).toBe('Not your gym? Other ways to start');
  });
  it('verify screen words name the gym and give a way out', async () => {
    const { GYM_FIRST_WORDS: W } = await gymFirst();
    expect(W.verifyTitle).toBe('Verify your gym membership');
    expect(W.verifyBody('Rams Gym')).toBe('Use the phone number you gave Rams Gym. It takes one WhatsApp message.');
    expect(W.verifyButton).toBe('Verify with WhatsApp');
    expect(W.verifyLater).toBe('Verify later');
  });
  it('not-on-list screen has next steps, never a dead end (D; R-950 words)', async () => {
    const { FRONT_DESK_WORDS: W } = await import('@/shop/frontDesk');
    expect(W.title).toBe('Your number is not on the list');
    expect(W.change).toBe('Change');
    expect(W.skip).toBe('Skip for now');
  });
  it('the switch screen names both gyms on its two buttons (E)', async () => {
    const { GYM_FIRST_WORDS: W } = await gymFirst();
    expect(W.switchTo('Iron Den')).toBe('Switch to Iron Den');
    expect(W.stayAt('Rams Gym')).toBe('Stay at Rams Gym');
  });
  it('the "Skip backup?" sheet (owner 18:50 addition 2)', async () => {
    const { GYM_FIRST_WORDS: W } = await gymFirst();
    expect(W.skipTitle).toBe('Skip backup?');
    expect(W.skipBody).toBe(
      'If you do not sign in, your workouts are saved only on this phone. If you lose or change your phone, they are gone.',
    );
    expect(W.skipSignIn).toBe('Sign in to back up');
    expect(W.skipAnyway).toBe('Skip anyway');
  });
  it('the Profile backup card', async () => {
    const { GYM_FIRST_WORDS: W } = await gymFirst();
    expect(W.backupCardTitle).toBe('Back up your workouts');
    expect(W.backupCardButton).toBe('Back up now');
  });
});

describe('R-917 optional features start ON (owner decision ~18:35 IST, accepted risk)', () => {
  it('one constant drives the start state', async () => {
    const m = await import('@/shop/joinSharing');
    expect((m as Record<string, unknown>).JOIN_FEATURES_START_ON).toBe(true);
  });
  it('a switch the screen does not show is saved off', async () => {
    const m = (await import('@/shop/joinSharing')) as Record<string, unknown>;
    const start = m.joinStartChoice as (shown: { trainers: boolean; machines: boolean; messages: boolean }) => unknown;
    expect(start({ trainers: true, machines: false, messages: true })).toEqual({ trainers: true, machines: false, messages: true });
  });
});

describe('R-917 the Gym tab verify card (D, F326)', () => {
  it('NO_PHONE says "Verify your membership" and offers the WhatsApp check', async () => {
    const { membershipView } = await import('@/shop/membership');
    const v = membershipView({ ok: false, problem: 'NO_PHONE', gymName: 'Rams Gym' }) as unknown as Record<string, unknown>;
    expect(v.title).toBe('Verify your membership');
    expect(v.lines).toEqual(['Use the phone number you gave Rams Gym. Then your plan and your visits show here.']);
    expect(v.action).toBe('verify');
  });
  it('an ended plan is unchanged: "Your plan has ended" (B)', async () => {
    const { membershipView } = await import('@/shop/membership');
    const v = membershipView({
      ok: true, gymName: 'Rams Gym', memberName: 'Riya', day: '2026-12-05', current: null, next: null,
      lastEndedOn: '2026-11-20', visitsThisMonth: 0,
    });
    expect(v.title).toBe('Your plan has ended');
    expect(v.lines).toEqual(['Your plan ended on 20 Nov. Renew it to keep checking in.']);
  });
});

describe('R-917 Play code survives install (R-912 folded in)', () => {
  it('a read mark older than this install is ignored (restored from backup)', async () => {
    const m = (await import('@/shop/installReferrer')) as Record<string, unknown>;
    const valid = m.referrerMarkValid as (markAt: number | null, installBeginAt: number | null) => boolean;
    expect(valid(1_000, 2_000)).toBe(false);
    expect(valid(3_000, 2_000)).toBe(true);
    expect(valid(null, 2_000)).toBe(false);
  });
});

describe('R-917 Must NOT see (source checks)', () => {
  it('the welcome is drawn with no intro gate (F446: no intro screen of any kind before it)', () => {
    const src = read('app/_layout.tsx');
    expect(src).toContain('<WelcomeScreen />');
    expect(src).not.toMatch(/IntroGate|IntroSlides/);
  });
  it('the join flow never offers the old verify pop-up after an R-917 join', () => {
    const src = read('shop/InviteScreen.tsx');
    expect(src).not.toMatch(/offerVerifyAfterJoin\(/);
    // join-one-journey B3: the number is verified BEFORE the join, by the one engine.
    expect(src).toContain('await startJoinVerify(');
    expect(src).not.toContain('joinFromInvite(');
  });
  it('the invite screen has "Stay at <old gym>"', () => {
    expect(read('shop/InviteScreen.tsx')).toMatch(/stayAt\(/);
  });
});
