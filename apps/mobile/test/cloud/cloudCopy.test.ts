/**
 * The cloud copy end to end on a REAL database (tracker #50): the queue (offline, retries, a newer
 * edit while one is on its way, one bad item never blocks the rest) and bringing the copy back to a
 * new phone (no duplicate workouts, the newest edit wins, nothing sent back twice). The server is a
 * stand-in with 0032's own rule: an older edit never replaces a newer one. Made-up data.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CopyApi } from '@/cloud/copySync';
import { ACCOUNT_WORDS, copyStatusLine } from '@/cloud/accountWords';
import { classifyCopyError, type QueueOp, type SendFailure, type ServerItem } from '@/cloud/copyPlan';
import type { ItemKind, ProfileRow } from '@/cloud/pack';
import type { OnboardingInput } from '@/onboarding/form';
import { LIBRARY_SIZE, phoneAtV2 } from '../helpers/libraryV2';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

vi.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async () => ({ exists: false, size: 0 }),
  deleteAsync: async () => undefined,
  readDirectoryAsync: async () => [],
}));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
// A build WITH the member account (so the account's own rules run), but no real server: the Supabase
// client and Google are stand-ins that sign in as `h.userId`.
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'k', googleWebClientId: '123.apps.googleusercontent.com' } } },
}));
const h = vi.hoisted(() => ({ userId: 'user-1' }));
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

beforeEach(() => {
  vi.resetModules();
});

describe('nobody signed in: nothing at all', () => {
  it('a scan without an account queues nothing and calls nobody', async () => {
    await phone();
    await workout(T, [['Barbell Bench Press', 80, 5]]);
    const server = new FakeServer();
    const sync = await import('@/cloud/copySync');
    sync.setCopyApi(server.api);
    expect(await sync.scanCopy()).toBeNull();
    expect((await sync.drainCopy()).sent).toBe(0);
    expect(server.puts).toBe(0);
  });

  it('demo data is never copied, even signed in', async () => {
    await phone();
    await workout(T, [['Barbell Bench Press', 80, 5]]);
    db.raw.run("INSERT INTO meta(key, value) VALUES('demo_data', '1') ON CONFLICT(key) DO UPDATE SET value = '1'");
    const sync = await signIn(new FakeServer());
    expect(await sync.scanCopy()).toBeNull();
  });
});

describe('the queue', () => {
  it('works offline: the copy waits, tries again later, and goes when the internet is back', async () => {
    await phone();
    await workout(T, [['Barbell Bench Press', 80, 5], ['Barbell Bench Press', 80, 5]]);
    await workout(T + DAY, [['Barbell Squat', 100, 5]]);
    const server = new FakeServer();
    const sync = await signIn(server);
    let now = T + 10 * DAY;
    const clock = (): number => now;

    const plan = await sync.scanCopy(clock);
    expect(plan!.ops.filter((o) => o.kind === 'w')).toHaveLength(2);
    expect(queued().map((q) => q.kind).sort()).toEqual(['b', 'u', 'w', 'w']);

    server.fail = 'offline';
    const first = await sync.drainCopy(clock);
    expect(first).toMatchObject({ sent: 0, failure: 'offline', left: 4 });
    expect(queued().every((q) => q.attempts === 1 && q.next_try_at === now + 30_000)).toBe(true);

    // 10 seconds later: not due yet, the server is not even asked.
    now += 10_000;
    const puts = server.puts;
    expect((await sync.drainCopy(clock)).sent).toBe(0);
    expect(server.puts).toBe(puts);

    // Online again, after the wait.
    server.fail = null;
    now += 25_000;
    const second = await sync.drainCopy(clock);
    expect(second).toMatchObject({ sent: 4, failure: null, left: 0 });
    expect(server.live('w')).toHaveLength(2);
    expect((await sync.copyStatus()).lastAt).toBe(now);

    // Nothing changed: the next scan queues nothing.
    expect((await sync.scanCopy(clock))!.ops).toEqual([]);
  });

  it('an edit and a delete are sent; an emptied phone sends no deletes', async () => {
    await phone();
    const a = await workout(T, [['Barbell Bench Press', 80, 5]]);
    const b = await workout(T + DAY, [['Barbell Bench Press', 82.5, 5]]);
    const server = new FakeServer();
    const sync = await signIn(server);
    await sync.scanCopy(() => T + 5 * DAY);
    await sync.drainCopy(() => T + 5 * DAY);

    db.raw.run("UPDATE workout_sessions SET notes = 'felt strong' WHERE id = ?", [a]);
    const { deleteSession } = await import('@/db/repos/workoutRepo');
    await deleteSession(b);
    const plan = await sync.scanCopy(() => T + 6 * DAY);
    expect(plan!.ops.map((o) => `${o.id}:${o.data == null ? 'deleted' : 'changed'}`).sort()).toEqual([`${a}:changed`, `${b}:deleted`].sort());
    await sync.drainCopy(() => T + 6 * DAY);
    expect(server.rows.get(`w:${b}`)!.data).toBeNull();
    expect(server.rows.get(`w:${a}`)!.data).toContain('felt strong');

    // Every workout gone at once (a wipe, a bug): held, never sent.
    await workout(T + 2 * DAY, [['Barbell Bench Press', 85, 5]]);
    await sync.scanCopy(() => T + 7 * DAY);
    await sync.drainCopy(() => T + 7 * DAY);
    db.raw.run('DELETE FROM set_entries');
    db.raw.run('DELETE FROM workout_sessions');
    const wiped = await sync.scanCopy(() => T + 8 * DAY);
    expect(wiped!.held).toBe(2);
    expect(wiped!.ops.filter((o) => o.kind === 'w')).toEqual([]);
  });

  it('a newer edit queued while the older one was on its way is not lost', async () => {
    await phone();
    await workout(T, [['Barbell Bench Press', 80, 5]]);
    await signIn(new FakeServer());
    const local = await import('@/cloud/copyLocal');
    await local.initCloudCopySchema();
    await local.queueOps(db, [{ kind: 'w', id: 'x', data: '"v1"', editedAt: 100 }]);
    await local.queueOps(db, [{ kind: 'w', id: 'x', data: '"v2"', editedAt: 200 }]);
    // The answer for v1 arrives after v2 was queued.
    await local.markSent(db, [{ kind: 'w', id: 'x', data: '"v1"', editedAt: 100 }]);
    expect(db.all<{ data: string }>("SELECT data FROM cloud_copy_queue WHERE item_id = 'x'")).toEqual([{ data: '"v2"' }]);
    // An older write never replaces the waiting newer one.
    await local.queueOps(db, [{ kind: 'w', id: 'x', data: '"v0"', editedAt: 50 }]);
    expect(db.all<{ data: string }>("SELECT data FROM cloud_copy_queue WHERE item_id = 'x'")).toEqual([{ data: '"v2"' }]);
  });

  it('one item the server refuses never holds the others back', async () => {
    await phone();
    await workout(T, [['Barbell Bench Press', 80, 5]]);
    const server = new FakeServer();
    const sync = await signIn(server);
    await sync.scanCopy(() => T + DAY);
    const local = await import('@/cloud/copyLocal');
    await local.queueOps(db, [{ kind: 'w', id: 'bad', data: '"?"', editedAt: 1 }]);
    server.refuseId = 'bad';
    const r = await sync.drainCopy(() => T + DAY);
    expect(r.failure).toBeNull();
    expect(server.live('w')).toHaveLength(1);
    const left = queued();
    expect(left.map((q) => q.item_id)).toEqual(['bad']);
    expect(left[0].next_try_at).toBe(T + DAY + 6 * 3600_000);
  });

  it('the server without 0032 yet: the queue waits hours, nothing is lost', async () => {
    await phone();
    await workout(T, [['Barbell Bench Press', 80, 5]]);
    const server = new FakeServer();
    server.fail = 'not-ready';
    const sync = await signIn(server);
    await sync.scanCopy(() => T);
    const r = await sync.drainCopy(() => T);
    expect(r.failure).toBe('not-ready');
    expect(queued().every((q) => q.next_try_at >= T + 3600_000)).toBe(true);
  });
});

// R-1132 D2 (R-947). `letters` of notes make the packed workout longer than that.
const noteOf = (id: string, letters: number): void => {
  db.raw.run('UPDATE workout_sessions SET notes = ? WHERE id = ?', ['n'.repeat(letters), id]);
};

describe('a workout that is very long', () => {
  it('goes to the account up to the new limit', async () => {
    await phone();
    const id = await workout(T, [['Barbell Bench Press', 80, 5]]);
    noteOf(id, 60_000);
    const server = new FakeServer();
    const sync = await signIn(server);
    await sync.scanCopy(() => T + DAY);
    await sync.drainCopy(() => T + DAY);
    expect(server.live('w').map((r) => r.id)).toEqual([id]);
    expect((await sync.copyStatus()).tooLong).toBeNull();
  });

  it('the server still has the old limit (TOO_BIG): the rest is saved, 1 change is named, tried again after 6 hours', async () => {
    await phone();
    const long = await workout(T, [['Barbell Bench Press', 80, 5]]);
    const short = await workout(T + DAY, [['Barbell Bench Press', 82.5, 5]]);
    noteOf(long, 60_000);
    const server = new FakeServer();
    const put = server.api.put;
    server.api.put = async (ops) => (ops.some((o) => (o.data?.length ?? 0) > 32_768) ? { ok: false, failure: classifyCopyError({ message: 'TOO_BIG' }) } : put(ops));
    const sync = await signIn(server);
    await sync.scanCopy(() => T + 2 * DAY);
    const waiting = queued().length;
    const r = await sync.drainCopy(() => T + 2 * DAY);
    expect(r).toEqual({ sent: waiting - 1, failure: null, left: 1 });
    expect(server.live('w').map((x) => x.id)).toEqual([short]);
    expect(queued().map((q) => [q.item_id, q.next_try_at])).toEqual([[long, T + 2 * DAY + 6 * 3600_000]]);
    const s = await sync.copyStatus();
    expect(copyStatusLine(s, () => 'now')).toMatch(/^1 change could not be saved to your account\./);
    // 0141 goes live: the long one goes by itself.
    server.api.put = put;
    await sync.drainCopy(() => T + 3 * DAY);
    expect(server.live('w').map((x) => x.id).sort()).toEqual([long, short].sort());
  });

  it('longer than the new limit: Settings names it, "Start over" warns, and it goes when the member makes it shorter', async () => {
    await phone();
    const id = await workout(T, [['Barbell Bench Press', 80, 5]]);
    noteOf(id, 131_100);
    const server = new FakeServer();
    const sync = await signIn(server);
    const { sendFirst } = await import('@/components/settings/sendFirst');
    for (const at of [T + DAY, T + 2 * DAY]) {
      // The second scan, with nothing changed, still counts it.
      await sync.scanCopy(() => at);
      await sync.drainCopy(() => at);
      const s = await sync.copyStatus();
      expect(s.waiting).toBe(0);
      expect(s.tooLong).toEqual({ n: 1, w: 1 });
      expect(copyStatusLine(s, () => 'now')).toMatch(/^1 workout is too long to save to your account\./);
    }
    expect((await sendFirst()).unsent).toBe(true);
    noteOf(id, 10);
    await sync.scanCopy(() => T + 3 * DAY);
    await sync.drainCopy(() => T + 3 * DAY);
    expect((await sync.copyStatus()).tooLong).toBeNull();
    expect(server.live('w').map((x) => x.id)).toEqual([id]);
    expect((await sendFirst()).unsent).toBe(false);
  });

  it('a copied workout that grew too long keeps its earlier version in the account', async () => {
    await phone();
    const id = await workout(T, [['Barbell Bench Press', 80, 5]]);
    const server = new FakeServer();
    const sync = await signIn(server);
    await sync.scanCopy(() => T + DAY);
    await sync.drainCopy(() => T + DAY);
    noteOf(id, 131_100);
    expect((await sync.scanCopy(() => T + 2 * DAY))!.ops).toEqual([]);
    expect(server.live('w').map((x) => x.id)).toEqual([id]);
    expect((await sync.copyStatus()).tooLong).toEqual({ n: 1, w: 1 });
  });

  it('another account on this phone never sees the count of the first one', async () => {
    await phone();
    noteOf(await workout(T, [['Barbell Bench Press', 80, 5]]), 131_100);
    const sync = await signIn(new FakeServer());
    await sync.scanCopy(() => T + DAY);
    expect((await sync.copyStatus()).tooLong).not.toBeNull();
    await (await import('@/cloud/copyLocal')).clearCopyTables();
    expect((await sync.copyStatus()).tooLong).toBeNull();
  });
});

describe('bringing the copy back to a new phone', () => {
  it('no duplicate workouts, the newest edit wins, and nothing is sent back twice', async () => {
    // ---- Phone A: three workouts (one on an exercise the member made), a routine, body weight.
    const dbA = await phone();
    const { createCustomExercise } = await import('@/tracker/db/customExercise');
    await createCustomExercise(
      { name: 'My Landmine Twist', logType: 'weight_reps', muscles: { primary: ['front_delts'], secondary: [] }, equipment: 'barbell', isCompound: true, incrementKg: 2.5, countsBodyweight: false },
      { uri: null, type: null },
    );
    const w1 = await workout(T, [['Barbell Bench Press', 80, 5], ['Barbell Bench Press', 80, 5]]);
    const w2 = await workout(T + DAY, [['My Landmine Twist', 30, 10]]);
    const w3 = await workout(T + 2 * DAY, [['Barbell Squat', 100, 5]]);
    const { createRoutine } = await import('@/tracker/db/routineRepo');
    await createRoutine({ name: 'Push A', dayType: 'push', folderId: null });
    const server = new FakeServer();
    let syncA = await signIn(server);
    await syncA.scanCopy(() => T + 3 * DAY);
    expect((await syncA.drainCopy(() => T + 3 * DAY)).left).toBe(0);
    const aWorkouts = workouts();
    expect(aWorkouts).toHaveLength(3);

    // ---- Phone B: a new phone, its own setup, the SAME first workout (a Hevy import: same start,
    // another id), and one workout of its own.
    await phone({ member: { ...MEMBER, name: 'New Phone' } });
    const twin = await workout(T, [['Barbell Bench Press', 80, 5], ['Barbell Bench Press', 80, 5]], 'twin-on-phone-b');
    const own = await workout(T + 5 * DAY, [['Barbell Bench Press', 90, 3]]);
    const syncB = await signIn(server);
    const back = await syncB.bringBackCopy(() => T + 6 * DAY);
    expect(back.ok).toBe(true);
    const bWorkouts = workouts();
    // A's three (the twin replaced by A's, not added) + B's own one.
    expect(bWorkouts.map((w) => w.id)).toEqual([w1, w2, w3, own]);
    expect(new Set(bWorkouts.map((w) => w.started_at)).size).toBe(4);
    expect(bWorkouts.find((w) => w.id === twin)).toBeUndefined();
    expect(bWorkouts.map((w) => w.sets)).toEqual([2, 1, 1, 1]);
    // The member's own exercise came back with its sets, and the routine and body weight.
    expect(db.all<{ n: number }>("SELECT COUNT(*) AS n FROM set_entries s JOIN exercises e ON e.id = s.exercise_id WHERE e.name = 'My Landmine Twist'")[0].n).toBe(1);
    expect(db.all<{ name: string }>("SELECT name FROM plan_days WHERE name = 'Push A'")).toHaveLength(1);
    expect(db.all<{ name: string }>('SELECT name FROM user_profile')[0].name).toBe('Copy Owner');
    // Records worked out from the sets that came back.
    expect(db.all<{ n: number }>('SELECT COUNT(*) AS n FROM personal_records')[0].n).toBeGreaterThan(0);

    // Nothing that came back is sent again: only B's own workout (and B's own body weight entry).
    const next = await syncB.scanCopy(() => T + 6 * DAY + 1000);
    expect(next!.ops.filter((o) => o.kind === 'w').map((o) => o.id)).toEqual([own]);
    expect(next!.ops.filter((o) => o.kind === 'x' || o.kind === 'r')).toEqual([]);
    // The twin on the server side: there was none (B's twin was never sent).
    await syncB.drainCopy(() => T + 6 * DAY + 1000);
    expect(server.live('w').map((r) => r.id).sort()).toEqual([w1, w2, w3, own].sort());

    // A second bring-back changes nothing (no duplicates, ever).
    const again = await syncB.bringBackCopy(() => T + 6 * DAY + 2000);
    expect(again.ok && again.result.workouts).toBe(0);
    expect(workouts()).toHaveLength(4);

    // ---- The newest edit wins. B edits w2 (and it is copied); A, offline meanwhile, edits w3.
    db.raw.run("UPDATE workout_sessions SET notes = 'edited on B' WHERE id = ?", [w2]);
    await syncB.scanCopy(() => T + 7 * DAY);
    await syncB.drainCopy(() => T + 7 * DAY);

    await phone({ db: dbA });
    syncA = await signIn(server);
    db.raw.run("UPDATE workout_sessions SET notes = 'edited on A, not copied yet' WHERE id = ?", [w3]);
    const backA = await syncA.bringBackCopy(() => T + 8 * DAY);
    expect(backA.ok && backA.result.keptLocal).toBe(1);
    const onA = Object.fromEntries(workouts().map((w) => [w.id, w.notes]));
    expect(onA[w2]).toBe('edited on B'); // newer on the server: came to A
    expect(onA[w3]).toBe('edited on A, not copied yet'); // newer on A: kept, and sent next
    expect(onA[own]).toBeNull(); // B's own workout reached A too
    const sendA = await syncA.scanCopy(() => T + 8 * DAY + 1000);
    expect(sendA!.ops.filter((o) => o.kind === 'w').map((o) => o.id)).toEqual([w3]);
    expect(aWorkouts).toHaveLength(3);
  });

  it('a server workout deleted after this phone last copied it goes from this phone too', async () => {
    await phone();
    const a = await workout(T, [['Barbell Bench Press', 80, 5]]);
    const server = new FakeServer();
    const sync = await signIn(server);
    await sync.scanCopy(() => T + DAY);
    await sync.drainCopy(() => T + DAY);
    server.rows.set(`w:${a}`, { kind: 'w', id: a, v: 1, data: null, editedAt: T + 2 * DAY });
    const back = await sync.bringBackCopy(() => T + 3 * DAY);
    expect(back.ok && back.result.removed).toBe(1);
    expect(workouts()).toEqual([]);
    // …and no delete is queued back for it (the server already has it).
    expect((await sync.scanCopy(() => T + 3 * DAY))!.ops.filter((o) => o.kind === 'w')).toEqual([]);
  });

  it('on the welcome screen (no profile yet): workouts come back onto the real library', async () => {
    await phone();
    const a = await workout(T, [['Barbell Bench Press', 80, 5]]);
    const server = new FakeServer();
    let sync = await signIn(server);
    await sync.scanCopy(() => T + DAY);
    await sync.drainCopy(() => T + DAY);

    await phone({ member: null });
    expect(db.all<{ n: number }>('SELECT COUNT(*) AS n FROM user_profile')[0].n).toBe(0);
    sync = await signIn(server);
    const back = await sync.bringBackCopy(() => T + 2 * DAY);
    expect(back.ok && back.result.workouts).toBe(1);
    const lifted = db.all<{ name: string; catalog_key: string | null; muscles: string | null }>(
      'SELECT e.name, e.catalog_key, e.muscles FROM set_entries s JOIN exercises e ON e.id = s.exercise_id WHERE s.session_id = ?',
      [a],
    );
    expect(lifted).toHaveLength(1);
    expect(lifted[0].name).toBe('Barbell Bench Press');
    expect(lifted[0].catalog_key).toBeTruthy();
    // One library row per entry: the library was added, not a stand-in row beside it.
    expect(db.all<{ n: number }>("SELECT COUNT(*) AS n FROM exercises WHERE name = 'Barbell Bench Press'")[0].n).toBe(1);
  });
});

// ---------------------------------------------------------------------------------------------
// Review of 24 Oct 2026: one test per data-loss fix.

const meta = (key: string): string | undefined => db.all<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])[0]?.value;
const stateRows = (): number => db.all<{ n: number }>('SELECT COUNT(*) AS n FROM cloud_copy_state')[0].n;

/** Sign in through the real account rules (Google and Supabase are the stand-ins above). */
async function googleSignIn(server: FakeServer, userId: string): Promise<typeof import('@/cloud/copySync')> {
  h.userId = userId;
  const sync = await import('@/cloud/copySync');
  sync.setCopyApi(server.api);
  await (await import('@/cloud/account')).signInWithGoogle();
  return sync;
}

// R-1132 D3 (C-46): a newer app saved a detail that this version cannot read. It stays on the server.
describe('the copy never drops what this version cannot read', () => {
  /** The saved workout as a newer app would send it: one more place at the end of its first set. */
  const withNewDetail = (data: string): string => {
    const a = JSON.parse(data) as [[string, unknown[][]][], ...unknown[]];
    const first = a[0][0][1][0];
    while (first.length < 13) first.push(null);
    first.push('a detail of a newer app');
    return JSON.stringify(a);
  };
  const countGets = (server: FakeServer): (() => number) => {
    let n = 0;
    const get = server.api.get;
    server.api.get = (...args) => {
      n++;
      return get(...args);
    };
    return () => n;
  };
  /** Phone A saves one workout, a newer app adds the detail; then a new phone B. */
  async function newerCopyOnServer(): Promise<{ server: FakeServer; id: string; full: string }> {
    await phone();
    const id = await workout(T, [['Barbell Bench Press', 80, 5], ['Barbell Bench Press', 85, 3]]);
    const server = new FakeServer();
    const syncA = await signIn(server);
    await syncA.scanCopy(() => T + DAY);
    await syncA.drainCopy(() => T + DAY);
    const row = server.rows.get(`w:${id}`)!;
    const full = withNewDetail(row.data!);
    server.rows.set(`w:${id}`, { ...row, data: full, editedAt: T + 2 * DAY });
    await phone();
    return { server, id, full };
  }
  const setsOf = (id: string): number => db.all<{ n: number }>('SELECT COUNT(*) AS n FROM set_entries WHERE session_id = ?', [id])[0].n;

  it('bring back, then scan: nothing is sent; a real edit is sent; a second bring-back makes no doubles', async () => {
    const { server, id, full } = await newerCopyOnServer();
    const sync = await signIn(server);
    expect((await sync.bringBackCopy(() => T + 3 * DAY)).ok).toBe(true);
    expect(setsOf(id)).toBe(2);
    expect((await sync.scanCopy(() => T + 3 * DAY + 1000))!.ops.filter((o) => o.kind === 'w')).toEqual([]);
    await sync.drainCopy(() => T + 3 * DAY + 1000);
    expect(server.rows.get(`w:${id}`)!.data).toBe(full);

    // A second bring-back: the same workout once, and still nothing to send.
    expect((await sync.bringBackCopy(() => T + 4 * DAY)).ok).toBe(true);
    expect(workouts().map((w) => [w.id, w.sets])).toEqual([[id, 2]]);
    expect((await sync.scanCopy(() => T + 4 * DAY + 1000))!.ops).toEqual([]);

    // The member edits it here: it goes, and a bring-back before that never undoes the edit.
    db.raw.run("UPDATE workout_sessions SET notes = 'edited here' WHERE id = ?", [id]);
    const kept = await sync.bringBackCopy(() => T + 5 * DAY);
    expect(kept.ok && kept.result.keptLocal).toBe(1);
    expect((await sync.scanCopy(() => T + 5 * DAY + 1000))!.ops.map((o) => `${o.kind}:${o.id}`)).toEqual([`w:${id}`]);
    await sync.drainCopy(() => T + 5 * DAY + 1000);
    expect(server.rows.get(`w:${id}`)!.data).toContain('edited here');
  });

  it('still works: the rest times and the unit of this phone go into the merged copy', async () => {
    await phone();
    const { packPrefs, packProfile } = await import('@/cloud/pack');
    const key = (name: string): string => `c:${db.all<{ k: string }>('SELECT catalog_key AS k FROM exercises WHERE name = ?', [name])[0].k}`;
    db.raw.run('INSERT INTO exercise_prefs (exercise_id, rest_sec) VALUES (?, 150)', [exerciseId('Barbell Squat')]);
    db.raw.run("UPDATE user_profile SET unit_system = 'imperial'");
    const server = new FakeServer();
    const bench = { ref: key('Barbell Bench Press'), rest_sec: 90, records_from: null };
    const squat = { ref: key('Barbell Squat'), rest_sec: 150, records_from: null };
    server.rows.set('p:all', { kind: 'p', id: 'all', v: 1, data: packPrefs([bench]), editedAt: T });
    const profile = { name: 'Copy Owner', age: 30, height_cm: 175, goal: 'muscle', experience: 'intermediate', gym_name: '', member_since_iso: '2026-01-01', calorie_target: 2700, protein_target_g: 135, carbs_target_g: 370, fat_target_g: 75, unit_system: null, language: null, bio: null, link: null };
    server.rows.set('u:me', { kind: 'u', id: 'me', v: 1, data: packProfile(profile as unknown as ProfileRow), editedAt: T });
    const sync = await signIn(server);
    expect((await sync.bringBackCopy(() => T + DAY)).ok).toBe(true);
    await sync.scanCopy(() => T + DAY + 1000);
    await sync.drainCopy(() => T + DAY + 1000);
    expect(server.rows.get('p:all')!.data).toBe(packPrefs([bench, squat]));
    expect(server.rows.get('u:me')!.data).toContain('imperial');
  });

  it('after an app update the copy comes back one time, before anything is sent, and the detail shows', async () => {
    await phone();
    const id = await workout(T, [['Barbell Bench Press', 80, 5]]);
    db.raw.run('UPDATE set_entries SET machine_level = 7');
    const server = new FakeServer();
    const syncA = await signIn(server);
    await syncA.scanCopy(() => T + DAY);
    await syncA.drainCopy(() => T + DAY);
    const full = server.rows.get(`w:${id}`)!.data;

    // A phone whose app did not know the machine's level: it stored the workout without it, and says so by its hash.
    db.raw.run('UPDATE set_entries SET machine_level = NULL');
    const { readLocalItems } = await import('@/cloud/copyLocal');
    const here = (await readLocalItems(db)).find((l) => l.kind === 'w')!;
    db.raw.run("UPDATE cloud_copy_state SET hash = ? WHERE kind = 'w'", [here.hash]);
    db.raw.run("DELETE FROM meta WHERE key = 'cloud_copy_detail'");
    const gets = countGets(server);

    // No internet: nothing goes up, and the next copy tries the bring-back again.
    const sent = server.puts;
    server.getFail = 'offline';
    await syncA.copyNow('after the update, offline', { force: true });
    expect(gets()).toBe(1);
    expect(server.puts).toBe(sent);
    expect(meta('cloud_copy_detail')).toBeUndefined();
    server.getFail = null;

    await syncA.copyNow('after the update', { force: true });
    expect(gets()).toBe(2);
    expect(db.all<{ l: number }>('SELECT machine_level AS l FROM set_entries')).toEqual([{ l: 7 }]);
    expect(server.rows.get(`w:${id}`)!.data).toBe(full);
    expect(meta('cloud_copy_merge_pending')).toBeUndefined(); // for the details only: no full bring-back is asked for

    await syncA.copyNow('the second copy', { force: true });
    expect(gets()).toBe(2);
  });

  it('DATA LOSS: after "Start fresh" there is nothing to bring back; its empty rows never delete the new rest times and weight', async () => {
    await phone();
    db.raw.run('INSERT INTO exercise_prefs (exercise_id, rest_sec) VALUES (?, 150)', [exerciseId('Barbell Squat')]);
    const day = db.all<{ d: string }>('SELECT date_iso AS d FROM body_weight')[0].d;
    const server = new FakeServer();
    const saved = Date.now() - 3600_000;
    for (const [kind, id, data] of [['p', 'all', '[["c:barbell_bench_press",90]]'], ['b', day, '[70]']] as const) server.rows.set(`${kind}:${id}`, { kind, id, v: 1, data, editedAt: saved });
    // 0125: each saved row becomes an empty one, 1 ms newer.
    server.api.startFresh = async () => {
      for (const [k, r] of server.rows) server.rows.set(k, { ...r, data: null, editedAt: r.editedAt + 1 });
      return { ok: true, data: { trashed: server.rows.size } };
    };
    const sync = await signIn(server);
    await (await import('@/cloud/restoreAsk')).recordRestoreAnswer(ACCOUNT.userId, { choice: 'fresh', at: Date.now() });
    await sync.copyNow('start fresh', { force: true });
    expect(db.all('SELECT weight_kg FROM body_weight')).toEqual([{ weight_kg: 78 }]);
    expect(db.all('SELECT rest_sec FROM exercise_prefs WHERE rest_sec IS NOT NULL')).toEqual([{ rest_sec: 150 }]);
    expect(server.live('b').map((r) => r.data)).toEqual(['[78]']);
    expect(server.live('p')).toHaveLength(1);
  });
});

// R-1132 D3: the first copy after an app update reads the whole saved copy one time, for the set details only.
describe('the one bring-back after an app update loses nothing and returns nothing deleted', () => {
  const BENCH = 'Barbell Bench Press';
  /** This phone's app was just updated to one that knows more set details. */
  const updated = (): void => {
    db.raw.run("DELETE FROM meta WHERE key = 'cloud_copy_detail'");
  };
  const deleteHere = async (id: string): Promise<void> => {
    await (await import('@/db/queuedWrites')).deleteSession(id);
  };
  /** A phone whose workouts (one a day) are all in the account. */
  async function copiedPhone(n: number): Promise<{ server: FakeServer; sync: typeof import('@/cloud/copySync'); ids: string[] }> {
    await phone();
    const ids: string[] = [];
    for (let i = 0; i < n; i++) ids.push(await workout(T + i * DAY, [[BENCH, 80 + i, 5]]));
    const server = new FakeServer();
    const sync = await signIn(server);
    await sync.copyNow('before the update', { force: true });
    expect(server.live('w')).toHaveLength(n);
    expect(queued()).toEqual([]);
    return { server, sync, ids };
  }
  const fail = (server: FakeServer, why: SendFailure | null): void => {
    server.fail = why;
    server.getFail = why;
  };
  const startOver = async (): Promise<boolean> => (await (await import('@/components/settings/sendFirst')).sendFirst()).unsent;

  for (const why of ['offline', 'signed-out', 'not-ready'] as const) {
    it(`DATA LOSS: it fails (${why}): a new workout counts as waiting, and "Start over" warns before it erases`, async () => {
      const { server, sync } = await copiedPhone(1);
      updated();
      const fresh = await workout(T + 5 * DAY, [[BENCH, 90, 5]]);
      fail(server, why);
      const puts = server.puts;
      expect(await startOver()).toBe(true);
      const s = await sync.copyStatus();
      expect(s.waiting).toBe(1);
      expect(s.needsSignIn).toBe(why === 'signed-out');
      expect(copyStatusLine(s, () => 'now')).toBe(
        why === 'signed-out'
          ? ACCOUNT_WORDS.needsSignIn
          : '1 change is not saved to your account yet. It is safe on this phone, and MettleUp tries again by itself. Last saved: now.',
      );
      expect(server.puts).toBe(puts); // nothing goes up before the saved copy is in

      fail(server, null);
      expect(await startOver()).toBe(false);
      expect(server.live('w').map((r) => r.id)).toContain(fresh);
      const after = await sync.copyStatus();
      expect(after.needsSignIn).toBe(false);
      expect(copyStatusLine(after, () => 'now')).toBe(ACCOUNT_WORDS.allCopied('now'));
    });
  }

  it('it fails and nothing changed on this phone: nothing is named as waiting; the sign-in line goes when the read works', async () => {
    const { server, sync } = await copiedPhone(1);
    updated();
    fail(server, 'signed-out');
    await sync.copyNow('signed out', { force: true });
    expect(await sync.copyStatus()).toMatchObject({ waiting: 0, needsSignIn: true });
    fail(server, null);
    await sync.copyNow('signed in', { force: true });
    expect(await sync.copyStatus()).toMatchObject({ waiting: 0, needsSignIn: false });
  });

  it('a full bring-back is still to come: "Start over" warns', async () => {
    const { server } = await copiedPhone(1);
    db.raw.run("INSERT INTO meta(key, value) VALUES('cloud_copy_merge_pending', '1') ON CONFLICT(key) DO UPDATE SET value = '1'");
    fail(server, 'offline');
    expect(await startOver()).toBe(true);
    fail(server, null);
    expect(await startOver()).toBe(false);
  });

  it('the bring-back takes longer than "Start over" waits: it warns', async () => {
    const { server, sync } = await copiedPhone(1);
    updated();
    const get = server.api.get;
    let release = (): void => undefined;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    server.api.get = async (...args) => {
      await gate;
      return get(...args);
    };
    const { SEND_FIRST_MS } = await import('@/components/settings/sendFirst');
    // The 15 seconds pass in a moment; every other wait stays as it is.
    const real = globalThis.setTimeout;
    const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((f: () => void, ms?: number) => real(f, ms === SEND_FIRST_MS ? 50 : ms)) as unknown as typeof setTimeout);
    try {
      expect(await startOver()).toBe(true); // in doubt, the member is told
    } finally {
      spy.mockRestore();
      release();
    }
    await sync.copyNow('the running copy ends');
    expect(await startOver()).toBe(false);
  });

  it('"Start fresh" still waits for the server: "Start over" warns about the new workout', async () => {
    await phone();
    const server = new FakeServer();
    server.api.startFresh = async () => ({ ok: false, failure: 'offline' });
    const sync = await signIn(server);
    await (await import('@/cloud/restoreAsk')).recordRestoreAnswer(ACCOUNT.userId, { choice: 'fresh', at: Date.now() });
    await workout(T, [[BENCH, 80, 5]]);
    expect(await startOver()).toBe(true);
    server.api.startFresh = async () => ({ ok: true, data: { trashed: 0 } });
    expect(await startOver()).toBe(false);
    expect((await sync.copyStatus()).waiting).toBe(0);
    expect(server.live('w')).toHaveLength(1);
  });

  it('deleted offline, the delete still waits: the workout and the weight stay deleted', async () => {
    const { server, sync, ids } = await copiedPhone(2);
    await deleteHere(ids[0]);
    db.raw.run('DELETE FROM body_weight');
    fail(server, 'offline');
    await sync.copyNow('leaving the app', { force: true });
    expect(queued().map((q) => q.kind)).toEqual(['b', 'w']);
    fail(server, null);
    db.raw.run('UPDATE cloud_copy_queue SET next_try_at = 0');
    updated();
    for (const why of ['first', 'second']) {
      await sync.copyNow(why, { force: true });
      expect(workouts().map((w) => w.id)).toEqual([ids[1]]);
      expect(db.all('SELECT * FROM body_weight')).toEqual([]);
      expect(server.live('w').map((r) => r.id)).toEqual([ids[1]]);
      expect(server.live('b')).toEqual([]);
    }
    expect(queued()).toEqual([]);
  });

  for (const full of [false, true]) {
    it(`deleted while the saved copy is being read (${full ? 'a full bring-back' : 'after an update'}): it stays deleted`, async () => {
      const { server, sync, ids } = await copiedPhone(2);
      if (full) db.raw.run("INSERT INTO meta(key, value) VALUES('cloud_copy_merge_pending', '1') ON CONFLICT(key) DO UPDATE SET value = '1'");
      else updated();
      const get = server.api.get;
      server.api.get = async (...args) => {
        const page = await get(...args);
        server.api.get = get;
        await deleteHere(ids[0]);
        return page;
      };
      await sync.copyNow('first', { force: true });
      expect(workouts().map((w) => w.id)).toEqual([ids[1]]);
      expect(server.live('w').map((r) => r.id)).toEqual([ids[1]]);
    });
  }

  it('a weight deleted and typed in again before the copy: the new number stays', async () => {
    const { server, sync } = await copiedPhone(1);
    const day = db.all<{ d: string }>('SELECT date_iso AS d FROM body_weight')[0].d;
    fail(server, 'offline');
    db.raw.run('DELETE FROM body_weight');
    await sync.copyNow('leaving the app', { force: true });
    db.raw.run("INSERT INTO body_weight (id, date_iso, weight_kg) VALUES ('again', ?, 76)", [day]);
    db.raw.run("INSERT INTO meta(key, value) VALUES('cloud_copy_merge_pending', '1') ON CONFLICT(key) DO UPDATE SET value = '1'");
    fail(server, null);
    await sync.copyNow('online', { force: true });
    expect(db.all('SELECT weight_kg FROM body_weight')).toEqual([{ weight_kg: 76 }]);
    expect(server.live('b').map((r) => r.data)).toEqual(['[76]']);
  });

  it('still works: deleted here long ago, edited on another phone later: the later edit comes back', async () => {
    const { server, sync, ids } = await copiedPhone(2);
    const row = server.rows.get(`w:${ids[0]}`)!;
    await deleteHere(ids[0]);
    await sync.copyNow('the delete goes', { force: true });
    const tomb = server.rows.get(`w:${ids[0]}`)!;
    expect(tomb.data).toBeNull();
    server.rows.set(`w:${ids[0]}`, { ...row, editedAt: tomb.editedAt + 1 });
    updated();
    await sync.copyNow('first', { force: true });
    expect(workouts().map((w) => w.id)).toEqual([ids[0], ids[1]]);
    expect(server.live('w')).toHaveLength(2);
  });

  it('DATA LOSS: another phone chose "Start fresh": this phone keeps its workouts, weight and rest times', async () => {
    const { server, sync } = await copiedPhone(5);
    db.raw.run('INSERT INTO exercise_prefs (exercise_id, rest_sec) VALUES (?, 150)', [exerciseId('Barbell Squat')]);
    await sync.copyNow('rest time', { force: true });
    // 0125: each saved row becomes an empty one, 1 ms newer.
    for (const [k, r] of server.rows) server.rows.set(k, { ...r, data: null, editedAt: r.editedAt + 1 });
    updated();
    await sync.copyNow('first', { force: true });
    expect(workouts()).toHaveLength(5);
    expect(workouts().every((w) => w.sets === 1)).toBe(true);
    expect(db.all('SELECT weight_kg FROM body_weight')).toEqual([{ weight_kg: 78 }]);
    expect(db.all('SELECT rest_sec FROM exercise_prefs WHERE rest_sec IS NOT NULL')).toEqual([{ rest_sec: 150 }]);
    expect(server.live('w')).toEqual([]); // as before the update: nothing is sent back by itself
  });

  it('a full bring-back asked for while the details are read (a restored backup) is not forgotten', async () => {
    const { server, sync } = await copiedPhone(2);
    updated();
    const get = server.api.get;
    server.api.get = async (...args) => {
      const page = await get(...args);
      server.api.get = get;
      await (await import('@/cloud/copyLocal')).forgetCopiedState((await import('@/db')).getDb());
      return page;
    };
    const puts = server.puts;
    await sync.copyNow('first', { force: true });
    expect(server.puts).toBe(puts);
    expect(meta('cloud_copy_merge_pending')).toBe('1');
    await sync.copyNow('second', { force: true });
    expect(meta('cloud_copy_merge_pending')).toBe('');
    expect(workouts()).toHaveLength(2);
  });

  it('DATA LOSS: a workout copied while short, now too long, copy records forgotten: the phone keeps the long one', async () => {
    const { sync, ids, server } = await copiedPhone(1);
    noteOf(ids[0], 131_100);
    await (await import('@/cloud/copyLocal')).forgetCopiedState((await import('@/db')).getDb());
    const back = await sync.bringBackCopy();
    expect(back.ok && back.result.keptLocal).toBe(1);
    expect(workouts()[0].notes).toHaveLength(131_100);
    await sync.copyNow('after', { force: true });
    expect(workouts()[0].notes).toHaveLength(131_100);
    expect((await sync.copyStatus()).tooLong).toEqual({ n: 1, w: 1 });
    expect(server.live('w').map((r) => r.id)).toEqual(ids); // its short version stays in the account
  });

  it('an own exercise deleted here, used by a new workout of another phone: its name comes with it, and stays in the account', async () => {
    await phone();
    db.raw.run("INSERT INTO exercises (id, name, muscle_group, equipment, is_compound) VALUES ('own-1', 'My cable thing', 'back', 'cable', 0)");
    await workout(T, [[BENCH, 80, 5]]);
    const server = new FakeServer();
    const sync = await signIn(server);
    await sync.copyNow('before the update', { force: true });
    fail(server, 'offline');
    db.raw.run("DELETE FROM exercises WHERE id = 'own-1'");
    await sync.copyNow('leaving the app', { force: true });
    const { packWorkout } = await import('@/cloud/pack');
    const other = { id: 'other', date_iso: '2026-10-05', started_at: T + 4 * DAY, ended_at: null, day_type: 'push', notes: null, source: 'manual', easy_week: null, title: null, routine_id: null };
    const set = { exercise_id: 'own-1', set_number: 1, weight_kg: 10, reps: 10, is_warmup: 0, rpe: null, set_type: null, note: null, superset_group: null, duration_sec: null, distance_m: null, load_mode: null, card_index: null };
    server.rows.set('w:other', { kind: 'w', id: 'other', v: 1, data: packWorkout(other, [set], (id) => `x:${id}`), editedAt: Date.now() });
    updated();
    fail(server, null);
    db.raw.run('UPDATE cloud_copy_queue SET next_try_at = 0');
    await sync.copyNow('first', { force: true });
    expect(db.all('SELECT name FROM exercises WHERE id = ?', ['own-1'])).toEqual([{ name: 'My cable thing' }]);
    expect(server.live('x').map((r) => r.id)).toEqual(['own-1']);
  });
});

describe('review fixes: nothing is lost', () => {
  it('1. signing out keeps the copy records: the same person signing in again keeps a newer phone edit', async () => {
    await phone();
    const server = new FakeServer();
    const sync = await googleSignIn(server, 'user-1');
    await sync.copyNow('first copy');
    expect(server.live('b').map((r) => r.data)).toEqual(['[78]']);
    const before = stateRows();
    expect(before).toBeGreaterThan(0);

    await (await import('@/cloud/account')).signOutAccount();
    expect(stateRows()).toBe(before); // kept
    db.raw.run('UPDATE body_weight SET weight_kg = 81.5'); // a newer edit while signed out

    await googleSignIn(server, 'user-1');
    await sync.copyNow('signed in again');
    expect(db.all<{ weight_kg: number }>('SELECT weight_kg FROM body_weight')[0].weight_kg).toBe(81.5);
    expect(server.live('b').map((r) => r.data)).toEqual(['[81.5]']);
  });

  it('2. right after sign-in nothing is sent until the server copy is in; the kept profile is not replaced', async () => {
    await phone({ member: { ...MEMBER, name: 'New Phone' } });
    const server = new FakeServer();
    const { packProfile } = await import('@/cloud/pack');
    const kept = { name: 'Kept Name', age: 30, height_cm: 175, goal: 'muscle', experience: 'intermediate', gym_name: '', member_since_iso: '2026-01-01', calorie_target: 2700, protein_target_g: 135, carbs_target_g: 370, fat_target_g: 75, unit_system: 'metric', language: 'en', bio: null, link: null };
    server.rows.set('u:me', { kind: 'u', id: 'me', v: 1, data: packProfile(kept), editedAt: T });
    server.getFail = 'offline';
    const sync = await googleSignIn(server, 'user-1');
    expect(meta('cloud_copy_merge_pending')).toBe('1');

    await sync.copyNow('offline after sign-in');
    expect(server.puts).toBe(0); // nothing went up
    expect(meta('cloud_copy_merge_pending')).toBe('1');

    server.getFail = null;
    await sync.copyNow('online');
    expect(meta('cloud_copy_merge_pending')).toBe('');
    expect(db.all<{ name: string }>('SELECT name FROM user_profile')[0].name).toBe('Kept Name');
    expect(server.rows.get('u:me')!.data).toBe(packProfile(kept));
  });

  it('3. a Drive restore of an OLDER backup never deletes the newer workouts on the server', async () => {
    await phone();
    const w1 = await workout(T, [['Barbell Bench Press', 80, 5]]);
    const server = new FakeServer();
    const sync = await googleSignIn(server, 'user-1');
    await sync.copyNow('first');
    const { exportSnapshot, importSnapshot, parseSnapshot } = await import('@/cloud/snapshot');
    const older = await exportSnapshot();
    const w2 = await workout(T + DAY, [['Barbell Bench Press', 82.5, 5]]);
    const w3 = await workout(T + 2 * DAY, [['Barbell Bench Press', 85, 5]]);
    await sync.copyNow('second', { force: true });
    expect(server.live('w')).toHaveLength(3);

    await importSnapshot(parseSnapshot(older)); // only w1 on the phone now
    expect(stateRows()).toBe(0);
    expect(meta('cloud_copy_merge_pending')).toBe('1');
    await sync.copyNow('after the restore');
    expect(workouts().map((x) => x.id).sort()).toEqual([w1, w2, w3].sort()); // brought back
    expect(server.live('w')).toHaveLength(3); // nothing deleted
  });

  it('8. another person’s Google account is refused while this phone holds someone’s workouts', async () => {
    await phone();
    await workout(T, [['Barbell Bench Press', 80, 5]]);
    const server = new FakeServer();
    await googleSignIn(server, 'user-1');
    await (await import('@/cloud/account')).signOutAccount();
    h.userId = 'someone-else';
    await expect((await import('@/cloud/account')).signInWithGoogle()).rejects.toThrow(/another person’s workouts/);
    expect(await (await import('@/cloud/accountMeta')).getStoredAccount()).toBeNull();
    expect(meta('cloud_copy_owner')).toBe('user-1');
  });

  it('11. two of the member’s own exercises missing from the copy stay two exercises', async () => {
    await phone();
    const { packWorkout } = await import('@/cloud/pack');
    const row = (n: number) => ({ id: `s${n}`, date_iso: '2026-10-01', started_at: T + n * DAY, ended_at: null, day_type: 'push', notes: null, source: 'manual', easy_week: null, title: null, routine_id: null });
    const set = (ex: string) => ({ exercise_id: ex, set_number: 1, weight_kg: 10, reps: 10, is_warmup: 0, rpe: null, set_type: null, note: null, superset_group: null, duration_sec: null, distance_m: null, load_mode: null, card_index: null });
    const server = new FakeServer();
    server.rows.set('w:s1', { kind: 'w', id: 's1', v: 1, data: packWorkout(row(1), [set('gone-1')], (id) => `x:${id}`), editedAt: T });
    server.rows.set('w:s2', { kind: 'w', id: 's2', v: 1, data: packWorkout(row(2), [set('gone-2')], (id) => `x:${id}`), editedAt: T });
    const sync = await signIn(server);
    expect((await sync.bringBackCopy(() => T + 3 * DAY)).ok).toBe(true);
    const used = db.all<{ id: string; name: string }>('SELECT DISTINCT e.id, e.name FROM set_entries s JOIN exercises e ON e.id = s.exercise_id ORDER BY e.id');
    expect(used.map((e) => e.id)).toEqual(['gone-1', 'gone-2']);
    expect(new Set(used.map((e) => e.name)).size).toBe(2);
  });

  it('12. the server holding a newer edit: the phone brings it in next time instead of dropping it silently', async () => {
    await phone();
    const a = await workout(T, [['Barbell Bench Press', 80, 5]]);
    const server = new FakeServer();
    server.rows.set(`w:${a}`, { kind: 'w', id: a, v: 1, data: '"edited on another phone"', editedAt: Date.now() + 3600_000 });
    const sync = await signIn(server);
    await sync.scanCopy();
    await sync.drainCopy();
    expect(meta('cloud_copy_merge_pending')).toBe('1');
    expect(server.rows.get(`w:${a}`)!.data).toBe('"edited on another phone"');
  });

  it('the plan this phone follows never changes on a merge', async () => {
    await phone();
    db.raw.run("INSERT INTO workout_plans (id, name, is_active) VALUES ('mine', 'My plan', 1)");
    const { packFolder } = await import('@/cloud/pack');
    const server = new FakeServer();
    const data = packFolder({ id: 'theirs', name: 'From the copy', is_active: 1, folder_order: null, source: null, settings: null }, [], [], (id) => `x:${id}`);
    server.rows.set('r:theirs', { kind: 'r', id: 'theirs', v: 1, data, editedAt: T });
    const sync = await signIn(server);
    await sync.bringBackCopy(() => T + DAY);
    expect(db.all<{ id: string; is_active: number }>("SELECT id, is_active FROM workout_plans WHERE id IN ('mine', 'theirs') ORDER BY id")).toEqual([
      { id: 'mine', is_active: 1 },
      { id: 'theirs', is_active: 0 },
    ]);
  });

  it('10. a page with an unreadable row does not end the bring-back early', async () => {
    await phone();
    const sync = await import('@/cloud/copySync');
    const calls: string[] = [];
    sync.setCopyApi({
      put: async () => ({ ok: true, data: { saved: 0, older: 0, olderIds: [] } }),
      get: async (afterKind: string, afterId: string) => {
        calls.push(`${afterKind}:${afterId}`);
        if (calls.length === 1) {
          // A full page whose last row this app cannot read: still the place to go on from.
          const items = Array.from({ length: sync.PAGE - 1 }, (_, i) => ({ kind: 'b' as const, id: `2026-01-${i}`, v: 1, data: '[70]', editedAt: 1 }));
          return { ok: true, data: { items, rows: sync.PAGE, last: { kind: 'zz', id: 'unreadable' } } };
        }
        return { ok: true, data: { items: [{ kind: 'w' as const, id: 'late', v: 1, data: '[]', editedAt: 1 }], rows: 1, last: { kind: 'w', id: 'late' } } };
      },
    });
    const r = await sync.pullCopy();
    expect(r.ok && r.data.length).toBe(sync.PAGE);
    expect(calls).toEqual([':', 'zz:unreadable']);
  });
});

describe('two phones with one account', () => {
  const BENCH = 'Barbell Bench Press';
  const updated = (): void => {
    db.raw.run("DELETE FROM meta WHERE key = 'cloud_copy_detail'");
  };
  const online = (server: FakeServer, on: boolean): void => {
    server.fail = on ? null : 'offline';
    server.getFail = server.fail;
    if (on) db.raw.run('UPDATE cloud_copy_queue SET next_try_at = 0');
  };
  const queuedData = (id: string): string => db.all<{ data: string }>('SELECT data FROM cloud_copy_queue WHERE item_id = ?', [id])[0].data;
  const copied = async (n: number): Promise<{ server: FakeServer; sync: typeof import('@/cloud/copySync'); ids: string[] }> => {
    await phone();
    const ids: string[] = [];
    for (let i = 0; i < n; i++) ids.push(await workout(T + i * DAY, [[BENCH, 80 + i, 5]]));
    const server = new FakeServer();
    const sync = await signIn(server);
    await sync.copyNow('first', { force: true });
    return { server, sync, ids };
  };

  it('both imported the same history: each workout stays one time, on the phone and in the account', async () => {
    const { server, sync } = await copied(3);
    for (const r of [...server.rows.values()]) if (r.kind === 'w') server.rows.set(`w:o-${r.id}`, { ...r, id: `o-${r.id}`, editedAt: r.editedAt + 5 });
    updated();
    for (const why of ['1', '2', '3']) {
      await sync.copyNow(why, { force: true });
      expect(workouts()).toHaveLength(3);
    }
    expect(server.live('w')).toHaveLength(3);
    expect(queued()).toEqual([]);
  });

  it('a full bring-back waits and there is no internet: Settings does not say "saved", and says it again after it', async () => {
    const { server, sync } = await copied(2);
    const { copyStatusLine, copyFailureWords, ACCOUNT_WORDS } = await import('@/cloud/accountWords');
    const { forgetCopiedState } = await import('@/cloud/copyLocal');
    const line = async (): Promise<string> => copyStatusLine(await sync.copyStatus(), () => 'now');
    expect(await line()).toBe(ACCOUNT_WORDS.allCopied('now'));
    await forgetCopiedState((await import('@/db')).getDb());
    await workout(T + 9 * DAY, [[BENCH, 99, 5]]);
    expect(await line()).toBe(`${ACCOUNT_WORDS.notCopiedYet} Last saved: now.`);
    online(server, false);
    await sync.copyNow('no internet', { force: true });
    expect(await sync.copyStatus()).toMatchObject({ waiting: 0, mergePending: 'offline' });
    expect(await line()).toBe(`${copyFailureWords('offline')} Last saved: now.`);
    online(server, true);
    await sync.copyNow('internet', { force: true });
    expect(server.live('w')).toHaveLength(3);
    expect(await line()).toBe(ACCOUNT_WORDS.allCopied('now'));
  });

  it('an own exercise deleted here stays deleted when the other phone changes a rest time; the other rest times come', async () => {
    await phone();
    for (const [id, name] of [['own-1', 'My cable thing'], ['own-2', 'My other thing']]) {
      db.raw.run("INSERT INTO exercises (id, name, muscle_group, equipment, is_compound) VALUES (?, ?, 'back', 'cable', 0)", [id, name]);
      db.raw.run('INSERT INTO exercise_prefs (exercise_id, rest_sec) VALUES (?, 100)', [id]);
    }
    const server = new FakeServer();
    const sync = await signIn(server);
    await sync.copyNow('first', { force: true });
    const old = server.rows.get('p:all')!;
    online(server, false);
    db.raw.run("DELETE FROM exercise_prefs WHERE exercise_id = 'own-1'");
    db.raw.run("DELETE FROM exercises WHERE id = 'own-1'");
    await sync.copyNow('no internet', { force: true });
    // The other phone, later: both rest times to 120.
    server.rows.set('p:all', { ...old, data: old.data!.replaceAll('100', '120'), editedAt: Date.now() + 1000 });
    online(server, true);
    updated();
    for (const why of ['1', '2', '3']) await sync.copyNow(why, { force: true });
    expect(db.all('SELECT id FROM exercises WHERE catalog_key IS NULL')).toEqual([{ id: 'own-2' }]);
    expect(db.all('SELECT exercise_id, rest_sec FROM exercise_prefs')).toEqual([{ exercise_id: 'own-2', rest_sec: 120 }]);
    expect(server.live('x').map((x) => x.id)).toEqual(['own-2']);
  });

  it('still works: a workout of the other phone that uses the deleted exercise brings it, with its name', async () => {
    await phone();
    db.raw.run("INSERT INTO exercises (id, name, muscle_group, equipment, is_compound) VALUES ('own-1', 'My cable thing', 'back', 'cable', 0)");
    const w = await workout(T, [['My cable thing', 40, 10]]);
    const server = new FakeServer();
    const sync = await signIn(server);
    await sync.copyNow('first', { force: true });
    online(server, false);
    await (await import('@/db/queuedWrites')).deleteSession(w);
    db.raw.run("DELETE FROM exercises WHERE id = 'own-1'");
    await sync.copyNow('no internet', { force: true });
    const item = server.rows.get(`w:${w}`)!;
    server.rows.set('w:other', { ...item, id: 'other', data: item.data!.replace('40', '45'), editedAt: Date.now() + 1000 });
    online(server, true);
    updated();
    for (const why of ['1', '2']) await sync.copyNow(why, { force: true });
    expect(db.all("SELECT name FROM exercises WHERE id = 'own-1'")).toEqual([{ name: 'My cable thing' }]);
    expect(workouts().map((x) => x.id)).toEqual(['other']);
  });

  it('an older edit waits here, the other phone edited later: that one stays and the old one is never sent', async () => {
    const { server, sync, ids } = await copied(2);
    const note = (text: string): void => {
      db.raw.run('UPDATE workout_sessions SET notes = ? WHERE id = ?', [text, ids[0]]);
    };
    const first = server.rows.get(`w:${ids[0]}`)!;
    online(server, false);
    note('here');
    await sync.copyNow('no internet', { force: true });
    expect(queued().map((q) => q.item_id)).toEqual([ids[0]]);
    const later = { ...first, data: queuedData(ids[0]).replace('here', 'there'), editedAt: Date.now() + 1000 };
    server.rows.set(`w:${ids[0]}`, later);
    online(server, true);
    updated();
    const puts = server.puts;
    await sync.copyNow('1', { force: true });
    expect([queued().length, server.puts, meta('cloud_copy_merge_pending') ?? '']).toEqual([0, puts, '']);
    expect(workouts()[0].notes).toBe('there');
    expect(server.rows.get(`w:${ids[0]}`)).toEqual(later);
  });

  it('NEGATIVE: a waiting edit newer than the account\u2019s version stays in the queue, also when a restored backup is behind it', async () => {
    const { server, sync, ids } = await copied(2);
    online(server, false);
    db.raw.run("UPDATE workout_sessions SET notes = 'newest' WHERE id = ?", [ids[0]]);
    await sync.copyNow('no internet', { force: true });
    const at = db.all<{ edited_at: number }>('SELECT edited_at FROM cloud_copy_queue')[0].edited_at;
    // A backup with the older note was restored: the copy records are gone, the queue stays.
    db.raw.run("UPDATE workout_sessions SET notes = 'old' WHERE id = ?", [ids[0]]);
    await (await import('@/cloud/copyLocal')).forgetCopiedState((await import('@/db')).getDb());
    server.getFail = null;
    expect(server.rows.get(`w:${ids[0]}`)!.editedAt).toBeLessThan(at);
    const back = await sync.bringBackCopy();
    expect(back.ok).toBe(true);
    expect(workouts()[0].notes).toBeNull();
    expect(queuedData(ids[0])).toContain('newest');
  });
});

// F597 (openspec exercises-and-pictures): a copy that a phone with library version 2 made, on a new phone with version 3.
describe('library version 3', () => {
  const libraryKeys = (): string[] => db.all<{ k: string }>('SELECT catalog_key AS k FROM exercises WHERE catalog_key IS NOT NULL').map((r) => r.k);

  it(`restore of a version 2 copy: all workouts back, routines back, ${LIBRARY_SIZE} library exercises once each`, async () => {
    await phone();
    phoneAtV2(db);
    const ids = [
      await workout(T, [['Barbell Bench Press', 80, 5], ['Barbell Bench Press', 80, 5]]),
      await workout(T + DAY, [['Chest-Supported T-Bar Row', 40, 10]]),
      await workout(T + 2 * DAY, [['Close-Grip Lat Pulldown', 50, 10]]),
    ];
    const { createFolderWithRoutines } = await import('@/tracker/db/folderRepo');
    await createFolderWithRoutines('Mine', [{ name: 'Pull A', dayType: 'pull', exercises: [{ exerciseId: exerciseId('Chest-Supported T-Bar Row'), sets: 3, repMin: 8, repMax: 12 }] }]);
    const server = new FakeServer();
    const syncA = await signIn(server);
    await syncA.scanCopy(() => T + 3 * DAY);
    expect((await syncA.drainCopy(() => T + 3 * DAY)).left).toBe(0);

    await phone({ member: { ...MEMBER, name: 'New Phone' } });
    const syncB = await signIn(server);
    expect((await syncB.bringBackCopy(() => T + 4 * DAY)).ok).toBe(true);
    expect(workouts().map((w) => [w.id, w.sets])).toEqual([[ids[0], 2], [ids[1], 1], [ids[2], 1]]);
    expect(
      db.all<{ name: string }>("SELECT e.name FROM plan_exercises pe JOIN plan_days pd ON pd.id = pe.plan_day_id JOIN exercises e ON e.id = pe.exercise_id WHERE pd.name = 'Pull A'").map((r) => r.name),
    ).toEqual(['Chest-Supported T-Bar Row']);
    const keys = libraryKeys();
    expect([keys.length, new Set(keys).size]).toEqual([LIBRARY_SIZE, LIBRARY_SIZE]);
  });

  it('restore joins an own "Pendulum Squat" to the library one and keeps 12 sets', async () => {
    await phone();
    phoneAtV2(db);
    const { createCustomExercise } = await import('@/tracker/db/customExercise');
    await createCustomExercise(
      { name: 'Pendulum Squat', logType: 'weight_reps', muscles: { primary: ['quads'], secondary: [] }, equipment: 'machine', isCompound: true, incrementKg: 5, countsBodyweight: false },
      { uri: null, type: null },
    );
    await workout(T, Array.from({ length: 12 }, (): [string, number, number] => ['Pendulum Squat', 60, 8]));
    const server = new FakeServer();
    const syncA = await signIn(server);
    await syncA.scanCopy(() => T + DAY);
    expect((await syncA.drainCopy(() => T + DAY)).left).toBe(0);

    await phone({ member: { ...MEMBER, name: 'New Phone' } });
    const syncB = await signIn(server);
    expect((await syncB.bringBackCopy(() => T + 2 * DAY)).ok).toBe(true);
    const rows = db.all<{ id: string; catalog_key: string | null }>("SELECT id, catalog_key FROM exercises WHERE LOWER(name) LIKE 'pendulum squat%'");
    expect(rows.map((r) => r.catalog_key)).toEqual(['pendulum_squat']);
    expect(db.count('set_entries', `exercise_id = '${rows[0].id}'`)).toBe(12);
  });
});

// F597, review find F1 (design D12): a normal set has no counting of its own; it is read with its exercise's. A restore puts
// the sets of an own exercise on the library exercise of the same name, so the copy's counting must go with them.
describe('a restore keeps the counting of an own exercise', () => {
  const ROW = 'Single-Arm Machine Row';

  async function own(name: string, counting: 'one' | 'both' | 'side' = 'one'): Promise<string> {
    const { createCustomExercise } = await import('@/tracker/db/customExercise');
    const id = await createCustomExercise(
      { name, logType: 'weight_reps', muscles: { primary: ['upper_back'], secondary: [] }, equipment: 'machine', isCompound: true, incrementKg: 5, countsBodyweight: false },
      { uri: null, type: null },
    );
    if (counting !== 'one') await (await import('@/tracker/db/exerciseInfo')).setExerciseLoadMode(id, counting);
    return id;
  }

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

  it('own as typed, library per side: 100 kg x 10 stays 1,000 kg (not 2,000) in history and records', async () => {
    await phone();
    phoneAtV2(db);
    await own(ROW);
    await workout(T, [[ROW, 80, 10]]);
    await workout(T + DAY, [[ROW, 100, 10]]);
    const before = await shown(ROW);
    expect(before.totals).toEqual([1000, 800]);
    const server = new FakeServer();
    await send(server, T + 2 * DAY);

    await newPhone(server, T + 3 * DAY);
    expect(db.all<{ k: string | null }>('SELECT catalog_key AS k FROM exercises WHERE name = ?', [ROW])).toEqual([{ k: 'single_arm_machine_row' }]);
    const after = await shown(ROW);
    expect(after.totals).toEqual([1000, 800]);
    expect(countings(ROW)).toEqual(['one', 'one']);
    // The record log holds the typed 100 kg; the bests of the new counting are empty until its first set (R-358), never doubled.
    expect(after.log).toEqual(['e1rm 133.3', 'weight 100']);
    expect(after.bests).toEqual({});
    // The next workout is per side: 50 kg x 10 on each side is 1,000 kg, and its best is its own.
    await workout(T + 4 * DAY, [[ROW, 50, 10]]);
    const next = await shown(ROW);
    expect(next.totals).toEqual([1000, 1000, 800]);
    expect(next.bests).toMatchObject({ weight: 50, best_set: 1000 });
  });

  it('the other way round, own per side, library as typed: 60 kg x 8 stays 960 kg (not 480)', async () => {
    await phone();
    phoneAtV2(db);
    await own('Pendulum Squat', 'side');
    await workout(T, [['Pendulum Squat', 60, 8]]);
    expect((await shown('Pendulum Squat')).totals).toEqual([960]);
    const server = new FakeServer();
    await send(server, T + DAY);

    await newPhone(server, T + 2 * DAY);
    expect((await shown('Pendulum Squat')).totals).toEqual([960]);
    expect(countings('Pendulum Squat')).toEqual(['side']);
  });

  it('a set with its own counting keeps it; the others get the counting of the copy', async () => {
    await phone();
    phoneAtV2(db);
    const id = await own(ROW);
    await workout(T, [[ROW, 100, 10]]);
    // The member switches the counting and back: 'one' on the first set, 'side' on the second, none on the third.
    const { setExerciseLoadMode } = await import('@/tracker/db/exerciseInfo');
    await setExerciseLoadMode(id, 'side');
    await workout(T + DAY, [[ROW, 40, 10]]);
    await setExerciseLoadMode(id, 'one');
    await workout(T + 2 * DAY, [[ROW, 90, 10]]);
    expect(countings(ROW)).toEqual(['one', 'side', null]);
    const server = new FakeServer();
    await send(server, T + 3 * DAY);

    await newPhone(server, T + 4 * DAY);
    expect(countings(ROW)).toEqual(['one', 'side', 'one']);
    expect((await shown(ROW)).totals).toEqual([900, 800, 1000]);
  });

  it('a workout that comes in a later run, the own exercise not changed since: its counting too', async () => {
    const a = await phone();
    phoneAtV2(db);
    await own(ROW);
    await workout(T, [[ROW, 100, 10]]);
    const server = new FakeServer();
    await send(server, T + DAY);
    await newPhone(server, T + 2 * DAY);
    const b = db;
    const sentOnce = server.live('x').map((x) => x.editedAt);

    // The first phone logs one more workout. Its own exercise did not change, so it is not sent again.
    await phone({ db: a });
    await workout(T + 3 * DAY, [[ROW, 110, 10]]);
    await send(server, T + 4 * DAY);
    expect(server.live('x').map((x) => x.editedAt)).toEqual(sentOnce);

    await phone({ db: b });
    const sync = await signIn(server);
    expect((await sync.bringBackCopy(() => T + 5 * DAY)).ok).toBe(true);
    expect((await shown(ROW)).totals).toEqual([1100, 1000]);
    expect(countings(ROW)).toEqual(['one', 'one']);
  });

  it('a second restore gives the same numbers, on this phone and on a third one; nothing goes back to the account', async () => {
    await phone();
    phoneAtV2(db);
    await own(ROW);
    await workout(T, [[ROW, 100, 10]]);
    const server = new FakeServer();
    await send(server, T + DAY);

    const sync = await newPhone(server, T + 2 * DAY);
    const puts = server.puts;
    await sync.scanCopy(() => T + 3 * DAY);
    expect(queued().filter((q) => q.kind === 'w' || q.kind === 'x')).toEqual([]);
    expect((await sync.bringBackCopy(() => T + 4 * DAY)).ok).toBe(true);
    expect((await shown(ROW)).totals).toEqual([1000]);
    expect(server.puts).toBe(puts);

    // The member edits the workout here, so the new copy holds the library exercise; then a third phone.
    db.raw.run("UPDATE workout_sessions SET notes = 'edited here'");
    await sync.scanCopy(() => T + 5 * DAY);
    expect((await sync.drainCopy(() => T + 5 * DAY)).left).toBe(0);
    expect(server.live('w')[0].data).toContain('c:single_arm_machine_row');
    await newPhone(server, T + 6 * DAY);
    expect((await shown(ROW)).totals).toEqual([1000]);
    expect(workouts().map((w) => [w.notes, w.sets])).toEqual([['edited here', 1]]);
  });

  it('a library exercise of the copy that lands on an own one of the same name: 50 kg x 10 per side stays 1,000 kg', async () => {
    await phone();
    await workout(T, [[ROW, 50, 10]]);
    expect((await shown(ROW)).totals).toEqual([1000]);
    const server = new FakeServer();
    await send(server, T + DAY);

    // The other phone: its own exercise took the name before the update, so the library one was never added.
    await phone({ member: { ...MEMBER, name: 'Other Phone' } });
    phoneAtV2(db);
    const mine = await own(ROW);
    await (await import('@/tracker/catalog/catalogSync')).syncExerciseCatalog();
    await workout(T - DAY, [[ROW, 100, 10]]);
    const sync = await signIn(server);
    expect((await sync.bringBackCopy(() => T + 2 * DAY)).ok).toBe(true);
    expect(exerciseId(ROW)).toBe(mine);
    expect((await shown(ROW)).totals).toEqual([1000, 1000]);
    expect(countings(ROW)).toEqual([null, 'side']);
  });

  it('two own exercises of one name on two phones, each with its own counting: 20 kg each x 10 stays 400 kg', async () => {
    await phone();
    await own('Garage Curl', 'both');
    await workout(T, [['Garage Curl', 20, 10]]);
    const server = new FakeServer();
    await send(server, T + DAY);

    await phone({ member: { ...MEMBER, name: 'Other Phone' } });
    await own('Garage Curl');
    const sync = await signIn(server);
    expect((await sync.bringBackCopy(() => T + 2 * DAY)).ok).toBe(true);
    expect((await shown('Garage Curl')).totals).toEqual([400]);
  });

  it('a backup file: the same, with "Replace" and with "Add"', async () => {
    await phone();
    phoneAtV2(db);
    await own(ROW);
    await workout(T, [[ROW, 100, 10]]);
    const { collectBackup } = await import('@/backup/backupCollect');
    const { file } = await collectBackup({ app: 'MettleUp', appVersion: '0.87.0', units: 'metric', settings: {}, exists: () => false });
    for (const mode of ['replace', 'add'] as const) {
      await phone({ member: { ...MEMBER, name: 'New Phone' } });
      const { restoreInTransaction } = await import('@/backup/backupRestore');
      const { getDb } = await import('@/db');
      await getDb().withExclusiveTransactionAsync(async (tx) => {
        await restoreInTransaction(tx, file, mode, []);
      });
      expect((await shown(ROW)).totals, mode).toEqual([1000]);
    }
  });

  it('a backup file that says how the member counts a LIBRARY exercise, on a phone with an own one of that name: 100 kg x 10 as typed stays 1,000 kg', async () => {
    await phone();
    const { setExerciseLoadMode } = await import('@/tracker/db/exerciseInfo');
    await setExerciseLoadMode(exerciseId(ROW), 'one');
    await workout(T, [[ROW, 100, 10]]);
    expect((await shown(ROW)).totals).toEqual([1000]);
    const { collectBackup } = await import('@/backup/backupCollect');
    const { file } = await collectBackup({ app: 'MettleUp', appVersion: '0.87.0', units: 'metric', settings: {}, exists: () => false });
    expect(file.libraryEdits).toEqual([['c:single_arm_machine_row', null, 'one']]);

    for (const [counting, mode, written] of [
      ['one', 'add', null],
      ['side', 'add', 'one'],
      ['one', 'replace', null],
    ] as const) {
      // The other phone: its own exercise took the name before the update, so the library one was never added.
      await phone({ member: { ...MEMBER, name: 'Other Phone' } });
      phoneAtV2(db);
      const mine = await own(ROW, counting);
      await (await import('@/tracker/catalog/catalogSync')).syncExerciseCatalog();
      const { restoreInTransaction } = await import('@/backup/backupRestore');
      const { getDb } = await import('@/db');
      await getDb().withExclusiveTransactionAsync(async (tx) => {
        await restoreInTransaction(tx, file, mode, []);
      });
      const label = `${counting}, ${mode}`;
      // "Replace" takes the own exercise away, so there the library one is made.
      expect(exerciseId(ROW) === mine, label).toBe(mode === 'add');
      expect((await shown(ROW)).totals, label).toEqual([1000]);
      expect(countings(ROW), label).toEqual([written]);
    }
  });

  it('three phones, two own exercises of one name, and the counting of one changes in the same run: 100 kg x 10 stays 1,000 kg', async () => {
    const GARAGE = 'Garage Row';
    const b = await phone();
    const q = await own(GARAGE);
    await workout(T, [[GARAGE, 60, 10]]);
    const server = new FakeServer();
    await send(server, T + DAY);
    await newPhone(server, T + 2 * DAY);
    const c = db;
    expect(exerciseId(GARAGE)).toBe(q);

    // The second phone now counts its exercise per side.
    await phone({ db: b });
    await (await import('@/tracker/db/exerciseInfo')).setExerciseLoadMode(q, 'side');
    await send(server, T + 3 * DAY);
    // The third phone has its own exercise of that name, as typed. Its item is the newest, so it is written first.
    await phone({ member: { ...MEMBER, name: 'Third Phone' } });
    await own(GARAGE);
    await workout(T + 3 * DAY, [[GARAGE, 100, 10]]);
    await send(server, T + 4 * DAY);

    await phone({ db: c });
    const sync = await signIn(server);
    expect((await sync.bringBackCopy(() => T + 5 * DAY)).ok).toBe(true);
    expect(db.all('SELECT id, load_mode FROM exercises WHERE name = ?', [GARAGE])).toEqual([{ id: q, load_mode: 'side' }]);
    expect((await shown(GARAGE)).totals).toEqual([1000, 600]);
    expect(countings(GARAGE)).toEqual(['one', 'one']);
  });

  it('after a library exercise landed on an own one, a scan sends nothing back for that workout', async () => {
    await phone();
    const theirs = await workout(T, [[ROW, 50, 10], [ROW, 55, 10]]);
    const server = new FakeServer();
    await send(server, T + DAY);
    const sent = server.live('w').map((w) => w.data);

    await phone({ member: { ...MEMBER, name: 'Other Phone' } });
    phoneAtV2(db);
    await own(ROW);
    await (await import('@/tracker/catalog/catalogSync')).syncExerciseCatalog();
    const sync = await signIn(server);
    expect((await sync.bringBackCopy(() => T + 2 * DAY)).ok).toBe(true);
    expect(countings(ROW)).toEqual(['side', 'side']);
    // Only the own exercise of this phone is new for the account; the workout is not sent again.
    const plan = await sync.scanCopy(() => T + 3 * DAY);
    expect(plan!.ops.filter((o) => o.kind === 'w')).toEqual([]);
    expect((await sync.drainCopy(() => T + 3 * DAY)).left).toBe(0);
    expect(server.live('w').map((w) => [w.id, w.data])).toEqual([[theirs, sent[0]]]);
    expect((await sync.scanCopy(() => T + 4 * DAY))!.ops).toEqual([]);
  });

  it('a counting the member changes on purpose after the restore stays after a second restore', async () => {
    await phone();
    phoneAtV2(db);
    await own(ROW);
    await workout(T, [[ROW, 100, 10]]);
    const server = new FakeServer();
    await send(server, T + DAY);

    const sync = await newPhone(server, T + 2 * DAY);
    await (await import('@/tracker/db/exerciseInfo')).setExerciseLoadMode(exerciseId(ROW), 'both');
    await workout(T + 3 * DAY, [[ROW, 30, 10]]);
    expect((await shown(ROW)).totals).toEqual([600, 1000]);
    await sync.scanCopy(() => T + 4 * DAY);
    expect((await sync.drainCopy(() => T + 4 * DAY)).left).toBe(0);

    expect((await sync.bringBackCopy(() => T + 5 * DAY)).ok).toBe(true);
    expect(db.all('SELECT load_mode AS m FROM exercises WHERE name = ?', [ROW])).toEqual([{ m: 'both' }]);
    expect((await shown(ROW)).totals).toEqual([600, 1000]);
    expect(countings(ROW)).toEqual(['one', null]);
  });

  it('a routine keeps its target weight, and the last empty workout its exercise and sets', async () => {
    await phone();
    phoneAtV2(db);
    const id = await own(ROW);
    await workout(T, [[ROW, 100, 10]]);
    const { createFolderWithRoutines } = await import('@/tracker/db/folderRepo');
    await createFolderWithRoutines('Mine', [
      { name: 'Pull A', dayType: 'pull', exercises: [{ exerciseId: id, sets: 1, repMin: 10, repMax: 10 }] },
    ]);
    const target = '[{"type":"normal","reps":10,"weightKg":100}]';
    db.raw.run('UPDATE plan_exercises SET sets_json = ? WHERE exercise_id = ?', [target, id]);
    const { LAST_EMPTY_KEY, parseRemembered, serializeRemembered } = await import('@/tracker/services/emptyWorkoutMemory');
    db.raw.run('INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [LAST_EMPTY_KEY, serializeRemembered({ items: [{ id, sets: 3 }], at: T })]);
    const server = new FakeServer();
    await send(server, T + DAY);

    await newPhone(server, T + 2 * DAY);
    const lib = exerciseId(ROW);
    expect(db.all('SELECT exercise_id AS e, sets_json AS s FROM plan_exercises WHERE exercise_id = ?', [lib])).toEqual([{ e: lib, s: target }]);
    expect(parseRemembered(db.all<{ value: string }>('SELECT value FROM meta WHERE key = ?', [LAST_EMPTY_KEY])[0].value)?.items).toEqual([{ id: lib, sets: 3 }]);
  });

  it('negative: the same counting on both, a library exercise, an own exercise with a free name: no counting is written', async () => {
    await phone();
    phoneAtV2(db);
    await own('Pendulum Squat');
    await own('Garage Curl', 'both');
    await workout(T, [['Pendulum Squat', 60, 8], ['Dumbbell Curl', 12, 10], ['Garage Curl', 20, 10]]);
    const server = new FakeServer();
    await send(server, T + DAY);
    await newPhone(server, T + 2 * DAY);
    expect(db.count('set_entries', 'load_mode IS NOT NULL')).toBe(0);
    expect((await shown('Pendulum Squat')).totals).toEqual([480]);
    expect((await shown('Dumbbell Curl')).totals).toEqual([240]);
    expect((await shown('Garage Curl')).totals).toEqual([400]);
  });
});
