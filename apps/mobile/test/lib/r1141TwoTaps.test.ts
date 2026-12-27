/**
 * R-1141 (B-27): two quick taps on a button do one thing: one share list, one file list, one copy, one payment.
 *
 * The two helpers are run for real (fake timers). Each button is checked in its source to use them; the real double taps
 * are in the phone flows (uat-rel-r1060-door, uat-f420-save-routine, phase3-e, uat-rel-r436-a-memory).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { holdAtLeast, runGuarded } from '@/lib/guardedAction';
import { SHARE_CAP_MS, SHARE_GAP_MS, shareOnce } from '@/lib/shareOnce';

const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
/** Work that the test ends itself. */
const later = <T>() => {
  let done: (v: T) => void = () => undefined;
  const work = new Promise<T>((r) => {
    done = r;
  });
  return { work, done: (v: T) => done(v) };
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(async () => {
  // shareOnce keeps its guard in memory: the next case starts with it free.
  await pass(SHARE_CAP_MS);
  vi.useRealTimers();
});

describe('shareOnce: one share list for two quick taps', () => {
  it('two taps at once open one list; the second tap is ignored', async () => {
    const open = vi.fn(async () => undefined);
    const first = shareOnce(open);
    const second = shareOnce(open);
    expect(await second).toBe(false);
    expect(await first).toBe(true);
    expect(open).toHaveBeenCalledTimes(1);
  });
  it('a list that answers at once (Android): held for 1 second from the tap, then the member can share again', async () => {
    const open = vi.fn(async () => undefined);
    expect(await shareOnce(open)).toBe(true);
    await pass(SHARE_GAP_MS - 1);
    expect(await shareOnce(open)).toBe(false);
    await pass(2);
    expect(await shareOnce(open)).toBe(true);
    expect(open).toHaveBeenCalledTimes(2);
  });
  it('a list that stays open 3 seconds: free as soon as it closes', async () => {
    const list = later<void>();
    const first = shareOnce(() => list.work);
    await pass(3000);
    expect(await shareOnce(async () => undefined)).toBe(false);
    list.done();
    expect(await first).toBe(true);
    await pass(0);
    expect(await shareOnce(async () => undefined)).toBe(true);
  });
  it('a list that never answers: free after 10 seconds, never stuck', async () => {
    void shareOnce(() => new Promise(() => undefined));
    await pass(SHARE_CAP_MS - 1);
    expect(await shareOnce(async () => undefined)).toBe(false);
    await pass(1);
    expect(await shareOnce(async () => undefined)).toBe(true);
  });
  it('an old list that closes late does not free a newer one', async () => {
    const old = later<void>();
    const first = shareOnce(() => old.work);
    await pass(SHARE_CAP_MS);
    void shareOnce(() => new Promise(() => undefined));
    old.done();
    expect(await first).toBe(true);
    await pass(SHARE_GAP_MS + 1);
    expect(await shareOnce(async () => undefined)).toBe(false);
  });
  it('a list that cannot open: the error goes to the button, and 1 second later the tap works again', async () => {
    const problem = new Error('no share list');
    let caught: unknown = null;
    await shareOnce(() => Promise.reject(problem)).catch((e: unknown) => {
      caught = e;
    });
    expect(caught).toBe(problem);
    expect(await shareOnce(async () => undefined)).toBe(false);
    await pass(SHARE_GAP_MS + 1);
    expect(await shareOnce(async () => undefined)).toBe(true);
  });
});

describe('holdAtLeast: a fast save does not free its button while the menu still slides away', () => {
  /** What the promise did so far. */
  const watch = (p: Promise<unknown>): { ended: string } => {
    const seen = { ended: 'no' };
    p.then(
      () => (seen.ended = 'done'),
      () => (seen.ended = 'failed'),
    );
    return seen;
  };
  it('fast work ends at the hold, with its own answer', async () => {
    const p = holdAtLeast(700, Promise.resolve('copy'));
    const seen = watch(p);
    await pass(699);
    expect(seen.ended).toBe('no');
    await pass(1);
    expect(seen.ended).toBe('done');
    expect(await p).toBe('copy');
  });
  it('slow work ends with the work', async () => {
    const work = later<void>();
    const seen = watch(holdAtLeast(700, work.work));
    await pass(5000);
    expect(seen.ended).toBe('no');
    work.done();
    await pass(0);
    expect(seen.ended).toBe('done');
  });
  it('a failure ends at once, so the member can try again', async () => {
    const seen = watch(holdAtLeast(700, Promise.reject(new Error('disk full'))));
    await pass(0);
    expect(seen.ended).toBe('failed');
  });
  it('with the guard: a second tap at 100 ms does nothing, a tap after the hold works', async () => {
    const guard = { current: false };
    const save = vi.fn(async () => undefined);
    const tap = () => runGuarded(guard, () => holdAtLeast(700, save()), () => undefined);
    const first = tap();
    await pass(100);
    expect(await tap()).toBe('busy');
    expect(save).toHaveBeenCalledTimes(1);
    await pass(600);
    expect(await first).toBe('ok');
    void tap();
    expect(save).toHaveBeenCalledTimes(2);
  });
});

describe('each button uses them', () => {
  const read = (rel: string): string => readFileSync(join(__dirname, '..', '..', 'src', rel), 'utf8').replace(/\r\n/g, '\n');
  const count = (text: string, re: RegExp): number => (text.match(re) ?? []).length;
  const OPENS = /\b(Share\.share|Sharing\.shareAsync)\(/g;
  const OPENS_ONCE = /\bshareOnce\(\(\) => (Share\.share|Sharing\.shareAsync)\(/g;

  it.each([
    ['shop/ShopScreen.tsx', 1],
    ['app/find-gym.tsx', 1],
    ['shop/BringFriendCard.tsx', 1],
    ['tracker/services/shareText.ts', 1],
    ['tracker/services/photoSave.ts', 1],
    ['tracker/services/routineShare.ts', 2],
  ])('%s opens the share list only through shareOnce', (file, lists) => {
    const src = read(file);
    expect(count(src, OPENS_ONCE)).toBe(lists);
    expect(count(src, OPENS)).toBe(lists);
  });
  it.each([['onboarding/services/saveDataFile.ts'], ['tracker/components/ShareSheet.tsx']])('negative: %s keeps its own way (design D2a)', (file) => {
    const src = read(file);
    expect(count(src, OPENS)).toBeGreaterThan(0);
    expect(src).not.toContain('shareOnce');
  });
  it.each([['tracker/components/WorkoutRoutines.tsx'], ['app/routines/[id].tsx'], ['tracker/lib/useWorkoutActions.ts'], ['shop/PlanRequestPanel.tsx']])(
    '%s holds its button for a moment after a fast save',
    (file) => {
      expect(read(file)).toContain('holdAtLeast(');
    },
  );
  it('"Import a routine file" opens one file list', () => {
    expect(read('app/programs/index.tsx')).toContain('runGuarded(importing');
  });
  it.each([['app/session/[id].tsx'], ['tracker/components/profile/FeedMenu.tsx']])('%s: the folder tap takes the guard at once, not after the slide', (file) => {
    const src = read(file);
    const from = src.indexOf('title="Where should the routine go?"');
    expect(from).toBeGreaterThan(0);
    const sheet = src.slice(from, src.indexOf('/>', from));
    expect(sheet).toContain('onSaveRoutine(');
    expect(sheet).toContain('folderId, choices, SLIDE_MS)');
    expect(sheet).not.toContain('setTimeout(');
  });
  it('the workout page passes the wait on', () => {
    expect(read('app/session/[id].tsx')).toContain('actions.onSaveRoutine(data, folderId, choices, waitMs)');
  });
  it('a renewal: paying and taking back share one guard, made before the page can return nothing', () => {
    const src = read('shop/PlanRequestPanel.tsx');
    // R-1287: the first way out is the grey place while the gym has not answered.
    const early = src.indexOf('if (!answer) return');
    expect(early).toBeGreaterThan(0);
    for (const hook of ['const payTap = useRef(false);', 'const [asking, setAsking] =']) {
      expect(src.indexOf(hook)).toBeGreaterThan(0);
      expect(src.indexOf(hook)).toBeLessThan(early);
    }
    expect(count(src, /runGuarded\(\s*payTap/g)).toBe(2);
    // The three pay buttons and "Take back my request".
    expect(count(src, /disabled=\{asking !== null\}/g)).toBe(4);
  });
});
