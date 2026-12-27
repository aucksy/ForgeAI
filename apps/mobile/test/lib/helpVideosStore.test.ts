/** R-1334: how the app asks for the two video links, keeps them, and when a place on a page takes them (design D1, D6). */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  meta: new Map<string, string>(),
  onState: null as ((s: string) => void) | null,
  listeners: 0,
  extra: {} as Record<string, unknown>,
  workout: { active: false, activeAfterHydrate: false, hydrates: 0, reads: 0 },
}));
vi.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: (_name: string, fn: (s: string) => void) => {
      h.onState = fn;
      h.listeners += 1;
      return { remove: () => undefined };
    },
  },
}));
vi.mock('react', () => ({ useCallback: (f: unknown) => f, useEffect: () => undefined, useState: () => [null, () => undefined] }));
vi.mock('expo-router', () => ({ useFocusEffect: () => undefined }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { get extra() { return h.extra; } } } }));
vi.mock('zustand', () => ({
  create: (init: () => object) => {
    let s = init();
    return Object.assign(() => s, { getState: () => s, setState: (p: object) => { s = { ...s, ...p }; } });
  },
}));
vi.mock('@/db', () => ({
  getMeta: async (k: string) => h.meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => { h.meta.set(k, v); },
}));
vi.mock('@/db/writeQueue', () => ({ enqueueWrite: (f: () => Promise<unknown>) => f() }));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({
  useActiveWorkout: {
    getState: () => {
      h.workout.reads += 1;
      return {
        active: h.workout.active,
        hydrate: async () => {
          h.workout.hydrates += 1;
          if (h.workout.activeAfterHydrate) h.workout.active = true;
        },
      };
    },
  },
}));

import { firstPageRow, type FirstPage, type HelpVideoLinks } from '@/lib/helpVideos';
import { applyQaVideosLink, askHelpVideos, firstPageNow, HELP_VIDEOS_KEY, loadHelpVideos, openFirstPage, openHelpVideoPlace, resetHelpVideosForTests, takeHelpVideos, useHelpVideos } from '@/lib/helpVideosStore';
import { hasHelpVideosStandIn, qaHelpVideos } from '@/lib/helpVideosStandIn';

const A: HelpVideoLinks = { join: 'https://youtu.be/joinA', workout: 'https://youtu.be/workoutA' };
const B: HelpVideoLinks = { join: 'https://youtu.be/joinB', workout: 'https://youtu.be/workoutB' };
const NONE: HelpVideoLinks = { join: '', workout: '' };
const MIN = 60_000;

const real = { fetch: globalThis.fetch, now: Date.now, setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, warn: console.warn, log: console.log };
type Call = { url: string; init: RequestInit };
let calls: Call[] = [];
let answer: (init: RequestInit) => Promise<unknown> = async () => { throw new Error('no internet'); };
let clock = 0;
let lines: string[] = [];

const json = (body: unknown, status = 200) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const links = () => useHelpVideos.getState().links;
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };
const kept = () => JSON.parse(h.meta.get(HELP_VIDEOS_KEY) ?? 'null') as unknown;

beforeEach(() => {
  resetHelpVideosForTests();
  h.meta.clear();
  h.onState = null;
  h.listeners = 0;
  h.extra = {};
  h.workout = { active: false, activeAfterHydrate: false, hydrates: 0, reads: 0 };
  calls = [];
  lines = [];
  clock = 1_800_000_000_000;
  Date.now = () => clock;
  answer = json(A);
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return answer(init);
  }) as unknown as typeof fetch;
  console.warn = (...a: unknown[]) => { lines.push(['warn', ...a].join(' ')); };
  console.log = (...a: unknown[]) => { lines.push(['log', ...a].join(' ')); };
});
afterEach(() => {
  // No log line ever holds the address or a link.
  const said = lines.join('\n');
  globalThis.fetch = real.fetch;
  Date.now = real.now;
  globalThis.setTimeout = real.setTimeout;
  globalThis.clearTimeout = real.clearTimeout;
  console.warn = real.warn;
  console.log = real.log;
  expect(said).not.toMatch(/https?:|youtu|evil\.example|mettleup\.fit/);
});

describe('the answer', () => {
  it('two good links are taken and saved, with nothing in the log', async () => {
    await askHelpVideos('welcome');
    expect(links()).toEqual(A);
    expect(kept()).toEqual(A);
    expect(lines).toEqual([]);
  });
  it('the ask has no query, no body, no cookie, and only the Accept header', async () => {
    await askHelpVideos('welcome');
    expect(calls.length).toBe(1);
    expect(calls[0].url).toBe('https://app.mettleup.fit/api/videos');
    expect(Object.keys(calls[0].init).sort()).toEqual(['credentials', 'headers', 'signal']);
    expect(calls[0].init.credentials).toBe('omit');
    expect(calls[0].init.headers).toEqual({ Accept: 'application/json' });
  });
  it('a link taken away is saved as empty, and the next run offline shows none', async () => {
    h.meta.set(HELP_VIDEOS_KEY, JSON.stringify(A));
    answer = json({ join: '', workout: A.workout });
    await askHelpVideos('welcome');
    expect(kept()).toEqual({ join: '', workout: A.workout });
    resetHelpVideosForTests();
    answer = async () => { throw new Error('no internet'); };
    await askHelpVideos('welcome');
    expect(links()).toEqual({ join: '', workout: A.workout });
  });
  it('a link that is not YouTube is dropped with a warning, and the other one stays', async () => {
    answer = json({ join: 'https://evil.example/x', workout: A.workout });
    await askHelpVideos('welcome');
    expect(links()).toEqual({ join: '', workout: A.workout });
    expect(kept()).toEqual({ join: '', workout: A.workout });
    expect(lines).toEqual(['warn [ForgeErr] help videos: a link that is not YouTube was dropped']);
  });
  const broken: [string, (init: RequestInit) => Promise<unknown>, string][] = [
    ['404', json({}, 404), '404'],
    ['500', json(A, 500), '500'],
    ['not JSON', async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token'); } }), 'not JSON'],
    ['a missing value', json({ join: A.join }), 'a value is missing'],
  ];
  it.each(broken)('%s: the kept links stay, and the fault is in the log', async (_name, a, why) => {
    h.meta.set(HELP_VIDEOS_KEY, JSON.stringify(B));
    answer = a;
    await askHelpVideos('welcome');
    expect(links()).toEqual(B);
    expect(kept()).toEqual(B);
    expect(lines).toEqual([`warn [ForgeErr] help videos: no good answer ${why}`]);
  });
  it('404 with nothing kept: no link', async () => {
    answer = json({}, 404);
    await askHelpVideos('welcome');
    expect(links()).toEqual(NONE);
    expect(h.meta.size).toBe(0);
  });
  it('no internet: the kept links stay, one quiet line', async () => {
    h.meta.set(HELP_VIDEOS_KEY, JSON.stringify(B));
    answer = async () => { throw new TypeError('Network request failed'); };
    await askHelpVideos('welcome');
    expect(links()).toEqual(B);
    expect(lines).toEqual(['log [videos] not answered; the kept links stay']);
  });
  it('a body that never ends stops after 5 seconds', async () => {
    h.meta.set(HELP_VIDEOS_KEY, JSON.stringify(B));
    const waits: { ms: number; run: () => void }[] = [];
    globalThis.setTimeout = ((run: () => void, ms: number) => { waits.push({ ms, run }); return 1; }) as unknown as typeof setTimeout;
    globalThis.clearTimeout = (() => undefined) as unknown as typeof clearTimeout;
    answer = async (init) => ({
      ok: true,
      status: 200,
      json: () => new Promise((_ok, no) => { init.signal?.addEventListener('abort', () => no(new Error('Aborted'))); }),
    });
    let done = false;
    const run = askHelpVideos('welcome').then(() => { done = true; });
    await settle();
    expect(done).toBe(false);
    expect(waits.map((w) => w.ms)).toEqual([5000]);
    waits[0].run();
    await run;
    expect(links()).toEqual(B);
    expect(lines).toEqual(['log [videos] not answered; the kept links stay']);
  });
});

describe('the kept copy', () => {
  it('is in the store before the ask ends', async () => {
    h.meta.set(HELP_VIDEOS_KEY, JSON.stringify(B));
    let end: (v: unknown) => void = () => undefined;
    answer = () => new Promise((ok) => { end = ok; });
    const run = askHelpVideos('welcome');
    await settle();
    expect(links()).toEqual(B);
    end(await json(A)());
    await run;
    expect(links()).toEqual(A);
  });
  it('broken or missing gives no link', async () => {
    h.meta.set(HELP_VIDEOS_KEY, '{oops');
    await loadHelpVideos();
    expect(links()).toEqual(NONE);
  });
  it('takeHelpVideos: a broken value changes nothing', async () => {
    expect(await takeHelpVideos(A)).toBe(true);
    expect(await takeHelpVideos({ join: 1 })).toBe(false);
    expect(links()).toEqual(A);
    expect(kept()).toEqual(A);
  });
});

describe('when it asks', () => {
  it('3 places give 1 ask', async () => {
    for (let i = 0; i < 3; i++) openHelpVideoPlace('place', () => undefined);
    await settle();
    expect(calls.length).toBe(1);
    expect(h.listeners).toBe(1);
  });
  it('none for 60 minutes after a good answer', async () => {
    const close = openHelpVideoPlace('place', () => undefined);
    await settle();
    close();
    clock += 60 * MIN - 1;
    openHelpVideoPlace('place', () => undefined)();
    const again = openHelpVideoPlace('place', () => undefined);
    await settle();
    expect(calls.length).toBe(1);
    again();
    clock += 1;
    openHelpVideoPlace('place', () => undefined);
    await settle();
    expect(calls.length).toBe(2);
  });
  it('after a failure: none at 29 seconds, one at 30 when a place gets the focus', async () => {
    answer = json({}, 500);
    await askHelpVideos('welcome');
    clock += 29_000;
    openHelpVideoPlace('place', () => undefined);
    await settle();
    expect(calls.length).toBe(1);
    clock += 1_000;
    openHelpVideoPlace('place', () => undefined);
    await settle();
    expect(calls.length).toBe(2);
  });
  it('after a failure: one at 30 seconds when the app comes back, never for the notification shade', async () => {
    answer = json({}, 500);
    openHelpVideoPlace('place', () => undefined);
    await settle();
    clock += 30_000;
    h.onState?.('inactive');
    h.onState?.('active');
    await settle();
    expect(calls.length).toBe(1);
    h.onState?.('background');
    h.onState?.('active');
    await settle();
    expect(calls.length).toBe(2);
  });
  it('none with no place in focus', async () => {
    answer = json({}, 500);
    const close = openHelpVideoPlace('place', () => undefined);
    await settle();
    close();
    clock += 30_000;
    h.onState?.('background');
    h.onState?.('active');
    await settle();
    await askHelpVideos('place');
    expect(calls.length).toBe(1);
  });
  it('none while a workout is open, also one that only hydrate finds', async () => {
    h.workout.active = true;
    openHelpVideoPlace('place', () => undefined);
    await settle();
    h.workout.active = false;
    h.workout.activeAfterHydrate = true;
    openHelpVideoPlace('place', () => undefined);
    await settle();
    expect(h.workout.hydrates).toBe(2);
    expect(calls.length).toBe(0);
  });
  it('the welcome asks without reading the workout', async () => {
    openHelpVideoPlace('welcome', () => undefined);
    await settle();
    expect(calls.length).toBe(1);
    expect(h.workout.reads).toBe(0);
  });
});

describe('a place on a page', () => {
  it('keeps the links it took, and has the new ones at its next focus', async () => {
    h.meta.set(HELP_VIDEOS_KEY, JSON.stringify(B));
    const took: HelpVideoLinks[] = [];
    const close = openHelpVideoPlace('place', (l) => { took.push(l); });
    await settle();
    expect(links()).toEqual(A);
    expect(took).toEqual([B]);
    close();
    openHelpVideoPlace('place', (l) => { took.push(l); });
    await settle();
    expect(took).toEqual([B, A]);
  });
  it('a page that was left before the kept copy was read takes nothing', async () => {
    const took: HelpVideoLinks[] = [];
    openHelpVideoPlace('place', (l) => { took.push(l); })();
    await settle();
    expect(took).toEqual([]);
    expect(calls.length).toBe(0);
  });
});

describe('the first page', () => {
  const open = (welcome = true) => {
    const seen: string[] = [firstPageRow(firstPageNow(welcome))];
    const close = openFirstPage(welcome, (p: FirstPage) => { seen.push(firstPageRow(p)); });
    return { seen, close };
  };
  it('first open, links live: the place is kept from the first draw, then the row stands in it', async () => {
    const { seen } = open();
    await settle();
    expect(seen).toEqual(['place', 'place', 'show']);
    expect(calls.length).toBe(1);
  });
  it('no link: the place stays until the page is left; the next time there is no row and no place', async () => {
    answer = json({ join: '', workout: '' });
    const { seen, close } = open();
    await settle();
    expect(seen).toEqual(['place', 'place', 'place']);
    close();
    const next = open();
    await settle();
    expect(next.seen).toEqual(['nothing', 'nothing']);
  });
  it('a failed ask keeps the place, and the come-back 30 seconds later fills it', async () => {
    answer = async () => { throw new TypeError('Network request failed'); };
    const { seen } = open();
    await settle();
    expect(seen).toEqual(['place', 'place', 'place']);
    answer = json(A);
    clock += 30_000;
    h.onState?.('background');
    h.onState?.('active');
    await settle();
    expect(seen[seen.length - 1]).toBe('show');
  });
  it('a kept link shows, and the page never changes for a new answer', async () => {
    h.meta.set(HELP_VIDEOS_KEY, JSON.stringify(B));
    answer = json({ join: '', workout: '' });
    const { seen } = open();
    await settle();
    expect(seen).toEqual(['place', 'show']);
    expect(links()).toEqual(NONE);
  });
  it('a phone that is set up already asks nothing here and keeps no place', async () => {
    const { seen } = open(false);
    await settle();
    expect(seen[seen.length - 1]).toBe('nothing');
    expect(calls.length).toBe(0);
  });
  it('a test build: nothing, then the link of qa-videos on the welcome shows at the next draw', async () => {
    expect(applyQaVideosLink('mettleup://qa-videos?join=1&workout=1')).toBe(false);
    h.extra = { qaStandIns: ['helpVideos'] };
    const first = open();
    await settle();
    expect(first.seen).toEqual(['nothing', 'nothing']);
    expect(applyQaVideosLink('mettleup://qa-google?answer=ok')).toBe(false);
    expect(applyQaVideosLink('mettleup://qa-videos?join=1&workout=0')).toBe(true);
    await settle();
    expect(first.seen).toEqual(['nothing', 'nothing']);
    first.close();
    expect(open().seen).toEqual(['show']);
    expect(kept()).toEqual({ join: 'https://youtu.be/qaJoinVideo', workout: '' });
  });
});

describe('test builds', () => {
  it('with helpVideos in qaStandIns nothing is asked, and the kept links still show', async () => {
    h.extra = { qaStandIns: ['gymNote', 'helpVideos'] };
    h.meta.set(HELP_VIDEOS_KEY, JSON.stringify(B));
    const took: HelpVideoLinks[] = [];
    await askHelpVideos('welcome');
    openHelpVideoPlace('place', (l) => { took.push(l); });
    await settle();
    expect(hasHelpVideosStandIn()).toBe(true);
    expect(calls.length).toBe(0);
    expect(took).toEqual([B]);
  });
  it('a store build has no stand-in', () => {
    expect(hasHelpVideosStandIn()).toBe(false);
    h.extra = { qaStandIns: ['gymNote'] };
    expect(hasHelpVideosStandIn()).toBe(false);
  });
  it('the made-up links: one for each value 1', async () => {
    expect(qaHelpVideos({ join: '1', workout: '1' })).toEqual({ join: 'https://youtu.be/qaJoinVideo', workout: 'https://youtu.be/qaWorkoutVid' });
    expect(qaHelpVideos({ join: '0', workout: '1' })).toEqual({ join: '', workout: 'https://youtu.be/qaWorkoutVid' });
    expect(qaHelpVideos({})).toEqual(NONE);
    expect(await takeHelpVideos(qaHelpVideos({ join: '1', workout: '1' }))).toBe(true);
    expect(links().join).toBe('https://youtu.be/qaJoinVideo');
  });
  it('each workflow that makes a test build has the stand-in, and app.json has none', () => {
    const root = resolve(__dirname, '../../../..');
    for (const f of ['qa-device.yml', 'ios.yml', 'qa-conditions.yml', 'qa-journeys.yml']) {
      const yml = readFileSync(resolve(root, '.github/workflows', f), 'utf8');
      expect(/\['qaStandIns'\] = \[([^\]]*)\]/.exec(yml)?.[1] ?? '', f).toMatch(/, 'helpVideos'$/);
    }
    expect(readFileSync(resolve(root, 'apps/mobile/app.json'), 'utf8')).not.toContain('qaStandIns');
  });
});
