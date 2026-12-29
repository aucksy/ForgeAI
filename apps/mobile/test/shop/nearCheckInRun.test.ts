/**
 * R-1208 (F221) tasks 3.4, 3.9 and 3.14: check-in by location at work, with a pretend phone, a pretend gym server and a
 * pretend clock (design D6, D9). Made-up gym, made-up places. A "new app start" is a fresh copy of the module over the
 * same kept values.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  type Fn = (...a: never[]) => void;
  const store = <T extends object>(first: T) => {
    const subs = new Set<(s: T, p: T) => void>();
    const box = { s: first, subs };
    return {
      box,
      getState: () => box.s,
      subscribe: (f: (s: T, p: T) => void) => {
        subs.add(f);
        return () => void subs.delete(f);
      },
      set: (p: Partial<T>) => {
        const prev = box.s;
        box.s = { ...prev, ...p };
        for (const f of [...subs]) f(box.s, prev);
      },
    };
  };
  const p = {
    now: 0,
    timers: [] as { id: number; at: number; f: () => void }[],
    nextId: 1,
    meta: new Map<string, string>(),
    /** Set = the storage of the phone fails after this many writes. */
    writesLeft: null as number | null,
    savedStarts: new Set<number>(),
    account: null as string | null,
    under18: false,
    demo: false,
    qa: false,
    erases: 0,
    front: 'active',
    frontSubs: new Set<Fn>(),
    netSubs: new Set<Fn>(),
    permission: { granted: true, android: { accuracy: 'fine' } } as object,
    services: true,
    last: null as object | null,
    here: null as object | null,
    /** Set = the phone answers only when the test says so. */
    hold: false,
    answerPhone: null as null | (() => void),
    asked: [] as object[],
    prompts: 0,
    /** The phone's own question: the answer after it, how long it takes, and if it can still ask. */
    say: null as null | { permission: object; ms: number; shown?: false },
    settings: 0,
    server: [] as string[],
    spots: { ok: true, data: [] } as object,
    spotsHang: false,
    sends: [] as { key: string; code: string; min: number }[],
    answers: [] as object[],
    whenSent: null as null | (() => void | Promise<void>),
    letGo: [] as string[],
    datesAgain: 0,
    reminders: 0,
    /** The app's "the gym knows this member now". */
    known: null as null | (() => void),
  };
  const workout = store({ active: false, startedAt: null as number | null, editingSessionId: null as string | null, pastLog: false, hydrated: true });
  const gym = store({ link: null as null | { memberKey: string; memberId: string; gymName: string; joinCode: string } });
  const account = store({ account: null as null | { userId: string } });
  const native = {
    __esModule: true,
    default: {
      addEventListener: (f: Fn) => {
        p.netSubs.add(f);
        return () => void p.netSubs.delete(f);
      },
    },
    AppState: {
      get currentState() {
        return p.front;
      },
      addEventListener: (_: string, f: Fn) => {
        p.frontSubs.add(f);
        return { remove: () => void p.frontSubs.delete(f) };
      },
    },
    Accuracy: { High: 4 },
    getForegroundPermissionsAsync: async () => p.permission,
    requestForegroundPermissionsAsync: async () => {
      p.prompts += 1;
      if (p.say) {
        // The question lies over the app: it leaves the front, and comes back after the answer.
        const front = (s: string): void => [...p.frontSubs].forEach((f) => (f as unknown as (x: string) => void)(s));
        if (p.say.shown !== false) front('inactive');
        p.permission = p.say.permission;
        p.now += p.say.ms;
        if (p.say.shown !== false) front('active');
      }
      return p.permission;
    },
    Linking: { openSettings: async () => void (p.settings += 1) },
    hasServicesEnabledAsync: async () => p.services,
    getLastKnownPositionAsync: async () => p.last,
    getCurrentPositionAsync: (o: object) => {
      p.asked.push(o);
      if (!p.hold) return Promise.resolve(p.here);
      return new Promise((done) => {
        p.answerPhone = () => done(p.here);
      });
    },
  };
  return { p, workout, gym, account, native };
});

vi.mock('react-native', () => h.native);
vi.mock('expo-location', () => h.native);
vi.mock('@react-native-community/netinfo', () => h.native);
vi.mock('@/db', () => ({
  getMeta: async (k: string) => h.p.meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => {
    if (h.p.writesLeft !== null && h.p.writesLeft-- <= 0) throw new Error('disk full');
    h.p.meta.set(k, v);
  },
  getDb: () => ({
    // As the real one: an error puts every write of the step back.
    withTransactionAsync: async (job: () => Promise<void>) => {
      const before = [...h.p.meta];
      try {
        await job();
      } catch (e) {
        h.p.meta.clear();
        for (const [k, v] of before) h.p.meta.set(k, v);
        throw e;
      }
    },
    getFirstAsync: async (_: string, a: number[]) => (h.p.savedStarts.has(a[0]) ? { id: 's' } : null),
  }),
}));
vi.mock('@/db/eraseMark', () => ({ eraseMark: () => h.p.erases }));
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: async () => (h.p.account ? { userId: h.p.account } : null) }));
vi.mock('@/cloud/copySync', () => ({ profileUnder18: async () => h.p.under18 }));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => h.p.demo }));
vi.mock('@/plan/memberPlanStore', () => ({ isQaPlanBuild: () => h.p.qa }));
vi.mock('@/store/accountStore', () => ({ useAccount: h.account }));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({
  useActiveWorkout: h.workout,
  isCorrecting: (s: { editingSessionId: string | null; pastLog: boolean }) => s.editingSessionId != null || s.pastLog,
}));
vi.mock('@/shop/gymStore', () => ({ useGymShop: h.gym }));
vi.mock('@/shop/gymApi', () => ({
  apiCheckinSpots: (key: string) => {
    h.p.server.push(`spots ${key}`);
    return h.p.spotsHang ? new Promise(() => undefined) : Promise.resolve(h.p.spots);
  },
  apiCheckInNear: async (key: string, code: string, min: number) => {
    h.p.server.push(`near ${key}`);
    h.p.sends.push({ key, code, min });
    await h.p.whenSent?.();
    const a = h.p.answers.length > 1 ? h.p.answers.shift() : h.p.answers[0];
    if ((a as { throws?: boolean }).throws) throw new Error('made-up');
    return a;
  },
}));
vi.mock('@/shop/gymActions', () => ({
  gymLetGo: (key: string) => {
    if (h.gym.getState().link?.memberKey !== key) return;
    h.p.letGo.push(key);
    h.gym.set({ link: null });
  },
  syncGymRemindersQuietly: () => void (h.p.reminders += 1),
}));
vi.mock('@/shop/membershipKept', () => ({ onGymKnowsMember: (f: () => void) => void (h.p.known = f) }));
vi.mock('@/shop/offerActions', () => ({ sendOfferDatesAgain: async () => void (h.p.datesAgain += 1) }));

type Run = typeof import('@/shop/nearCheckInRun');

const MIN = 60_000;
const HOUR = 60 * MIN;
const at = (iso: string): number => Date.parse(`${iso}+05:30`);
const SPOT = { code: 'AB23CD', gymName: 'Iron Temple', lat: 19.076, lng: 72.8777 };
/** The pretend phone, metres to the north of the spot. */
const phoneAt = (m: number, error: number | null = 10) => ({ coords: { latitude: SPOT.lat + m / 111_194.93, longitude: SPOT.lng, accuracy: error }, mocked: false });
const LINK = { memberKey: 'key-1', memberId: 'mem-1', gymName: 'Iron Temple', joinCode: 'AB23CD' };
const ok = (more: object = {}) => ({ ok: true, data: { ok: true, alreadyIn: false, gymName: 'Iron Temple', day: '2026-12-28', planOk: true, ...more } });
const refused = (problem: string) => ({ ok: true, data: { ok: false, problem } });
const failed = (kind: string) => ({ ok: false, error: { kind } });

let near: Run;
const warned: string[] = [];

/** Lets every waiting promise go on; the pretend clock stands still. */
async function settle(): Promise<void> {
  for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r));
}
/** Moves the pretend clock and runs what falls due on the way. */
async function pass(ms: number): Promise<void> {
  const end = h.p.now + ms;
  for (;;) {
    await settle();
    const due = h.p.timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
    if (!due) break;
    h.p.timers = h.p.timers.filter((t) => t !== due);
    h.p.now = Math.max(h.p.now, due.at);
    due.f();
  }
  h.p.now = end;
  await settle();
}
const reads = (): string[] => h.p.server.filter((c) => c.startsWith('spots'));
/** The kept spot is 12 hours old: the next look at it asks the gym. */
function spotGrowsOld(): void {
  const k = JSON.parse(h.p.meta.get('near_spots') || 'null');
  if (k) h.p.meta.set('near_spots', JSON.stringify({ ...k, at: h.p.now - 12 * HOUR }));
}
/**
 * The internet part of the phone loads by itself after the start. Wait by the real clock, not by turns: on a busy cloud
 * machine 3,000 turns were over before it was there (run 52103044118). Waiting here also means that no listener of a
 * start before this one can come late.
 */
async function internetWatched(): Promise<void> {
  await until(() => h.p.netSubs.size > 0);
  expect(h.p.netSubs.size).toBe(1);
}
async function until(there: () => boolean): Promise<void> {
  const end = performance.now() + 4_000;
  while (!there() && performance.now() < end) await settle();
}
async function appStarts(gymAsked = true): Promise<void> {
  vi.resetModules();
  h.p.timers = [];
  h.p.frontSubs.clear();
  h.p.netSubs.clear();
  for (const s of [h.workout, h.gym, h.account]) s.box.subs.clear();
  near = await import('@/shop/nearCheckInRun');
  near.startNearCheckIn();
  await internetWatched();
  await pass(0);
  if (!gymAsked) return;
  // The app asks the gym at every start (checkGymNow).
  void near.nearGymAsked();
  await pass(0);
}
function front(s: string): void {
  h.p.front = s;
  for (const f of [...h.p.frontSubs]) (f as (x: string) => void)(s);
}
async function start(): Promise<number> {
  await pass(1_000);
  const startedAt = h.p.now;
  h.workout.set({ active: true, startedAt });
  await pass(100);
  return startedAt;
}
/** As onFinish does: the store is empty, then the call without a wait. */
async function save(startedAt: number): Promise<void> {
  h.p.savedStarts.add(startedAt);
  h.workout.set({ active: false, startedAt: null });
  near.nearWorkoutSaved(startedAt);
  await settle();
}
const discard = (): void => h.workout.set({ active: false, startedAt: null });
const line = () => near.useNearCheckIn.getState().line?.line ?? null;
const offer = () => near.useNearCheckIn.getState().offer?.kind ?? null;
const known = () => near.useNearCheckIn.getState().known;
const kept = (k: string) => JSON.parse(h.p.meta.get(k) || 'null');
const signIn = (id: string | null): void => {
  h.p.account = id;
  h.account.set({ account: id ? { userId: id } : null });
};

beforeEach(async () => {
  Object.assign(h.p, {
    now: at('2026-12-28T18:00:00'), timers: [], account: 'acc-1', under18: false, demo: false, qa: false, erases: 0, front: 'active',
    permission: { granted: true, android: { accuracy: 'fine' } }, services: true, last: null, here: phoneAt(40), hold: false, answerPhone: null,
    asked: [], prompts: 0, say: null, settings: 0, server: [], spots: { ok: true, data: [SPOT] }, spotsHang: false, sends: [], answers: [ok()], whenSent: null,
    letGo: [], datesAgain: 0, reminders: 0,
  });
  h.p.meta.clear();
  h.p.savedStarts.clear();
  h.p.meta.set('near_ask', JSON.stringify({ day: '2026-12-20', yesDay: '2026-12-27', again: false }));
  h.p.meta.set('near_owner', JSON.stringify({ memberId: 'mem-1', account: 'acc-1' }));
  h.workout.box.s = { active: false, startedAt: null, editingSessionId: null, pastLog: false, hydrated: true };
  h.gym.box.s = { link: LINK };
  h.account.box.s = { account: { userId: 'acc-1' } };
  warned.length = 0;
  vi.spyOn(console, 'warn').mockImplementation((...a: unknown[]) => void warned.push(a.map(String).join(' ')));
  vi.spyOn(Date, 'now').mockImplementation(() => h.p.now);
  vi.stubGlobal('setTimeout', (f: () => void, ms = 0) => {
    const id = h.p.nextId++;
    h.p.timers.push({ id, at: h.p.now + ms, f });
    return id;
  });
  vi.stubGlobal('clearTimeout', (id: number) => {
    h.p.timers = h.p.timers.filter((t) => t.id !== id);
  });
  await appStarts();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('at the gym', () => {
  it('nothing is sent before the save; the save sends the time of the look', async () => {
    const s = await start();
    expect(kept('near_try')).toMatchObject({ startedAt: s, looks: 1, nearAt: s });
    await pass(50 * MIN);
    expect(h.p.sends).toEqual([]);
    expect(line()).toBeNull();
    await save(s);
    expect(h.p.sends).toHaveLength(1);
    expect(h.p.sends[0]).toMatchObject({ key: 'key-1', code: 'AB23CD' });
    expect(Math.round(h.p.sends[0].min)).toBe(50);
    expect(line()).toBe('saved');
    expect(kept('near_wait')).toEqual([]);
    expect(kept('near_day').done).toBe('2026-12-28');
    expect(h.p.reminders).toBe(1);
    expect(h.p.datesAgain).toBe(1);
  });
  it('the save call gives nothing back and shows "saving" at once, also while the server is silent', async () => {
    const s = await start();
    h.p.whenSent = () => new Promise(() => undefined);
    h.p.savedStarts.add(s);
    discard();
    expect(near.nearWorkoutSaved(s)).toBe(undefined);
    expect(line()).toBe('saving');
    await pass(14_000);
    expect(line()).toBe('saving');
    await pass(2_000);
    expect(line()).toBe('waiting');
  });
  it('no save = nothing is sent; a new workout after a discard does not use the old look', async () => {
    await start();
    discard();
    await pass(5 * MIN);
    h.p.here = phoneAt(3000);
    const s = await start();
    expect(kept('near_try')).toMatchObject({ startedAt: s, looks: 1, nearAt: null });
    await save(s);
    expect(h.p.sends).toEqual([]);
    expect(line()).toBeNull();
  });
  it('a send that throws does not disturb the save; the visit waits', async () => {
    const s = await start();
    h.p.answers = [{ throws: true }];
    await save(s);
    expect(line()).toBe('waiting');
    expect(kept('near_wait')).toHaveLength(1);
  });
  it('a store that breaks never throws into the save or the start', async () => {
    const s = await start();
    const real = h.gym.getState;
    h.gym.getState = () => {
      throw new Error('made-up');
    };
    expect(() => near.nearWorkoutSaved(s)).not.toThrow();
    expect(() => h.workout.set({ active: true, startedAt: s + 5 })).not.toThrow();
    await pass(100);
    h.gym.getState = real;
  });
  it('plan ended is said on the page', async () => {
    h.p.answers = [ok({ planOk: false })];
    await save(await start());
    expect(line()).toBe('plan-ended');
  });
  it('a second workout on the same day: no look, no visit', async () => {
    await save(await start());
    await pass(HOUR);
    const looks = h.p.asked.length;
    await save(await start());
    expect(h.p.asked).toHaveLength(looks);
    expect(h.p.sends).toHaveLength(1);
  });
  it('a QR scan first = no look and no line; a scan after the look = nothing is sent', async () => {
    near.nearGymScanned();
    await pass(0);
    const s = await start();
    expect(h.p.asked).toEqual([]);
    await save(s);
    expect(line()).toBeNull();
    h.p.now = at('2026-12-29T18:00:00');
    const t = await start();
    near.nearGymScanned();
    await pass(0);
    await save(t);
    expect(h.p.sends).toEqual([]);
    expect(line()).toBeNull();
  });
});

describe('the looks', () => {
  it('a second look after 10 minutes, never a third', async () => {
    h.p.here = phoneAt(3000);
    await start();
    expect(h.p.asked).toHaveLength(1);
    await pass(9 * MIN);
    expect(h.p.asked).toHaveLength(1);
    await pass(2 * MIN);
    expect(h.p.asked).toHaveLength(2);
    await pass(60 * MIN);
    front('background');
    front('active');
    await pass(60 * MIN);
    expect(h.p.asked).toHaveLength(2);
  });
  it('the phone never shows a box of its own, and the permission is never asked here', async () => {
    await save(await start());
    expect(h.p.asked[0]).toMatchObject({ mayShowUserSettingsDialog: false });
    expect(h.p.prompts).toBe(0);
  });
  it('a fresh kept place of the phone is enough', async () => {
    h.p.last = phoneAt(20);
    await start();
    expect(h.p.asked).toEqual([]);
    expect(kept('near_try').nearAt).not.toBeNull();
  });
  it('location off, a rough one, or no permission = no look', async () => {
    h.p.services = false;
    await start();
    discard();
    h.p.services = true;
    h.p.permission = { granted: true, android: { accuracy: 'coarse' } };
    await start();
    expect(near.useNearCheckIn.getState().phone).toBe('rough');
    discard();
    h.p.permission = { granted: true, ios: { accuracy: 'reduced' } };
    await start();
    discard();
    h.p.permission = { granted: false };
    await start();
    expect(h.p.asked).toEqual([]);
  });
  it('a look that the app leaves does not count; it looks again when it is back', async () => {
    h.p.hold = true;
    await start();
    expect(h.p.asked).toHaveLength(1);
    front('background');
    await settle();
    h.p.answerPhone?.();
    await settle();
    expect(kept('near_try')).toMatchObject({ looks: 0, nearAt: null });
    h.p.hold = false;
    front('active');
    await pass(0);
    expect(h.p.asked).toHaveLength(2);
    expect(kept('near_try')).toMatchObject({ looks: 1 });
  });
  it('one look that cannot tell is kept, whatever the other one says; a new workout starts without it', async () => {
    for (const [first, second, unsure] of [[null, 10, true], [10, null, true], [10, 10, false]] as const) {
      h.p.here = phoneAt(3000, first);
      await start();
      h.p.here = phoneAt(3000, second);
      await pass(10 * MIN);
      expect(kept('near_try')).toMatchObject({ looks: 2, nearAt: null, unsure });
      discard();
    }
  });
  it('no answer in 12 seconds = cannot tell', async () => {
    h.p.hold = true;
    await start();
    await pass(12_000);
    expect(near.useNearCheckIn.getState().newest?.answer).toBe('unsure');
    expect(kept('near_try')).toMatchObject({ looks: 1, nearAt: null });
  });
  it('the save during the second look waits for it', async () => {
    h.p.here = phoneAt(3000);
    const s = await start();
    h.p.here = phoneAt(40);
    h.p.hold = true;
    await pass(10 * MIN);
    expect(h.p.asked).toHaveLength(2);
    await save(s);
    // The look can still end far away, so nothing is said yet.
    expect(line()).toBeNull();
    expect(h.p.sends).toEqual([]);
    h.p.whenSent = () => void expect(line()).toBe('saving');
    h.p.answerPhone?.();
    await settle();
    expect(h.p.sends).toHaveLength(1);
    expect(line()).toBe('saved');
  });
  it('the app leaves the front during a look after the save = no visit, and no look after it', async () => {
    h.p.hold = true;
    const s = await start();
    await save(s);
    front('background');
    await settle();
    h.p.answerPhone?.();
    await settle();
    expect(line()).toBeNull();
    h.p.hold = false;
    front('active');
    await pass(20 * MIN);
    expect(h.p.sends).toEqual([]);
    expect(h.p.asked).toHaveLength(1);
  });
  it('a past workout or an edit: no look', async () => {
    h.workout.set({ active: true, startedAt: h.p.now, pastLog: true });
    await pass(20 * MIN);
    expect(h.p.asked).toEqual([]);
  });
  it('midnight: the visit is of the day of the look, and the new day is free', async () => {
    h.p.now = at('2026-12-28T23:50:00');
    const s = await start();
    await pass(30 * MIN);
    await save(s);
    expect(Math.round(h.p.sends[0].min)).toBe(30);
    expect(kept('near_day').done).toBe('2026-12-28');
    await pass(HOUR);
    await start();
    expect(h.p.asked).toHaveLength(2);
  });
  it('a start at 11:55 pm with a look after midnight: the day of the look', async () => {
    h.p.now = at('2026-12-28T23:55:00');
    h.p.here = phoneAt(3000);
    const s = await start();
    h.p.here = phoneAt(40);
    await pass(11 * MIN);
    await save(s);
    expect(h.p.sends).toHaveLength(1);
    expect(kept('near_day').done).toBe('2026-12-29');
  });
});

describe('who and which gym', () => {
  it('5 app starts and 2 workouts in 12 hours = one read, also when the gym has no spot', async () => {
    for (const spots of [[SPOT], []]) {
      h.p.meta.delete('near_spots');
      h.p.spots = { ok: true, data: spots };
      h.p.server = [];
      for (let i = 0; i < 5; i++) {
        await appStarts();
        await pass(HOUR);
      }
      for (let i = 0; i < 2; i++) {
        await start();
        await pass(HOUR);
        discard();
      }
      expect(reads()).toEqual(['spots key-1']);
    }
  });
  it('12 hours later = one more read, at the start of a workout or with the gym check', async () => {
    h.p.server = [];
    await pass(12 * HOUR - 2_000);
    await near.nearGymAsked();
    expect(reads()).toEqual([]);
    await pass(2_000);
    await start();
    expect(reads()).toEqual(['spots key-1']);
    discard();
    await start();
    expect(reads()).toHaveLength(1);
    await pass(12 * HOUR);
    await near.nearGymAsked();
    await near.nearGymAsked();
    expect(reads()).toHaveLength(2);
  });
  it('a spot that the owner saved meanwhile is used after the 12 hours', async () => {
    h.p.meta.delete('near_spots');
    h.p.spots = { ok: true, data: [] };
    await appStarts();
    h.p.spots = { ok: true, data: [SPOT] };
    await start();
    expect(h.p.asked).toEqual([]);
    discard();
    await pass(12 * HOUR);
    await start();
    expect(h.p.asked).toHaveLength(1);
  });
  it('a failed read is tried again with the next gym check and the next start', async () => {
    h.p.meta.delete('near_spots');
    h.p.spots = failed('offline');
    await appStarts();
    h.p.server = [];
    await near.nearGymAsked();
    await start();
    expect(reads()).toHaveLength(2);
    // An old answer stays in use when the new read fails, and does not count as new.
    discard();
    h.p.spots = { ok: true, data: [SPOT] };
    await near.nearGymAsked();
    await pass(13 * HOUR);
    h.p.spots = failed('offline');
    h.p.server = [];
    await near.nearGymAsked();
    await start();
    expect(reads()).toHaveLength(2);
    expect(h.p.asked).toHaveLength(1);
  });
  it('the clock was set back = the gym is asked', async () => {
    h.p.server = [];
    h.p.now -= HOUR;
    await near.nearGymAsked();
    expect(reads()).toHaveLength(1);
    await near.nearGymAsked();
    expect(reads()).toHaveLength(1);
  });
  it('a new gym is asked at once, with no start of a workout', async () => {
    h.p.server = [];
    h.gym.set({ link: { ...LINK, memberKey: 'key-2', memberId: 'mem-2' } });
    await pass(0);
    expect(reads()).toEqual(['spots key-2']);
    await start();
    expect(reads()).toHaveLength(1);
  });
  it('after a leave and a new join of the same gym it is asked at once', async () => {
    h.p.server = [];
    h.gym.set({ link: null });
    await near.forgetNearCheckIn();
    await pass(0);
    expect(reads()).toEqual([]);
    h.gym.set({ link: { ...LINK, memberKey: 'key-3' } });
    await pass(0);
    expect(reads()).toEqual(['spots key-3']);
  });
  it('the person of the gym link signs in: asked at once; another person: never', async () => {
    h.p.meta.clear();
    signIn(null);
    await appStarts();
    h.p.server = [];
    signIn('acc-1');
    await pass(0);
    expect(reads()).toHaveLength(1);
    signIn('acc-2');
    await pass(0);
    await near.nearGymAsked();
    await start();
    expect(reads()).toHaveLength(1);
  });
  it('"no spot" was said before the gym knew the member: asked again when it does, once', async () => {
    h.p.meta.delete('near_spots');
    h.p.spots = { ok: true, data: [] };
    await appStarts();
    h.p.server = [];
    h.p.spots = { ok: true, data: [SPOT] };
    h.p.known?.();
    await pass(0);
    expect(reads()).toHaveLength(1);
    h.p.known?.();
    await pass(0);
    expect(reads()).toHaveLength(1);
    await start();
    expect(h.p.asked).toHaveLength(1);
  });
  it('a silent server at the start: the kept spot is used after 4 seconds', async () => {
    spotGrowsOld();
    h.p.spotsHang = true;
    await appStarts();
    await start();
    expect(h.p.asked).toEqual([]);
    await pass(4_000);
    expect(h.p.asked).toHaveLength(1);
  });
  it('a gym with no spot: no call in a whole workout', async () => {
    h.p.meta.delete('near_spots');
    h.p.spots = { ok: true, data: [] };
    await appStarts();
    h.p.server = [];
    const s = await start();
    await pass(HOUR);
    front('background');
    front('active');
    await pass(HOUR);
    await save(s);
    expect(h.p.server).toEqual([]);
  });
  it('a server without the function: no call at a start until the app asks the gym again', async () => {
    h.p.meta.delete('near_spots');
    h.p.spots = { ok: false, missing: true };
    await appStarts();
    h.p.server = [];
    await save(await start());
    expect(h.p.server).toEqual([]);
    h.p.spots = { ok: true, data: [SPOT] };
    await near.nearGymAsked();
    await start();
    expect(h.p.asked).toHaveLength(1);
  });
  it('no gym, nobody signed in, under 18, sample data: no call, no look', async () => {
    for (const nobody of [{ account: null }, { under18: true }, { demo: true }]) {
      Object.assign(h.p, { account: 'acc-1', under18: false, demo: false }, nobody);
      await appStarts();
      h.p.server = [];
      await save(await start());
      expect(h.p.server).toEqual([]);
    }
    Object.assign(h.p, { account: 'acc-1', demo: false });
    h.gym.set({ link: null });
    await save(await start());
    expect(h.p.server).toEqual([]);
    expect(h.p.asked).toEqual([]);
  });
  it('saved with another account signed in = nothing is sent; the first person back = works again', async () => {
    const s = await start();
    signIn('acc-2');
    await settle();
    await save(s);
    expect(h.p.sends).toEqual([]);
    expect(line()).toBeNull();
    const looks = h.p.asked.length;
    await start();
    expect(h.p.asked).toHaveLength(looks);
    discard();
    signIn('acc-1');
    await save(await start());
    expect(h.p.sends).toHaveLength(1);
  });
  it('a waiting visit of the first person is not sent while another one is signed in', async () => {
    h.p.answers = [failed('offline'), ok()];
    await save(await start());
    signIn('acc-2');
    await pass(5 * MIN);
    front('background');
    front('active');
    await pass(0);
    expect(h.p.sends).toHaveLength(1);
    signIn('acc-1');
    await pass(0);
    expect(h.p.sends).toHaveLength(2);
  });
  it('the first account that sees a gym link is its owner; a new gym starts with nothing kept', async () => {
    h.p.meta.clear();
    await appStarts();
    expect(kept('near_owner')).toEqual({ memberId: 'mem-1', account: 'acc-1' });
    h.p.meta.set('near_ask', JSON.stringify({ day: '2026-12-20', yesDay: '2026-12-27', again: false }));
    await appStarts();
    h.gym.set({ link: { ...LINK, memberKey: 'key-2', memberId: 'mem-2' } });
    await pass(0);
    expect(kept('near_owner')).toEqual({ memberId: 'mem-2', account: 'acc-1' });
    expect(near.useNearCheckIn.getState().ask).toBeNull();
    expect(kept('near_ask')).toBeNull();
  });
});

describe('no internet, and other answers', () => {
  it('offline then online: sent with the minutes of that moment, once', async () => {
    h.p.answers = [failed('offline'), ok()];
    const s = await start();
    await save(s);
    expect(line()).toBe('waiting');
    front('background');
    await pass(3 * HOUR);
    expect(h.p.sends).toHaveLength(1);
    front('active');
    await pass(0);
    expect(h.p.sends).toHaveLength(2);
    expect(Math.round(h.p.sends[1].min)).toBe(180);
    expect(kept('near_wait')).toEqual([]);
    expect(line()).toBe('saved');
  });
  it('the internet comes back while the app is in front', async () => {
    h.p.answers = [failed('timeout'), ok({ alreadyIn: true })];
    await save(await start());
    for (const f of [...h.p.netSubs]) (f as unknown as (x: object) => void)({ isInternetReachable: true });
    await until(() => h.p.sends.length === 2);
    await pass(0);
    expect(h.p.sends).toHaveLength(2);
    expect(line()).toBe('saved');
    expect(h.p.reminders).toBe(0);
  });
  it.each([
    [48, 2],
    [49, 1],
  ])('%i hours after the look, at the next app start: %i calls in all, and nothing waits', async (hours, calls) => {
    h.p.answers = [failed('offline'), ok()];
    const s = await start();
    await save(s);
    front('background');
    h.p.now = s + hours * HOUR;
    h.p.front = 'active';
    await appStarts();
    expect(h.p.sends).toHaveLength(calls);
    expect(kept('near_wait')).toEqual([]);
  });
  it('two waiting days: both sent, the oldest first; a late answer never sets the finished day back', async () => {
    h.p.answers = [failed('offline')];
    await save(await start());
    front('background');
    await pass(0);
    h.p.now = at('2026-12-29T18:00:00');
    front('active');
    await pass(0);
    await save(await start());
    expect(kept('near_wait')).toHaveLength(2);
    h.p.sends = [];
    h.p.answers = [ok(), ok({ day: '2026-12-29' })];
    front('background');
    front('active');
    await pass(0);
    expect(h.p.sends.map((x) => x.min > 20 * 60)).toEqual([true, false]);
    expect(kept('near_day').done).toBe('2026-12-29');

    // The newer day is done by a scan first; the older visit is answered after it.
    h.p.answers = [failed('offline'), ok({ day: '2026-12-30', planOk: false })];
    h.p.now = at('2026-12-30T18:00:00');
    await save(await start());
    front('background');
    h.p.now = at('2026-12-31T08:00:00');
    near.nearGymScanned();
    await pass(0);
    front('active');
    await pass(0);
    expect(kept('near_wait')).toEqual([]);
    expect(kept('near_day').done).toBe('2026-12-31');
  });
  it('TOO_MANY: sent again after 60 seconds', async () => {
    h.p.answers = [refused('TOO_MANY'), ok()];
    await save(await start());
    expect(line()).toBe('waiting');
    await pass(59_000);
    expect(h.p.sends).toHaveLength(1);
    await pass(2_000);
    expect(h.p.sends).toHaveLength(2);
  });
  it('a refusal and a paused gym drop the visit, with no words', async () => {
    for (const [i, a] of [refused('SPOT_OFF'), refused('NOT_SURE'), refused('OTHER_GYM'), refused('TOO_OLD'), failed('SUSPENDED')].entries()) {
      h.p.now = at(`2027-01-0${i + 1}T18:00:00`);
      h.p.answers = [a];
      await save(await start());
      expect(line()).toBeNull();
      expect(kept('near_wait')).toEqual([]);
      expect(kept('near_day').done).toBe(`2027-01-0${i + 1}`);
    }
    expect(h.p.reminders).toBe(0);
  });
  it('BAD_KEY lets go of the gym whose key was sent', async () => {
    h.p.answers = [failed('BAD_KEY')];
    await save(await start());
    expect(h.p.letGo).toEqual(['key-1']);
  });
  it('BAD_KEY after the member joined another gym changes nothing there', async () => {
    h.p.answers = [failed('BAD_KEY')];
    h.p.whenSent = async () => {
      h.gym.set({ link: { ...LINK, memberKey: 'key-2', memberId: 'mem-2' } });
      await settle();
    };
    await save(await start());
    await pass(0);
    expect(h.p.letGo).toEqual([]);
    expect(h.gym.getState().link?.memberKey).toBe('key-2');
    expect(kept('near_owner').memberId).toBe('mem-2');
    expect(near.useNearCheckIn.getState().doneDay).toBeNull();
  });
  it('erased while the server answers: nothing is written', async () => {
    const s = await start();
    h.p.whenSent = () => {
      h.p.erases += 1;
      h.p.meta.clear();
    };
    await save(s);
    await pass(0);
    expect(h.p.meta.get('near_day') ?? '').not.toContain('2026-12-28');
    expect(h.p.reminders).toBe(0);
  });
});

describe('the app was killed', () => {
  it('during the workout: the looks that are done still count', async () => {
    h.p.here = phoneAt(3000);
    const s = await start();
    await pass(3 * MIN);
    await appStarts();
    expect(h.p.asked).toHaveLength(1);
    h.p.here = phoneAt(40);
    await pass(8 * MIN);
    expect(h.p.asked).toHaveLength(2);
    await appStarts();
    await save(s);
    expect(h.p.sends).toHaveLength(1);
  });
  it('after the save and before the send = sent at the next app start, once', async () => {
    const s = await start();
    h.p.savedStarts.add(s);
    h.workout.box.s = { ...h.workout.box.s, active: false, startedAt: null };
    h.p.now += HOUR;
    await appStarts();
    expect(h.p.sends).toHaveLength(1);
    await appStarts();
    expect(h.p.sends).toHaveLength(1);
  });
  it('after the save, and the next start of a workout comes first', async () => {
    const s = await start();
    h.p.savedStarts.add(s);
    discard();
    h.p.now = s + 26 * HOUR;
    await start();
    expect(h.p.sends).toHaveLength(1);
    expect(Math.round(h.p.sends[0].min / 60)).toBe(26);
  });
  it('and the workout was never saved = no visit', async () => {
    await start();
    h.workout.box.s = { ...h.workout.box.s, active: false, startedAt: null };
    await appStarts();
    expect(h.p.sends).toEqual([]);
  });
});

describe('forgetNearCheckIn (3.9)', () => {
  const KEYS = ['near_spots', 'near_owner', 'near_ask', 'near_try', 'near_day', 'near_wait'];
  it('clears the six kept values and the store', async () => {
    h.p.answers = [failed('offline')];
    await save(await start());
    h.gym.box.s = { link: null };
    await near.forgetNearCheckIn();
    for (const k of KEYS) expect(h.p.meta.get(k) || '').toBe('');
    const s = near.useNearCheckIn.getState();
    expect([s.spots, s.owner, s.ask, s.tried, s.newest, s.doneDay, s.line, s.offer, s.known]).toEqual([[], null, null, null, null, null, null, null, false]);
    await pass(5 * MIN);
    expect(h.p.sends).toHaveLength(1);
  });
  it('after "Delete my account" nobody owns the gym link: no call, no look and no visit for the next person', async () => {
    h.p.answers = [failed('offline')];
    await save(await start());
    signIn(null);
    await near.forgetNearCheckIn({ nobody: true });
    for (const k of KEYS.filter((x) => x !== 'near_owner')) expect(h.p.meta.get(k) || '').toBe('');
    expect(kept('near_owner')).toEqual({ memberId: 'mem-1', account: null });
    h.p.server = [];
    h.p.asked = [];
    signIn('acc-2');
    await pass(0);
    await appStarts();
    await save(await start());
    signIn('acc-1');
    await pass(0);
    await save(await start());
    expect(h.p.server).toEqual([]);
    expect(h.p.asked).toEqual([]);
    expect(kept('near_owner')).toEqual({ memberId: 'mem-1', account: null });
  });
  it('only a new join sets an owner again, also when the gym gives the same member back', async () => {
    await near.forgetNearCheckIn({ nobody: true });
    signIn('acc-2');
    await pass(0);
    h.p.server = [];
    // As joinGym does: the new link first, then the clearing.
    h.gym.set({ link: { ...LINK, memberKey: 'key-3' } });
    await near.forgetNearCheckIn();
    await pass(0);
    expect(kept('near_owner')).toEqual({ memberId: 'mem-1', account: 'acc-2' });
    expect(reads()).toEqual(['spots key-3']);
  });
  it('"Delete my account" with no gym: nothing is kept', async () => {
    h.gym.box.s = { link: null };
    await near.forgetNearCheckIn({ nobody: true });
    for (const k of KEYS) expect(h.p.meta.get(k) || '').toBe('');
  });
  it('a look that runs meanwhile keeps nothing', async () => {
    h.p.hold = true;
    await start();
    h.gym.box.s = { link: null };
    await near.forgetNearCheckIn();
    h.p.answerPhone?.();
    await pass(0);
    for (const k of KEYS) expect(h.p.meta.get(k) || '').toBe('');
  });
  it('a phone that is full in the middle keeps every old value, never a half', async () => {
    for (const k of KEYS) h.p.meta.set(k, `old ${k}`);
    h.p.writesLeft = 2;
    await near.forgetNearCheckIn({ nobody: true });
    h.p.writesLeft = null;
    expect(KEYS.map((k) => h.p.meta.get(k))).toEqual(KEYS.map((k) => `old ${k}`));
    expect(warned.splice(0).join(' ')).toContain('could not forget');
  });
});

describe('what is kept (3.10)', () => {
  it('no kept value and no log line holds the place of the phone', async () => {
    h.p.here = { coords: { latitude: 19.0761234, longitude: 72.8775678, accuracy: 17.25 }, mocked: false };
    h.p.last = { coords: { latitude: 19.1987654, longitude: 72.8775678, accuracy: 17.25 }, mocked: false };
    h.p.answers = [failed('offline')];
    await save(await start());
    const all = [...h.p.meta.values(), ...warned, JSON.stringify(near.useNearCheckIn.getState())].join('\n');
    for (const n of ['19.0761234', '72.8775678', '19.1987654', '17.25']) expect(all).not.toContain(n);
    expect(kept('near_try') ?? kept('near_wait')).toBeTruthy();
  });
});

describe('the sheet (3.14, D7)', () => {
  const state = () => near.useNearCheckIn.getState();
  /** Nobody was asked yet. */
  async function neverAsked(): Promise<void> {
    h.p.meta.set('near_ask', '');
    await appStarts();
  }

  it('"Continue" is kept with what the phone says, and the workout that runs gets its look', async () => {
    await neverAsked();
    const s = await start();
    expect(h.p.asked).toHaveLength(0);
    await near.nearSheetAnswered();
    await pass(100);
    expect(kept('near_ask')).toEqual({ day: '2026-12-28', yesDay: '2026-12-28', again: false, nearOnce: true });
    expect(state()).toMatchObject({ phone: 'exact', locationOn: true, phoneRead: true });
    expect(kept('near_try')).toMatchObject({ startedAt: s, looks: 1 });
    // The sheet's own part asks the phone, never this call.
    expect(h.p.prompts).toBe(0);
  });
  it('the phone says no: it is kept, nothing looks, and a yes in the settings later is enough', async () => {
    h.p.permission = { granted: false };
    await neverAsked();
    await start();
    await near.nearSheetAnswered();
    await pass(HOUR);
    expect(kept('near_ask')).toEqual({ day: '2026-12-28', yesDay: null, again: false });
    expect(h.p.asked).toHaveLength(0);
    discard();
    h.p.permission = { granted: true, android: { accuracy: 'fine' } };
    await start();
    expect(h.p.asked).toHaveLength(1);
  });
  it('a yes that is seen on a later day without a workout is not "one time only": blocked after it, no second sheet', async () => {
    h.p.meta.set('near_ask', JSON.stringify({ day: '2026-12-26', yesDay: '2026-12-26', again: false }));
    await appStarts();
    front('background');
    front('active');
    await pass(0);
    expect(kept('near_ask').yesDay).toBe('2026-12-28');
    h.p.permission = { granted: false };
    await start();
    const { askState } = await import('@/shop/nearCheckIn');
    expect(askState({ ...state(), workout: { startedAt: h.p.now, correcting: false } }).sheet).toBe(false);
  });
  it('another person signed in meanwhile = nothing is kept', async () => {
    await neverAsked();
    signIn('acc-2');
    await pass(0);
    await near.nearSheetAnswered();
    await pass(0);
    expect(kept('near_ask')).toBeNull();
  });
  it('a yes on a later day is noted; never asked = the phone is not read', async () => {
    await start();
    expect(kept('near_ask').yesDay).toBe('2026-12-28');
    discard();
    await neverAsked();
    await start();
    expect(state().phoneRead).toBe(false);
  });
});

describe('the QR offer after a save (3.14, D8)', () => {
  const NO = { granted: false, canAskAgain: true };
  const FAR = 3000;
  /** A whole workout: the start, both looks, the save. */
  async function workout(): Promise<number> {
    const s = await start();
    await pass(11 * MIN);
    await save(s);
    return s;
  }
  const back = async (): Promise<void> => {
    front('background');
    front('active');
    await pass(0);
  };

  it.each([
    ['the phone could not tell', (): void => void (h.p.here = phoneAt(FAR, null)), 'not-found'],
    ['far from the gym', (): void => void (h.p.here = phoneAt(FAR)), 'far'],
    ['at the gym', (): void => undefined, null],
    ['the phone says no', (): void => void (h.p.permission = NO), 'refused'],
    ['a rough place only', (): void => void (h.p.permission = { granted: true, android: { accuracy: 'coarse' } }), 'rough'],
    ['location is off', (): void => void (h.p.services = false), 'location-off'],
    ['the sheet did not come yet', (): void => void h.p.meta.set('near_ask', ''), 'not-asked'],
    ['another person signed in', (): void => void signIn('acc-2'), null],
    ['under 18', (): void => void (h.p.under18 = true), null],
    ['the gym has no spot', (): void => void (h.p.spots = { ok: true, data: [] }), null],
  ] as const)('%s', async (_name, change, want) => {
    h.p.meta.delete('near_spots');
    change();
    await appStarts();
    const s = await workout();
    expect(offer()).toBe(want);
    if (want) expect(near.useNearCheckIn.getState().offer).toEqual({ startedAt: s, kind: want });
    if (want) expect(line()).toBeNull();
  });

  it('the settings are read again at the save: blocked during the workout', async () => {
    h.p.here = phoneAt(FAR);
    const s = await start();
    h.p.permission = NO;
    await save(s);
    expect(offer()).toBe('refused');
  });
  it('a look that still runs at the save says nothing until it ends', async () => {
    h.p.here = phoneAt(FAR);
    h.p.hold = true;
    const s = await start();
    await save(s);
    expect([line(), offer()]).toEqual([null, null]);
    h.p.answerPhone?.();
    await settle();
    expect([line(), offer()]).toEqual([null, 'far']);
  });
  it('once a day: a second workout of the day has no offer, the next day has one', async () => {
    h.p.permission = NO;
    await workout();
    near.noteNearSaid();
    await workout();
    expect(offer()).toBeNull();
    expect(kept('near_day').said).toBe('2026-12-28');
    await appStarts();
    await workout();
    expect(offer()).toBeNull();
    h.p.now = at('2026-12-29T18:00:00');
    await workout();
    expect(offer()).toBe('refused');
  });
  it('"far" on 3 days at most, and never after this phone was near', async () => {
    h.p.here = phoneAt(FAR);
    for (const [day, want] of [['28', 'far'], ['29', 'far'], ['30', 'far'], ['31', null]] as const) {
      h.p.now = at(`2026-12-${day}T18:00:00`);
      await workout();
      expect(offer()).toBe(want);
      if (want) near.noteNearSaid();
      near.noteNearSaid();
      await pass(0);
    }
    expect(kept('near_ask').farSaid).toBe(3);
    h.p.meta.set('near_ask', JSON.stringify({ day: '2026-12-20', yesDay: '2026-12-27', again: false }));
    h.p.now = at('2027-01-02T18:00:00');
    h.p.here = phoneAt(40);
    await appStarts();
    await workout();
    expect(kept('near_ask').nearOnce).toBe(true);
    h.p.now = at('2027-01-03T18:00:00');
    h.p.here = phoneAt(FAR);
    await workout();
    expect(offer()).toBeNull();
  });
  it('a full phone keeps all of a "near" look or nothing', async () => {
    const before = h.p.meta.get('near_day');
    await start();
    discard();
    h.p.meta.set('near_day', before ?? '');
    const s = await (async () => {
      await pass(1_000);
      h.workout.set({ active: true, startedAt: h.p.now });
      h.p.writesLeft = 2;
      await pass(100);
      h.p.writesLeft = null;
      return h.p.now;
    })();
    expect(s).toBeGreaterThan(0);
    expect(kept('near_day')).toEqual(before ? JSON.parse(before) : null);
    expect(warned.splice(0).join(' ')).toContain('could not keep');
  });
  it('a scan, a new workout and a new gym take it away', async () => {
    h.p.permission = NO;
    await workout();
    near.nearGymScanned();
    expect(offer()).toBeNull();
    await pass(0);
    for (const go of [() => start(), async () => h.gym.set({ link: { ...LINK, memberKey: 'key-2', memberId: 'mem-2' } })]) {
      h.p.now += 24 * HOUR;
      await workout();
      expect(offer()).toBe('refused');
      await go();
      expect(offer()).toBeNull();
      discard();
    }
  });
  it('the app comes back: the offer says what is true now, and "allowed" when nothing stands in the way', async () => {
    h.p.permission = NO;
    await workout();
    for (const [permission, services, want] of [
      [NO, true, 'refused'],
      [{ granted: true, ios: { accuracy: 'reduced' } }, true, 'rough'],
      [{ granted: true, android: { accuracy: 'fine' } }, false, 'location-off'],
      [{ granted: true, android: { accuracy: 'fine' } }, true, 'allowed'],
    ] as const) {
      Object.assign(h.p, { permission, services });
      await back();
      expect(offer()).toBe(want);
    }
  });
  it.each([
    ['not-found', (): void => void (h.p.here = phoneAt(FAR, null))],
    ['far', (): void => void (h.p.here = phoneAt(FAR))],
    ['not-asked', (): void => void h.p.meta.set('near_ask', '')],
  ] as const)('the app comes back: "%s" stays, the settings are not its reason', async (want, change) => {
    change();
    await appStarts();
    await workout();
    await back();
    expect(offer()).toBe(want);
  });

  it.each([
    ['yes', { granted: true, canAskAgain: true, android: { accuracy: 'fine' } }, 3_000, 0, 'allowed'],
    ['a rough place', { granted: true, canAskAgain: true, android: { accuracy: 'coarse' } }, 3_000, 0, 'rough'],
    ['no', { granted: false, canAskAgain: true }, 3_000, 0, 'refused'],
    ['no, and the phone asks no more from now on: it did ask', { granted: false, canAskAgain: false }, 3_000, 0, 'refused'],
    ['the phone showed nothing: its settings page opens', { granted: false, canAskAgain: false }, 399, 1, 'refused'],
    ['the same on a slow phone', { granted: false, canAskAgain: false }, 2_000, 1, 'refused'],
  ] as const)('"Allow location": %s', async (_name, permission, ms, settings, want) => {
    h.p.permission = NO;
    await workout();
    h.p.say = { permission, ms, ...(settings ? { shown: false as const } : {}) };
    await near.allowNear();
    await pass(0);
    expect([h.p.prompts, h.p.settings, offer()]).toEqual([1, settings, want]);
    expect(h.p.sends).toEqual([]);
  });
  it('after "Allow location" the next workout looks, with no sheet', async () => {
    h.p.permission = NO;
    await workout();
    h.p.say = { permission: { granted: true, android: { accuracy: 'fine' } }, ms: 2_000 };
    await near.allowNear();
    near.noteNearSaid();
    h.p.now += 24 * HOUR;
    await save(await start());
    expect(line()).toBe('saved');
  });

  it.each(['SPOT_OFF', 'NOT_SURE', 'OTHER_GYM'])('the server says %s: the spot goes and is read at once, and the page offers the scan', async (problem) => {
    const s = await start();
    h.p.spots = { ok: true, data: [] };
    h.p.answers = [refused(problem)];
    h.p.server = [];
    await save(s);
    await pass(0);
    expect(h.p.server).toEqual(['near key-1', 'spots key-1']);
    expect(near.useNearCheckIn.getState()).toMatchObject({ spots: [], line: null, offer: { startedAt: s, kind: 'not-asked' } });
    expect(kept('near_spots').spots).toEqual([]);
  });
  it('the same with no internet for the read: "Check in" is back anyway; not twice on one day', async () => {
    const s = await start();
    h.p.spots = failed('offline');
    h.p.answers = [refused('SPOT_OFF')];
    near.noteNearSaid();
    await save(s);
    await pass(0);
    expect(near.useNearCheckIn.getState()).toMatchObject({ spots: [], spotsAt: null, offer: null });
  });
  it.each([
    ['TOO_OLD', refused('TOO_OLD')],
    ['a paused gym', failed('SUSPENDED')],
    ['TOO_MANY', refused('TOO_MANY')],
    ['no internet', failed('offline')],
  ])('%s: the spot stays, and there is no offer', async (_name, answer) => {
    h.p.answers = [answer];
    await save(await start());
    await pass(0);
    expect(offer()).toBeNull();
    expect(near.useNearCheckIn.getState().spots).toHaveLength(1);
  });
  it('a visit that is sent later, with no page: no offer', async () => {
    h.p.answers = [failed('offline'), refused('SPOT_OFF')];
    await save(await start());
    h.p.now += HOUR;
    await appStarts();
    expect(h.p.sends).toHaveLength(2);
    expect(offer()).toBeNull();
  });
});

describe('does the Gym tab know what to show (3.14, D8)', () => {
  it('no internet at the start: the app never tells us that it asked the gym, and the tab still does not wait', async () => {
    h.p.meta.delete('near_spots');
    h.p.spots = failed('offline');
    await appStarts(false);
    expect(known()).toBe(true);
    expect(warned).toEqual([]);
  });
  it('a good kept answer, or another person: at once, with no call', async () => {
    h.p.spotsHang = true;
    await appStarts();
    expect(known()).toBe(true);
    h.p.meta.delete('near_spots');
    h.p.account = 'acc-2';
    await appStarts();
    expect(known()).toBe(true);
  });
  it('no good answer is kept: only after the read has ended, also when it failed or the server has no such function', async () => {
    for (const answer of [{ ok: true, data: [SPOT] }, { ok: true, data: [] }, failed('offline'), { ok: false, missing: true }]) {
      h.p.meta.delete('near_spots');
      let end = (_: object): void => undefined;
      h.p.spots = new Promise<object>((done) => {
        end = done;
      });
      await appStarts();
      expect(known()).toBe(false);
      end(answer);
      await pass(0);
      expect(known()).toBe(true);
    }
  });
  it('a new gym link: not known until that gym has answered; an answer of the old gym does not count', async () => {
    expect(known()).toBe(true);
    let end = (_: object): void => undefined;
    h.p.spots = new Promise<object>((done) => {
      end = done;
    });
    h.gym.set({ link: { ...LINK, memberKey: 'key-2', memberId: 'mem-2' } });
    expect(known()).toBe(false);
    await pass(0);
    expect(known()).toBe(false);
    end({ ok: true, data: [] });
    await pass(0);
    expect(known()).toBe(true);
  });
});

describe('the switches of a test build (3.11)', () => {
  const HERE = { near: '19.0760,72.8777' };
  const said: string[] = [];
  /** As app/qa-plan.tsx does with a link. */
  async function link(p: Record<string, string>): Promise<void> {
    const { setQaNear } = await import('@/shop/nearCheckInQa');
    const set = setQaNear(p, h.p.qa);
    await pass(0);
    if (await set) void near.nearGymAsked();
    await pass(0);
  }
  const testLine = async (): Promise<string | null> => (await import('@/shop/nearCheckInQa')).qaNearLine();
  beforeEach(() => {
    said.length = 0;
    vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => void said.push(a.map(String).join(' ')));
    h.p.qa = true;
    // The server of a test build has no such function yet.
    h.p.spots = { ok: false, missing: true };
    h.p.meta.set('near_spots', '');
  });

  it('a typed spot and a made-up answer: a look, a visit, no call to the server, nothing kept; a new start ends it', async () => {
    await appStarts();
    expect(near.useNearCheckIn.getState().spots).toEqual([]);
    h.p.server = [];
    await link({ ...HERE, nearanswer: 'ok' });
    expect(near.useNearCheckIn.getState().spots).toEqual([{ code: 'AB23CD', gymName: 'Iron Temple', lat: 19.076, lng: 72.8777 }]);
    await save(await start());
    expect(line()).toBe('saved');
    expect(h.p.server).toEqual([]);
    expect(await testLine()).toBe('Test build: 40 m away, error 10 m, near');
    for (const v of [...h.p.meta.values(), ...said, ...warned]) expect(v).not.toMatch(/19\.07|72\.87/);
    await appStarts();
    expect(near.useNearCheckIn.getState().spots).toEqual([]);
    expect(await testLine()).toBeNull();
  });
  it('nearanswer=slow: "saving" stays for 13 seconds, then the visit is saved', async () => {
    await appStarts();
    await link({ ...HERE, nearanswer: 'slow' });
    await save(await start());
    await pass(12_000);
    expect(line()).toBe('saving');
    await pass(2_000);
    expect(line()).toBe('saved');
    expect(h.p.sends).toEqual([]);
  });

  it('nearday=new: a second visit on the same day, and an older one that waits is gone', async () => {
    await appStarts();
    await link({ ...HERE, nearanswer: 'planended' });
    await save(await start());
    expect(kept('near_day')).toMatchObject({ done: '2026-12-28' });
    await link({ nearday: 'new', nearanswer: 'offline' });
    expect(kept('near_day')).toEqual({ done: null, said: null, newest: null });
    await save(await start());
    expect(line()).toBe('waiting');
    expect(kept('near_wait')).toHaveLength(1);
    await link({ nearday: 'new', nearanswer: 'ok' });
    expect(kept('near_wait')).toEqual([]);
    expect(kept('near_day').done).toBeNull();
  });

  it('nearphone: the made-up phone is read; "Allow location" on the page ends it', async () => {
    await appStarts();
    await link({ ...HERE, nearphone: 'no' });
    await save(await start());
    expect(offer()).toBe('refused');
    await near.allowNear();
    await pass(0);
    expect(offer()).toBe('allowed');
    await link({ nearphone: 'rough' });
    await start();
    expect(near.useNearCheckIn.getState()).toMatchObject({ phone: 'rough', locationOn: true });
  });

  it('"Measure now": one look for the test line; no visit, nothing kept, and an old line never stands for a new one', async () => {
    await appStarts();
    await link(HERE);
    const before = JSON.stringify([...h.p.meta]);
    await near.measureNearQa();
    expect(await testLine()).toBe('Test build: 40 m away, error 10 m, near');
    expect(JSON.stringify([...h.p.meta])).toBe(before);
    expect(near.useNearCheckIn.getState()).toMatchObject({ tried: null, newest: null, line: null, offer: null });
    expect(h.p.sends).toEqual([]);
    // No spot any more: the line says so, and does not keep "near".
    await link({ near: 'lost' });
    await near.measureNearQa();
    expect(await testLine()).toBe('Test build: no position, cannot tell');
  });
  it('"Measure now" does nothing in a build for members', async () => {
    await appStarts();
    h.p.qa = false;
    await near.measureNearQa();
    expect(await testLine()).toBeNull();
  });

  it('a real answer that comes late does not take the typed spot away', async () => {
    let answer = (_: object): void => undefined;
    h.p.spots = new Promise<object>((done) => {
      answer = done;
    });
    await appStarts();
    await link(HERE);
    answer({ ok: true, data: [] });
    await pass(0);
    expect(near.useNearCheckIn.getState().spots).toHaveLength(1);
    expect(kept('near_spots').spots).toEqual([]);
  });
  it('everything is read again: the typed spot is there when the app comes to the front', async () => {
    await appStarts();
    await link(HERE);
    h.p.erases += 1;
    front('background');
    front('active');
    await pass(0);
    expect(near.useNearCheckIn.getState().spots).toHaveLength(1);
  });
  it.each([
    ['ok', 'saved', 0],
    ['already', 'saved', 0],
    ['planended', 'plan-ended', 0],
    ['offline', 'waiting', 1],
    ['off', null, 0],
  ] as const)('nearanswer=%s', async (nearanswer, words, waits) => {
    await appStarts();
    await link({ ...HERE, nearanswer });
    await save(await start());
    expect(line()).toBe(words);
    expect(kept('near_wait') ?? []).toHaveLength(waits);
    expect(h.p.sends).toEqual([]);
  });
  it('nearanswer=off: the made-up spot ends with it, and the page offers the scan', async () => {
    await appStarts();
    await link({ ...HERE, nearanswer: 'off' });
    await save(await start());
    await pass(0);
    expect(offer()).toBe('not-asked');
    expect(near.useNearCheckIn.getState().spots).toEqual([]);
  });
  it('nearwait=5: the second look comes after 5 seconds, also when nobody touches the app', async () => {
    await appStarts();
    h.p.here = phoneAt(10, null);
    await link({ ...HERE, nearwait: '5' });
    await start();
    expect(kept('near_try').looks).toBe(1);
    await pass(3_000);
    expect(kept('near_try').looks).toBe(1);
    await pass(3_000);
    expect(kept('near_try').looks).toBe(2);
  });
  it('near=here takes the place of the phone; not allowed = nothing changes, nothing is asked, and the log says why', async () => {
    await appStarts();
    h.p.permission = { granted: false };
    await link({ near: 'here' });
    expect(near.useNearCheckIn.getState().spots).toEqual([]);
    expect(h.p.prompts).toBe(0);
    expect(warned.join()).toContain('allow location');
    h.p.permission = { granted: true, android: { accuracy: 'fine' } };
    await link({ near: 'here' });
    await start();
    expect(await testLine()).toBe('Test build: 0 m away, error 10 m, near');
    expect([...said, ...warned].join()).not.toMatch(/19\.07|72\.87/);
  });
  it('near=here on a phone that gives no answer ends after 12 seconds', async () => {
    await appStarts();
    h.p.hold = true;
    const { setQaNear } = await import('@/shop/nearCheckInQa');
    const set = setQaNear({ near: 'here' }, true);
    await pass(13_000);
    expect(await set).toBe(false);
  });
  it('any other build: the link changes nothing', async () => {
    h.p.qa = false;
    h.p.spots = { ok: true, data: [] };
    await appStarts();
    await link({ ...HERE, nearanswer: 'ok', nearwait: '5' });
    await save(await start());
    expect(near.useNearCheckIn.getState().spots).toEqual([]);
    expect(h.p.asked).toEqual([]);
    expect(await testLine()).toBeNull();
  });
});
