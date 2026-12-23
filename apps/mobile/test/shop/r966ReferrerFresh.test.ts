/**
 * R-966 (F358, F361; owner's test 10 Dec 2026, v0.82.0): a fresh install on his parents' phones opened straight on
 * "Join Crispy Curves / Gym code 3A9DE2". Play hands an install the referrer of the LAST gym link the phone followed,
 * also weeks later and after "clear data". The gym code is now trusted only when the link was tapped shortly before
 * join-one-journey A2: the mark has a new name (REFERRER_DONE_KEY), and `keep` says if the phone saved the code.
 * THIS install (within 7 days) and the app opens within 7 days of the install; otherwise the normal welcome shows.
 */
import { describe, expect, it } from 'vitest';

import {
  keepGymCodeFromPlay,
  qaReferrerFromUrl,
  REFERRER_DONE_KEY,
  referrerFresh,
  type ReferrerDeps,
  type ReferrerDetails,
} from '@/shop/installReferrer';

const H = 3_600_000;
const D = 24 * H;
const NOW = 1_765_400_000_000;

function details(over: Partial<ReferrerDetails> = {}): ReferrerDetails {
  return {
    referrer: 'utm_source=poster&gym=3a9de2',
    installBeginMs: NOW - 10 * 60_000,
    clickMs: NOW - 20 * 60_000,
    installBeginServerMs: null,
    clickServerMs: null,
    ...over,
  };
}

function deps(got: ReferrerDetails | null, mark?: number) {
  const store = new Map<string, string>();
  if (mark != null) store.set(REFERRER_DONE_KEY, String(mark));
  const kept: string[] = [];
  const d: ReferrerDeps = {
    platform: 'android',
    read: null,
    readDetails: async () => got,
    getItem: async (k) => store.get(k) ?? null,
    setItem: async (k, v) => void store.set(k, v),
    waiting: () => null,
    keep: (c) => {
      kept.push(c);
      return true;
    },
    wait: async () => undefined,
    now: () => NOW,
  };
  return { d, store, kept };
}

describe('R-966 referrerFresh: is Play gym code from a tap just before this install?', () => {
  it('tapped 20 minutes before the install, opened now: fresh', () => {
    expect(referrerFresh(details(), NOW)).toBe(true);
  });
  it('tapped 3 days before the install (Play waited for Wi-Fi): still fresh', () => {
    expect(referrerFresh(details({ clickMs: NOW - 3 * D }), NOW)).toBe(true);
  });
  it('F358: tapped weeks before this install (an old gym link): stale', () => {
    expect(referrerFresh(details({ clickMs: NOW - 30 * D }), NOW)).toBe(false);
    expect(referrerFresh(details({ clickMs: NOW - 8 * D }), NOW)).toBe(false);
  });
  it('Play gives no tap time: not trusted', () => {
    expect(referrerFresh(details({ clickMs: null }), NOW)).toBe(false);
    expect(referrerFresh(details({ installBeginMs: null }), NOW)).toBe(false);
  });
  it('"clear data" on an install from 10 days ago: stale (the phone clock against the phone install time)', () => {
    expect(referrerFresh(details({ installBeginMs: NOW - 10 * D, clickMs: NOW - 10 * D - H }), NOW)).toBe(false);
  });
  it('the server pair decides the tap-to-install gap when Play gives both', () => {
    // The phone clock is a month off; the server says 1 hour.
    const skewed = details({ clickMs: NOW - 40 * D, installBeginServerMs: NOW + 5 * D, clickServerMs: NOW + 5 * D - H });
    expect(referrerFresh(skewed, NOW)).toBe(true);
    const staleServer = details({ installBeginServerMs: NOW, clickServerMs: NOW - 20 * D });
    expect(referrerFresh(staleServer, NOW)).toBe(false);
  });
  it('a tap AFTER the install began is not this install (a few minutes of clock slack allowed)', () => {
    expect(referrerFresh(details({ clickMs: NOW - 10 * 60_000 + 2 * 60_000 }), NOW)).toBe(true);
    expect(referrerFresh(details({ clickMs: NOW + 2 * H }), NOW)).toBe(false);
  });
});

describe('R-966 keepGymCodeFromPlay keeps only a fresh code', () => {
  it('fresh: the gym join screen opens (code kept), read mark written', async () => {
    const { d, kept, store } = deps(details());
    expect(await keepGymCodeFromPlay(d)).toBe('3A9DE2');
    expect(kept).toEqual(['3A9DE2']);
    expect(store.has(REFERRER_DONE_KEY)).toBe(true);
  });
  it('F358 stale: nothing kept, the normal welcome shows; still read once per install', async () => {
    const read = { n: 0 };
    const { d, kept, store } = deps(details({ clickMs: NOW - 30 * D }));
    const inner = d.readDetails!;
    d.readDetails = async () => {
      read.n += 1;
      return inner();
    };
    expect(await keepGymCodeFromPlay(d)).toBeNull();
    expect(kept).toEqual([]);
    expect(store.has(REFERRER_DONE_KEY)).toBe(true);
    expect(await keepGymCodeFromPlay(d)).toBeNull();
    expect(kept).toEqual([]);
  });
  it('F324 still works: a reinstall from a fresh poster scan with a mark restored from an old install', async () => {
    const { d, kept } = deps(details(), NOW - 40 * D);
    expect(await keepGymCodeFromPlay(d)).toBe('3A9DE2');
    expect(kept).toEqual(['3A9DE2']);
  });
  it('a native side with no times (older build, read only): not trusted', async () => {
    const { d, kept } = deps(null);
    d.readDetails = undefined;
    d.read = async () => 'gym=3A9DE2';
    expect(await keepGymCodeFromPlay(d)).toBeNull();
    expect(kept).toEqual([]);
  });
});

describe('R-966 QA stand-in for Play (emulator has no Play install)', () => {
  it('reads mettleup://qa-referrer only in a QA build', () => {
    const url = 'mettleup://qa-referrer?gym=QAGYM1&clickAgoH=200&installAgoH=0';
    const got = qaReferrerFromUrl(url, NOW, true);
    expect(got?.referrer).toBe('gym=QAGYM1');
    expect(got?.clickMs).toBe(NOW - 200 * H);
    expect(got?.installBeginMs).toBe(NOW);
    expect(referrerFresh(got!, NOW)).toBe(false);
    expect(referrerFresh(qaReferrerFromUrl('mettleup://qa-referrer?gym=QAGYM1&clickAgoH=1&installAgoH=0', NOW, true)!, NOW)).toBe(true);
  });
  it('a store build ignores the QA link', () => {
    expect(qaReferrerFromUrl('mettleup://qa-referrer?gym=QAGYM1&clickAgoH=1&installAgoH=0', NOW, false)).toBeNull();
  });
  it('other links are not QA referrers', () => {
    expect(qaReferrerFromUrl('mettleup://j/QAGYM1', NOW, true)).toBeNull();
    expect(qaReferrerFromUrl(null, NOW, true)).toBeNull();
  });
});
