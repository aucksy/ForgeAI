/**
 * R-1405 (F617): when and how the phone asks our server for MettleUp Plus for life. The first half runs the app's own
 * plusServer (the call itself), the second half its own planSync with a made-up server and made-up workouts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { LifeAnswer, LifeRow } from '@/plan/plusForLife';

const h = vi.hoisted(() => ({
  extra: {} as Record<string, unknown>,
  url: 'https://live.example',
  iphone: false,
  account: { userId: 'me' } as { userId: string } | null,
  session: { user: { id: 'me' } } as { user: { id: string } } | null,
  rpc: null as unknown as ReturnType<typeof import('vitest').vi.fn>,
  reply: { data: null as unknown, error: null as { code?: string; message: string } | null },
  /** The second half: the workouts of the phone and the server. */
  rows: [] as LifeRow[],
  answer: null as null | ((body: { p_workouts: unknown[]; p_shown: boolean }) => Promise<{ data: unknown; error: { message: string } | null }>),
}));
// react-native and async-storage are ONE file in vitest.config.ts (the native stub), so both stand-ins are one object.
const fakeRN = vi.hoisted(() => ({
  AppState: { addEventListener: () => ({ remove: () => {} }) },
  Platform: { OS: 'android' },
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));
vi.mock('expo-constants', () => ({ default: { get expoConfig() { return { extra: h.extra }; } } }));
vi.mock('react-native', () => fakeRN);
vi.mock('@react-native-async-storage/async-storage', () => fakeRN);
vi.mock('@/lib/onIphone', () => ({ onIphone: () => h.iphone }));
vi.mock('@/db', () => ({ initDb: async () => undefined }));
vi.mock('@/cloud/config', () => ({ isCloudConfigured: () => true, get SUPABASE_URL() { return h.url; } }));
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: async () => h.account }));
vi.mock('@/cloud/session', () => ({ isCloudActive: async () => h.account != null }));
vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    rpc: (...a: unknown[]) => {
      h.rpc(...a);
      return { abortSignal: async () => (h.answer ? h.answer(a[1] as { p_workouts: unknown[]; p_shown: boolean }) : h.reply) };
    },
    auth: { getSession: async () => ({ data: { session: h.session }, error: null }) },
  }),
}));
vi.mock('@/shop/gymStore', () => ({ useGymShop: { getState: () => ({ link: null }), subscribe: () => () => {} } }));
vi.mock('@/shop/membershipQa', () => ({ startQaDesk: () => undefined }));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({ useActiveWorkout: { getState: () => ({ active: false, hydrated: true }), subscribe: () => () => {} } }));
vi.mock('@/plan/plusForLifeRead', async () => {
  const { lifeCounted } = await import('@/plan/plusForLife');
  return { readLifeRows: async (since: string, lifeFrom: number | null) => lifeCounted(h.rows, since, lifeFrom) };
});

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 11, 28, 6, 0, 0);
const rows = (n: number, day = '2026-12-24'): LifeRow[] =>
  Array.from({ length: n }, (_, i) => ({ id: `w${i}`, source: 'manual', dateISO: day, startedAt: T0 - 4 * DAY + i * HOUR + 1_234, endedAt: T0 - 4 * DAY + i * HOUR + 9_999, workingSets: 2 }));

let store: typeof import('@/plan/memberPlanStore');
let server: typeof import('@/plan/plusServer');
let sync: typeof import('@/plan/planSync');

/** Fresh modules, so the launch's memory (the previous try) starts empty. */
beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ['Date'], now: T0 });
  h.extra = {};
  h.url = 'https://live.example';
  h.iphone = false;
  h.account = { userId: 'me' };
  h.session = { user: { id: 'me' } };
  h.rpc = vi.fn();
  h.reply = { data: null, error: null };
  h.answer = null;
  h.rows = [];
  store = await import('@/plan/memberPlanStore');
  server = await import('@/plan/plusServer');
  sync = await import('@/plan/planSync');
});

// The next test starts at T0 again: a second useFakeTimers keeps the time that the test before it had set.
afterEach(() => {
  vi.useRealTimers();
});

describe('the call', () => {
  const row = { i: 'w1', s: 1, e: 2 };
  it('has the right name and body, and its answer is read', async () => {
    h.reply.data = { ok: true, state: 'given', givenOn: '2027-01-06', show: true };
    expect(await server.askPlusLife([row], false)).toEqual({ state: 'given', givenOn: '2027-01-06', show: true });
    expect(h.rpc).toHaveBeenCalledWith('member_plus_life_ask', { p_workouts: [row], p_shown: false });
  });
  it('an unknown function and a broken answer are no answer', async () => {
    h.reply = { data: null, error: { code: 'PGRST202', message: 'not found' } };
    expect(await server.askPlusLife([row], false)).toBeNull();
    h.reply = { data: { ok: true, state: 'later' }, error: null };
    expect(await server.askPlusLife([row], false)).toBeNull();
  });
  it('signed out or no account: sends nothing', async () => {
    h.account = null;
    expect(await server.askPlusLife([row], false)).toBeNull();
    expect(h.rpc).not.toHaveBeenCalled();
  });
  it('a test build of the app never asks the live server', async () => {
    store.setQaPlanBuild(true);
    expect(await server.askPlusLife([row], false)).toBeNull();
    expect(await server.lifeUserId()).toBeUndefined();
    store.applyQaPlan({ life: 'open' });
    expect(await server.lifeUserId()).toBe('qa');
    expect(await server.askPlusLife([row], false)).toMatchObject({ state: 'open' });
    expect(h.rpc).not.toHaveBeenCalled();
  });
});

describe('a test build on its own small server (part u1405real)', () => {
  const row = { i: 'w1', s: 1, e: 2 };
  beforeEach(() => {
    h.url = 'http://10.0.2.2:54321';
    store.setQaPlanBuild(true);
    h.reply.data = { ok: true, state: 'given', givenOn: '2027-01-06', show: true };
  });
  it('asks the real function as the account that is signed in', async () => {
    expect(await server.lifeUserId()).toBe('me');
    expect(await server.askPlusLife([row], false)).toMatchObject({ state: 'given' });
    expect(h.rpc).toHaveBeenCalledTimes(1);
  });
  it('a link with a made-up answer still wins, and nobody signed in is "could not tell"', async () => {
    h.account = null;
    h.session = null;
    expect(await server.lifeUserId()).toBeUndefined();
    store.applyQaPlan({ life: 'open' });
    expect(await server.lifeUserId()).toBe('qa');
    expect(await server.askPlusLife([row], false)).toMatchObject({ state: 'open' });
    expect(h.rpc).not.toHaveBeenCalled();
  });
});

describe('the ask', () => {
  const open = (since = '2026-12-01'): LifeAnswer => ({ state: 'open', since, promise: true });
  const given: LifeAnswer = { state: 'given', givenOn: '2026-12-28', show: true };
  /** What each ask sent: how many workouts, and whether the page was shown. */
  let sent: [number, boolean][];
  const answers = (f: (n: number, shown: boolean) => LifeAnswer | null | Promise<LifeAnswer | null>): void => {
    h.answer = async (body) => {
      sent.push([body.p_workouts.length, body.p_shown]);
      const a = await f(body.p_workouts.length, body.p_shown);
      return a ? { data: { ok: true, ...a }, error: null } : { data: null, error: { message: 'offline' } };
    };
  };
  const kept = () => store.useMemberPlan.getState();
  beforeEach(() => {
    sent = [];
  });

  it('no kept answer: an empty list first, then the 4 workouts at once (a new phone, workouts from before this version)', async () => {
    h.rows = rows(4);
    answers((n) => (n >= 4 ? given : open()));
    await sync.followPlusLife('start');
    expect(sent).toEqual([[0, false], [4, false]]);
    expect(kept()).toMatchObject({ gift: { by: 'me', givenOn: '2026-12-28' }, giftShow: true });
  });
  it('the 4th workout on iPhone: the server is asked and the gift is kept, and nothing about it is shown', async () => {
    h.iphone = true;
    h.rows = rows(4);
    store.noteLifeAnswer(open(), 'me');
    answers((n) => (n >= 4 ? given : open()));
    await sync.followPlusLife('finish');
    expect(sent).toEqual([[4, false]]);
    expect(kept()).toMatchObject({ gift: { by: 'me', givenOn: '2026-12-28' }, giftShow: true });
    expect(store.memberAccessNow().why).toBe('off');
    expect(store.lifePageDue()).toBe(false);
    h.iphone = false; // the same kept gift on Android: the page is due
    expect(store.lifePageDue()).toBe(true);
  });
  it('R-1409: "off" while Plus comes from a gym, then the plan ends: no page before, the page after', async () => {
    h.rows = rows(4);
    answers(() => ({ state: 'off', since: '2026-12-01', promise: false }));
    await sync.followPlusLife('start');
    expect(sent.at(-1)).toEqual([4, false]);
    expect(kept().gift).toBeNull();
    expect(store.lifePageDue()).toBe(false);
    sent = [];
    answers(() => given); // the gym plan ended
    await sync.followPlusLife('start');
    expect(sent[0]).toEqual([4, false]);
    expect(store.lifePageDue()).toBe(true);
  });
  it('an earlier first day asks again', async () => {
    h.rows = [...rows(3, '2026-11-05'), ...rows(4).slice(3)];
    store.noteLifeAnswer(open('2026-12-01'), 'me');
    answers((n) => (n >= 4 ? given : open('2026-11-01')));
    await sync.followPlusLife('finish');
    expect(sent).toEqual([[1, false], [4, false]]);
  });
  it('fewer than 4: one ask, and a second front inside 1 hour asks nothing', async () => {
    h.rows = rows(2);
    answers(() => open());
    await sync.followPlusLife('start');
    await sync.followPlusLife('front');
    expect(sent).toHaveLength(1);
    vi.setSystemTime(T0 + HOUR);
    await sync.followPlusLife('front');
    expect(sent).toHaveLength(2);
  });
  it('a finish and brought-back workouts ask at once', async () => {
    h.rows = rows(1);
    answers(() => open());
    await sync.followPlusLife('start');
    await sync.followPlusLife('finish');
    await sync.followPlusLife('broughtBack');
    expect(sent).toHaveLength(3);
  });
  it('full asks nothing for 24 hours', async () => {
    h.rows = rows(4);
    store.noteLifeAnswer({ state: 'full', since: '2026-12-01', promise: false }, 'me');
    answers(() => ({ state: 'full', since: '2026-12-01', promise: false }));
    for (const r of ['start', 'front', 'finish', 'signin'] as const) await sync.followPlusLife(r);
    expect(sent).toEqual([]);
    vi.setSystemTime(T0 + DAY);
    await sync.followPlusLife('front');
    expect(sent).toEqual([[4, false]]);
  });
  it('a gift not shown yet asks nothing; shown, it is told to the server; then it never asks', async () => {
    store.noteLifeAnswer(given, 'me');
    answers((_n, shown) => ({ ...given, show: !shown }) as LifeAnswer);
    await sync.followPlusLife('start');
    expect(sent).toEqual([]);
    store.lifeShown();
    await sync.followPlusLife('front');
    expect(sent).toEqual([[0, true]]);
    expect(kept().giftTold).toBe(true);
    await sync.followPlusLife('finish');
    expect(sent).toHaveLength(1);
  });
  it('a finish during an ask asks once more', async () => {
    h.rows = rows(1);
    let go: () => void = () => undefined;
    const wait = new Promise<void>((r) => (go = r));
    answers(async () => {
      if (sent.length === 1) await wait;
      return open();
    });
    const first = sync.followPlusLife('start');
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    await sync.followPlusLife('finish');
    await sync.followPlusLife('front');
    go();
    await first;
    expect(sent).toHaveLength(2);
  });
  it('a late answer after a sign-out is thrown away', async () => {
    h.rows = rows(4);
    answers(() => {
      h.account = null;
      h.session = null;
      return given;
    });
    await sync.followPlusLife('finish');
    expect(kept()).toMatchObject({ gift: null, giftAsk: null });
  });
  it('sign-out and another account: the gift goes; "could not tell" keeps it', async () => {
    answers(() => null);
    store.noteLifeAnswer(given, 'me');
    h.session = null; // the account is kept, its sign-in could not be read: offline
    await sync.followPlusLife('front');
    expect(kept().gift).not.toBeNull();
    h.account = { userId: 'other' };
    h.session = { user: { id: 'other' } };
    await sync.followPlusLife('signin');
    expect(kept().gift).toBeNull();
  });
  it('no answer changes nothing', async () => {
    store.noteLifeAnswer(open(), 'me');
    const before = kept().giftAsk;
    answers(() => null);
    await sync.followPlusLife('finish');
    expect(kept().giftAsk).toEqual(before);
  });
  it('delete and sign in again: the 4 old workouts do not count, 4 new ones do', async () => {
    h.rows = rows(4);
    store.noteLifeAnswer(given, 'me');
    store.lifeGone();
    store.dropGiftUnless(null);
    expect(kept()).toMatchObject({ gift: null, lifeFrom: T0 });
    answers((n) => (n >= 4 ? given : open()));
    await sync.followPlusLife('signin');
    expect(sent).toEqual([[0, false]]);
    h.rows = [...h.rows, ...rows(4).map((r) => ({ ...r, id: `new-${r.id}`, dateISO: '2026-12-29', startedAt: r.startedAt + 5 * DAY, endedAt: (r.endedAt ?? 0) + 5 * DAY }))];
    await sync.followPlusLife('finish');
    expect(sent).toEqual([[0, false], [4, false]]);
  });
  it('a deletion with no gift writes nothing', () => {
    store.lifeGone();
    expect(kept().lifeFrom).toBeNull();
  });
});

describe('the delete question', () => {
  it('still works: deleting the account: the same words without the gift, one more sentence with it', async () => {
    const { ACCOUNT_WORDS, deleteAccountBody } = await import('@/cloud/accountWords');
    expect(deleteAccountBody(null)).toBe(ACCOUNT_WORDS.deleteBody);
    expect(deleteAccountBody(null, true)).toBe(`${ACCOUNT_WORDS.deleteBody} You also lose MettleUp Plus for life.`);
    expect(deleteAccountBody('apple', true).endsWith('You also lose MettleUp Plus for life.')).toBe(true);
    expect(store.deleteTakesLife()).toBe(false);
    store.noteLifeAnswer({ state: 'given', givenOn: '2026-12-28', show: true }, 'me');
    expect(store.deleteTakesLife()).toBe(true);
  });
});

describe('no free-month pop-up just before the gift', () => {
  it('waits for the ask at the start, at most 8 seconds, and not at all once it is over', async () => {
    const busy = await import('@/plan/plusForLifeBusy');
    expect(busy.useLifeBusy.getState().busySince).toBe(T0);
    expect(busy.lifeBusyLeft(T0, T0)).toBe(8_000);
    expect(busy.lifeBusyLeft(T0, T0 + 7_999)).toBe(1);
    expect(busy.lifeBusyLeft(T0, T0 + 8_000)).toBe(0);
    expect(busy.lifeBusyLeft(T0, T0 - DAY)).toBe(8_000);
    busy.lifeAskSettled();
    expect(busy.useLifeBusy.getState().busySince).toBeNull();
    expect(busy.lifeBusyLeft(null, T0)).toBe(0);
  });
});
