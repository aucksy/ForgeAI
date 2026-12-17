/**
 * U1014 (change gym-card-offline-line): in a test build the gym reminders' read keeps the same "My membership" answer
 * the Gym tab card shows (the made-up answer, else the found or pass stand-in), so the offline card always has a usable
 * kept copy and shows "No internet. As of ...". Store builds keep the server answer unchanged.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  },
}));

const api = vi.hoisted(() => ({ plan: null as unknown }));
vi.mock('@/shop/gymApi', () => ({
  apiAutoReminders: async () => ({ ok: false, missing: true }),
  apiMembership: async () => api.plan,
}));

import { useGymShop } from '@/shop/gymStore';
import { setGymNotificationsForTest, syncGymReminders } from '@/shop/gymReminders';
import { isJoinDeclined, membershipFromRow, staleAfterVerify, type MembershipAnswer } from '@/shop/membership';
import { keepMembership, readKeptMembership } from '@/shop/membershipKept';
import { qaMembershipAnswer, setQaMembership } from '@/shop/membershipQa';

const GYM = 'QA UAT Gym';
const LINK = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: GYM, joinCode: 'QAGYM1', name: 'Asha Rao', brand: null };
// The test member's real server answer on the U1014 run (qa/uat-rel-r917-found.yaml lines 48 and 58).
const noPhone = (): MembershipAnswer => membershipFromRow({ error: 'NO_PHONE', gymName: GYM })!;

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 9, 23, 8, 0));
});
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  mem.clear();
  api.plan = { ok: true, data: noPhone() };
  setGymNotificationsForTest(null);
  useGymShop.setState({ link: LINK });
});
afterEach(() => {
  setQaMembership({ mship: 'off' }, true);
});

describe('U1014 his case: the reminders read keeps what this build shows', () => {
  it('made-up "declined" in a test build, the server says NO_PHONE: the kept copy is "declined"', async () => {
    setQaMembership({ mship: 'declined' }, true);
    await syncGymReminders();
    const kept = await readKeptMembership('m1');
    expect(kept).not.toBeNull();
    expect(isJoinDeclined(kept!.answer)).toBe(true);
    // A kept NO_PHONE is thrown away offline (R-917), which is what hid "No internet. As of ...".
    expect(staleAfterVerify(kept!.answer)).toBe(false);
  });

  it('the race: the card keeps "declined", then the reminders read lands last: still "declined"', async () => {
    setQaMembership({ mship: 'declined' }, true);
    await keepMembership('m1', qaMembershipAnswer(GYM)!);
    await syncGymReminders();
    expect(isJoinDeclined((await readKeptMembership('m1'))!.answer)).toBe(true);
  });
});
