/**
 * R-633 G5 (3 Dec 2026 review, A1): a phone clock set FORWARD on the day the free month starts must not give
 * free Plus for years. Before: the start day was stamped from the forward clock (say 2030), and once the clock
 * came back every day read as "day 1 of 30" until 2030. Now: whenever the plan's day is EARLIER than the kept
 * start day, the start day moves back to it (the earliest day ever seen counts, as the server already keeps it).
 * TESTS FIRST: the three it.fails turn back into it() with the fix. This is live in 0.81.0 (MEMBER_PLAN_GATE_ON true; the free month runs on every Android phone).
 */
import { describe, expect, it, vi } from 'vitest';

import { memberAccess } from '@forgeai/theme';

const h = vi.hoisted(() => ({ store: new Map<string, string>() }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => h.store.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      h.store.set(k, v);
    },
    removeItem: async (k: string) => {
      h.store.delete(k);
    },
  },
}));
vi.mock('@/lib/onIphone', () => ({ onIphone: () => false }));

import * as P from '@/plan/memberPlan';
import { memberAccessNow, startTrialIfDue, useMemberPlan } from '@/plan/memberPlanStore';

// Tests first: read through the module so the typecheck stays green before the function exists.
const trialStartAfter = (P as unknown as { trialStartAfter: (prev: string | null, today: string) => string }).trialStartAfter;

describe('R-633 A1: the free month start day never stays in the future', () => {
  it.fails('pure: no start yet = today; a start in the future moves back to today; a past start stays', () => {
    expect(trialStartAfter(null, '2026-12-03')).toBe('2026-12-03');
    expect(trialStartAfter('2030-06-01', '2026-12-03')).toBe('2026-12-03');
    expect(trialStartAfter('2026-11-20', '2026-12-03')).toBe('2026-11-20');
    expect(trialStartAfter('2026-12-03', '2026-12-03')).toBe('2026-12-03');
  });

  it.fails('pure: with the moved start, the month ends 30 days after the real first day (not in 2030)', () => {
    const start = trialStartAfter('2030-06-01', '2026-12-03');
    const late = memberAccess({ today: '2027-01-10', gateOn: true, trialStartedOn: start, bought: null, staff: null, gym: null });
    expect(late.why).toBe('free');
  });

  it.fails('store: clock forward on day 1, then back: the next look moves the start back and the month ends on time', () => {
    vi.useFakeTimers();
    try {
      useMemberPlan.setState({ trialStartedOn: null, bought: null, staff: null, gym: null, serverDay: null, qaGateOn: false, qaToday: null });
      vi.setSystemTime(new Date(2030, 5, 1, 12));
      startTrialIfDue();
      expect(useMemberPlan.getState().trialStartedOn).toBe('2030-06-01');
      // The clock comes back to the real day: the next look (launch, app back to the front) fixes the start.
      vi.setSystemTime(new Date(2026, 11, 3, 12));
      startTrialIfDue();
      expect(useMemberPlan.getState().trialStartedOn).toBe('2026-12-03');
      // 38 days later the free month is over (before the fix it still said "30 days left" until 2030).
      vi.setSystemTime(new Date(2027, 0, 10, 12));
      expect(memberAccessNow().why).toBe('free');
    } finally {
      vi.useRealTimers();
    }
  });

  it('store: a gym member or staff keeps Plus whatever the clock does (the start day never touches them)', () => {
    vi.useFakeTimers();
    try {
      useMemberPlan.setState({
        trialStartedOn: '2030-06-01',
        bought: null,
        staff: null,
        gym: { memberId: 'm1', gymName: 'Iron Temple', endsOn: '2027-12-31', lockAfterEnd: true },
        serverDay: null,
        qaGateOn: false,
        qaToday: null,
      });
      vi.setSystemTime(new Date(2026, 11, 3, 12));
      startTrialIfDue();
      expect(memberAccessNow()).toMatchObject({ all: true, why: 'gym' });
    } finally {
      vi.useRealTimers();
    }
  });
});
