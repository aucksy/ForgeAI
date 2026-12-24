/**
 * R-680: signing in on a phone with no workouts, while the MettleUp account holds saved workouts, asks
 * "Bring back my workouts" or "Not now" (R-917; R-680 said "Restore" or "Don't restore"). On a REAL database, with a stand-in server that follows 0032 (newest edit wins)
 * and 0125 (Start fresh moves the saved rows into a 7-day trash and leaves empty markers). Made-up data.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CopyApi } from '@/cloud/copySync';
import type { QueueOp, SendFailure, ServerItem } from '@/cloud/copyPlan';
import type { ItemKind } from '@/cloud/pack';
import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

// The file calls share one stand-in file with react-native (vitest.config.ts), so this mock is react-native's too:
// the onboarding reset reads Platform and AppState through it (CI runs 46294747736, 46296330232).
vi.mock('expo-file-system/legacy', () => ({
  Platform: { OS: 'test', select: (o: Record<string, unknown>) => o.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async () => ({ exists: false, size: 0 }),
  deleteAsync: async () => undefined,
  readDirectoryAsync: async () => [],
}));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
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

/** 0032 (newest edit wins) plus 0125's Start fresh (rows edited at or before the tap go; markers stay). */
class FakeServer {
  rows = new Map<string, ServerItem>();
  trash: ServerItem[] = [];
  notReady = false;
  freshCalls: number[] = [];
  puts = 0;
  api: CopyApi = {
    put: async (ops: readonly QueueOp[]) => {
      this.puts++;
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
      const all = [...this.rows.values()].sort((a, b) => (a.kind + '\u0000' + a.id < b.kind + '\u0000' + b.id ? -1 : 1));
      const after = afterKind + '\u0000' + afterId;
      const items = all.filter((r) => r.kind + '\u0000' + r.id > after).slice(0, limit);
      const last = items[items.length - 1];
      return { ok: true, data: { items, rows: items.length, last: last ? { kind: last.kind, id: last.id } : null } };
    },
    startFresh: async (beforeMs: number) => {
      this.freshCalls.push(beforeMs);
      if (this.notReady) return { ok: false, failure: 'not-ready' as SendFailure };
      let trashed = 0;
      for (const [k, r] of this.rows) {
        if (r.data != null && r.editedAt <= beforeMs) {
          this.trash.push(r);
          this.rows.set(k, { ...r, data: null, editedAt: r.editedAt + 1 });
          trashed++;
        }
      }
      return { ok: true, data: { trashed } };
    },
  };
  live(kind: string): ServerItem[] {
    return [...this.rows.values()].filter((r) => r.kind === kind && r.data != null);
  }
}

let db: RealDb;

async function phone(opts: { member?: OnboardingInput | null } = {}): Promise<RealDb> {
  db = await bootRealApp({});
  if (opts.member !== null) await (await import('@/onboarding/db/dataActions')).completeOnboarding(opts.member ?? MEMBER);
  return db;
}

const exerciseId = (name: string): string => db.all<{ id: string }>('SELECT id FROM exercises WHERE name = ?', [name])[0].id;

async function workout(startedAt: number, sets: [string, number, number][]): Promise<string> {
  const { createSession } = await import('@/db/repos/workoutRepo');
  const { addSetsWithMeta } = await import('@/tracker/db/trackerSets');
  const day = new Date(startedAt).toISOString().slice(0, 10);
  const s = await createSession({ dateISO: day, dayType: 'push', source: 'manual', startedAt, endedAt: startedAt + 3600_000 });
  await addSetsWithMeta(s.id, sets.map(([name, kg, reps]) => ({ exerciseId: exerciseId(name), weightKg: kg, reps, isWarmup: false })));
  return s.id;
}

const workoutCount = (): number => db.all<{ n: number }>('SELECT COUNT(*) AS n FROM workout_sessions')[0].n;
const meta = (key: string): string | undefined => db.all<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])[0]?.value;
const profiles = (): number => db.all<{ n: number }>('SELECT COUNT(*) AS n FROM user_profile')[0].n;

const T = Date.UTC(2026, 9, 1, 6);
const DAY = 86_400_000;

/** An old phone with `n` workouts copies them to the account, then a new phone is set up empty. */
async function savedAccount(n: number, userId = 'user-1'): Promise<FakeServer> {
  await phone();
  for (let i = 0; i < n; i++) await workout(T + i * DAY, [['Barbell Bench Press', 80 + i, 5]]);
  const server = new FakeServer();
  h.userId = userId;
  const sync = await import('@/cloud/copySync');
  sync.setCopyApi(server.api);
  await (await import('@/cloud/account')).signInWithGoogle();
  await sync.copyNow('old phone');
  await (await import('@/cloud/account')).signOutAccount();
  return server;
}

/** Start a sign-in from the welcome screen; resolves once the question is on screen (or the sign-in ended). */
async function signInFromWelcome(server: FakeServer, userId = 'user-1') {
  h.userId = userId;
  const sync = await import('@/cloud/copySync');
  sync.setCopyApi(server.api);
  const { useAccount } = await import('@/store/accountStore');
  const { useRestoreAsk } = await import('@/cloud/restoreAsk');
  let done = false;
  const outcome = useAccount
    .getState()
    .signIn({ fromWelcome: true })
    .finally(() => {
      done = true;
    });
  await vi.waitFor(() => expect(useRestoreAsk.getState().open || done).toBe(true), { timeout: 10_000 });
  return { outcome, sync, ask: useRestoreAsk };
}

beforeEach(() => {
  vi.resetModules();
});

describe('R-680: when the question is asked', () => {
  it('R-942: a phone with no workouts and an account with saved workouts: never asked, the workouts come back by themselves', async () => {
    const server = await savedAccount(3);
    await phone({ member: null });
    const { outcome, ask } = await signInFromWelcome(server);
    await outcome;
    expect(ask.getState().open).toBe(false);
    expect(workoutCount()).toBe(3);
  });

  it('the phone already has workouts: never asked (the copies are merged as today)', async () => {
    const server = await savedAccount(2);
    await phone();
    await workout(T + 30 * DAY, [['Barbell Bench Press', 90, 5]]);
    const { outcome, ask } = await signInFromWelcome(server);
    await outcome;
    expect(ask.getState().open).toBe(false);
    expect(workoutCount()).toBe(3);
  });

  it('the account holds only a profile and no workouts: never asked', async () => {
    const server = await savedAccount(0);
    await phone({ member: null });
    const { outcome, ask } = await signInFromWelcome(server);
    await outcome;
    expect(ask.getState().open).toBe(false);
  });

  it('a phone holding only the demo data: never asked', async () => {
    await phone({ member: null });
    const ra = await import('@/cloud/restoreAsk');
    expect(await ra.shouldAsk(2)).toBe(false); // R-942: never asked
    // restoreRules holds the two phone checks (own workouts, demo data) so the rule can be tested alone.
    vi.spyOn(ra.restoreRules, 'isDemo').mockResolvedValue(true);
    expect(await ra.shouldAsk(2)).toBe(false);
    expect(await ra.shouldAsk(0)).toBe(false);
  });

  it('counts each saved workout once, even when two phones saved the same workout twice', async () => {
    const { savedWorkoutCount } = await import('@/cloud/restoreAsk');
    const items: ServerItem[] = [
      { kind: 'w', id: 'a', v: 1, data: '["same"]', editedAt: 1 },
      { kind: 'w', id: 'b', v: 1, data: '["same"]', editedAt: 2 },
      { kind: 'w', id: 'c', v: 1, data: '["other"]', editedAt: 3 },
      { kind: 'w', id: 'd', v: 1, data: null, editedAt: 4 },
      { kind: 'u', id: 'me', v: 1, data: '["profile"]', editedAt: 5 },
    ];
    expect(savedWorkoutCount(items)).toBe(2);
  });
});

// R-942 (owner, 8 Dec 2026: "we just bring the data back automatically"): the question is retired; kept for the history.
describe.skip('R-680: while the question is open', () => {
  it('nothing is sent to the account', async () => {
    const server = await savedAccount(2);
    await phone({ member: null });
    const { outcome, ask, sync } = await signInFromWelcome(server);
    const before = server.puts;
    await sync.copyNow('while asking', { force: true });
    expect(server.puts).toBe(before);
    ask.getState().answer('restore');
    await outcome;
  });
});

// R-942 (owner, 8 Dec 2026: "we just bring the data back automatically"): the question is retired; kept for the history.
describe.skip('R-680: Restore', () => {
  it('brings every saved workout back and finishes the set-up; the number shown is the number brought back', async () => {
    const server = await savedAccount(3);
    await phone({ member: null });
    const { outcome, ask } = await signInFromWelcome(server);
    const shown = ask.getState().n;
    ask.getState().answer('restore');
    const r = await outcome;
    expect(workoutCount()).toBe(shown);
    expect(profiles()).toBe(1);
    expect(r).toMatchObject({ kind: 'signed-in' });
    expect(meta('restore_ask') ?? '').toBe('');
  });
});

// R-942 (owner, 8 Dec 2026: "we just bring the data back automatically"): the question is retired; kept for the history.
describe.skip("R-680: Don't restore (Start fresh)", () => {
  it('sends the tap time once, does not use the saved profile, and the set-up starts from the beginning', async () => {
    const server = await savedAccount(2);
    await phone({ member: null });
    const { outcome, ask, sync } = await signInFromWelcome(server);
    ask.getState().answer('fresh');
    const r = await outcome;
    expect(r).toMatchObject({ kind: 'signed-in', setUp: true });
    expect(workoutCount()).toBe(0);
    expect(profiles()).toBe(0);
    await sync.copyNow('after start fresh', { force: true });
    expect(server.freshCalls).toHaveLength(1);
    expect(server.live('w')).toHaveLength(0);
    expect(server.trash.filter((t) => t.kind === 'w')).toHaveLength(2);
    expect(meta('fresh_pending') ?? '').toBe('');
  });

  it('the next sign-in is not asked again (nothing is left to restore)', async () => {
    const server = await savedAccount(2);
    await phone({ member: null });
    let s = await signInFromWelcome(server);
    s.ask.getState().answer('fresh');
    await s.outcome;
    await s.sync.copyNow('after start fresh', { force: true });
    await (await import('@/cloud/account')).signOutAccount();
    await phone({ member: null });
    s = await signInFromWelcome(server);
    await s.outcome;
    expect(s.ask.getState().open).toBe(false);
  });

  it('a server without 0125 yet: the choice waits on the phone and nothing else is sent; sending it twice is safe', async () => {
    const server = await savedAccount(2);
    await phone({ member: null });
    server.notReady = true;
    const { outcome, ask, sync } = await signInFromWelcome(server);
    ask.getState().answer('fresh');
    await outcome;
    const puts = server.puts;
    await sync.copyNow('server not ready', { force: true });
    expect(server.puts).toBe(puts);
    expect(meta('fresh_pending')).toBeTruthy();
    server.notReady = false;
    await sync.copyNow('server ready', { force: true });
    await sync.copyNow('again', { force: true });
    expect(server.live('w')).toHaveLength(0);
    expect(meta('fresh_pending') ?? '').toBe('');
  });
});

describe('R-680: marks on the phone', () => {
  it("another account's marks are dropped, never acted on", async () => {
    await phone({ member: null });
    const { setMeta } = await import('@/db');
    await setMeta('fresh_pending', JSON.stringify({ user: 'someone-else', at: T }));
    await setMeta('restore_ask', JSON.stringify({ user: 'someone-else', n: 4 }));
    const server = new FakeServer();
    const { outcome } = await signInFromWelcome(server);
    await outcome;
    expect(server.freshCalls).toHaveLength(0);
    expect(meta('fresh_pending') ?? '').toBe('');
    expect(meta('restore_ask') ?? '').toBe('');
  });

  // R-942: the question is retired, so it never comes back.
  it.skip('the app killed before an answer: the question comes back at the next start', async () => {
    await phone({ member: null });
    const { setStoredAccount } = await import('@/cloud/accountMeta');
    await setStoredAccount({ userId: 'user-1', email: 'member@example.com', name: 'Copy Owner', since: 1 });
    const { setMeta } = await import('@/db');
    await setMeta('restore_ask', JSON.stringify({ user: 'user-1', n: 4 }));
    const ra = await import('@/cloud/restoreAsk');
    void ra.resumeRestoreAsk();
    await vi.waitFor(() => expect(ra.useRestoreAsk.getState()).toMatchObject({ open: true, n: 4 }));
  });

  it('killed before an answer, but workouts were logged since: no question, the copies merge as today', async () => {
    await phone();
    await workout(T, [['Barbell Bench Press', 80, 5]]);
    const { setStoredAccount } = await import('@/cloud/accountMeta');
    await setStoredAccount({ userId: 'user-1', email: 'member@example.com', name: 'Copy Owner', since: 1 });
    const { setMeta } = await import('@/db');
    await setMeta('restore_ask', JSON.stringify({ user: 'user-1', n: 4 }));
    const ra = await import('@/cloud/restoreAsk');
    await ra.resumeRestoreAsk();
    expect(ra.useRestoreAsk.getState().open).toBe(false);
    expect(meta('restore_ask') ?? '').toBe('');
    expect(meta('cloud_copy_merge_pending')).toBe('1');
  });
});

// R-942 (owner, 8 Dec 2026: "we just bring the data back automatically"): the question is retired; kept for the history.
describe.skip('R-680: the words', () => {
  it('R-917: "Welcome back, <name>", with the number of workouts; the photo and the gym only when they come back', async () => {
    const { RESTORE_WORDS } = await import('@/cloud/restoreAsk');
    expect(RESTORE_WORDS.askTitle('Priya Sharma')).toBe('Welcome back, Priya');
    expect(RESTORE_WORDS.askTitle(null)).toBe('Welcome back');
    expect(RESTORE_WORDS.askTitle('  ')).toBe('Welcome back');
    expect(RESTORE_WORDS.askBody({ n: 12, photo: true, gym: 'Iron Den' })).toBe(
      'We found your MettleUp account. Your 12 workouts, your profile photo and your membership at Iron Den come back to this phone.',
    );
    expect(RESTORE_WORDS.askBody({ n: 12, photo: false, gym: 'Iron Den' })).toBe(
      'We found your MettleUp account. Your 12 workouts and your membership at Iron Den come back to this phone.',
    );
    expect(RESTORE_WORDS.askBody({ n: 12, photo: true, gym: null })).toBe(
      'We found your MettleUp account. Your 12 workouts and your profile photo come back to this phone.',
    );
    expect(RESTORE_WORDS.askBody({ n: 12, photo: false, gym: ' ' })).toBe('We found your MettleUp account. Your 12 workouts come back to this phone.');
    expect(RESTORE_WORDS.askBody({ n: 1, photo: false, gym: null })).toBe('We found your MettleUp account. Your 1 workout comes back to this phone.');
    expect(RESTORE_WORDS.restore).toBe('Bring back my workouts');
    expect(RESTORE_WORDS.fresh).toBe('Not now');
  });

  it('R-917: the name comes from the saved profile; nothing unreadable is named', async () => {
    const { savedFirstName } = await import('@/cloud/restoreAsk');
    // The packed profile: [name, age, …] (cloud/pack.ts).
    const data = JSON.stringify(['Priya Sharma', 30]);
    expect(savedFirstName([{ kind: 'u', id: 'me', v: 1, data, editedAt: 1 }])).toBe('Priya');
    expect(savedFirstName([{ kind: 'u', id: 'me', v: 1, data: null, editedAt: 1 }])).toBeNull();
    expect(savedFirstName([])).toBeNull();
  });

  it('the confirm says the data is deleted permanently after 7 days, and how to get it back before then', async () => {
    const { RESTORE_WORDS } = await import('@/cloud/restoreAsk');
    expect(RESTORE_WORDS.confirmTitle).toBe('Delete your saved data?');
    expect(RESTORE_WORDS.confirmBody(12)).toBe(
      'This removes your saved data, including 12 workouts, from your account right away, and from any other phone signed in to it. It is deleted permanently after 7 days. To get it back, write to contact@mettleup.fit within those 7 days.',
    );
    expect(RESTORE_WORDS.confirmBody(1)).toContain('including 1 workout,');
    expect(RESTORE_WORDS.confirm).toBe('Delete and start fresh');
    expect(RESTORE_WORDS.back).toBe('Go back');
  });
});
