/**
 * R-1023 (ledger ON-B, design note docs/designs/R-1023.md): "Join your gym" in one step on Android, signed in: the
 * approved prototype's Quiet list (screen joinW), "Join and verify with WhatsApp", no "verify later", the check BEFORE
 * the join, and the verified state from Find my gym. Pure rules only: when the Quiet list shows (both platforms),
 * which face shows, the prototype's exact words, the name checks and start values, the benefits summary and
 * all-switch, the held join kept on the phone and what a retry does, and the verified state with a stale proof.
 */
import { describe, expect, it } from 'vitest';

import {
  allBenefitsOn,
  benefitsSummary,
  heldNextStep,
  JOIN_QUIET_WORDS,
  joinQuietFace,
  joinQuietStack,
  keptNumberFill,
  keptNumberTyped,
  nameCheck,
  parseHeldJoin,
  quietJoinShown,
  quietStartName,
  setAllBenefits,
  verifiedFace,
  welcomeJoinView,
  type HeldJoin,
} from '@/onboarding/joinQuiet';
import type { SharingChoice } from '@/shop/joinSharing';

// Flipped to true by the build commit (tests first: before it, each check is expected to fail).
const BUILT = true;
const itBuilt = BUILT ? it : it.fails;

const ALL: SharingChoice = { trainers: true, machines: true, messages: true };
const NONE: SharingChoice = { trainers: false, machines: false, messages: false };
const KEYS: (keyof SharingChoice)[] = ['trainers', 'machines', 'messages'];

describe('quietJoinShown: the Quiet list on both phones whenever a gym code waits (R-1059 B2; sign-in comes first)', () => {
  itBuilt('full table, both platforms: the gym code alone decides', () => {
    for (const android of [true, false])
      for (const signedIn of [true, false])
        for (const code of ['CRISPY', null, '  ']) {
          const want = code != null && code.trim().length > 0;
          expect(quietJoinShown({ android, signedIn, code })).toBe(want);
        }
  });

  itBuilt('iPhone shows it too (R-1059: the old R-917 join left the welcome)', () => {
    expect(quietJoinShown({ android: false, signedIn: true, code: 'CRISPY' })).toBe(true);
  });
});

describe('welcomeJoinView: which join view the welcome draws (G2 A2)', () => {
  itBuilt('a held join on the form step is the Quiet list, never the old verify form', () => {
    expect(welcomeJoinView({ held: true, joinedOld: false, step: 'form', quiet: true })).toBe('quiet');
    expect(welcomeJoinView({ held: true, joinedOld: true, step: 'form', quiet: true })).toBe('quiet');
  });

  itBuilt('a held join while the check runs shows the progress cards (waiting, checking, not on the list)', () => {
    for (const step of ['waiting', 'saving', 'checking', 'notOnList', 'found'] as const) {
      expect(welcomeJoinView({ held: true, joinedOld: false, step, quiet: true })).toBe('progress');
    }
  });

  itBuilt("an old R-917 join (no held join) keeps today's verify screen", () => {
    expect(welcomeJoinView({ held: false, joinedOld: true, step: 'form', quiet: false })).toBe('verify');
  });

  itBuilt("no held join: the Quiet list when quietJoinShown, else today's join", () => {
    expect(welcomeJoinView({ held: false, joinedOld: false, step: 'form', quiet: true })).toBe('quiet');
    expect(welcomeJoinView({ held: false, joinedOld: false, step: 'form', quiet: false })).toBe('old');
  });
});

describe('joinQuietFace: loading, form, verified, offline, failed, not found (note 3e)', () => {
  itBuilt('each state', () => {
    expect(joinQuietFace({ look: 'loading', offline: false, verified: false })).toBe('loading');
    expect(joinQuietFace({ look: 'found', offline: false, verified: false })).toBe('form');
    expect(joinQuietFace({ look: 'found', offline: false, verified: true })).toBe('verified');
    expect(joinQuietFace({ look: 'failed', offline: false, verified: false })).toBe('failed');
    expect(joinQuietFace({ look: 'none', offline: false, verified: false })).toBe('none');
  });

  itBuilt('offline wins over every look (gap G7: offline before the join)', () => {
    for (const look of ['loading', 'found', 'failed', 'none'] as const) {
      expect(joinQuietFace({ look, offline: true, verified: false })).toBe('offline');
    }
  });
});

describe("the prototype's exact words (joinW, ef9e5b51 v1796836800-d909)", () => {
  itBuilt('head, rows, caption, benefits, button', () => {
    const w = JOIN_QUIET_WORDS;
    expect(w.title('Crispy Fitness')).toBe('Join Crispy Fitness');
    expect(`${w.leadPre}${w.leadPlus}${w.leadPost}`).toBe('Verify your membership and get MettleUp Plus free while your plan is active.');
    expect(`${w.verifiedPre}${w.verifiedPlus}${w.verifiedPost}`).toBe('✓ Membership verified. MettleUp Plus is free while your plan is active.');
    expect(w.nameRow).toBe('Name');
    expect(w.addName).toBe('Add your name');
    expect(w.firstLabel).toBe('First name');
    expect(w.lastLabel).toBe('Last name');
    expect(w.nameNoteGoogle).toBe('From your Google account. One letter is fine for the last name.');
    expect(w.nameNote).toBe('One letter is fine for the last name.');
    expect(w.phoneRow).toBe('Phone');
    expect(w.prefix).toBe('+91');
    expect(w.phoneHint).toBe('10-digit mobile');
    expect(w.verified).toBe('✓ Verified');
    expect(w.caption).toBe('Use the number you gave the gym. Your gym sees your name.');
    expect(w.captionVerified).toBe('Your gym sees your name.');
    expect(w.benefits).toBe('Additional benefits');
    expect(w.allSwitch).toBe('All additional benefits');
    expect(w.review).toBe('Review benefits');
    expect(w.hide).toBe('Hide benefits');
    expect(w.stay).toBe(
      'You stay in your gym even if you switch these off. You can change them anytime in Settings. Your gym always gets 2 numbers each day: how many workouts you did and the total weight you lifted. Other members see your name and workouts only if you share with gym mates.',
    );
    expect(w.notYourGym).toBe('Not your gym? Other ways to start');
    expect(w.button).toBe('Join and verify with WhatsApp');
    expect(w.buttonVerified('Crispy Fitness')).toBe('Join Crispy Fitness');
    expect(w.firstMissing).toBe('Type your first name.');
    expect(w.lastMissing).toBe('Type your last name, or just its first letter.');
  });

  itBuilt('the offline card (gap G7, not drawn in the prototype: note 3e)', () => {
    expect(JOIN_QUIET_WORDS.offlineTitle).toBe('You’re offline');
    expect(JOIN_QUIET_WORDS.offlineBody).toBe('Joining your gym needs the internet. Your workouts still work without it.');
    expect(JOIN_QUIET_WORDS.tryAgain).toBe('Try again');
  });

  itBuilt('no "verify later" anywhere on this screen (owner 10 Dec, decision 1)', () => {
    const all = JSON.stringify(JOIN_QUIET_WORDS, (_k, v: unknown) => (typeof v === 'function' ? (v as (g: string) => string)('Gym') : v));
    expect(all.toLowerCase()).not.toContain('verify later');
    expect(all.toLowerCase()).not.toContain('join now');
    expect(all).not.toContain('Apple');
  });
});

describe('nameCheck: first and last name needed (prototype nameOk)', () => {
  itBuilt('empty first, empty last, one letter, spaces', () => {
    expect(nameCheck('', 'Sharma')).toBe('Type your first name.');
    expect(nameCheck('   ', 'Sharma')).toBe('Type your first name.');
    expect(nameCheck('Asha', '')).toBe('Type your last name, or just its first letter.');
    expect(nameCheck('Asha', ' ')).toBe('Type your last name, or just its first letter.');
    expect(nameCheck('Asha', 'S')).toBeNull();
    expect(nameCheck(' Asha ', 'Sharma')).toBeNull();
  });
});

describe('quietStartName: the start values of the name row (note 3b)', () => {
  itBuilt("Google's parts win; else the draft name split at the first space", () => {
    expect(quietStartName({ google: { first: 'Asha', last: 'Rao' }, draft: 'Someone Else' })).toEqual({ first: 'Asha', last: 'Rao' });
    expect(quietStartName({ google: { first: 'Asha', last: null }, draft: '' })).toEqual({ first: 'Asha', last: '' });
    expect(quietStartName({ google: null, draft: 'Rahul Kumar Sharma' })).toEqual({ first: 'Rahul', last: 'Kumar Sharma' });
    expect(quietStartName({ google: { first: null, last: null }, draft: '  Rahul  ' })).toEqual({ first: 'Rahul', last: '' });
    expect(quietStartName({ google: null, draft: '' })).toEqual({ first: '', last: '' });
  });
});

describe('benefits: summary and the all-switch (prototype benSummary, featAll)', () => {
  itBuilt('summary: all on, none, some', () => {
    expect(benefitsSummary(ALL, KEYS)).toBe('Trainer coaching, live gym crowd and gym news');
    expect(benefitsSummary(NONE, KEYS)).toBe('Off. Switch them on anytime in Settings.');
    expect(benefitsSummary({ trainers: true, machines: false, messages: true }, KEYS)).toBe('2 of 3 on');
    expect(benefitsSummary({ trainers: false, machines: false, messages: true }, KEYS)).toBe('1 of 3 on');
  });

  itBuilt('the all-switch is on when any shown one is on; it sets every shown one, never a hidden one', () => {
    expect(allBenefitsOn(NONE, KEYS)).toBe(false);
    expect(allBenefitsOn({ ...NONE, machines: true }, KEYS)).toBe(true);
    expect(setAllBenefits(ALL, KEYS, false)).toEqual(NONE);
    expect(setAllBenefits(NONE, KEYS, true)).toEqual(ALL);
    expect(setAllBenefits(NONE, ['trainers', 'machines'], true)).toEqual({ trainers: true, machines: true, messages: false });
  });
});

describe('parseHeldJoin: the held join kept on the phone (own key, v1, 24 h; G2 A1, A7)', () => {
  const NOW = 1_800_000_000_000;
  const held: HeldJoin = { v: 1, code: 'CRISPY', gymName: 'Crispy Fitness', first: 'Asha', last: 'Rao', choice: ALL, joined: false, at: NOW - 1000 };

  itBuilt('a good record comes back whole', () => {
    expect(parseHeldJoin(JSON.stringify(held), NOW)).toEqual(held);
    expect(parseHeldJoin(JSON.stringify({ ...held, joined: true }), NOW)?.joined).toBe(true);
  });

  itBuilt('none, damaged, another version, an old R-917 record, 24 h old: null', () => {
    expect(parseHeldJoin(null, NOW)).toBeNull();
    expect(parseHeldJoin('{not json', NOW)).toBeNull();
    expect(parseHeldJoin(JSON.stringify({ ...held, v: 2 }), NOW)).toBeNull();
    expect(parseHeldJoin(JSON.stringify({ code: 'CRISPY', gymName: 'Crispy Fitness', firstName: 'Asha', at: NOW }), NOW)).toBeNull();
    expect(parseHeldJoin(JSON.stringify({ ...held, at: NOW - 24 * 60 * 60 * 1000 }), NOW)).toBeNull();
    expect(parseHeldJoin(JSON.stringify({ ...held, at: NOW + 60_000 }), NOW)).toBeNull();
  });

  itBuilt('a bad choice is saved as all off (never on by accident)', () => {
    expect(parseHeldJoin(JSON.stringify({ ...held, choice: { trainers: 'yes' } }), NOW)?.choice).toEqual(NONE);
  });
});

describe('heldNextStep: after a proof, the join once, then the claim (G2 A3, B9)', () => {
  itBuilt('not joined: join with a live proof, else a fresh check', () => {
    expect(heldNextStep({ joined: false, proofLive: true })).toBe('join');
    expect(heldNextStep({ joined: false, proofLive: false })).toBe('check');
  });

  itBuilt('joined already: never a second join; claim with a live proof, else one membership read', () => {
    expect(heldNextStep({ joined: true, proofLive: true })).toBe('claim');
    expect(heldNextStep({ joined: true, proofLive: false })).toBe('membership');
  });
});

describe('verifiedFace: the verified Quiet list only with a fresh proof for this gym, phone in no gym (G2 A4, A8, B14)', () => {
  const fresh = { proofWaiting: true, foundCode: 'CRISPY', code: 'crispy', foundMobile: '9876543210', inGym: false };

  itBuilt('fresh proof for this gym, in no gym: verified, the number shown "98765 43210"', () => {
    expect(verifiedFace(fresh)).toEqual({ verified: true, phone: '9876543210', shown: '98765 43210' });
  });

  itBuilt('stale proof: the unverified Quiet list with the number filled in', () => {
    expect(verifiedFace({ ...fresh, proofWaiting: false })).toEqual({ verified: false, phone: '9876543210', shown: '98765 43210' });
  });

  itBuilt("another gym's proof, a phone in a gym, no number: not verified", () => {
    expect(verifiedFace({ ...fresh, foundCode: 'OTHER' }).verified).toBe(false);
    expect(verifiedFace({ ...fresh, foundCode: 'OTHER' }).phone).toBe('');
    expect(verifiedFace({ ...fresh, inGym: true }).verified).toBe(false);
    expect(verifiedFace({ ...fresh, foundMobile: null })).toEqual({ verified: false, phone: '', shown: '' });
  });
});

describe('join-one-journey B2: the number that she verified a moment ago fills the box, and needs no WhatsApp', () => {
  const ME = '9876543210';
  it('the exact words of the small line, and the button is "Join <gym>"', () => {
    expect(JOIN_QUIET_WORDS.proofKept).toBe('You verified this number a moment ago. You do not need WhatsApp again.');
    expect(JOIN_QUIET_WORDS.title('Crispy Fitness')).toBe('Join Crispy Fitness');
  });
  it('fills an empty box only: a typed number stays, and with no kept proof the box stays empty', () => {
    expect(keptNumberFill('', ME)).toBe(ME);
    expect(keptNumberFill('  ', ME)).toBe(ME);
    expect(keptNumberFill('9000000001', ME)).toBeNull();
    expect(keptNumberFill('9', ME)).toBeNull();
    expect(keptNumberFill('', null)).toBeNull();
  });
  it('the line and the button only while the typed number is the verified one', () => {
    expect(keptNumberTyped(ME, ME)).toBe(true);
    expect(keptNumberTyped('98765 43210', ME)).toBe(true);
    expect(keptNumberTyped('9000000001', ME)).toBe(false);
    expect(keptNumberTyped('987654321', ME)).toBe(false);
    expect(keptNumberTyped('', ME)).toBe(false);
    expect(keptNumberTyped(ME, null)).toBe(false);
  });
});

describe('joinQuietStack: large text on a narrow phone stacks the name boxes and the phone row (G5 feel finding)', () => {
  it('normal text keeps the prototype rows side by side on 360 and 411 dp phones', () => {
    expect(joinQuietStack(360, 1)).toEqual({ names: false, phone: false });
    expect(joinQuietStack(411, 1)).toEqual({ names: false, phone: false });
  });
  it('the largest text on a 360 dp phone stacks both (run 48991984503 cut "e.g. Sharma" and "10-digit mobile")', () => {
    expect(joinQuietStack(360, 2)).toEqual({ names: true, phone: true });
  });
  it('a wider phone keeps the phone row side by side longer than the name boxes', () => {
    expect(joinQuietStack(411, 1.3)).toEqual({ names: false, phone: false });
    expect(joinQuietStack(360, 1.3).names).toBe(true);
  });
});
