/**
 * R-721 (owner, 30 Nov 2026): MettleUp Plus comes only from a gym (no buying, no prices), a 4-routine limit on
 * Basic, a "Connect your gym membership" card on the Gym tab, a PLUS label in the Workout tab corner and a Plan
 * page in Settings. Every line below is a "Sees" or "Must NOT see" line of docs/designs/R-721.md section 4, plus
 * the iPhone side of section 13 (iPhone: everything open in every case, no Plus words).
 *
 * Tests first (G3): the checks that fail before the build are it.fails and read the new names through dynamic
 * imports, so a missing export fails inside the test, never at collection. The build turns them plain.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { MEMBER_PAYMENTS_LIVE, type MemberAccess, type PaidFeature } from '@forgeai/theme';
import { EMPTY_PLAN, accessOf, type PlanBlob } from '@/plan/memberPlan';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const SRC = join(__dirname, '..', '..', 'src');
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8');

const TODAY = '2026-12-15';
const GYM = 'Iron Temple';

const off: MemberAccess = { all: true, why: 'off' };
const trial: MemberAccess = { all: true, why: 'trial', daysLeft: 12, lastDay: '2026-12-26' };
const trial1: MemberAccess = { all: true, why: 'trial', daysLeft: 1, lastDay: TODAY };
const basic: MemberAccess = { all: false, why: 'free', trialEndedOn: '2026-12-01', gymEnded: null };
const gym: MemberAccess = { all: true, why: 'gym', gymName: GYM, endedOn: null, graceEndsOn: null };
const grace: MemberAccess = { all: true, why: 'gym', gymName: GYM, endedOn: '2026-12-10', graceEndsOn: '2026-12-17' };
const staff: MemberAccess = { all: true, why: 'staff', gymName: GYM };
const bought: MemberAccess = { all: true, why: 'bought', option: 'yearly' };
const ended: MemberAccess = { all: false, why: 'free', trialEndedOn: '2026-11-01', gymEnded: { gymName: GYM, endedOn: '2026-12-01' } };

const STATES: readonly [string, MemberAccess][] = [
  ['free month', trial],
  ['free month, last day', trial1],
  ['Basic', basic],
  ['gym Plus', gym],
  ['gym Plus, grace week', grace],
  ['staff Plus', staff],
  ['bought (later)', bought],
  ['gym ended at a locking gym', ended],
];

/** Anything that hints Plus can be bought, or names a price (Must NOT see, section 4). */
// "get MettleUp Plus free" says what a gym gives; "get MettleUp Plus" with no "free" after it is a buy hint.
const BUY_HINT = /₹|\bRs\b|a month|a year|for life|\bBuy\b|I already paid|Google Play|get MettleUp Plus(?! free)|to get it/i;

const blob = (p: Partial<PlanBlob>): PlanBlob => ({ ...EMPTY_PLAN, ...p });
const gymFacts = (endsOn: string | null, lockAfterEnd: boolean | null = true) => ({ memberId: 'm1', gymName: GYM, endsOn, lockAfterEnd });
const BLOBS: readonly [string, PlanBlob, MemberAccess['why']][] = [
  ['free month', blob({ trialStartedOn: TODAY }), 'trial'],
  ['Basic', blob({ trialStartedOn: '2026-10-01' }), 'free'],
  ['gym Plus', blob({ trialStartedOn: '2026-10-01', gym: gymFacts('2027-03-01') }), 'gym'],
  ['gym ended at a locking gym', blob({ trialStartedOn: '2026-10-01', gym: gymFacts('2026-11-01', true) }), 'free'],
  ['staff Plus', blob({ trialStartedOn: '2026-10-01', staff: { gymName: GYM, joinCode: 'ABC123', via: 'pin', checkedOn: TODAY } }), 'staff'],
];

describe('R-721 the shared plan rules', () => {
  it('the plan switch is on and payments stay off', async () => {
    const T: Any = await import('@forgeai/theme');
    expect(T.MEMBER_PLAN_GATE_ON).toBe(true);
    expect(T.MEMBER_PAYMENTS_LIVE).toBe(false);
  });

  it('payments are not live (no buying anywhere)', () => {
    expect(MEMBER_PAYMENTS_LIVE).toBe(false);
  });

  it('Basic has 4 routines of your own; ownRoutines is one of the extras', async () => {
    const T: Any = await import('@forgeai/theme');
    expect(T.FREE_OWN_ROUTINES).toBe(4);
    expect(T.PAID_FEATURES).toContain('ownRoutines');
  });

  it('ownRoutinesWouldGoOver: the table (gym routines never reach the count)', async () => {
    const T: Any = await import('@forgeai/theme');
    // [access, own routines now, adding, refused?]
    const rows: [MemberAccess, number, number, boolean][] = [
      [basic, 0, 1, false],
      [basic, 3, 1, false],
      [basic, 4, 1, true],
      [basic, 6, 1, true],
      [basic, 3, 2, true],
      [basic, 2, 2, false],
      [basic, 2, 10, true],
      [basic, 6, 0, false], // an import into the same folder that adds nothing
      [ended, 4, 1, true],
      [ended, 3, 1, false],
      [trial, 6, 1, false],
      [trial1, 40, 10, false],
      [gym, 9, 10, false],
      [grace, 4, 1, false],
      [staff, 4, 1, false],
      [bought, 4, 1, false],
      [off, 4, 1, false],
    ];
    for (const [a, have, adding, want] of rows) expect([a.why, have, adding, T.ownRoutinesWouldGoOver(a, have, adding)]).toEqual([a.why, have, adding, want]);
  });

  it('plusBuyShown follows payments only, in every build (a QA build too)', async () => {
    const T: Any = await import('@forgeai/theme');
    expect(T.plusBuyShown(false)).toBe(false);
    expect(T.plusBuyShown(true)).toBe(true);
    expect(T.plusBuyShown(T.MEMBER_PAYMENTS_LIVE)).toBe(false);
  });
});

describe('R-721 words a member reads', () => {
  it('the Plan page cards: "Basic" lists up to 4 routines of your own; "MettleUp Plus" lists routines too', async () => {
    const W: Any = await import('@/plan/planWords');
    expect(W.PLUS_WORDS.freeTitle).toBe('Basic');
    expect(W.PLUS_WORDS.paidTitle).toBe('MettleUp Plus');
    expect((W.PLUS_WORDS.free as string[]).some((t) => /^Up to 4 routines of your own/.test(t))).toBe(true);
    expect((W.PLUS_WORDS.free as string[]).some((t) => /as many as you like/i.test(t))).toBe(false);
    expect((W.PLUS_WORDS.paid as string[]).some((t) => /routines/i.test(t))).toBe(true);
  });

  it('the Settings line under "Plan", per state', async () => {
    const W: Any = await import('@/plan/planWords');
    expect(W.planSubLine(basic, TODAY)).toBe('Basic');
    expect(W.planSubLine(ended, TODAY)).toMatch(/^Basic/);
    expect(W.planSubLine(trial, TODAY)).toMatch(/^MettleUp Plus, free month: 12 days left$/);
    expect(W.planSubLine(trial1, TODAY)).toMatch(/^MettleUp Plus, free month/);
    expect(W.planSubLine(trial1, TODAY)).not.toMatch(/\b1 days\b/);
    expect(W.planSubLine(gym, TODAY)).toBe(`MettleUp Plus from ${GYM}`);
    expect(W.planSubLine(grace, TODAY)).toMatch(new RegExp(`^MettleUp Plus from ${GYM} until `));
    expect(W.planSubLine(staff, TODAY)).toBe(`MettleUp Plus, you work at ${GYM}`);
    expect(W.planSubLine(bought, TODAY)).toMatch(/^MettleUp Plus/);
  });

  it('the routine pop-up: the real count, the singular, why, what stays, and how to get more', async () => {
    const W: Any = await import('@/plan/planWords');
    expect(W.lockedTitle('ownRoutines', 4)).toBe('You have 4 routines of your own');
    expect(W.lockedTitle('ownRoutines', 6)).toBe('You have 6 routines of your own');
    expect(W.lockedTitle('ownRoutines', 1)).toBe('You have 1 routine of your own');
    const body: string = W.lockedBody('ownRoutines');
    expect(body).toMatch(/up to 4/i);
    expect(body).toMatch(/gym/i);
    expect(body).toMatch(/don't count|do not count/i);
    expect(body).toMatch(/deleted/i);
    expect(body).not.toMatch(/routines stay free/i);
    expect(body).not.toMatch(BUY_HINT);
  });

  it('an import over the limit names both numbers', async () => {
    const W: Any = await import('@/plan/planWords');
    expect(W.routinesImportOverLine(10, 2)).toBe('This file has 10 routines. On Basic you have room for 2 more, so none were added.');
    expect(W.routinesImportOverLine(3, 1)).toBe('This file has 3 routines. On Basic you have room for 1 more, so none were added.');
    expect(W.routinesImportOverLine(6, 0, 'program')).toBe('This program has 6 routines. On Basic you have no room for more, so none were added.');
  });

  it('no lock pop-up says "routines stay free"; both free-month pop-ups name the routine limit', async () => {
    const W: Any = await import('@/plan/planWords');
    expect(W.LOCKED_BODY).not.toMatch(/routines stay free/i);
    for (const b of [W.TRIAL_SOON_BODY, W.TRIAL_ENDED_BODY] as string[]) {
      expect(b).toMatch(/4 routines/);
      expect(b).not.toMatch(/routines stay free/i);
    }
  });

  it('no price and no buy hint in any plan line, lock pop-up, gym card or the watch line', async () => {
    const W: Any = await import('@/plan/planWords');
    const T: Any = await import('@forgeai/theme');
    const lines: string[] = [W.LOCKED_BODY, W.TRIAL_SOON_BODY, W.TRIAL_ENDED_BODY, W.WATCH_LOCKED.text, ...W.PLUS_WORDS.free, ...W.PLUS_WORDS.paid];
    for (const [, a] of STATES) {
      lines.push(W.accessLine(a, TODAY), W.planSubLine(a, TODAY), W.plusGymCard(a).title, W.plusGymCard(a).body);
    }
    for (const f of T.PAID_FEATURES as PaidFeature[]) {
      const s = W.lockedSheet(f, false, null, 4);
      lines.push(s.title, s.body);
    }
    for (const l of lines) expect(l).not.toMatch(BUY_HINT);
  });

  it('the connect card on the Gym tab', async () => {
    const W: Any = await import('@/plan/planWords');
    const t = W.connectCardWords(trial);
    const b = W.connectCardWords(basic);
    expect(t.title).toBe('Keep every feature after your free month');
    expect(b.title).toBe('Get every feature free through your gym');
    for (const c of [t, b]) {
      expect(c.button).toBe('Connect your gym membership');
      expect(c.body).toMatch(/WhatsApp/);
      expect(c.body).toMatch(/you send us one WhatsApp message\.$/);
      expect(c.body).not.toMatch(/join code/i);
      expect(c.body).not.toMatch(BUY_HINT);
    }
    // The join-code card below it keeps its own "Join your gym" title, so no extra heading is added.
    expect(W.JOIN_CODE_HEADING).toBeUndefined();
  });
});

describe('R-721 what shows where (Android)', () => {
  it('the PLUS corner label: gym (grace week too), staff and bought; never the free month or Basic', async () => {
    const P: Any = await import('@/plan/memberPlan');
    const want: Record<string, boolean> = {
      'free month': false,
      'free month, last day': false,
      Basic: false,
      'gym Plus': true,
      'gym Plus, grace week': true,
      'staff Plus': true,
      'bought (later)': true,
      'gym ended at a locking gym': false,
    };
    for (const [name, a] of STATES) expect([name, P.planLabelShown(a, false)]).toEqual([name, want[name]]);
    expect(P.planLabelShown(off, false)).toBe(false);
  });

  it('the connect card: every plan except gym or staff Plus', async () => {
    const P: Any = await import('@/plan/memberPlan');
    const want: Record<string, boolean> = {
      'free month': true,
      'free month, last day': true,
      Basic: true,
      'gym Plus': false,
      'gym Plus, grace week': false,
      'staff Plus': false,
      'bought (later)': true,
      'gym ended at a locking gym': true,
    };
    for (const [name, a] of STATES) expect([name, P.connectCardShown(a, false)]).toEqual([name, want[name]]);
    expect(P.connectCardShown(off, false)).toBe(false);
  });

  it('the Plan page marks the active card: MettleUp Plus in the free month, never Basic', async () => {
    const P: Any = await import('@/plan/memberPlan');
    const want: Record<string, 'basic' | 'plus'> = {
      'free month': 'plus',
      'free month, last day': 'plus',
      Basic: 'basic',
      'gym Plus': 'plus',
      'gym Plus, grace week': 'plus',
      'staff Plus': 'plus',
      'bought (later)': 'plus',
      'gym ended at a locking gym': 'basic',
    };
    for (const [name, a] of STATES) expect([name, P.planCards(a).active]).toEqual([name, want[name]]);
  });

  it('the Plan page and Find my gym open on Android with the switch on (store build and QA build)', async () => {
    const P: Any = await import('@/plan/memberPlan');
    for (const page of ['plus', 'find-gym'] as const) {
      for (const qaBuild of [false, true]) expect(P.plusPageOpen({ page, qaBuild, iphone: false, why: 'free' })).toBe(true);
    }
  });

  it('the Settings row is called "Plan" and sits where "MettleUp Plus" was', async () => {
    const S: Any = await import('@/components/settings/settingsLines');
    const groups = S.settingsGroups({ gymName: null, canAddGymLogo: false, hasHealth: false, coach: false, plus: true });
    const you = groups[0].rows as { key: string; title: string; href: string }[];
    const i = you.findIndex((r) => r.key === 'plus');
    expect(i).toBe(1);
    expect(you[i]).toMatchObject({ title: 'Plan', href: '/plus' });
  });

  it('screens use the rules: Plan page hides buying and opens Find my gym, Settings shows the sub-line', () => {
    expect(read('app/plus.tsx')).toMatch(/plusBuyShown\(/);
    expect(read('app/plus.tsx')).toMatch(/\/find-gym/);
    expect(read('app/settings/index.tsx')).toMatch(/planSubLine\(/);
    // R-782 "One way in" (owner, 2 Dec 2026): the Gym tab has no connect card any more.
    expect(read('shop/ShopScreen.tsx')).not.toMatch(/connectCardShown\(/);
  });

  it('the PLUS pill lives on the Workout tab only (BrandCorner itself does not show it)', () => {
    expect(read('app/(tabs)/workout.tsx')).toMatch(/PlanLabel/);
    expect(read('components/brand/BrandCorner.tsx')).not.toMatch(/PlanLabel|planLabelShown/);
    for (const tab of ['app/(tabs)/shop.tsx', 'app/(tabs)/profile.tsx']) {
      let text = '';
      try {
        text = read(tab);
      } catch {
        continue;
      }
      expect(text).not.toMatch(/PlanLabel/);
    }
  });
});

describe('R-721 platform sides (iPhone: everything open, no Plus words; Android as above)', () => {
  it('Android: the plan answers with the switch on (holds today)', () => {
    for (const [name, b, why] of BLOBS) expect([name, accessOf(b, TODAY, false, true, false).why]).toEqual([name, why]);
    const e = accessOf(BLOBS[3][1], TODAY, false, true, false);
    expect(e.all === false && e.why === 'free' && e.gymEnded?.gymName).toBe(GYM);
  });

  it('iPhone: the free month and Basic answer everything open (holds today, R-715)', () => {
    for (const [name, b] of BLOBS.slice(0, 2)) expect([name, accessOf(b, TODAY, false, true, true)]).toEqual([name, { all: true, why: 'off' }]);
  });

  it('iPhone: gym Plus, staff Plus and a gym plan that ended at a locking gym answer everything open too', () => {
    for (const [name, b] of BLOBS.slice(2)) expect([name, accessOf(b, TODAY, false, true, true)]).toEqual([name, { all: true, why: 'off' }]);
  });

  it('iPhone: no Plan row, no Plan page, no Find my gym page, in every state and build', async () => {
    const P: Any = await import('@/plan/memberPlan');
    for (const why of ['off', 'trial', 'free', 'gym', 'staff', 'bought'] as const) {
      expect([why, P.plusRowShown(why, true)]).toEqual([why, false]);
      for (const page of ['plus', 'find-gym'] as const) {
        for (const qaBuild of [false, true]) expect([why, page, qaBuild, P.plusPageOpen({ page, qaBuild, iphone: true, why })]).toEqual([why, page, qaBuild, false]);
      }
    }
    // Android keeps the row whenever Plus is on.
    expect(P.plusRowShown('free', false)).toBe(true);
  });

  it('iPhone: no corner label and no connect card in any state', async () => {
    const P: Any = await import('@/plan/memberPlan');
    for (const [name, a] of [...STATES, ['off', off] as [string, MemberAccess]]) {
      expect([name, P.planLabelShown(a, true), P.connectCardShown(a, true)]).toEqual([name, false, false]);
    }
  });

  it('iPhone: no routine limit, even after the free month or a gym plan that ended (Android: refused at 4)', async () => {
    const T: Any = await import('@forgeai/theme');
    for (const [name, b] of BLOBS) {
      expect([name, T.ownRoutinesWouldGoOver(accessOf(b, TODAY, false, true, true), 6, 1)]).toEqual([name, false]);
    }
    expect(T.ownRoutinesWouldGoOver(accessOf(BLOBS[1][1], TODAY, false, true, false), 6, 1)).toBe(true);
    expect(T.ownRoutinesWouldGoOver(accessOf(BLOBS[3][1], TODAY, false, true, false), 4, 1)).toBe(true);
  });
});
