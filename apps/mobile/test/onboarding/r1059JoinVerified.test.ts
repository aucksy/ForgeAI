/**
 * R-1059 (decisions D1, D2, D10, D18, D22; review J1, J2, J4, J7, J11; build notes B2, B3): a verified number before
 * every gym join, on BOTH phones. The Quiet join screen shows on Android AND iPhone whenever a gym code waits; its
 * "Verify later" never joins (the gym is remembered for the Gym tab door); the app's own joins (QR after the welcome,
 * a typed code, a door link) use the same screen; a switch to another gym asks about open orders first and changes
 * nothing until the proof; a number that is another account's phone sign-in never joins.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { quietJoinShown, welcomeJoinView, type HeldJoin } from '@/onboarding/joinQuiet';
import { inviteJoinView, JOIN_VERIFIED_WORDS, laterPlan, switchSteps, VERIFY_LINES } from '@/onboarding/joinVerified';
import { NUMBER_TAKEN_WORDS, numberCheckFrom, numberTakenButtons } from '@/onboarding/numberTaken';
import { FRONT_DESK_WORDS } from '@/shop/frontDesk';

// Flipped to true by the build commit (tests first: before it, each check is expected to fail).
const BUILT = true;
const itBuilt = BUILT ? it : it.fails;
// The welcome and InviteScreen wiring (B2) is the next build step: quietJoinShown flips with it.
const UI_BUILT = true;
const itUi = UI_BUILT ? it : it.fails;

const PLATFORMS = ['ios', 'android'] as const;
const NOW = Date.UTC(2026, 11, 15, 6, 0, 0);
const HELD: HeldJoin = {
  v: 1,
  code: 'CRISPY',
  gymName: 'Crispy Curves',
  first: 'Priya',
  last: 'S',
  choice: { trainers: true, machines: true, messages: true },
  joined: false,
  at: NOW - 60_000,
};

afterEach(() => vi.unstubAllGlobals());

describe('the Quiet join screen shows on both phones (B2, D21)', () => {
  for (const os of PLATFORMS) {
    itUi(`${os}: a gym code waiting shows the Quiet join screen`, () => {
      expect(quietJoinShown({ android: os === 'android', signedIn: true, code: 'CRISPY' })).toBe(true);
    });
    itUi(`${os}: the gate is the gym code only (every member is signed in first)`, () => {
      expect(quietJoinShown({ android: os === 'android', signedIn: false, code: 'CRISPY' })).toBe(true);
    });
    it(`${os}: no gym code, no join screen`, () => {
      for (const code of [null, '', '   ']) {
        expect(quietJoinShown({ android: os === 'android', signedIn: true, code })).toBe(false);
      }
    });
  }
});

describe('the join screen words (D1, D10, J7, D22)', () => {
  itBuilt('"Verify later" replaces "Join now, verify later"', () => {
    expect(JOIN_VERIFIED_WORDS.later).toBe('Verify later');
    expect(JOIN_VERIFIED_WORDS.laterToast('Crispy Curves')).toBe('Verify your number anytime on the Gym tab to join Crispy Curves.');
  });

  itBuilt('the phone error names the way on', () => {
    expect(JOIN_VERIFIED_WORDS.phoneError).toBe('Type your 10-digit mobile number, or tap “Verify later”.');
  });

  itBuilt('the privacy lines, gym mode and find mode', () => {
    expect(VERIFY_LINES.gym('Crispy Curves')).toBe("We use your number only to find you on Crispy Curves's member list.");
    expect(VERIFY_LINES.find).toBe(
      'We use your number only to find you on your gym’s member list. If you join, your gym keeps it with your member record.',
    );
  });

  itBuilt('negative: no join word promises a second way back in, and no line says "check" for the WhatsApp step', () => {
    const all = [JOIN_VERIFIED_WORDS.later, JOIN_VERIFIED_WORDS.laterToast('X'), JOIN_VERIFIED_WORDS.phoneError, VERIFY_LINES.gym('X'), VERIFY_LINES.find];
    for (const line of all) {
      expect(line).not.toMatch(/second way back in|signs you in|\bcheck\b/i);
    }
  });

  itBuilt('the "not on the list" time-out line says verify, never check (word rule)', () => {
    expect(FRONT_DESK_WORDS.ticketErrors.BAD_PROOF).toBe('Your verification expired. Tap “Change” and verify your number again.');
  });
});

describe('"Verify later" never joins (D1, B3, D13)', () => {
  itBuilt('with a held join: drops it, remembers the gym for the Gym tab door, shows the toast', () => {
    expect(laterPlan({ held: HELD, code: 'CRISPY', gymName: 'Crispy Curves' })).toEqual({
      join: false,
      dropHeld: true,
      pending: { code: 'CRISPY', gymName: 'Crispy Curves' },
      toast: 'Verify your number anytime on the Gym tab to join Crispy Curves.',
    });
  });

  itBuilt('with no held join (she tapped it before typing a number): the same, nothing to drop', () => {
    const p = laterPlan({ held: null, code: 'CRISPY', gymName: 'Crispy Curves' });
    expect(p.join).toBe(false);
    expect(p.dropHeld).toBe(false);
    expect(p.pending).toEqual({ code: 'CRISPY', gymName: 'Crispy Curves' });
  });

  itBuilt('negative: the plan never carries a phone number', () => {
    const p = laterPlan({ held: HELD, code: 'CRISPY', gymName: 'Crispy Curves' });
    expect(JSON.stringify(p)).not.toMatch(/\d{10}/);
  });
});

describe("the app's own joins (J2) and the switch to another gym (J4, D6)", () => {
  itBuilt('a first join from the app (QR after the welcome, typed code, door link) uses the Quiet screen, host app', () => {
    expect(inviteJoinView('fresh')).toEqual({ view: 'quiet', host: 'app' });
  });

  itBuilt('a switch keeps its own screen', () => {
    expect(inviteJoinView('other')).toEqual({ view: 'switch', host: 'app' });
  });

  itBuilt('switch with an open order: the orders question first, then the WhatsApp step, then join, then leave the old gym', () => {
    expect(switchSteps({ openOrders: true })).toEqual(['askOrders', 'verify', 'join', 'leaveOld']);
  });

  itBuilt('switch with no open order: no orders question; still nothing changes before the proof', () => {
    const s = switchSteps({ openOrders: false });
    expect(s).toEqual(['verify', 'join', 'leaveOld']);
    expect(s.indexOf('verify')).toBeLessThan(s.indexOf('join'));
    expect(s.indexOf('join')).toBeLessThan(s.indexOf('leaveOld'));
  });
});

describe('number on another account (J1, J11, D18): the join waits', () => {
  itBuilt('the words', () => {
    expect(NUMBER_TAKEN_WORDS.title).toBe('This number is on another account');
    expect(NUMBER_TAKEN_WORDS.body('+91 98765 43210')).toBe(
      '+91 98765 43210 is the sign-in number of another MettleUp account. One number can belong to one account only.',
    );
    expect(NUMBER_TAKEN_WORDS.signIn).toBe('Sign in with that account');
    expect(NUMBER_TAKEN_WORDS.another).toBe('Use another number');
    expect(NUMBER_TAKEN_WORDS.later).toBe('Verify later');
    expect(NUMBER_TAKEN_WORDS.moveLine).toBe('To switch to that account, sign out in Settings, then sign in with it.');
  });

  itBuilt('negative: never "You are still in <gym>" (D1)', () => {
    expect(Object.values(NUMBER_TAKEN_WORDS).map((v) => (typeof v === 'function' ? v('X') : v)).join(' ')).not.toMatch(/still in/i);
  });

  itBuilt('the server answer: taken only on {ok, taken: true}; a server error is "no answer", never "not taken"', () => {
    expect(numberCheckFrom({ ok: true, taken: true }, null)).toBe('taken');
    expect(numberCheckFrom({ ok: true, taken: false }, null)).toBe('free');
    expect(numberCheckFrom({ error: 'BAD_PROOF' }, null)).toBe('no-answer');
    expect(numberCheckFrom(null, null)).toBe('no-answer');
  });

  itBuilt('an old server without the function answers "not taken", never a crash (accepted: 0164 is live)', () => {
    expect(numberCheckFrom(null, { code: 'PGRST202' })).toBe('free');
    expect(numberCheckFrom(null, { code: '42883' })).toBe('free');
  });

  itBuilt('"Sign in with that account" only when this phone holds no workouts of the current account', () => {
    expect(numberTakenButtons(0)).toEqual({ signIn: true, another: true, later: true, moveLine: false });
    expect(numberTakenButtons(3)).toEqual({ signIn: false, another: true, later: true, moveLine: true });
  });
});

describe('the join screen wiring (source checks; both phones share this code)', () => {
  const src = (rel: string): string =>
    require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../../src', rel), 'utf8') as string;
  it('"Verify later" shows under the button and never joins (it calls the host, not the join)', () => {
    const q = src('onboarding/components/JoinQuiet.tsx');
    expect(q).toContain('testID="join-quiet-later"');
    // onboarding-signup-fixes D10: the typed name goes with it (never the number).
    expect(q).toContain('onPress={() => onLater(gym.gymName, { first: first.trim(), last: last.trim() })}');
    expect(q).not.toMatch(/Join now, verify later/);
  });
  it('the phone error names "Verify later"; the privacy line is the gym-mode line (D10, D22)', () => {
    const q = src('onboarding/components/JoinQuiet.tsx');
    expect(q).toContain('setError(JOIN_VERIFIED_WORDS.phoneError)');
    expect(q).toContain('VERIFY_LINES.gym(gym.gymName)');
    expect(q).not.toMatch(/second way back in/);
  });
  it('iPhone number pad gets a Done bar; Android closes the keyboard on done (I22)', () => {
    const q = src('onboarding/components/JoinQuiet.tsx');
    expect(q).toContain('<WithPadDone screen="join-quiet" testID="join-quiet-done">');
    expect(q).toContain('returnKeyType="done"');
  });
  it('the welcome and the app pass their own "Verify later" (pending gym for the door, no join)', () => {
    const w = src('onboarding/components/WelcomeScreen.tsx');
    expect(w).toContain('onLater={joinLater}');
    expect(w).toContain('void savePendingGym({ joinCode: plan.pending.code, gymName: plan.pending.gymName, first: plan.pending.first, last: plan.pending.last });');
    const i = src('shop/InviteScreen.tsx');
    expect(i).toContain('host="app"');
    expect(i).toContain('void savePendingGym({ joinCode: plan.pending.code, gymName: plan.pending.gymName, first: plan.pending.first, last: plan.pending.last });');
  });
  it('negative: the app join never shows the old tick box for a first join (D2): the fresh join is the Quiet list', () => {
    const i = src('shop/InviteScreen.tsx');
    expect(i).toContain("const quietFresh = standing === 'fresh' && inviteJoinView('fresh').view === 'quiet';");
  });
});

describe('numberTaken after EVERY proof, normal gym joins too (J1, J11)', () => {
  const src = (rel: string): string =>
    require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../../src', rel), 'utf8') as string;
  it('a held join on the welcome shows the taken card (not the join form) on both phones', () => {
    expect(welcomeJoinView({ held: true, joinedOld: false, step: 'taken', quiet: true })).toBe('progress');
  });
  it('the proof asks "another account?" before the held join joins and before the claim', () => {
    const g = src('onboarding/gymFirstApi.ts');
    const on = g.indexOf('async function onProof(proof: string)');
    const ask = g.indexOf("if (check === 'taken')", on);
    const join = g.indexOf('await joinHeldNow()', on);
    const claim = g.indexOf('apiClaimPhone(link.memberKey, proof)', on);
    expect(ask).toBeGreaterThan(on);
    expect(ask).toBeLessThan(join);
    expect(ask).toBeLessThan(claim);
    expect(g).toContain("useGymFirst.setState({ ...START, step: 'taken' });");
  });
  it('negative: taken never joins: the verify card draws "This number is on another account" with its own ways on', () => {
    const v = src('shop/VerifyMembership.tsx');
    expect(v).toContain("if (step === 'taken') {");
    expect(v).toContain('onAnother={tryAnotherNumber} onLater={onLater}');
  });
});

describe('the switch (J4, D1, D6, D8; source checks, both phones share this code)', () => {
  const src = (rel: string): string =>
    require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../../src', rel), 'utf8') as string;
  it('Switch asks about open orders first, then holds the switch for the verify screen (no join there)', () => {
    const i = src('shop/InviteScreen.tsx');
    // The whole tap (join-one-journey: a first join never goes through it): only a switch that she agreed to is held.
    const sw = i.slice(i.indexOf('const onJoin = async'), i.indexOf('const standing = code && hydrated'));
    expect(sw).toContain("if (stayed || standing !== 'other') return;");
    expect(sw.indexOf('askSwitchFirst(code, newGym)')).toBeGreaterThan(-1);
    expect(sw.indexOf('askSwitchFirst(code, newGym)')).toBeLessThan(sw.indexOf('holdSwitch('));
    expect(sw).not.toMatch(/joinFromInvite|askAndSwitchGym|applyJoinSharing/);
  });
  it('after the proof: orders settle, then the join that lets the old gym go', () => {
    const g = src('onboarding/gymFirstApi.ts');
    const fn = g.slice(g.indexOf('async function joinHeldNow'), g.indexOf('export async function startJoinVerify'));
    // Review fix (15 Dec 2026): the order lives in onboarding/switchJoin (name, new gym answers, cancel, join), driven
    // against a fake gym in r1059SwitchOrders.test.ts.
    expect(fn.indexOf('settle: settleSwitchOrders')).toBeGreaterThan(-1);
    expect(fn.indexOf('settle: settleSwitchOrders')).toBeLessThan(fn.indexOf('join: () => joinFromInvite(h.code, name)'));
    const sj = src('onboarding/switchJoin.ts');
    expect(sj.indexOf('await s.settle()')).toBeLessThan(sj.indexOf('await s.join()'));
  });
  it('Back or Verify later on the switch: she stays at her old gym; nothing changes', () => {
    const i = src('shop/InviteScreen.tsx');
    expect(i).toContain('onLater={switching ? stayOld : later}');
    expect(i).toContain('if (switching) return stayOld();');
    expect(JOIN_VERIFIED_WORDS.stayToast('Iron Den Gym')).toBe('You stay at Iron Den Gym. Nothing changes.');
  });
  it('D2: the switch screen shows no 18+ box and never asks for it; the SPEC joinSwitch line shows instead', () => {
    const i = src('shop/InviteScreen.tsx');
    expect(i).toContain("const notAgreed = standing === 'other' ? null : agreementWords(agreed);");
    expect(i).toContain("tickLine={standing === 'other' ? GYM_FIRST_WORDS.switchTickLine : undefined}");
    const c = src('onboarding/components/GymFirstJoin.tsx');
    // The line replaces the box (one or the other, never both).
    expect(c).toMatch(/\{tickLine \? \(\s*<Text [^>]*testID="join-tick-line">\s*\{tickLine\}\s*<\/Text>\s*\) : \(\s*<View>\s*<AgreeBox/);
    expect(src('onboarding/gymFirst.ts')).toContain(
      "'Each day your gym gets 2 numbers: how many workouts you did and the total weight you lifted. Other members see your name and workouts only if you share with gym mates.'",
    );
  });
  it('negative: a first join that is not the Quiet list still asks for the 18+ box', () => {
    const i = src('shop/InviteScreen.tsx');
    expect(i).not.toMatch(/const notAgreed = null/);
    expect(i).toMatch(/: agreementWords\(agreed\);/);
    // join-one-journey B3: and the Quiet list asks its own question before every join, also on the verified look.
    const q = src('onboarding/components/JoinQuiet.tsx');
    const join = q.slice(q.indexOf('const join = async'), q.indexOf("if (face === 'loading')"));
    expect(join.indexOf('await tapQuestions(() => closed.current, [() => terms.check(), ')).toBeGreaterThan(-1);
    const words = join.indexOf("if (asked.kind === 'words') return setError(asked.words);");
    expect(words).toBeGreaterThan(join.indexOf('terms.check()'));
    expect(words).toBeLessThan(join.indexOf('await verified.onJoin('));
    expect(join.indexOf('await verified.onJoin(')).toBeLessThan(join.indexOf('await startJoinVerify('));
  });
});

describe('the names the phone runs use on the join and taken screens (R-874; source checks, both phones)', () => {
  const src = (rel: string): string =>
    require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../../src', rel), 'utf8') as string;
  it('welcome back mode: her photo, else her initial, and the "workouts are back" line', () => {
    const q = src('onboarding/components/JoinQuiet.tsx');
    expect(q).toContain('testID="join-quiet-back-photo"');
    expect(q).toContain('testID="join-quiet-back-initial"');
    expect(q).toMatch(/\{head \? \(\s*<Text [^>]*testID="join-quiet-back-line"/);
  });
  it('the privacy line shows only before the proof; the iPhone Done bar closes the keyboard', () => {
    const q = src('onboarding/components/JoinQuiet.tsx');
    expect(q).toMatch(/\{verified \? null : \(\s*<Text style=\{small\} testID="join-quiet-privacy">/);
    // The bar is the shared part's (components/NumberPadDone.tsx); numberPadDone.test.ts presses it.
    expect(q).toContain('<WithPadDone screen="join-quiet" testID="join-quiet-done">');
  });
  it('number on another account: body, move line, sign in, another number (one at a time), Verify later', () => {
    const t = src('onboarding/components/NumberTaken.tsx');
    for (const id of ['number-taken', 'number-taken-body', 'number-taken-move', 'number-taken-sign-in', 'number-taken-later']) {
      expect(t).toContain(`testID="${id}"`);
    }
    // NEGATIVE: "Use another number" is drawn once: ghost under "Sign in with that account", else the main button.
    expect(t).toContain('{buttons.another && signIn ? <GhostButton label={W.another} onPress={onAnother} testID="number-taken-another" /> : null}');
    expect(t).toContain('{buttons.another && !signIn ? <PrimaryButton label={W.another} onPress={onAnother} testID="number-taken-another" /> : null}');
  });
});
