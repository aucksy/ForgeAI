/**
 * R-633 (No Gaps, Full lane): MettleUp Plus is known by the server and checked with the store. The shared rules
 * and the phone's kept note. Design: docs/designs/R-633.md (G2 fixes A2, A3, A4, A9, A11, A12, A15).
 * G3: written before the build as test.failing; each G4 part flips its tests back to `it`.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('expo-modules-core', () => ({ requireOptionalNativeModule: () => null }));

import * as T from '@forgeai/theme';
import * as MP from '@/plan/memberPlan';
import { accessOf, cleanPlan, EMPTY_PLAN, qaPlanFrom, type PlanBlob } from '@/plan/memberPlan';
import * as W from '@/plan/planWords';

// Functions this change adds are reached by name, so the file type-checks before they exist (G3).
const M = MP as unknown as Record<string, (...a: unknown[]) => unknown>;
const R = T as unknown as Record<string, (...a: unknown[]) => unknown> & Record<string, number>;
const blob = (p: Partial<PlanBlob>): PlanBlob => ({ ...EMPTY_PLAN, trialStartedOn: '2026-01-01', ...p }) as PlanBlob;

describe('R-633 the plan clock (A11, A12)', () => {
  it.failing('the phone day is used, but never earlier than the server India day minus 1', () => {
    expect(R.planClockToday('2026-11-29', '2026-11-30')).toBe('2026-11-29'); // London in the evening
    expect(R.planClockToday('2026-11-01', '2026-11-30')).toBe('2026-11-29'); // clock set back
    expect(R.planClockToday('2026-12-05', '2026-11-30')).toBe('2026-12-05');
    expect(R.planClockToday('2026-11-29', null)).toBe('2026-11-29');
  });

  it.failing('a clock set back cannot reopen an ended gym plan once the server day is known', () => {
    const b = blob({ serverDay: '2026-12-20', gym: { memberId: 'm', gymName: 'Iron', endsOn: '2026-12-01', lockAfterEnd: true } } as Partial<PlanBlob>);
    const a = accessOf(b, '2026-12-02', false, true);
    expect(a.why).toBe('free');
  });

  it.failing('a QA build made-up day wins over the server day', () => {
    const b = blob({ serverDay: '2026-12-20', qaToday: '2026-01-05', qaGateOn: true } as Partial<PlanBlob>);
    const a = accessOf(b, '2026-12-20', true, false);
    expect(a.why).toBe('trial');
  });
});

describe('R-633 the kept "bought" record is bounded (A4, A9)', () => {
  it.failing('a subscription with a paid-up end stays open until that end + 3 days', () => {
    const b = { option: 'monthly', known: true, until: '2026-12-01', checkedOn: '2026-11-01' };
    expect(R.boughtOpen(b, '2026-12-04')).toBe(true);
    expect(R.boughtOpen(b, '2026-12-05')).toBe(false);
  });

  it.failing('without a paid-up end: 35 days from the last good check (subscription), 180 days (lifetime)', () => {
    expect(R.boughtOpen({ option: 'yearly', known: false, until: null, checkedOn: '2026-11-01' }, '2026-12-06')).toBe(true);
    expect(R.boughtOpen({ option: 'yearly', known: false, until: null, checkedOn: '2026-11-01' }, '2026-12-07')).toBe(false);
    expect(R.boughtOpen({ option: 'lifetime', known: true, until: null, checkedOn: '2026-11-01' }, '2027-04-30')).toBe(true);
    expect(R.boughtOpen({ option: 'lifetime', known: true, until: null, checkedOn: '2026-11-01' }, '2027-05-01')).toBe(false);
  });

  it.failing('an expired record no longer gives every feature, and the free part shows', () => {
    const b = blob({ trialStartedOn: '2025-01-01', bought: { option: 'monthly', known: true, until: '2026-01-01', checkedOn: '2025-12-01', by: null } } as Partial<PlanBlob>);
    expect(accessOf(b, '2026-03-01', false, true).why).toBe('free');
  });

  it.failing('the access answer says whether the plan type is known', () => {
    const b = blob({ bought: { option: 'monthly', known: false, until: null, checkedOn: '2026-11-29', by: null } } as Partial<PlanBlob>);
    const a = accessOf(b, '2026-11-29', false, true);
    expect(a).toMatchObject({ why: 'bought', known: false });
  });
});

describe('R-633 the staff unlock is rechecked (A3)', () => {
  it.failing('a PIN staff unlock lasts 30 days from the PIN', () => {
    expect(R.staffOpen({ gymName: 'Iron', checkedOn: '2026-11-01' }, '2026-11-30')).toBe(true);
    expect(R.staffOpen({ gymName: 'Iron', checkedOn: '2026-11-01' }, '2026-12-01')).toBe(false);
  });

  it.failing('a fresh answer that still lists the person as staff renews it; one that does not drops a phone unlock', () => {
    const prev = { gymName: 'Iron', joinCode: 'IRON01', via: 'phone' as const, checkedOn: '2026-10-01' };
    expect(M.staffAfterAnswer(prev, [{ gymName: 'Iron', joinCode: 'IRON01' }], null, '2026-11-29')).toEqual({ ...prev, checkedOn: '2026-11-29' });
    expect(M.staffAfterAnswer(prev, [], null, '2026-11-29')).toBeNull();
  });

  it.failing('a fresh answer never drops a PIN unlock (the PIN proved it, not the phone list)', () => {
    const prev = { gymName: 'Iron', joinCode: 'IRON01', via: 'pin' as const, checkedOn: '2026-11-20' };
    expect(M.staffAfterAnswer(prev, [], null, '2026-11-29')).toEqual(prev);
  });

  it.failing('staff of the gym this phone is in is kept when nothing was kept yet', () => {
    expect(M.staffAfterAnswer(null, [{ gymName: 'Iron', joinCode: 'IRON01' }], { gymName: 'Iron', joinCode: 'IRON01' }, '2026-11-29')).toEqual({
      gymName: 'Iron',
      joinCode: 'IRON01',
      via: 'phone',
      checkedOn: '2026-11-29',
    });
  });
});

describe('R-633 the kept note (A15)', () => {
  it.failing('cleanPlan keeps the new fields and drops odd ones', () => {
    const c = cleanPlan({
      trialStartedOn: '2026-11-01',
      serverDay: '2026-11-29',
      bought: { option: 'yearly', known: true, until: '2027-11-01', checkedOn: '2026-11-29', by: 'user-1' },
      staff: { gymName: 'Iron', joinCode: 'IRON01', via: 'phone', checkedOn: '2026-11-20' },
    }) as PlanBlob & Record<string, unknown>;
    expect(c.serverDay).toBe('2026-11-29');
    expect(c.bought).toEqual({ option: 'yearly', known: true, until: '2027-11-01', checkedOn: '2026-11-29', by: 'user-1' });
    expect(c.staff).toEqual({ gymName: 'Iron', joinCode: 'IRON01', via: 'phone', checkedOn: '2026-11-20' });
    const odd = cleanPlan({ serverDay: 'soon', bought: { option: 'yearly', until: 'x', checkedOn: 5, by: 7 }, staff: { joinCode: 'A1', via: 'x' } }) as PlanBlob & Record<string, unknown>;
    expect(odd.serverDay).toBeNull();
    expect(odd.bought).toEqual({ option: 'yearly', known: false, until: null, checkedOn: null, by: null });
    expect(odd.staff).toMatchObject({ via: 'pin', checkedOn: null });
  });

  it.failing('an old note without a check day gets the load day (so it is bounded from now on)', () => {
    const c = (cleanPlan as (r: unknown, today?: string) => PlanBlob)({ bought: { option: 'monthly' }, staff: { gymName: 'Iron', joinCode: 'IRON01' } }, '2026-11-29') as PlanBlob & Record<string, unknown>;
    expect((c.bought as { checkedOn: string }).checkedOn).toBe('2026-11-29');
    expect((c.staff as { checkedOn: string }).checkedOn).toBe('2026-11-29');
  });

  it.failing('the QA link still sets a bought plan (stand-in store, plan type known)', () => {
    const b = qaPlanFrom(EMPTY_PLAN, { bought: 'yearly' }, '2026-11-29');
    expect(b.bought).toMatchObject({ option: 'yearly', known: true });
  });
});

describe('R-633 words (FN-L5-phone-screens-1-04, -2-04)', () => {
  it.failing('a buyer whose plan type is not known is never told "every month" or "every year"', () => {
    const line = W.accessLine({ all: true, why: 'bought', option: 'monthly', known: false } as never, '2026-11-29');
    expect(line).not.toMatch(/month|year/i);
  });

  it.failing('the new words exist and never say nothing was charged while checking', () => {
    const P = W.PLUS_WORDS as unknown as Record<string, string>;
    for (const k of ['checking', 'owned', 'unclear', 'waiting']) expect(typeof P[k]).toBe('string');
    expect(P.unclear).not.toMatch(/nothing was charged/i);
  });
});
