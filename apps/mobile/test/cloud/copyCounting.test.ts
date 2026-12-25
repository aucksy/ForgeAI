/**
 * R-1330: totals stay right after a move to a new phone. How a member counts and logs a LIBRARY exercise goes to the
 * account as one small list (item 'p' / 'count'); a phone that gets the workouts back uses it for exercises without sets
 * on it. Real database, a stand-in server with 0032's rule (cloudCopy.test.ts has the rest of the copy). Made-up data.
 *
 * In the library, Dumbbell Curl and Lateral Raise count two dumbbells.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CopyApi } from '@/cloud/copySync';
import type { QueueOp, SendFailure, ServerItem } from '@/cloud/copyPlan';
import type { ItemKind } from '@/cloud/pack';
import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

const fs = vi.hoisted(() => ({ files: new Map<string, string>() }));
vi.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async (uri: string) => ({ exists: fs.files.has(uri), size: fs.files.get(uri)?.length ?? 0 }),
  writeAsStringAsync: async (uri: string, text: string) => void fs.files.set(uri, text),
  readAsStringAsync: async (uri: string) => fs.files.get(uri) ?? '',
  deleteAsync: async (uri: string) => void fs.files.delete(uri),
  readDirectoryAsync: async () => [],
}));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
// A build WITH the member account (so the account's own rules run), but no real server: the Supabase
// client and Google are stand-ins that sign in as `h.userId`.
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'k', googleWebClientId: '123.apps.googleusercontent.com' } } },
}));
const h = vi.hoisted(() => ({
  userId: 'user-1',
  /** What the app asks the real server for, and the stand-in's answer. */
  calls: [] as { fn: string; args: Record<string, unknown> }[],
  answer: (_fn: string, _args: Record<string, unknown>): unknown => null,
}));
vi.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: () => undefined,
    hasPlayServices: async () => true,
    signIn: async () => ({ type: 'success', data: { idToken: 'test-id-token', user: { email: 'member@example.com', name: 'Copy Owner' } } }),
    signOut: async () => undefined,
  },
  isErrorWithCode: () => false,
  statusCodes: {},
}));
// R-1132: the sign-out itself has its own test (test/cloud/signOutEndsHere.test.ts).
vi.mock('@/cloud/forgetSession', () => ({ forgetSession: async (alsoHere?: () => Promise<void>) => alsoHere?.() }));
vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    auth: {
      signInWithIdToken: async () => ({ data: { user: { id: h.userId, email: 'member@example.com' } }, error: null }),
      getSession: async () => ({ data: { session: null } }),
    },
    rpc: (fn: string, args: Record<string, unknown>) => {
      h.calls.push({ fn, args });
      const call = Promise.resolve({ data: h.answer(fn, args), error: null, status: 200 });
      return Object.assign(call, { abortSignal: () => call, setHeader: () => call });
    },
  }),
  hasSupabase: () => false,
}));

const MEMBER: OnboardingInput = {
  name: 'Copy Owner',
  phoneE164: '+919876500000',
  goal: 'muscle',
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: '',
  bodyWeightKg: 78,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};

/** A stand-in for 0032: newest edit wins, deletes kept as empty rows, pages in (kind, id) order. */
class FakeServer {
  rows = new Map<string, ServerItem>();
  fail: SendFailure | null = null;
  getFail: SendFailure | null = null;
  refuseId: string | null = null;
  puts = 0;
  api: CopyApi = {
    put: async (ops: readonly QueueOp[]) => {
      this.puts++;
      if (this.fail) return { ok: false, failure: this.fail };
      if (this.refuseId && ops.some((o) => o.id === this.refuseId)) return { ok: false, failure: 'refused' };
      let saved = 0;
      const olderIds: { kind: ItemKind; id: string }[] = [];
      for (const o of ops) {
        const k = `${o.kind}:${o.id}`;
        const was = this.rows.get(k);
        if (!was || was.editedAt <= o.editedAt) {
          this.rows.set(k, { kind: o.kind, id: o.id, v: 1, data: o.data, editedAt: o.editedAt });
          saved++;
        } else olderIds.push({ kind: o.kind, id: o.id });
      }
      return { ok: true, data: { saved, older: olderIds.length, olderIds } };
    },
    get: async (afterKind: string, afterId: string, limit: number) => {
      if (this.getFail) return { ok: false, failure: this.getFail };
      const all = [...this.rows.values()].sort((a, b) => (a.kind + '\u0000' + a.id < b.kind + '\u0000' + b.id ? -1 : 1));
      const after = afterKind + '\u0000' + afterId;
      const items = all.filter((r) => r.kind + '\u0000' + r.id > after).slice(0, limit);
      const last = items[items.length - 1];
      return { ok: true, data: { items, rows: items.length, last: last ? { kind: last.kind, id: last.id } : null } };
    },
  };
  live(kind: string): ServerItem[] {
    return [...this.rows.values()].filter((r) => r.kind === kind && r.data != null);
  }
}

const ACCOUNT = { userId: '11111111-2222-3333-4444-555555555555', email: 'member@example.com', name: 'Copy Owner', since: 1 };

let db: RealDb;

async function phone(opts: { db?: RealDb; member?: OnboardingInput | null } = {}): Promise<RealDb> {
  db = await bootRealApp(opts.db ? { db: opts.db } : {});
  if (!opts.db && opts.member !== null) await (await import('@/onboarding/db/dataActions')).completeOnboarding(opts.member ?? MEMBER);
  return db;
}

async function signIn(server: FakeServer): Promise<typeof import('@/cloud/copySync')> {
  const { setStoredAccount } = await import('@/cloud/accountMeta');
  await setStoredAccount(ACCOUNT);
  const sync = await import('@/cloud/copySync');
  sync.setCopyApi(server.api);
  return sync;
}

const exerciseId = (name: string): string => db.all<{ id: string }>('SELECT id FROM exercises WHERE name = ?', [name])[0].id;

async function workout(startedAt: number, sets: [string, number, number][], id?: string): Promise<string> {
  const { createSession } = await import('@/db/repos/workoutRepo');
  const { addSetsWithMeta } = await import('@/tracker/db/trackerSets');
  const day = new Date(startedAt).toISOString().slice(0, 10);
  const s = await createSession({ dateISO: day, dayType: 'push', source: 'manual', startedAt, endedAt: startedAt + 3600_000 });
  await addSetsWithMeta(s.id, sets.map(([name, kg, reps]) => ({ exerciseId: exerciseId(name), weightKg: kg, reps, isWarmup: false })));
  if (id) {
    db.raw.run('PRAGMA foreign_keys = OFF');
    db.raw.run('UPDATE workout_sessions SET id = ? WHERE id = ?', [id, s.id]);
    db.raw.run('UPDATE set_entries SET session_id = ? WHERE session_id = ?', [id, s.id]);
    db.raw.run('PRAGMA foreign_keys = ON');
    return id;
  }
  return s.id;
}

const workouts = (): { id: string; started_at: number; notes: string | null; sets: number }[] =>
  db.all('SELECT w.id, w.started_at, w.notes, (SELECT COUNT(*) FROM set_entries s WHERE s.session_id = w.id) AS sets FROM workout_sessions w ORDER BY w.started_at');
const queued = (): { kind: string; item_id: string; attempts: number; next_try_at: number }[] =>
  db.all('SELECT kind, item_id, attempts, next_try_at FROM cloud_copy_queue ORDER BY kind, item_id');

const T = Date.UTC(2026, 9, 1, 6);
const DAY = 86_400_000;

/** What the exercise page shows: the total of each workout (newest first), the bests and the record log. */
async function shown(name: string): Promise<{ totals: number[]; bests: Record<string, number>; log: string[] }> {
  const { getExerciseOverview } = await import('@/tracker/services/exerciseStats');
  const id = exerciseId(name);
  const ov = (await getExerciseOverview(id))!;
  return {
    totals: ov.history.map((x) => x.volumeKg),
    bests: Object.fromEntries(ov.records.bests.map((b) => [b.kind, b.value])),
    log: db
      .all<{ kind: string; value: number }>('SELECT kind, value FROM personal_records WHERE exercise_id = ? ORDER BY date_iso, kind', [id])
      .map((r) => `${r.kind} ${r.value}`),
  };
}
const countings = (name: string): (string | null)[] =>
  db
    .all<{ m: string | null }>('SELECT s.load_mode AS m FROM set_entries s JOIN workout_sessions w ON w.id = s.session_id WHERE s.exercise_id = ? ORDER BY w.started_at, s.set_number', [exerciseId(name)])
    .map((r) => r.m);

/** The first phone sends its copy. */
async function send(server: FakeServer, at: number): Promise<void> {
  const sync = await signIn(server);
  await sync.scanCopy(() => at);
  expect((await sync.drainCopy(() => at)).left).toBe(0);
}
async function newPhone(server: FakeServer, at: number): Promise<typeof import('@/cloud/copySync')> {
  await phone({ member: { ...MEMBER, name: 'New Phone' } });
  const sync = await signIn(server);
  expect((await sync.bringBackCopy(() => at)).ok).toBe(true);
  return sync;
}

/** R-1330: the rows of the account's list of how library exercises count, or null when there is none. */
function listOf(server: FakeServer): unknown[][] | null {
  const d = server.rows.get('p:count')?.data;
  return d ? (JSON.parse(d) as unknown[]).slice(1) as unknown[][] : null;
}

/** R-1330: the account and this phone as an app from before the list left them. */
function beforeUpdate(server: FakeServer, on: RealDb): void {
  server.rows.delete('p:count');
  on.raw.run("DELETE FROM cloud_copy_state WHERE kind = 'p' AND item_id = 'count'");
  on.raw.run("DELETE FROM cloud_copy_queue WHERE kind = 'p' AND item_id = 'count'");
  on.raw.run("DELETE FROM meta WHERE key = 'cloud_copy_counting'");
}

const CUR = 'Dumbbell Curl';
const CUR_REF = 'c:dumbbell_curl';
const RAISE = 'Lateral Raise';
const RAISE_REF = 'c:lateral_raise';
const BOOK = 'cloud_copy_counting';

const meta = (key: string): string | undefined => db.all<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])[0]?.value;
const totals = async (name: string): Promise<number[]> => (await shown(name)).totals;
const loadMode = (name: string): string | null => db.all<{ m: string | null }>('SELECT load_mode AS m FROM exercises WHERE name = ?', [name])[0].m;

async function counts(name: string, mode: 'one' | 'both' | 'side'): Promise<void> {
  await (await import('@/tracker/db/exerciseInfo')).setExerciseLoadMode(exerciseId(name), mode);
}
/** All kg of the first week, as the leaderboard and the week report add them up. */
async function week(): Promise<number> {
  const { getSessionTotalsBetween } = await import('@/tracker/services/volumeService');
  return (await getSessionTotalsBetween('2026-10-01', '2026-10-07')).reduce((s, x) => s + x.volumeKg, 0);
}
/** The old phone: Dumbbell Curl counts as typed, one workout of 24 kg x 10. */
async function oldPhone(): Promise<RealDb> {
  const p = await phone();
  await counts(CUR, 'one');
  await workout(T, [[CUR, 24, 10]]);
  return p;
}
/** The stand-in's calls, with some of them changed. */
function withApi(server: FakeServer, change: Partial<CopyApi>): CopyApi {
  return { ...server.api, ...change };
}
const isList = (o: { kind: string; id: string }): boolean => o.kind === 'p' && o.id === 'count';

beforeEach(() => {
  vi.resetModules();
  fs.files.clear();
  h.calls = [];
  h.answer = () => null;
});

describe('a new phone shows the same totals', () => {
  it('returning member on a new phone, as typed: 24 kg x 10 stays 240 kg (not 480), and the records and the week too', async () => {
    await oldPhone();
    const before = await shown(CUR);
    const weekBefore = await week();
    expect(before.totals).toEqual([240]);
    const server = new FakeServer();
    await send(server, T + DAY);

    await newPhone(server, T + 2 * DAY);
    expect(await shown(CUR)).toEqual(before);
    expect(await week()).toBe(weekBefore);
    expect(countings(CUR)).toEqual([null]);
  });

  it('a real Hevy import: the counting that the import set by itself comes too', async () => {
    await phone();
    const { runImport } = await import('@/tracker/services/hevyImport');
    const set = { weightKg: 24, reps: 10, isWarmup: false, setType: 'normal' as const, rpe: null, setIndex: 0, durationSec: null, distanceM: null };
    const one = { title: 'Arms', dayType: 'pull' as const, startedAt: T, endedAt: T + 3600_000, dateISO: '2026-10-01', exercises: [{ title: CUR, sets: [set], supersetId: null, note: null }] };
    await runImport({ workouts: [one], distinctExerciseTitles: [CUR], skippedRows: 0, totalSetRows: 1, timedRows: 0 }, { mode: 'merge' });
    await (await import('@/tracker/services/prRebuild')).rebuildRecordsSoon([exerciseId(CUR)]);
    const before = await shown(CUR);
    const weekBefore = await week();
    expect(before.totals).toEqual([240]);
    const server = new FakeServer();
    await send(server, T + DAY);

    await newPhone(server, T + 2 * DAY);
    expect(await shown(CUR)).toEqual(before);
    expect(await week()).toBe(weekBefore);
  });

  it('the next workout on the new phone counts as typed too: 240 kg', async () => {
    await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    await newPhone(server, T + 2 * DAY);
    await workout(T + 3 * DAY, [[CUR, 24, 10]]);
    expect(await totals(CUR)).toEqual([240, 240]);
  });

  it('the counting was changed half-way: 400 kg from before it, 240 kg from after it', async () => {
    await phone();
    await workout(T, [[CUR, 20, 10]]);
    await counts(CUR, 'one');
    await workout(T + DAY, [[CUR, 24, 10]]);
    expect(await totals(CUR)).toEqual([240, 400]);
    const server = new FakeServer();
    await send(server, T + 2 * DAY);
    await newPhone(server, T + 3 * DAY);
    expect(await totals(CUR)).toEqual([240, 400]);
  });

  it('an added weight stays: a "reps only" library exercise that is logged with weight here', async () => {
    await phone();
    const { CATALOG } = await import('@/tracker/catalog/exerciseCatalog');
    const name = CATALOG.find((e) => e.type === 'reps')!.name;
    db.raw.run("UPDATE exercises SET log_type = 'weighted' WHERE name = ?", [name]);
    await workout(T, [[name, 10, 8]]);
    const before = await shown(name);
    const server = new FakeServer();
    await send(server, T + DAY);
    await newPhone(server, T + 2 * DAY);
    expect(db.all('SELECT log_type FROM exercises WHERE name = ?', [name])).toEqual([{ log_type: 'weighted' }]);
    expect(await shown(name)).toEqual(before);
  });

  it('nobody changes anything after the update: the first copy sends the list and no workout, the next one nothing', async () => {
    const old = await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    beforeUpdate(server, old);
    const sync = await import('@/cloud/copySync');
    const plan = await sync.scanCopy(() => T + 2 * DAY);
    expect(plan!.ops.map((o) => `${o.kind}:${o.id}`)).toEqual(['p:count']);
    expect((await sync.drainCopy(() => T + 2 * DAY)).left).toBe(0);
    expect(listOf(server)).toEqual([[1, CUR_REF, 'one']]);
    const puts = server.puts;
    expect((await sync.scanCopy(() => T + 3 * DAY))!.ops).toEqual([]);
    await sync.drainCopy(() => T + 3 * DAY);
    expect(server.puts).toBe(puts);
  });
});

describe('two phones, and the order of things', () => {
  it('two phones, two lists: the account holds both rows after both sent', async () => {
    await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    await phone();
    await counts(RAISE, 'one');
    await workout(T + DAY, [[RAISE, 10, 12]]);
    await send(server, T + 2 * DAY);
    expect(listOf(server)).toEqual([[1, CUR_REF, 'one'], [1, RAISE_REF, 'one']]);
  });

  it('the newest real change wins, also when the older one is sent last; a phone that only received it never counts as the one that changed it', async () => {
    const a = await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    const b = await phone();
    await workout(T + DAY, [[CUR, 20, 10]]);
    await send(server, T + DAY);
    // Phone B changes first, and its copy waits; phone A changes later and sends at once.
    await counts(CUR, 'one');
    await (await import('@/cloud/copySync')).scanCopy(() => T + 2 * DAY);
    await phone({ db: a });
    await signIn(server);
    await counts(CUR, 'side');
    await send(server, T + 3 * DAY);
    const newest = [[T + 3 * DAY, CUR_REF, 'side']];
    expect(listOf(server)).toEqual(newest);
    await phone({ db: b });
    const syncB = await signIn(server);
    expect((await syncB.drainCopy(() => T + 4 * DAY)).left).toBe(0);
    expect(listOf(server)).toEqual(newest);
    expect(loadMode(CUR)).toBe('one');

    const syncC = await newPhone(server, T + 5 * DAY);
    expect(loadMode(CUR)).toBe('side');
    await workout(T + 5 * DAY, [[CUR, 10, 10]]);
    await syncC.scanCopy(() => T + 6 * DAY);
    await syncC.drainCopy(() => T + 6 * DAY);
    expect(listOf(server)).toEqual(newest);
  });

  it("back to the library's way: the row stays, a new phone counts two dumbbells, the old set keeps 240 kg", async () => {
    await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    await counts(CUR, 'both');
    await send(server, T + 2 * DAY);
    expect(listOf(server)).toEqual([[T + 2 * DAY, CUR_REF]]);
    await newPhone(server, T + 3 * DAY);
    await workout(T + 4 * DAY, [[CUR, 24, 10]]);
    expect(await totals(CUR)).toEqual([480, 240]);
  });

  it('two bring-backs in a row, as on the welcome screen: 240 kg after both', async () => {
    await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    const sync = await newPhone(server, T + 2 * DAY);
    expect(await totals(CUR)).toEqual([240]);
    expect((await sync.bringBackCopy(() => T + 2 * DAY)).ok).toBe(true);
    expect(await totals(CUR)).toEqual([240]);
  });

  it('the read is cut: nothing is written; the next bring-back shows 240 kg', async () => {
    await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    await phone();
    const sync = await signIn(server);
    let pages = 0;
    sync.setCopyApi(
      withApi(server, {
        get: async (kind, id) => {
          if (++pages === 2) return { ok: false, failure: 'offline' };
          const r = await server.api.get(kind, id, 3);
          return r.ok ? { ok: true, data: { ...r.data, rows: sync.PAGE } } : r;
        },
      }),
    );
    expect((await sync.bringBackCopy(() => T + 2 * DAY)).ok).toBe(false);
    expect(pages).toBe(2);
    expect(workouts()).toEqual([]);
    expect(loadMode(CUR)).toBeNull();
    sync.setCopyApi(server.api);
    expect((await sync.bringBackCopy(() => T + 2 * DAY)).ok).toBe(true);
    expect(await totals(CUR)).toEqual([240]);
  });

  it("an own exercise with the library's name, here for two dumbbells: the account's set stays 240 kg", async () => {
    await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    await phone();
    db.raw.run(`UPDATE exercises SET catalog_key = NULL, muscles = '{"primary":["biceps"],"secondary":[]}', load_mode = 'both' WHERE name = ?`, [CUR]);
    const sync = await signIn(server);
    expect((await sync.bringBackCopy(() => T + 2 * DAY)).ok).toBe(true);
    expect(await totals(CUR)).toEqual([240]);
    expect(loadMode(CUR)).toBe('both');
  });

  it('GUARD a phone in use: its own 400 kg and its counting stay, and no workout is sent because of the list', async () => {
    await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    await phone();
    const mine = await workout(T + DAY, [[CUR, 20, 10]]);
    const sync = await signIn(server);
    await sync.bringBackCopy(() => T + 2 * DAY);
    const own = async (): Promise<number> => (await (await import('@/tracker/services/volumeService')).getSessionTotalsBetween('2026-10-02', '2026-10-02'))[0].volumeKg;
    expect(await own()).toBe(400);
    expect(loadMode(CUR)).toBeNull();
    const plan = await sync.scanCopy(() => T + 3 * DAY);
    expect(plan!.ops.filter((o) => o.kind === 'w').map((o) => o.id)).toEqual([mine]);
  });

  it('GUARD the item comes later: nothing on the new phone changes by itself, and it sends nothing', async () => {
    const old = await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    beforeUpdate(server, old);
    const sync = await newPhone(server, T + 2 * DAY);
    await sync.scanCopy(() => T + 2 * DAY);
    await sync.drainCopy(() => T + 2 * DAY);
    const there = db;
    const was = await totals(CUR);
    await phone({ db: old });
    await send(server, T + 3 * DAY);
    await phone({ db: there });
    const again = await signIn(server);
    expect((await again.bringBackCopy(() => T + 4 * DAY)).ok).toBe(true);
    expect(await totals(CUR)).toEqual(was);
    expect(loadMode(CUR)).toBeNull();
    expect((await again.scanCopy(() => T + 5 * DAY))!.ops).toEqual([]);
  });

  it('GUARD a phone without a list sends no list and never deletes the one of another phone', async () => {
    const row: ServerItem = { kind: 'p', id: 'count', v: 1, data: JSON.stringify([1, [1, CUR_REF, 'one']]), editedAt: T };
    const server = new FakeServer();
    server.rows.set('p:count', row);
    await phone();
    await workout(T, [[RAISE, 10, 12]]);
    await send(server, T + DAY);
    await send(server, T + 2 * DAY);
    expect(server.rows.get('p:count')).toEqual(row);
  });

  it('GUARD a copy that an old app made: the workouts come back as today, and this phone sends no guess', async () => {
    const old = await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    beforeUpdate(server, old);
    const sync = await newPhone(server, T + 2 * DAY);
    expect(workouts()).toHaveLength(1);
    await sync.scanCopy(() => T + 3 * DAY);
    await sync.drainCopy(() => T + 3 * DAY);
    expect(listOf(server)).toBeNull();
  });

  it('GUARD a member without a counting of their own: no list, nothing sent for it', async () => {
    await phone();
    await workout(T, [[CUR, 20, 10]]);
    const server = new FakeServer();
    const sync = await signIn(server);
    expect((await sync.scanCopy(() => T + DAY))!.ops.filter(isList)).toEqual([]);
    await sync.drainCopy(() => T + DAY);
    expect(listOf(server)).toBeNull();
  });
});

describe('what is really sent', () => {
  it("the account's list is read first, then the joined one goes as kind p, id count; an old app leaves it out", async () => {
    await oldPhone();
    const sync = await signIn(new FakeServer());
    sync.setCopyApi(null); // the real calls (copyApi.ts); only the Supabase client is a stand-in
    const theirs = T + 9 * DAY;
    h.answer = (fn) => (fn === 'member_copy_get' ? [{ k: 'p', i: 'count', v: 1, d: JSON.stringify([1, [5, RAISE_REF, 'one']]), e: theirs }] : { saved: 9, older: 0, olderIds: [] });
    await sync.scanCopy(() => T + DAY);
    expect((await sync.drainCopy(() => T + DAY)).left).toBe(0);
    expect(h.calls[0]).toEqual({ fn: 'member_copy_get', args: { p_after_kind: 'p', p_after_id: 'coun', p_limit: 1 } });
    const put = h.calls.find((c) => c.fn === 'member_copy_put')!;
    const items = put.args.p_items as { k: string; i: string; v: number; d: string; e: number }[];
    const list = items.find((o) => o.k === 'p' && o.i === 'count')!;
    expect(list.v).toBe(1);
    expect(list.e).toBeGreaterThanOrEqual(theirs);
    const { unpackCounting, unpackPrefs } = await import('@/cloud/pack');
    expect(unpackCounting(list.d)).toEqual([[1, CUR_REF, 'one'], [5, RAISE_REF, 'one']]);
    expect(unpackPrefs(list.d)).toBeNull();
  });
});

describe('undo, and a workout that runs', () => {
  /** Another phone's things: Dumbbell Curl as typed, 24 kg x 10. As a backup file and as a Drive copy. */
  async function otherPhone() {
    await oldPhone();
    const { collectBackup } = await import('@/backup/backupCollect');
    const { file } = await collectBackup({ app: 'MettleUp', appVersion: '0.90.0', units: 'metric', settings: {}, exists: () => false });
    const { exportSnapshot } = await import('@/cloud/snapshot');
    return { file, json: await exportSnapshot() };
  }

  for (const way of ['the message after the restore', 'Settings'] as const) {
    it(`GUARD undo while signed in (${way}): the own set stays 400 kg, here and on a third phone`, async () => {
      const { file, json } = await otherPhone();
      await phone();
      const mine = await workout(T + DAY, [[CUR, 20, 10]]);
      const server = new FakeServer();
      await send(server, T + 2 * DAY);
      let sync = await signIn(server);
      let undo: () => Promise<unknown>;
      if (way === 'Settings') {
        const { useBackup } = await import('@/store/backupStore');
        const { describeSnapshot, parseSnapshot } = await import('@/cloud/snapshot');
        useBackup.setState({ found: { ...describeSnapshot(parseSnapshot(json)), json } });
        expect(await useBackup.getState().restoreFound()).toBe(true);
        undo = () => useBackup.getState().undoRestore();
      } else {
        const { restoreSafetyCopy, takeSafetyCopy } = await import('@/onboarding/db/importSafety');
        const { restoreInTransaction } = await import('@/backup/backupRestore');
        const { getDb } = await import('@/db');
        const copy = await takeSafetyCopy();
        let ids: string[] = [];
        await getDb().withExclusiveTransactionAsync(async (tx) => {
          ids = (await restoreInTransaction(tx, file, 'replace', [])).sessionIds;
        });
        undo = () => restoreSafetyCopy(copy, { importedSessionIds: ids });
      }
      expect(loadMode(CUR)).toBe('one');
      await sync.copyNow('after the restore', { force: true });
      expect(meta('cloud_copy_merge_pending')).toBe('');
      await undo();
      await sync.copyNow('after the undo', { force: true });
      expect(meta('cloud_copy_merge_pending')).toBe('');
      expect(loadMode(CUR)).toBeNull();
      const own = async (): Promise<number> => (await (await import('@/tracker/services/volumeService')).getSessionTotalsBetween('2026-10-02', '2026-10-02'))[0].volumeKg;
      expect(await own()).toBe(400);

      sync = await newPhone(server, Math.max(...[...server.rows.values()].map((r) => r.editedAt)) + DAY);
      expect(workouts().map((w) => w.id)).toContain(mine);
      expect(await own()).toBe(400);
    });
  }

  it('a workout starts while the copy is read: nothing is written until it is over; the next copy brings it back', async () => {
    await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    await phone();
    const sync = await signIn(server);
    const { setMeta } = await import('@/db');
    await setMeta('cloud_copy_merge_pending', '1');
    const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
    sync.setCopyApi(
      withApi(server, {
        get: async (kind, id, limit) => {
          useActiveWorkout.setState({ active: true } as never);
          return server.api.get(kind, id, limit);
        },
      }),
    );
    await sync.copyNow('test', { force: true });
    expect(workouts()).toEqual([]);
    expect(meta('cloud_copy_merge_pending')).toBe('1');
    useActiveWorkout.setState({ active: false } as never);
    sync.setCopyApi(server.api);
    await sync.copyNow('after the workout', { force: true });
    expect(meta('cloud_copy_merge_pending')).toBe('');
    expect(await totals(CUR)).toEqual([240]);
  });
});

describe('nothing newer is lost, and nothing else waits', () => {
  it('an old setting here never beats a newer one', async () => {
    await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    await counts(CUR, 'side');
    await send(server, T + 5 * DAY);
    const newer = [[T + 5 * DAY, CUR_REF, 'side']];
    // Another phone, "as typed" since before the update, signs in.
    await oldPhone();
    const sync = await signIn(server);
    expect((await sync.bringBackCopy(() => T + 6 * DAY)).ok).toBe(true);
    await sync.scanCopy(() => T + 6 * DAY);
    await sync.drainCopy(() => T + 6 * DAY);
    expect(listOf(server)).toEqual(newer);
    expect(loadMode(CUR)).toBe('one');
  });

  it('the library itself changes: no row is made and nothing is sent; a row that is there keeps its time', async () => {
    await oldPhone();
    await workout(T + DAY, [[RAISE, 10, 12]]);
    const server = new FakeServer();
    await send(server, T + 2 * DAY);
    const { catalogEntry } = await import('@/tracker/catalog/exerciseCatalog');
    const entries = [catalogEntry('dumbbell_curl')!, catalogEntry('lateral_raise')!] as { loadMode?: string }[];
    const was = entries.map((e) => e.loadMode);
    try {
      for (const e of entries) e.loadMode = 'one';
      const sync = await import('@/cloud/copySync');
      expect((await sync.scanCopy(() => T + 3 * DAY))!.ops).toEqual([]);
      expect(listOf(server)).toEqual([[1, CUR_REF, 'one']]);
    } finally {
      entries.forEach((e, i) => (e.loadMode = was[i]));
    }
  });

  it('only the list cannot be read: the workouts of the same batch are sent, the list waits and goes later', async () => {
    await oldPhone();
    const server = new FakeServer();
    const sync = await signIn(server);
    sync.setCopyApi(withApi(server, { get: async () => ({ ok: false, failure: 'offline' }) }));
    await sync.scanCopy(() => T + DAY);
    await sync.drainCopy(() => T + DAY);
    expect(server.live('w')).toHaveLength(1);
    expect(queued().map((q) => `${q.kind}:${q.item_id}`)).toEqual(['p:count']);
    sync.setCopyApi(server.api);
    await sync.drainCopy(() => T + 2 * DAY);
    expect(queued()).toEqual([]);
    expect(listOf(server)).toEqual([[1, CUR_REF, 'one']]);
  });

  for (const [what, data] of [['a damaged list in the account', 'not json'], ['an emptied list', null]] as const) {
    it(`${what} counts as no list: this phone's rows are sent, never with an older time`, async () => {
      await oldPhone();
      const server = new FakeServer();
      server.rows.set('p:count', { kind: 'p', id: 'count', v: 1, data, editedAt: T + 9 * DAY });
      await send(server, T + DAY);
      expect(listOf(server)).toEqual([[1, CUR_REF, 'one']]);
      expect(server.rows.get('p:count')!.editedAt).toBeGreaterThanOrEqual(T + 9 * DAY);
    });
  }

  it('GUARD a damaged list in the account, on a new phone: left alone, the workouts come back; the list of this phone replaces it later', async () => {
    await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    const damaged: ServerItem = { kind: 'p', id: 'count', v: 1, data: '[1,[7,', editedAt: T + DAY };
    server.rows.set('p:count', damaged);

    // A phone without a list: nothing changes for the exercise, and the damaged one is not touched.
    const sync = await newPhone(server, T + 2 * DAY);
    expect(workouts()).toHaveLength(1);
    expect(loadMode(CUR)).toBeNull();
    expect((await sync.scanCopy(() => T + 3 * DAY))!.ops.filter(isList)).toEqual([]);
    await sync.drainCopy(() => T + 3 * DAY);
    expect(server.rows.get('p:count')).toEqual(damaged);

    // Once the member changes something here, this phone has a list.
    await counts(RAISE, 'one');
    await workout(T + 3 * DAY, [[RAISE, 10, 12]]);
    await sync.scanCopy(() => T + 4 * DAY);
    expect((await sync.drainCopy(() => T + 4 * DAY)).left).toBe(0);
    expect(listOf(server)).toEqual([[T + 4 * DAY, RAISE_REF, 'one']]);
  });

  it("a library exercise that this phone lacks, without a row in the list: made with the library's own log type, and nobody reads that as a change", async () => {
    await phone();
    const { CATALOG } = await import('@/tracker/catalog/exerciseCatalog');
    const entry = CATALOG.find((e) => e.type === 'reps')!;
    await workout(T, [[entry.name, 0, 12]]);
    const before = await shown(entry.name);
    const server = new FakeServer();
    await send(server, T + DAY);
    expect(listOf(server)).toBeNull();

    await phone({ member: { ...MEMBER, name: 'New Phone' } });
    db.raw.run('DELETE FROM exercises WHERE catalog_key = ?', [entry.key]);
    const sync = await signIn(server);
    expect((await sync.bringBackCopy(() => T + 2 * DAY)).ok).toBe(true);
    expect(db.all('SELECT log_type FROM exercises WHERE catalog_key = ?', [entry.key])).toEqual([{ log_type: 'reps' }]);
    expect(await shown(entry.name)).toEqual(before);
    expect((await sync.scanCopy(() => T + 3 * DAY))!.ops).toEqual([]);
    expect(listOf(server)).toBeNull();
  });

  it('sign-out during the read: nothing is written, and nothing is sent after it', async () => {
    await oldPhone();
    const server = new FakeServer();
    const sync = await signIn(server);
    await sync.scanCopy(() => T + DAY);
    const book = meta(BOOK);
    const waiting = queued();
    const { setStoredAccount } = await import('@/cloud/accountMeta');
    let asked = 0;
    sync.setCopyApi(
      withApi(server, {
        get: async (kind, id, limit) => {
          asked++;
          await setStoredAccount(null);
          return server.api.get(kind, id, limit);
        },
      }),
    );
    await sync.drainCopy(() => T + DAY);
    expect(asked).toBe(1);
    expect(server.puts).toBe(0);
    expect(meta(BOOK)).toBe(book);
    expect(queued()).toEqual(waiting);
  });

  /** The stand-in: another phone sends its list between this phone's read and its (first) send. */
  function anotherPhoneWasFirst(server: FakeServer): CopyApi {
    let first = true;
    return withApi(server, {
      put: async (ops, user) => {
        if (!first || !ops.some(isList)) return server.api.put(ops, user);
        first = false;
        server.rows.set('p:count', { kind: 'p', id: 'count', v: 1, data: JSON.stringify([1, [7, RAISE_REF, 'one']]), editedAt: T + 9 * DAY });
        return server.api.put(ops, user);
      },
    });
  }

  it('the server calls the list older: it stays in the queue, no bring-back is asked for, the next copy sends the joined list', async () => {
    await oldPhone();
    const server = new FakeServer();
    const sync = await signIn(server);
    sync.setCopyApi(anotherPhoneWasFirst(server));
    await sync.scanCopy(() => T + DAY);
    await sync.drainCopy(() => T + DAY);
    expect(queued().map((q) => `${q.kind}:${q.item_id}`)).toEqual(['p:count']);
    expect(meta('cloud_copy_merge_pending') ?? '').not.toBe('1');
    await sync.scanCopy(() => T + 2 * DAY);
    await sync.drainCopy(() => T + 2 * DAY);
    expect(queued()).toEqual([]);
    expect(listOf(server)).toEqual([[1, CUR_REF, 'one'], [7, RAISE_REF, 'one']]);
  });

  it('GUARD the server calls the list older: the card "your workouts are not being backed up" never appears (R-942)', async () => {
    await oldPhone();
    const server = new FakeServer();
    const sync = await signIn(server);
    const { readBackupStopped } = await import('@/cloud/backupStopped');
    // Everything else went up before: only the list is in this copy.
    await send(server, T + DAY);
    await counts(RAISE, 'one');
    await workout(T + DAY, [[RAISE, 10, 12]]);
    await sync.scanCopy(() => T + 2 * DAY);
    db.raw.run("DELETE FROM cloud_copy_queue WHERE item_id <> 'count'");
    expect(queued().map((q) => q.item_id)).toEqual(['count']);
    sync.setCopyApi(anotherPhoneWasFirst(server));
    const r = await sync.drainCopy(() => T + 2 * DAY);
    expect(r).toEqual({ sent: 0, failure: null, left: 1 });
    expect(queued().map((q) => `${q.kind}:${q.item_id}`)).toEqual(['p:count']);
    expect(meta('cloud_copy_needs_sign_in') ?? '').not.toBe('1');
    expect(await readBackupStopped(T + 2 * DAY)).toBe(false);
  });

  it('a value from a newer app: the exercise is left alone for it, and the row stays complete in the account', async () => {
    const theirs = [T, CUR_REF, 'three_dumbbells', null, 7];
    const server = new FakeServer();
    server.rows.set('p:count', { kind: 'p', id: 'count', v: 1, data: JSON.stringify([1, theirs]), editedAt: T });
    const sync = await newPhone(server, T + DAY);
    expect(loadMode(CUR)).toBeNull();
    await counts(RAISE, 'one');
    await workout(T + DAY, [[RAISE, 10, 12]]);
    await sync.scanCopy(() => T + 2 * DAY);
    await sync.drainCopy(() => T + 2 * DAY);
    expect(listOf(server)).toEqual([theirs, [T + 2 * DAY, RAISE_REF, 'one']]);
  });

  it('GUARD Start fresh: the list goes with the rest', async () => {
    await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    await phone();
    const sync = await signIn(server);
    sync.setCopyApi(
      withApi(server, {
        startFresh: async (before) => {
          for (const r of server.rows.values()) if (r.editedAt <= before) r.data = null;
          return { ok: true, data: { trashed: server.rows.size } };
        },
      }),
    );
    await (await import('@/cloud/restoreAsk')).recordRestoreAnswer(ACCOUNT.userId, { choice: 'fresh', at: T + 2 * DAY });
    await sync.copyNow('fresh', { force: true });
    expect(listOf(server)).toBeNull();
    expect(workouts()).toEqual([]);
  });

  it('GUARD erase, then another account signs in: nothing of the list stays, and it never goes to the other account', async () => {
    await oldPhone();
    const server = new FakeServer();
    await send(server, T + DAY);
    await (await import('@/cloud/copyLocal')).clearCopyTables();
    expect(meta(BOOK)).toBeUndefined();
    db.raw.run('DELETE FROM set_entries');
    db.raw.run('DELETE FROM workout_sessions');
    const other = new FakeServer();
    const sync = await signIn(other);
    await (await import('@/cloud/accountMeta')).setStoredAccount({ ...ACCOUNT, userId: '99999999-2222-3333-4444-555555555555' });
    await sync.scanCopy(() => T + 2 * DAY);
    await sync.drainCopy(() => T + 2 * DAY);
    expect(other.puts).toBeGreaterThan(0);
    expect(listOf(other)).toBeNull();
  });

  it('GUARD under 18: the list is not sent', async () => {
    await phone({ member: { ...MEMBER, age: 16 } });
    await counts(CUR, 'one');
    await workout(T, [[CUR, 24, 10]]);
    const server = new FakeServer();
    const sync = await signIn(server);
    await sync.scanCopy(() => T + DAY);
    await sync.drainCopy(() => T + DAY);
    expect(server.puts).toBe(0);
  });
});

describe('D9.10: a setting that was never told', () => {
  it('a bring-back of its first workouts never makes it a change of now: a third phone keeps 480 kg; a real change is told', async () => {
    await phone();
    await workout(T, [[CUR, 24, 10]]);
    const server = new FakeServer();
    await send(server, T + DAY);
    expect(listOf(server)).toBeNull();

    const b = await phone({ member: { ...MEMBER, name: 'New Phone' } });
    await counts(CUR, 'one');
    await counts(RAISE, 'one');
    const sync = await signIn(server);
    expect((await sync.bringBackCopy(() => T + 2 * DAY)).ok).toBe(true);
    expect(await totals(CUR)).toEqual([240]);
    await send(server, T + 3 * DAY);
    const list = listOf(server);
    await newPhone(server, T + 4 * DAY);
    expect(await totals(CUR)).toEqual([480]);
    expect(list).toBeNull();

    // Still told: the first set of an exercise that got none from the account, and a change made after the bring-back.
    await phone({ db: b });
    await workout(T + 5 * DAY, [[RAISE, 10, 10]]);
    await counts(CUR, 'side');
    await send(server, T + 5 * DAY);
    expect(listOf(server)).toEqual([
      [T + 5 * DAY, CUR_REF, 'side'],
      [T + 5 * DAY, RAISE_REF, 'one'],
    ]);
  });
});

describe('D9.11: a restore that replaces everything counts as a change made now', () => {
  type Way = 'a backup file' | 'the Drive copy';
  /** What this phone saves now; the function brings it back later with "Replace". */
  async function save(way: Way, change: (snapshot: { tables: Record<string, Record<string, unknown>[]> }) => void = () => undefined): Promise<() => Promise<void>> {
    if (way === 'a backup file') {
      const { collectBackup } = await import('@/backup/backupCollect');
      const { file } = await collectBackup({ app: 'MettleUp', appVersion: '0.90.0', units: 'metric', settings: {}, exists: () => false });
      return async () => {
        const { restoreInTransaction } = await import('@/backup/backupRestore');
        const { getDb } = await import('@/db');
        await getDb().withExclusiveTransactionAsync(async (tx) => void (await restoreInTransaction(tx, file, 'replace', [])));
      };
    }
    const { describeSnapshot, exportSnapshot, parseSnapshot } = await import('@/cloud/snapshot');
    const snapshot = JSON.parse(await exportSnapshot());
    change(snapshot);
    const json = JSON.stringify(snapshot);
    return async () => {
      const { useBackup } = await import('@/store/backupStore');
      useBackup.setState({ found: { ...describeSnapshot(parseSnapshot(json)), json } });
      expect(await useBackup.getState().restoreFound()).toBe(true);
    };
  }
  /** The copy after a restore: bring back, look, send. */
  async function copyAfter(server: FakeServer, at: number): Promise<void> {
    const sync = await signIn(server);
    expect((await sync.bringBackCopy(() => at, undefined, { settles: true })).ok).toBe(true);
    await send(server, at);
  }

  for (const way of ['a backup file', 'the Drive copy'] as const) {
    it(`${way}: the account's list follows this phone; the next workout is 240 kg here and on a new phone`, async () => {
      await oldPhone();
      const server = new FakeServer();
      await send(server, T + DAY);
      const restore = await save(way);
      await counts(CUR, 'both');
      await send(server, T + 2 * DAY);
      expect(listOf(server)).toEqual([[T + 2 * DAY, CUR_REF]]);
      await restore();
      expect(loadMode(CUR)).toBe('one');
      await copyAfter(server, T + 3 * DAY);
      await workout(T + 4 * DAY, [[CUR, 24, 10]]);
      expect(await totals(CUR)).toEqual([240, 240]);
      await send(server, T + 5 * DAY);
      const list = listOf(server);
      await newPhone(server, T + 6 * DAY);
      expect(await totals(CUR)).toEqual([240, 240]);
      expect(list).toEqual([[T + 3 * DAY, CUR_REF, 'one']]);
    });

    it(`GUARD ${way}: an exercise without sets in it takes the account's setting, so its workouts come back as 240 kg`, async () => {
      await phone();
      await workout(T, [[RAISE, 10, 10]]);
      const server = new FakeServer();
      await send(server, T + DAY);
      await counts(CUR, 'side');
      const restore = await save(way);
      await counts(CUR, 'one');
      await workout(T + DAY, [[CUR, 24, 10]]);
      await send(server, T + 2 * DAY);
      const told = [[T + 2 * DAY, CUR_REF, 'one']];
      expect(listOf(server)).toEqual(told);
      await restore();
      expect(loadMode(CUR)).toBe('side');
      await copyAfter(server, T + 3 * DAY);
      expect(loadMode(CUR)).toBe('one');
      expect(await totals(CUR)).toEqual([240]);
      expect(listOf(server)).toEqual(told);
    });

    it(`GUARD ${way}: a phone without a book tells its setting with an unknown time, so a known one wins`, async () => {
      await oldPhone();
      const server = new FakeServer();
      await send(server, T + DAY);
      const restore = await save(way);
      await counts(CUR, 'both');
      await send(server, T + 2 * DAY);
      db.raw.run('DELETE FROM meta WHERE key = ?', [BOOK]);
      await restore();
      await copyAfter(server, T + 3 * DAY);
      expect(listOf(server)).toEqual([[T + 2 * DAY, CUR_REF]]);
    });
  }

  it('GUARD a restore that is undone before the next copy: nothing differs, so the list keeps its time', async () => {
    await phone();
    await workout(T, [[RAISE, 10, 10]]);
    await counts(CUR, 'side');
    const restore = await save('a backup file');
    await counts(CUR, 'one');
    await workout(T + DAY, [[CUR, 24, 10]]);
    const server = new FakeServer();
    await send(server, T + 2 * DAY);
    await counts(CUR, 'both');
    await send(server, T + 3 * DAY);
    await counts(CUR, 'one');
    await send(server, T + 4 * DAY);
    const told = [[T + 4 * DAY, CUR_REF, 'one']];
    const { restoreSafetyCopy, takeSafetyCopy } = await import('@/onboarding/db/importSafety');
    const copy = await takeSafetyCopy();
    await restore();
    expect(loadMode(CUR)).toBe('side');
    await restoreSafetyCopy(copy, {});
    expect(loadMode(CUR)).toBe('one');
    await copyAfter(server, T + 5 * DAY);
    expect(listOf(server)).toEqual(told);
  });

  it('GUARD a Drive copy of an older app, which holds no countings, and a file that names none: no change is told', async () => {
    const p = await phone();
    await workout(T, [[CUR, 24, 10]]);
    const file = await save('a backup file');
    const drive = await save('the Drive copy', (s) => {
      for (const t of ['exercises', 'set_entries']) for (const r of s.tables[t]) delete r.load_mode;
    });
    const server = new FakeServer();
    await send(server, T + DAY);
    await counts(CUR, 'one');
    await send(server, T + 2 * DAY);
    const told = [[T + 2 * DAY, CUR_REF, 'one']];
    expect(listOf(server)).toEqual(told);
    await file();
    expect(loadMode(CUR)).toBe('one');
    await copyAfter(server, T + 3 * DAY);
    expect(listOf(server)).toEqual(told);
    await phone({ db: p });
    await signIn(server);
    await drive();
    expect(loadMode(CUR)).toBeNull();
    await copyAfter(server, T + 4 * DAY);
    expect(listOf(server)).toEqual(told);
  });
});

describe('D9.12: a phone whose date runs ahead', () => {
  /** 0183: the server keeps an item's own time at most one day ahead of its own clock. */
  class ClockServer extends FakeServer {
    now = T;
    constructor() {
      super();
      const { put } = this.api;
      this.api.put = (ops, userId) => put(ops.map((o) => ({ ...o, editedAt: Math.min(o.editedAt, this.now + DAY) })), userId);
    }
  }
  const AHEAD = Date.UTC(2030, 0, 1);

  for (const later of ['is right again', 'still runs ahead'] as const) {
    it(`never locks a setting: a newer choice of another phone stays, also when the first phone's date ${later}; both end with the same list and stop sending`, async () => {
      const server = new ClockServer();
      const a = await phone();
      await workout(T, [[CUR, 24, 10], [RAISE, 10, 10]]);
      await send(server, T);
      server.now = T + 2 * DAY;
      await counts(CUR, 'one');
      await send(server, AHEAD);

      const b = await phone();
      await workout(T + DAY, [[CUR, 20, 10]]);
      await send(server, server.now);
      await counts(CUR, 'side');
      server.now = T + 5 * DAY;
      await send(server, server.now);
      const newest = [T + 5 * DAY, CUR_REF, 'side'];
      expect(listOf(server)).toEqual([newest]);
      await newPhone(server, T + 6 * DAY);
      expect(loadMode(CUR)).toBe('side');

      // The first phone sends its list again, for another exercise.
      const dateOfA = (): number => (later === 'is right again' ? server.now : AHEAD + (server.now - T));
      await phone({ db: a });
      server.now = T + 7 * DAY;
      await counts(RAISE, 'one');
      await send(server, dateOfA());
      expect(listOf(server)?.[0]).toEqual(newest);
      expect(listOf(server)?.[1].slice(1)).toEqual([RAISE_REF, 'one']);

      // Both bring the account back, three times each: the lists become the same, and then nothing is sent any more.
      const lists: unknown[] = [];
      let puts = 0;
      for (let round = 0; round < 3; round++) {
        lists.length = 0;
        puts = server.puts;
        for (const [on, date] of [[b, () => server.now], [a, dateOfA]] as const) {
          server.now += DAY;
          await phone({ db: on });
          const sync = await signIn(server);
          expect((await sync.bringBackCopy(date, undefined, { settles: true })).ok).toBe(true);
          await send(server, date());
          lists.push((JSON.parse(meta(BOOK)!) as { list: unknown }).list);
        }
      }
      expect(server.puts).toBe(puts);
      expect(lists[0]).toEqual(lists[1]);
      expect((lists[0] as unknown[]).slice(1)).toEqual(listOf(server));

      // A choice made on the first phone still wins over all of it.
      await counts(CUR, 'both');
      server.now += DAY;
      await send(server, dateOfA());
      await newPhone(server, server.now + DAY);
      expect(loadMode(CUR)).toBeNull();
    });
  }
});
