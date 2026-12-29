/**
 * F649 (R-1406): a member makes a plan, finishes 2 of its workouts and deletes the plan. The finished workouts keep the
 * ids of the routines that are gone, so the tab took the member for a routine starter: the slim body-part row, no "Up
 * next" and no plan card. Real SQLite, the app's own delete.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { startsFromRoutines, withRoutines } from '@/tracker/lib/bodyPartCard';
import { planCard } from '@/tracker/lib/makePlan';
import { bootRealApp, type RealDb } from '../helpers/realDb';

let db: RealDb;
let kinds: typeof import('@/tracker/db/startKinds');
let folders: typeof import('@/tracker/db/folderRepo');

function plan(id: string, routines: string[]): void {
  db.raw.run(`INSERT INTO workout_plans (id, name, is_active) VALUES ('${id}', 'Plan ${id}', 0)`);
  routines.forEach((r, i) => db.raw.run(`INSERT INTO plan_days (id, plan_id, day_type, day_order, name) VALUES ('${r}', '${id}', 'full_body', ${i}, 'Day ${i + 1}')`));
}
function finished(id: string, day: string, routine: string | null): void {
  const at = Date.parse(`${day}T06:00:00Z`);
  db.raw.run(`INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source, routine_id) VALUES ('${id}', '${day}', ${at}, ${at + 3_600_000}, 'full_body', 'manual', ${routine ? `'${routine}'` : 'NULL'})`);
}
/** The card as the tab asks for it. */
async function card(routines: number, done: number): Promise<ReturnType<typeof planCard>> {
  const starter = startsFromRoutines({ following: false, recentRoutineIds: await kinds.recentRoutineIds(3), gymPlan: await kinds.hasGymPlanRoutines() });
  return planCard({ size: withRoutines(starter ? 'slim' : 'full', routines), routines, active: false, finished: done, startKnown: true, landing: false });
}

beforeEach(async () => {
  db = await bootRealApp();
  kinds = await import('@/tracker/db/startKinds');
  folders = await import('@/tracker/db/folderRepo');
  // The app's own start may bring example routines: this member has none.
  db.raw.run('DELETE FROM plan_days');
  db.raw.run('DELETE FROM workout_plans');
});

describe('the plan card after its plan is deleted', () => {
  it('comes back for a member with 2 finished workouts of the deleted plan', async () => {
    plan('p1', ['r1', 'r2']);
    finished('w1', '2026-12-21', 'r1');
    finished('w2', '2026-12-23', 'r2');
    expect(await kinds.recentRoutineIds(3)).toEqual(['r2', 'r1']);
    expect(await card(2, 2)).toBe('no');
    await folders.deleteFolder('p1');
    expect(await kinds.recentRoutineIds(3)).toEqual([null, null]);
    expect(await card(0, 2)).toBe('show');
  });

  it('a member who keeps another routine stays a routine starter, as before', async () => {
    plan('p1', ['r1', 'r2']);
    plan('p2', ['r3']);
    finished('w1', '2026-12-21', 'r1');
    finished('w2', '2026-12-23', 'r2');
    await folders.deleteFolder('p1');
    expect(await kinds.recentRoutineIds(3)).toEqual(['r2', 'r1']);
    expect(await card(1, 2)).toBe('no');
  });
});

describe('the read of the Profile right after "Erase all data"', () => {
  it('no Profile yet is told apart from a read that failed, so it is not reported', async () => {
    db.raw.run('DELETE FROM user_profile');
    expect(await kinds.profileIsThere()).toBe(false);
  });

  it('negative: with a Profile a failed read is still reported', async () => {
    db.raw.run('DELETE FROM user_profile');
    const cols = db.raw.exec("SELECT name, type, dflt_value FROM pragma_table_info('user_profile') WHERE \"notnull\" = 1 OR pk = 1")[0].values;
    const names = cols.map((c) => String(c[0]));
    const values = cols.map((c) => (/TEXT/i.test(String(c[1])) ? "'x'" : '1'));
    db.raw.run(`INSERT INTO user_profile (${names.join(', ')}) VALUES (${values.join(', ')})`);
    expect(await kinds.profileIsThere()).toBe(true);
  });
});
