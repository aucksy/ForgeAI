/**
 * R-780 (owner, 1 Dec 2026): on his father's Realme phone the gym icon never appeared. Realme, Oppo, Vivo and Xiaomi
 * phones say "asked" but show no question while MettleUp's "Home screen shortcuts" permission is off. After asking,
 * the app now waits a moment: no question on screen and no icon = the phone blocked it, and the member is told how
 * to allow it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// G5 review (2 Dec 2026): the glue that both the pop-up and Settings use, with the native call recorded.
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));
const pin = vi.fn(async (..._args: [string, string, string, boolean]) => 'none' as string);
vi.mock('@/tracker/phone/native', () => ({
  phoneNative: () => ({ gymShortcutSupported: () => true, gymShortcutPin: pin, gymShortcutOff: () => true }),
}));

import { confirmPinAsked, type AppStateLike } from '@/shop/gymShortcut';
import { GYM_ICON_WORDS as W } from '@/shop/gymIconWords';
import { afterAsk, PIN_QUESTION_WAIT_MS } from '@/shop/pinAsked';
import type { GymLink } from '@/shop/types';

describe('R-780 after Android says "asked"', () => {
  it('a question covered the app: wait for the member', () => {
    expect(afterAsk(true, false)).toBe('shown');
    expect(afterAsk(true, true)).toBe('shown');
  });
  it('no question but the icon is there (a launcher that pins silently): done', () => {
    expect(afterAsk(false, true)).toBe('pinned');
  });
  it('no question and no icon: the phone blocked it', () => {
    expect(afterAsk(false, false)).toBe('blocked');
  });
  it('waits long enough for a slow phone, short enough to feel quick', () => {
    expect(PIN_QUESTION_WAIT_MS).toBeGreaterThanOrEqual(2000);
    expect(PIN_QUESTION_WAIT_MS).toBeLessThanOrEqual(4000);
  });
});

describe('R-780 blocked words', () => {
  it('say what happened and the exact switch to turn on', () => {
    expect(W.blockedTitle).toBe('Your phone stopped it');
    expect(W.blockedBody(W.tryAgain)).toMatch(/Home screen shortcuts/);
    expect(W.blockedBody(W.tryAgain)).toMatch(/Realme/);
    expect(W.openSettings).toBe('Open phone settings');
    expect(W.tryAgain).toBe('Try again');
    expect(W.blockedBody(W.tryAgain)).toContain(W.openSettings);
    expect(W.blockedBody(W.tryAgain)).toContain(`tap "${W.tryAgain}"`);
    expect(W.blockedBody(W.settingsRow)).toContain(`tap "Gym logo on my home screen"`);
  });
  it('never use banned member words', () => {
    const all = [W.blockedTitle, W.blockedBody(W.tryAgain), W.openSettings, W.tryAgain].join(' ');
    expect(all).not.toMatch(/\b(volume|PR|session)\b/i);
  });
});

const LINK: GymLink = {
  memberKey: 'k'.repeat(48),
  memberId: 'm1',
  gymId: 'g-rams',
  gymName: "RAM'S FITNESS",
  joinCode: 'RAMS01',
  name: 'Asha',
  brand: {
    accent: '#F7D411',
    bg: '#0A0A0C',
    logoUrl: `https://x.supabase.co/storage/v1/object/public/gym-logos/${'ab'.repeat(24)}/logo.png`,
    heading: 'normal',
    updatedAt: null,
  },
};

/** A stand-in for React Native's AppState: `cover()` = Android's question comes over the app. */
function fakeAppState(start = 'active') {
  let fn: ((s: string) => void) | null = null;
  const removed = vi.fn();
  const st: AppStateLike & { cover(): void; removed: typeof removed } = {
    currentState: start,
    addEventListener: (_t, f) => {
      fn = f;
      return { remove: removed };
    },
    cover() {
      st.currentState = 'background';
      fn?.('background');
    },
    removed,
  };
  return st;
}

describe("R-780 confirmPinAsked: did the member really see Android's question?", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pin.mockReset();
    pin.mockImplementation(async () => 'none');
  });
  afterEach(() => vi.useRealTimers());

  it("the question covers the app within the wait: 'shown', and Android is not asked again", async () => {
    const app = fakeAppState();
    const out = confirmPinAsked(LINK, app);
    await vi.advanceTimersByTimeAsync(800);
    app.cover();
    await vi.advanceTimersByTimeAsync(PIN_QUESTION_WAIT_MS);
    expect(await out).toBe('shown');
    expect(pin).not.toHaveBeenCalled();
    expect(app.removed).toHaveBeenCalledTimes(1);
  });

  it("the question was already up when the check started: 'shown'", async () => {
    const app = fakeAppState('background');
    const out = confirmPinAsked(LINK, app);
    await vi.advanceTimersByTimeAsync(PIN_QUESTION_WAIT_MS);
    expect(await out).toBe('shown');
    expect(pin).not.toHaveBeenCalled();
  });

  it("nothing covered the app and no icon (Realme with the switch off): 'blocked', checked without asking", async () => {
    const app = fakeAppState();
    const out = confirmPinAsked(LINK, app);
    await vi.advanceTimersByTimeAsync(PIN_QUESTION_WAIT_MS - 1);
    expect(pin).not.toHaveBeenCalled(); // never decided before the wait is over
    await vi.advanceTimersByTimeAsync(1);
    expect(await out).toBe('blocked');
    expect(pin).toHaveBeenCalledTimes(1);
    expect(pin.mock.calls[0][3]).toBe(false); // ask=false: Android is never asked a second time
    expect(app.removed).toHaveBeenCalledTimes(1);
  });

  it("nothing covered the app but the icon is there (a launcher that pins silently): 'pinned'", async () => {
    pin.mockImplementation(async () => 'updated');
    const app = fakeAppState();
    const out = confirmPinAsked(LINK, app);
    await vi.advanceTimersByTimeAsync(PIN_QUESTION_WAIT_MS);
    expect(await out).toBe('pinned');
  });

  it("the question came and went (app back to active) inside the wait: still 'shown', never 'blocked'", async () => {
    const app = fakeAppState();
    const out = confirmPinAsked(LINK, app);
    app.cover();
    app.currentState = 'active';
    await vi.advanceTimersByTimeAsync(PIN_QUESTION_WAIT_MS);
    expect(await out).toBe('shown');
  });
});
