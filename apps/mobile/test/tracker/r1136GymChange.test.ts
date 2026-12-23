/**
 * R-1136: a workout plan, a diet plan or measurements that the gym changed show at once: the pop-up (tapped, or arrived
 * with the app open) makes the page behind it read the gym again, also inside the 10 minutes. The rules are in
 * openspec/changes/alerts-and-changes-in-time (specs/gym-changes-in-time). No server, no real notifications.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = vi.hoisted(() => new Map<string, string>());
const store = vi.hoisted(() => ({
  getItem: async (k: string) => mem.get(k) ?? null,
  setItem: async (k: string, v: string) => void mem.set(k, v),
  removeItem: async (k: string) => void mem.delete(k),
}));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: store }));
// vitest aliases react-native and async-storage to ONE stub file: this stand-in carries both.
vi.mock('react-native', () => ({
  default: store,
  Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
}));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => false }));
vi.mock('@/db', () => ({ initDb: async () => undefined }));

import { alertTapPath } from '@/lib/alertRoute';
import { freshNumber, gymSaidChanged, planTapGym, resetGymFreshForTests, useGymFresh } from '@/shop/gymFresh';
import { onPushArrived, setNoticeAppInFrontForTest } from '@/shop/noticeAlertsRun';

const SRC = join(__dirname, '..', '..', 'src');
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8').replace(/\r\n/g, '\n');
const planPush = (gymId = 'g1') => ({ kind: 'gym-message', route: '/workout', push: 'workout_plan', gymId });

beforeEach(() => {
  mem.clear();
  resetGymFreshForTests();
  setNoticeAppInFrontForTest(true);
});

describe('where the mark is set (D2)', () => {
  it('a pop-up that arrives with the app open raises the number, with no tap', async () => {
    await onPushArrived({ body: JSON.stringify(planPush()) });
    expect(freshNumber('workout_plan')).toBe(1);
    expect(planTapGym()).toBeNull();
    await onPushArrived({ push: 'diet_plan', route: '/shop/diet', gymId: 'g1' });
    await onPushArrived({ push: 'measurement', route: '/measures', gymId: 'g1' });
    expect(useGymFresh.getState()).toEqual({ workout_plan: 1, diet_plan: 1, measurement: 1 });
  });
  it('a tap sets the mark before the page opens, for every route', () => {
    const src = read('tracker/components/WorkoutPresenceHost.tsx');
    const body = src.slice(src.indexOf('const openWorkout = '));
    const mark = body.indexOf('gymSaidChanged(data, true);');
    expect(mark).toBeGreaterThan(0);
    expect(mark).toBeLessThan(body.indexOf('if ('));
  });
  it('"Time to train", an order and the MettleUp team\'s reply raise no number', async () => {
    for (const data of [{ route: '/workout' }, { route: '/shop/orders', push: 'order_ready', gymId: 'g1' }, { route: '/settings/feedback', push: 'help_reply' }]) {
      gymSaidChanged(data, true);
      await onPushArrived(data);
    }
    expect(useGymFresh.getState()).toEqual({ workout_plan: 0, diet_plan: 0, measurement: 0 });
    expect(planTapGym()).toBeNull();
  });
  it('and they open the same page as before', () => {
    const src = read('tracker/components/WorkoutPresenceHost.tsx');
    expect(src).toContain("if (route === '/workout') {\n        setTimeout(() => router.navigate('/workout'), 300);\n        return;");
    expect(src).toContain('const path = alertTapPath(route);\n        if (path) setTimeout(() => router.navigate(path as never), 400);');
    expect(alertTapPath('/shop/orders')).toBe('/shop/orders');
    expect(alertTapPath('/settings/feedback')).toBe('/settings/feedback');
  });
});
