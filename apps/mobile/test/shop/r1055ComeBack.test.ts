/**
 * R-1055 (design note docs/designs/R-1055.md section 12; build notes B6, B7, B8; decisions D8): the member leaves the
 * app from the "not on the list" card (the gym's join page in the browser, or the front desk on WhatsApp / the
 * dialer) and comes back. The app reads once and moves her on: "Request sent" when her form arrived, straight in when
 * the desk already added her, a gentle line and "Try again" otherwise. Android Back / iPhone swipe always move her on,
 * never hide the app. Words: she VERIFIES her number; "check" is never used for that.
 */
import { describe, expect, it } from 'vitest';

import {
  backPressAction,
  becomeButton,
  COME_BACK_WORDS,
  comeBackView,
  deskComeBack,
  isComeBack,
  LEFT_KEY,
  makeLeftMark,
  parseLeftMark,
  type BackStep,
} from '@/shop/comeBack';
import { joinPageUrl } from '@/shop/frontDesk';
import type { MembershipAnswer } from '@/shop/membership';

// Flipped to true by the build commit (tests first: before it, each check is expected to fail).
const BUILT = true;
const itBuilt = BUILT ? it : it.fails;

const NOW = Date.UTC(2026, 11, 15, 6, 0, 0);
const MIN = 60_000;
const WAITING: MembershipAnswer = { ok: false, problem: 'NOT_ON_ROSTER', gymName: 'Crispy Curves', joinWaiting: { planName: 'Monthly', startsOn: null } };
const NOTHING: MembershipAnswer = { ok: false, problem: 'NOT_ON_ROSTER', gymName: 'Crispy Curves' };
const NO_PHONE: MembershipAnswer = { ok: false, problem: 'NO_PHONE', gymName: 'Crispy Curves' };
const DECLINED: MembershipAnswer = { ok: false, problem: 'NOT_ON_ROSTER', gymName: 'Crispy Curves', joinDeclined: { at: NOW } };
const FOUND: MembershipAnswer = {
  ok: true,
  gymName: 'Crispy Curves',
  memberName: 'Priya',
  day: '2026-12-15',
  current: { planName: 'Monthly', startsOn: '2026-12-15', endsOn: '2027-01-14', ptSessions: null, ptUsed: 0, trainer: null },
  next: null,
  lastEndedOn: null,
  visitsThisMonth: 0,
};

describe("the owner's case: she sent the join form and came back", () => {
  itBuilt('her request waits at the desk: "Request sent", never the not-on-the-list card again', () => {
    expect(comeBackView(WAITING)).toBe('sent');
  });
});

describe('comeBackView', () => {
  itBuilt('the desk already added her: found (straight in)', () => {
    expect(comeBackView(FOUND)).toBe('found');
  });
  itBuilt('nothing arrived: the same card with the gave-up line', () => {
    expect(comeBackView(NOTHING)).toBe('same');
    expect(comeBackView(NO_PHONE)).toBe('same');
  });
  itBuilt('offline: never "Request sent" on a guess', () => {
    expect(comeBackView('offline')).toBe('offline');
    expect(comeBackView(null)).toBe('offline');
  });
  itBuilt('negative: a declined request is never "sent"', () => {
    expect(comeBackView(DECLINED)).toBe('same');
  });
});

describe('the front desk come-back (B7)', () => {
  itBuilt('the desk added her: found', () => {
    expect(deskComeBack({ linked: true, under18: false })).toBe('found');
  });
  itBuilt('not yet: the desk line and Try again', () => {
    expect(deskComeBack({ linked: false, under18: false })).toBe('deskWait');
  });
  itBuilt('offline', () => {
    expect(deskComeBack({ linked: 'offline', under18: false })).toBe('offline');
  });
  itBuilt('under 18: verify the number again', () => {
    expect(deskComeBack({ linked: false, under18: true })).toBe('verifyAgain');
  });
});

describe('the "left for the join page" mark (B6): 24 h, this gym only, never a number', () => {
  itBuilt('saved and read back', () => {
    const m = makeLeftMark('crispy', 'join', NOW);
    expect(m).toEqual({ code: 'CRISPY', kind: 'join', at: NOW });
    expect(parseLeftMark(JSON.stringify(m), 'CRISPY', NOW + 60 * MIN)).toEqual(m);
    expect(LEFT_KEY).toBe('forgeai-gym-left');
  });
  itBuilt('ignored after 24 hours, for another gym, or when unreadable', () => {
    const raw = JSON.stringify(makeLeftMark('CRISPY', 'desk', NOW));
    expect(parseLeftMark(raw, 'CRISPY', NOW + 24 * 60 * MIN + 1)).toBeNull();
    expect(parseLeftMark(raw, 'IRONGYM', NOW)).toBeNull();
    expect(parseLeftMark('{bad', 'CRISPY', NOW)).toBeNull();
    expect(parseLeftMark(null, 'CRISPY', NOW)).toBeNull();
  });
  itBuilt('negative: the mark never holds a number', () => {
    const raw = JSON.stringify(makeLeftMark('CRISPY', 'join', NOW));
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(['at', 'code', 'kind']);
  });
});

describe('what counts as a come-back (watchComeBack rule)', () => {
  itBuilt('background -> active only', () => {
    expect(isComeBack('background', 'active')).toBe(true);
  });
  itBuilt('negative: pulling the notification shade down (inactive -> active) is not a come-back', () => {
    expect(isComeBack('inactive', 'active')).toBe(false);
    expect(isComeBack('active', 'background')).toBe(false);
  });
});

describe('"Become a member" on the card', () => {
  const buttons = { become: true, ask: true, desk: null };
  itBuilt('a fresh proof: Become a member', () => {
    expect(becomeButton({ buttons, proofAtMs: NOW - 5 * MIN, nowMs: NOW, sent: false })).toBe('become');
  });
  itBuilt('a proof older than 15 minutes: "Verify your number again" in its place', () => {
    expect(becomeButton({ buttons, proofAtMs: NOW - 16 * MIN, nowMs: NOW, sent: false })).toBe('verifyAgain');
    expect(becomeButton({ buttons, proofAtMs: null, nowMs: NOW, sent: false })).toBe('verifyAgain');
  });
  itBuilt('negative: after her request was sent, no second Become a member', () => {
    expect(becomeButton({ buttons, proofAtMs: NOW - MIN, nowMs: NOW, sent: true })).toBeNull();
  });
  itBuilt('negative: the gym does not take members online (or under 18): none', () => {
    expect(becomeButton({ buttons: { become: false, ask: false, desk: null }, proofAtMs: NOW, nowMs: NOW, sent: false })).toBeNull();
  });
});

describe('Android Back and iPhone swipe always move her on (D8, B8)', () => {
  const welcome: [BackStep, string][] = [
    ['form', 'later'],
    ['waiting', 'startAgain'],
    ['saving', 'wait'],
    ['checking', 'wait'],
    ['found', 'wait'],
    // 1b (design E10, F426): the not-on-list card goes back to the number step ("Skip for now" stays its button).
    ['notOnList', 'form'],
    ['sent', 'continue'],
    ['taken', 'later'],
  ];
  for (const [step, want] of welcome) {
    itBuilt(`join screen, ${step} -> ${want}`, () => {
      expect(backPressAction({ where: 'joinW', step })).toBe(want);
      expect(backPressAction({ where: 'back', step })).toBe(want);
    });
  }
  itBuilt('the switch screen: back to her old gym, nothing changes', () => {
    expect(backPressAction({ where: 'joinSwitch', step: 'form' })).toBe('oldGym');
  });
  itBuilt('the verify form: Verify later', () => {
    expect(backPressAction({ where: 'verifyForm', step: 'form' })).toBe('later');
  });
  itBuilt('the sign-in screen: the phone does its normal Back', () => {
    expect(backPressAction({ where: 'signFirst', step: 'form' })).toBe('system');
  });
});

describe('the welcome wires Android Back on every join step (D8; source checks, both phones share this code)', () => {
  const src = (rel: string): string =>
    require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../../src', rel), 'utf8') as string;
  it('Back on a join step asks the join step first (before the start view leaves)', () => {
    const w = src('onboarding/components/WelcomeScreen.tsx');
    const press = w.indexOf("addEventListener('hardwareBackPress'");
    const join = w.indexOf('if (joinBack.current) return joinBack.current();', press);
    const leave = w.indexOf('return googleBusy.current;', press);
    expect(press).toBeGreaterThan(0);
    expect(join).toBeGreaterThan(press);
    expect(join).toBeLessThan(leave);
  });
  it('the join step follows the one rule: Start again, Skip for now, Continue, waits while checking', () => {
    const w = src('onboarding/components/WelcomeScreen.tsx');
    expect(w).toContain("backPressAction({ where: 'joinW', step })");
    expect(w).toContain("if (a === 'startAgain') restartVerify();");
    expect(w).toContain("else if (a === 'skip' || a === 'continue') onLater();");
  });
  it('F467 (owner bug 21 Dec 2026): Back on the join form leaves the app; it never counts as "Verify later"', () => {
    const w = src('onboarding/components/WelcomeScreen.tsx');
    const fn = w.slice(w.indexOf('const backMovesOn'), w.indexOf('const otherView'));
    // his case: Back right after the join screen drew went straight to Workout with no gym
    expect(fn).toContain("if (a === 'later') return false;");
    expect(fn).not.toMatch(/'later'[^\n]*onLater\(\)/);
    // the rule itself still says 'later' for the form; the welcome leaves the app instead of acting on it
    expect(backPressAction({ where: 'joinW', step: 'form' })).toBe('later');
  });
  it('F467: the next launch opens the join screen again (the gym link is saved on the phone and read back)', () => {
    const inv = src('shop/pendingInvite.ts');
    expect(inv).toContain('AsyncStorage.setItem(PENDING_LINK_STORAGE_KEY');
    const code = src('onboarding/components/WelcomeGymCode.tsx');
    expect(code).toContain('void restorePendingLinks().then(reread);');
    // the setup questions never start while a gym code waits (they would skip the join screen)
    expect(src('onboarding/components/WelcomeScreen.tsx')).toMatch(/const stepsNow =[\s\S]{0,400}!gymCodeWaiting &&/);
  });
  it('"Verify later" on Back names the gym the join screen found', () => {
    expect(src('onboarding/components/JoinQuiet.tsx')).toContain('onGymName?.(foundName);');
    // onboarding-signup-fixes D10: with the name typed there (never the number).
    expect(src('onboarding/components/WelcomeScreen.tsx')).toContain("() => backMovesOn('form', () => joinLater(quietGym.current, quietNames.current))");
  });
  it('negative: only the join FORM leaves the app (F467); every step after a proof returns true', () => {
    const w = src('onboarding/components/WelcomeScreen.tsx');
    const fn = w.slice(w.indexOf('const backMovesOn'), w.indexOf('const otherView'));
    expect(fn).toContain('return true;');
    expect(fn.match(/return false/g) ?? []).toHaveLength(1);
  });
});

describe('the words (member-words; "Try again", never "Check again")', () => {
  itBuilt('Request sent card', () => {
    expect(COME_BACK_WORDS.sentTitle('Crispy Curves')).toBe('Request sent to Crispy Curves');
    expect(COME_BACK_WORDS.sentTitle('  ')).toBe('Request sent to your gym');
    expect(COME_BACK_WORDS.sentLines).toEqual([
      'The front desk confirms your membership soon.',
      'Not paid yet? You can pay at the gym desk on your first visit.',
    ]);
    expect(COME_BACK_WORDS.continue).toBe('Continue');
  });
  itBuilt('the other lines', () => {
    expect(COME_BACK_WORDS.gaveUp).toBe('If you sent the form, the front desk will confirm it soon. If you did not, tap Become a member to finish.');
    expect(COME_BACK_WORDS.verifyAgain).toBe('Verify your number again');
    expect(COME_BACK_WORDS.relaunch('Crispy Curves')).toBe('Verify your number again to finish joining Crispy Curves.');
    expect(COME_BACK_WORDS.deskLine).toBe('When the desk adds your number, tap Try again.');
    expect(COME_BACK_WORDS.tryAgain).toBe('Try again');
    expect(COME_BACK_WORDS.offline).toBe('You are offline. Tap “Try again” when you are back online.');
    // 1b (design E9, final words): the app promises itself, never a push (review P6).
    expect(COME_BACK_WORDS.deskNotYet).toBe('The desk has not replied yet. You will see it here as soon as they do.');
  });
  itBuilt('negative: no line says "check" and none promises a payment the app cannot prove', () => {
    const lines = [
      COME_BACK_WORDS.sentTitle('X'),
      ...COME_BACK_WORDS.sentLines,
      COME_BACK_WORDS.gaveUp,
      COME_BACK_WORDS.verifyAgain,
      COME_BACK_WORDS.relaunch('X'),
      COME_BACK_WORDS.deskLine,
      COME_BACK_WORDS.offline,
      COME_BACK_WORDS.deskNotYet,
    ];
    for (const l of lines) expect(l).not.toMatch(/\bcheck\b|you paid/i);
  });
});

// SERIOUS (build helper, 15 Dec): today's join page reads the ticket only as exactly "#t=<48 hex>", so the app must not
// add "&app=1055" until join-online.html accepts it AND is deployed (a web release step). Until then this stays it.fails.
const WEB_FLAG_LIVE = false;
const itWeb = WEB_FLAG_LIVE ? it : it.fails;
describe('the join page knows it was opened from the app (Back to MettleUp)', () => {
  itWeb('app=1055 rides after the #, with or without a ticket', () => {
    expect(joinPageUrl('ab12cd', 'tkt')).toBe('https://app.mettleup.fit/m/AB12CD#t=tkt&app=1055');
    expect(joinPageUrl('AB12CD', null)).toBe('https://app.mettleup.fit/m/AB12CD#app=1055');
  });
});

describe('R-1055 rows 1-5 wired on the not-on-list card (source checks; both phones share this code)', () => {
  const src = (rel: string): string =>
    require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../../src', rel), 'utf8') as string;
  it('the mark is saved before the join page or the desk opens, and dropped when found, finished or erased', () => {
    const g = src('onboarding/gymFirstApi.ts');
    expect(g.indexOf("noteLeft('join');")).toBeLessThan(g.indexOf('open(joinPageUrl(t.joinCode, t.ticket));'));
    expect(g.indexOf("noteLeft('desk');")).toBeLessThan(g.indexOf('Linking.openURL(url).catch'));
    expect(g.match(/dropLeft\(\);/g)?.length).toBeGreaterThanOrEqual(3);
  });
  it('every come-back reads once (one at a time); the join page reads membership, the desk reads the relink', () => {
    const g = src('onboarding/gymFirstApi.ts');
    const fn = g.slice(g.indexOf('export async function readComeBack'), g.indexOf('async function onFound'));
    expect(fn).toContain('if (comeBackReading ||');
    expect(fn).toContain('apiRelink(link.memberKey)');
    expect(fn).toContain('apiMembership(link.memberKey)');
    // NEGATIVE: a come-back never starts a WhatsApp check.
    expect(fn).not.toMatch(/startCheck|startVerify|openWhatsApp/);
    const v = src('shop/VerifyMembership.tsx');
    // 1b proof find (21 Dec 2026): the app coming back by itself reads as 'appFront' (keeps the sent lines).
    expect(v).toContain("if (isComeBack(prev, next)) void readComeBack('appFront');");
  });
  it('Request sent card: title, the two lines, Continue; no "Become a member" there (no double payment)', () => {
    const v = src('shop/VerifyMembership.tsx');
    const sent = v.slice(v.indexOf("if (show.view === 'sent') {"), v.indexOf('const askLabel ='));
    expect(sent).toContain('testID="verify-membership-sent"');
    expect(sent).toContain('<PrimaryButton label={COME_BACK_WORDS.continue} onPress={onLater} testID="verify-membership-continue" />');
    expect(sent).not.toContain('becomeMember');
  });
  it('the gave-up, desk and offline lines; Try again reads again; an old proof verifies again', () => {
    const v = src('shop/VerifyMembership.tsx');
    expect(v).toContain('testID="verify-membership-come-back"');
    // 1b (design E9): "Trying again…" and disabled while the read runs; each tap reads again.
    expect(v).toContain('onPress={() => void readComeBack()}');
    expect(v).toContain('testID="verify-membership-try-again"');
    expect(v).toContain('testID="verify-membership-verify-again"');
    expect(COME_BACK_WORDS.tryAgain).toBe('Try again');
  });
  it('Android Back on the Request sent card is Continue (D8)', () => {
    expect(src('onboarding/components/WelcomeScreen.tsx')).toContain("useGymFirst.getState().comeBack === 'sent' ? 'sent' : joinStep");
  });
});
