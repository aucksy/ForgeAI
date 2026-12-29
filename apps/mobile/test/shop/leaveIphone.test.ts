/**
 * F444 (iphone-gym-alerts, design R20): Apple shows a pop-up without asking the app. So a member who leaves the gym
 * while the gym server cannot be told stops the pop-ups on the iPhone itself. Told at once, or Android: nothing to stop.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ os: 'ios' as string, online: false, stop: vi.fn(async () => undefined) }));
const mem = new Map<string, string>();
// react-native and async-storage are both the one native stub here (vitest.config.ts), so one mock serves both.
vi.mock('react-native', () => ({
  Platform: { get OS() { return h.os; } },
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  },
}));
vi.mock('@/theme/logoPrefetch', () => ({ prefetchGymLogo: () => undefined }));
vi.mock('@/shop/gymApi', () => ({ apiLeaveQuietly: async () => h.online }));
vi.mock('@/shop/pushToken', () => ({ stopIphonePopups: h.stop }));

import { leaveGym } from '@/shop/gymActions';
import { useGymShop } from '@/shop/gymStore';

const LINK = { memberKey: 'secret-key-1', memberId: 'm', gymId: 'g', gymName: 'Iron Temple Fitness', joinCode: 'IRON01', name: 'Asha' };

async function leave(os: string, online: boolean): Promise<number> {
  h.os = os;
  h.online = online;
  useGymShop.getState().setLink(LINK);
  await leaveGym();
  expect(useGymShop.getState().link).toBeNull();
  return h.stop.mock.calls.length;
}

beforeEach(() => {
  mem.clear();
  h.stop.mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('F444: leaving the gym on an iPhone', () => {
  it('no internet: the iPhone stops taking pop-ups', async () => {
    expect(await leave('ios', false)).toBe(1);
    expect(useGymShop.getState().notice).toMatch(/Iron Temple Fitness/);
  });

  it('NEGATIVE: the gym was told: nothing to stop (a reply to a help question still pops up)', async () => {
    expect(await leave('ios', true)).toBe(0);
  });

  it('NEGATIVE: Android decides in its own code: nothing changes there', async () => {
    expect(await leave('android', false)).toBe(0);
  });
});
