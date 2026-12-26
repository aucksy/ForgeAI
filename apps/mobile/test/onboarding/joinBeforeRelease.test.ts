/**
 * The join faults repaired before the release of 0.87.0 (26 Dec 2026): F370 (the setup steps started while the sign-in
 * still worked), J1 ("You joined ." with no gym), J3 ("Other ways" showed no way), J5 (a dead button on the second
 * gym's page) and B13 (a "No internet" line that stayed).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { owedCopyWay } from '@/cloud/accountMeta';
import { qaAccount, qaGoogleFrom, qaWelcomeBack } from '@/cloud/qaGoogle';
import { laterFirstName, otherGymWaits } from '@/onboarding/joinQuiet';
import { finishSetupNote } from '@/onboarding/phoneSignIn';
import { accountCounts, afterSignIn, firstScreen, SIGN_FIRST_WORDS } from '@/onboarding/signFirst';
import { welcomeBackOf } from '@/onboarding/welcomeBack';
import { checkProblemWords } from '@/shop/findGym';
import { previewErrorText } from '@/shop/gym';
import { clearsOfflineLine } from '@/shop/offlineLine';

const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8').replace(/\r\n/g, '\n');
const welcome = src('onboarding/components/WelcomeScreen.tsx');
const page = (i: Parameters<typeof accountCounts>[0]): string =>
  firstScreen({ iphone: false, canSignIn: true, accountReady: true, signedIn: accountCounts(i), othersChosen: false, keptWorkouts: 0, offline: false, qaBuild: false });

describe('F370: the sign-in page stays until its sign-in is over', () => {
  it('the store names the account first: the page stays while the copy is on its way', () => {
    expect(page({ account: true, passed: false, running: true, gymCode: false })).toBe('signFirst');
  });
  it('the answer came: the setup steps (or "Welcome back") follow', () => {
    expect(page({ account: true, passed: true, running: false, gymCode: false })).toBe('steps');
  });
  it('a start with an account that is on the phone already goes on at once', () => {
    expect(page({ account: true, passed: false, running: false, gymCode: false })).toBe('steps');
  });
  it('with a gym code the join page comes at once, as before', () => {
    expect(page({ account: true, passed: false, running: true, gymCode: true })).toBe('steps');
  });
  it('no account: the sign-in page, whatever runs', () => {
    expect(page({ account: false, passed: false, running: true, gymCode: false })).toBe('signFirst');
  });
  it('the phone number page and "Join your gym" are not replaced by the setup steps', () => {
    const steps = welcome.slice(welcome.indexOf('const stepsNow ='), welcome.indexOf('useEffect(', welcome.indexOf('const stepsNow =')));
    expect(steps).toContain('!otherView');
  });
  it('the page lets go when no account came, and keeps on for "Try again"', () => {
    const s = src('onboarding/components/SignFirst.tsx');
    expect(s).toContain("if (step.kind === 'app' || (step.kind !== 'retry' && useAccount.getState().account == null)) onRunning?.(false);");
    expect(s).toMatch(/setSigning\(way\);\s*onRunning\?\.\(true\);/);
  });
  it('"Try again" while the first sign-in still runs starts the 15 seconds again', () => {
    const s = src('onboarding/components/SignFirst.tsx');
    expect(s).toMatch(/setDown\(false\);\s*setLine\(null\);[^}]*countAgain\.current\?\.\(\);\s*\}\}\s*testID="sign-first-down-retry"/);
    expect(s).toMatch(/countAgain\.current = \(\) => \{[^}]*clearTimeout\(down\.timer\);\s*down\.timer = null;\s*startDownCount\(\);/);
    expect(s).toMatch(/inFlight\.current = false;\s*countAgain\.current = null;/);
    expect(s).toContain('testID="sign-first-slow"');
    expect(src('cloud/client.ts')).toContain('fetch: endsSignIn(routedFetch(');
  });
  it('iPhone: the name of Apple is kept before the request, so a second try still has it', () => {
    const a = src('cloud/appleSignIn.ts');
    expect(a.indexOf('keptName = { user: cred.user, data: nameData }')).toBeGreaterThan(0);
    expect(a.indexOf('keptName = { user: cred.user, data: nameData }')).toBeLessThan(a.indexOf('getSupabase().auth.signInWithIdToken('));
    expect(a).toContain('keptName?.user === cred.user ? keptName.data : null');
  });
  it('a slow sign-in that answers during setup keeps the name she typed, and the step', () => {
    const done = welcome.slice(welcome.indexOf('onDone={(d) => {'), welcome.indexOf("onPhone={() => goView('phone')}"));
    expect(done).toContain('setDraft((now) => (now.name.trim() ? now : { ...now, name: known }))');
    expect(done).not.toContain('draft.name');
    expect(done).not.toMatch(/beginSteps|startSteps|goTo\(/);
  });
  it('test builds: the made-up sign-in can answer in the real order', () => {
    expect(qaGoogleFrom({ answer: 'ok', first: 'Priya', then: 'back' })?.then).toBe('back');
    expect(qaGoogleFrom({ answer: 'ok', then: 'other' })?.then).toBeUndefined();
    expect(qaGoogleFrom({ answer: 'cancel', then: 'back' })?.then).toBeUndefined();
    expect(qaAccount('google', 'Priya Sharma').name).toBe('Priya Sharma');
    const qa = qaGoogleFrom({ answer: 'ok', first: 'Priya', then: 'back' });
    expect(qa && welcomeBackOf({ kind: 'back', back: qaWelcomeBack(qa) })).toMatchObject({ firstName: 'Priya', workouts: 12, gymCode: null });
  });
});

describe('after the plan critic (26 Dec 2026)', () => {
  const s = src('onboarding/components/SignFirst.tsx');
  const ctx = { gymCode: false, offlineNow: false, name: null };
  it('signed in, then an error: "Try again" with a way on, never "sign in later", also offline', () => {
    const err = { kind: 'error' as const, words: 'x', signedIn: true };
    expect(afterSignIn(err, ctx)).toEqual({ kind: 'retry', line: SIGN_FIRST_WORDS.notBack });
    expect(afterSignIn(err, { ...ctx, offlineNow: true })).toEqual({ kind: 'retry', line: SIGN_FIRST_WORDS.retryOffline });
    expect(s).toContain(') : offline && !retry ? (');
  });
  it('M2: "Try again" with no internet says why, and that line goes when the internet is back', () => {
    expect(s).toContain('setLine(retry ? SIGN_FIRST_WORDS.retryOffline : null);');
    expect(s).toContain('if (!offline) setLine((now) => (now === SIGN_FIRST_WORDS.retryOffline ? SIGN_FIRST_WORDS.notBack : now));');
    expect(SIGN_FIRST_WORDS.retryOffline).toBe('You are signed in, but there is no internet. Connect and try again.');
  });
  it('M3: the words are also true for a new member, who has no saved workouts', () => {
    expect(SIGN_FIRST_WORDS.notBack).toBe('You are signed in. We could not check for saved workouts yet. Try again.');
    expect(SIGN_FIRST_WORDS.notBack).not.toMatch(/your workouts/);
  });
  it('M1: the phone number page keeps the proof of a failed search for her next tap', () => {
    const p = src('onboarding/components/WelcomePhone.tsx');
    expect(p).toMatch(/if \(!a\.ok\) \{[^}]*afterFailedSearch\(proof, mobile10\(typedPhone\.current\), a\.problem\);/);
    const go = p.slice(p.indexOf('const kept = proofForSearch(mobile);'), p.indexOf('const r = await startCheck(mobile);'));
    expect(go).toMatch(/await backUp\(kept, first\);\s*if \(backupOnly\) return onSetUp\(name\.trim\(\)\);\s*await search\(kept, first\);\s*return;/);
  });
  it('negative: no account yet, or another person\'s phone: as before', () => {
    expect(afterSignIn({ kind: 'error', words: 'x' }, ctx).kind).toBe('down');
    expect(afterSignIn({ kind: 'error', words: 'x', signedIn: false }, { ...ctx, offlineNow: true }).kind).toBe('offline');
    expect(afterSignIn({ kind: 'error', words: 'x', signedIn: true, refused: true }, ctx).kind).toBe('refused');
  });
  it('the app was closed before the workouts came: that account\'s own way, only while the copy is owed', () => {
    const acc = { userId: 'u', email: null, name: 'Priya', since: 1 };
    expect(owedCopyWay({ ...acc, way: 'google' }, '1')).toBe('google');
    expect(owedCopyWay({ ...acc, way: 'apple' }, '1')).toBe('apple');
    expect(owedCopyWay({ ...acc, way: 'google' }, '')).toBeNull();
    expect(owedCopyWay({ ...acc, way: 'phone' }, '1')).toBeNull();
    expect(owedCopyWay(null, '1')).toBeNull();
  });
  it('the sign-in page that goes away never keeps the setup waiting, and a late gym code wins', () => {
    expect(s).toContain('useEffect(() => () => letGo.current?.(false), []);');
    expect(s.split('gymCode: codeNow()').length - 1).toBe(2);
    expect(welcome).not.toContain('beginSteps(d.skipName)');
  });
  it('"Continue without a gym" keeps no code; Back on that page brings her gym back', () => {
    const go = welcome.slice(welcome.indexOf('const goWithoutGym'), welcome.indexOf('// Android back walks back'));
    expect(go).toContain('gym.clear();');
    expect(go).not.toContain('savePendingGym');
    const leave = welcome.slice(welcome.indexOf('const leaveGymView'), welcome.indexOf('const goWithoutGym'));
    expect(leave).toContain('gym.keep(l.code, null, l.name || null)');
    expect(welcome).toContain("if (view === 'gym') leaveGymView();");
    expect(src('onboarding/components/WelcomeGymCode.tsx')).toMatch(/\(\) => \(\) => \{\s*checkRun\.current \+= 1;/);
  });
  it('Settings (no gym there) says the limit without the front desk', () => {
    expect(checkProblemWords('TOO_MANY', false)).toBe('This number was tried too many times. Wait at least an hour, then try again.');
    expect(src('components/settings/PhoneBackup.tsx')).toContain('checkProblemWords(r.problem, false)');
  });
});

describe('J1: "Verify later" with no name', () => {
  it('never says "You joined" without a gym', () => {
    expect(finishSetupNote('')).toBeNull();
    expect(finishSetupNote('  ')).toBeNull();
    expect(finishSetupNote('Iron Den')).toContain('You joined Iron Den.');
  });
  it('takes the held name, then the typed name, then the name that the page started with', () => {
    expect(laterFirstName({ held: 'Asha', typed: 'Priya', start: 'Google' })).toBe('Asha');
    expect(laterFirstName({ held: null, typed: ' Priya ', start: '' })).toBe('Priya');
    expect(laterFirstName({ held: undefined, typed: '', start: 'Google' })).toBe('Google');
    expect(laterFirstName({ held: null, typed: null, start: '' })).toBe('');
  });
  it('after a restart the name row starts with the account of this phone', () => {
    expect(welcome).toContain("quietStartName({ google: googleName, draft: draft.name.trim() || (accountName ?? '') })");
  });
});

describe('J3: "Not your gym? Other ways to start" shows the other ways', () => {
  it('a signed-in member can scan, type a code, or go on without a gym', () => {
    expect(welcome).toMatch(/signedInHere \? <OutlinePill label=\{START_WORDS\.noGym\}/);
  });
});

describe('J5: the second gym’s page while the first gym’s check waits', () => {
  const held = { code: 'AAA111', joined: false };
  it('the tap ends the check of the other gym', () => {
    expect(otherGymWaits({ step: 'waiting', held, code: 'BBB222' })).toBe(true);
    expect(otherGymWaits({ step: 'taken', held, code: 'BBB222' })).toBe(true);
  });
  it('negative: the same gym, a join that is made, or one on its way is left alone', () => {
    expect(otherGymWaits({ step: 'waiting', held, code: 'aaa111' })).toBe(false);
    expect(otherGymWaits({ step: 'waiting', held: { ...held, joined: true }, code: 'BBB222' })).toBe(false);
    expect(otherGymWaits({ step: 'checking', held, code: 'BBB222' })).toBe(false);
    expect(otherGymWaits({ step: 'form', held, code: 'BBB222' })).toBe(false);
    expect(otherGymWaits({ step: 'waiting', held: null, code: 'BBB222' })).toBe(false);
  });
});

describe('B13: the "No internet" line goes when the internet is back', () => {
  const on = { isConnected: true, isInternetReachable: true };
  const off = { isConnected: false };
  it('both offline lines of the join pages go', () => {
    expect(clearsOfflineLine(checkProblemWords('OFFLINE'), on)).toBe(true);
    expect(clearsOfflineLine(previewErrorText({ kind: 'offline' }), on)).toBe(true);
  });
  it('negative: still offline, no answer yet, no line, or the words of a refusal', () => {
    expect(clearsOfflineLine(checkProblemWords('OFFLINE'), off)).toBe(false);
    expect(clearsOfflineLine(checkProblemWords('OFFLINE'), null)).toBe(false);
    expect(clearsOfflineLine(null, on)).toBe(false);
    expect(clearsOfflineLine(checkProblemWords('TOO_SOON'), on)).toBe(false);
  });
  it('the pages use it', () => {
    for (const p of ['onboarding/components/JoinQuiet.tsx', 'onboarding/components/WelcomePhone.tsx', 'shop/VerifyMembership.tsx', 'shop/InviteScreen.tsx']) expect(src(p)).toContain('useBackOnline(');
  });
});
