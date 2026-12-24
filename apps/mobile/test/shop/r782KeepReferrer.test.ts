/**
 * R-782: a member who scanned the gym's QR poster on Android installs from Play; the app reads Play's
 * referrer ONCE and keeps the gym code like an invite link, so the gym's join screen opens after the welcome.
 * join-one-journey A2: the mark has a new name (REFERRER_DONE_KEY), and `keep` says if the phone saved the code.
 * iPhone never reads it. An invite link already waiting wins. A slow Play answer never holds the welcome.
 */
import { describe, expect, it, vi } from 'vitest';

import { keepGymCodeFromPlay, REFERRER_DONE_KEY, type ReferrerDeps } from '@/shop/installReferrer';

function deps(over: Partial<ReferrerDeps> = {}) {
  const store = new Map<string, string>();
  const kept: string[] = [];
  const d: ReferrerDeps = {
    platform: 'android',
    read: async () => 'utm_source=poster&gym=rams01',
    getItem: async (k) => store.get(k) ?? null,
    setItem: async (k, v) => void store.set(k, v),
    waiting: () => null,
    keep: (c) => {
      kept.push(c);
      return true;
    },
    // The waits between two asks (1, 3 and 8 s) take no time here.
    wait: async () => undefined,
    ...over,
  };
  return { d, store, kept };
}

describe('R-782 keep the gym code from the Play install', () => {
  it('Android: keeps the code once', async () => {
    // R-966: a code is kept only from a tap just before this install (Play's times), so this read gives them.
    const at = Date.now();
    const { d, kept, store } = deps({
      read: null,
      readDetails: async () => ({ referrer: 'utm_source=poster&gym=rams01', installBeginMs: at - 60_000, clickMs: at - 120_000 }),
      now: () => at,
    });
    expect(await keepGymCodeFromPlay(d)).toBe('RAMS01');
    expect(kept).toEqual(['RAMS01']);
    expect(store.has(REFERRER_DONE_KEY)).toBe(true);
    expect(await keepGymCodeFromPlay(d)).toBeNull();
    expect(kept).toEqual(['RAMS01']);
  });
  it('iPhone: never reads Play', async () => {
    const read = vi.fn(async () => 'gym=RAMS01');
    const { d, kept } = deps({ platform: 'ios', read });
    expect(await keepGymCodeFromPlay(d)).toBeNull();
    expect(read).not.toHaveBeenCalled();
    expect(kept).toEqual([]);
  });
  it('a build without the native read does nothing', async () => {
    const { d, kept } = deps({ read: null });
    expect(await keepGymCodeFromPlay(d)).toBeNull();
    expect(kept).toEqual([]);
  });
  it('an invite link already waiting wins', async () => {
    const { d, kept } = deps({ waiting: () => 'OTHER1' });
    expect(await keepGymCodeFromPlay(d)).toBeNull();
    expect(kept).toEqual([]);
  });
  it('no gym in the referrer, or Play fails: nothing kept, no throw', async () => {
    expect(await keepGymCodeFromPlay(deps({ read: async () => 'utm_source=google-play' }).d)).toBeNull();
    expect(await keepGymCodeFromPlay(deps({ read: async () => { throw new Error('play'); } }).d)).toBe('later'); // join-one-journey A2: a failure is asked again, so the runner says so (was null)
  });
  it('a Play answer slower than the limit is dropped', async () => {
    const slow = () => new Promise<string | null>((r) => setTimeout(() => r('gym=RAMS01'), 200));
    const { d, kept } = deps({ read: slow, timeoutMs: 20 });
    // join-one-journey A2: 'later' (was null): nothing kept, and the app asks again.
    expect(await keepGymCodeFromPlay(d)).toBe('later');
    expect(kept).toEqual([]);
  });
  it('a slow Play answer is not marked as read, so the next start tries again (G5)', async () => {
    const slow = () => new Promise<string | null>((r) => setTimeout(() => r('gym=RAMS01'), 200));
    const { d, store } = deps({ read: slow, timeoutMs: 20 });
    // join-one-journey A2: 'later' (was null): nothing kept, and the app asks again.
    expect(await keepGymCodeFromPlay(d)).toBe('later');
    expect(store.has(REFERRER_DONE_KEY)).toBe(false);
  });
});
