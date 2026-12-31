/**
 * R-1301: the whole layout of the app crashed. expo-router then draws the `ErrorBoundary` of src/app/_layout.tsx. This test
 * draws that part with an error. Before, only the page itself (ScreenCrashFallback) was drawn, so nobody saw that a crash of
 * the layout leads to it. Everything else that the layout loads (stores, links, the server) does nothing here.
 */
import { createElement, type ComponentType } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { draw, phone, type Drawn } from '../helpers/draw';

const h = vi.hoisted(() => {
  /** A part that does nothing: it can be called, read and put on a page. */
  const nothing: unknown = new Proxy(() => null, {
    get: (_t, key) => (key === 'then' || key === 'prototype' || typeof key === 'symbol' ? undefined : nothing),
    apply: () => null,
  });
  const quiet = (): Record<string, unknown> => new Proxy({}, { has: () => true, get: (_t, key) => (key === 'then' || typeof key === 'symbol' ? undefined : nothing) });
  return { quiet, done: [] as string[] };
});
/** A call that gives an answer later, as the phone's own functions do. */
const later = (what: string) => async (): Promise<void> => void h.done.push(what);

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('expo-splash-screen', () => ({ preventAutoHideAsync: later('kept'), hideAsync: later('logo away'), setOptions: () => undefined }));
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));
vi.mock('expo-router', () => h.quiet());

/** What the layout loads and this page does not need. The phone's storage is not in the list: in these tests it is the same module as react-native. */
const NOT_NEEDED = [
  'expo-constants', 'expo-linking', 'react-native-gesture-handler', 'react-native-safe-area-context',
  '@/cloud/accountMeta', '@/cloud/config', '@/cloud/copySync', '@/cloud/qaGoogle',
  '@/components/BrandOpening', '@/components/KeyboardRoom', '@/components/RestoreChoiceHost', '@/components/SaveProblemBanner',
  '@/components/feedback/FeedbackButton', '@/components/ui/PageFill', '@/components/ui/PageFront', '@/components/ui/Screen', '@/components/ui/TapShield',
  '@/lib/feedbackButton', '@/lib/feedbackButtonStore', '@/lib/helpVideosStore', '@/lib/reportCaught', '@/lib/screenBottom', '@/lib/useUnits',
  '@/onboarding/backPick', '@/onboarding/components/BootErrorScreen', '@/onboarding/components/LaterNoteHost', '@/onboarding/components/RestoreSignIn',
  '@/onboarding/components/UpgradeSignIn', '@/onboarding/components/WelcomeScreen', '@/onboarding/connectGym', '@/onboarding/gymFirstApi',
  '@/onboarding/gymNameFill', '@/onboarding/joinAtStart', '@/onboarding/pendingGym', '@/onboarding/phoneSignInApi', '@/onboarding/provenPhone',
  '@/onboarding/restoreGate', '@/onboarding/restoreGateRun', '@/onboarding/store/onboardingStore', '@/onboarding/upgradeAskRun',
  '@/plan/PlusLifeHost', '@/plan/memberPlan', '@/plan/planSync',
  '@/shop/GymIconOffer', '@/shop/NearCheckInHost', '@/shop/VerifyPromptHost', '@/shop/checkIn', '@/shop/gymActions', '@/shop/gymAddedYouApi',
  '@/shop/gymApi', '@/shop/gymSectionRequest', '@/shop/gymShortcut', '@/shop/gymStore', '@/shop/installReferrer', '@/shop/noticeTaskSync',
  '@/shop/pendingInvite', '@/shop/termsFirst', '@/shop/termsTickRun', '@/shop/verifiedNote',
  '@/store/accountStore', '@/store/cloudStore', '@/theme/appearance', '@/theme/fonts', '@/theme/gymTheme',
  '@/tracker/components/WorkoutPresenceHost', '@/tracker/phone/native', '@/tracker/phone/phoneSync', '@/tracker/services/idlePause',
  '@/tracker/services/photoBackup', '@/tracker/services/qaDraft', '@/tracker/services/qaWatch', '@/tracker/services/switcher',
  '@/tracker/store/activeWorkoutStore',
];

let page: Drawn | null = null;
beforeEach(() => {
  phone.reset();
  h.done.length = 0;
  for (const part of NOT_NEEDED) vi.doMock(part, () => h.quiet());
});
afterEach(() => {
  page?.unmount();
  page = null;
  vi.restoreAllMocks();
});

it('a crash of the layout gives the crash page: only "Try again", then the address; the logo goes away and the crash is logged', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { ErrorBoundary } = await import('@/app/_layout');
  h.done.length = 0;
  const crash = new Error('the layout broke');
  page = draw(createElement(ErrorBoundary as ComponentType<{ error: Error; retry: () => Promise<void> }>, { error: crash, retry: later('again') }));
  await page.settle();
  expect(page.words()).toEqual(['Something went wrong on this screen.', 'Your workout is safe.', 'Try again', 'If this happens again, write to contact@mettleup.fit.']);
  expect(h.done).toEqual(['logo away']);
  expect(log.mock.calls.flat()).toContain(crash);
  await page.tap('Try again');
  expect(h.done).toEqual(['logo away', 'again']);
});
