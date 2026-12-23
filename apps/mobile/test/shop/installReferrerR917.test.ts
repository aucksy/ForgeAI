/**
 * R-917 / R-912 (F324): Android's automatic backup restores the "referrer read" mark onto a NEW install, so the
 * new install's gym code (from the gym's QR poster) was never read. Now the mark counts only when it was written
 * join-one-journey A2: the mark has a new name (REFERRER_DONE_KEY), and `keep` says if the phone saved the code.
 * after Play began this install; an older (restored) mark means "read again". Safe to call at every app start.
 */
import { describe, expect, it, vi } from 'vitest';

import { keepGymCodeFromPlay, REFERRER_DONE_KEY, type ReferrerDeps, type ReferrerDetails } from '@/shop/installReferrer';

const INSTALL_AT = 1_765_000_000_000;

function deps(over: Partial<ReferrerDeps> = {}, mark?: number) {
  const store = new Map<string, string>();
  if (mark != null) store.set(REFERRER_DONE_KEY, String(mark));
  const kept: string[] = [];
  const d: ReferrerDeps = {
    platform: 'android',
    read: async () => 'gym=OLDGYM',
    // R-966: the gym link was tapped a minute before this install began (a fresh tap; stale taps: r966ReferrerFresh).
    readDetails: async (): Promise<ReferrerDetails> => ({ referrer: 'utm_source=poster&gym=rams01', installBeginMs: INSTALL_AT, clickMs: INSTALL_AT - 60_000 }),
    now: () => INSTALL_AT + 60_000,
    getItem: async (k) => store.get(k) ?? null,
    setItem: async (k, v) => void store.set(k, v),
    waiting: () => null,
    keep: (c) => {
      kept.push(c);
      return true;
    },
    wait: async () => undefined,
    ...over,
  };
  return { d, store, kept };
}

describe('R-917 the Play gym code survives a reinstall', () => {
  it('a restored mark older than this install: reads again and keeps the new gym code', async () => {
    const { d, kept, store } = deps({}, INSTALL_AT - 30 * 86_400_000);
    expect(await keepGymCodeFromPlay(d)).toBe('RAMS01');
    expect(kept).toEqual(['RAMS01']);
    expect(Number(store.get(REFERRER_DONE_KEY))).toBeGreaterThanOrEqual(INSTALL_AT);
    // The next start: the mark is now newer than the install, so nothing is kept twice.
    expect(await keepGymCodeFromPlay(d)).toBeNull();
    expect(kept).toEqual(['RAMS01']);
  });

  it('a mark written after this install began: no second read of the code', async () => {
    const { d, kept, store } = deps({}, INSTALL_AT + 60_000);
    expect(await keepGymCodeFromPlay(d)).toBeNull();
    expect(kept).toEqual([]);
    expect(store.get(REFERRER_DONE_KEY)).toBe(String(INSTALL_AT + 60_000));
  });

  it('Play cannot say when the install began: a saved mark counts (the old behaviour)', async () => {
    const { d, kept } = deps({ readDetails: async () => ({ referrer: 'gym=RAMS01', installBeginMs: null }) }, INSTALL_AT - 1);
    expect(await keepGymCodeFromPlay(d)).toBeNull();
    expect(kept).toEqual([]);
    const none = deps({ readDetails: async () => null }, INSTALL_AT - 1);
    expect(await keepGymCodeFromPlay(none.d)).toBeNull();
    expect(none.kept).toEqual([]);
  });

  it('a build before R-917 (no details read): a saved mark counts and Play is not asked', async () => {
    const read = vi.fn(async () => 'gym=RAMS01');
    const { d, kept } = deps({ read, readDetails: undefined }, INSTALL_AT - 1);
    expect(await keepGymCodeFromPlay(d)).toBeNull();
    expect(read).not.toHaveBeenCalled();
    expect(kept).toEqual([]);
    // With no mark it still reads once through the old call, but R-966: with no tap time the code is not trusted.
    const fresh = deps({ read, readDetails: null });
    expect(await keepGymCodeFromPlay(fresh.d)).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('first start with no mark uses the details read', async () => {
    const read = vi.fn(async () => 'gym=OLDGYM');
    const { d, kept } = deps({ read });
    expect(await keepGymCodeFromPlay(d)).toBe('RAMS01');
    expect(read).not.toHaveBeenCalled();
    expect(kept).toEqual(['RAMS01']);
  });

  it('a waiting invite link still wins after a restored mark', async () => {
    const { d, kept } = deps({ waiting: () => 'OTHER1' }, INSTALL_AT - 1);
    expect(await keepGymCodeFromPlay(d)).toBeNull();
    expect(kept).toEqual([]);
  });

  it('a slow Play is not marked, so the next start tries again', async () => {
    const slow = () => new Promise<ReferrerDetails>((r) => setTimeout(() => r({ referrer: 'gym=RAMS01', installBeginMs: INSTALL_AT }), 200));
    const { d, kept, store } = deps({ readDetails: slow, timeoutMs: 20 }, INSTALL_AT - 1);
    expect(await keepGymCodeFromPlay(d)).toBeNull();
    expect(kept).toEqual([]);
    expect(store.get(REFERRER_DONE_KEY)).toBe(String(INSTALL_AT - 1));
  });

  it('iPhone never asks Play', async () => {
    const readDetails = vi.fn(async () => ({ referrer: 'gym=RAMS01', installBeginMs: INSTALL_AT }));
    const { d } = deps({ platform: 'ios', readDetails });
    expect(await keepGymCodeFromPlay(d)).toBeNull();
    expect(readDetails).not.toHaveBeenCalled();
  });
});
