/**
 * R-1011 (ledger ON-A, design note docs/designs/R-1011.md): the Android first screen "Sign in to join <gym>".
 * Pure rules only: which first view shows, the gym face, offline, what follows a Google answer, the words, Google's
 * name parts and the QA stand-in link.
 */
import { describe, expect, it } from 'vitest';

import { googleNameParts } from '@/cloud/accountName';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { hasQaGoogleStandIn, qaGoogleFromUrl } from '@/cloud/qaGoogle';
import { afterSignIn, firstScreen, isOffline, SIGN_FIRST_WORDS, signFirstFace, type FirstScreenInput } from '@/onboarding/signFirst';
import { START_WORDS } from '@/onboarding/welcomeStart';

const base: FirstScreenInput = { iphone: false, canSignIn: true, signedIn: false, othersChosen: false, keptWorkouts: 0, offline: false, accountReady: true, qaBuild: false };

describe('firstScreen: which first view shows (note 3a)', () => {
  it('Android, a build that can sign in, online: SignFirst with the buttons', () => {
    expect(firstScreen(base)).toBe('signFirst');
  });

  it('offline: SignFirst with the offline card', () => {
    expect(firstScreen({ ...base, offline: true })).toBe('offline');
  });

  it('R-1057: iPhone signs in first too (Apple + Google), the same view as Android in every combination', () => {
    for (const canSignIn of [true, false])
      for (const signedIn of [true, false])
        for (const othersChosen of [true, false])
          for (const keptWorkouts of [0, 3])
            for (const offline of [true, false]) {
              for (const accountReady of [true, false])
                for (const qaBuild of [true, false]) {
                  const i = { canSignIn, signedIn, othersChosen, keptWorkouts, offline, accountReady, qaBuild };
                  expect(firstScreen({ ...i, iphone: true })).toBe(firstScreen({ ...i, iphone: false }));
                }
            }
  });

  it("a build that cannot sign in keeps today's first screen, online or offline", () => {
    expect(firstScreen({ ...base, canSignIn: false })).toBe('today');
    expect(firstScreen({ ...base, canSignIn: false, offline: true })).toBe('today');
  });

  it("D20: signed in and not set up goes straight to the setup steps, in a store build and a test build, even offline", () => {
    for (const offline of [true, false])
      for (const qaBuild of [true, false]) {
        expect(firstScreen({ ...base, qaBuild, signedIn: true, offline })).toBe('steps');
        expect(firstScreen({ ...base, qaBuild, signedIn: true, offline, keptWorkouts: 4, accountReady: false })).toBe('steps');
      }
  });

  it("test build only: 'Other ways to start' tapped, or workouts kept after the demo, keep today's view, even offline", () => {
    for (const offline of [true, false]) {
      expect(firstScreen({ ...base, qaBuild: true, othersChosen: true, offline })).toBe('today');
      expect(firstScreen({ ...base, qaBuild: true, othersChosen: true, signedIn: true, offline })).toBe('today');
      expect(firstScreen({ ...base, qaBuild: true, keptWorkouts: 1, offline })).toBe('today');
    }
  });

  it('must not (D20, R-1058): a store build that can sign in NEVER returns the old start view, in any combination', () => {
    for (const signedIn of [true, false])
      for (const othersChosen of [true, false])
        for (const keptWorkouts of [0, 2])
          for (const offline of [true, false])
            for (const accountReady of [true, false])
              for (const iphone of [true, false]) {
                const got = firstScreen({ iphone, canSignIn: true, signedIn, othersChosen, keptWorkouts, offline, accountReady, qaBuild: false });
                expect(got).not.toBe('today');
                // Kept workouts or a tapped "Other ways" never skip the sign-in: the workouts move to the account.
                expect(got).toBe(signedIn ? 'steps' : !accountReady ? 'wait' : offline ? 'offline' : 'signFirst');
              }
  });

  it('the full table: SignFirst only with nothing else in the way', () => {
    for (const canSignIn of [true, false])
      for (const signedIn of [true, false])
        for (const othersChosen of [true, false])
          for (const keptWorkouts of [0, 2])
            for (const offline of [true, false])
              for (const accountReady of [true, false])
                for (const qaBuild of [true, false]) {
                  const got = firstScreen({ iphone: false, canSignIn, signedIn, othersChosen, keptWorkouts, offline, accountReady, qaBuild });
                  const want = !canSignIn
                    ? 'today'
                    : qaBuild && othersChosen
                      ? 'today'
                      : signedIn
                        ? 'steps'
                        : qaBuild && keptWorkouts > 0
                          ? 'today'
                          : // R-1054: the account store not read yet waits a moment rather than flash sign-in first.
                            !accountReady
                            ? 'wait'
                            : offline
                              ? 'offline'
                              : 'signFirst';
                  expect(got).toBe(want);
                }
  });
});

describe('signFirstFace: the gym face and the words above the buttons (note 3b)', () => {
  it('a found gym: the gym face, "Sign in to join <gym>" and its line', () => {
    const f = signFirstFace({ code: '3A9DE2', finding: false, look: { state: 'found', gymName: 'Crispy Curves' } });
    expect(f.gym).toEqual({ name: 'Crispy Curves', codeLine: 'Gym code 3A9DE2' });
    expect(f.title).toBe('Sign in to join Crispy Curves');
    expect(f.line).toBe('Your workouts and body weight are backed up to your account.');
    expect(f.finding).toBe(false);
  });

  it('no gym code: the plain words, no face, no finding line', () => {
    const f = signFirstFace({ code: null, finding: false, look: null });
    expect(f.gym).toBeNull();
    expect(f.title).toBe('Get stronger every week');
    expect(f.line).toBe('Log every set. Your workouts and body weight are backed up to your account.');
    expect(f.finding).toBe(false);
  });

  it('a code still loading, or Play still being read: the plain words with "Finding your gym…"', () => {
    for (const f of [
      signFirstFace({ code: '3A9DE2', finding: false, look: { state: 'loading' } }),
      signFirstFace({ code: null, finding: true, look: null }),
    ]) {
      expect(f.gym).toBeNull();
      expect(f.title).toBe('Get stronger every week');
      expect(f.finding).toBe(true);
    }
    expect(SIGN_FIRST_WORDS.finding).toBe('Finding your gym…');
  });

  it('an unknown or failed code: the plain words, never the gym face, no finding line', () => {
    for (const look of [{ state: 'none' as const }, { state: 'failed' as const }]) {
      const f = signFirstFace({ code: 'ZZZZZZ', finding: false, look });
      expect(f.gym).toBeNull();
      expect(f.title).toBe('Get stronger every week');
      expect(f.finding).toBe(false);
    }
  });

  it('never says "everything comes back" (photos and meals stay on the phone: D8, privacy notice)', () => {
    const lines = [
      signFirstFace({ code: 'A', finding: false, look: { state: 'found', gymName: 'G' } }).line,
      signFirstFace({ code: null, finding: false, look: null }).line,
      SIGN_FIRST_WORDS.offlineBody,
    ];
    for (const l of lines) expect(l).not.toMatch(/everything/i);
  });
});

describe('isOffline: NetInfo shapes (note 3a)', () => {
  it('offline only when NetInfo says so for sure', () => {
    expect(isOffline({ isConnected: false, isInternetReachable: false })).toBe(true);
    expect(isOffline({ isConnected: false, isInternetReachable: null })).toBe(true);
    expect(isOffline({ isConnected: true, isInternetReachable: false })).toBe(true);
    expect(isOffline({ isConnected: null, isInternetReachable: false })).toBe(true);
  });

  it('unknown counts as online (Google then answers)', () => {
    expect(isOffline({ isConnected: true, isInternetReachable: true })).toBe(false);
    expect(isOffline({ isConnected: true, isInternetReachable: null })).toBe(false);
    expect(isOffline({ isConnected: null, isInternetReachable: null })).toBe(false);
    expect(isOffline({ isConnected: true, isInternetReachable: undefined })).toBe(false);
    expect(isOffline(null)).toBe(false);
  });
});

describe('afterSignIn: what follows a Google answer (note 3d, 3e)', () => {
  const ctx = { gymCode: false, offlineNow: false, name: 'Priya Sharma' };
  const signed = { kind: 'signed-in' as const, setUp: true, copyFailed: false, note: null };

  it('closed by the member: stay, with the closed line', () => {
    // R-1057: no phone way on the sign-in screen any more (Android: Google only).
    expect(afterSignIn({ kind: 'closed' }, ctx)).toEqual({ kind: 'stay', line: 'Google sign-in did not finish. Try again.' });
  });

  it('a second tap while one runs says nothing', () => {
    expect(afterSignIn({ kind: 'busy' }, ctx)).toEqual({ kind: 'stay', line: null });
  });

  it('a failure shows the down card with its words (R-1058 S3), or the offline card when the phone is now offline', () => {
    expect(afterSignIn({ kind: 'error', words: 'Could not sign in with Google. Check your internet and try again.' }, ctx)).toEqual({
      kind: 'down',
      line: 'Could not sign in with Google. Check your internet and try again.',
    });
    expect(afterSignIn({ kind: 'error', words: 'x' }, { ...ctx, offlineNow: true })).toEqual({ kind: 'offline' });
  });

  it('signed in but the workouts did not come back: stay, with Try again (never on to the join screen)', () => {
    const r = afterSignIn({ ...signed, copyFailed: true, note: 'Could not reach MettleUp. Your workouts come back when you try again.' }, { ...ctx, gymCode: true });
    // R-1299: the page's own line (it names the button), not the note of the copy, which the sign-in always sends.
    expect(r).toEqual({ kind: 'retry', line: SIGN_FIRST_WORDS.notBack });
    expect(afterSignIn({ ...signed, copyFailed: true, note: 'x' }, { ...ctx, offlineNow: true })).toEqual({ kind: 'retry', line: SIGN_FIRST_WORDS.retryOffline });
  });

  it("new account with a gym code: today's join screen", () => {
    expect(afterSignIn(signed, { ...ctx, gymCode: true })).toEqual({ kind: 'join' });
  });

  it('new account, no gym: setup from kg/lb when Google gave a name, from the name step when not', () => {
    expect(afterSignIn(signed, ctx)).toEqual({ kind: 'setup', skipName: true });
    expect(afterSignIn(signed, { ...ctx, name: null })).toEqual({ kind: 'setup', skipName: false });
    expect(afterSignIn(signed, { ...ctx, name: '   ' })).toEqual({ kind: 'setup', skipName: false });
  });

  it('an account that already had a profile: the app opens by itself (nothing to do here)', () => {
    expect(afterSignIn({ ...signed, setUp: false }, ctx)).toEqual({ kind: 'app' });
    expect(afterSignIn({ ...signed, setUp: false }, { ...ctx, gymCode: true })).toEqual({ kind: 'app' });
  });
});

describe('SignFirst words (prototype signFirst, differences D1-D8)', () => {
  it('uses the prototype words', () => {
    expect(SIGN_FIRST_WORDS.google).toBe('Continue with Google');
    expect(SIGN_FIRST_WORDS.offlineTitle).toBe('You’re offline');
    expect(SIGN_FIRST_WORDS.offlineBody).toBe(
      'Start a workout now. When your phone is back online, sign in, and this workout is saved to your account.',
    );
    expect(SIGN_FIRST_WORDS.offlineGo).toBe('Start a workout');
    expect(SIGN_FIRST_WORDS.retry).toBe('Try again');
  });

  it('R-1057: the body-weight line is on the sign-in screen itself (S12), the plain title stays the welcome title', () => {
    expect(SIGN_FIRST_WORDS.linePlain).toMatch(/body weight/);
    expect(SIGN_FIRST_WORDS.titlePlain).toBe(START_WORDS.title);
  });

  it('R-1057: the under-18 way is a kind stop, never a way in (terms: 18 or over; S8)', () => {
    expect(SIGN_FIRST_WORDS.under18Body).toBe('You must be 18 or older to use MettleUp.');
  });

  it('no "Lost access" link on the sign-in screen (D4)', () => {
    for (const w of Object.values(SIGN_FIRST_WORDS)) {
      if (typeof w === 'string') expect(w).not.toMatch(/Lost access/);
    }
  });
});

describe("googleNameParts: Google's first and last name", () => {
  it('given and family name', () => {
    expect(googleNameParts({ givenName: 'Priya', familyName: 'Sharma', name: 'Priya Sharma' })).toEqual({ first: 'Priya', last: 'Sharma', full: 'Priya Sharma' });
  });

  it('only a full name: split on the first space', () => {
    expect(googleNameParts({ name: 'Priya Rani Sharma' })).toEqual({ first: 'Priya', last: 'Rani Sharma', full: 'Priya Rani Sharma' });
    expect(googleNameParts({ name: 'Priya' })).toEqual({ first: 'Priya', last: null, full: 'Priya' });
  });

  it('parts but no full name: the full name is made from them', () => {
    expect(googleNameParts({ givenName: 'Priya', familyName: null })).toEqual({ first: 'Priya', last: null, full: 'Priya' });
  });

  it('nothing usable', () => {
    expect(googleNameParts(null)).toEqual({ first: null, last: null, full: null });
    expect(googleNameParts({ name: '  ', givenName: '' })).toEqual({ first: null, last: null, full: null });
  });
});

describe('qaGoogleFromUrl: the QA stand-in link (QA builds only)', () => {
  it('reads ok, cancel and error with the name', () => {
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=ok&first=Priya&last=Sharma')).toEqual({ answer: 'ok', first: 'Priya', last: 'Sharma' });
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=cancel')).toEqual({ answer: 'cancel', first: null, last: null });
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=error')).toEqual({ answer: 'error', first: null, last: null });
    expect(qaGoogleFromUrl('mettleup:///qa-google?answer=ok&first=Ravi%20K')).toEqual({ answer: 'ok', first: 'Ravi K', last: null });
  });

  it('anything else is not a qa-google link', () => {
    expect(qaGoogleFromUrl(null)).toBeNull();
    expect(qaGoogleFromUrl('')).toBeNull();
    expect(qaGoogleFromUrl('mettleup://qa-signin?on=1')).toBeNull();
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=maybe')).toBeNull();
    expect(qaGoogleFromUrl('mettleup://qa-google')).toBeNull();
    expect(qaGoogleFromUrl('https://mettleup.fit/qa-google?answer=ok')).toBeNull();
  });
});

describe('the QA stand-in opens SignFirst only in a QA build (run 48943621626: the cloud phone never saw it)', () => {
  it("only a build whose qaStandIns lists 'googleSignIn' carries it", () => {
    expect(hasQaGoogleStandIn({ qaStandIns: ['phoneSignIn', 'googleSignIn'] })).toBe(true);
    expect(hasQaGoogleStandIn({ qaStandIns: ['phoneSignIn'] })).toBe(false);
    expect(hasQaGoogleStandIn({})).toBe(false);
    expect(hasQaGoogleStandIn(undefined)).toBe(false);
    expect(hasQaGoogleStandIn({ qaStandIns: 'googleSignIn' })).toBe(false);
  });
  it('the welcome counts a build with the stand-in as one that can sign in (a store build: its own config, R-1054)', () => {
    const screen = readFileSync(resolve(__dirname, '../../src/onboarding/components/WelcomeScreen.tsx'), 'utf8');
    expect(screen).toContain('canSignIn: isAccountBuild() || hasQaGoogleStandIn(qaGoogleExtra()),');
  });
});

// R-1054 (owner, 14 Dec 2026: a fresh phone on 0.84 from a gym QR showed the old join form). The store's `configured`
// stayed false because nothing on the gym-link first view loaded the account store; the QA stand-in hid it in CI.
describe('R-1054: a store build from a gym link signs in first', () => {
  it('Android, account store not read yet: a short wait, never the old form or a sign-in flash', () => {
    expect(firstScreen({ ...base, accountReady: false })).toBe('wait');
    expect(firstScreen({ ...base, accountReady: false, offline: true })).toBe('wait');
  });
  it('Android, store read, nobody signed in: sign in first', () => {
    expect(firstScreen({ ...base, accountReady: true })).toBe('signFirst');
  });
  it("must not: a signed-in member, 'Other ways' or kept workouts (test build) never wait", () => {
    expect(firstScreen({ ...base, accountReady: false, signedIn: true })).toBe('steps');
    expect(firstScreen({ ...base, qaBuild: true, accountReady: false, othersChosen: true })).toBe('today');
    expect(firstScreen({ ...base, qaBuild: true, accountReady: false, keptWorkouts: 2 })).toBe('today');
    expect(firstScreen({ ...base, accountReady: false, canSignIn: false })).toBe('today');
  });
  it('canSignIn never reads the store (the store was never loaded on a gym link in 0.84)', () => {
    const screen = readFileSync(resolve(__dirname, '../../src/onboarding/components/WelcomeScreen.tsx'), 'utf8');
    expect(screen).not.toContain('canSignIn: configured');
    // F394 (23 Dec 2026): "Sign in again" on a stuck read ends the wait too, so the input is no longer only the store's.
    expect(screen).toContain('accountReady: accountReady || accountGaveUp,');
    expect(screen).toMatch(/if \(!useAccount\.getState\(\)\.ready\) void useAccount\.getState\(\)\.init\(\)/);
    expect(screen).toContain('testID="welcome-account-wait"');
  });
  it('the app loads the account store at start, after the database opened and only when start-up is ready', () => {
    const layout = readFileSync(resolve(__dirname, '../../src/app/_layout.tsx'), 'utf8');
    const start = layout.indexOf('await useOnboarding.getState().start();');
    const load = layout.indexOf("if (useOnboarding.getState().status === 'ready' && !useAccount.getState().ready)");
    expect(start).toBeGreaterThan(-1);
    expect(load).toBeGreaterThan(start);
    expect(layout.slice(load, load + 200)).toContain('useAccount.getState().init()');
  });
});

describe('D20 (step 8): a store build never reaches the old start view', () => {
  const screen = readFileSync(resolve(__dirname, '../../src/onboarding/components/WelcomeScreen.tsx'), 'utf8');
  it('the store app config carries no QA stand-in, so qaBuild is false in every store build', () => {
    const app = JSON.parse(readFileSync(resolve(__dirname, '../../app.json'), 'utf8')) as { expo: { extra?: Record<string, unknown> } };
    expect(hasQaGoogleStandIn(app.expo.extra)).toBe(false);
    expect(app.expo.extra?.qaStandIns).toBeUndefined();
  });
  it('the welcome passes qaBuild from the QA stand-in only', () => {
    expect(screen).toMatch(/qaBuild:\s*hasQaGoogleStandIn\(qaGoogleExtra\(\)\)/);
  });
  it("the old start view ('welcome-main') draws only when firstScreen said 'today'", () => {
    const main = screen.indexOf('testID="welcome-main"');
    const steps = screen.indexOf("!started && firstView === 'steps' ?");
    const sign = screen.indexOf("!started && firstView !== 'today' && firstView !== 'steps' ?");
    expect(main).toBeGreaterThan(-1);
    expect(sign).toBeGreaterThan(-1);
    expect(steps).toBeGreaterThan(sign);
    // The steps wait is the last branch before the start view: 'wait', 'signFirst', 'offline' and 'steps' are all
    // taken before it, so only 'today' (a build that cannot sign in, or a test build) reaches 'welcome-main'.
    expect(main).toBeGreaterThan(steps);
    expect(screen.slice(steps, main)).toContain('testID="welcome-steps-wait"');
    expect(screen).toContain("!started && firstView === 'wait' ?");
  });
  it('a signed-in phone starts the setup steps by itself (no tap on the old start view)', () => {
    expect(screen).toMatch(/const stepsNow =\s*\n\s*firstView === 'steps' &&/);
    expect(screen).toMatch(/if \(stepsNow\) beginSteps\(/);
  });
});
