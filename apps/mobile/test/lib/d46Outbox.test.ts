/**
 * R-764 (fix queue D-46): work the phone sends in the background is never tried once and dropped.
 * One outbox (src/lib/outbox.ts) keeps what failed and tries it again (app start, app front,
 * internet back, the Android catch-up job), and a missed note or pop-up gets a second way:
 *  - the outbox itself: waits, the 30 s floor on start/front/internet back, the clock moved back,
 *    30 days, merged items, one lock for keep/send/prune, erase during a send, a killed app;
 *  - Health removals, help ratings and records rebuilds keep their work in the outbox on failure;
 *  - the restored leave note, the backup gym-reply pop-up plan, the catch-up job's wanted rule,
 *    the cloud-copy wake after "no internet", the gym checks after a failed ask;
 *  - FAMILY GUARD: the sites send through the outbox and never drop a failure silently.
 * The late notification Done (row 1) is in test/tracker/restDone.test.ts.
 * Design: docs/designs/R-764.md.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = vi.hoisted(() => new Map<string, string>());
const store = vi.hoisted(() => ({
  getItem: async (k: string) => mem.get(k) ?? null,
  setItem: async (k: string, v: string) => void mem.set(k, v),
  removeItem: async (k: string) => void mem.delete(k),
  multiRemove: async (ks: string[]) => ks.forEach((k) => mem.delete(k)),
}));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: store }));

// vitest aliases react-native and async-storage to ONE stub file, so whichever mock runs last
// stands for both: this one carries the storage as its default too.
const fakeRN = vi.hoisted(() => ({
  default: store,
  Platform: { OS: 'android' as string, select: (o: Record<string, unknown>) => o.android ?? o.default },
  AppState: { currentState: 'background' as string, addEventListener: () => ({ remove: () => undefined }) },
}));
vi.mock('react-native', () => fakeRN);

const h = vi.hoisted(() => ({
  rows: ['s1'] as string[],
  deletes: [] as string[],
  deleteOk: true as boolean | 'throw',
  measures: [] as string[],
  plans: [] as string[],
  measuresAnswer: 'offline' as 'offline' | 'timeout' | 'server' | 'ok',
  plansAnswer: 'offline' as 'offline' | 'ok',
  account: null as { userId: string } | null,
  claims: [] as string[],
  claimAnswer: { ok: true } as { ok: boolean; problem?: string },
  /** The exercises whose best set a records rebuild read, and whether the database is busy then. */
  records: [] as string[],
  recordsBusy: false,
}));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => false }));
vi.mock('@/db', () => ({
  FIRST_RUN_KEY: 'first_run_at',
  getDb: () => ({
    withTransactionAsync: async (job: () => Promise<void>) => job(),
    getAllAsync: async (sql: string, args: string[] = []) => {
      if (/workout_sessions/.test(sql)) return h.rows.filter((id) => args.includes(id)).map((id) => ({ id }));
      return [];
    },
    getFirstAsync: async (sql: string, args: string[] = []) => {
      if (/FROM set_entries/.test(sql)) {
        h.records.push(args[0]);
        if (h.recordsBusy) throw new Error('database busy');
        return null;
      }
      if (/workout_sessions/.test(sql)) return h.rows.find((id) => args.includes(id)) ? { id: args[0] } : null;
      return null;
    },
    runAsync: async () => ({ changes: 0 }),
  }),
  getMeta: async () => null,
  setMeta: async () => undefined,
  initDb: async () => undefined,
}));
vi.mock('@/tracker/phone/native', () => ({
  phoneNative: () => ({
    healthStatus: () => 'available',
    healthAccess: async () => ({ exercise: true, calories: true }),
    healthGranted: async () => true,
    healthDelete: async (id: string) => {
      h.deletes.push(id);
      if (h.deleteOk === 'throw') throw new Error('busy');
      return h.deleteOk;
    },
  }),
}));
vi.mock('@forgeai/theme', async (orig) => ({ ...((await orig()) as object), hasFeature: () => true }));
vi.mock('@/shop/gymApi', () => ({
  apiGymMeasures: async () => {
    h.measures.push('ask');
    if (h.measuresAnswer === 'ok') return { ok: true, data: { ok: false } };
    return { ok: false, error: { kind: h.measuresAnswer } };
  },
  apiGymDiets: async () => ({ ok: false, error: { kind: 'offline' } }),
  apiGymPlans: async () => {
    h.plans.push('ask');
    if (h.plansAnswer === 'ok') return { ok: true, data: { ok: false } };
    return { ok: false, error: { kind: 'offline' } };
  },
  apiLeaveQuietly: async () => false,
  apiMembership: async () => ({ ok: true, data: { ok: false, problem: 'NO_PHONE' } }),
  apiPhoneAccountClaim: async (key: string) => {
    h.claims.push(key);
    return h.claimAnswer;
  },
}));
vi.mock('@/cloud/accountMeta', async (orig) => ({ ...((await orig()) as object), getStoredAccount: async () => h.account }));

// The new modules and exports arrive with the build; loaded by name so this file runs (as
// expected-to-fail) before they exist.
const OUTBOX = '@/lib/outbox';
type SendResult = 'sent' | 'retry' | 'drop' | { retry: unknown };
type Item = { kind: string; key: string; data: unknown; tries: number; nextAt: number; addedAt: number; lastTryAt: number; lastError: string | null };
type Outbox = {
  OUTBOX_KEY: string;
  OUTBOX_MAX_AGE_MS: number;
  outboxWaitMs: (tries: number) => number;
  keepOutbox: (kind: string, key: string, data: unknown, opts?: { now?: number; merge?: (old: unknown, add: unknown) => unknown }) => Promise<void>;
  settleOutbox: (kind: string, key: string, rest: (old: unknown) => unknown) => Promise<void>;
  registerOutboxSender: (kind: string, send: (data: unknown) => Promise<SendResult>, opts?: { maxTries?: number }) => void;
  drainOutbox: (opts?: { now?: number; force?: boolean; kinds?: readonly string[] }) => Promise<{ sent: number; left: number; dropped: number }>;
  readOutbox: () => Promise<Item[]>;
  onOutboxKept: (cb: () => void) => () => void;
  resetOutboxForTests: () => void;
};
const outbox = async (): Promise<Outbox> => (await import(/* @vite-ignore */ OUTBOX)) as Outbox;
const load = async <T>(name: string): Promise<T> => (await import(/* @vite-ignore */ name)) as T;

const S = 1000;
const MIN = 60 * S;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 11, 1, 6, 0);

beforeEach(async () => {
  mem.clear();
  h.rows = ['s1'];
  h.deletes.length = 0;
  h.deleteOk = true;
  h.measures.length = 0;
  h.plans.length = 0;
  h.measuresAnswer = 'offline';
  h.plansAnswer = 'offline';
  h.account = null;
  h.claims.length = 0;
  h.claimAnswer = { ok: true };
  h.records.length = 0;
  h.recordsBusy = false;
  fakeRN.Platform.OS = 'android';
  fakeRN.AppState.currentState = 'background';
  try {
    (await outbox()).resetOutboxForTests();
  } catch {
    // Not built yet: every test below fails on its own import.
  }
});

describe('R-1132: work that was kept before it was tried is taken out when it is done', () => {
  const without = (id: string) => (old: unknown): unknown => {
    const ids = (old as { ids: string[] }).ids.filter((x) => x !== id);
    return ids.length > 0 ? { ids } : null;
  };

  it('a part that is done goes, the rest stays as it was', async () => {
    const o = await outbox();
    await o.keepOutbox('list', 'all', { ids: ['a', 'b'] }, { now: T0 });
    const [before] = await o.readOutbox();
    await o.settleOutbox('list', 'all', without('a'));
    expect(await o.readOutbox()).toEqual([{ ...before, data: { ids: ['b'] } }]);
  });

  it('the last part that is done removes the item', async () => {
    const o = await outbox();
    await o.keepOutbox('list', 'all', { ids: ['a'] }, { now: T0 });
    await o.settleOutbox('list', 'all', without('a'));
    expect(await o.readOutbox()).toEqual([]);
    await o.settleOutbox('list', 'all', without('a')); // nothing waits: nothing happens
    expect(await o.readOutbox()).toEqual([]);
  });

  it('an item of another kind, or with another key, stays', async () => {
    const o = await outbox();
    await o.keepOutbox('list', 'all', { ids: ['a'] }, { now: T0 });
    await o.keepOutbox('other', 'all', { ids: ['a'] }, { now: T0 });
    await o.keepOutbox('list', 'two', { ids: ['a'] }, { now: T0 });
    await o.settleOutbox('list', 'all', without('a'));
    expect((await o.readOutbox()).map((x) => `${x.kind} ${x.key}`)).toEqual(['other all', 'list two']);
  });
});

describe('the outbox keeps what failed and tries it again', () => {
  it('waits 30 s, 2 min, 8 min, 32 min, then 1 hour between tries', async () => {
    const o = await outbox();
    expect([1, 2, 3, 4, 5, 9].map(o.outboxWaitMs)).toEqual([30 * S, 2 * MIN, 8 * MIN, 32 * MIN, HOUR, HOUR]);
    expect(o.OUTBOX_MAX_AGE_MS).toBe(30 * DAY);
  });

  it('a kept item is tried after its wait, and leaves once sent', async () => {
    const o = await outbox();
    const got: unknown[] = [];
    o.registerOutboxSender('k', async (d) => {
      got.push(d);
      return 'sent';
    });
    await o.keepOutbox('k', 'a', { n: 1 }, { now: T0 });
    expect(await o.drainOutbox({ now: T0 + 10 * S })).toMatchObject({ sent: 0, left: 1 });
    expect(got).toEqual([]);
    expect(await o.drainOutbox({ now: T0 + 31 * S })).toMatchObject({ sent: 1, left: 0 });
    expect(got).toEqual([{ n: 1 }]);
    expect(await o.readOutbox()).toEqual([]);
  });

  it('a failed try waits longer each time', async () => {
    const o = await outbox();
    o.registerOutboxSender('k', async () => 'retry');
    await o.keepOutbox('k', 'a', 1, { now: T0 });
    await o.drainOutbox({ now: T0 + 31 * S });
    const [it1] = await o.readOutbox();
    expect(it1).toMatchObject({ tries: 2, lastTryAt: T0 + 31 * S, nextAt: T0 + 31 * S + 2 * MIN });
  });

  it('app start, app front and internet back skip the long waits, but never within 30 s of the last try', async () => {
    const o = await outbox();
    let tries = 0;
    o.registerOutboxSender('k', async () => {
      tries++;
      return 'retry';
    });
    await o.keepOutbox('k', 'a', 1, { now: T0 });
    for (let i = 0; i < 4; i++) await o.drainOutbox({ now: T0 + (i + 1) * 40 * MIN });
    const before = tries;
    // Now waiting up to an hour; a forced drain 31 s after the last try goes at once.
    const last = (await o.readOutbox())[0].lastTryAt;
    await o.drainOutbox({ now: last + 10 * S, force: true });
    expect(tries).toBe(before);
    await o.drainOutbox({ now: last + 31 * S, force: true });
    expect(tries).toBe(before + 1);
  });

  it('a clock moved back: an item whose next try is over an hour ahead is tried now', async () => {
    const o = await outbox();
    let tries = 0;
    o.registerOutboxSender('k', async () => {
      tries++;
      return 'sent';
    });
    await o.keepOutbox('k', 'a', 1, { now: T0 });
    await o.drainOutbox({ now: T0 - 3 * HOUR });
    expect(tries).toBe(1);
  });

  it('older than 30 days: one more try, then dropped (sent if that try works)', async () => {
    const o = await outbox();
    o.registerOutboxSender('fails', async () => 'retry');
    o.registerOutboxSender('works', async () => 'sent');
    await o.keepOutbox('fails', 'a', 1, { now: T0 });
    await o.keepOutbox('works', 'b', 1, { now: T0 });
    const r = await o.drainOutbox({ now: T0 + 31 * DAY });
    expect(r).toMatchObject({ sent: 1, dropped: 1, left: 0 });
    expect(await o.readOutbox()).toEqual([]);
  });

  it('the same kind and key is one item: the last one wins, or a merge joins them', async () => {
    const o = await outbox();
    await o.keepOutbox('rating', '7', { helped: 'yes' }, { now: T0 });
    await o.keepOutbox('rating', '7', { helped: 'no' }, { now: T0 + S });
    const join = (a: unknown, b: unknown) => ({ ids: [...new Set([...(a as { ids: string[] }).ids, ...(b as { ids: string[] }).ids])] });
    await o.keepOutbox('ids', 'all', { ids: ['a'] }, { now: T0, merge: join });
    await o.keepOutbox('ids', 'all', { ids: ['b', 'a'] }, { now: T0, merge: join });
    const items = await o.readOutbox();
    expect(items).toHaveLength(2);
    expect(items.find((x) => x.kind === 'rating')?.data).toEqual({ helped: 'no' });
    expect(items.find((x) => x.kind === 'ids')?.data).toEqual({ ids: ['a', 'b'] });
  });

  it('one lock: an item kept while another is being sent survives the send', async () => {
    const o = await outbox();
    let release: () => void = () => undefined;
    o.registerOutboxSender('slow', () => new Promise<SendResult>((r) => (release = () => r('sent'))));
    await o.keepOutbox('slow', 'a', 1, { now: T0 });
    const draining = o.drainOutbox({ now: T0 + 31 * S });
    await new Promise((r) => setTimeout(r, 0));
    const kept = o.keepOutbox('other', 'b', 2, { now: T0 + 31 * S });
    release();
    await draining;
    await kept;
    const items = await o.readOutbox();
    expect(items.map((x) => x.kind)).toEqual(['other']);
  });

  it('one lock: the same item kept again at the moment its send ends keeps the new data (R-1132)', async () => {
    const o = await outbox();
    let release: () => void = () => undefined;
    o.registerOutboxSender('slow', () => new Promise<SendResult>((r) => (release = () => r('sent'))));
    await o.keepOutbox('slow', 'a', 1, { now: T0 });
    const draining = o.drainOutbox({ now: T0 + 31 * S });
    await new Promise((r) => setTimeout(r, 0));
    const read = store.getItem;
    let open: () => void = () => undefined;
    const gate = new Promise<void>((r) => (open = r));
    store.getItem = async (k: string) => {
      const v = await read(k);
      await gate;
      return v;
    };
    try {
      const kept = o.keepOutbox('slow', 'a', 2, { now: T0 + 31 * S }); // it reads while the send ends
      await new Promise((r) => setTimeout(r, 0));
      release();
      await new Promise((r) => setTimeout(r, 0));
      open();
      await kept;
      await draining;
    } finally {
      store.getItem = read;
    }
    expect((await o.readOutbox()).map((x) => x.data)).toEqual([2]);
    // The send is over: a later keep and send work as always.
    o.registerOutboxSender('slow', async () => 'sent');
    await o.drainOutbox({ now: T0 + 5 * MIN });
    expect(await o.readOutbox()).toEqual([]);
  });

  it('Erase all data during a send: the send never writes the list back', async () => {
    const o = await outbox();
    let release: () => void = () => undefined;
    o.registerOutboxSender('slow', () => new Promise<SendResult>((r) => (release = () => r('retry'))));
    await o.keepOutbox('slow', 'a', 1, { now: T0 });
    const draining = o.drainOutbox({ now: T0 + 31 * S });
    await new Promise((r) => setTimeout(r, 0));
    mem.delete(o.OUTBOX_KEY); // the erase removes every mettleup key
    release();
    await draining;
    expect(mem.has(o.OUTBOX_KEY) ? JSON.parse(mem.get(o.OUTBOX_KEY) as string) : []).toEqual([]);
  });

  it('the app killed mid-send: the item is still kept and lands on the next start', async () => {
    let o = await outbox();
    o.registerOutboxSender('k', () => new Promise<SendResult>(() => undefined)); // never answers: the app dies
    await o.keepOutbox('k', 'a', { n: 1 }, { now: T0 });
    void o.drainOutbox({ now: T0 + 31 * S });
    await new Promise((r) => setTimeout(r, 0));
    vi.resetModules();
    o = await outbox(); // a fresh start, same storage
    const got: unknown[] = [];
    o.registerOutboxSender('k', async (d) => {
      got.push(d);
      return 'sent';
    });
    await o.drainOutbox({ now: T0 + 2 * MIN, force: true });
    expect(got).toEqual([{ n: 1 }]);
    expect(await o.readOutbox()).toEqual([]);
  });

  it('"drop" removes the item; a kind with a try limit is dropped and logged after it', async () => {
    const o = await outbox();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    o.registerOutboxSender('bad', async () => 'drop');
    o.registerOutboxSender('limited', async () => 'retry', { maxTries: 3 });
    await o.keepOutbox('bad', 'a', 1, { now: T0 });
    await o.keepOutbox('limited', 'b', 1, { now: T0 });
    for (let i = 1; i <= 4; i++) await o.drainOutbox({ now: T0 + i * 2 * HOUR });
    expect(await o.readOutbox()).toEqual([]);
    expect(warn.mock.calls.some((c) => /\[ForgeErr\].*limited/.test(String(c[0])))).toBe(true);
    warn.mockRestore();
  });

  it('a kind with no sender yet stays kept; keeping an item tells the catch-up job', async () => {
    const o = await outbox();
    let told = 0;
    const off = o.onOutboxKept(() => told++);
    await o.keepOutbox('unknown', 'a', 1, { now: T0 });
    await o.drainOutbox({ now: T0 + HOUR });
    expect(await o.readOutbox()).toHaveLength(1);
    expect(told).toBe(1);
    off();
  });

  it('platform sides: the outbox drains the same on an iPhone', async () => {
    fakeRN.Platform.OS = 'ios';
    const o = await outbox();
    o.registerOutboxSender('k', async () => 'sent');
    await o.keepOutbox('k', 'a', 1, { now: T0 });
    expect(await o.drainOutbox({ now: T0 + MIN })).toMatchObject({ sent: 1 });
  });
});

describe('row 3: a deleted workout leaves Health Connect even after a failure', () => {
  type Health = {
    removeWorkoutFromHealth: (id: string) => Promise<void>;
    sendHealthRemovals: (data: unknown) => Promise<SendResult>;
  };
  const health = () => load<Health>('@/tracker/phone/healthConnect');
  const prefs = async () => {
    const { usePhonePrefs } = await import('@/tracker/phone/phonePrefs');
    usePhonePrefs.setState({ healthConnect: true, healthUnsent: [], healthLast: null });
  };

  it('a refused or failed removal is kept as one item listing the workouts', async () => {
    await prefs();
    const o = await outbox();
    h.deleteOk = false;
    await (await health()).removeWorkoutFromHealth('gone1');
    h.deleteOk = 'throw';
    await (await health()).removeWorkoutFromHealth('gone2');
    const items = await o.readOutbox();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: 'health-delete', key: 'all' });
    expect([...(items[0].data as { ids: string[] }).ids].sort()).toEqual(['gone1', 'gone2']);
  });

  it('a removal that works keeps nothing', async () => {
    await prefs();
    const o = await outbox();
    await (await health()).removeWorkoutFromHealth('gone1');
    expect(await o.readOutbox()).toEqual([]);
  });

  it('the retry skips a workout that is back on the phone (restored), and removes the rest', async () => {
    await prefs();
    h.rows = ['s1'];
    expect(await (await health()).sendHealthRemovals({ ids: ['s1', 'gone1'] })).toBe('sent');
    expect(h.deletes).toEqual(['gone1']);
  });

  it('the retry keeps what still fails', async () => {
    await prefs();
    h.deleteOk = 'throw';
    const r = await (await health()).sendHealthRemovals({ ids: ['gone1'] });
    expect(r === 'retry' || (typeof r === 'object' && r !== null)).toBe(true);
  });
});

describe('R-1140: a Health removal waits beside a gym link', () => {
  it('each is sent by its own rule: one that fails stays, and the other one still goes', async () => {
    // A fresh start of the app: the real senders register in a new outbox.
    vi.resetModules();
    let now = T0;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const o = await outbox();
      (await import('@/lib/outboxSenders')).registerOutboxSenders();
      const { usePhonePrefs } = await import('@/tracker/phone/phonePrefs');
      usePhonePrefs.setState({ healthConnect: true, healthUnsent: [], healthLast: null });
      const { useGymShop } = await import('@/shop/gymStore');
      const link = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: 'Iron Paradise', joinCode: 'IRONPA', name: 'Asha' };
      await vi.waitFor(() => expect(useGymShop.persist.hasHydrated()).toBe(true));
      useGymShop.setState({ link });
      h.account = { userId: 'u1' };
      const { removeWorkoutFromHealth } = await import('@/tracker/phone/healthConnect');
      const { oweWithAccount } = await import('@/shop/gymLinkOwed');
      const waiting = async (): Promise<string[]> => (await o.readOutbox()).map((x) => x.kind).sort();
      const bothWait = async (id: string): Promise<void> => {
        h.deleteOk = false;
        await removeWorkoutFromHealth(id);
        oweWithAccount(link, 'u1');
        await vi.waitFor(async () => expect(await waiting()).toEqual(['gym-link', 'health-delete']));
        h.deletes.length = 0;
        h.claims.length = 0;
      };

      // The gym gives no answer: the workout leaves Health Connect, and the link waits for its next try.
      await bothWait('gone1');
      h.deleteOk = true;
      h.claimAnswer = { ok: false, problem: 'OTHER' };
      now += 31 * S;
      expect(await o.drainOutbox()).toEqual({ sent: 1, left: 1, dropped: 0 });
      expect(h.deletes).toEqual(['gone1']);
      expect(h.claims).toEqual(['k1']);
      expect(await waiting()).toEqual(['gym-link']);
      h.claimAnswer = { ok: true };
      now += 2 * MIN;
      expect(await o.drainOutbox()).toEqual({ sent: 1, left: 0, dropped: 0 });
      expect(h.claims).toEqual(['k1', 'k1']);
      expect(h.deletes).toEqual(['gone1']);

      // The other way round: Health Connect refuses, and the link goes.
      await bothWait('gone2');
      now += 31 * S;
      expect(await o.drainOutbox()).toEqual({ sent: 1, left: 1, dropped: 0 });
      expect(h.claims).toEqual(['k1']);
      expect((await o.readOutbox()).map((x) => [x.kind, x.data])).toEqual([['health-delete', { ids: ['gone2'] }]]);
      h.deleteOk = true;
      now += 2 * MIN;
      expect(await o.drainOutbox()).toEqual({ sent: 1, left: 0, dropped: 0 });
      expect(h.claims).toEqual(['k1']);
      expect(h.deletes).toEqual(['gone2', 'gone2']);
    } finally {
      clock.mockRestore();
      warn.mockRestore();
    }
  });
});

describe('R-1140: a help rating and a records rebuild wait beside a gym link', () => {
  it('each is sent by its own rule: what fails stays, and the other work still goes', async () => {
    // A fresh start of the app: the real senders register in a new outbox.
    vi.resetModules();
    let now = T0;
    /** What the feedback box answers; null = no answer. */
    let box: number | null = null;
    const ratings: { id: number; helped: string }[] = [];
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      const { id, helped } = JSON.parse(init.body) as { id: number; helped: string };
      ratings.push({ id, helped });
      if (box == null) throw new Error('offline');
      return { status: box, text: async () => '{}' };
    });
    try {
      const o = await outbox();
      (await import('@/lib/outboxSenders')).registerOutboxSenders();
      const { useGymShop } = await import('@/shop/gymStore');
      const link = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: 'Iron Paradise', joinCode: 'IRONPA', name: 'Asha' };
      await vi.waitFor(() => expect(useGymShop.persist.hasHydrated()).toBe(true));
      useGymShop.setState({ link });
      h.account = { userId: 'u1' };
      const { oweWithAccount } = await import('@/shop/gymLinkOwed');
      const { rateHelp } = await import('@/lib/feedback');
      const { rebuildRecordsSoon } = await import('@/tracker/services/prRebuild');
      const waiting = async (): Promise<string[]> => (await o.readOutbox()).map((x) => x.kind).sort();
      const allWait = async (id: number, exercise: string): Promise<void> => {
        box = null;
        h.recordsBusy = true;
        expect(await rateHelp(id, 'yes')).toBe(false);
        await rebuildRecordsSoon([exercise]);
        oweWithAccount(link, 'u1');
        await vi.waitFor(async () => expect(await waiting()).toEqual(['gym-link', 'help-rating', 'records-rebuild']));
        ratings.length = 0;
        h.records.length = 0;
        h.claims.length = 0;
      };

      // The gym gives no answer: the rating and the records go, and the link waits for its next try.
      await allWait(7, 'e1');
      box = 200;
      h.recordsBusy = false;
      h.claimAnswer = { ok: false, problem: 'OTHER' };
      now += 31 * S;
      expect(await o.drainOutbox()).toEqual({ sent: 2, left: 1, dropped: 0 });
      expect(ratings).toEqual([{ id: 7, helped: 'yes' }]);
      expect(new Set(h.records)).toEqual(new Set(['e1']));
      expect(h.claims).toEqual(['k1']);
      expect(await waiting()).toEqual(['gym-link']);
      h.records.length = 0;
      h.claimAnswer = { ok: true };
      now += 2 * MIN;
      expect(await o.drainOutbox()).toEqual({ sent: 1, left: 0, dropped: 0 });
      expect(h.claims).toEqual(['k1', 'k1']);
      expect(ratings).toHaveLength(1);
      expect(h.records).toEqual([]);

      // The other way round: the feedback box and the database fail, and the link goes.
      await allWait(8, 'e2');
      box = 503;
      now += 31 * S;
      expect(await o.drainOutbox()).toEqual({ sent: 1, left: 2, dropped: 0 });
      expect(h.claims).toEqual(['k1']);
      expect((await o.readOutbox()).map((x) => [x.kind, x.data]).sort()).toEqual([
        ['help-rating', { id: 8, helped: 'yes' }],
        ['records-rebuild', { ids: ['e2'] }],
      ]);
      // The box refuses this rating for good: only the rating is dropped, and the records are rebuilt.
      box = 400;
      h.recordsBusy = false;
      h.records.length = 0;
      now += 2 * MIN;
      expect(await o.drainOutbox()).toEqual({ sent: 1, left: 0, dropped: 1 });
      expect(ratings).toEqual([{ id: 8, helped: 'yes' }, { id: 8, helped: 'yes' }]);
      expect(new Set(h.records)).toEqual(new Set(['e2']));
      expect(h.claims).toEqual(['k1']);
    } finally {
      vi.unstubAllGlobals();
      clock.mockRestore();
      warn.mockRestore();
    }
  });
});

describe('row 4: a "Did this solve it?" tap reaches MettleUp', () => {
  type Feedback = {
    ratingOutcome: (status: number | 'error') => 'sent' | 'retry' | 'drop';
    rateHelp: (id: number, helped: 'yes' | 'no', post: (...a: unknown[]) => Promise<{ status: number }>) => Promise<boolean>;
  };
  it('sent on 200; tried again on no answer, 408, 429 and server errors; dropped on any other refusal', async () => {
    const f = await load<Feedback>('@/lib/feedback');
    expect([200, 500, 503, 408, 429, 400, 404, 'error' as const].map(f.ratingOutcome)).toEqual(['sent', 'retry', 'retry', 'retry', 'retry', 'drop', 'drop', 'retry']);
  });

  it('a rating that could not be sent is kept; the last tap wins', async () => {
    const f = await load<Feedback>('@/lib/feedback');
    const o = await outbox();
    const offline = async () => {
      throw new Error('offline');
    };
    expect(await f.rateHelp(7, 'yes', offline)).toBe(false);
    expect(await f.rateHelp(7, 'no', offline)).toBe(false);
    const items = await o.readOutbox();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: 'help-rating', key: '7', data: { id: 7, helped: 'no' } });
  });
});

describe('row 5: records are rebuilt even when the first try fails', () => {
  type Pr = { rebuildRecordsSoon: (ids: readonly string[], run?: (job: () => Promise<void>) => Promise<void>) => Promise<void> };
  it('a failed rebuild is kept with the exercises merged; a working one keeps nothing', async () => {
    const p = await load<Pr>('@/tracker/services/prRebuild');
    const o = await outbox();
    const busy = async () => {
      throw new Error('database busy');
    };
    await p.rebuildRecordsSoon(['e1'], busy);
    await p.rebuildRecordsSoon(['e2', 'e1'], busy);
    const items = await o.readOutbox();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: 'records-rebuild' });
    expect([...(items[0].data as { ids: string[] }).ids].sort()).toEqual(['e1', 'e2']);
    let ran = 0;
    mem.clear();
    await p.rebuildRecordsSoon(['e3'], async () => void ran++);
    expect(ran).toBe(1);
    expect(await o.readOutbox()).toEqual([]);
  });
});

describe('row 6: the leave note comes back after a restart', () => {
  type Leave = { leaveNoteNow: (waiting: number, linked: boolean) => string | null; LEAVE_RESTORED_TEXT: string; leavePendingText: (g: string) => string };
  it('shown while a leave waits and no gym is linked; gone when none waits', async () => {
    const l = await load<Leave>('@/shop/pendingLeave');
    expect(l.LEAVE_RESTORED_TEXT).toBe("You left your gym. The app could not tell your gym, so it will try again the next time you are online. You do not need to do anything.");
    expect(l.leaveNoteNow(1, false)).toBe(l.LEAVE_RESTORED_TEXT);
    expect(l.leaveNoteNow(0, false)).toBeNull();
    expect(l.leaveNoteNow(2, true)).toBeNull();
  });

  it('regression: the note at leave time still names the gym (the offline-leave QA flow reads it)', async () => {
    const l = await load<Leave>('@/shop/pendingLeave');
    expect(l.leavePendingText("RAM'S FITNESS")).toBe("You left RAM'S FITNESS on this phone. The gym couldn't be reached, so it will be told the next time the app is online.");
  });
});

describe('row 7: a gym reply whose push was lost still pops up', () => {
  type Talk = {
    planTalkAlert: (prev: { memberId: string; unread: number } | null, memberId: string, unreadNow: number, inFront: boolean) => { pop: boolean; keep: { memberId: string; unread: number } };
    planTalkAfterPush: (prev: { memberId: string; unread: number } | null, memberId: string, refreshed: number | null) => { memberId: string; unread: number };
    talkAlertText: (gymName: string) => { title: string; body: string; route: string };
    TALK_ALERTED_KEY: string;
  };
  const talk = () => load<Talk>('@/shop/talkReplyAlerts');

  it('the first look is silent; a new unread conversation pops once; never while the app is on screen', async () => {
    const t = await talk();
    expect(t.TALK_ALERTED_KEY).toBe('mettleup-talk-alerted');
    expect(t.planTalkAlert(null, 'm1', 2, false)).toEqual({ pop: false, keep: { memberId: 'm1', unread: 2 } });
    expect(t.planTalkAlert({ memberId: 'm2', unread: 0 }, 'm1', 1, false)).toEqual({ pop: false, keep: { memberId: 'm1', unread: 1 } });
    expect(t.planTalkAlert({ memberId: 'm1', unread: 2 }, 'm1', 3, false)).toEqual({ pop: true, keep: { memberId: 'm1', unread: 3 } });
    expect(t.planTalkAlert({ memberId: 'm1', unread: 3 }, 'm1', 3, false).pop).toBe(false);
    expect(t.planTalkAlert({ memberId: 'm1', unread: 2 }, 'm1', 3, true)).toEqual({ pop: false, keep: { memberId: 'm1', unread: 3 } });
    // Read in the app: the count drops and is kept lower, so the next reply pops.
    expect(t.planTalkAlert({ memberId: 'm1', unread: 3 }, 'm1', 0, false)).toEqual({ pop: false, keep: { memberId: 'm1', unread: 0 } });
  });

  it('after a real reply push: the mark takes the fresh count, or one more when the count cannot be read', async () => {
    const t = await talk();
    expect(t.planTalkAfterPush({ memberId: 'm1', unread: 1 }, 'm1', 2)).toEqual({ memberId: 'm1', unread: 2 });
    expect(t.planTalkAfterPush({ memberId: 'm1', unread: 1 }, 'm1', null)).toEqual({ memberId: 'm1', unread: 2 });
    expect(t.planTalkAfterPush(null, 'm1', null)).toEqual({ memberId: 'm1', unread: 1 });
  });

  it('the pop-up words: the gym name, one plain line, opens Message your gym', async () => {
    const t = await talk();
    expect(t.talkAlertText("RAM'S FITNESS")).toEqual({ title: "RAM'S FITNESS", body: 'Your gym replied to your message. Tap to read it.', route: '/shop/message' });
  });
});

describe('row 8: the catch-up job runs only while there is something to catch up', () => {
  type CatchUp = { catchUpWanted: (s: { os: string; waiting: number; askable: number }) => boolean; CATCH_UP_TASK: string };
  it('wanted on Android while the outbox has items or a question from the last 30 days is open', async () => {
    const c = await load<CatchUp>('@/lib/catchUpSync');
    expect(c.CATCH_UP_TASK).toBe('mettleup-catch-up');
    expect(c.catchUpWanted({ os: 'android', waiting: 0, askable: 0 })).toBe(false);
    expect(c.catchUpWanted({ os: 'android', waiting: 1, askable: 0 })).toBe(true);
    expect(c.catchUpWanted({ os: 'android', waiting: 0, askable: 2 })).toBe(true);
    // Platform sides: no background job on an iPhone (docs/ios/PARITY.yaml).
    expect(c.catchUpWanted({ os: 'ios', waiting: 3, askable: 3 })).toBe(false);
  });
});

describe('row 9: cloud copy goes at once when the internet comes back', () => {
  type Copy = { wakeOfflineCopies: (db: { runAsync: (sql: string, args?: unknown[]) => Promise<unknown> }) => Promise<void> };
  it('only items that failed for no internet, or on a fault of our server (R-1302), are woken', async () => {
    const c = await load<Copy>('@/cloud/copyLocal');
    const ran: [string, unknown[]][] = [];
    await c.wakeOfflineCopies({ runAsync: async (sql, args = []) => void ran.push([sql, args]) });
    expect(ran).toHaveLength(1);
    const [sql, args] = ran[0];
    expect(sql).toMatch(/UPDATE cloud_copy_queue SET next_try_at = 0 WHERE last_error = /);
    expect(sql.includes("'offline'") || args.includes('offline')).toBe(true);
    expect(args).toEqual(['offline', 'server']);
  });
});

describe('row 10: a gym check that failed for no internet is not blocked for 10 minutes', () => {
  const link = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: 'Gym', joinCode: 'ABC123', name: 'Asha', brand: null };
  it('measurements: asked again after an offline or timeout answer; not after a server error or an answer', async () => {
    const g = await import('@/tracker/services/gymBodySync');
    g.resetGymBodySyncForTests();
    await g.syncGymMeasures(link as never, { now: T0 });
    h.measuresAnswer = 'timeout';
    await g.syncGymMeasures(link as never, { now: T0 + MIN });
    h.measuresAnswer = 'ok';
    await g.syncGymMeasures(link as never, { now: T0 + 2 * MIN });
    await g.syncGymMeasures(link as never, { now: T0 + 3 * MIN });
    expect(h.measures).toHaveLength(3);
    g.resetGymBodySyncForTests();
    h.measures.length = 0;
    h.measuresAnswer = 'server';
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await g.syncGymMeasures(link as never, { now: T0 });
    await g.syncGymMeasures(link as never, { now: T0 + MIN });
    warn.mockRestore();
    expect(h.measures).toHaveLength(1);
  });

  it('gym plans: asked again after an offline answer', async () => {
    const g = await import('@/tracker/services/gymPlansSync');
    g.resetGymPlansSyncForTests();
    await g.syncGymPlans(link as never, { now: T0 });
    await g.syncGymPlans(link as never, { now: T0 + MIN });
    expect(h.plans).toHaveLength(2);
  });
});

// ------------------------------------------------------------------ family guard

const SRC = resolve(__dirname, '../../src');
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8');
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}
/** The body of one exported function (from its line to the next top-level closing brace). */
function body(src: string, name: string): string {
  const at = src.search(new RegExp(`export (async )?function ${name}\\(`));
  if (at < 0) return '';
  const end = src.indexOf('\n}\n', at);
  return src.slice(at, end < 0 ? undefined : end);
}

describe('family guard: background work goes through the outbox and is never dropped silently', () => {
  it('the four records sites ask for a rebuild through the outbox, never the rebuild itself', () => {
    for (const f of ['onboarding/db/dataActions.ts', 'onboarding/db/importSafety.ts', 'backup/backupRestore.ts', 'cloud/copySync.ts']) {
      const src = read(f);
      expect(src, f).toMatch(/rebuildRecordsSoon\(/);
      expect(src, f).not.toMatch(/reconcilePrsForExercises\(/);
    }
  });

  it('a Health removal and a help rating keep their work when they fail', () => {
    expect(body(read('tracker/phone/healthConnect.ts'), 'removeWorkoutsFromHealth')).toMatch(/keepOutbox\(/);
    expect(body(read('lib/feedback.ts'), 'rateHelp')).toMatch(/keepOutbox\(/);
  });

  it('no failure of a Health removal, a rating or a records rebuild is swallowed without a word', () => {
    const bad: string[] = [];
    for (const f of walk(SRC)) {
      const src = readFileSync(f, 'utf8');
      if (/(reconcilePrsForExercises|healthDelete|HELP_RATE_URL)[^;]*\.catch\(\(\) => undefined\)/.test(src)) bad.push(relative(SRC, f).split(sep).join('/'));
    }
    expect(bad).toEqual([]);
  });

  it('...including the import rebuild', () => {
    expect(read('onboarding/db/importSafety.ts')).not.toMatch(/reconcilePrsForExercises\(touched\)\)\.catch\(\(\) => undefined\)/);
  });

  it('every kind has its sender, the app drains at start, and the catch-up job is defined at load', () => {
    const senders = read('lib/outboxSenders.ts');
    for (const kind of ['health-delete', 'help-rating', 'records-rebuild', 'gym-link']) expect(senders).toContain(`'${kind}'`);
    expect(read('app/_layout.tsx')).toMatch(/startOutbox\(/);
    expect(readFileSync(resolve(SRC, '../index.js'), 'utf8')).toMatch(/catchUpTask/);
  });

  it('the catch-up job opens the database before reading questions, and leaves an app on screen alone', () => {
    const run = read('lib/catchUpRun.ts');
    expect(run.indexOf('initDb(')).toBeGreaterThan(-1);
    expect(run.indexOf('initDb(')).toBeLessThan(run.indexOf('checkHelpReplies('));
    expect(run).toMatch(/AppState\.currentState/);
  });

  it('the second ways are wired: leave note, gym reply backup, cloud wake on internet back', () => {
    expect(body(read('shop/gymActions.ts'), 'refreshGymNow')).toMatch(/syncLeaveNote\(/);
    expect(read('shop/noticeAlertsRun.ts')).toMatch(/talkReplyAlerts/);
    const watch = body(read('cloud/copySync.ts'), 'watchCloudCopy');
    expect(watch).toMatch(/wakeOfflineCopies/);
  });

  it('both new kept lists are named in the backup coverage list', () => {
    const cov = read('backup/backupCoverage.ts');
    expect(cov).toContain('mettleup-outbox-v1');
    expect(cov).toContain('mettleup-talk-alerted');
  });

  it('no app file loads all of react-native at once (that crashed the iPhone app after demo data, run 46519405234)', () => {
    // await import('react-native') reads every react-native getter; PushNotificationIOS then throws
    // "new NativeEventEmitter() requires a non-null argument" on an iPhone. Import the one name you need.
    const bad = walk(SRC).filter((f) => /import\(\s*['"]react-native['"]\s*\)/.test(readFileSync(f, 'utf8')));
    expect(bad.map((f) => relative(SRC, f).split(sep).join('/'))).toEqual([]);
  });
});
