/**
 * R-1405 (design D13): the page "MettleUp Plus is yours." next to everything that can be open over the tabs, drawn for real
 * (test/helpers/draw.ts) with a pretend clock. The page, its host and the other pop-ups are the app's own: the update, the
 * watch update, the gym logo offer, the verify ask, the restore choice, the confirm box and the terms check. The phone, the
 * database and the way between pages are made up. Scenarios of openspec/changes/plus-for-life: a late answer meets another
 * pop-up; still works: the other pop-ups; still works: the gym logo offer; less motion. Since R-1425 the page starts with a
 * closed gift: "Open your gift" comes before "Done".
 */
import { createElement, Fragment, useEffect, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  /** Every page that was asked for, in order. */
  went: [] as string[],
  goTo: (_segments: string[]): void => undefined,
  meta: new Map<string, string>(),
  lastFinished: null as number | null,
  watchOld: false,
  lessMotion: false,
  /** Every movement that was started. */
  moves: 0,
  /** The strong vibration when the gift lands. */
  knocks: 0,
}));

vi.mock('react-native', async () => {
  const { createElement: make } = await import('react');
  // The real one draws nothing while it is not visible.
  const Modal = (q: { visible: boolean; children?: unknown }) => (q.visible ? make('View', null, q.children as never) : null);
  return (await import('../helpers/draw')).nativePart({ Modal });
});
vi.mock('react-native-safe-area-context', () => ({ SafeAreaProvider: 'View', useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('react-native-svg', () => ({ default: 'View', Circle: 'View', ClipPath: 'View', Defs: 'View', G: 'View', LinearGradient: 'View', Path: 'View', RadialGradient: 'View', Rect: 'View', Stop: 'View' }));
vi.mock('react-native-reanimated', () => {
  const move = (to: unknown): unknown => {
    h.moves += 1;
    return to;
  };
  return {
    default: { View: 'View' },
    Easing: { out: () => null, inOut: () => null, back: () => null, cubic: null, quad: null, linear: null },
    useAnimatedStyle: (f: () => unknown) => f(),
    useSharedValue: (value: unknown) => ({ value }),
    withDelay: (_ms: number, to: unknown) => to,
    withSequence: (_mode: unknown, ...to: unknown[]) => to[to.length - 1],
    withTiming: move,
  };
});
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: 'View' }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.89.0', extra: {} } } }));
vi.mock('expo-router', async () => {
  const { useEffect: effect } = await import('react');
  const { create } = await import('zustand');
  const useWhere = create<{ segments: string[] }>(() => ({ segments: ['(tabs)', 'workout'] }));
  h.goTo = (segments) => useWhere.setState({ segments });
  const router = {
    push: (to: string) => {
      h.went.push(`push ${to}`);
      h.goTo([to.slice(1)]);
    },
    dismissTo: (to: string) => {
      h.went.push(`back to ${to}`);
      h.goTo(['(tabs)', to.slice(1)]);
    },
  };
  return {
    router,
    useRouter: () => router,
    useSegments: () => useWhere((s) => s.segments),
    useLocalSearchParams: () => ({}),
    useFocusEffect: (run: () => (() => void) | undefined) => effect(run, [run]),
  };
});
vi.mock('@/components/KeyboardRoom', () => ({ useKeyboardFrame: () => null }));
vi.mock('@/lib/keyboardRoom', () => ({ keyboardRoom: () => 0 }));
vi.mock('@/components/ui/useReduceMotion', () => ({ useReduceMotion: () => h.lessMotion, motionMode: () => undefined }));
vi.mock('@/components/ui/Icon', () => ({ Icon: () => null }));
vi.mock('@/components/ui/Screen', () => ({ usePinnedBarEnd: () => 0 }));
vi.mock('@/components/ui/GhostButton', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/ui/PrimaryButton', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/ui/InlineError', () => ({ InlineError: () => null }));
vi.mock('@/components/ui', async () => {
  const { kitPart } = await import('../helpers/draw');
  const { Sheet } = await import('@/components/ui/Sheet');
  const { ConfirmHost } = await import('@/components/ui/ConfirmSheet');
  const { askConfirm, useConfirmStore } = await import('@/components/ui/confirmStore');
  return { ...kitPart(), Sheet, ConfirmHost, askConfirm, useConfirmStore };
});
vi.mock('@/components/WholeWordsText', () => ({ WholeWordsText: 'Text' }));
vi.mock('@/components/brand/MettleUpLogo', () => ({ MettleUpLogo: () => null }));
vi.mock('@/components/brand/PlanLabel', () => ({ PlanPill: () => null }));
vi.mock('@/theme/appearance', () => ({ popupBarsFollowLook: () => undefined }));
vi.mock('@/theme/gymTheme', async () => ({ useGymTheme: await (await import('../helpers/draw')).storePart({ opening: null as object | null }) }));
vi.mock('@/tracker/store/activeWorkoutStore', async () => ({
  useActiveWorkout: await (await import('../helpers/draw')).storePart({ active: null as object | null, hydrated: true, hydrate: async () => undefined }),
}));
vi.mock('@/lib/tell', () => ({ tell: async () => undefined }));
vi.mock('@/lib/updateStore', async () => {
  const { create } = await import('zustand');
  const useAppUpdate = create<Record<string, unknown>>((set) => ({
    kind: null,
    popup: false,
    version: '0.90.0',
    behind: 1,
    news: [],
    playStatus: 'none',
    check: async () => undefined,
    shown: () => undefined,
    laterPopup: () => set({ popup: false }),
  }));
  return { useAppUpdate, armQuietInstall: () => undefined };
});
vi.mock('@/lib/whatsNew', async (orig) => ({ ...(await orig<object>()), qaForgetWhatsNew: async () => undefined }));
vi.mock('@/tracker/services/watchUpdate', () => ({
  notePopup: () => undefined,
  readWatchUpdate: async () => ({ state: h.watchOld ? 'update-ready' : 'none', stale: [], read: null }),
}));
vi.mock('@/tracker/phone/native', () => ({ phoneNative: () => ({ gymShortcutSupported: () => true }) }));
vi.mock('@/tracker/phone/phonePrefs', () => ({ usePhonePrefs: { getState: () => ({ gymMessagesOn: true }) } }));
vi.mock('@/db', () => {
  const db = { getFirstAsync: async () => ({ t: h.lastFinished }), getAllAsync: async () => [], runAsync: async () => undefined };
  return { getMeta: async (k: string) => h.meta.get(k) ?? null, setMeta: async (k: string, v: string) => void h.meta.set(k, v), initDb: async () => db, getDb: () => db };
});
vi.mock('@/db/repos/userRepo', () => ({ getProfile: async () => ({ name: 'Asha Rao' }) }));
vi.mock('@/lib/haptics', () => ({ strong: () => void (h.knocks += 1), tap: () => undefined, success: () => undefined, warn: () => undefined }));
vi.mock('@/cloud/copySync', () => ({ profileUnder18: async () => false }));
vi.mock('@/shop/gymMessagesAsk', () => ({ askGymMessages: async () => false }));
vi.mock('@/shop/findGymApi', () => ({ proofWaiting: () => false }));
vi.mock('@/shop/pushToken', () => ({ syncPushToken: async () => undefined }));

import PlusForLife from '@/app/plus-for-life';
import { openRestoreAsk, RESTORE_WORDS, useRestoreAsk } from '@/cloud/restoreAsk';
import { RestoreChoiceHost } from '@/components/RestoreChoiceHost';
import { askConfirm, ConfirmHost } from '@/components/ui';
import { UPDATE_WORDS, UpdatePrompt } from '@/components/UpdatePrompt';
import { WatchUpdatePrompt } from '@/components/WatchUpdatePrompt';
import { useOpenPopUps } from '@/lib/openPopUps';
import { useAppUpdate } from '@/lib/updateStore';
import { noteLifeAnswer, useMemberPlan } from '@/plan/memberPlanStore';
import { LIFE, LIFE_CARD, lifeBest } from '@/plan/planWords';
import { SHOW } from '@/plan/life/lifeLook';
import { PlusLifeHost } from '@/plan/PlusLifeHost';
import { GYM_ICON_WORDS } from '@/shop/gymIconWords';
import { GymIconOfferHost } from '@/shop/GymIconOffer';
import { useGymShop } from '@/shop/gymStore';
import { resetTermsFirst, termsPageCount } from '@/shop/termsFirst';
import { claimStartupSheets, recheckTermsOnReturn, resetTermsCheckForTests, startTermsCheck, termsSheetShown } from '@/shop/termsTickRun';
import type { GymLink } from '@/shop/types';
import { useVerifyPrompt, VERIFY_PROMPT } from '@/shop/verifyPrompt';
import { offerVerifyAfterJoin, VerifyPromptHost } from '@/shop/VerifyPromptHost';
import { useWorkoutDone } from '@/shop/workoutDone';
import { useGymTheme } from '@/theme/gymTheme';
import { WATCH_UPDATE_WORDS } from '@/tracker/services/watchUpdateCard';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';
import { useSegments } from 'expo-router';

import { draw, phone, type Drawn } from '../helpers/draw';

const NOW = Date.parse('2026-12-30T18:00:00+05:30');
const GYM = 'Iron Temple';
const LINK = { memberKey: 'k', memberId: 'm1', gymId: 'g1', gymName: GYM, joinCode: 'AB23CD', name: 'Asha', brand: { logoUrl: 'https://example.com/logo.png' } } as unknown as GymLink;
const workout = useActiveWorkout as unknown as { setState: (p: object) => void };
const theme = useGymTheme as unknown as { setState: (p: object) => void };
const update = useAppUpdate as unknown as { setState: (p: object) => void };

let p: Drawn;

/** The terms page itself has its own tests; here it only says that it is on screen, as the real one does. */
function TermsPage(): ReactElement {
  useEffect(() => {
    termsSheetShown(true);
    return () => termsSheetShown(false);
  }, []);
  return createElement('View', { testID: 'terms-page' } as object);
}
/** The part of the root layout that this is about: the page in front, and what is drawn over it. */
function App(props: { setUp?: boolean; started?: boolean }): ReactElement {
  const at = useSegments()[0] as string;
  return createElement(
    Fragment,
    null,
    at === 'plus-for-life' ? createElement(PlusForLife) : null,
    at === 'terms-changed' ? createElement(TermsPage) : null,
    createElement(UpdatePrompt),
    createElement(WatchUpdatePrompt),
    createElement(PlusLifeHost, { setUp: props.setUp ?? true, started: props.started ?? true }),
    createElement(GymIconOfferHost),
    createElement(RestoreChoiceHost),
    createElement(VerifyPromptHost),
    createElement(ConfirmHost),
  );
}
async function later(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  await p.settle();
}
const giftComes = async (): Promise<void> => {
  noteLifeAnswer({ state: 'given', givenOn: '2026-12-30', show: true }, 'me');
  await p.settle();
};
const opened = (): number => h.went.filter((w) => w === 'push /plus-for-life').length;
const up = (): boolean => p.has('life-page');
/** The closed gift stands on the page, and nothing of what is in it. */
const closed = (): boolean => p.has('life-open') && !p.has('life-done') && !p.has('life-card') && !p.words().includes(LIFE.title1);
const openGift = async (): Promise<void> => {
  expect(closed()).toBe(true);
  await p.tap('life-open');
  expect(p.has('life-open')).toBe(false);
};
/** From "Open your gift" until "Done" can be read. */
const READY = SHOW.boxMs + SHOW.wordsAt + SHOW.wordsStep * 4 + SHOW.wordsMs / 2;
/** Nothing comes over the page: 10 seconds with the gift closed, 10 seconds with it open. Then "Done". */
const staysAlone = async (other: string | null): Promise<void> => {
  await later(10_000);
  if (other) expect(p.text()).not.toContain(other);
  await openGift();
  await later(10_000);
  if (other) expect(p.text()).not.toContain(other);
  await p.tap('life-done');
};
/** A gym member whose workout ended after this phone first saw the gym: the logo offer is due. */
const logoOfferDue = (): void => {
  h.meta.set('gym_icon_link_seen:AB23CD', String(NOW - 60_000));
  h.lastFinished = NOW - 1_000;
  useGymShop.setState({ link: LINK });
};

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  phone.reset();
  Object.assign(h, { went: [], lastFinished: null, watchOld: false, lessMotion: false, moves: 0, knocks: 0 });
  h.meta.clear();
  h.goTo(['(tabs)', 'workout']);
  workout.setState({ active: null, hydrated: true });
  theme.setState({ opening: null });
  update.setState({ kind: null, popup: false });
  useOpenPopUps.setState({ offer: false, update: false, watchUpdate: false, lifePage: false });
  useVerifyPrompt.setState({ gymName: null, held: false });
  useRestoreAsk.setState({ open: false, step: 'ask' });
  useGymShop.setState({ link: null });
  useMemberPlan.setState({ gift: null, giftAsk: null, giftShow: false, giftTold: false, lifeLater: false, gym: null });
  resetTermsCheckForTests();
  resetTermsFirst();
  p = draw(createElement(App));
  await p.settle();
});
afterEach(() => {
  p.unmount();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('nothing else is open', () => {
  it('the page opens once over the tab, a moment after the gift, with the gift closed; "Open your gift", then "Done" goes back and it never comes again', async () => {
    await giftComes();
    await later(399);
    expect(h.went).toEqual([]);
    await later(1);
    expect(h.went).toEqual(['push /plus-for-life']);
    expect(p.text()).toContain(LIFE.boxTitle);
    await openGift();
    expect(p.text()).toContain(LIFE.title1);
    // Plus for life is not on sale on this phone: no price.
    expect(p.has('life-worth')).toBe(false);
    await later(READY);
    await p.tap('life-done');
    await later(10_000);
    expect(h.went).toEqual(['push /plus-for-life', 'back to /workout']);
    expect(up()).toBe(false);
    // Also not at the next start of the app.
    useMemberPlan.setState({ lifeLater: false });
    await later(10_000);
    expect(opened()).toBe(1);
  });
  it('a second quick tap on "Open your gift" falls on "Done" or "See 2 more", which cannot be seen yet: nothing happens', async () => {
    await giftComes();
    await later(400);
    await openGift();
    await p.tap('life-done');
    await p.tap('life-more');
    await later(READY - 1);
    await p.tap('life-done');
    await p.tap('life-more');
    expect(up()).toBe(true);
    expect(p.words()).toContain(LIFE.more(2));
    await later(1);
    await p.tap('life-more');
    expect(p.words()).toContain(LIFE.less);
    await p.tap('life-done');
    expect(up()).toBe(false);
  });
  it.each([
    ['a gym gives Plus too', true],
    ['no gym', false],
  ])('%s: the line about the gym plan', async (_name, gym) => {
    if (gym) useMemberPlan.setState({ gym: { memberId: 'm1', gymName: GYM, endsOn: null, lockAfterEnd: false } as never });
    await giftComes();
    await later(400);
    expect(p.words()).not.toContain(LIFE.gym);
    await openGift();
    expect(p.words().includes(LIFE.gym)).toBe(gym);
  });
  it('a tap on the box opens it too; it waits closed as long as the member wants; one strong vibration when the card lands', async () => {
    await giftComes();
    await later(60_000);
    expect(closed()).toBe(true);
    expect(h.knocks).toBe(0);
    await p.tap('life-box-tap');
    expect(p.has('life-card')).toBe(true);
    await later(SHOW.boxMs + SHOW.landAt - 1);
    expect(h.knocks).toBe(0);
    await later(10_000);
    expect(h.knocks).toBe(1);
  });
  it.each([
    ['closed', false, 2],
    ['open', true, 1],
  ])('the back key of the phone, with the gift %s: back to the tab, not again while the app runs; a closed gift comes again at the next start', async (_name, open, times) => {
    await giftComes();
    await later(400);
    if (open) await openGift();
    expect(phone.back()).toBe(true);
    await p.settle();
    await later(10_000);
    expect(h.went).toEqual(['push /plus-for-life', 'back to /workout']);
    expect(up()).toBe(false);
    // The server hears "shown" only for a gift that was opened (planSync looks at this mark).
    expect(useMemberPlan.getState().giftShow).toBe(!open);
    p.unmount();
    useMemberPlan.setState({ lifeLater: false }); // Not saved: a new start of the app begins without it.
    p = draw(createElement(App));
    await p.settle();
    await later(10_000);
    expect(opened()).toBe(times);
  });
  it('a gift for another account comes at once, also after a closed gift was left', async () => {
    await giftComes();
    await later(400);
    phone.back();
    await p.settle();
    noteLifeAnswer({ state: 'given', givenOn: '2026-12-31', show: true }, 'somebody else');
    await p.settle();
    await later(10_000);
    expect(opened()).toBe(2);
  });
  it.each([
    ['the welcome or the error screen', { setUp: false }],
    ['the first moment after the splash screen', { started: false }],
  ])('%s: it waits, then opens once', async (_name, props) => {
    await p.redraw(createElement(App, props));
    await giftComes();
    await later(10_000);
    expect(h.went).toEqual([]);
    await p.redraw(createElement(App));
    await later(1_000);
    expect(opened()).toBe(1);
  });
  it('another page than a tab is in front: it waits until a tab is back', async () => {
    h.goTo(['settings']);
    await giftComes();
    await later(10_000);
    expect(h.went).toEqual([]);
    h.goTo(['(tabs)', 'profile']);
    await p.settle();
    await later(1_000);
    expect(opened()).toBe(1);
  });
});

interface Other {
  name: string;
  open: () => Promise<void> | void;
  /** It is on the screen now (what has no words here is asked from the app's own state). */
  shows: () => boolean;
  close: () => Promise<void> | void;
}
const says = (words: string) => (): boolean => p.words().includes(words);
const OTHERS: Other[] = [
  { name: 'a workout', open: () => workout.setState({ active: {} }), shows: () => true, close: () => workout.setState({ active: null }) },
  { name: 'a workout that is not read back yet', open: () => workout.setState({ hydrated: false }), shows: () => true, close: () => workout.setState({ hydrated: true }) },
  { name: 'the terms page', open: () => termsPageCount(1), shows: () => true, close: () => termsPageCount(0) },
  { name: "the gym's opening", open: () => theme.setState({ opening: { id: 1 } }), shows: () => true, close: () => theme.setState({ opening: null }) },
  {
    name: 'a confirm box',
    open: () => void askConfirm({ title: 'Delete this routine?', confirmLabel: 'Delete' }),
    shows: says('Delete this routine?'),
    close: () => p.tap('Delete'),
  },
  { name: 'the verify ask', open: () => offerVerifyAfterJoin(GYM, false), shows: says(VERIFY_PROMPT.title), close: () => p.tap('sheet-scrim') },
  { name: 'the restore choice', open: () => void openRestoreAsk(12), shows: says('Welcome back'), close: () => p.tap(RESTORE_WORDS.restore) },
  { name: 'the gym logo offer', open: logoOfferDue, shows: says(GYM_ICON_WORDS.addTitle(GYM)), close: () => p.tap(GYM_ICON_WORDS.notNow) },
  { name: 'an app update', open: () => update.setState({ kind: 'github', popup: true }), shows: says(UPDATE_WORDS.title), close: () => p.tap('update-prompt-later') },
  {
    name: 'a watch update',
    open: async () => {
      h.watchOld = true;
      p.unmount(); // The watch is read 4 seconds after the app opens.
      p = draw(createElement(App));
      await p.settle();
      await later(4_000);
    },
    shows: says(WATCH_UPDATE_WORDS.title),
    close: () => p.tap(WATCH_UPDATE_WORDS.later),
  },
];

describe('a late answer meets another pop-up', () => {
  it.each(OTHERS)('$name is open: the page waits, and opens once when it is gone', async ({ open, shows, close }) => {
    await open();
    await p.settle();
    await later(2_000);
    expect(shows()).toBe(true);
    await giftComes();
    await later(10_000);
    expect(shows()).toBe(true);
    expect(opened()).toBe(0);
    await close();
    await p.settle();
    await later(2_000);
    expect(opened()).toBe(1);
    expect(up()).toBe(true);
    await openGift();
    await later(READY);
    await p.tap('life-done');
    await later(10_000);
    expect(opened()).toBe(1);
  });
  it('a pop-up that opens in the same moment goes first', async () => {
    await giftComes();
    await later(200);
    update.setState({ kind: 'github', popup: true });
    await p.settle();
    await later(5_000);
    expect(opened()).toBe(0);
    await p.tap('update-prompt-later');
    await later(1_000);
    expect(opened()).toBe(1);
  });
});

describe('while the page is open nothing comes over it, and what was due comes after "Done"', () => {
  const pageUp = async (): Promise<void> => {
    await giftComes();
    await later(400);
    expect(up()).toBe(true);
  };
  it('an app update', async () => {
    await pageUp();
    update.setState({ kind: 'github', popup: true });
    await staysAlone(UPDATE_WORDS.title);
    expect(p.text()).toContain(UPDATE_WORDS.title);
  });
  it('a watch update', async () => {
    h.watchOld = true;
    await pageUp();
    await staysAlone(WATCH_UPDATE_WORDS.title);
    expect(p.text()).toContain(WATCH_UPDATE_WORDS.title);
  });
  it('still works: the gym logo offer comes after the page is closed', async () => {
    await pageUp();
    logoOfferDue();
    useWorkoutDone.getState().bump();
    await staysAlone(GYM_ICON_WORDS.addTitle(GYM));
    await later(1_000);
    expect(p.text()).toContain(GYM_ICON_WORDS.addTitle(GYM));
  });
  it.each(['at the start', 'when the app comes back'])('the terms page, due %s', async (when) => {
    useGymShop.setState({ link: LINK });
    h.meta.set('gym_icon_link_seen:AB23CD', String(NOW));
    if (when === 'when the app comes back') {
      // The start-up check of this app open is over: nothing was due then (no gym, nobody signed in).
      useGymShop.setState({ link: null });
      claimStartupSheets();
      await startTermsCheck();
      useGymShop.setState({ link: LINK });
    }
    await pageUp();
    const check = when === 'at the start' ? startTermsCheck() : recheckTermsOnReturn();
    for (let i = 0; i < 20; i += 1) await later(500);
    expect(h.went).toEqual(['push /plus-for-life']);
    await staysAlone(null);
    await later(300);
    await check;
    await p.settle();
    expect(h.went).toEqual(['push /plus-for-life', 'back to /workout', 'push /terms-changed']);
    expect(p.has('terms-page')).toBe(true);
  });
});

describe('less motion', () => {
  it('the closed gift and then the end picture: nothing moves; without it the box, the card and the confetti move', async () => {
    h.lessMotion = true;
    await giftComes();
    await later(400);
    expect(up()).toBe(true);
    expect(p.words()).toEqual([LIFE.boxTitle, LIFE.body, LIFE.open]);
    await openGift();
    await later(10_000);
    // The words of the closed gift stay in the tree, at opacity 0.
    expect(p.words()).toEqual(['Asha Rao', LIFE_CARD.line, 'Since 30 Dec 2026', LIFE.title1, LIFE.title2, LIFE.body, ...lifeBest(false).map((b) => b.text), LIFE.more(2), LIFE.done, LIFE.boxTitle, LIFE.body]);
    expect(h.moves).toBe(0);
    expect(h.knocks).toBe(1);
    p.unmount();
    h.lessMotion = false;
    h.goTo(['plus-for-life']);
    p = draw(createElement(App));
    await p.settle();
    const box = h.moves;
    expect(box).toBeGreaterThan(0);
    await openGift();
    await later(10_000);
    expect(h.moves).toBeGreaterThan(box + 3);
  });
});
