/**
 * R-1058 S17 (review fix, 15 Dec 2026): the privacy notice says that when she signs in on a phone that already has
 * workouts, the first day of her free month of MettleUp Plus is saved to her account. With sign-in now required, a
 * member who used the app with no account meets the forced sign-in once; at that sign-in the phone's free-month first
 * day must go to the account at once (member_plan_day keeps the earlier day), not wait for the next launch.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  ask: vi.fn(),
  noteDay: vi.fn(),
  noteStart: vi.fn(),
  why: 'trial' as string,
  start: '2026-11-20' as string | null,
}));

vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove: () => {} }) }, Platform: { OS: 'android' } }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@forgeai/theme', () => ({ MEMBER_PAYMENTS_LIVE: false }));
vi.mock('@/lib/onIphone', () => ({ onIphone: () => false }));
vi.mock('@/shop/gymStore', () => ({ useGymShop: { getState: () => ({ link: null }), subscribe: () => () => {} } }));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({ useActiveWorkout: { getState: () => ({ active: null }), subscribe: () => () => {} } }));
vi.mock('@/plan/memberPlan', () => ({ hasQaPlanStandIn: () => false, watchLockMove: () => null }));
vi.mock('@/plan/planWords', () => ({ WATCH_LOCKED: 'locked' }));
vi.mock('@/plan/memberPlanStore', () => ({
  forgetGym: vi.fn(),
  isQaPlanBuild: () => false,
  memberAccessNow: () => ({ all: h.why !== 'off', why: h.why }),
  noteGymLock: vi.fn(),
  noteMembership: vi.fn(),
  noteServerDay: h.noteDay,
  noteServerTrialStart: h.noteStart,
  setQaPlanBuild: vi.fn(),
  startTrialIfDue: vi.fn(),
  useMemberPlan: { getState: () => ({ trialStartedOn: h.start }), subscribe: () => () => {} },
}));
vi.mock('@/plan/plusServer', () => ({ askPlanDay: h.ask }));

import { followPlanDayAfterSignIn } from '@/plan/planSync';

beforeEach(() => {
  h.ask.mockReset();
  h.noteDay.mockReset();
  h.noteStart.mockReset();
  h.why = 'trial';
  h.start = '2026-11-20';
});

describe('R-1058 S17: the free month start moves to the account at the sign-in', () => {
  it("a sign-in sends this phone's free-month first day to the account and keeps the account's answer", async () => {
    h.ask.mockResolvedValue({ today: '2026-12-15', trialStartedOn: '2026-11-20' });
    await followPlanDayAfterSignIn();
    expect(h.ask).toHaveBeenCalledTimes(1);
    expect(h.ask).toHaveBeenCalledWith('2026-11-20');
    expect(h.noteDay).toHaveBeenCalledWith('2026-12-15');
    expect(h.noteStart).toHaveBeenCalledWith('2026-11-20');
  });

  it('an account with an earlier free month wins: the phone takes the earlier day (no new free month)', async () => {
    h.ask.mockResolvedValue({ today: '2026-12-15', trialStartedOn: '2026-10-01' });
    await followPlanDayAfterSignIn();
    expect(h.noteStart).toHaveBeenCalledWith('2026-10-01');
  });

  it('a second sign-in in the same launch asks again (the answer is per account)', async () => {
    h.ask.mockResolvedValue({ today: '2026-12-15', trialStartedOn: '2026-11-20' });
    await followPlanDayAfterSignIn();
    await followPlanDayAfterSignIn();
    expect(h.ask).toHaveBeenCalledTimes(2);
  });

  it('NEGATIVE: with the plan switched off nothing is sent', async () => {
    h.why = 'off';
    await followPlanDayAfterSignIn();
    expect(h.ask).not.toHaveBeenCalled();
  });

  it('NEGATIVE: a server that does not answer never throws and changes nothing on the phone', async () => {
    h.ask.mockResolvedValue(null);
    await expect(followPlanDayAfterSignIn()).resolves.toBeUndefined();
    expect(h.noteStart).not.toHaveBeenCalled();
    h.ask.mockRejectedValue(new Error('offline'));
    await expect(followPlanDayAfterSignIn()).resolves.toBeUndefined();
  });

  it('every sign-in way calls it: adoptSignIn (Google, Apple, phone) sends the free month start', () => {
    const src = readFileSync(resolve(__dirname, '../../src/cloud/account.ts'), 'utf8');
    const body = src.slice(src.indexOf('export async function adoptSignIn'));
    expect(body.slice(0, body.indexOf('\n}\n'))).toContain('followPlanDayAfterSignIn()');
  });
});
