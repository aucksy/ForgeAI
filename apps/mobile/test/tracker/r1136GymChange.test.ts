/**
 * R-1136: a workout plan, a diet plan or measurements that the gym changed show at once: the pop-up (tapped, or arrived
 * with the app open) makes the page behind it read the gym again, also inside the 10 minutes. The rules are in
 * openspec/changes/alerts-and-changes-in-time (specs/gym-changes-in-time). No server, no real notifications.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = vi.hoisted(() => new Map<string, string>());
const store = vi.hoisted(() => ({
  getItem: async (k: string) => mem.get(k) ?? null,
  setItem: async (k: string, v: string) => void mem.set(k, v),
  removeItem: async (k: string) => void mem.delete(k),
}));
// vitest aliases react-native and async-storage to ONE stub file: this one stand-in carries both.
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: store,
  Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
}));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => false }));
// No account on this phone (gymJob.ts asks whose answer it is).
vi.mock('@/db', () => ({ initDb: async () => undefined, getMeta: async () => null }));
vi.mock('@forgeai/theme', async (orig) => ({ ...((await orig()) as object), hasFeature: () => true }));

/** The gym's answers: each ask takes the next one of its list, or the standing one. A function decides when it lands. */
const gym = vi.hoisted(() => ({
  asks: { plans: 0, measures: 0, diets: 0 },
  next: { plans: [] as unknown[], measures: [] as unknown[], diets: [] as unknown[] },
  now: { plans: null as unknown, measures: null as unknown, diets: null as unknown },
}));
vi.mock('@/shop/gymApi', () => {
  const ask = (k: 'plans' | 'measures' | 'diets') => async (): Promise<unknown> => {
    gym.asks[k] += 1;
    const a = gym.next[k].length > 0 ? gym.next[k].shift() : gym.now[k];
    return typeof a === 'function' ? await (a as () => Promise<unknown>)() : a;
  };
  return { apiGymPlans: ask('plans'), apiGymMeasures: ask('measures'), apiGymDiets: ask('diets') };
});
/** The folders on the phone (test/db/r1136GymPlansReal.test.ts proves the saving with a real database). */
interface TestFolder {
  id: string;
  name: string;
  settings: { fromGym?: { gymId: string; planId: string; version: number; gymName: string; byName: string | null; gone?: boolean } };
  routines: unknown[];
}
const phone = vi.hoisted(() => ({ folders: [] as unknown[], saves: [] as string[], failSave: false }));
vi.mock('@/tracker/db/folderRepo', () => ({
  listFolders: async () => phone.folders.map((f) => JSON.parse(JSON.stringify(f)) as unknown),
  rememberPlanName: async () => undefined,
  setFolderSettings: async (id: string, settings: unknown) => {
    for (const f of phone.folders as { id: string; settings: unknown }[]) if (f.id === id) f.settings = settings;
  },
}));
vi.mock('@/tracker/services/plansService', () => ({ resolveSharedRoutines: async (f: { routines: unknown[] }) => ({ routines: f.routines, created: 0 }) }));
vi.mock('@/tracker/services/routineMerge', () => ({
  saveImportedFolder: async (before: { id: string } | null, name: string, routines: unknown[], settings: object) => {
    if (phone.failSave) throw new Error('disk full');
    const id = before?.id ?? `f${phone.saves.length + 1}`;
    phone.saves.push(name);
    phone.folders = [...(phone.folders as { id: string }[]).filter((f) => f.id !== id), { id, name, settings, routines }];
    return { id, keptEdits: [] };
  },
}));
vi.mock('@/tracker/services/trainerVideos', () => ({ forgetTrainerVideos: async () => undefined, saveTrainerVideos: async () => undefined }));
vi.mock('@/tracker/services/workoutFolders', () => ({ forgetWorkoutFolders: () => undefined }));

import { STORAGE_LEFT_OUT } from '@/backup/backupCoverage';
import { alertTapPath } from '@/lib/alertRoute';
import { DIET_VIEW_START, dietRound, type DietView } from '@/shop/dietRound';
import { freshNumber, gymSaidChanged, planTapGym, resetGymFreshForTests, useGymFresh } from '@/shop/gymFresh';
import { gymPlanFromRow, type GymPlan } from '@/shop/gymPlans';
import { useGymShop } from '@/shop/gymStore';
import type { GymLink } from '@/shop/types';
import { onPushArrived, setNoticeAppInFrontForTest } from '@/shop/noticeAlertsRun';
import { GYM_DIETS_KEY, GYM_MEASURES_KEY, readGymDiets, resetGymBodySyncForTests, syncGymDiets, syncGymMeasures } from '@/tracker/services/gymBodySync';
import { GYM_PLANS_KNOWN_KEY, resetGymPlansSyncForTests, retireGymFolders, setGymPlansAnswerForQa, syncGymPlans } from '@/tracker/services/gymPlansSync';
import { applyQaGymNote } from '@/tracker/services/qaGymNote';

const SRC = join(__dirname, '..', '..', 'src');
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8').replace(/\r\n/g, '\n');
const planPush = (gymId = 'g1') => ({ kind: 'gym-message', route: '/workout', push: 'workout_plan', gymId });


const MIN = 60 * 1000;
const T0 = Date.UTC(2026, 11, 24, 6, 0);
const LINK = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: 'QA UAT Gym', joinCode: 'ABC123', name: 'Asha', brand: null } as unknown as GymLink;
const OFFLINE = { ok: false, error: { kind: 'offline', message: '' } };
const SERVER = { ok: false, error: { kind: 'other', message: '' } };
const ex = (name: string, sets = 3) => ({ name, logType: 'weight_reps', sets, repMin: 8, repMax: 8, primary: ['chest'] });
const planOf = (id: string, version: number, ...names: string[]): GymPlan =>
  gymPlanFromRow({ id, version, name: `Plan ${id}`, byName: 'Ravi', routines: [{ name: 'Push 1', dayType: 'push', exercises: names.map((n) => ex(n)) }] })!;
const plansAre = (plans: GymPlan[], gymId = 'g1') => ({ ok: true, data: { ok: true, gymId, gymName: 'QA UAT Gym', plans } });
const tapPlan = (gymId = 'g1'): void => gymSaidChanged(planPush(gymId), true);
const names = (): string[] => (phone.folders as TestFolder[]).map((f) => f.name).sort();
const deleteFolder = (planId: string): void => {
  phone.folders = (phone.folders as TestFolder[]).filter((f) => f.settings.fromGym?.planId !== planId);
};
/** An answer that lands when the test says so. */
const later = () => {
  let land: (v: unknown) => void = () => undefined;
  const wait = new Promise<unknown>((res) => (land = res));
  return { answer: (): Promise<unknown> => wait, land: (v: unknown) => land(v) };
};

beforeEach(() => {
  mem.clear();
  resetGymFreshForTests();
  resetGymPlansSyncForTests();
  resetGymBodySyncForTests();
  setNoticeAppInFrontForTest(true);
  gym.asks = { plans: 0, measures: 0, diets: 0 };
  gym.next = { plans: [], measures: [], diets: [] };
  gym.now = { plans: plansAre([]), measures: OFFLINE, diets: OFFLINE };
  phone.folders = [];
  phone.saves = [];
  phone.failSave = false;
  // R-1132: an answer is kept only while the phone is still in the gym that was asked.
  useGymShop.setState({ link: LINK });
});

describe('where the mark is set (D2)', () => {
  it('a pop-up that arrives with the app open raises the number, with no tap', async () => {
    await onPushArrived({ body: JSON.stringify(planPush()) });
    expect(freshNumber('workout_plan')).toBe(1);
    expect(planTapGym()).toBeNull();
    await onPushArrived({ push: 'diet_plan', route: '/shop/diet', gymId: 'g1' });
    await onPushArrived({ push: 'measurement', route: '/measures', gymId: 'g1' });
    expect(useGymFresh.getState()).toEqual({ workout_plan: 1, diet_plan: 1, measurement: 1 });
  });
  it('a tap sets the mark before the page opens, for every route', () => {
    const src = read('tracker/components/WorkoutPresenceHost.tsx');
    const body = src.slice(src.indexOf('const openWorkout = '));
    const mark = body.indexOf('gymSaidChanged(data, true);');
    expect(mark).toBeGreaterThan(0);
    expect(mark).toBeLessThan(body.indexOf('if ('));
  });
  it('"Time to train", an order and the MettleUp team\'s reply raise no number', async () => {
    for (const data of [{ route: '/workout' }, { route: '/shop/orders', push: 'order_ready', gymId: 'g1' }, { route: '/settings/feedback', push: 'help_reply' }]) {
      gymSaidChanged(data, true);
      await onPushArrived(data);
    }
    expect(useGymFresh.getState()).toEqual({ workout_plan: 0, diet_plan: 0, measurement: 0 });
    expect(planTapGym()).toBeNull();
  });
  it('and they open the same page as before', () => {
    const src = read('tracker/components/WorkoutPresenceHost.tsx');
    expect(src).toContain("if (route === '/workout') {\n        setTimeout(() => router.navigate('/workout'), 300);\n        return;");
    expect(src).toContain('const path = alertTapPath(route);\n        if (path) setTimeout(() => router.navigate(path as never), 400);');
    expect(alertTapPath('/shop/orders')).toBe('/shop/orders');
    expect(alertTapPath('/settings/feedback')).toBe('/settings/feedback');
  });
});

describe('the workout plans obey the mark (D3)', () => {
  it('asked 1 minute ago and no pop-up: the gym is not asked again', async () => {
    gym.now.plans = plansAre([planOf('a', 1, 'Bench Press')]);
    expect(await syncGymPlans(LINK, { now: T0 })).toBe(true);
    expect(await syncGymPlans(LINK, { now: T0 + MIN })).toBe(false);
    expect(gym.asks.plans).toBe(1);
  });
  it('asked 1 minute ago and a tap: one more ask, and the new plan is saved', async () => {
    gym.now.plans = plansAre([planOf('a', 1, 'Bench Press')]);
    await syncGymPlans(LINK, { now: T0 });
    gym.now.plans = plansAre([planOf('a', 2, 'Bench Press', 'Squat')]);
    tapPlan();
    expect(await syncGymPlans(LINK, { now: T0 + MIN })).toBe(true);
    expect(gym.asks.plans).toBe(2);
    expect((phone.folders as TestFolder[])[0].settings.fromGym?.version).toBe(2);
    // The mark is done: 5 more looks in the same minute ask nothing.
    for (let i = 0; i < 5; i++) await syncGymPlans(LINK, { now: T0 + MIN });
    expect(gym.asks.plans).toBe(2);
  });
  it('an arrival with no tap asks once more too', async () => {
    await syncGymPlans(LINK, { now: T0 });
    await onPushArrived(planPush());
    await syncGymPlans(LINK, { now: T0 + MIN });
    await syncGymPlans(LINK, { now: T0 + MIN });
    expect(gym.asks.plans).toBe(2);
  });
  it('no internet keeps the mark: the next look asks again and saves', async () => {
    await syncGymPlans(LINK, { now: T0 });
    tapPlan();
    gym.next.plans = [OFFLINE, { ok: false, error: { kind: 'timeout', message: '' } }];
    expect(await syncGymPlans(LINK, { now: T0 + MIN })).toBe(false);
    expect(await syncGymPlans(LINK, { now: T0 + MIN })).toBe(false);
    expect(planTapGym()).toBe('g1');
    gym.now.plans = plansAre([planOf('a', 2, 'Squat')]);
    expect(await syncGymPlans(LINK, { now: T0 + 2 * MIN })).toBe(true);
    expect([gym.asks.plans, planTapGym()]).toEqual([4, null]);
  });
  it('a server error, "see the desk" and an older server clear the mark (no hammering)', async () => {
    for (const answer of [SERVER, { ok: true, data: { ok: false, problem: 'NOT_ON_ROSTER', gymName: 'G' } }, { ok: false, missing: true }]) {
      resetGymPlansSyncForTests();
      gym.asks.plans = 0;
      gym.now.plans = answer;
      tapPlan();
      await syncGymPlans(LINK, { now: T0 });
      await syncGymPlans(LINK, { now: T0 + MIN });
      expect(gym.asks.plans).toBe(1);
    }
  });
  it('an answer that could not be saved keeps the mark', async () => {
    gym.now.plans = plansAre([planOf('a', 2, 'Squat')]);
    tapPlan();
    phone.failSave = true;
    expect(await syncGymPlans(LINK, { now: T0 })).toBe(false);
    phone.failSave = false;
    expect(await syncGymPlans(LINK, { now: T0 + MIN })).toBe(true);
    expect(names()).toEqual(['Plan a']);
  });
  it('a tap during a read: a second read follows, and the second caller hears true', async () => {
    const first = later();
    gym.next.plans = [first.answer];
    gym.now.plans = plansAre([planOf('a', 2, 'Squat')]);
    const one = syncGymPlans(LINK, { now: T0 });
    tapPlan();
    const two = syncGymPlans(LINK, { now: T0 });
    first.land(plansAre([]));
    expect(await one).toBe(false);
    expect(await two).toBe(true);
    expect([gym.asks.plans, names()]).toEqual([2, ['Plan a']]);
  });
  it('two looks at one read with no tap: one ask', async () => {
    const [a, b] = await Promise.all([syncGymPlans(LINK, { now: T0, force: true }), syncGymPlans(LINK, { now: T0, force: true })]);
    expect([a, b, gym.asks.plans]).toEqual([false, false, 1]);
  });
  it('in no gym: an old pop-up asks nothing', async () => {
    tapPlan();
    expect(await syncGymPlans(null, { now: T0 })).toBe(false);
    expect(gym.asks.plans).toBe(0);
  });
  it('the member leaves the gym while a tap waits for a read: the old gym is not asked again', async () => {
    const first = later();
    gym.next.plans = [first.answer];
    gym.now.plans = plansAre([planOf('a', 2, 'Squat')]);
    const one = syncGymPlans(LINK, { now: T0 });
    tapPlan();
    const two = syncGymPlans(LINK, { now: T0 });
    const left = retireGymFolders();
    first.land(plansAre([planOf('a', 1, 'Bench Press')]));
    await Promise.all([one, two, left]);
    expect(gym.asks.plans).toBe(1);
    expect((phone.folders as TestFolder[]).map((f) => f.settings.fromGym?.gone)).toEqual([true]);
  });
});

const day = (dateISO: string, waistCm: number) => ({ dateISO, byName: 'Ravi', values: { waist: waistCm } });
const measuresAre = (...days: unknown[]) => ({ ok: true, data: { ok: true, gymId: 'g1', gymName: 'QA UAT Gym', days } });
const dietsAre = (title: string) => ({ ok: true, data: { ok: true, gymId: 'g1', gymName: 'QA UAT Gym', plans: [{ id: 'd1', title, goal: null, kcal: null, proteinG: null, meals: [{ name: 'Lunch', time: null, items: ['Dal'] }], notes: null, byName: null, updatedAt: 0 }] } });
const kept = (key: string): string => mem.get(key) ?? '';

describe.each([
  { what: 'measurements', push: 'measurement', slot: 'measures' as const, key: GYM_MEASURES_KEY, sync: syncGymMeasures as (l: GymLink | null, o: object) => Promise<unknown>, older: measuresAre(day('2026-12-01', 81)), newer: measuresAre(day('2026-12-01', 81), day('2026-12-24', 79)), sign: '2026-12-24', first: '2026-12-01', quiet: false as unknown },
  { what: 'diet plans', push: 'diet_plan', slot: 'diets' as const, key: GYM_DIETS_KEY, sync: syncGymDiets as (l: GymLink | null, o: object) => Promise<unknown>, older: dietsAre('Old diet'), newer: dietsAre('New diet'), sign: 'New diet', first: 'Old diet', quiet: { kind: 'kept' } as unknown },
])('$what obey the mark (D3)', (c) => {
  const tapIt = (): void => gymSaidChanged({ push: c.push, route: '/x', gymId: 'g1' }, true);
  it('asked 1 minute ago: no ask; with a tap: one more ask, and the new copy is kept', async () => {
    gym.now[c.slot] = c.older;
    await c.sync(LINK, { now: T0 });
    gym.now[c.slot] = c.newer;
    await c.sync(LINK, { now: T0 + MIN });
    expect([gym.asks[c.slot], kept(c.key).includes(c.sign)]).toEqual([1, false]);
    tapIt();
    await c.sync(LINK, { now: T0 + MIN });
    await c.sync(LINK, { now: T0 + MIN });
    expect([gym.asks[c.slot], kept(c.key).includes(c.sign)]).toEqual([2, true]);
  });
  it('no internet keeps the mark and the kept copy; a server error clears the mark', async () => {
    gym.now[c.slot] = c.older;
    await c.sync(LINK, { now: T0 });
    tapIt();
    gym.now[c.slot] = OFFLINE;
    await c.sync(LINK, { now: T0 + MIN });
    expect(kept(c.key)).toContain(c.first);
    gym.now[c.slot] = SERVER;
    await c.sync(LINK, { now: T0 + 2 * MIN });
    await c.sync(LINK, { now: T0 + 3 * MIN });
    expect(gym.asks[c.slot]).toBe(3);
    expect(kept(c.key)).toContain(c.first);
  });
  it('the older answer comes last: the newer copy stays', async () => {
    const slow = later();
    gym.next[c.slot] = [slow.answer, c.newer];
    const one = c.sync(LINK, { now: T0 });
    tapIt();
    await c.sync(LINK, { now: T0 });
    slow.land(c.older);
    expect(await one).toEqual(c.quiet);
    expect([kept(c.key).includes(c.sign), gym.asks[c.slot]]).toEqual([true, 2]);
  });
  it('an older answer does not clear the mark of a newer read that found no internet', async () => {
    const slow = later();
    gym.next[c.slot] = [slow.answer, OFFLINE];
    tapIt();
    const one = c.sync(LINK, { now: T0 });
    await c.sync(LINK, { now: T0 });
    slow.land(c.older);
    await one;
    gym.now[c.slot] = c.newer;
    await c.sync(LINK, { now: T0 + MIN });
    expect([kept(c.key).includes(c.sign), gym.asks[c.slot]]).toEqual([true, 3]);
  });
  it.each([['no internet', OFFLINE], ['a server error', SERVER]])('a newer read that ends with %s: the older good answer is kept', async (_what, bad) => {
    const slow = later();
    gym.next[c.slot] = [slow.answer, bad];
    const one = c.sync(LINK, { now: T0 });
    tapIt();
    await c.sync(LINK, { now: T0 });
    slow.land(c.older);
    await one;
    expect(kept(c.key)).toContain(c.first);
  });
  it('an older read that fails after a newer good one changes nothing, and the gym is not asked again at once', async () => {
    const slow = later();
    gym.next[c.slot] = [slow.answer, c.newer];
    const one = c.sync(LINK, { now: T0 });
    tapIt();
    await c.sync(LINK, { now: T0 });
    slow.land(OFFLINE);
    expect(await one).toEqual(c.quiet);
    await c.sync(LINK, { now: T0 + MIN });
    expect([kept(c.key).includes(c.sign), gym.asks[c.slot]]).toEqual([true, 2]);
  });
  it('in no gym: no ask', async () => {
    tapIt();
    expect(await c.sync(null, { now: T0 })).toEqual(c.quiet);
    expect(gym.asks[c.slot]).toBe(0);
  });
});

describe('the open page reads again (D4)', () => {
  /** The text from `from` up to and including the next `to`. */
  const part = (src: string, from: string, to: string): string => {
    const at = src.indexOf(from);
    expect(at).toBeGreaterThan(-1);
    return src.slice(at, src.indexOf(to, at) + to.length);
  };
  it('the Workout tab: a new number asks again, and so does the app coming to the front; the listener goes with the page', () => {
    const src = read('tracker/components/WorkoutRoutines.tsx');
    expect(src).toContain('const planNews = useGymFresh((s) => s.workout_plan);');
    const effect = part(src, 'const planNews = ', '[gymLink, planNews]');
    expect(effect).toContain('syncGymPlans(gymLink)');
    expect(effect).toContain("AppState.addEventListener('change', (st) => {\n        if (st === 'active') ask();");
    expect(effect).toContain('alive = false;\n        front.remove();');
  });
  it('the Body page: a new number asks again', () => {
    const src = read('app/measures/index.tsx');
    expect(src).toContain("const measureNews = useGymFresh((s) => s.measurement);");
    expect(part(src, 'const load = useCallback(', '[gymLink, readPhotos, measureNews]')).toContain('syncGymMeasures(gymLink)');
  });
  it('the Diet plan page: a new number asks again; one that came during a read makes one more round, never a loop off-line', () => {
    const src = read('shop/DietPlanScreen.tsx');
    expect(src).toContain('const dietNews = useGymFresh((s) => s.diet_plan);');
    expect(part(src, 'useFocusEffect(\n', '[refresh, dietNews]')).toContain('void refresh(false);');
    const refresh = part(src, 'const refresh = useCallback(', '[link],');
    expect(refresh).toContain("n = freshNumber('diet_plan');");
    expect(refresh).toContain("while (freshNumber('diet_plan') !== n)");
    // The mark itself stays without internet, so a page that asked for it would never stop.
    expect(src).not.toContain('freshWanted');
    // An error never leaves the pull spinner or the page busy.
    expect(refresh).toContain('} finally {\n        running.current = false;\n        setPulling(false);');
  });
});

describe('the Diet plan page while it asks the gym', () => {
  const PROBLEM = { ok: true, data: { ok: false, problem: 'NO_PHONE', gymName: 'QA UAT Gym' } };
  /** What the page shows: `now` is the view, `seen` every view it had. */
  const page = () => {
    const p = { now: DIET_VIEW_START, seen: [] as DietView[] };
    const round = (now = T0) =>
      dietRound({ read: () => readGymDiets(LINK), ask: () => syncGymDiets(LINK, { now }), show: (next) => p.seen.push((p.now = next(p.now))) });
    return Object.assign(p, { round });
  };
  const titles = (v: DietView) => v.copy?.plans.map((x) => x.title) ?? v.copy;

  it('nothing kept: "Loading" stays until the gym answers, then the plan shows', async () => {
    const slow = later();
    gym.next.diets = [slow.answer];
    const p = page();
    const one = p.round();
    await new Promise((r) => setTimeout(r, 20));
    expect(p.now.copy).toBeUndefined();
    slow.land(dietsAre('New diet'));
    await one;
    expect(p.seen.map(titles)).toEqual([['New diet']]);
  });
  it('a kept copy shows at once, and stays with no internet', async () => {
    gym.now.diets = dietsAre('Old diet');
    await syncGymDiets(LINK, { now: T0 - 20 * MIN });
    gym.now.diets = OFFLINE;
    const p = page();
    await p.round();
    expect([p.seen.map(titles), p.now.failed]).toEqual([[['Old diet'], ['Old diet']], false]);
  });
  it.each([['no internet', OFFLINE], ['a server error', SERVER]])('nothing kept and %s: "Couldn\'t load", never "No diet plan yet" and never an endless "Loading"', async (_what, answer) => {
    gym.now.diets = answer;
    const p = page();
    await p.round();
    expect(p.now).toEqual({ copy: null, problem: null, failed: true });
    // The page opened again 1 minute later, too soon to ask a server that failed.
    const q = page();
    await q.round(T0 + MIN);
    expect([q.now.copy, q.now.failed]).toEqual([null, true]);
    // Then the gym answers that there is none.
    gym.now.diets = { ok: true, data: { ok: true, gymId: 'g1', gymName: 'QA UAT Gym', plans: [] } };
    await q.round(T0 + 20 * MIN);
    expect([titles(q.now), q.now.failed]).toEqual([[], false]);
  });
  it('nothing kept and "see the desk": that line shows, no "Loading"', async () => {
    gym.now.diets = PROBLEM;
    const p = page();
    await p.round();
    expect(p.now).toEqual({ copy: null, problem: 'NO_PHONE', failed: false });
  });
  it('an older server with no diet plans: "No diet plan yet"', async () => {
    gym.now.diets = { ok: false, missing: true };
    const p = page();
    await p.round();
    expect(p.now).toEqual({ copy: null, problem: null, failed: false });
  });
  it('the page uses this round and has a line for each end', () => {
    const src = read('shop/DietPlanScreen.tsx');
    expect(src).toContain('await dietRound({ read: () => readGymDiets(link), ask: () => syncGymDiets(link, { force: now }), show: setView });');
    expect(src).toMatch(/copy === undefined \? \([\s\S]*Loading…[\s\S]*problem \? \([\s\S]*failed \? \(\s*<LoadError what="your diet plan"[\s\S]*No diet plan yet/);
  });
});

describe('a deleted plan that the gym changed (D5)', () => {
  const V1 = planOf('a', 1, 'Bench Press');
  const V2 = planOf('a', 2, 'Bench Press', 'Squat');
  const V3 = planOf('a', 3, 'Bench Press', 'Squat', 'Barbell Row');
  const printKept = (): string | undefined => (JSON.parse(kept(GYM_PLANS_KNOWN_KEY) || '[]') as string[]).find((k) => k.startsWith('g1:a#'));
  const look = (at: number): Promise<boolean> => syncGymPlans(LINK, { now: T0 + at * 20 * MIN });

  it('deleted, then changed: it stays away with no tap, and comes back with the tap', async () => {
    gym.now.plans = plansAre([V1]);
    await look(0);
    deleteFolder('a');
    gym.now.plans = plansAre([V2]);
    await onPushArrived(planPush());
    expect(await look(1)).toBe(false);
    expect(names()).toEqual([]);
    tapPlan();
    expect(await look(1)).toBe(true);
    expect(names()).toEqual(['Plan a']);
    // Deleted once more and tapped again: the same version stays away.
    deleteFolder('a');
    tapPlan();
    expect(await look(2)).toBe(false);
    expect(names()).toEqual([]);
  });
  it('the print stays the one it was deleted with, however often the gym is read with no tap', async () => {
    gym.now.plans = plansAre([V1]);
    await look(0);
    const was = printKept();
    expect(was).toBeTruthy();
    deleteFolder('a');
    gym.now.plans = plansAre([V2]);
    await look(1);
    await look(2);
    expect(printKept()).toBe(was);
  });
  it('deleted before this app version: a read keeps its print, a tap brings nothing, the next change with a tap does', async () => {
    mem.set(GYM_PLANS_KNOWN_KEY, JSON.stringify(['g1:a']));
    gym.now.plans = plansAre([V2]);
    tapPlan();
    expect(await look(0)).toBe(false);
    expect([names(), printKept() !== undefined]).toEqual([[], true]);
    gym.now.plans = plansAre([V3]);
    tapPlan();
    expect(await look(1)).toBe(true);
    expect(names()).toEqual(['Plan a']);
  });
  it('a phone that has the plan from an older app version gets its print at the first read', async () => {
    phone.folders = [{ id: 'f1', name: 'Plan a', settings: { fromGym: { gymId: 'g1', planId: 'a', version: 1, gymName: 'G', byName: null } }, routines: [] }];
    gym.now.plans = plansAre([V1]);
    await look(0);
    deleteFolder('a');
    gym.now.plans = plansAre([V2]);
    tapPlan();
    expect(await look(1)).toBe(true);
  });
  it("a tap on another gym's old pop-up: one ask, nothing comes back, with the app open and after a cold start", async () => {
    gym.now.plans = plansAre([V1]);
    await look(0);
    deleteFolder('a');
    gym.now.plans = plansAre([V2]);
    tapPlan('g-old');
    expect(await look(0)).toBe(false);
    expect([gym.asks.plans, names()]).toEqual([2, []]);
    // Cold start: the tap is there before the first read of the app.
    resetGymPlansSyncForTests();
    resetGymFreshForTests();
    tapPlan('g-old');
    expect(await look(1)).toBe(false);
    expect([gym.asks.plans, names()]).toEqual([3, []]);
    // A pop-up that names no gym counts.
    resetGymPlansSyncForTests();
    tapPlan('');
    expect(await look(2)).toBe(true);
  });
  it('off-line at the tap: the deleted plan comes back at the next look with internet', async () => {
    gym.now.plans = plansAre([V1]);
    await look(0);
    deleteFolder('a');
    tapPlan();
    gym.now.plans = OFFLINE;
    expect(await look(0)).toBe(false);
    gym.now.plans = plansAre([V2]);
    expect(await look(0)).toBe(true);
    expect(names()).toEqual(['Plan a']);
  });
  it('a new phone (today): the deleted plan shows again there, and stays away once deleted there', async () => {
    gym.now.plans = plansAre([V1]);
    await look(0);
    deleteFolder('a');
    await look(1);
    expect(names()).toEqual([]);
    // Why it is so today: the note of what was deleted is not in a backup, so a restored phone does not have it either.
    expect(Object.keys(STORAGE_LEFT_OUT)).toContain(GYM_PLANS_KNOWN_KEY);
    // The new phone: nothing kept, no folder, the app starts there for the first time.
    mem.clear();
    phone.folders = [];
    resetGymPlansSyncForTests();
    resetGymFreshForTests();
    expect(await look(2)).toBe(true);
    expect(names()).toEqual(['Plan a']);
    // Deleted there too: no look brings it back, also after the app was closed.
    deleteFolder('a');
    expect(await look(3)).toBe(false);
    resetGymPlansSyncForTests();
    expect(await look(4)).toBe(false);
    expect(names()).toEqual([]);
  });
});

describe('the page for the phone tests, mettleup://qa-gym-note?step=<n> (D14)', () => {
  const QA = { qaStandIns: ['gymNote'] };
  const STORE = { qaStandIns: ['gymTalk'] };
  const labels = (): string[] =>
    (phone.folders as TestFolder[]).map((f) => `${f.name}: ${(f.routines as { exercises: { name: string }[] }[])[0].exercises.map((e) => e.name).join(', ')}`).sort();
  beforeEach(() => useGymShop.setState({ link: LINK }));

  it('a build without the stand-in: the real gym is asked, no number goes up, and the page only goes back', async () => {
    gym.now.plans = plansAre([planOf('a', 1, 'Bench Press')]);
    expect(setGymPlansAnswerForQa({ ok: true, gymId: 'g1', gymName: 'QA UAT Gym', plans: [planOf('fake', 9, 'Squat')] }, STORE)).toBe(false);
    for (const extra of [STORE, {}, undefined, null]) for (const step of ['1', '2', '3', '4']) expect(applyQaGymNote(step, extra)).toBe('back');
    expect(useGymFresh.getState()).toEqual({ workout_plan: 0, diet_plan: 0, measurement: 0 });
    await syncGymPlans(LINK, { now: T0 });
    expect(gym.asks.plans).toBe(1);
    expect(names()).toEqual(['Plan a']);
  });

  it('step 1 and step 4 raise the number with no tap; step 1, a delete, step 4 and the tap are the 4 answers of the flow', async () => {
    expect(applyQaGymNote('1', QA)).toBe('back');
    expect(freshNumber('workout_plan')).toBe(1);
    expect(planTapGym()).toBeNull();
    await syncGymPlans(LINK, { now: T0 });
    expect(labels()).toEqual(['QA Plan: Barbell Bench Press']);

    // Step 2 on Android only posts the pop-up: the member's tap makes the page read again.
    expect(applyQaGymNote('2', QA)).toBe('back');
    expect(freshNumber('workout_plan')).toBe(1);
    tapPlan();
    await syncGymPlans(LINK, { now: T0 + MIN });
    expect(labels()).toEqual(['QA Plan: Barbell Bench Press, Barbell Squat']);

    phone.folders = [];
    expect(applyQaGymNote('4', QA)).toBe('back');
    expect(freshNumber('workout_plan')).toBe(3);
    expect(planTapGym()).toBeNull();
    await syncGymPlans(LINK, { now: T0 + 2 * MIN });
    expect(labels()).toEqual(['QA Extra: Barbell Squat']);
    tapPlan();
    await syncGymPlans(LINK, { now: T0 + 3 * MIN });
    expect(labels()).toEqual(['QA Extra: Barbell Squat', 'QA Plan: Barbell Bench Press, Barbell Squat, Barbell Row']);
    expect(gym.asks.plans).toBe(0);
  });

  it('an unknown step, or a phone in no gym, changes nothing', () => {
    expect(applyQaGymNote('9', QA)).toBe('back');
    expect(applyQaGymNote(undefined, QA)).toBe('back');
    useGymShop.setState({ link: null });
    expect(applyQaGymNote('1', QA)).toBe('back');
    expect(freshNumber('workout_plan')).toBe(0);
  });

  it('the page hands in the build\'s own list, goes back, and opens the Workout tab only when it is told to', () => {
    const src = read('app/qa-gym-note.tsx');
    expect(src).toContain('const go = applyQaGymNote(one, Constants.expoConfig?.extra);');
    expect(src).toContain('if (router.canGoBack()) router.back();');
    expect(src).toMatch(/if \(go === 'workout'\) setTimeout\(\(\) => router\.navigate\('\/workout'\), 300\);/);
    const app = JSON.parse(readFileSync(join(SRC, '..', 'app.json'), 'utf8')) as { expo: { extra?: { qaStandIns?: unknown } } };
    expect(app.expo.extra?.qaStandIns).toBeUndefined();
  });

  it('both test builds carry the stand-in', () => {
    for (const f of ['qa-device.yml', 'ios.yml']) {
      const yml = readFileSync(join(SRC, '..', '..', '..', '.github', 'workflows', f), 'utf8');
      expect(/\['qaStandIns'\] = \[([^\]]*)\]/.exec(yml)?.[1], f).toContain("'gymNote'");
    }
  });
});
