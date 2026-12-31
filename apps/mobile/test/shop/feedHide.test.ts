/**
 * F153 Gym feed, task 2.13: hide one own workout, and share it again: on the finished workout, in the menu of a workout, on its
 * page, and for the menu of an own post. With the real store and outbox and a pretend server. Serves "hide one workout after
 * finishing", "hide one workout later" and "still works: edit and delete without a feed".
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createElement } from 'react';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The row says the time on the phone's own clock: a phone in India, also on a computer with another time zone.
const zone = process.env.TZ;
process.env.TZ = 'Asia/Kolkata';
afterAll(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

interface Own { id: string; day: string; started: number; source: string; name: string; kg: number }
const h = vi.hoisted(() => ({
  own: [] as Own[],
  sent: [] as { op: string; id: string }[],
  net: 'offline' as 'offline' | 'on',
  result: 'ok',
  demo: false,
  params: {} as { id?: string },
}));

async function phonePart(): Promise<Record<string, unknown>> {
  const { nativePart } = await import('../helpers/draw');
  return nativePart({
    useRouter: () => ({ push: () => undefined, back: () => undefined, canGoBack: () => true }),
    useLocalSearchParams: () => h.params,
    useFocusEffect: () => undefined,
    cacheDirectory: 'cache/',
    EncodingType: { Base64: 'base64' },
    readDirectoryAsync: async () => [],
    getInfoAsync: async () => ({ exists: false }),
  });
}
vi.mock('react-native', () => phonePart());
vi.mock('expo-router', () => phonePart());
vi.mock('expo-file-system/legacy', () => phonePart());
vi.mock('@react-native-async-storage/async-storage', () => phonePart());
vi.mock('@/db', () => {
  const row = (w: Own) => ({ id: w.id, started_at: w.started, source: w.source, date_iso: w.day, newest: w === h.own[h.own.length - 1] ? 1 : 0 });
  const db = {
    getFirstAsync: async (_: string, [id]: string[]) => h.own.filter((w) => w.id === id).map(row)[0] ?? null,
    getAllAsync: async (sql: string, p: string[] = []) => h.own.filter((w) => !sql.includes('date_iso = ?') || w.day === p[0]).map(row),
  };
  return { getDb: () => db, getMeta: async () => null, setMeta: async () => undefined };
});
vi.mock('@/tracker/db/importKeys', () => ({ originalStarts: async () => [] }));
vi.mock('@/tracker/services/finishSummary', () => ({
  sessionTitle: (s: { title: string }) => s.title,
  getSessionSummary: async (id: string) => {
    const w = h.own.find((x) => x.id === id);
    if (!w) return null;
    const sets = [{ id: 's1', weightKg: w.kg, reps: 8, isWarmup: false }];
    return { session: { id, dateISO: w.day, title: w.name, startedAt: w.started, endedAt: w.started + 1, exercises: [{ exercise: { id: 'bench', name: 'Bench Press' }, sets }] }, durationSec: 3000, setMeta: {} };
  },
}));
vi.mock('@/tracker/db/exerciseInfo', () => ({ getTrackerExercisesByIds: async () => new Map([['bench', { catalogKey: 'barbell_bench_press', logType: 'weight_reps', loadMode: 'total', muscles: { primary: ['chest'], secondary: [] } }]]) }));
vi.mock('@/tracker/services/recordsService', () => ({ getRecordEvents: async () => [] }));
vi.mock('@/tracker/services/volumeService', () => ({ getLiftedTotalsBetween: async () => [], getSessionTotalsBetween: async () => [] }));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => h.demo }));
vi.mock('@/shop/gymJob', async () => ({ beginGymJob: () => async () => undefined, GymJobStopped: (await import('@/shop/gymJobStopped')).GymJobStopped }));
vi.mock('@/shop/gymApi', () => ({
  GYM_READ_MS: 1,
  GYM_WRITE_MS: 1,
  gymCall: async (fn: string, args: { p_send?: { items: { op: string; id: string }[] } }) => {
    if (h.net === 'offline' || fn !== 'member_feed_send') return { ok: false, error: { kind: 'offline' } };
    const items = args.p_send!.items;
    h.sent.push(...items.map(({ op, id }) => ({ op, id })));
    return { ok: true, data: { done: items.map((x) => [x.id, x.op === 'keep' ? 'ok' : h.result, 90, 1, x.op === 'keep' ? null : '2026-12-28T22:00']) } };
  },
}));
// The parts of the two pages that have nothing to do with the feed.
vi.mock('@/lib/useUnits', () => ({ useUnits: () => 'metric' }));
vi.mock('@/tracker/store/trackerPrefsStore', () => ({ useTrackerPrefs: (f: (s: object) => unknown) => f({ bodyFigure: 'male' }) }));
vi.mock('@/tracker/lib/useWorkoutActions', () => ({ useWorkoutActions: () => ({ actionError: null, setActionError: () => undefined, pickFolders: null, askSaveRoutine: () => undefined, closeFolders: () => undefined }) }));
vi.mock('@/tracker/services/workoutStart', () => ({ openActiveWorkout: () => undefined }));
vi.mock('@/tracker/services/workoutDetail', () => ({ detailWhen: () => '' }));
vi.mock('@/tracker/services/shareText', () => ({ workoutText: () => '' }));
vi.mock('@/tracker/share/workoutCard', () => ({ workoutShareScene: () => null }));
vi.mock('@/tracker/share/workoutInput', () => ({ workoutShareInput: () => ({}) }));
vi.mock('@/tracker/db/workoutNames', () => ({ renameWorkout: async () => undefined }));
vi.mock('@/tracker/components/FolderPickerSheet', () => ({ FolderPickerSheet: () => null }));
vi.mock('@/tracker/components/ShareSheet', () => ({ ShareSheet: () => null }));
vi.mock('@/tracker/components/ShareTextRow', () => ({ shareTextNow: async () => undefined }));
vi.mock('@/tracker/components/NameSheet', () => ({ NameSheet: () => null }));
vi.mock('@/tracker/components/WorkoutDetail', () => ({ WorkoutDetail: () => null, WorkoutHead: () => null }));
vi.mock('@/tracker/components/WorkoutPhotos', () => ({ WorkoutPhotos: () => null }));
vi.mock('@/tracker/components/TrackerGlyph', () => ({ Glyph: () => null }));
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
vi.mock('@/components/ui/InlineError', () => ({ InlineError: () => null }));
vi.mock('@/tracker/components/TrackerSheet', async () => {
  const { createElement: el } = await import('react');
  return {
    TrackerSheet: (p: { visible: boolean; children: unknown }) => (p.visible ? el('View', null, p.children as never) : null),
    SheetRow: (p: { label: string; testID?: string; onPress: () => void }) => el('Pressable', { accessibilityLabel: p.label, testID: p.testID, onPress: p.onPress } as object, el('Text', null, p.label)),
  };
});
vi.mock('@/components/ui', async () => {
  const { createElement: el } = await import('react');
  const { kitPart } = await import('../helpers/draw');
  return { ...kitPart(), Screen: (p: { right?: unknown; children: unknown }) => el('View', null, p.right as never, p.children as never), Skeleton: () => null, EmptyState: () => null, LoadError: () => null };
});

import SessionDetailScreen from '@/app/session/[id]';
import { answerConfirm, useConfirmStore } from '@/components/ui/confirmStore';
import { findHiddenPosts, hideOwnPost, openOwnWorkout, useFeedFinish } from '@/shop/feed/feedEnds';
import { FeedFinishLine } from '@/shop/feed/FeedFinishLine';
import { seen } from '@/shop/feed/feedLive';
import { useFeedNow } from '@/shop/feed/feedNow';
import { forgetFeed, useFeedStore } from '@/shop/feed/feedStore';
import { feedSync, readOwnWorkout } from '@/shop/feed/feedSync';
import { feedItemFrom } from '@/shop/feed/feedText';
import type { FeedPost } from '@/shop/feed/feedTypes';
import { useGymShop } from '@/shop/gymStore';
import { setTermsPaused, setUnder18Hold } from '@/shop/termsReask';
import { FeedMenu } from '@/tracker/components/profile/FeedMenu';

import { draw, phone, type Drawn } from '../helpers/draw';

const NOW = Date.parse('2026-12-28T18:40:00+05:30');
const TODAY = '2026-12-28';
const HIDE = 'Hide from the Gym feed';
const SHARE = 'Share in the Gym feed';
const S = () => useFeedStore.getState();
const own = (id: string, more: Partial<Own> = {}): Own => ({ id, day: TODAY, started: NOW - 3_600_123, source: 'manual', name: `Push ${id}`, kg: 60, ...more });
let gymNo = 0;
let open: Drawn | null = null;

async function show(el: Parameters<typeof draw>[0]): Promise<Drawn> {
  open?.unmount();
  open = draw(el);
  await rest();
  return open;
}
/** The dynamic imports and reads behind a row take a few turns. */
async function rest(): Promise<void> {
  for (let i = 0; i < 6; i += 1) await open?.settle();
}
const later = async (ms: number): Promise<void> => { await vi.advanceTimersByTimeAsync(ms); await rest(); };

function Finished({ id }: { id: string }) {
  const feed = useFeedFinish(id, h.own.find((w) => w.id === id)?.day);
  return feed ? createElement(FeedFinishLine, feed) : null;
}
const finished = (id = 'w1') => show(createElement(Finished, { id }));
const menu = (id = 'w1') => show(createElement(FeedMenu, { request: { id, mode: 'menu' }, onClose: () => undefined, onDeleted: () => undefined }));
async function page(id = 'w1'): Promise<Drawn> {
  h.params = { id };
  const p = await show(createElement(SessionDetailScreen));
  await p.tap('More');
  await rest();
  return p;
}
const text = (p: Drawn): string => p.words().join('|').replace(/\u00a0/g, ' ');

/** The post of an own workout, as the server's list has it. */
async function postOf(id: string, n: number, more: Partial<FeedPost> = {}): Promise<FeedPost> {
  const i = feedItemFrom((await readOwnWorkout(id))!.post)!;
  return { id: n, person: 7, v: 1, day: i.day, name: i.name, minutes: i.min, kg: i.kg, records: i.rec, muscles: i.mus, body: i.ex, showAt: null, likes: 0, likers: [], ...more };
}
const withPosts = (posts: FeedPost[]): void => void useFeedStore.setState({ list: { me: { person: 7, name: 'Arjun M.', branch: null, photoV: null, line: null, likesPush: true }, gym: 'Iron House', branches: 1, count: 5, more: false, posts, people: {} } });
const ids = (): number[] => S().list!.posts.map((p) => p.id);
const question = () => useConfirmStore.getState().request;
async function answer(yes: boolean): Promise<void> {
  answerConfirm(question()!.id, yes);
  await rest();
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: NOW });
  phone.reset();
  gymNo += 1;
  Object.assign(h, { own: [own('w1')], sent: [], net: 'offline', result: 'ok', demo: false, params: {} });
  setUnder18Hold(false);
  setTermsPaused(false);
  useFeedNow.setState({ sample: false, view: null });
  await forgetFeed();
  useGymShop.setState({ link: { memberKey: `k${gymNo}`, memberId: 'm1', gymId: `g${gymNo}`, gymName: 'Iron House', joinCode: 'ABC123', name: 'Arjun', brand: null } as never });
  useFeedStore.setState({ gymId: `g${gymNo}`, on: true, state: 'on', onAt: 0 });
});
afterEach(async () => {
  open?.unmount();
  open = null;
  // The send that waits 2 seconds belongs to this test.
  await vi.advanceTimersByTimeAsync(200_000);
  vi.useRealTimers();
});

describe('the finished workout', () => {
  it('hide, then share it again: at once and without internet, and the server gets the last choice', async () => {
    const p = await finished();
    await feedSync.workoutSaved('w1');
    await rest();
    expect(text(p)).toBe('In the Gym feed at 10:00 pm|Hide');
    await p.tap('feed-finish-hide');
    await rest();
    expect(text(p)).toBe('Only you see this workout|Share it');
    expect(S().kept).toEqual(['w1']);
    expect(question()).toBeNull();
    // An edit never brings it back.
    await feedSync.workoutSaved('w1');
    expect(S().outbox.map((x) => x.op)).toEqual(['keep']);
    h.net = 'on';
    await later(2000);
    expect(h.sent).toEqual([{ op: 'keep', id: 'w1' }]);
    expect(text(p)).toBe('Only you see this workout|Share it');
    await p.tap('feed-finish-hide');
    await later(2000);
    expect(h.sent[1]).toEqual({ op: 'show', id: 'w1' });
    expect(text(p)).toBe('In the Gym feed at 10:00 pm|Hide');
  });

  it('a post that the server did not take leaves no row', async () => {
    h.net = 'on';
    h.result = 'none';
    const p = await finished();
    await feedSync.workoutSaved('w1');
    await rest();
    expect(text(p)).toContain('In the Gym feed');
    await later(2000);
    expect(h.sent).toEqual([{ op: 'put', id: 'w1' }]);
    expect(text(p)).toBe('');
  });

  it.each<[string, () => void]>([
    ['no gym', () => useGymShop.setState({ link: null })],
    ['another gym', () => useFeedStore.setState({ gymId: 'other' })],
    ['the switch is off', () => useFeedStore.setState({ on: false, state: 'off' })],
    ['closed by the gym', () => useFeedStore.setState({ state: 'gym_off' })],
    ['under 18', () => setUnder18Hold(true)],
    ['sample data', () => { h.demo = true; }],
  ])('no row here, in the menu or on the page: %s', async (_, set) => {
    set();
    expect(text(await finished())).toBe('');
    for (const start of [menu, page]) {
      const p = await start();
      expect(text(p)).toContain('Delete workout');
      expect(text(p)).not.toContain('Gym feed');
    }
    expect(h.sent).toEqual([]);
  });

  it('the pictures of a test build keep their row, and their Hide goes nowhere', async () => {
    useFeedStore.setState({ on: null, state: null });
    useFeedNow.setState({ sample: true, view: { kind: 'on' } as never });
    const p = await finished();
    expect(text(p)).toBe('In the Gym feed at 10:00 pm|Hide');
    await p.tap('feed-finish-hide');
    expect(text(p)).toBe('Only you see this workout|Share it');
    expect(S().kept).toEqual([]);
  });

  it('finish.tsx draws exactly this row', () => {
    const src = readFileSync(join(__dirname, '../../src/app/session/finish.tsx'), 'utf8');
    expect(src).toContain('const feed = useFeedFinish(id, data?.session.dateISO);');
    expect(src).toContain('{feed ? <FeedFinishLine {...feed} /> : null}');
  });
});

describe.each([['the menu in Profile', menu, 'card-feed-row'], ['the page of the workout', page, 'workout-feed-row']])('%s', (_, start, row) => {
  it('Hide asks first; Cancel changes nothing; yes takes the post out at once; Share asks nothing', async () => {
    h.own = [own('w0'), own('w1')];
    withPosts([await postOf('w1', 11), await postOf('w0', 12), await postOf('w1', 13, { person: 2 })]);
    useFeedStore.setState({ posted: { w1: { showAt: null, at: NOW } }, older: S().list });
    let p = await start();
    expect(p.has(row)).toBe(true);
    await p.tap(HIDE);
    await later(300);
    expect(question()).toMatchObject({ title: 'Hide this workout?', confirmLabel: 'Hide', cancelLabel: 'Cancel' });
    await answer(false);
    expect([S().kept, ids()]).toEqual([[], [11, 12, 13]]);
    p = await start();
    await p.tap(HIDE);
    await later(300);
    await answer(true);
    // The same workout of a gym mate stays.
    expect([S().kept, ids(), S().older!.posts.length]).toEqual([['w1'], [12, 13], 2]);
    p = await start();
    expect(text(p)).not.toContain(HIDE);
    await p.tap(SHARE);
    await later(300);
    expect(question()).toBeNull();
    expect(S().kept).toEqual([]);
    expect(S().outbox.map((x) => [x.op, x.id])).toEqual([['show', 'w1']]);
  });

  it('a row only with a post, kept back, or of the past 7 days and not imported', async () => {
    h.own = [own('week', { day: '2026-12-21' }), own('old', { day: '2026-12-20' }), own('file', { started: NOW - 3_600_000 })];
    expect(text(await start('week'))).toContain(HIDE);
    expect(text(await start('old'))).not.toContain('Gym feed');
    expect(text(await start('file'))).not.toContain('Gym feed');
    useFeedStore.setState({ posted: { old: { showAt: null, at: NOW } }, kept: ['file'] });
    expect(text(await start('old'))).toContain(HIDE);
    expect(text(await start('file'))).toContain(SHARE);
  });
});

describe('the menu of an own post', () => {
  it('finds the workout, asks, and hides that one', async () => {
    h.own = [own('w0'), own('w1')];
    const post = await postOf('w1', 11);
    withPosts([post, await postOf('w0', 12)]);
    const opened: string[] = [];
    expect(await openOwnWorkout(post, (id) => opened.push(id))).toBe(true);
    expect(opened).toEqual(['w1']);
    const end = hideOwnPost(post);
    await rest();
    await vi.waitFor(() => expect(question()).not.toBeNull());
    await answer(true);
    expect(await end).toBe(true);
    expect([S().kept, ids()]).toEqual([['w1'], [12]]);
  });

  it('a workout changed since its post is found; one that is not sure is not hidden', async () => {
    h.own = [own('w0'), own('w1')];
    const post = await postOf('w1', 11);
    withPosts([post, await postOf('w0', 12)]);
    h.own[1]!.kg = 80;
    // No post of this phone: nothing says that this workout is it.
    expect(await hideOwnPost(post)).toBe(false);
    expect([question(), S().kept]).toEqual([null, []]);
    useFeedStore.setState({ posted: { w0: { showAt: null, at: NOW }, w1: { showAt: null, at: NOW } } });
    const opened: string[] = [];
    await openOwnWorkout(post, (id) => opened.push(id));
    expect(opened).toEqual(['w1']);
  });

  it('an answer that still has the hidden post does not bring it back; "Share" does', async () => {
    h.own = [own('w0'), own('w1')];
    const [post, other] = [await postOf('w1', 11), await postOf('w0', 12)];
    withPosts([post, other]);
    useFeedStore.setState({ answerAt: NOW });
    const end = hideOwnPost(post);
    await vi.waitFor(() => expect(question()).not.toBeNull());
    await answer(true);
    await end;
    // The server has not heard of it: its next answer has both.
    withPosts([post, other]);
    const shown = (): number[] => seen(S()).list!.posts.map((p) => p.id);
    expect([ids(), shown()]).toEqual([[11, 12], [12]]);
    await feedSync.show('w1', TODAY);
    expect(shown()).toEqual([11, 12]);
  });

  it('hidden before the phone knew its post: found by its content, never when a shared workout is the same', async () => {
    h.own = [own('w0'), own('w1'), own('twin', { name: 'Push w0' })];
    useFeedStore.setState({ kept: ['w1', 'twin'] });
    await findHiddenPosts([await postOf('w1', 11), await postOf('w0', 12)]);
    expect(S().hiddenPosts).toEqual({ w1: 11 });
  });

  it('the pages: Hide asks after the menu slid away; a workout that is not here says so, with the way to the settings', async () => {
    const act = readFileSync(join(__dirname, '../../src/shop/feed/feedActs.ts'), 'utf8');
    expect(act).toContain('void hideOwnPost(post).then(');
    expect(act).toContain("void openOwnWorkout(post, (id) => router.push({ pathname: '/session/[id]', params: { id } }))");
  });
});
