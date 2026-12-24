import { describe, expect, it } from 'vitest';

import { fromGymLine, gymPlanFromRow, gymPlansFromRow, keptLine } from '@/shop/gymPlans';
import { parseFolderSettings } from '@/tracker/db/folderRepo';
import { gymPlanKey, gymSyncSteps, leftGymSteps, planPrint, printOf, WOD_PLAN_ID, withPrint } from '@/tracker/lib/gymPlanSteps';
import { MAX_ROUTINE_SETS } from '@/tracker/plans/routineSets';

const ex = { name: 'Bench Press', catalogKey: 'bench_press', logType: 'weight_reps', sets: 3, repMin: 6, repMax: 10, primary: ['chest'] };
const row = (over: Record<string, unknown> = {}) => ({ id: 'wp-1', version: 7, name: 'Asha strength', note: 'Knee: no deep squats', byName: 'Ravi', routines: [{ name: 'Push', dayType: 'push', exercises: [ex] }], ...over });

describe('gym workout plans (OWNER-INBOX #6): reading the answer', () => {
  it('reads a plan through the routine-file reader', () => {
    const p = gymPlanFromRow(row())!;
    expect(p).toMatchObject({ id: 'wp-1', version: 7, name: 'Asha strength', note: 'Knee: no deep squats', byName: 'Ravi' });
    expect(p.file.folder).toBe('Asha strength');
    expect(p.file.routines[0].exercises[0]).toMatchObject({ name: 'Bench Press', catalogKey: 'bench_press', sets: 3, repMin: 6, repMax: 10 });
  });
  it("OWNER-INBOX #19: the trainer's start weights and each exercise's own kind arrive", () => {
    const start = Array.from({ length: 3 }, () => ({ type: 'normal', reps: 8, weightKg: 20 }));
    const pull = { name: 'Pull-Up', catalogKey: 'pull_up', logType: 'reps', sets: 3, repMin: 6, repMax: 10, primary: ['lats'] };
    const p = gymPlanFromRow(row({ routines: [{ name: 'Push', dayType: 'push', exercises: [{ ...ex, setList: start }, pull] }] }))!;
    const [bench, pu] = p.file.routines[0].exercises;
    expect(bench.sets).toBe(3);
    expect(bench.setList?.map((s) => [s.weightKg, s.reps])).toEqual([[20, 8], [20, 8], [20, 8]]);
    expect(pu).toMatchObject({ logType: 'reps', sets: 3 });
    expect(pu.setList).toBeUndefined();
  });
  it('cleans numbers the way a shared file is cleaned', () => {
    const p = gymPlanFromRow(row({ routines: [{ name: 'Push', dayType: 'push', exercises: [{ ...ex, sets: 999, repMin: -4 }] }] }))!;
    const e = p.file.routines[0].exercises[0];
    expect(e.sets).toBe(MAX_ROUTINE_SETS);
    expect(e.repMin).toBeGreaterThanOrEqual(1);
  });
  it('skips what it cannot read, never breaks the list', () => {
    expect(gymPlanFromRow(row({ id: '' }))).toBeNull();
    expect(gymPlanFromRow(row({ routines: [] }))).toBeNull();
    expect(gymPlanFromRow(row({ version: 'x' }))).toBeNull();
    const a = gymPlansFromRow({ ok: true, gymId: 'g1', gymName: 'G', plans: [row(), row({ id: '' }), 'junk'] });
    expect(a).toMatchObject({ ok: true, gymId: 'g1' });
    if (a?.ok) expect(a.plans.map((p) => p.id)).toEqual(['wp-1']);
  });
  it('reads the "see the desk" answers, and refuses others', () => {
    for (const problem of ['NO_PHONE', 'NOT_ON_ROSTER', 'GYM_NOT_ONLINE', 'NAME_MISMATCH', 'SHARED_NUMBER']) {
      expect(gymPlansFromRow({ error: problem, gymName: 'G' })).toEqual({ ok: false, problem, gymName: 'G' });
    }
    expect(gymPlansFromRow({ ok: true, plans: [] })).toBeNull();
    expect(gymPlansFromRow(null)).toBeNull();
  });
  it('the line under the folder', () => {
    expect(fromGymLine({ gymName: "RAM'S FITNESS", byName: 'Ravi' })).toBe("From RAM'S FITNESS · Ravi");
    expect(fromGymLine({ gymName: 'G', byName: null })).toBe('From G');
    expect(fromGymLine({ gymName: 'G', byName: 'Ravi', gone: true })).toBe('No longer sent by G');
  });
});

describe("R-1136: the line about the member's own changes", () => {
  it('one, two, and three or more routines', () => {
    const all = [{ id: 'a', name: 'Push 1' }, { id: 'b', name: 'Legs' }, { id: 'c', name: 'Pull 1' }];
    expect(keptLine(['a'], all)).toBe('Your own changes in Push 1 are kept.');
    expect(keptLine(['b', 'a'], all)).toBe('Your own changes in Push 1 and Legs are kept.');
    expect(keptLine(['a', 'b', 'c'], all)).toBe('Your own changes in 3 routines are kept.');
  });
  it('no line: nothing kept, the routines are gone, or an older test version kept names and not ids', () => {
    const all = [{ id: 'a', name: 'Push 1' }];
    for (const none of [undefined, [], ['gone'], ['Push 1']]) expect(keptLine(none, all)).toBeNull();
    expect(keptLine(['gone', 'a'], all)).toBe('Your own changes in Push 1 are kept.');
  });
  it('the kept routines read back from the settings; a broken list is none', () => {
    const read = (keptIn: unknown) => parseFolderSettings(JSON.stringify({ fromGym: { gymId: 'g1', planId: 'p1', version: 2, gymName: 'G', byName: null, keptIn } })).fromGym!;
    expect(read(['Push 1', '', 7, 'Legs']).keptIn).toEqual(['Push 1', 'Legs']);
    expect(read(Array.from({ length: 30 }, (_, i) => `R${i}`)).keptIn).toHaveLength(20);
    for (const broken of [undefined, null, 'Push 1', {}, [], [''], [4]]) expect('keptIn' in read(broken)).toBe(false);
  });
});

describe('gym workout plans: what to save', () => {
  const plan = gymPlanFromRow(row())!;
  const folder = (planId: string, version: number, extra: Record<string, unknown> = {}, gymId = 'g1') => ({
    id: `f-${planId}`, name: 'Mine', settings: { fromGym: { gymId, planId, version, gymName: 'G', byName: null, ...extra } },
  });
  it('a new plan: a new folder', () => {
    expect(gymSyncSteps('g1', [plan], [])).toEqual([{ kind: 'save', plan, before: null }]);
  });
  it('unchanged: nothing; a new version: update its folder', () => {
    expect(gymSyncSteps('g1', [plan], [folder('wp-1', 7)])).toEqual([]);
    const f = folder('wp-1', 6);
    expect(gymSyncSteps('g1', [plan], [f])).toEqual([{ kind: 'save', plan, before: f }]);
  });
  it('no longer sent: relabel once, never delete; sent again: back', () => {
    const f = folder('wp-old', 3);
    expect(gymSyncSteps('g1', [], [f])).toEqual([{ kind: 'gone', folder: f, from: f.settings.fromGym }]);
    expect(gymSyncSteps('g1', [], [folder('wp-old', 3, { gone: true })])).toEqual([]);
    expect(gymSyncSteps('g1', [plan], [folder('wp-1', 7, { gone: true })])[0]).toMatchObject({ kind: 'save' });
  });
  it("release review: another gym's folders are relabelled (no more updates); the member's own never touched", () => {
    const other = folder('wp-1', 1, {}, 'g2');
    const own = { id: 'f-own', name: 'Mine', settings: {} };
    expect(gymSyncSteps('g1', [], [other, own]).map((s) => [s.kind, s.kind === 'gone' ? s.folder.id : ''])).toEqual([['gone', other.id]]);
    expect(leftGymSteps([other, own], null).map((s) => s.kind)).toEqual(['gone']);
    const relabelled = folder('wp-1', 1, { gone: true }, 'g2');
    expect(gymSyncSteps('g1', [], [relabelled, own])).toEqual([]);
  });
  it('release review: a plan whose folder the member deleted never comes back', () => {
    const plan = gymPlanFromRow(row())!;
    expect(gymSyncSteps('g1', [plan], [], new Set([gymPlanKey('g1', 'wp-1')]))).toEqual([]);
    expect(gymSyncSteps('g1', [plan], [], new Set([gymPlanKey('g2', 'wp-1')])).map((s) => s.kind)).toEqual(['save']);
  });
});

describe('R-1136: a deleted plan that the gym changed comes back after a tap, at most one, never one that did not change', () => {
  const planOf = (id: string, version: number, ...names: string[]) => gymPlanFromRow(row({ id, version, routines: [{ name: 'Push', dayType: 'push', exercises: names.map((name) => ({ ...ex, name })) }] }))!;
  const folderOf = (planId: string, version: number) => ({ id: `f-${planId}`, name: planId, settings: { fromGym: { gymId: 'g1', planId, version, gymName: 'G', byName: null } } });
  const key = (id: string): string => gymPlanKey('g1', id);
  /** The known list of a phone: these plans, each with the print it was deleted with (null: before this app version). */
  const known = (...of: [string, ReturnType<typeof planOf> | null][]): Set<string> => {
    let k = new Set(of.map(([id]) => key(id)));
    for (const [id, was] of of) if (was) k = withPrint(k, key(id), planPrint(was));
    return k;
  };
  const saved = (steps: ReturnType<typeof gymSyncSteps>): (string | null)[][] => steps.map((s) => (s.kind === 'save' ? [s.plan.id, s.before?.id ?? null] : [s.kind, null]));
  const A2 = planOf('a', 2, 'Bench Press');
  const A5 = planOf('a', 5, 'Bench Press', 'Squat');

  it('(a) deleted, new routines, the highest version, tapped: one new folder', () => {
    expect(gymSyncSteps('g1', [A5, planOf('b', 3, 'Row')], [folderOf('b', 3)], known(['a', A2], ['b', null]), true)).toEqual([{ kind: 'save', plan: A5, before: null }]);
  });
  it('(b) the same with no tap: it stays away', () => {
    expect(gymSyncSteps('g1', [A5], [], known(['a', A2]), false)).toEqual([]);
    expect(gymSyncSteps('g1', [A5], [], known(['a', A2]))).toEqual([]);
  });
  it('(c) the same routines with a higher version (given to one more member), tapped: it stays away', () => {
    expect(gymSyncSteps('g1', [planOf('a', 9, 'Bench Press')], [], known(['a', A2]), true)).toEqual([]);
  });
  it('(d) A deleted and changed, then B changed, tapped: only B', () => {
    expect(saved(gymSyncSteps('g1', [A5, planOf('b', 6, 'Row')], [folderOf('b', 3)], known(['a', A2], ['b', null]), true))).toEqual([['b', 'f-b']]);
  });
  it('(e) two plans deleted before this app version, B changed, tapped: only B', () => {
    expect(saved(gymSyncSteps('g1', [A5, planOf('c', 4, 'Curl'), planOf('b', 6, 'Row')], [folderOf('b', 3)], known(['a', null], ['c', null], ['b', null]), true))).toEqual([['b', 'f-b']]);
  });
  it('(f) A deleted, a new plan N, tapped: only N', () => {
    for (const was of [A2, null]) expect(saved(gymSyncSteps('g1', [A5, planOf('n', 7, 'Row')], [], known(['a', was]), true))).toEqual([['n', null]]);
  });
  it('(g) deleted before this app version, the highest version, tapped: it stays away (nobody can know if it changed)', () => {
    expect(gymSyncSteps('g1', [A5], [], known(['a', null]), true)).toEqual([]);
  });
  it('(h) A and B deleted and both changed, tapped: one, the newest change', () => {
    const steps = gymSyncSteps('g1', [A5, planOf('b', 6, 'Row', 'Curl')], [], known(['a', A2], ['b', planOf('b', 3, 'Row')]), true);
    expect(saved(steps)).toEqual([['b', null]]);
  });
  it('(i) the folder of the workout of the day is never touched', () => {
    const wod = folderOf(WOD_PLAN_ID, 1);
    expect(gymSyncSteps('g1', [], [wod], new Set([key(WOD_PLAN_ID)]), true)).toEqual([]);
    expect(saved(gymSyncSteps('g1', [A5], [wod], known(['a', A2]), true))).toEqual([['a', null]]);
  });
  it("another gym's list says nothing about this gym's plan", () => {
    const other = withPrint(new Set([key('a'), gymPlanKey('g2', 'a')]), gymPlanKey('g2', 'a'), planPrint(A2));
    expect(gymSyncSteps('g1', [A5], [], other, true)).toEqual([]);
  });
  it('the print: the routines only, 8 hex letters and a length; one per plan in the list', () => {
    expect(planPrint(A2)).toMatch(/^[0-9a-f]{8}-\d+$/);
    expect(planPrint(planOf('a', 99, 'Bench Press'))).toBe(planPrint(A2));
    expect(planPrint(A5)).not.toBe(planPrint(A2));
    const one = withPrint(new Set([key('a'), key('ab')]), key('a'), planPrint(A2));
    const two = withPrint(one, key('a'), planPrint(A5));
    expect([...two].sort()).toEqual([key('a'), `${key('a')}#${planPrint(A5)}`, key('ab')].sort());
    expect([printOf(two, key('a')), printOf(two, key('ab')), printOf(two, key('x'))]).toEqual([planPrint(A5), null, null]);
    // The list it was given stays as it was.
    expect(printOf(one, key('a'))).toBe(planPrint(A2));
  });
});
