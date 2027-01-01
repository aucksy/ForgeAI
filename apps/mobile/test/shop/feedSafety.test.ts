/**
 * F153 Gym feed, task 2.12: report, block, unblock and the profile, with the real pages, the real store and a pretend server.
 * Serves "report a post", "report a person", "report without internet", "contact", "block", "take a block back", "gym mate
 * stopped sharing", "profile without internet", "tap on a name or picture in a post", "tap in the list of likes", "no workouts
 * yet" and "what never shows".
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Raw = Record<string, unknown>;
const h = vi.hoisted(() => ({
  calls: [] as { fn: string; args: Record<string, unknown> }[],
  net: 'on' as 'on' | 'offline' | 'slow',
  params: {} as { id?: string },
  answers: {} as Record<string, ((args: Record<string, unknown>) => unknown) | undefined>,
}));
async function phonePart(): Promise<Raw> {
  const { createElement: el } = await import('react');
  type List = { data: unknown[]; keyExtractor: (x: unknown) => string; renderItem: (x: { item: unknown }) => unknown; ListHeaderComponent?: unknown };
  return (await import('../helpers/feedParts')).feedPhonePart({
    useLocalSearchParams: () => h.params,
    // With what stands over the list: the head of a profile.
    FlatList: (p: List) => el('View', null, p.ListHeaderComponent as never, ...p.data.map((d) => el('View', { key: p.keyExtractor(d) } as object, p.renderItem({ item: d }) as never))),
  });
}
vi.mock('react-native', () => phonePart());
vi.mock('expo-image', () => phonePart());
vi.mock('expo-router', () => phonePart());
vi.mock('expo-file-system/legacy', () => phonePart());
vi.mock('@react-native-async-storage/async-storage', () => phonePart());
vi.mock('@/shop/gymApi', () => ({
  GYM_READ_MS: 1,
  GYM_WRITE_MS: 1,
  gymCall: async (fn: string, args: Record<string, unknown>) => {
    h.calls.push({ fn, args });
    const a = h.answers[fn];
    const net = h.net;
    const data = a && net === 'on' ? await a(args) : null;
    if (net !== 'on') return { ok: false, error: { kind: net === 'slow' ? 'timeout' : 'offline' } };
    return typeof data === 'string' ? { ok: false, error: { kind: 'other' }, message: data } : { ok: true, data };
  },
}));
vi.mock('@/db', () => ({ getDb: () => ({ getAllAsync: async () => [], getFirstAsync: async () => null }), getMeta: async () => null, setMeta: async () => undefined }));
vi.mock('@/shop/gymJob', async () => ({ beginGymJob: () => async () => undefined, GymJobStopped: (await import('@/shop/gymJobStopped')).GymJobStopped }));
vi.mock('@/shop/feed/rankingOwn', () => ({ readOwnNumbers: async () => ({ w: 6, kg: 18_400 }) }));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => false }));
vi.mock('@/shop/GymOnly', () => ({ GymOnly: (p: { children: unknown }) => p.children }));
vi.mock('@/shop/ShopParts', () => ({ leave: (r: { replace: (x: string) => void }, to: string) => r.replace(to) }));
vi.mock('@/tracker/store/trackerPrefsStore', () => ({ useTrackerPrefs: (f: (s: object) => unknown) => f({ bodyFigure: 'male' }) }));
vi.mock('@/lib/useUnits', () => ({ useUnits: () => 'metric' }));
vi.mock('@/lib/haptics', () => ({ tap: () => undefined }));
vi.mock('@/tracker/db/exerciseInfo', () => ({ getExerciseIdsByCatalogKey: async () => new Map() }));
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
vi.mock('@/components/ui/PageFill', () => ({ usePageFill: () => ({ onScroll: () => undefined, scrollEventThrottle: 16 }) }));
vi.mock('@/components/settings/SettingsPage', () => ({ SettingsPage: (p: { children: unknown }) => p.children }));
vi.mock('@/components/ui/InlineError', async () => (await import('../helpers/feedParts')).inlineError);
vi.mock('@/components/settings/SettingRow', async () => (await import('../helpers/feedParts')).settingRows);
vi.mock('@/tracker/components/BodyMap', () => ({ BodyMap: () => null }));
vi.mock('@/tracker/components/ExerciseThumb', () => ({ ExerciseThumb: () => null }));
vi.mock('@/tracker/components/TrackerGlyph', () => ({ Glyph: () => null }));
vi.mock('@/tracker/components/WorkoutDetail', () => ({ WorkoutHead: () => null, WorkoutStats: () => null, ExerciseSetsCard: () => null }));
vi.mock('@/tracker/components/TrackerSheet', () => ({ TrackerSheet: () => null, SheetRow: () => null }));
vi.mock('@/tracker/components/profile/HistoryChartCard', async () => {
  const { createElement: el } = await import('react');
  return { HistoryChartCard: () => el('View', { testID: 'line-graph' } as object) };
});
vi.mock('@/components/WholeWordsText', () => ({ WholeWordsText: 'Text', useWholeWordsRow: () => ({ factor: 1, onWordSplit: () => undefined }) }));
vi.mock('@/components/ui', async () => {
  const { createElement: el } = await import('react');
  const { feedKit } = await import('../helpers/feedParts');
  return {
    ...feedKit(),
    Screen: (p: { title?: string; right?: unknown; children: unknown }) => el('View', null, p.title ? el('Text', null, p.title) : null, p.right as never, p.children as never),
    SheetRow: (p: { label: string; onPress: () => void; testID?: string }) => el('Pressable', { testID: p.testID, onPress: p.onPress } as object, el('Text', null, p.label)),
  };
});

import { answerConfirm, useConfirmStore } from '@/components/ui/confirmStore';
import { askFeed, showFeed } from '@/shop/feed/feedLive';
import { useFeedNow } from '@/shop/feed/feedNow';
import { FeedBlockedPage, FeedPersonPage } from '@/shop/feed/FeedPages';
import { sendReports } from '@/shop/feed/feedSafety';
import { cleanFeedBlob, forgetFeed, useFeedStore } from '@/shop/feed/feedStore';
import { feedSync } from '@/shop/feed/feedSync';
import { FeedTab } from '@/shop/feed/FeedTab';
import { useGymShop } from '@/shop/gymStore';
import { setTermsPaused, setUnder18Hold } from '@/shop/termsReask';

import { draw, phone, type Drawn } from '../helpers/draw';
import { went } from '../helpers/feedParts';

const NOW = Date.parse('2026-12-28T18:40:00+05:30');
const MIN = 60_000;
const S = () => useFeedStore.getState();
const post = (id: number, p: number) => ({ id, p, v: 1, day: '2026-12-28', n: `Push ${id}`, m: 52, k: 4250, r: 0, u: '', b: '' });
const PEOPLE = [[2, 'Asha R.', null, null], [3, 'Rahul S.', null, null], [7, 'Arjun M.', null, null]];
/** Two posts of Asha (2), one of Rahul (3) that Asha likes. */
const feed = (more: Raw = {}): Raw => ({
  state: 'on', now: '2026-12-28T13:10:00Z', me: { person: 7, name: 'Arjun M.' }, gym: 'Iron House', branches: 1, list: [[11, 1, 0, []], [12, 1, 0, []], [13, 1, 1, [2]]],
  posts: [post(11, 2), post(12, 2), post(13, 3)], people: PEOPLE, photos: [], morePhotos: false, more: false, count: 3, notice: [], rank: [2, 3], ...more,
});
const person = (more: Raw = {}): Raw => ({
  state: 'on', person: { person: 2, name: 'Asha R.', branch: null, photoV: null, line: 'Leg day first' }, sum: null, months: [['2026-12', 2]], list: [[11, 1, 0, []], [12, 1, 0, []]], posts: [post(11, 2), post(12, 2)], people: PEOPLE, photos: [], more: false, ...more,
});
const calls = (fn: string) => h.calls.filter((c) => c.fn === fn).map((c) => c.args);
const all = (p: Drawn): string => p.words().join('|').replace(/\u00a0/g, ' ');
const question = () => useConfirmStore.getState().request;
let gymNo = 0;
let open: Drawn | null = null;

async function rest(): Promise<void> {
  for (let i = 0; i < 4; i += 1) await open?.settle();
}
async function later(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  await rest();
}
async function show(el: Parameters<typeof draw>[0]): Promise<Drawn> {
  open?.unmount();
  open = draw(el);
  await rest();
  return open;
}
const openFeed = () => show(createElement(FeedTab, { frame: { head: createElement('View' as never), tabs: null }, pulling: false, onPull: () => undefined }));
const openPerson = (id = '2'): Promise<Drawn> => {
  h.params = { id };
  return show(createElement(FeedPersonPage));
};
/** The menu of the first post, or of the page: a row, then the next sheet. */
async function menu(p: Drawn, row: string): Promise<void> {
  const el = p.byId('feed-more') as { onPress: () => void };
  el.onPress();
  await rest();
  await p.tap(row);
  await later(300);
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: NOW });
  phone.reset();
  went.length = 0;
  gymNo += 1;
  Object.assign(h, { calls: [], net: 'on', params: {} });
  h.answers = {
    member_feed: () => feed(),
    member_feed_person: () => person(),
    member_feed_report: () => ({ saved: true }),
    member_feed_block: () => ({ blocked: [[900, 'Asha R.']] }),
    member_feed_unblock: (a) => ({ blocked: a.p_block == null ? [[900, 'Asha R.'], [901, 'Neha K.']] : [[901, 'Neha K.']] }),
    member_feed_like: () => ({ gone: [] }),
  };
  setUnder18Hold(false);
  setTermsPaused(false);
  useFeedNow.setState({ sample: false });
  await forgetFeed();
  useGymShop.setState({ link: { memberKey: `k${gymNo}`, memberId: 'm1', gymId: `g${gymNo}`, gymName: 'Iron House', joinCode: 'ABC123', name: 'Arjun', brand: null } as never });
  await showFeed();
  useFeedStore.setState({ on: true });
});
afterEach(async () => {
  open?.unmount();
  open = null;
  const q = question();
  if (q) answerConfirm(q.id, false);
  await vi.advanceTimersByTimeAsync(300_000);
  vi.useRealTimers();
});

describe('report', () => {
  it('a post: gone at once, the thanks, "Block <name> too"; an answer that still has it does not bring it back', async () => {
    const p = await openFeed();
    expect(all(p)).toContain('Push 11');
    await menu(p, 'Report this post');
    await p.tap('The photo is not okay');
    await rest();
    expect(calls('member_feed_report').map((c) => c.p_report)).toEqual([{ post: 11, reason: 'photo' }]);
    expect(all(p)).toContain("Thank you. The gym's team and MettleUp will look at it within 24 hours.");
    // Try-out 53004405123: the thanks stood under the old question.
    expect(all(p)).toContain('Report sent');
    expect(all(p)).not.toContain('What is wrong with this post?');
    expect(all(p)).not.toContain('Push 11');
    expect(all(p)).toContain('Push 12');
    expect(S().reports).toEqual([]);
    await askFeed(true);
    await rest();
    expect(all(p)).not.toContain('Push 11');
    await p.tap('Block Asha R. too');
    await later(300);
    expect(all(p)).toContain('Block Asha R.?|You will not see each other in Feed and in the ranking. We do not tell Asha R. You can unblock them in Gym feed settings.');
  });

  it('a second report of the same: "We have your report."; a post that is gone: the thanks', async () => {
    h.answers.member_feed_report = () => ({ already: true });
    const p = await openFeed();
    await menu(p, 'Report this post');
    await p.tap('Something else');
    await rest();
    expect(all(p)).toContain('We have your report.');
    h.answers.member_feed_report = () => ({ gone: true });
    const again = await openFeed();
    await menu(again, 'Report this post');
    await again.tap('Something else');
    await rest();
    expect(all(again)).toContain('Thank you.');
    expect(all(again)).not.toContain('Push 12');
    expect(S().reports).toEqual([]);
  });

  it('a person, from the profile: the profile stays', async () => {
    const p = await openPerson();
    await menu(p, 'Report this person');
    expect(all(p)).toContain('What is wrong with this profile?');
    await p.tap('Pretends to be someone else');
    await rest();
    expect(calls('member_feed_report').map((c) => c.p_report)).toEqual([{ person: 2, reason: 'pretend' }]);
    expect(all(p)).toContain('Leg day first');
  });

  it('without internet: hidden at once, kept over a new start, and sent one time when the phone is online', async () => {
    const p = await openFeed();
    h.net = 'offline';
    await menu(p, 'Report this post');
    await p.tap('Rude or sexual');
    await rest();
    expect(all(p)).toContain('Thank you.');
    expect(all(p)).not.toContain('Push 11');
    const saved = cleanFeedBlob(JSON.parse(JSON.stringify(S())));
    expect([saved.reports, saved.reported]).toEqual([[{ kind: 'post', id: 11, reason: 'rude', at: expect.any(Number) }], [11]]);
    h.calls = [];
    h.net = 'on';
    await showFeed();
    await rest();
    await sendReports();
    expect(calls('member_feed_report')).toHaveLength(1);
    expect(S().reports).toEqual([]);
  });

  describe('sharing goes off while a report waits', () => {
    const names = () => h.calls.map((c) => c.fn).filter((f) => f === 'member_feed_report' || f === 'member_feed_off');
    async function reportThenOff(): Promise<void> {
      const p = await openFeed();
      h.net = 'offline';
      await menu(p, 'Report this post');
      await p.tap('Rude or sexual');
      await rest();
      expect(await feedSync.turnOff()).toBe('waits');
      // Still there after a new start of the app.
      expect(cleanFeedBlob(JSON.parse(JSON.stringify(S()))).reports).toMatchObject([{ kind: 'post', id: 11, reason: 'rude' }]);
      h.calls = [];
    }

    it('online again: the report goes first, then the switch-off, each one time', async () => {
      await reportThenOff();
      h.answers.member_feed_off = () => true;
      h.net = 'on';
      await feedSync.wake();
      await rest();
      expect(names()).toEqual(['member_feed_report', 'member_feed_off']);
      expect([S().reports, S().offWaiting, S().on]).toEqual([[], false, false]);
    });

    it('the server fails on the report: the switch-off still goes, and the report goes when the member shares again', async () => {
      await reportThenOff();
      h.answers.member_feed_off = () => true;
      h.answers.member_feed_report = () => 'SLOW_DOWN';
      h.net = 'on';
      await feedSync.wake();
      await rest();
      // The start of the app tries it one time, the switch-off two times.
      expect(names()).toEqual(['member_feed_report', 'member_feed_report', 'member_feed_report', 'member_feed_off']);
      expect(S().offWaiting).toBe(false);
      expect(S().reports).toHaveLength(1);
      h.answers.member_feed_report = () => ({ saved: true });
      await later(10 * MIN);
      expect(S().reports).toHaveLength(1);
      await askFeed(true);
      await sendReports();
      expect(S().on).toBe(true);
      expect(S().reports).toEqual([]);
    });
  });
});

it('contact: "Write to MettleUp" opens the help page from a post and from a profile', async () => {
  await menu(await openFeed(), 'Write to MettleUp');
  await menu(await openPerson(), 'Write to MettleUp');
  expect(went).toEqual(['/settings/feedback', '/settings/feedback']);
});

describe('block', () => {
  const ranking = () => ({
    gym: 'Iron House', count: 3, person: 7, photos: [], morePhotos: false, people: Object.fromEntries(PEOPLE.map((r) => [String(r[0]), { person: r[0], name: r[1], branch: null, photoV: null }])),
    workouts: { top: [{ place: 1, person: 2, value: 9 }, { place: 2, person: 7, value: 6 }, { place: 3, person: 3, value: 2 }], me: { place: 2, value: 6 }, of: 3 },
    kg: { top: [{ place: 1, person: 7, value: 18_400 }, { place: 2, person: 2, value: 900 }], me: { place: 1, value: 18_400 }, of: 2 },
  });
  async function ready(): Promise<Drawn> {
    await openPerson();
    const p = await openFeed();
    useFeedStore.setState({ ranking: { lists: ranking() as never, at: Date.now(), own: { w: 6, kg: 18_400 }, asked: Date.now() } });
    await rest();
    await later(1000);
    await menu(p, 'Block Asha R.');
    return p;
  }

  it('posts, likes, profile and the row leave at once, before the server answers; the places close up; it stays so', async () => {
    let answer = (_: unknown): void => undefined;
    h.answers.member_feed_block = () => new Promise((go) => { answer = go; });
    const p = await ready();
    await p.tap('Block');
    await rest();
    const check = (): void => {
      const n = useFeedNow.getState();
      if (n.view?.kind !== 'on') throw new Error('no feed');
      expect(n.view.list.posts.map((x) => [x.id, x.likes, x.likers])).toEqual([[13, 0, []]]);
      expect(Object.keys(n.view.list.people)).toEqual(['3', '7']);
      expect(n.persons['2']).toEqual({ state: 'closed' });
      expect(n.ranking!.workouts).toMatchObject({ top: [{ place: 1, person: 7 }, { place: 2, person: 3 }], me: { place: 1 }, of: 2 });
      expect(n.rank).toEqual([1, 2]);
    };
    check();
    expect(all(p)).not.toContain('Asha');
    // An answer from before the block comes in now.
    expect(S().list!.posts).toHaveLength(3);
    answer({ blocked: [[900, 'Asha R.']] });
    await rest();
    check();
    expect(calls('member_feed_block').map((c) => c.p_person)).toEqual([2]);
    expect(JSON.stringify([S().list, S().ranking])).not.toContain('Asha');
    expect(question()).toBeNull();
  });

  it('person number 101: the server says FULL, the person stays and the words say what to do', async () => {
    h.answers.member_feed_block = () => 'FULL';
    const p = await ready();
    await p.tap('Block');
    await rest();
    expect(question()).toMatchObject({ title: 'You have blocked 100 people. Unblock somebody first.', notice: true });
    expect(all(p)).toContain('Asha');
    expect(S().away).toEqual([]);
  });

  it.each([['offline', "No internet. Try again when you're online."], ['slow', "The gym didn't answer. Try again in a moment."]] as const)('%s: all come back, with the reason', async (net, words) => {
    const p = await ready();
    h.net = net;
    await p.tap('Block');
    await rest();
    expect(question()).toMatchObject({ title: words, notice: true });
    expect(all(p)).toContain('Push 11');
    expect(useFeedNow.getState().persons['2']).toMatchObject({ state: 'on' });
    expect(useFeedNow.getState().rank).toEqual([2, 3]);
  });

  it('take it back: the list is asked one time, the row goes, and Feed asks at its next look', async () => {
    await openFeed();
    const p = await show(createElement(FeedBlockedPage));
    expect(all(p)).toBe('Blocked people|AR|Asha R.|Unblock|NK|Neha K.|Unblock');
    expect(calls('member_feed_unblock').map((c) => c.p_block)).toEqual([null]);
    await later(1000);
    h.net = 'offline';
    await p.tap('feed-unblock-900');
    await rest();
    expect(all(p)).toContain('No internet.');
    expect(all(p)).toContain('Asha R.');
    h.net = 'on';
    await p.tap('feed-unblock-900');
    await rest();
    expect(all(p)).toBe('Blocked people|NK|Neha K.|Unblock');
    expect(calls('member_feed')).toHaveLength(1);
    await openFeed();
    expect(calls('member_feed')).toHaveLength(2);
    await openFeed();
    expect(calls('member_feed')).toHaveLength(2);
  });

  it('nobody blocked; no internet and nothing here: "Try again"', async () => {
    h.net = 'offline';
    const p = await show(createElement(FeedBlockedPage));
    expect(all(p)).toContain('Try again');
    h.net = 'on';
    h.answers.member_feed_unblock = () => ({ blocked: [] });
    await p.tap('Try again');
    await rest();
    expect(all(p)).toBe('Blocked people|You have not blocked anybody.');
  });
});

describe('the profile', () => {
  it('a tap on the name in a post, and on a name in the likes, opens it; the own name opens the own Profile', async () => {
    h.answers.member_feed = () => feed({ list: [[11, 1, 2, [3, 7]]], posts: [post(11, 2)] });
    const p = await openFeed();
    await p.tap('feed-post-person');
    await p.tap('feed-post-likers');
    await p.tap('Rahul S.');
    await p.tap('feed-post-likers');
    await p.tap('Arjun M.');
    expect(went).toEqual(['/shop/feed/person/2', '/shop/feed/person/3', '/profile']);
  });

  it('one question; again only after 5 minutes; a like stays on it', async () => {
    const p = await openPerson();
    expect(calls('member_feed_person')).toEqual([{ p_key: `k${gymNo}`, p_person: 2, p_ask: { posts: [], faces: [] } }]);
    expect(all(p)).toContain('Leg day first');
    (p.byId('feed-like') as { onPress: () => void }).onPress();
    await later(6000);
    expect(calls('member_feed_like')).toHaveLength(1);
    expect(useFeedNow.getState().persons['2']).toMatchObject({ list: [{ id: 11, likers: [7] }, { id: 12 }] });
    await openPerson();
    expect(calls('member_feed_person')).toHaveLength(1);
    await later(5 * MIN);
    await openPerson();
    expect(calls('member_feed_person')).toHaveLength(2);
  });

  it('stopped sharing, or a number that does not exist: the closed page, never why', async () => {
    h.answers.member_feed_person = () => ({ state: 'closed' });
    for (const id of ['2', '999', 'x']) {
      const p = await openPerson(id);
      expect(all(p)).toBe('Profile|This member is not in the feed right now.|Back to the feed');
      await p.tap('Back to the feed');
    }
    expect(went).toEqual(['/shop', '/shop', '/shop']);
  });

  it('no internet: what the phone has with its time; nothing here: "Try again"', async () => {
    await openPerson();
    await later(6 * MIN);
    h.net = 'offline';
    const p = await openPerson();
    expect(all(p)).toMatch(/No internet\. As of 28 Dec, .*Leg day first/);
    // The server gives no answer: what the phone has stays, with "Try again".
    h.net = 'slow';
    const slow = await openPerson();
    expect(all(slow)).toMatch(/Leg day first/);
    h.net = 'on';
    await slow.tap('feed-person-again');
    await rest();
    expect(slow.has('feed-person-again')).toBe(false);
    h.net = 'offline';
    const other = await openPerson('3');
    expect(all(other)).toContain('You need internet');
    h.net = 'on';
    await other.tap('Try again');
    await rest();
    expect(all(other)).toContain('Leg day first');
  });

  it('no workouts yet: the numbers and the graph stay, and one line in place of the cards', async () => {
    const week = '1,60,500,40';
    h.answers.member_feed_person = () => person({ sum: `214,11,96;2026-09-28;${Array(14).fill(week).join(';')}`, months: [], list: [], posts: [] });
    const p = await openPerson();
    expect(all(p)).toContain('New workouts will show here.');
    expect(p.has('line-graph')).toBe(true);
    expect(all(p)).toContain('214');
  });

  it('what never shows: more in an answer than the app knows goes nowhere', async () => {
    h.answers.member_feed_person = () => person({ person: { person: 2, name: 'Asha R.', line: null, phone: '9800000000', age: 31, weight: 62 }, note: 'knee' });
    await openPerson();
    expect(JSON.stringify(S().profiles)).not.toMatch(/9800000000|"age"|"weight"|knee/);
  });

  it('an answer that comes after the feed was emptied changes nothing', async () => {
    await openFeed();
    let answer = (_: unknown): void => undefined;
    h.answers.member_feed_person = () => new Promise((go) => { answer = go; });
    await openPerson();
    await forgetFeed();
    answer(person());
    await rest();
    expect(S().profiles).toEqual({});
  });
});

describe('the menu of an own post whose workout is not on this phone', () => {
  const mine = () => feed({ list: [[21, 1, 0, []]], posts: [post(21, 7)] });
  it('Hide: says so, with the way to the settings; Open: says so', async () => {
    h.answers.member_feed = mine;
    const p = await openFeed();
    await menu(p, 'Hide from the Gym feed');
    await vi.waitFor(() => expect(question()).not.toBeNull());
    expect(question()).toMatchObject({ title: "We can't find this workout on your phone", confirmLabel: 'Open Gym feed settings', cancelLabel: 'Not now' });
    answerConfirm(question()!.id, true);
    await rest();
    expect(went).toEqual(['/shop/feed/settings']);
    await menu(p, 'Open my workout');
    await vi.waitFor(() => expect(question()).not.toBeNull());
    expect(question()).toMatchObject({ body: 'It may be on the phone where you logged it.', confirmLabel: 'Got it', notice: true });
  });
});
