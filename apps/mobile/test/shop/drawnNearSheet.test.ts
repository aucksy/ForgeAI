/**
 * R-1208 (F221) task 3.15: the small sheet before the phone's own question, drawn for real (test/helpers/draw.ts) with a
 * pretend clock. The host, its rule and the app's Sheet are the real ones; the phone, the other pop-ups and what the
 * store does after the answer are made up. Scenarios of openspec/changes/checkin-by-location: the first workout after the
 * gym set its spot; the member says no; another pop-up is open; the phone asks about notifications first.
 */
import { createElement, Fragment } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  page: 'session/active',
  keyboard: false,
  /** What happened, in order: 'asked' = the phone's own question, 'kept' = the answer went to the store. */
  did: [] as string[],
  /** Set = the phone cannot ask. */
  broken: false,
  appState: { currentState: 'active' as string },
  subs: new Set<(s: string) => void>(),
  navSubs: new Set<() => void>(),
}));

/** react-native and expo-location are ONE stand-in file here (vitest.config.ts): one part carries the calls of both. */
async function phonePart(): Promise<Record<string, unknown>> {
  const react = await import('react');
  const { nativePart } = await import('../helpers/draw');
  return nativePart({
    // The real one draws nothing while it is not visible.
    Modal: (p: { visible: boolean; children?: unknown; onRequestClose?: () => void }) =>
      p.visible ? react.createElement('View', { testID: 'modal', onRequestClose: p.onRequestClose } as object, p.children as never) : null,
    Keyboard: { dismiss: () => undefined, isVisible: () => h.keyboard, addListener: () => ({ remove: () => undefined }) },
    AppState: {
      get currentState() {
        return h.appState.currentState;
      },
      addEventListener: (_: string, f: (s: string) => void) => {
        h.subs.add(f);
        return { remove: () => void h.subs.delete(f) };
      },
    },
    requestForegroundPermissionsAsync: async () => {
      h.did.push('asked');
      if (h.broken) throw new Error('no location part');
      return { granted: false };
    },
  });
}
vi.mock('react-native', () => phonePart());
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('expo-router', () => {
  const nav = { isReady: () => true, getRootState: () => ({ index: 0, routes: [{ name: h.page }] }), addListener: (_: string, f: () => void) => (h.navSubs.add(f), () => void h.navSubs.delete(f)) };
  return { useNavigationContainerRef: () => nav };
});
vi.mock('expo-location', () => phonePart());
vi.mock('@/components/KeyboardRoom', () => ({ useKeyboardFrame: () => null }));
vi.mock('@/lib/keyboardRoom', () => ({ keyboardRoom: () => 0 }));
vi.mock('@/components/ui/useReduceMotion', () => ({ useReduceMotion: () => false }));
vi.mock('@/components/ui/Icon', () => ({ Icon: () => null }));
vi.mock('@/components/ui/GhostButton', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/ui/PrimaryButton', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/ui', async () => {
  const { kitPart } = await import('../helpers/draw');
  const { Sheet } = await import('@/components/ui/Sheet');
  const { ConfirmHost } = await import('@/components/ui/ConfirmSheet');
  const { useConfirmStore } = await import('@/components/ui/confirmStore');
  return { ...kitPart(), Sheet, ConfirmHost, useConfirmStore };
});
vi.mock('@/theme/gymTheme', async () => ({ useGymTheme: await (await import('../helpers/draw')).storePart({ opening: null as object | null }) }));
vi.mock('@/shop/verifyPrompt', async () => ({ useVerifyPrompt: await (await import('../helpers/draw')).storePart({ gymName: null as string | null }) }));
vi.mock('@/shop/nearCheckInRun', () => ({ nearSheetAnswered: async () => void h.did.push('kept') }));
vi.mock('@/shop/nearHooks', async () => {
  const useNear = await (await import('../helpers/draw')).storePart({});
  return { useNearState: useNear };
});

import { ConfirmHost, useConfirmStore } from '@/components/ui';
import { countSheet, resetSheetClockForTests } from '@/components/ui/sheetClock';
import type { NearAsk } from '@/shop/nearCheckIn';
import { NearCheckInHost, resetNearSheetForTests } from '@/shop/NearCheckInHost';
import { useNearState } from '@/shop/nearHooks';
import { useVerifyPrompt } from '@/shop/verifyPrompt';
import { useGymTheme } from '@/theme/gymTheme';

import { draw, phone, type Drawn } from '../helpers/draw';

const near = useNearState as unknown as { setState: (p: object) => void };
const confirm = useConfirmStore as unknown as { setState: (p: object) => void };
const theme = useGymTheme as unknown as { setState: (p: object) => void };
const START = Date.parse('2026-12-28T18:00:00+05:30');
const YES: NearAsk = { day: '2026-12-20', yesDay: '2026-12-20', again: false };
const TEXT = 'Allow location, and your gym visit is saved with your workout at Iron Temple. Your location stays on this phone. Your gym sees only that you came, and when.';
let page: Drawn | null = null;

const startWorkout = (startedAt: number): void => near.setState({ workout: { startedAt, correcting: false } });
const front = (s: string): void => {
  h.appState.currentState = s;
  for (const f of [...h.subs]) f(s);
};
async function later(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  await page?.settle();
}
/** The host is on the screen, and a workout starts now. */
async function open(): Promise<Drawn> {
  page = draw(createElement(NearCheckInHost));
  startWorkout(START);
  await page.settle();
  return page;
}
const shows = (): boolean => page?.has('near-sheet') === true;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  phone.reset();
  Object.assign(h, { page: 'session/active', keyboard: false, did: [], broken: false });
  h.appState.currentState = 'active';
  resetSheetClockForTests();
  resetNearSheetForTests();
  confirm.setState({ request: null });
  theme.setState({ opening: null });
  useVerifyPrompt.setState({ gymName: null });
  near.setState({
    spots: [{ code: 'AB23CD', gymName: 'Iron Temple', lat: 19.076, lng: 72.8777 }],
    under18: false,
    demo: false,
    memberId: 'm1',
    account: 'a1',
    owner: { memberId: 'm1', account: 'a1' },
    ask: null,
    phone: 'no',
    locationOn: true,
    phoneRead: false,
    workout: null,
  });
});
afterEach(() => {
  page?.unmount();
  page = null;
  vi.useRealTimers();
});

describe('the small sheet (3.15)', () => {
  it.each(['android', 'ios'] as const)('%s: 2 seconds after the start; the title, one text, one button, no × and no way past it', async (os) => {
    phone.os = os;
    const p = await open();
    await later(1_999);
    expect(shows()).toBe(false);
    await later(1);
    expect(p.words()).toEqual(['Check in without the QR scan', TEXT, 'Continue']);
    expect(p.has('sheet-scrim')).toBe(false);
    expect(p.has('near-not-now')).toBe(false);
    // The back key.
    (p.byId('modal').onRequestClose as () => void)();
    await later(0);
    expect(shows()).toBe(true);
    expect(h.did).toEqual([]);
  });
  it('"Continue": the sheet slides away first, then the phone asks, then the answer is kept; it does not come again in this workout', async () => {
    const p = await open();
    await later(2_000);
    await p.tap('near-continue');
    expect(shows()).toBe(false);
    expect(h.did).toEqual([]);
    await later(260);
    await p.until(() => h.did.length === 2);
    expect(h.did).toEqual(['asked', 'kept']);
    // The keeping failed: nobody is asked again and again in one workout.
    await later(50_000);
    expect(shows()).toBe(false);
  });
  it('a phone that cannot ask: the answer is kept, and no error goes on', async () => {
    h.broken = true;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const p = await open();
    await later(2_000);
    await p.tap('near-continue');
    await later(260);
    await p.until(() => h.did.length === 2);
    expect(warn.mock.calls.length).toBe(1);
    warn.mockRestore();
  });
  it('asked before: no sheet', async () => {
    near.setState({ ask: YES, phoneRead: true, phone: 'exact' });
    await open();
    await later(10_000);
    expect(shows()).toBe(false);
  });
  it('a yes for one time only: once more, and only after the phone was read', async () => {
    near.setState({ ask: YES });
    await open();
    await later(5_000);
    expect(shows()).toBe(false);
    near.setState({ phoneRead: true });
    await later(2_000);
    expect(shows()).toBe(true);
  });
});

describe('never beside another pop-up, never in the middle of a workout (D7)', () => {
  let closeOther: (() => void) | undefined;
  it.each([
    ['another sheet', () => void (closeOther = countSheet(true)), () => closeOther?.()],
    ['a question of the app', () => confirm.setState({ request: { id: 1 } }), () => confirm.setState({ request: null })],
    ['"Verify your gym membership"', () => useVerifyPrompt.setState({ gymName: 'Iron Temple' }), () => useVerifyPrompt.setState({ gymName: null })],
    ['the logo of the gym', () => theme.setState({ opening: {} }), () => theme.setState({ opening: null })],
  ])('%s at 2 seconds: not in this workout, also not after it closed or in a new drawing; at the next start it comes', async (_name, up, down) => {
    const p = await open();
    up();
    await later(2_000);
    down();
    await later(20_000);
    expect(shows()).toBe(false);
    p.unmount();
    page = draw(createElement(NearCheckInHost));
    await later(5_000);
    expect(shows()).toBe(false);
    startWorkout(Date.now());
    await later(2_000);
    expect(shows()).toBe(true);
  });
  it("the phone's question about notifications: it comes 1 second or more after the answer", async () => {
    await open();
    front('background');
    await later(12_300);
    front('active');
    await later(900);
    expect(shows()).toBe(false);
    await later(1_100);
    expect(shows()).toBe(true);
  });
  it('that question stays for more than 60 seconds: not in this workout', async () => {
    await open();
    front('inactive');
    await later(61_000);
    front('active');
    await later(20_000);
    expect(shows()).toBe(false);
  });
  it('the exercise list or the keyboard: it waits for the free page', async () => {
    h.page = 'session/pick';
    await open();
    await later(10_000);
    expect(shows()).toBe(false);
    h.page = 'session/active';
    h.keyboard = true;
    await later(5_000);
    expect(shows()).toBe(false);
    h.keyboard = false;
    await later(1_000);
    expect(shows()).toBe(true);
  });
  it('the spot comes 61 seconds after the start, or the app opens again in a running workout: no sheet', async () => {
    const spots = [{ code: 'AB23CD', gymName: 'Iron Temple', lat: 19.076, lng: 72.8777 }];
    near.setState({ spots: [] });
    await open();
    await later(61_000);
    near.setState({ spots });
    await later(10_000);
    expect(shows()).toBe(false);
  });
  it.each([
    ['the workout ends', { workout: null }, { workout: { startedAt: START, correcting: false } }],
    ['another person signs in', { account: 'a2' }, { account: 'a1' }],
  ])('%s while the sheet is open: it goes, and does not come back on another page', async (_name, away, back) => {
    await open();
    await later(2_000);
    expect(shows()).toBe(true);
    near.setState(away);
    await later(0);
    expect(shows()).toBe(false);
    h.page = 'shop/index';
    near.setState(back);
    await later(5_000);
    expect(shows()).toBe(false);
    expect(h.did).toEqual([]);
  });
  it('a question of the app comes while it is open: ours goes first, then the question; ours does not come back', async () => {
    page = draw(createElement(Fragment, null, createElement(ConfirmHost), createElement(NearCheckInHost)));
    startWorkout(START);
    await page.settle();
    await later(2_000);
    expect(shows()).toBe(true);
    confirm.setState({ request: { id: 1, title: 'You left Iron Temple', body: 'x', confirmLabel: 'OK', cancelLabel: 'OK', destructive: false, notice: true } });
    await later(0);
    expect([shows(), page.has('modal')]).toEqual([false, false]);
    await later(300);
    expect([shows(), page.has('modal')]).toEqual([false, true]);
    confirm.setState({ request: null });
    await later(5_000);
    expect(shows()).toBe(false);
    expect(h.did).toEqual([]);
  });
  it('another page opens while it is open (the changed terms): it goes, and does not come back in this workout', async () => {
    await open();
    await later(2_000);
    h.page = 'terms-changed';
    for (const f of [...h.navSubs]) f();
    await later(0);
    expect(shows()).toBe(false);
    h.page = 'session/active';
    for (const f of [...h.navSubs]) f();
    await later(5_000);
    expect(shows()).toBe(false);
    expect(h.did).toEqual([]);
  });
});
