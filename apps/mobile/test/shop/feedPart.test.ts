/**
 * F153 Gym feed, task 2.9: the part Feed with the real store and a pretend server: which question goes out, and when (design
 * D2.3), and what the member sees for each answer. Serves "others share but no post shows yet", "refresh", "no internet", "slow
 * answer or fault", "like and take back", "the post is gone at that moment", "how the poster hears of likes", "remove a post".
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  calls: [] as { fn: string; args: Record<string, unknown> }[],
  net: 'on' as 'on' | 'offline' | 'slow' | 'missing',
  feed: (_ask: Record<string, unknown>): Record<string, unknown> => ({}),
  gone: [] as number[],
  own: { w: 6, kg: 18_400 },
  demo: false,
}));

async function phonePart(): Promise<Record<string, unknown>> {
  const { createElement: el, useEffect } = await import('react');
  const { nativePart } = await import('../helpers/draw');
  type List = { data: unknown[]; keyExtractor: (x: unknown) => string; renderItem: (x: { item: unknown }) => unknown; ListFooterComponent?: unknown; refreshControl?: unknown; onEndReached?: () => void };
  return nativePart({
    FlatList: (p: List) =>
      el('View', null, p.refreshControl as never, ...p.data.map((d) => el('View', { key: p.keyExtractor(d) } as object, p.renderItem({ item: d }) as never)), p.ListFooterComponent as never, p.onEndReached ? el('Pressable', { testID: 'end', onPress: p.onEndReached } as object) : null),
    RefreshControl: (p: { onRefresh: () => void; refreshing: boolean }) => el('Pressable', { testID: p.refreshing ? 'pull-busy' : 'pull', onPress: p.onRefresh } as object),
    useRouter: () => ({ push: () => undefined, navigate: () => undefined }),
    useFocusEffect: (f: () => undefined | (() => void)) => useEffect(f, [f]),
    Image: (p: { source: { uri: string } }) => el('Image', { testID: `photo:${p.source.uri}` } as object),
    cacheDirectory: 'cache/',
    EncodingType: { Base64: 'base64' },
    readDirectoryAsync: async () => [],
    getInfoAsync: async () => ({ exists: false }),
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
    if (h.net === 'offline') return { ok: false, error: { kind: 'offline' } };
    if (h.net === 'slow') return { ok: false, error: { kind: 'timeout' } };
    if (h.net === 'missing') return { ok: false, error: { kind: 'other' }, noSuchFunction: true };
    return { ok: true, data: fn === 'member_feed_like' ? { gone: h.gone } : await h.feed(args.p_ask as Record<string, unknown>) };
  },
}));
vi.mock('@/shop/gymJob', async () => ({ beginGymJob: () => async () => undefined, GymJobStopped: (await import('@/shop/gymJobStopped')).GymJobStopped }));
vi.mock('@/shop/feed/rankingOwn', () => ({ readOwnNumbers: async () => ({ ...h.own }) }));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => h.demo }));
vi.mock('@/shop/feed/FeedSheets', () => ({ useFeedSheets: () => ({ likers: () => undefined, menu: () => undefined, menuPerson: () => undefined, node: null }) }));
vi.mock('@/tracker/store/trackerPrefsStore', () => ({ useTrackerPrefs: (f: (s: object) => unknown) => f({ bodyFigure: 'male' }) }));
vi.mock('@/lib/useUnits', () => ({ useUnits: () => 'metric' }));
vi.mock('@/lib/haptics', () => ({ tap: () => undefined }));
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
vi.mock('@/components/ui/PageFill', () => ({ usePageFill: () => ({ onScroll: () => undefined, scrollEventThrottle: 16 }) }));
vi.mock('@/components/ui/InlineError', () => ({ InlineError: () => null }));
vi.mock('@/components/settings/SettingRow', () => ({ SettingRow: () => null, ToggleRow: () => null }));
vi.mock('@/tracker/components/BodyMap', () => ({ BodyMap: () => null }));
vi.mock('@/tracker/components/ExerciseThumb', () => ({ ExerciseThumb: () => null }));
vi.mock('@/tracker/components/TrackerGlyph', () => ({ Glyph: () => null }));
vi.mock('@/tracker/components/TrackerSheet', () => ({ TrackerSheet: () => null, SheetRow: () => null }));
vi.mock('@/components/WholeWordsText', () => ({ WholeWordsText: 'Text', useWholeWordsRow: () => ({ factor: 1, onWordSplit: () => undefined }) }));
vi.mock('@/components/ui', async () => {
  const { createElement: el } = await import('react');
  const { kitPart } = await import('../helpers/draw');
  return { ...kitPart(), Skeleton: () => el('View', { testID: 'skeleton' } as object), Icon: () => null };
});

import { feedTab, useFeedNow } from '@/shop/feed/feedNow';
import { feedSample } from '@/shop/feed/feedQaSample';
import { forgetFeed, useFeedStore } from '@/shop/feed/feedStore';
import { feedVisited, showFeed } from '@/shop/feed/feedLive';
import { FeedTab } from '@/shop/feed/FeedTab';
import { useGymShop } from '@/shop/gymStore';
import { feedSync } from '@/shop/feed/feedSync';
import { setTermsPaused, setUnder18Hold } from '@/shop/termsReask';

import { draw, phone, type Drawn } from '../helpers/draw';

const NOW = Date.parse('2026-12-28T18:40:00+05:30');
const MIN = 60_000;
const DAY = 86_400_000;
let gymNo = 0;
const S = () => useFeedStore.getState();
const post = (id: number, p = 2, more: object = {}) => ({ id, p, v: 1, day: '2026-12-28', n: `Push ${id}`, m: 52, k: 4250, r: 0, u: '', b: '', ...more });
type Raw = ReturnType<typeof post>;
const JPG = '/9j/AAAA';
function answer(posts: Raw[], more: object = {}): Record<string, unknown> {
  return {
    state: 'on', now: '2026-12-28T13:10:00Z', me: { person: 7, name: 'Arjun M.' }, gym: 'Iron House', branches: 1, list: posts.map((p) => [p.id, 1, 0, []]), posts,
    people: [[2, 'Asha R.', null, null], [7, 'Arjun M.', null, null]], photos: [], morePhotos: false, more: false, count: 5, notice: [], rank: [1, 5], ...more,
  };
}
const asks = () => h.calls.filter((c) => c.fn === 'member_feed').map((c) => c.args.p_ask as Record<string, unknown>);
const likes = () => h.calls.filter((c) => c.fn === 'member_feed_like').map((c) => c.args.p_likes);
const FRAME = { head: createElement('View' as never), tabs: null };
let open: Drawn | null = null;
async function openFeed(): Promise<Drawn> {
  open = draw(createElement(FeedTab, { frame: FRAME, pulling: false, onPull: () => undefined }));
  await open.settle();
  await open.settle();
  return open;
}
async function close(): Promise<void> {
  open?.unmount();
  open = null;
  await vi.advanceTimersByTimeAsync(0);
}
const later = async (ms: number): Promise<void> => { await vi.advanceTimersByTimeAsync(ms); await open?.settle(); };
const all = (p: Drawn): string => p.words().join('|');

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: NOW });
  phone.reset();
  gymNo += 1;
  Object.assign(h, { calls: [], net: 'on', gone: [], own: { w: 6, kg: 18_400 }, demo: false, feed: () => answer([post(11), post(12)]) });
  setUnder18Hold(false);
  setTermsPaused(false);
  useFeedNow.setState({ sample: false });
  await forgetFeed();
  useGymShop.setState({ link: { memberKey: `k${gymNo}`, memberId: 'm1', gymId: `g${gymNo}`, gymName: 'Iron House', joinCode: 'ABC123', name: 'Arjun', brand: null } as never });
  // A gym of its own for each test: nothing of the test before stays.
  await showFeed();
  useFeedStore.setState({ on: true });
});
afterEach(async () => {
  await close();
  vi.useRealTimers();
});

describe('when Feed asks the server', () => {
  it('open, close, open inside 5 minutes = one call; a pull = one more; after 5 minutes = one more', async () => {
    const p = await openFeed();
    expect(all(p)).toContain('Push 11');
    expect(asks()).toEqual([{ posts: [], faces: [], own: { w: 6, kg: 18_400 } }]);
    await close();
    await later(4 * MIN);
    const again = await openFeed();
    expect(asks()).toHaveLength(1);
    await again.tap('pull');
    expect(asks()).toHaveLength(2);
    // The texts that the phone has do not come a second time.
    expect(asks()[1]!.posts).toEqual([[11, 1], [12, 1]]);
    await close();
    await later(5 * MIN);
    await openFeed();
    expect(asks()).toHaveLength(3);
  });

  it('the app comes back to the front: the same rule; nothing is asked in the background', async () => {
    const p = await openFeed();
    await later(20 * MIN);
    expect(asks()).toHaveLength(1);
    phone.front('active');
    await p.settle();
    expect(asks()).toHaveLength(2);
    phone.front('active');
    await p.settle();
    expect(asks()).toHaveLength(2);
  });

  it('the own numbers changed after the answer: Feed asks again at its next opening', async () => {
    await openFeed();
    await close();
    h.own = { w: 7, kg: 20_000 };
    await openFeed();
    expect(asks().map((a) => a.own)).toEqual([{ w: 6, kg: 18_400 }, { w: 7, kg: 20_000 }]);
    expect(S().ownSent).toEqual({ w: 7, kg: 20_000 });
  });

  it('the own numbers never go while the switch is off or the terms wait', async () => {
    useFeedStore.setState({ on: false, state: 'off' });
    h.feed = () => ({ state: 'off', gym: 'Iron House', count: 4, name: 'Arjun M.' });
    await openFeed();
    await close();
    useFeedStore.setState({ on: true, state: null, answerAt: null });
    setTermsPaused(true);
    h.feed = () => answer([post(11)], { rank: null });
    await openFeed();
    expect(asks()).toHaveLength(2);
    expect(asks().some((a) => 'own' in a)).toBe(false);
    // "No place" of an answer that did not know the own numbers says nothing.
    expect(useFeedNow.getState().rank).toBeUndefined();
  });

  it('a new phone: the first answer says that the member shares, then the own numbers go', async () => {
    useFeedStore.setState({ on: null });
    await openFeed();
    expect(asks().map((a) => a.own ?? null)).toEqual([null, { w: 6, kg: 18_400 }]);
    expect(useFeedNow.getState().rank).toEqual([1, 5]);
  });

  it('photos are missing: the same question at most 3 times more, the notice one time, and the list stays', async () => {
    const n = { k: 'removed', by: 'gym', name: 'Push 1', day: '2026-12-27' };
    h.feed = () => answer([post(11)], { morePhotos: true, photos: [[2, asks().length, JPG]], notice: asks().length === 1 ? [n] : [] });
    const p = await openFeed();
    await later(0);
    expect(asks()).toHaveLength(4);
    expect(asks()[1]!.faces).toEqual([[2, 1]]);
    expect(S().notices).toHaveLength(1);
    expect(all(p)).toContain('Push 11');
  });

  it('the next 40: one call for the end of the list, with the final post; a fresh first page takes them away', async () => {
    h.feed = (a) => (a.before ? answer([post(9)], { rank: undefined, notice: [{ k: 'removed', by: 'hq', name: 'Legs', day: '2026-12-26' }] }) : answer([post(12), post(11)], { more: true }));
    const p = await openFeed();
    await p.tap('end');
    expect(asks()).toHaveLength(2);
    expect(asks()[1]).toEqual({ before: ['2026-12-28', 11], posts: [], faces: [] });
    expect(all(p)).toContain('Push 9');
    // A line about a removed post came with the older page: it is not lost.
    expect(all(p)).toContain('MettleUp removed this workout from the feed.');
    expect(p.has('end')).toBe(false);
    await p.tap('pull');
    expect(all(p)).not.toContain('Push 9');
  });

  it('the next 40 do not come: the posts stay, with "Try again" under them', async () => {
    h.feed = (a) => (a.before ? answer([post(9)]) : answer([post(11)], { more: true }));
    const p = await openFeed();
    h.net = 'slow';
    await p.tap('end');
    expect(all(p)).toMatch(/Push 11.*Couldn't load your gym's feed\.\|Try again/);
    expect(p.has('end')).toBe(false);
    h.net = 'on';
    await p.tap('feed-older-again');
    expect(all(p)).toContain('Push 9');
  });
});

describe('no internet and faults', () => {
  it('no internet: the kept posts stay with the time of the answer; over 3 days old they do not show', async () => {
    await openFeed();
    await close();
    h.net = 'offline';
    await later(10 * MIN);
    const p = await openFeed();
    expect(all(p)).toMatch(/No internet\. As of 28 Dec, .*Push 11/);
    // The call before failed: the next opening asks, also inside 5 minutes.
    await close();
    h.net = 'on';
    const back = await openFeed();
    expect(all(back)).not.toContain('No internet');
    await close();
    h.net = 'offline';
    await later(3 * DAY);
    const old = await openFeed();
    expect(all(old)).toContain("You need internet to see your gym's feed.");
    expect(all(old)).not.toContain('Push 11');
  });

  it('a slow server and no posts: "Try again" asks afresh', async () => {
    h.net = 'slow';
    const p = await openFeed();
    expect(all(p)).toContain("Couldn't load your gym's feed.");
    h.net = 'on';
    await p.tap('Try again');
    expect(asks()).toHaveLength(2);
    expect(all(p)).toContain('Push 11');
    expect(all(p)).not.toContain('Try again');
  });

  it('a pull that fails never empties the list, and says so with "Try again"', async () => {
    const p = await openFeed();
    h.net = 'slow';
    await p.tap('pull');
    expect(all(p)).toMatch(/Couldn't load your gym's feed\.\|Try again.*Push 11/);
    h.net = 'on';
    await p.tap('feed-again');
    expect(all(p)).not.toContain('Try again');
  });

  it('a gym server without the feed, and a gym that switched it off: no tab, also at the next start', async () => {
    h.net = 'missing';
    await openFeed();
    expect(feedTab(useFeedNow.getState().view)).toBe('none');
    expect(S().state).toBe('gym_off');
    await close();
    h.net = 'on';
    h.feed = () => ({ state: 'gym_off', gym: 'Iron House' });
    await later(6 * MIN);
    await openFeed();
    expect(asks()).toHaveLength(2);
    expect(feedTab(useFeedNow.getState().view)).toBe('none');
  });

  it('under 18, made-up workouts, no gym: no tab and no call', async () => {
    setUnder18Hold(true);
    await openFeed();
    expect(useFeedNow.getState().view).toBeNull();
    await close();
    setUnder18Hold(false);
    h.demo = true;
    await openFeed();
    expect(useFeedNow.getState().view).toBeNull();
    await close();
    h.demo = false;
    useGymShop.setState({ link: null });
    await openFeed();
    expect(useFeedNow.getState().view).toBeNull();
    expect(h.calls).toEqual([]);
  });

  it('made-up answers of a test build stay, and nothing is asked or sent', async () => {
    useFeedNow.setState(feedSample('five', '2026-12-28', NOW)!);
    const p = await openFeed();
    await p.tap('pull');
    useFeedStore.setState({ count: 99 });
    await later(10_000);
    expect(all(p)).toContain('Asha R.');
    expect(h.calls).toEqual([]);
  });
});

describe('what stands over the posts', () => {
  it('others share and none of their posts shows yet: when new ones come', async () => {
    h.feed = () => answer([post(11, 7, { w: '2026-12-28T22:00' })]);
    expect(all(await openFeed())).toMatch(/Push 11.*New workouts show here at 10:00 am, 3:00 pm and 10:00 pm\.$/);
  });

  it('a removed post: the line stays over a new start until "Got it"', async () => {
    h.feed = () => answer([post(11)], { notice: asks().length === 1 ? [{ k: 'removed', by: 'gym', name: 'Push 1', day: '2026-12-27' }] : [] });
    let p = await openFeed();
    await p.tap('pull');
    await close();
    p = await openFeed();
    expect(all(p)).toContain('Your gym removed this workout from the feed. It is still in your own app.');
    await p.tap('feed-got-it');
    expect(all(p)).not.toContain('removed this workout');
    expect(S().notices).toEqual([]);
  });
});

describe('the start of the app', () => {
  it('the kept feed is on the screens without a call; "seen" is saved; a like that waits goes', async () => {
    await openFeed();
    feedVisited();
    expect(S().visited).toBe(true);
    await close();
    useFeedStore.setState({ likes: { 11: true } });
    useFeedNow.setState({ view: null, visited: false });
    await feedSync.wake();
    await vi.waitFor(() => expect(useFeedNow.getState().view?.kind).toBe('on'));
    expect(useFeedNow.getState().visited).toBe(true);
    expect(likes()).toEqual([[[11, true]]]);
    expect(asks()).toHaveLength(1);
  });
});

describe('likes', () => {
  const like = (p: Drawn) => p.tap('feed-like');
  beforeEach(() => { h.feed = () => answer([post(11)]); });

  it('7 taps = one call with the final state, 5 seconds after the final tap; it shows at once', async () => {
    const p = await openFeed();
    for (let i = 0; i < 7; i += 1) {
      await like(p);
      await later(1000);
    }
    expect(all(p)).toContain('Liked by you');
    expect(likes()).toEqual([]);
    await later(4000);
    expect(likes()).toEqual([[[11, true]]]);
    expect(S().likes).toEqual({});
    expect(all(p)).toContain('Liked by you');
    await later(10 * MIN);
    expect(likes()).toHaveLength(1);
  });

  it('Feed closes, or the app goes behind another: the like goes at once, one time', async () => {
    const p = await openFeed();
    await like(p);
    phone.front('background');
    await later(0);
    expect(likes()).toEqual([[[11, true]]]);
    await like(p);
    await close();
    expect(likes()).toEqual([[[11, true]], [[11, false]]]);
    await later(10_000);
    expect(likes()).toHaveLength(2);
  });

  it('no internet: the like waits on the phone, stays on the screen over a fresh answer, and goes later', async () => {
    const p = await openFeed();
    h.net = 'offline';
    await like(p);
    await later(5000);
    expect(S().likes).toEqual({ 11: true });
    h.net = 'on';
    await p.tap('pull');
    expect(all(p)).toContain('Liked by you');
    await later(MIN);
    expect(likes()).toEqual([[[11, true]], [[11, true]]]);
    expect(S().likes).toEqual({});
  });

  it('an answer to a question from before the like does not take it back', async () => {
    const p = await openFeed();
    await like(p);
    let give = (): void => undefined;
    const slow = new Promise<void>((r) => { give = r; });
    const old = answer([post(11)]);
    h.feed = () => slow.then(() => old) as never;
    await p.tap('pull');
    await later(5000);
    expect(likes()).toHaveLength(1);
    give();
    await p.settle();
    expect(all(p)).toContain('Liked by you');
  });

  it('the post is gone at that moment: one line stands in its place, and its text leaves the phone', async () => {
    h.gone = [11];
    const p = await openFeed();
    await like(p);
    await later(5000);
    expect(all(p)).toContain('This workout is no longer in the feed.');
    expect(all(p)).not.toContain('Push 11');
    expect(JSON.stringify(S().list)).not.toContain('Push 11');
    h.feed = () => answer([]);
    await p.tap('pull');
    expect(all(p)).not.toContain('no longer in the feed');
  });

  it('the number and the names of an own post are those of the newest answer', async () => {
    h.feed = () => answer([post(11, 7)], { list: [[11, 1, 1, [2]]] });
    expect(all(await openFeed())).toContain('Liked by Asha R.');
  });
});
