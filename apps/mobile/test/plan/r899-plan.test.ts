/**
 * R-899 G3 (tests first, No Gaps v3, Full lane): MettleUp Plus bought on iPhone with Apple's in-app purchase, behind
 * a NEW switch IPHONE_PAYMENTS_LIVE (off). Design: docs/designs/R-899.md sections 2, 4 and 12.
 *
 * Three kinds of test here:
 *  - PLAIN `it`: today's answers that must NOT change. iPhone with IPHONE_PAYMENTS_LIVE off = exactly today
 *    (everything open, no Plan page, no row, no pill, no card); Android = a snapshot of today's answers.
 *  - `it.fails` (R-899 G3: flip at build): the new behaviour. Each one fails today because the export or the extra
 *    argument does not exist yet. The build makes them pass, so vitest turns them red until G4 flips them to `it`.
 *
 * THE CONTRACT the build implements (names may change at G4 only together with these tests):
 *  - `@forgeai/theme` (packages/theme/src/memberPlan.ts) exports IPHONE_PAYMENTS_LIVE = false, APPLE_PLUS_PRODUCTS
 *    {monthly: 'mettleup_plus_monthly', yearly: 'mettleup_plus_yearly', lifetime: 'mettleup_plus_lifetime'} and
 *    planOnThisPhone(platform, gateOn, paymentsLive, iphonePaymentsLive, applePricesLoaded)
 *      -> { split, buyShown }  (it may also live in apps/mobile/src/plan/memberPlan.ts; both are looked up).
 *      Android: split = gateOn; buyShown = gateOn && paymentsLive; the iPhone switch is never read.
 *      iPhone:  split = gateOn && iphonePaymentsLive; buyShown = split && applePricesLoaded; MEMBER_PAYMENTS_LIVE
 *               is never read.
 *  - apps/mobile/src/plan/memberPlan.ts: accessOf, plusPageOpen, plusRowShown, planLabelShown, connectCardShown take
 *    one extra trailing argument `iphonePaymentsLive` (default IPHONE_PAYMENTS_LIVE; plusPageOpen as a field). With
 *    it on, iPhone answers exactly as Android does; with it off, exactly as today.
 *  - apps/mobile/src/plan/planWords.ts: lockedSheet(feature, iphone, gymName, have, iphonePaymentsLive) and
 *    suggestionLockedLine(iphone, iphonePaymentsLive).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import * as Theme from '@forgeai/theme';
import { PAID_FEATURES, type MemberAccess } from '@forgeai/theme';
import { describe, expect, it } from 'vitest';

import * as AppPlan from '@/plan/memberPlan';
import { EMPTY_PLAN, accessOf, connectCardShown, planLabelShown, plusPageOpen, plusRowShown, type PlanBlob } from '@/plan/memberPlan';
import { SUGGESTION_LOCKED_LINE, lockedSheet, suggestionLockedLine } from '@/plan/planWords';

const SRC = join(__dirname, '..', '..', 'src');
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
/** The new export, from the shared file or the app file; throws while it does not exist (so it.fails holds). */
function pick(name: string): Any {
  const f = (Theme as Any)[name] ?? (AppPlan as Any)[name];
  if (f === undefined) throw new Error(`${name} is not built yet (R-899 G3)`);
  return f;
}
const access = accessOf as Any;
const pageOpen = plusPageOpen as Any;
const rowShown = plusRowShown as Any;
const labelShown = planLabelShown as Any;
const cardShown = connectCardShown as Any;
const sheet = lockedSheet as Any;
const suggestion = suggestionLockedLine as Any;

const TODAY = '2026-12-04';
/** Every kind of member the plan knows, as a phone blob. */
const BLOBS: Record<string, PlanBlob> = {
  new: { ...EMPTY_PLAN },
  trialDay26: { ...EMPTY_PLAN, trialStartedOn: '2026-11-09' },
  trialEnded: { ...EMPTY_PLAN, trialStartedOn: '2026-10-01' },
  boughtMonthly: { ...EMPTY_PLAN, trialStartedOn: '2026-10-01', bought: { option: 'monthly', known: true, until: '2026-12-30', checkedOn: TODAY, by: null } },
  boughtLifetime: { ...EMPTY_PLAN, trialStartedOn: '2026-10-01', bought: { option: 'lifetime', known: true, until: null, checkedOn: TODAY, by: null } },
  staff: { ...EMPTY_PLAN, trialStartedOn: '2026-10-01', staff: { gymName: 'Iron Temple', joinCode: 'IRON01', via: 'pin', checkedOn: TODAY } },
  gymActive: { ...EMPTY_PLAN, trialStartedOn: '2026-10-01', gym: { memberId: 'm1', gymName: 'Iron Temple', endsOn: '2027-01-31', lockAfterEnd: true } },
  gymGrace: { ...EMPTY_PLAN, trialStartedOn: '2026-10-01', gym: { memberId: 'm1', gymName: 'Iron Temple', endsOn: '2026-12-01', lockAfterEnd: true } },
  gymEndedLocks: { ...EMPTY_PLAN, trialStartedOn: '2026-10-01', gym: { memberId: 'm1', gymName: 'Iron Temple', endsOn: '2026-10-31', lockAfterEnd: true } },
};

/** One line per blob and switch: what every place answers on Android today. */
function androidRow(name: string, gateOn: boolean): string {
  const a: MemberAccess = accessOf(BLOBS[name], TODAY, false, gateOn, false);
  const page = plusPageOpen({ page: 'plus', qaBuild: false, gateOn, iphone: false, why: a.why });
  const gym = plusPageOpen({ page: 'find-gym', qaBuild: false, gateOn, iphone: false, why: a.why });
  return `${name} gate=${gateOn ? 1 : 0}: ${a.all ? 'all' : 'basic'} ${a.why} page=${page} findGym=${gym} row=${plusRowShown(a.why, false)} pill=${planLabelShown(a, false)} card=${connectCardShown(a, false)}`;
}

// ------------------------------------------------------------------ plain: Android today (must never change)

describe('R-899 Android answers are unchanged (plain snapshot of today)', () => {
  it('android: every member kind, gate on and off, every place', () => {
    const rows = Object.keys(BLOBS).flatMap((n) => [androidRow(n, true), androidRow(n, false)]);
    expect(rows).toEqual([
      'new gate=1: all trial page=true findGym=true row=true pill=false card=true',
      'new gate=0: all off page=false findGym=false row=false pill=false card=false',
      'trialDay26 gate=1: all trial page=true findGym=true row=true pill=false card=true',
      'trialDay26 gate=0: all off page=false findGym=false row=false pill=false card=false',
      'trialEnded gate=1: basic free page=true findGym=true row=true pill=false card=true',
      'trialEnded gate=0: all off page=false findGym=false row=false pill=false card=false',
      'boughtMonthly gate=1: all bought page=true findGym=true row=true pill=true card=true',
      'boughtMonthly gate=0: all off page=false findGym=false row=false pill=false card=false',
      'boughtLifetime gate=1: all bought page=true findGym=true row=true pill=true card=true',
      'boughtLifetime gate=0: all off page=false findGym=false row=false pill=false card=false',
      'staff gate=1: all staff page=true findGym=true row=true pill=true card=false',
      'staff gate=0: all off page=false findGym=false row=false pill=false card=false',
      'gymActive gate=1: all gym page=true findGym=true row=true pill=true card=false',
      'gymActive gate=0: all off page=false findGym=false row=false pill=false card=false',
      'gymGrace gate=1: all gym page=true findGym=true row=true pill=true card=false',
      'gymGrace gate=0: all off page=false findGym=false row=false pill=false card=false',
      'gymEndedLocks gate=1: basic free page=true findGym=true row=true pill=false card=true',
      'gymEndedLocks gate=0: all off page=false findGym=false row=false pill=false card=false',
    ]);
  });

  it('android: the locked pop-up of every feature still says "See your plan" and opens the Plan page', () => {
    for (const f of PAID_FEATURES) {
      const s = lockedSheet(f, false, null, 5);
      expect(s.seePlus).toBe(true);
      expect(`${s.title} ${s.body}`).toContain('MettleUp Plus');
    }
    expect(suggestionLockedLine(false)).toBe(SUGGESTION_LOCKED_LINE);
  });

  it('android: an extra iPhone-switch argument changes nothing (passed on today, ignored)', () => {
    for (const n of Object.keys(BLOBS)) {
      const plain = accessOf(BLOBS[n], TODAY, false, true, false);
      expect(access(BLOBS[n], TODAY, false, true, false, true)).toEqual(plain);
      expect(access(BLOBS[n], TODAY, false, true, false, false)).toEqual(plain);
      expect(rowShown(plain.why, false, true)).toBe(plusRowShown(plain.why, false));
      expect(labelShown(plain, false, true)).toBe(planLabelShown(plain, false));
      expect(cardShown(plain, false, true)).toBe(connectCardShown(plain, false));
    }
  });
});

// ------------------------------------------------------------------ plain: iPhone with the switch OFF = today

describe('R-899 iPhone with IPHONE_PAYMENTS_LIVE off is exactly today (plain)', () => {
  const off = (n: string, gateOn: boolean, extra: boolean[]) => access(BLOBS[n], TODAY, false, gateOn, true, ...extra);

  it('iphone: every member kind answers "everything open" (no lock while the switch is off)', () => {
    for (const n of Object.keys(BLOBS)) {
      for (const gateOn of [true, false]) {
        expect(off(n, gateOn, [])).toEqual({ all: true, why: 'off' });
        expect(off(n, gateOn, [false])).toEqual({ all: true, why: 'off' });
      }
    }
  });

  it('iphone: no Plan page, no Find my gym, no Settings row, no PLUS pill, no connect card', () => {
    for (const why of ['off', 'trial', 'free', 'gym', 'staff', 'bought'] as const) {
      for (const page of ['plus', 'find-gym'] as const) {
        expect(plusPageOpen({ page, qaBuild: false, gateOn: true, iphone: true, why })).toBe(false);
        expect(pageOpen({ page, qaBuild: false, gateOn: true, iphone: true, why, iphonePaymentsLive: false })).toBe(false);
      }
      expect(plusRowShown(why, true)).toBe(false);
      expect(rowShown(why, true, false)).toBe(false);
    }
    const kinds: MemberAccess[] = [
      { all: false, why: 'free', trialEndedOn: '2026-10-30', gymEnded: null },
      { all: true, why: 'trial', daysLeft: 3, lastDay: '2026-12-06' },
      { all: true, why: 'bought', option: 'yearly' },
      { all: true, why: 'gym', gymName: 'Iron Temple', endedOn: null, graceEndsOn: null },
    ];
    for (const a of kinds) {
      expect(planLabelShown(a, true)).toBe(false);
      expect(labelShown(a, true, false)).toBe(false);
      expect(connectCardShown(a, true)).toBe(false);
      expect(cardShown(a, true, false)).toBe(false);
    }
  });

  it('iphone: the shared switch is off and its name has not changed', () => {
    expect(Theme.MEMBER_PAYMENTS_LIVE).toBe(false);
    expect(Theme.MEMBER_PLAN_GATE_ON).toBe(true);
  });
  it('iphone, gate off: everything open whatever the iPhone switch says (plain: true today and after the build)', () => {
    for (const live of [false, true]) expect(access(BLOBS.trialEnded, TODAY, false, false, true, live)).toEqual({ all: true, why: 'off' });
  });
});

// ------------------------------------------------------------------ it.fails: the new family check

type Platform = 'ios' | 'android';
const B = [false, true] as const;

describe('R-899 planOnThisPhone: one answer for every place (R-899 G3: flip at build)', () => {
  it('the iPhone switch exists and is OFF', () => {
    expect(pick('IPHONE_PAYMENTS_LIVE')).toBe(false);
  });

  it('the Apple product ids are fixed (App Store Connect, made 4 Dec 2026)', () => {
    expect(pick('APPLE_PLUS_PRODUCTS')).toEqual({ monthly: 'mettleup_plus_monthly', yearly: 'mettleup_plus_yearly', lifetime: 'mettleup_plus_lifetime' });
  });

  it('table: platform x gate x paymentsLive x iphonePaymentsLive x applePricesLoaded (32 rows)', () => {
    const f = pick('planOnThisPhone');
    let rows = 0;
    for (const platform of ['ios', 'android'] as Platform[]) {
      for (const gate of B)
        for (const pay of B)
          for (const ipay of B)
            for (const prices of B) {
              const r = f(platform, gate, pay, ipay, prices);
              const split = platform === 'android' ? gate : gate && ipay;
              const buyShown = platform === 'android' ? gate && pay : split && prices;
              expect(r, `${platform} gate=${gate} pay=${pay} ipay=${ipay} prices=${prices}`).toMatchObject({ split, buyShown });
              rows += 1;
            }
    }
    expect(rows).toBe(32);
  });

  it('android: the iPhone switch and Apple prices are never read', () => {
    const f = pick('planOnThisPhone');
    for (const gate of B) for (const pay of B) expect(f('android', gate, pay, true, true)).toEqual(f('android', gate, pay, false, false));
  });

  it('iphone: MEMBER_PAYMENTS_LIVE (the Android switch) is never read', () => {
    const f = pick('planOnThisPhone');
    for (const gate of B) for (const ipay of B) for (const prices of B) expect(f('ios', gate, true, ipay, prices)).toEqual(f('ios', gate, false, ipay, prices));
  });

  it('iphone: no price and no Buy button while IPHONE_PAYMENTS_LIVE is off, even with Apple prices loaded', () => {
    const f = pick('planOnThisPhone');
    expect(f('ios', true, true, false, true).buyShown).toBe(false);
    expect(f('ios', true, true, false, true).split).toBe(false);
  });

  it('iphone: no Buy button before Apple has given its prices', () => {
    const f = pick('planOnThisPhone');
    expect(f('ios', true, false, true, false)).toMatchObject({ split: true, buyShown: false });
    expect(f('ios', true, false, true, true)).toMatchObject({ split: true, buyShown: true });
  });
});

describe('R-899 iPhone with IPHONE_PAYMENTS_LIVE on answers as Android (R-899 G3: flip at build)', () => {
  it('iphone live: accessOf gives the Android answer for every member kind', () => {
    for (const n of Object.keys(BLOBS)) {
      expect(access(BLOBS[n], TODAY, false, true, true, true), n).toEqual(accessOf(BLOBS[n], TODAY, false, true, false));
    }
  });

  it('iphone live: after the free month the member is on Basic (the split is on)', () => {
    expect(access(BLOBS.trialEnded, TODAY, false, true, true, true)).toMatchObject({ all: false, why: 'free' });
  });

  it('iphone live: a new member starts a 30-day free month (nobody locked on day one)', () => {
    expect(access(BLOBS.new, TODAY, false, true, true, true)).toMatchObject({ all: true, why: 'trial', daysLeft: 30 });
  });


  it('iphone live: the Plan page and Find my gym open as on Android', () => {
    for (const page of ['plus', 'find-gym'] as const) {
      expect(pageOpen({ page, qaBuild: false, gateOn: true, iphone: true, why: 'free', iphonePaymentsLive: true })).toBe(true);
      expect(pageOpen({ page, qaBuild: false, gateOn: false, iphone: true, why: 'off', iphonePaymentsLive: true })).toBe(false);
    }
  });

  it('iphone live: Settings row, PLUS pill and connect card answer as on Android', () => {
    for (const n of Object.keys(BLOBS)) {
      const a = accessOf(BLOBS[n], TODAY, false, true, false);
      expect(rowShown(a.why, true, true), n).toBe(plusRowShown(a.why, false));
      expect(labelShown(a, true, true), n).toBe(planLabelShown(a, false));
      expect(cardShown(a, true, true), n).toBe(connectCardShown(a, false));
    }
  });

  it('iphone live: the locked pop-up names MettleUp Plus and has "See MettleUp Plus", never only Close', () => {
    for (const f of PAID_FEATURES) {
      const s = sheet(f, true, 'Iron Temple', 5, true);
      expect(s.seePlus, f).toBe(true);
      expect(s.button, f).toBe('See MettleUp Plus');
      expect(`${s.title} ${s.body}`, f).toContain('MettleUp Plus');
      expect(`${s.title} ${s.body}`, f).not.toMatch(/came with your gym plan/i);
    }
  });

  it('iphone live: the suggestion line in a workout is the Plus line, never "ended with your gym plan"', () => {
    expect(suggestion(true, true)).toBe(SUGGESTION_LOCKED_LINE);
  });

  it('family: every place reads planOnThisPhone instead of its own iPhone branch', () => {
    for (const f of ['plan/memberPlan.ts', 'plan/memberPlanStore.ts', 'plan/PlusPageGate.tsx', 'plan/locked.ts', 'plan/playBilling.ts']) {
      expect(read(f), f).toMatch(/planOnThisPhone/);
    }
  });
});

describe('R-899 an Apple paid-up end gets no extra grace days of ours (Google keeps 3)', () => {
  const until = '2027-01-10';
  it('Google: open for 3 days after the paid-up end, closed on the 4th', () => {
    expect(Theme.boughtOpen({ option: 'monthly', until }, '2027-01-13')).toBe(true);
    expect(Theme.boughtOpen({ option: 'monthly', until }, '2027-01-14')).toBe(false);
  });
  it('Apple: open through the paid-up end day, closed the day after', () => {
    expect(Theme.boughtOpen({ option: 'monthly', until, store: 'apple' }, '2027-01-10')).toBe(true);
    expect(Theme.boughtOpen({ option: 'monthly', until, store: 'apple' }, '2027-01-11')).toBe(false);
  });
});
