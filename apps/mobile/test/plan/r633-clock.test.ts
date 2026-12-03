/**
 * R-633 G5 (3 Dec 2026 review, A1): a phone clock set FORWARD on the day the free month starts must not give
 * free Plus for years. Before: the start day was stamped from the forward clock (say 2030), and once the clock
 * came back every day read as "day 1 of 30" until 2030. Now: a FRESH server day (member_plan_day, plus-check)
 * moves a start day more than one day after it back to the server's day. The phone's own clock never moves it: a
 * clock reset to the past (flat battery) must not end a free month (fresh review of the first try, 3 Dec 2026).
 * Tests first: pushed as it.fails in 9495276f6. Live in 0.81.0 (MEMBER_PLAN_GATE_ON true).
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

import { trialStartAfterServer } from '@/plan/memberPlan';
import { memberAccessNow, noteServerDay, startTrialIfDue, useMemberPlan } from '@/plan/memberPlanStore';

const RESET = { trialStartedOn: null, bought: null, staff: null, gym: null, serverDay: null, qaGateOn: false, qaToday: null };

describe('R-633 A1: the free month start day never stays in the future', () => {
  it('pure: a start more than a day after the server day moves back to it; anything else stays', () => {
    expect(trialStartAfterServer('2030-06-01', '2026-12-03')).toBe('2026-12-03');
    expect(trialStartAfterServer('2026-12-05', '2026-12-03')).toBe('2026-12-03');
    // One day of slack: a phone ahead of India (New Zealand) may start on the server's tomorrow.
    expect(trialStartAfterServer('2026-12-04', '2026-12-03')).toBe('2026-12-04');
    expect(trialStartAfterServer('2026-11-20', '2026-12-03')).toBe('2026-11-20');
    expect(trialStartAfterServer(null, '2026-12-03')).toBe(null);
    expect(trialStartAfterServer('2030-06-01', 'not a day')).toBe('2030-06-01');
  });

  it('pure: with the moved start, the month ends 30 days after the real first day (not in 2030)', () => {
    const start = trialStartAfterServer('2030-06-01', '2026-12-03');
    const late = memberAccess({ today: '2027-01-10', gateOn: true, trialStartedOn: start, bought: null, staff: null, gym: null });
    expect(late.why).toBe('free');
  });

  it('store: clock forward on day 1, then back: the next server answer moves the start back and the month ends on time', () => {
    vi.useFakeTimers();
    try {
      useMemberPlan.setState(RESET);
      vi.setSystemTime(new Date(2030, 5, 1, 12));
      startTrialIfDue();
      expect(useMemberPlan.getState().trialStartedOn).toBe('2030-06-01');
      // The clock comes back; the next launch asks the server its India day.
      vi.setSystemTime(new Date(2026, 11, 3, 12));
      noteServerDay('2026-12-03');
      expect(useMemberPlan.getState().trialStartedOn).toBe('2026-12-03');
      // 38 days later the free month is over (before the fix it still said "30 days left" until 2030).
      vi.setSystemTime(new Date(2027, 0, 10, 12));
      expect(memberAccessNow().why).toBe('free');
    } finally {
      vi.useRealTimers();
    }
  });

  it('store: a phone clock reset to the past never cuts the free month (no server answer, or an older one)', () => {
    vi.useFakeTimers();
    try {
      useMemberPlan.setState({ ...RESET, trialStartedOn: '2026-12-03', serverDay: '2026-12-03' });
      vi.setSystemTime(new Date(2000, 0, 1, 12));
      startTrialIfDue();
      noteServerDay('2026-11-01'); // an older answer than the newest one kept
      expect(useMemberPlan.getState().trialStartedOn).toBe('2026-12-03');
      vi.setSystemTime(new Date(2026, 11, 20, 12));
      expect(memberAccessNow()).toMatchObject({ all: true, why: 'trial' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('store: a gym member keeps Plus whatever the clock and the server day do', () => {
    vi.useFakeTimers();
    try {
      useMemberPlan.setState({
        ...RESET,
        trialStartedOn: '2030-06-01',
        gym: { memberId: 'm1', gymName: 'Iron Temple', endsOn: '2027-12-31', lockAfterEnd: true },
      });
      vi.setSystemTime(new Date(2026, 11, 3, 12));
      noteServerDay('2026-12-03');
      expect(memberAccessNow()).toMatchObject({ all: true, why: 'gym' });
    } finally {
      vi.useRealTimers();
    }
  });
});
