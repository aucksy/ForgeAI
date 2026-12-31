/**
 * F153 Gym feed, task 2.8: the events of phoneSync.ts, with the app's real workout store and its real database. A finish, a past
 * workout, a saved edit and a delete reach the feed one time; an import, a restore and a failed save never do; and no save waits.
 * Serves "a workout is finished", "finished on the watch or from the notification", "logged days later", "logged for a day longer
 * ago, or imported", "still works: saving a workout".
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { hevyCsv, edgeRows, toB64 } from '../helpers/importEquivalence';
import { bootRealApp, type RealDb } from '../helpers/realDb';

const h = vi.hoisted(() => {
  const mem = new Map<string, string>();
  const now = { n: 0, calls: [] as { fn: string; args: Record<string, unknown> }[], silent: false, active: [] as ((s: string) => void)[] };
  const native = {
    default: { getItem: async (k: string) => mem.get(k) ?? null, setItem: async (k: string, v: string) => void mem.set(k, v), removeItem: async (k: string) => void mem.delete(k) },
    cacheDirectory: 'cache/',
    documentDirectory: 'doc/',
    EncodingType: { Base64: 'base64' },
    getInfoAsync: async () => ({ exists: false }),
    readDirectoryAsync: async () => [] as string[],
    makeDirectoryAsync: async () => undefined,
    writeAsStringAsync: async () => undefined,
    deleteAsync: async () => undefined,
    NativeModules: {},
    Platform: { OS: 'android', Version: 34, select: (o: Record<string, unknown>) => o.android ?? o.default },
    AppState: { currentState: 'active', addEventListener: (_: string, cb: (s: string) => void) => (now.active.push(cb), { remove: () => undefined }) },
  };
  return { mem, now, native };
});
vi.mock('react-native', () => h.native);
vi.mock('@react-native-async-storage/async-storage', () => h.native);
vi.mock('expo-file-system/legacy', () => h.native);
vi.mock('@/cloud/accountMeta', async (real) => ({ ...(await real<typeof import('@/cloud/accountMeta')>()), getStoredAccount: async () => null }));
// Health Connect never answers: the feed must not stand behind it.
vi.mock('@/tracker/phone/healthConnect', () => ({ sendWorkoutToHealth: () => new Promise(() => undefined), removeWorkoutFromHealth: () => new Promise(() => undefined), retryOwedHealth: async () => undefined }));
vi.mock('@/tracker/phone/healthRead', () => ({ readHealthWeights: async () => undefined }));
vi.mock('@/tracker/phone/widgets', () => ({ refreshWidgets: async () => undefined, clearShortcuts: () => undefined }));
vi.mock('@/tracker/phone/reminders', () => ({ refreshReminders: async () => undefined }));
vi.mock('@/shop/leaderboardSync', () => ({ pushBoard: async () => undefined }));
vi.mock('@/shop/machineBusySync', () => ({ syncMachinesQuietly: async () => undefined }));
vi.mock('@/shop/trainerSync', () => ({ shareWithTrainers: async () => undefined }));
vi.mock('@/shop/offerActions', () => ({ syncOfferDates: async () => undefined }));
vi.mock('@/shop/gymApi', () => {
  const gymCall = (fn: string, args: Record<string, unknown>) => {
    // Each test has a gym of its own: a timer of the app of the test before is not counted.
    if (args.p_key !== `k${h.now.n}`) return new Promise(() => undefined);
    h.now.calls.push({ fn, args });
    if (h.now.silent) return new Promise(() => undefined);
    const items = (args.p_send as { items: { id: string; op: string }[] } | undefined)?.items ?? [];
    return Promise.resolve({ ok: true, data: { done: items.map((x) => [x.id, 'ok', 1, 1, null]), now: `${new Date().toISOString().slice(0, 19)}Z` } });
  };
  return { GYM_READ_MS: 1, GYM_WRITE_MS: 1, gymCall };
});

const MEMBER: OnboardingInput = {
  name: 'Test Member', phoneE164: null, gymName: 'Test Gym', goal: 'muscle', experience: 'beginner', age: 30, heightCm: 175, bodyWeightKg: 78,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};
const link = () => ({ memberKey: `k${h.now.n}`, memberId: 'm1', gymId: `g${h.now.n}`, gymName: 'Iron House', joinCode: 'ABC123', name: 'Asha', brand: null });
const DAY = 86_400_000;

let db: RealDb;
let aw: (typeof import('@/tracker/store/activeWorkoutStore'))['useActiveWorkout'];
let feed: (typeof import('@/shop/feed/feedStore'))['useFeedStore'];
const settle = async (ms = 60): Promise<void> => { await new Promise((r) => setTimeout(r, ms)); };
/** The first load of the feed is slow on a cold machine. */
const soon = (fn: () => void): Promise<void> => vi.waitFor(fn, { timeout: 15_000, interval: 25 });
const waiting = (): string[] => feed.getState().outbox.map((x) => `${x.op} ${x.id}`);
const sent = (): string[] => h.now.calls.filter((c) => c.fn === 'member_feed_send').flatMap((c) => (c.args.p_send as { items: { op: string; id: string }[] }).items.map((x) => `${x.op} ${x.id}`));
const inTwoSeconds = (): Promise<void> => vi.waitFor(() => { if (sent().length === 0) throw new Error('nothing was sent'); }, { timeout: 8000, interval: 50 });

async function bench() {
  const { getExerciseById } = await import('@/db/repos/exerciseRepo');
  return (await getExerciseById(db.all<{ id: string }>("SELECT id FROM exercises WHERE name = 'Barbell Bench Press'")[0].id))!;
}
/** An open workout with one row of numbers, not ticked. */
async function open(): Promise<{ ex: string; set: string }> {
  aw.getState().startEmpty();
  await aw.getState().addExercise(await bench());
  const card = aw.getState().exercises[0];
  aw.getState().updateSet(card.key, card.sets[0].key, { weightKg: 60, reps: 8 });
  return { ex: card.key, set: card.sets[0].key };
}
async function finished(): Promise<string> {
  const { ex, set } = await open();
  aw.getState().toggleDone(ex, set);
  return (await aw.getState().finish(null)) as string;
}

beforeEach(async () => {
  h.mem.clear();
  h.now.n += 1; h.now.calls = []; h.now.silent = false; h.now.active = [];
  db = await bootRealApp();
  await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
  aw = (await import('@/tracker/store/activeWorkoutStore')).useActiveWorkout;
  feed = (await import('@/shop/feed/feedStore')).useFeedStore;
  const { useGymShop } = await import('@/shop/gymStore');
  const { feedForGym } = await import('@/shop/feed/feedStore');
  const terms = await import('@/shop/termsReask');
  await soon(() => expect(useGymShop.persist.hasHydrated()).toBe(true));
  useGymShop.setState({ link: link() as never });
  terms.setUnder18Hold(false);
  terms.setTermsPaused(false);
  await feedForGym(`g${h.now.n}`);
  feed.setState({ on: true, state: 'on', onAt: Date.now() - 10 * DAY, baseSent: '' });
}, 60_000);

describe('a workout reaches the feed one time', { timeout: 60_000 }, () => {
  it('a finish on the phone: one item, sent 2 seconds later, one time', async () => {
    const id = await finished();
    await soon(() => expect(waiting()).toEqual([`put ${id}`]));
    expect(sent()).toEqual([]);
    await inTwoSeconds();
    await settle(2500);
    expect(sent()).toEqual([`put ${id}`]);
    expect(waiting()).toEqual([]);
    const item = (h.now.calls.find((c) => c.fn === 'member_feed_send')!.args.p_send as { items: Record<string, unknown>[] }).items[0];
    expect(item).toMatchObject({ kg: 480 });
  });

  it('a set logged on the watch, and Finish on the phone: one item', async () => {
    const { ex, set } = await open();
    const { tickFromWatch } = await import('@/tracker/services/restDoneRun');
    expect(tickFromWatch(ex, set, { kg: 62.5, reps: 6 } as never, null)).toBeNull();
    const id = await aw.getState().finish(null);
    await soon(() => expect(waiting()).toEqual([`put ${id}`]));
  });

  it('a past workout, a saved edit and a delete: one item each', async () => {
    const day = new Date(Date.now() - 2 * DAY).toISOString().slice(0, 10);
    expect(aw.getState().startPastWorkout({ dateISO: day, hour: 7, minute: 15, minutes: 45 })).toBeNull();
    await aw.getState().addExercise(await bench());
    const card = aw.getState().exercises[0];
    aw.getState().updateSet(card.key, card.sets[0].key, { weightKg: 55, reps: 5 });
    const id = (await aw.getState().saveEdits()) as string;
    await soon(() => expect(waiting()).toEqual([`put ${id}`]));
    expect(feed.getState().outbox[0].day).toBe(day);

    // The server has its post: an edit changes it.
    feed.setState({ outbox: [], posted: { [id]: { showAt: null, at: Date.now() } } });
    const { getSessionDetail } = await import('@/db/repos/workoutRepo');
    await aw.getState().startEditingSession((await getSessionDetail(id))!);
    const again = aw.getState().exercises[0];
    aw.getState().updateSet(again.key, again.sets[0].key, { weightKg: 57.5 });
    await aw.getState().saveEdits();
    await soon(() => expect(waiting()).toEqual([`edit ${id}`]));

    feed.setState({ outbox: [] });
    const { deleteWorkout } = await import('@/tracker/services/workoutDelete');
    expect((await deleteWorkout(id)).deleted).toBe(true);
    await soon(() => expect(waiting()).toEqual([`drop ${id}`]));
  });

  it('an edit of an older workout is never a new post, and sample data makes none', async () => {
    const first = await finished();
    await soon(() => expect(waiting()).toHaveLength(1));
    const second = await finished();
    await soon(() => expect(waiting()).toHaveLength(2));
    const { feedSync } = await import('@/shop/feed/feedSync');
    feed.setState({ outbox: [] });
    await feedSync.workoutSaved(first);
    expect(waiting()).toEqual([`edit ${first}`]);
    await db.runAsync("UPDATE workout_sessions SET source = 'seed' WHERE id = ?", [second]);
    feed.setState({ outbox: [] });
    await feedSync.workoutSaved(second);
    await feedSync.workoutSaved('gone');
    expect(waiting()).toEqual([]);
  });
});

describe('what is no event', { timeout: 60_000 }, () => {
  it('a failed save gives none; the second try gives one', async () => {
    const { ex, set } = await open();
    aw.getState().toggleDone(ex, set);
    const real = db.runAsync.bind(db);
    const broken = vi.spyOn(db, 'runAsync').mockImplementation(async (sql: string, ...p: unknown[]) => {
      if (/INSERT INTO workout_sessions/.test(sql)) throw new Error('disk I/O error');
      return real(sql, ...p);
    });
    await expect(aw.getState().finish(null)).rejects.toThrow('disk I/O error');
    await settle();
    expect(waiting()).toEqual([]);
    broken.mockRestore();
    const id = await aw.getState().finish(null);
    await soon(() => expect(waiting()).toEqual([`put ${id}`]));
  });

  it('an import gives none', async () => {
    const hevy = await import('@/tracker/services/hevyImport');
    await hevy.runImport(hevy.parseHevyBase64(toB64(hevyCsv(edgeRows()))), { mode: 'merge' });
    expect(db.count('workout_sessions')).toBeGreaterThan(0);
    await settle(200);
    expect(waiting()).toEqual([]);
  });

  it('a workout of today that comes back from the cloud copy gives none', async () => {
    const id = await finished();
    await soon(() => expect(waiting()).toEqual([`put ${id}`]));
    const { readLocalItems, applyExclusive } = await import('@/cloud/copyLocal');
    const { planBringBack } = await import('@/cloud/copyPlan');
    const copy = (await readLocalItems()).map((x) => ({ kind: x.kind, id: x.id, v: 1, data: x.data, editedAt: Date.now() }));
    await (await import('@/db/repos/workoutRepo')).deleteSession(id);
    expect(db.count('workout_sessions')).toBe(0);
    await settle(400);
    feed.setState({ outbox: [] });
    await applyExclusive(planBringBack(copy, await readLocalItems(), [], [], (d) => d, Date.now()));
    expect(db.all<{ id: string }>('SELECT id FROM workout_sessions')).toEqual([{ id }]);
    await settle(400);
    expect(waiting()).toEqual([]);
  });

  it('an imported workout never goes, also not after an edit, and not after its day was moved; one of the app still goes', async () => {
    const hevy = await import('@/tracker/services/hevyImport');
    const d = new Date(Date.now() - 2 * DAY);
    const day = `${d.getDate()} ${d.toLocaleString('en-US', { month: 'short' })} ${d.getFullYear()}`;
    const rows = edgeRows().slice(1, 2).map((r) => ({ ...r, start: `${day}, 18:00`, end: `${day}, 19:00` }));
    await hevy.runImport(hevy.parseHevyBase64(toB64(hevyCsv(rows))), { mode: 'merge' });
    const [{ id }] = db.all<{ id: string }>('SELECT id FROM workout_sessions', []);
    expect(db.count('workout_sessions')).toBe(1);
    const { getSessionDetail } = await import('@/db/repos/workoutRepo');
    const edit = async (move: boolean) => {
      await aw.getState().startEditingSession((await getSessionDetail(id))!);
      const card = aw.getState().exercises[0];
      aw.getState().updateSet(card.key, card.sets[0].key, { reps: move ? 7 : 6 });
      if (move) aw.getState().setEditDate(new Date(Date.now() - DAY).toISOString().slice(0, 10));
      expect(await aw.getState().saveEdits()).toBe(id);
      await settle(400);
    };
    await edit(false);
    expect(waiting()).toEqual([]);
    await edit(true);
    // Also a start that is no whole second any more: the first one counts.
    await db.runAsync('UPDATE workout_sessions SET started_at = started_at + 1 WHERE id = ?', [id]);
    const { feedSync } = await import('@/shop/feed/feedSync');
    await feedSync.workoutSaved(id);
    expect(waiting()).toEqual([]);

    const own = await finished();
    await soon(() => expect(waiting()).toEqual([`put ${own}`]));
    await aw.getState().startEditingSession((await getSessionDetail(own))!);
    const card = aw.getState().exercises[0];
    aw.getState().updateSet(card.key, card.sets[0].key, { reps: 9 });
    feed.setState({ outbox: [] });
    await aw.getState().saveEdits();
    await soon(() => expect(waiting()).toEqual([`put ${own}`]));
  });
});

describe('never in the way', { timeout: 60_000 }, () => {
  it('a feed that never answers: the next workouts save as always', async () => {
    h.now.silent = true;
    await finished();
    await soon(() => expect(h.now.calls.length).toBeGreaterThan(0));
    const id = await Promise.race([finished(), settle(5000).then(() => 'slow')]);
    expect(id).not.toBe('slow');
    await soon(() => expect(waiting()).toContain(`put ${id}`));
  });

  it('the start and each return send what waits; the terms check does it once more when it lets go', async () => {
    const terms = await import('@/shop/termsReask');
    terms.setTermsPaused(true);
    const id = await finished();
    await soon(() => expect(waiting()).toEqual([`put ${id}`]));
    const { startPhoneSync } = await import('@/tracker/phone/phoneSync');
    startPhoneSync();
    await settle(2500);
    expect(sent()).toEqual([]);
    terms.setTermsPaused(false);
    h.now.active.forEach((cb) => cb('active'));
    await inTwoSeconds();
    expect(sent()).toEqual([`put ${id}`]);
  });

  it('the yes on the sheet of the new terms sends what waits, with no other step', async () => {
    const terms = await import('@/shop/termsReask');
    terms.setTermsPaused(true);
    const id = await finished();
    await soon(() => expect(waiting()).toEqual([`put ${id}`]));
    await settle(2500);
    expect(sent()).toEqual([]);
    const { agreeFromReask } = await import('@/shop/termsTickRun');
    expect(await agreeFromReask(null)).toBe(true);
    await inTwoSeconds();
    expect(sent()).toEqual([`put ${id}`]);
  });
});
