/**
 * R-1300: "Demo data · Remove" above the tabs, when the demo could not be removed. The tab bar and the app's question box
 * are drawn for real (test/helpers/draw.ts). Before, no test ran this notice or read its one button.
 * Only the database, the stores around the bar and the native parts are stand-ins.
 */
import { createElement, Fragment } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ tries: 0 }));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('react-native-reanimated', async () => {
  const { useRef } = await import('react');
  return {
    ...(await import('../helpers/draw')).motionPart(),
    useAnimatedStyle: (style: () => object) => style(),
    useSharedValue: (value: number) => useRef({ value }).current,
    withSpring: (to: number) => to,
    withTiming: (to: number) => to,
  };
});
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('@/components/ui', async () => ({ ...(await import('../helpers/draw')).kitPart(), askConfirm: (await import('@/components/ui/confirmStore')).askConfirm }));
// The parts of the real question box (ConfirmSheet.tsx).
vi.mock('@/components/ui/Sheet', async () => ({ Sheet: (await import('../helpers/draw')).kitPart().Sheet }));
vi.mock('@/components/ui/GhostButton', async () => ({ GhostButton: (await import('../helpers/draw')).kitPart().GhostButton }));
vi.mock('@/components/ui/PrimaryButton', async () => ({ PrimaryButton: (await import('../helpers/draw')).kitPart().PrimaryButton }));
vi.mock('@/components/ui/useReduceMotion', () => ({ motionMode: () => 'never', useReduceMotion: () => true }));
vi.mock('@/components/KeyboardRoom', () => ({ useKeyboardFrame: () => null }));
vi.mock('@/components/NewDot', () => ({ NEW_DOT_SPOKEN: 'new', NewDot: () => null }));
vi.mock('@/lib/haptics', () => ({ tap: () => undefined, thud: () => undefined }));
vi.mock('@/lib/newDotsStore', () => ({ useLitSpots: () => new Set<string>() }));
vi.mock('@/lib/feedbackButtonStore', async () => ({
  useFeedbackButton: await (await import('../helpers/draw')).storePart({ loaded: true, enabled: false, setTabBarHeight: () => undefined }),
}));
vi.mock('@/shop/gymStore', async () => ({ useGymShop: await (await import('../helpers/draw')).storePart({ link: null }) }));
vi.mock('@/shop/askReplyStore', () => ({ askUnreadFor: () => 0, useAskReplies: () => 0 }));
vi.mock('@/shop/gymTalkStore', () => ({ talkUnreadFor: () => 0, useGymTalk: () => 0 }));
vi.mock('@/shop/inboxStore', () => ({ inboxFor: () => [], useGymInbox: () => 0 }));
vi.mock('@/tracker/lib/miniBar', () => ({ showsMiniBar: () => false }));
vi.mock('@/tracker/components/TrackerGlyph', () => ({ Glyph: () => null }));
vi.mock('@/tracker/components/WorkoutMiniBar', () => ({ WorkoutMiniBar: () => null }));
vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/store/dashboardStore', () => ({ useDashboard: { getState: () => ({ refresh: async () => undefined }) } }));
vi.mock('@/onboarding/store/onboardingStore', async () => ({
  LEAVE_SETTLE_MS: 0,
  useOnboarding: await (await import('../helpers/draw')).storePart({ demo: true, refreshDemoFlag: async () => undefined }),
}));
vi.mock('@/onboarding/db/dataActions', () => ({
  countOwnWorkouts: async () => 0,
  removeDemoData: async () => {
    h.tries += 1;
    throw new Error('disk full');
  },
}));

import { ConfirmHost } from '@/components/ui/ConfirmSheet';
import { TrackerTabBar } from '@/tracker/components/TrackerTabBar';

import { draw, phone, type Drawn } from '../helpers/draw';

const BAR = {
  state: { index: 0, routes: [{ key: 'w', name: 'workout' }] },
  descriptors: { w: { options: {} } },
  navigation: { emit: () => ({ defaultPrevented: false }), navigate: () => undefined },
} as unknown as Parameters<typeof TrackerTabBar>[0];
const REMOVE = 'tracker-tab-bar-remove-demo-data';

let page: Drawn | null = null;
beforeEach(() => {
  phone.reset();
  h.tries = 0;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  page?.unmount();
  page = null;
  vi.restoreAllMocks();
});

it('the demo could not be removed: one notice whose only button reads "Close", and Remove works again', async () => {
  const p = draw(createElement(Fragment, null, createElement(TrackerTabBar, BAR), createElement(ConfirmHost)));
  page = p;
  await p.settle();
  const before = p.words();
  expect(before).toEqual(expect.arrayContaining(['Demo data', 'Remove']));
  await p.tap(REMOVE);
  expect(p.words()).toContain('Remove the demo?');
  await p.tap('Remove demo');
  expect(h.tries).toBe(1);
  // Under the bar: the notice, its line and one button. No "Cancel", no "OK".
  expect(p.words()).toEqual([...before, 'Could not remove the demo', 'Nothing was changed. Please try again.', 'Close']);
  await p.tap('Close');
  expect(p.words()).toEqual(before);
  await p.tap(REMOVE);
  expect(p.words()).toContain('Remove the demo?');
});
