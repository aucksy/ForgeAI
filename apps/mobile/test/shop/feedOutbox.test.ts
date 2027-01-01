/**
 * F153 Gym feed, task 2.7: what the phone sends about own workouts, with a pretend server (design D1.10, D1.11, D2.3).
 * Serves "logged without internet", "app closed in the middle", "turned off without internet", "new terms are waiting",
 * "workout with no done set", "old app version", "still works: edit and delete without a feed".
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mem, phone } = vi.hoisted(() => {
  const mem = new Map<string, string>();
  const phone = {
    default: { getItem: async (k: string) => mem.get(k) ?? null, setItem: async (k: string, v: string) => void mem.set(k, v), removeItem: async (k: string) => void mem.delete(k) },
    cacheDirectory: 'cache/',
    EncodingType: { Base64: 'base64' },
    readDirectoryAsync: async () => [],
    makeDirectoryAsync: async () => undefined,
    writeAsStringAsync: async () => undefined,
    getInfoAsync: async () => ({ exists: false }),
    deleteAsync: async () => undefined,
  };
  return { mem, phone };
});
vi.mock('@react-native-async-storage/async-storage', () => phone);
vi.mock('expo-file-system/legacy', () => phone);

import { feedAnswerFrom, feedSendFrom } from '@/shop/feed/feedAnswer';
import type { FeedCall, FeedOnSend, FeedQuestion, FeedSend } from '@/shop/feed/feedApi';
import { createFeedSender, FEED_RETRY_MS, type FeedDeps } from '@/shop/feed/feedSender';
import { FEED_STORAGE_KEY, forgetFeed, useFeedStore } from '@/shop/feed/feedStore';
import type { FeedAnswer, FeedSendAnswer } from '@/shop/feed/feedTypes';
import { GymJobStopped } from '@/shop/gymJobStopped';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** The true time: Monday 28 December, 18:30 in India. */
const START = Date.parse('2026-12-28T13:00:00Z');
const TONIGHT = '2026-12-28T22:00';

interface W { id: string; day: string; ended: number; kg: number; sets: boolean }
let real = START;
let wrong = 0; // The phone's clock minus the true time.
let works: W[] = [];
let calls: [string, unknown][] = [];
let online = true;
let missing = false;
let result: Record<string, string> = {};
let state = 'on';
let mine: { posts: string[]; kept: string[] } = { posts: [], kept: [] };
let gym: { key: string; gymId: string } | null = { key: 'k1', gymId: 'g1' };
let demo = false;
let under18 = false;
let terms = false;
let later: { fn: () => void; ms: number } | null = null;
let onLine: 'ok' | 'LINE' = 'ok';
let during: (() => Promise<void>) | null = null;

const S = () => useFeedStore.getState();
const settle = async () => { for (let i = 0; i < 30; i += 1) await new Promise((r) => setTimeout(r, 0)); };
const nowText = () => new Date(real).toISOString().slice(0, 19) + 'Z';
const answer = (q?: FeedQuestion): FeedAnswer =>
  feedAnswerFrom(
    state === 'on'
      ? { state, now: nowText(), me: { person: 7, name: 'Asha R.' }, gym: 'Iron House', branches: 1, list: [], posts: [], people: [], photos: [], count: 3, notice: [], ...(q?.mine ? { mine } : {}) }
      : { state, gym: 'Iron House', count: 3, name: 'Asha R.' },
  )!;
async function server<T>(fn: string, sent: unknown, give: () => T | 'CLOSED' | 'LINE'): Promise<FeedCall<T>> {
  calls.push([fn, sent]);
  if (missing) return { ok: false, why: 'missing' };
  if (!online) return { ok: false, why: 'failed' };
  const a = give();
  if (a === 'CLOSED' || a === 'LINE') return { ok: false, why: a as 'CLOSED' | 'LINE' };
  return { ok: true, data: a as T };
}
const deps: FeedDeps = {
  now: () => real + wrong,
  gym: async () => gym,
  isDemo: async () => demo,
  under18: () => under18,
  termsWait: () => terms,
  begin: (key) => async () => { if (gym?.key !== key) throw new GymJobStopped(); },
  saved: async (id) => { const w = works.find((x) => x.id === id); return w ? { day: w.day, newest: works[works.length - 1] === w } : null; },
  workout: async (id) => {
    const w = works.find((x) => x.id === id);
    const hook = during; during = null; await hook?.();
    if (!w) return null;
    const sets = w.sets ? [{ weightKg: w.kg, reps: 1, isWarmup: false }] : [];
    return { endedAt: w.ended, post: { id, day: w.day, name: `Push ${id}`, minutes: 60, records: 0, exercises: [{ name: 'Bench Press', key: 'bench', logType: 'weight_reps', loadMode: 'one', muscles: { primary: ['chest'], secondary: [] }, sets }] } };
  },
  history: async () => ({
    all: works.map((w) => ({ id: w.id, dateISO: w.day })),
    weeks: works.map((w) => ({ sessionId: w.id, dateISO: w.day, durationSec: 3600, volumeKg: w.kg, reps: 1 })),
    lifted: works.map((w) => ({ sessionId: w.id, dateISO: w.day, liftedKg: w.kg, sets: 1 })),
    records: [],
  }),
  ask: (_k, q) => server('ask', q, () => answer(q)),
  on: (_k, me) => server('on', me, () => (onLine === 'LINE' && me.line != null ? 'LINE' : (state = 'on', answer()))),
  off: () => server('off', null, () => true as const),
  send: (_k, s) =>
    server<FeedSendAnswer>('send', s, () => {
      if (state !== 'on' && !s.items.some((x) => x.op === 'drop' || x.op === 'keep')) return 'CLOSED';
      const done = s.items.map((x) => {
        const r = result[x.id] ?? 'ok';
        return [x.id, r, 1, 1, r === 'ok' && x.op !== 'drop' && x.op !== 'keep' ? TONIGHT : null];
      });
      return feedSendFrom({ done, now: nowText() })!;
    }),
  like: async () => ({ ok: true, data: [] }),
  later: (fn, ms) => { later = { fn, ms }; },
};
let sync = createFeedSender(deps);
/** The app closed and opened again: the same saved store, a new sender. */
const restart = () => { later = null; sync = createFeedSender(deps); return sync.wake(); };
const tick = async () => { const l = later; later = null; l?.fn(); await settle(); };
const save = async (id: string, more: Partial<W> = {}) => { works.push({ id, day: '2026-12-28', ended: real + wrong, kg: 100, sets: true, ...more }); await sync.workoutSaved(id); };
const sends = () => calls.filter(([f]) => f === 'send').map(([, s]) => s as FeedSend);
const last = () => sends()[sends().length - 1];
const ops = (s: FeedSend) => s.items.map((x) => `${x.op} ${x.id}`);
/** The number of workouts and the kg of this week in a text of numbers. */
const nums = (sum?: string) => { const p = sum!.split(';'); return `${p[0].split(',')[0]} / ${p[p.length - 1].split(',')[2]}`; };
const on = (more: object = {}) => useFeedStore.setState({ gymId: 'g1', on: true, state: 'on', onAt: START - 10 * DAY + wrong, baseSent: '', ...more });

beforeEach(async () => {
  await forgetFeed();
  mem.clear();
  real = START; wrong = 0; works = []; calls = []; online = true; missing = false; result = {}; state = 'on'; mine = { posts: [], kept: [] };
  gym = { key: 'k1', gymId: 'g1' }; demo = false; under18 = false; terms = false; later = null; onLine = 'ok'; during = null;
  sync = createFeedSender(deps);
  on();
});

describe('an own workout', () => {
  it('saved, edited, hidden, shown and deleted: each goes 2 seconds later, and the save makes no call', async () => {
    await save('a');
    expect(calls).toEqual([]);
    expect(later!.ms).toBe(2000);
    await tick();
    expect(ops(last())).toEqual(['put a']);
    expect(last().items[0]).toMatchObject({ day: '2026-12-28', name: 'Push a', min: 60, kg: 100, ex: 'Bench Press\tbench\tw\t100x1' });
    expect(S().posted.a.showAt).toBe(TONIGHT);
    await sync.workoutSaved('a'); await tick();
    expect(ops(last())).toEqual(['edit a']);
    await sync.hide('a', '2026-12-28'); await tick();
    expect(last().items).toEqual([{ op: 'keep', id: 'a', day: '2026-12-28' }]);
    expect(S().kept).toEqual(['a']);
    await sync.show('a', '2026-12-28'); await tick();
    expect(ops(last())).toEqual(['show a']);
    expect(S().kept).toEqual([]);
    works = []; await sync.workoutDeleted('a'); await tick();
    expect(ops(last())).toEqual(['drop a']);
    expect(S().posted).toEqual({});
    expect(S().outbox).toEqual([]);
  });

  it('three saves without internet go out in one call at the next start, in their order', async () => {
    online = false;
    for (const id of ['a', 'b', 'c']) await save(id);
    await tick();
    online = true; calls = [];
    expect(await restart()).toBe('sent');
    expect(sends().map(ops)).toEqual([['put a', 'put b', 'put c']]);
    expect(await restart()).toBe('nothing');
    expect(sends()).toHaveLength(1);
  });

  it('the app closed in the middle: the item is saved on the phone and goes one time at the next start', async () => {
    await save('a'); await settle();
    expect(JSON.parse(mem.get(FEED_STORAGE_KEY)!).state.outbox).toMatchObject([{ op: 'put', id: 'a' }]);
    await restart(); await restart();
    expect(sends().map(ops)).toEqual([['put a']]);
  });

  it('kept private: an edit sends nothing', async () => {
    on({ kept: ['a'] });
    await save('a');
    expect(S().outbox).toEqual([]);
    expect(later).toBeNull();
  });

  it('no done set left: the post goes', async () => {
    await save('a'); await tick();
    works[0].sets = false; await sync.workoutSaved('a'); await tick();
    expect(ops(last())).toEqual(['drop a']);
  });

  it('a workout from before the switch, or an edited one that is not the newest, can only change a post', async () => {
    result = { old: 'none', imported: 'none' };
    await save('old', { ended: START - 11 * DAY, day: '2026-12-17' }); await tick();
    expect(ops(last())).toEqual(['edit old']);
    works = [{ id: 'imported', day: '2026-12-27', ended: START - DAY, kg: 50, sets: true }, { id: 'x', day: '2026-12-27', ended: START, kg: 1, sets: true }];
    await sync.workoutSaved('imported'); await tick();
    expect(ops(last())).toEqual(['edit imported']);
  });

  it('12 items: 10 in one call, then 2', async () => {
    online = false;
    for (let i = 0; i < 12; i += 1) await save(`w${i}`);
    online = true;
    await restart();
    expect(sends().map((s) => s.items.length)).toEqual([10, 2]);
  });

  it('hidden while the send is being made: its text never leaves', async () => {
    await save('a');
    during = () => sync.hide('a', '2026-12-28');
    await tick();
    expect(sends().map(ops)).toEqual([['keep a']]);
    expect(nums(last().sum)).toBe('0 / 0');
  });
});

describe('what may not go', () => {
  const blocks: [string, () => void][] = [
    ['terms wait', () => { terms = true; }],
    ['under 18', () => { under18 = true; }],
    ['the switch is not known, and the server is closed', () => { useFeedStore.setState({ on: null, onAt: null }); terms = true; }],
  ];
  it.each(blocks)('%s: no workout and no number; a drop and a keep go', async (_n, block) => {
    await save('a'); await save('b'); block();
    await tick();
    expect(sends()).toEqual([]);
    await sync.workoutDeleted('x'); await sync.hide('b', '2026-12-28'); await tick();
    expect(sends()).toEqual([{ items: [{ op: 'drop', id: 'x', day: '2026-12-28' }, { op: 'keep', id: 'b', day: '2026-12-28' }] }]);
    expect(S().outbox.map((o) => o.id)).toEqual(['a']);
  });
  it.each(blocks)('%s: a switch-off goes', async (_n, block) => {
    block();
    expect(await sync.turnOff()).toBe('off');
    expect(calls.map(([f]) => f)).toEqual(['off']);
  });

  it('after the terms: the workout goes, and the numbers without the hidden one', async () => {
    await save('a'); await save('b'); terms = true;
    await sync.hide('b', '2026-12-28'); await tick();
    terms = false; await sync.wake();
    expect(ops(last())).toEqual(['put a']);
    expect(nums((last().items[0] as { sum?: string }).sum)).toBe('1 / 100');
  });

  it('the switch is off: nothing is written down and nothing goes', async () => {
    useFeedStore.setState({ on: false });
    await save('a'); await sync.workoutDeleted('a'); await sync.wake();
    expect([S().outbox, calls, later]).toEqual([[], [], null]);
  });

  it('no gym, or sample data: nothing', async () => {
    gym = null; await save('a'); await sync.workoutDeleted('a'); await sync.wake();
    gym = { key: 'k1', gymId: 'g1' }; demo = true; await save('b'); await sync.wake();
    expect([S().outbox, calls]).toEqual([[], []]);
  });

  it('a gym server without the feed: quiet, one question, nothing kept', async () => {
    useFeedStore.setState({ on: null, onAt: null }); missing = true;
    await save('a'); await tick(); await save('b'); await tick();
    expect(calls.map(([f]) => f)).toEqual(['ask']);
    expect(S().outbox).toEqual([]);
  });

  it('another gym while the send is being made: it does not go', async () => {
    await save('a');
    during = async () => { gym = { key: 'k2', gymId: 'g2' }; };
    await tick();
    expect(sends()).toEqual([]);
  });
});

describe('a phone that does not know the switch', () => {
  it('asks first with `mine`, and the hidden ones are out of all numbers', async () => {
    useFeedStore.setState({ on: null, onAt: null });
    works = [{ id: 'hidden', day: '2026-12-28', ended: START - HOUR, kg: 7, sets: true }];
    mine = { posts: [], kept: ['hidden'] };
    await save('a'); await tick();
    expect(calls.map(([f]) => f)).toEqual(['ask', 'send']);
    expect(calls[0][1]).toEqual({ posts: [], faces: [], mine: true });
    expect(ops(last())).toEqual(['put a']);
    expect([nums(last().sum), last().base]).toEqual(['0 / 0', '']);
  });
  it('the same when Feed was opened first: "on" is known, the hidden ones are not', async () => {
    useFeedStore.setState({ onAt: null }); mine = { posts: [], kept: ['hidden'] };
    works = [{ id: 'hidden', day: '2026-12-28', ended: START - HOUR, kg: 7, sets: true }];
    await save('a'); await tick();
    expect(calls.map(([f]) => f)).toEqual(['ask', 'send']);
    expect(nums(last().sum)).toBe('0 / 0');
  });
  it('the switch is off there: nothing goes, the outbox is empty', async () => {
    useFeedStore.setState({ on: null, onAt: null }); state = 'off';
    await save('a'); await tick();
    expect(calls.map(([f]) => f)).toEqual(['ask']);
    expect([S().on, S().outbox]).toEqual([false, []]);
  });
});

describe('the numbers', () => {
  it('the person: without what waits; an item: what was sent before it and itself, never what stands behind it', async () => {
    works = [{ id: 'past', day: '2026-12-28', ended: START - 20 * DAY, kg: 1, sets: true }, { id: 'private', day: '2026-12-28', ended: START, kg: 500, sets: true }];
    on({ kept: ['private'] });
    await save('a', { kg: 10 }); await tick();
    await save('b', { kg: 100 }); await save('c', { kg: 1000 }); await tick();
    expect(last().items.map((x) => nums((x as { sum?: string }).sum))).toEqual(['3 / 111', '4 / 1111']);
    expect(nums(last().sum)).toBe('1 / 1');
    expect(last().base).toBe('2026-12-28,1,1');
  });

  it('a change with 2 waiting posts sends an edit for each, with its right numbers', async () => {
    await save('a', { kg: 10 }); await save('b', { kg: 100 }); await save('c', { kg: 1000 }); await tick();
    await sync.hide('a', '2026-12-28'); await tick();
    expect(ops(last())).toEqual(['keep a', 'edit b', 'edit c']);
    expect(last().items.slice(1).map((x) => nums((x as { sum?: string }).sum))).toEqual(['1 / 100', '2 / 1100']);
  });

  it('a post counts for the person from the moment it shows', async () => {
    await save('a', { kg: 10 }); await tick();
    real = START + 4 * HOUR; // 22:30
    await save('b', { kg: 100 }); await tick();
    expect(nums(last().sum)).toBe('1 / 10');
  });

  it.each([-3 * HOUR, 3 * HOUR])('a phone clock that is wrong by %i ms gives the same texts', async (ms) => {
    const run = async (by: number) => {
      await forgetFeed(); works = []; calls = []; real = START; wrong = by; on();
      sync = createFeedSender(deps);
      await save('a', { kg: 10 }); await tick();
      for (const at of [2 * HOUR, 4 * HOUR]) { real = START + at; await save(`b${at}`, { kg: 100 }); await tick(); }
      return sends();
    };
    expect(await run(ms)).toEqual(await run(0));
  });

  it('an import alone: one send without items at the next start', async () => {
    works = [{ id: 'imp', day: '2026-12-20', ended: START - 8 * DAY, kg: 900, sets: true }];
    await sync.wake(); await sync.wake();
    expect(sends()).toHaveLength(1);
    expect(last()).toMatchObject({ items: [], base: '2026-12-20,1,900' });
    expect(nums(last().sum)).toBe('1 / 0');
  });

  it.each(['many', 'old'])('"%s": the workout goes into `base`', async (r) => {
    result = { a: r };
    await save('a', { kg: 10 }); await tick();
    expect(last().base).toBe('');
    await sync.wake();
    expect(last()).toMatchObject({ items: [], base: '2026-12-28,1,10' });
    expect(S().posted).toEqual({});
  });
});

describe('off and on', () => {
  const me = { terms: '2026-12-28', photo: null, line: 'Bio', post: null, show: true };
  it('off without internet: gone here at once, told at the next start, one time', async () => {
    await save('a'); online = false;
    expect(await sync.turnOff()).toBe('waits');
    expect([S().on, S().outbox, S().offWaiting]).toEqual([false, [], true]);
    await save('b');
    online = true; calls = [];
    await restart(); await restart();
    expect(calls.map(([f]) => f)).toEqual(['off']);
    expect(S().offWaiting).toBe(false);
  });

  it('on again: the waiting off goes first, and a workout hidden before stays out of `sum` and `base`', async () => {
    await save('a', { kg: 10 }); await save('b', { kg: 100 }); await tick();
    await sync.hide('a', '2026-12-28'); await tick();
    online = false; await sync.turnOff(); online = true; calls = []; onLine = 'LINE';
    expect(await sync.turnOn({ ...me, post: 'b' })).toBe('on');
    expect(calls.map(([f]) => f)).toEqual(['off', 'on', 'on']);
    const sent = calls[2][1] as FeedOnSend;
    expect([sent.line, sent.post!.id, nums(sent.post!.sum), nums(sent.sum), sent.base]).toEqual([null, 'b', '1 / 100', '0 / 0', '']);
    expect([S().on, S().onAt, S().kept]).toEqual([true, START, ['a']]);
    real += HOUR;
    await save('c', { kg: 1000 }); await tick();
    expect(last().base).toBe('2026-12-28,1,100');
    expect(ops(last())).toEqual(['put c']);
  });

  it('shown again after off and on: the server does not know it, so it goes as a new one', async () => {
    works = [{ id: 'a', day: '2026-12-28', ended: START, kg: 10, sets: true }];
    on({ kept: ['a'] }); result = { a: 'none' };
    await sync.show('a', '2026-12-28'); later = null; const wake = sync.wake(); await settle(); await wake;
    expect(sends().map(ops).slice(0, 2)).toEqual([['show a'], ['put a']]);
  });
});

describe('when it does not work', () => {
  it('again after 1 minute; the third failure waits for the next start', async () => {
    online = false;
    await save('a'); await tick();
    expect(later!.ms).toBe(FEED_RETRY_MS);
    await tick(); await tick();
    expect(later).toBeNull();
    expect(sends()).toHaveLength(3);
    await save('b'); await tick();
    expect(sends()).toHaveLength(3);
    online = true; await sync.wake();
    expect(ops(last())).toEqual(['put a', 'put b']);
  });

  it('CLOSED: it waits and goes at the next start; after 7 days it is dropped', async () => {
    state = 'no_plan';
    await save('a'); await tick();
    expect(S().outbox.map((o) => o.id)).toEqual(['a']);
    state = 'on'; await sync.wake();
    expect(S().outbox).toEqual([]);
    state = 'no_plan'; await save('b'); await tick();
    real = START + 8 * DAY; await sync.wake();
    expect(S().outbox).toEqual([]);
  });

  it('switched off on another phone: after one CLOSED no workout goes any more', async () => {
    state = 'off';
    await save('a'); await tick(); await save('b'); await tick(); await sync.wake();
    expect(sends()).toHaveLength(1);
    expect(S().on).toBe(false);
  });
});
