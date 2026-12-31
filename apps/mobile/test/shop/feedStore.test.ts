/**
 * F153 Gym feed, task 2.6: the feed that the phone keeps, and the photos (design D2.2).
 * Serves "a post that is gone leaves the phone", "phone erased and never set up again", "photo switched off".
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

// One object for both names: the config sends both packages to the same file (mockStubClash.test.ts).
const { mem, files, phone } = vi.hoisted(() => {
  const mem = new Map<string, string>();
  const files = new Map<string, { data: string; at: number }>();
  const phone = {
    default: {
      getItem: async (k: string) => mem.get(k) ?? null,
      setItem: async (k: string, v: string) => void mem.set(k, v),
      removeItem: async (k: string) => void mem.delete(k),
    },
    cacheDirectory: 'cache/',
    EncodingType: { Base64: 'base64' },
    readDirectoryAsync: async (d: string) => [...files.keys()].filter((k) => k.startsWith(d)).map((k) => k.slice(d.length)),
    makeDirectoryAsync: async () => undefined,
    writeAsStringAsync: async (u: string, data: string) => void files.set(u, { data, at: files.size + 1 }),
    getInfoAsync: async (u: string) => (files.has(u) ? { exists: true, modificationTime: files.get(u)!.at } : { exists: false }),
    deleteAsync: async (u: string) => {
      for (const k of [...files.keys()]) if (k === u || (u.endsWith('/') && k.startsWith(u))) files.delete(k);
    },
  };
  return { mem, files, phone };
});
vi.mock('@react-native-async-storage/async-storage', () => phone);
vi.mock('expo-file-system/legacy', () => phone);

import { feedAnswerFrom } from '@/shop/feed/feedAnswer';
import { createFeedFaces, FEED_FACES_MAX, feedFaces, type FaceFs } from '@/shop/feed/feedFaces';
import {
  cappedOutbox,
  cleanFeedBlob,
  EMPTY_FEED,
  FEED_STORAGE_KEY,
  feedForGym,
  forgetFeed,
  switchedOff,
  takeAnswer,
  takeOlder,
  useFeedStore,
  type FeedOut,
} from '@/shop/feed/feedStore';
import type { FeedOnAnswer } from '@/shop/feed/feedTypes';

const NOW = Date.parse('2026-12-28T16:30:00Z');
const post = (id: number, more: object = {}) => ({ id, p: 8, v: 1, day: '2026-12-28', n: `Push ${id}`, m: 52, k: 4250, r: 2, u: 'chest:2', b: 'Row\t\tw\t50x8', ...more });
const raw = (posts: { id: number; v: number }[], more: object = {}) => ({
  state: 'on',
  now: '2026-12-28T16:30:05Z',
  me: { person: 7, name: 'Asha R.', branch: null, photoV: 2, line: null, likesPush: true },
  gym: 'Iron House',
  branches: 1,
  list: posts.map((p) => [p.id, p.v, 0, []]),
  posts,
  people: [[7, 'Asha R.', null, 2], [8, 'Rahul S.', null, 1]],
  photos: [[7, 2, '/9j/AAAA'], [8, 1, '/9j/BBBB']],
  more: true,
  count: 12,
  notice: [],
  rank: [1, 5],
  ...more,
});
const answer = (posts: { id: number; v: number }[], more: object = {}) => feedAnswerFrom(raw(posts, more))!;
const onAnswer = (posts: { id: number; v: number }[], more: object = {}) => answer(posts, more) as FeedOnAnswer;
const S = () => useFeedStore.getState();
const take = (a: ReturnType<typeof answer>, facts: object = {}) => takeAnswer(a, S().epoch, { at: NOW, ...facts });
const saved = () => JSON.parse(mem.get(FEED_STORAGE_KEY)!).state as typeof EMPTY_FEED;
const ids = (l: { posts: { id: number }[] } | null) => l?.posts.map((p) => p.id);
const settle = () => new Promise((r) => setTimeout(r, 0));
const wait = (op: FeedOut['op'], id: string): FeedOut => ({ op, id, day: '2026-12-28', at: NOW });

/** A phone that shares, with something in every part. */
async function full(): Promise<void> {
  await feedForGym('g1');
  await take(answer([post(11), post(12)]), { own: { w: 6, kg: 18400 } });
  useFeedStore.setState({ visited: true, kept: ['w-private'], outbox: [wait('put', 'w1')], likes: { '11': true }, posted: { w0: { showAt: null, at: NOW } }, baseSent: '2026-12-20,1,900', onAt: NOW });
  await settle();
}

beforeEach(async () => {
  await forgetFeed();
  mem.clear();
  files.clear();
});

describe('the newest first answer', () => {
  it('replaces the kept posts whole: a post that is not in it is gone, also from the saved copy', async () => {
    await full();
    expect(ids(S().list)).toEqual([11, 12]);
    await take(answer([post(13), post(12)].map((p) => p), { posts: [post(13)] }));
    await settle();
    expect(ids(S().list)).toEqual([13, 12]);
    expect(ids(saved().list)).toEqual([13, 12]);
    expect(mem.get(FEED_STORAGE_KEY)).not.toContain('Push 11');
  });

  it('an older page stands only in the open page, and a fresh answer closes it', async () => {
    await full();
    expect(takeOlder(onAnswer([post(5), post(4)], { more: false }), S().epoch)).toBe(true);
    await settle();
    expect(ids(S().older)).toEqual([11, 12, 5, 4]);
    expect(ids(S().list)).toEqual([11, 12]);
    expect(mem.get(FEED_STORAGE_KEY)).not.toContain('Push 5');
    await take(answer([post(11)]));
    expect(S().older).toBeNull();
  });

  it('keeps the place, the own numbers it was asked with, and the difference of the two clocks', async () => {
    await full();
    expect([S().rank, S().ownSent, S().clock, S().on, S().count]).toEqual([[1, 5], { w: 6, kg: 18400 }, 5000, true, 12]);
    await take(answer([], { rank: null }));
    expect(S().rank).toBeNull();
    const { rank: _none, ...old } = raw([]);
    await take(feedAnswerFrom(old)!);
    expect(S().rank).toBeUndefined();
  });

  it('a line about a removed post stays until it was read: the server tells it one time', async () => {
    await full();
    await take(answer([], { notice: [{ k: 'removed', by: 'gym', name: 'Push 1', day: '2026-12-20' }] }));
    await take(answer([]));
    await settle();
    expect(saved().notices).toEqual([{ by: 'gym', name: 'Push 1', day: '2026-12-20' }]);
  });

  it('a new phone learns its own posts and hidden workouts; one that may still wait counts as waiting', async () => {
    await feedForGym('g1');
    const mine = { posts: ['old', 'same-day', 'unknown'], kept: ['hidden'] };
    const dayOf = new Map([['old', '2026-12-20'], ['same-day', '2026-12-28']]);
    await take(answer([post(20, { p: 7, w: '2026-12-28T22:00' })], { mine }), { dayOf });
    expect(S().kept).toEqual(['hidden']);
    expect(Object.fromEntries(Object.entries(S().posted).map(([k, v]) => [k, v.showAt]))).toEqual({ old: null, 'same-day': '2026-12-28T22:00', unknown: '2026-12-28T22:00' });
  });
});

describe('what empties the phone', () => {
  it('a switch-off: the posts, the people, the photos and the outbox go; offWaiting, visited and kept stay', async () => {
    await full();
    expect(files.size).toBe(2);
    await switchedOff(true);
    await settle();
    expect(files.size).toBe(0);
    expect(saved()).toMatchObject({ gymId: 'g1', on: false, list: null, outbox: [], likes: {}, posted: {}, ownSent: null, offWaiting: true, visited: true, kept: ['w-private'] });
    expect(mem.get(FEED_STORAGE_KEY)).not.toContain('Rahul');
  });

  it.each([
    ['another gym', () => feedForGym('g2'), 'g2'],
    ['leave, under 18, erase, account deleted', () => forgetFeed(), null],
  ])('%s: everything goes, also what a switch-off keeps', async (_name, act, gymId) => {
    await full();
    useFeedStore.setState({ offWaiting: true });
    await act();
    await settle();
    expect(files.size).toBe(0);
    expect(saved()).toEqual(JSON.parse(JSON.stringify({ ...EMPTY_FEED, gymId })));
  });

  it('the same gym again changes nothing', async () => {
    await full();
    await feedForGym('g1');
    expect(ids(S().list)).toEqual([11, 12]);
  });

  it('a closed state takes the posts and photos away; the switch and what waits stay', async () => {
    await full();
    await take(answer([], { state: 'hold' }));
    expect(S()).toMatchObject({ state: 'hold', on: true, list: null, kept: ['w-private'] });
    expect(S().outbox).toHaveLength(1);
    expect(files.size).toBe(0);
  });

  it('switched off on another phone: the answer "off" empties like the switch here, and nothing waits', async () => {
    await full();
    await take(answer([], { state: 'off' }));
    expect(S()).toMatchObject({ state: 'off', on: false, list: null, outbox: [], offWaiting: false, kept: ['w-private'], count: 12, gym: 'Iron House' });
  });

  it('an answer that was asked for before the switch-off brings nothing back', async () => {
    await full();
    const asked = S().epoch;
    await switchedOff(false);
    expect(await takeAnswer(answer([post(11)]), asked, { at: NOW })).toBe(false);
    expect([S().on, S().list, files.size]).toEqual([false, null, 0]);
  });

  it('while a switch-off waits for internet, no answer opens the feed again', async () => {
    await full();
    await switchedOff(true);
    expect(await take(answer([post(11)]))).toBe(false);
    expect([S().on, S().offWaiting, S().list, files.size]).toEqual([false, true, null, 0]);
  });
});

describe('the photos', () => {
  it('a photo that was switched off goes with the next answer, and a new version replaces the old file', async () => {
    await full();
    expect([...files.keys()].sort()).toEqual(['cache/gym-feed/7-2.jpg', 'cache/gym-feed/8-1.jpg']);
    await take(answer([], { people: [[8, 'Rahul S.', null, null]], photos: [] }));
    expect([...files.keys()]).toEqual(['cache/gym-feed/7-2.jpg']);
    await take(answer([], { me: { person: 7, name: 'Asha R.', photoV: 3 }, people: [], photos: [[7, 3, '/9j/CCCC']] }));
    expect([...files.keys()]).toEqual(['cache/gym-feed/7-3.jpg']);
    expect(await feedFaces.held()).toEqual([[7, 3]]);
    expect(feedFaces.uris()).toEqual({ '7': 'cache/gym-feed/7-3.jpg' });
  });

  it('at most 300, the oldest out first; the folder is read one time after a start', async () => {
    const disk = new Map<string, number>(Array.from({ length: FEED_FACES_MAX }, (_, i): [string, number] => [`${i + 1}-1.jpg`, i + 1]));
    const list = vi.fn(async () => [...disk.keys()]);
    const dir = 'c/gym-feed/';
    const fs: FaceFs = {
      cacheDir: 'c/', list, mkdir: async () => undefined,
      write: async (u) => void disk.set(u.slice(dir.length), 999),
      writtenAt: async (u) => disk.get(u.slice(dir.length)) ?? 0,
      remove: async (u) => void disk.delete(u.slice(dir.length)),
    };
    const faces = createFeedFaces(() => fs);
    await faces.save([{ person: 9001, v: 1, data: '/9j/' }, { person: 9002, v: 1, data: '/9j/' }]);
    expect(disk.size).toBe(FEED_FACES_MAX);
    expect([disk.has('1-1.jpg'), disk.has('2-1.jpg'), disk.has('3-1.jpg'), disk.has('9002-1.jpg')]).toEqual([false, false, true, true]);
    expect(await faces.held()).toHaveLength(FEED_FACES_MAX);
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('a phone that cannot write a photo goes on without it', async () => {
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const no = async (): Promise<never> => Promise.reject(new Error('full'));
    const faces = createFeedFaces(() => ({ cacheDir: 'c/', list: no, mkdir: no, write: no, writtenAt: no, remove: no }));
    await faces.save([{ person: 1, v: 1, data: '/9j/' }]);
    expect(await faces.held()).toEqual([]);
    quiet.mockRestore();
  });
});

describe('the saved copy', () => {
  it('is read back as it was', async () => {
    await full();
    const before = saved();
    expect(cleanFeedBlob(before)).toEqual({ ...before, rank: before.rank });
  });

  it('a broken part starts empty, and a waiting switch-off is not lost with it', () => {
    expect(cleanFeedBlob(null)).toEqual(EMPTY_FEED);
    const b = cleanFeedBlob({ on: 'yes', state: 'on', answerAt: 5, list: { posts: 1 }, outbox: [{ op: 'put' }, wait('keep', 'w9')], kept: ['a', 4], offWaiting: true });
    expect(b).toMatchObject({ on: null, list: null, answerAt: null, outbox: [wait('keep', 'w9')], kept: ['a'], offWaiting: true });
  });

  it('at most 50 items wait; what takes away stays longest', () => {
    const many = [wait('keep', 'k'), ...Array.from({ length: 52 }, (_, i) => wait('put', `p${i}`))];
    const out = cappedOutbox(many);
    expect(out).toHaveLength(50);
    expect([out[0]!.id, out[1]!.id]).toEqual(['k', 'p3']);
  });
});
