/**
 * F153, F241 Gym feed, task 2.9b: the page "Ranking" with the real store and a pretend server: which question goes out and when
 * (design D2.3), and that the row in Feed, the own row and "You: 14th" say the same place. Serves "both lists", "the own place
 * agrees with the list", "own place under the ten", "tap on a row", "member with pounds", "ranking without internet", "gym
 * without the ranking pack", "closed for this member", "the own number goes up at once".
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Ask = Record<string, unknown>;
const h = vi.hoisted(() => ({
  calls: [] as { fn: string; ask: Record<string, unknown> }[],
  net: 'on' as 'on' | 'offline' | 'slow',
  feed: (_ask: Record<string, unknown>): Record<string, unknown> => ({}),
  ranking: (_ask: Record<string, unknown>): Record<string, unknown> => ({}),
  own: { w: 6, kg: 18_400 },
  units: 'metric',
}));
vi.mock('react-native', async () => (await import('../helpers/feedParts')).feedPhonePart());
vi.mock('expo-image', async () => (await import('../helpers/feedParts')).feedPhonePart());
vi.mock('expo-router', async () => (await import('../helpers/feedParts')).feedPhonePart());
vi.mock('expo-file-system/legacy', async () => (await import('../helpers/feedParts')).feedPhonePart());
vi.mock('@react-native-async-storage/async-storage', async () => (await import('../helpers/feedParts')).feedPhonePart());
vi.mock('@/shop/gymApi', () => ({
  GYM_READ_MS: 1,
  GYM_WRITE_MS: 1,
  gymCall: async (fn: string, args: Record<string, unknown>) => {
    const ask = args.p_ask as Record<string, unknown>;
    h.calls.push({ fn, ask });
    if (h.net === 'offline') return { ok: false, error: { kind: 'offline' } };
    if (h.net === 'slow') return { ok: false, error: { kind: 'timeout' } };
    return { ok: true, data: await (fn === 'member_ranking' ? h.ranking(ask) : h.feed(ask)) };
  },
}));
// The packs of a gym, as when their switch is on (PLAN_GATE_ON).
vi.mock('@forgeai/theme', async (real) => {
  const m = await real<typeof import('@forgeai/theme')>();
  return { ...m, hasFeature: (g: never, f: never) => m.hasFeature(g, f, true) };
});
vi.mock('@/shop/gymJob', async () => ({ beginGymJob: () => async () => undefined, GymJobStopped: (await import('@/shop/gymJobStopped')).GymJobStopped }));
vi.mock('@/shop/GymOnly', () => ({ GymOnly: (p: { children: unknown }) => p.children }));
vi.mock('@/shop/ShopParts', () => ({ leave: () => undefined }));
vi.mock('@/shop/feed/rankingOwn', () => ({ readOwnNumbers: async () => ({ ...h.own }) }));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => false }));
vi.mock('@/shop/feed/FeedSheets', () => ({ useFeedSheets: () => ({ likers: () => undefined, menu: () => undefined, menuPerson: () => undefined, node: null }) }));
vi.mock('@/shop/feed/FeedProfile', () => ({ FeedProfile: () => null }));
vi.mock('@/shop/feed/FeedWorkout', () => ({ FeedWorkout: () => null }));
vi.mock('@/tracker/components/profile/FeedCard', () => ({ TopButton: () => null }));
vi.mock('@/tracker/db/exerciseInfo', () => ({ getExerciseIdsByCatalogKey: async () => new Map() }));
vi.mock('@/tracker/store/trackerPrefsStore', () => ({ useTrackerPrefs: (f: (s: object) => unknown) => f({ bodyFigure: 'male' }) }));
vi.mock('@/lib/useUnits', () => ({ useUnits: () => h.units }));
vi.mock('@/lib/haptics', () => ({ tap: () => undefined }));
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
vi.mock('@/components/ui/PageFill', () => ({ usePageFill: () => ({ onScroll: () => undefined, scrollEventThrottle: 16 }) }));
vi.mock('@/components/ui/InlineError', async () => (await import('../helpers/feedParts')).inlineError);
vi.mock('@/components/settings/SettingRow', async () => (await import('../helpers/feedParts')).settingRows);
vi.mock('@/components/settings/SettingsPage', () => ({ SettingsPage: (p: { children: unknown }) => p.children }));
vi.mock('@/tracker/components/BodyMap', () => ({ BodyMap: () => null }));
vi.mock('@/tracker/components/ExerciseThumb', () => ({ ExerciseThumb: () => null }));
vi.mock('@/tracker/components/TrackerGlyph', () => ({ Glyph: () => null }));
vi.mock('@/tracker/components/TrackerSheet', () => ({ TrackerSheet: () => null, SheetRow: () => null }));
vi.mock('@/components/WholeWordsText', () => ({ WholeWordsText: 'Text', useWholeWordsRow: () => ({ factor: 1, onWordSplit: () => undefined }) }));
vi.mock('@/components/ui', async () => (await import('../helpers/feedParts')).feedKit());

import { showFeed } from '@/shop/feed/feedLive';
import { FeedRankingPage } from '@/shop/feed/FeedPages';
import { forgetFeed, FEED_STORAGE_KEY, useFeedStore } from '@/shop/feed/feedStore';
import { FeedTab } from '@/shop/feed/FeedTab';
import { useGymShop } from '@/shop/gymStore';
import { setTermsPaused, setUnder18Hold } from '@/shop/termsReask';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { draw, phone, type Drawn } from '../helpers/draw';
import { went } from '../helpers/feedParts';

const NOW = Date.parse('2026-12-28T18:40:00+05:30');
const MIN = 60_000;
const ME = 7;
const S = () => useFeedStore.getState();
let gymNo = 0;
/** The gym mates and their workouts and kg; the server puts the reader among them with the own numbers of the question. */
let mates: [person: number, name: string, w: number, kg: number][] = [];
function lists(ask: Ask): { workouts: object; kg: object; pair: [number, number] | null } {
  const own = ask.own as { w: number; kg: number } | undefined;
  const all = [...mates.map(([p, , w, kg]) => ({ p, w, kg })), ...(own ? [{ p: ME, ...own }] : [])];
  const of = (by: 'w' | 'kg') => {
    const rows = all.filter((x) => x[by] > 0).sort((a, b) => b[by] - a[by]).map((x, i) => [i + 1, x.p, x[by]] as const);
    const me = rows.find((r) => r[1] === ME);
    return { top: rows.slice(0, 10), me: me ? [me[0], me[2]] : null, of: rows.length };
  };
  const [workouts, kg] = [of('w'), of('kg')];
  return { workouts, kg, pair: workouts.me ? [workouts.me[0]!, workouts.of] : null };
}
const people = () => [...mates.map(([p, name]) => [p, name, null, null]), [ME, 'Arjun M.', null, null]];
const shared = () => ({ state: 'on', now: '2026-12-28T13:10:00Z', gym: 'Iron House', count: mates.length + 1, people: people(), photos: [], morePhotos: false });
const asks = (fn: string) => h.calls.filter((c) => c.fn === fn).map((c) => c.ask);
const rankings = () => asks('member_ranking');

let open: Drawn | null = null;
async function show(what: 'page' | 'feed'): Promise<Drawn> {
  await close();
  open = draw(what === 'page' ? createElement(FeedRankingPage) : createElement(FeedTab, { frame: { head: createElement('View' as never), tabs: null }, pulling: false, onPull: () => undefined }));
  for (let i = 0; i < 3; i += 1) await open.settle();
  return open;
}
async function close(): Promise<void> {
  open?.unmount();
  open = null;
  await vi.advanceTimersByTimeAsync(0);
}
const later = async (ms: number): Promise<void> => { await vi.advanceTimersByTimeAsync(ms); await open?.settle(); };
const text = (p: Drawn): string => p.words().join('|').replace(/\u00a0/g, ' ');

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: NOW });
  phone.reset();
  went.length = 0;
  gymNo += 1;
  mates = [[2, 'Asha R.', 9, 9000], [3, 'Rahul S.', 5, 30_000], [4, 'Neha K.', 2, 4000]];
  Object.assign(h, {
    calls: [], net: 'on', own: { w: 6, kg: 18_400 }, units: 'metric',
    feed: (a: Ask) => ({ ...shared(), me: { person: ME, name: 'Arjun M.' }, branches: 1, list: [], posts: [], more: false, notice: [], rank: lists(a).pair }),
    ranking: (a: Ask) => ({ ...shared(), person: ME, workouts: lists(a).workouts, kg: lists(a).kg }),
  });
  setUnder18Hold(false);
  setTermsPaused(false);
  await forgetFeed();
  useGymShop.setState({ link: { memberKey: `k${gymNo}`, memberId: 'm1', gymId: `g${gymNo}`, gymName: 'Iron House', joinCode: 'ABC123', name: 'Arjun', brand: null } as never });
  await showFeed();
  useFeedStore.setState({ on: true });
});
afterEach(async () => {
  await close();
  vi.useRealTimers();
});

describe('when the ranking asks the server', () => {
  it('Feed open: no call of its own for the row; page open, back, open inside 5 minutes = one call; after 5 minutes one more', async () => {
    const feed = await show('feed');
    expect(text(feed)).toContain('Ranking: you are 2nd of 4');
    expect(rankings()).toHaveLength(0);
    await show('page');
    expect(rankings()).toEqual([{ faces: [], own: { w: 6, kg: 18_400 } }]);
    await show('feed');
    await later(4 * MIN);
    await show('page');
    expect(rankings()).toHaveLength(1);
    expect(asks('member_feed')).toHaveLength(1);
    await close();
    await later(2 * MIN);
    await show('page');
    expect(rankings()).toHaveLength(2);
  });

  it('after a save the own number is new: one more call, and the own number and place go up at once', async () => {
    await show('feed');
    expect(text(await show('page'))).toMatch(/2nd\|AM\|You\|6/);
    h.own = { w: 10, kg: 24_000 };
    const p = await show('page');
    expect(rankings()).toHaveLength(2);
    expect(rankings()[1]!.own).toEqual({ w: 10, kg: 24_000 });
    expect(text(p)).toMatch(/1st\|AM\|You\|10/);
  });

  it('a pull always asks; the app comes back to the front: the rule of 5 minutes', async () => {
    await show('feed');
    const p = await show('page');
    await p.tap('pull');
    expect(rankings()).toHaveLength(2);
    phone.front('active');
    await p.settle();
    expect(rankings()).toHaveLength(2);
    await later(6 * MIN);
    phone.front('active');
    await p.settle();
    expect(rankings()).toHaveLength(3);
  });

  it('photos are missing: the same question at most 3 times more, and the lists stay', async () => {
    h.ranking = (a) => ({ ...shared(), person: ME, workouts: lists(a).workouts, kg: lists(a).kg, photos: [[2, rankings().length, '/9j/AAAA']], people: [[2, 'Asha R.', null, 1]], morePhotos: true });
    await show('feed');
    const p = await show('page');
    await later(0);
    expect(rankings()).toHaveLength(4);
    expect(rankings()[1]!.faces).toEqual([[2, 1]]);
    expect(text(p)).toContain('Asha R.');
  });

  it('the own numbers never go while the terms wait, and nobody is told "you are not in the list"', async () => {
    await show('feed');
    setTermsPaused(true);
    await close();
    await later(6 * MIN);
    const p = await show('page');
    expect(rankings()).toEqual([{ faces: [] }]);
    expect(text(p)).toContain('Asha R.');
    expect(text(p)).not.toMatch(/You|workouts? to get/);
    expect(text(await show('feed'))).toMatch(/(^|\|)Ranking(\||$)/);
  });

  it('the lists stand only in the memory of this run', async () => {
    await show('feed');
    await show('page');
    expect(S().ranking).not.toBeNull();
    expect(await AsyncStorage.getItem(FEED_STORAGE_KEY)).not.toMatch(/"ranking"|"workouts"/);
  });
});

describe('the same place everywhere', () => {
  const place = (s: string): string | undefined => /Ranking: you are (\S+)/.exec(s)?.[1];

  it('the list knows a newer place than the row: the row takes it, without a call', async () => {
    expect(place(text(await show('feed')))).toBe('2nd');
    mates.push([5, 'Kabir D.', 8, 100]);
    expect(text(await show('page'))).toMatch(/3rd\|AM\|You\|6/);
    expect(place(text(await show('feed')))).toBe('3rd');
    expect(asks('member_feed')).toHaveLength(1);
  });

  it('the row knows a newer place than the list: the page asks again and never shows the old place', async () => {
    await show('feed');
    await show('page');
    mates.push([5, 'Kabir D.', 8, 100]);
    const feed = await show('feed');
    await feed.tap('pull');
    expect(place(text(feed))).toBe('3rd');
    let end: (() => void) | undefined;
    const answer = h.ranking;
    h.ranking = (a) => new Promise((r) => { end = () => r(answer(a)); }) as never;
    const p = await show('page');
    expect(p.has('skeleton')).toBe(true);
    expect(text(p)).not.toContain('2nd');
    end!();
    await p.settle();
    expect(text(p)).toMatch(/3rd\|AM\|You\|6/);
    expect(rankings()).toHaveLength(2);
  });

  it('place 14: ten rows, "You: 14th" under them, and the row says 14th', async () => {
    mates = Array.from({ length: 14 }, (_, i) => [20 + i, `Mate ${i + 1}.`, i < 13 ? 30 - i : 1, 100 + i]);
    expect(place(text(await show('feed')))).toBe('14th');
    const p = await show('page');
    expect(text(p)).toContain('Mate 10.');
    expect(text(p)).not.toContain('Mate 11.');
    expect(text(p)).toContain('You: 14th · 6 workouts');
  });
});

describe('what the page shows', () => {
  it('both lists, how many share, the three times; a tap opens the person, the own row the own Profile', async () => {
    await show('feed');
    const p = await show('page');
    expect(text(p)).toContain('4 people at Iron House share their workouts.');
    expect(text(p)).toContain('Gym mates see new workouts at 10:00 am, 3:00 pm and 10:00 pm.');
    await p.tap('1st, Asha R., 9 workouts');
    await p.tap('2nd, You, 6 workouts');
    expect(went).toEqual(['/shop/feed/person/2', '/profile']);
    await p.tap('Kg lifted');
    expect(text(p)).toMatch(/1st\|RS\|Rahul S\.\|30,000/);
    expect(text(p)).toMatch(/2nd\|AM\|You\|18,400/);
  });

  it('pounds: "Lb lifted" and the numbers in pounds; the question stays in kg', async () => {
    h.units = 'imperial';
    await show('feed');
    const p = await show('page');
    await p.tap('Lb lifted');
    expect(text(p)).toContain('40,565');
    expect(rankings()[0]!.own).toEqual({ w: 6, kg: 18_400 });
  });

  it('no internet: the newest lists of this run with their time; without them "You need internet" and "Try again"', async () => {
    await show('feed');
    h.net = 'offline';
    const p = await show('page');
    expect(text(p)).toContain('You need internet to see the ranking.');
    h.net = 'on';
    await p.tap('Try again');
    expect(text(p)).toContain('Asha R.');
    h.net = 'offline';
    await close();
    await later(6 * MIN);
    const kept = await show('page');
    expect(text(kept)).toMatch(/No internet\. As of 28 Dec, .*Asha R\./);
  });

  it('a fault: its words and "Try again"; lists on the screen stay', async () => {
    await show('feed');
    h.net = 'slow';
    const p = await show('page');
    expect(text(p)).toContain("Couldn't load the ranking.");
    h.net = 'on';
    await p.tap('Try again');
    expect(text(p)).toContain('Asha R.');
    h.net = 'slow';
    await p.tap('pull');
    expect(text(p)).toMatch(/Couldn't load the ranking\.\|Try again.*Asha R\./);
    h.net = 'on';
    await p.tap('ranking-again');
    expect(text(p)).not.toContain("Couldn't load");
  });

  it('a gym without the ranking pack: no row and no call; an old link opens the Gym tab', async () => {
    useGymShop.setState((s) => ({ link: { ...s.link, plan: 'starter' } as never }));
    expect(text(await show('feed'))).not.toContain('Ranking');
    const p = await show('page');
    expect(p.has('redirect:/shop')).toBe(true);
    expect(rankings()).toHaveLength(0);
  });

  it('an old link while Feed is closed or switched off: its words with the own numbers, nobody else, no question for the lists', async () => {
    useFeedStore.setState({ on: null });
    h.feed = () => ({ state: 'ended', gym: 'Iron House' });
    const p = await show('page');
    expect(text(p)).toContain('Your plan ended');
    expect(text(p)).toContain('Your past 30 days: 6 workouts, 18,400 kg.');
    h.feed = () => ({ state: 'off', gym: 'Iron House', count: 12, name: 'Arjun M.' });
    await p.tap('pull');
    expect(text(p)).toContain('12 people at Iron House share their workouts.');
    expect(text(p)).not.toMatch(/Asha|2nd/);
    expect(rankings()).toHaveLength(0);
  });

  it('switched off on another phone meanwhile: the page says so and the lists are gone from this phone', async () => {
    await show('feed');
    const p = await show('page');
    h.ranking = () => ({ state: 'off', gym: 'Iron House', count: 3, name: 'Arjun M.' });
    await p.tap('pull');
    expect(text(p)).toContain('3 people at Iron House share their workouts.');
    expect(text(p)).not.toContain('Asha R.');
    expect([S().ranking, S().on]).toEqual([null, false]);
  });
});
