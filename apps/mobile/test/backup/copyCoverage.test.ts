/**
 * R-1330 GUARD: every column of the tables that hold a member's training is either kept by the account copy (it comes back
 * on a new phone) or left out on purpose, with the reason. A NEW column that is in neither group fails here: add it to
 * src/cloud/pack.ts and copyLocal.ts, or write down why the account does not need it.
 *
 * The list is checked twice: against the columns of the real database, and by a real move. Phone A holds a value in every
 * column, sends its copy, phone B brings it back; "kept" must have the same value there and "left out" must not.
 * The backup FILE has its own guard (backupCoverage.test.ts).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CopyApi } from '@/cloud/copySync';
import type { QueueOp, ServerItem } from '@/cloud/copyPlan';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'k', googleWebClientId: '123.apps.googleusercontent.com' } } },
}));
vi.mock('@/cloud/client', () => ({ getSupabase: () => null, hasSupabase: () => false }));

const KEPT = 'account: kept';
const left = (why: string): string => `account: left out, because ${why}`;

const COLUMNS: Record<string, Record<string, string>> = {
  // An own exercise goes as a whole (item 'x'). A library exercise is made by the app on every phone; only how it counts
  // and how it is logged can differ, and that goes as a list (item 'p' / 'count', R-1330).
  exercises: {
    id: KEPT,
    name: KEPT,
    aliases: KEPT,
    muscle_group: KEPT,
    secondary_muscles: KEPT,
    equipment: KEPT,
    is_compound: KEPT,
    increment_kg: KEPT,
    catalog_key: KEPT, // as the exercise's ref ("c:key"): a library exercise's sets land on the same library exercise
    log_type: KEPT,
    load_mode: KEPT,
    bw_share: KEPT,
    muscles: KEPT,
    dist_unit: KEPT,
    media_uri: left('it is the place of a picture or video file on this phone, and the file itself does not go to the account'),
    media_type: left('it says what the file of media_uri is, and that file stays on this phone'),
  },
  set_entries: {
    id: left('nothing outside the workout points at a set, so a set gets a new id on the new phone'),
    session_id: KEPT,
    exercise_id: KEPT,
    set_number: KEPT,
    weight_kg: KEPT,
    reps: KEPT,
    is_warmup: KEPT,
    rpe: KEPT,
    set_type: KEPT,
    note: KEPT,
    superset_group: KEPT,
    duration_sec: KEPT,
    distance_m: KEPT,
    load_mode: KEPT,
    card_index: KEPT,
    speed_kmh: KEPT,
    incline_pct: KEPT,
    machine_level: KEPT,
    rest_sec: left('the workout item has no place for it yet; it changes no total and no record, only the "came after a long rest" note and goal'),
    rest_plan_sec: left('it is only read together with rest_sec'),
  },
  exercise_prefs: {
    exercise_id: KEPT,
    rest_sec: KEPT,
    records_from: KEPT,
  },
  workout_sessions: {
    id: KEPT,
    date_iso: KEPT,
    started_at: KEPT,
    ended_at: KEPT,
    day_type: KEPT,
    notes: KEPT,
    source: KEPT,
    easy_week: KEPT,
    title: KEPT,
    routine_id: KEPT,
  },
  plan_exercises: {
    id: left('nothing points at it, so an exercise of a routine gets a new id on the new phone'),
    plan_day_id: KEPT,
    exercise_id: KEPT,
    ex_order: KEPT,
    target_sets: KEPT,
    rep_range_min: KEPT,
    rep_range_max: KEPT,
    sets_json: KEPT,
    rest_sec: KEPT,
    superset_group: KEPT,
    note: KEPT,
  },
};

const T = Date.UTC(2026, 9, 1, 6);
const DAY = 86_400_000;
const LIBRARY = 'dumbbell_curl';

/** One row per table (two exercises: an own one and a library one), a value in every column. */
const OWN: Record<string, unknown> = {
  id: 'own-ex-1', name: 'My Cable Thing', aliases: '["cable thing"]', muscle_group: 'back', secondary_muscles: '["biceps"]', equipment: 'cable',
  is_compound: 1, increment_kg: 1.25, log_type: 'weighted', load_mode: 'both', bw_share: 0.65, muscles: '{"primary":["lats"],"secondary":["biceps"]}',
  dist_unit: 'm', media_uri: 'file:///docs/exercise-media/a.jpg', media_type: 'image',
};
const SESSION: Record<string, unknown> = {
  id: 'session-1', date_iso: '2026-10-01', started_at: T, ended_at: T + 3600_000, day_type: 'pull', notes: 'Felt good', source: 'manual', easy_week: 1,
  title: 'Back day', routine_id: 'day-1',
};
const SET: Record<string, unknown> = {
  id: 'set-1', session_id: 'session-1', exercise_id: 'own-ex-1', set_number: 3, weight_kg: 42.5, reps: 9, is_warmup: 1, rpe: 8.5, set_type: 'warmup',
  note: 'slow', superset_group: 2, duration_sec: 45, distance_m: 120, load_mode: 'one', card_index: 1, speed_kmh: 6.5, incline_pct: 2, machine_level: 7,
  rest_sec: 400, rest_plan_sec: 90,
};
const PREFS: Record<string, unknown> = { exercise_id: 'own-ex-1', rest_sec: 75, records_from: '2026-09-01' };
const PLANNED: Record<string, unknown> = {
  id: 'planned-1', plan_day_id: 'day-1', exercise_id: 'own-ex-1', ex_order: 4, target_sets: 5, rep_range_min: 6, rep_range_max: 11,
  sets_json: '[{"t":"normal","r":8}]', rest_sec: 105, superset_group: 1, note: 'elbows in',
};

let db: RealDb;
const columnsOf = (table: string): string[] => db.all<{ name: string }>(`PRAGMA table_info(${table})`).map((c) => c.name);
const put = (table: string, row: Record<string, unknown>): void => {
  const cols = Object.keys(row);
  db.raw.run(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, Object.values(row) as never);
};

/** The account: keeps what it gets, gives all of it in one page. */
function account(): CopyApi {
  const rows = new Map<string, ServerItem>();
  return {
    put: async (ops: readonly QueueOp[]) => {
      for (const o of ops) rows.set(`${o.kind}:${o.id}`, { kind: o.kind, id: o.id, v: 1, data: o.data, editedAt: o.editedAt });
      return { ok: true, data: { saved: ops.length, older: 0, olderIds: [] } };
    },
    get: async (afterKind: string, afterId: string, limit: number) => {
      const key = (r: { kind: string; id: string }): string => `${r.kind}\u0000${r.id}`;
      const items = [...rows.values()]
        .sort((a, b) => (key(a) < key(b) ? -1 : 1))
        .filter((r) => key(r) > `${afterKind}\u0000${afterId}`)
        .slice(0, limit);
      const last = items[items.length - 1];
      return { ok: true, data: { items, rows: items.length, last: last ? { kind: last.kind, id: last.id } : null } };
    },
  };
}

async function phone(api: CopyApi): Promise<typeof import('@/cloud/copySync')> {
  db = await bootRealApp();
  await (await import('@/onboarding/db/dataActions')).completeOnboarding({
    name: 'Copy Owner', phoneE164: '+919876500000', goal: 'muscle', experience: 'intermediate', age: 30, heightCm: 175, gymName: '', bodyWeightKg: 78,
    targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
  });
  await (await import('@/cloud/accountMeta')).setStoredAccount({ userId: '11111111-2222-3333-4444-555555555555', email: 'member@example.com', name: 'Copy Owner', since: 1 });
  const sync = await import('@/cloud/copySync');
  sync.setCopyApi(api);
  return sync;
}

beforeEach(() => {
  vi.resetModules();
});

describe('every column of the training tables is in the account copy or left out on purpose', () => {
  it('the list names exactly the columns that the database has', async () => {
    db = await bootRealApp();
    for (const [table, columns] of Object.entries(COLUMNS)) {
      const real = columnsOf(table);
      expect(real.length, `${table} exists`).toBeGreaterThan(0);
      expect(real.filter((c) => !(c in columns)), `${table}: a column nobody classified for the account copy`).toEqual([]);
      expect(Object.keys(columns).filter((c) => !real.includes(c)), `${table}: in the list, not in the database`).toEqual([]);
    }
  });

  it('each entry says kept, or left out and why', () => {
    for (const [table, columns] of Object.entries(COLUMNS)) {
      for (const [column, says] of Object.entries(columns)) {
        expect(says === KEPT || /^account: left out, because .{15,}/.test(says), `${table}.${column}`).toBe(true);
      }
    }
  });

  it('a real move to a new phone brings back every kept column, and none that is left out', async () => {
    const api = account();
    const old = await phone(api);
    put('exercises', OWN);
    db.raw.run("UPDATE exercises SET load_mode = 'one', log_type = 'weighted' WHERE catalog_key = ?", [LIBRARY]);
    put('workout_plans', { id: 'plan-1', name: 'My folder', is_active: 0 });
    put('plan_days', { id: 'day-1', plan_id: 'plan-1', day_type: 'pull', day_order: 0, name: 'Back day' });
    put('plan_exercises', PLANNED);
    put('workout_sessions', SESSION);
    put('set_entries', SET);
    const libraryId = db.all<{ id: string }>('SELECT id FROM exercises WHERE catalog_key = ?', [LIBRARY])[0].id;
    put('set_entries', { id: 'set-2', session_id: 'session-1', exercise_id: libraryId, set_number: 1, weight_kg: 24, reps: 10, is_warmup: 0 });
    put('exercise_prefs', PREFS);
    await old.scanCopy(() => T + DAY);
    expect((await old.drainCopy(() => T + DAY)).left).toBe(0);

    const next = await phone(api);
    expect(db.all('SELECT id FROM workout_sessions')).toEqual([]);
    expect((await next.bringBackCopy(() => T + 2 * DAY)).ok).toBe(true);

    const moved: [string, Record<string, unknown>, string][] = [
      ['exercises', OWN, "id = 'own-ex-1'"],
      ['set_entries', SET, "exercise_id = 'own-ex-1'"],
      ['exercise_prefs', PREFS, "exercise_id = 'own-ex-1'"],
      ['workout_sessions', SESSION, "id = 'session-1'"],
      ['plan_exercises', PLANNED, "plan_day_id = 'day-1'"],
    ];
    expect(moved.map(([table]) => table).sort()).toEqual(Object.keys(COLUMNS).sort());
    for (const [table, before, where] of moved) {
      const rows = db.all<Record<string, unknown>>(`SELECT * FROM ${table} WHERE ${where}`);
      expect(rows.length, `${table}: one row came back`).toBe(1);
      for (const [column, says] of Object.entries(COLUMNS[table])) {
        if (table === 'exercises' && column === 'catalog_key') continue; // an own exercise has none: looked at below
        expect(before[column] ?? null, `${table}.${column}: phone A has a value`).not.toBeNull();
        if (says === KEPT) expect(rows[0][column], `${table}.${column} is kept`).toEqual(before[column]);
        else expect(rows[0][column], `${table}.${column} is left out`).not.toEqual(before[column]);
      }
    }
    // The library exercise: its set is on the same library exercise, which counts and is logged as on phone A.
    expect(
      db.all('SELECT e.catalog_key, e.load_mode, e.log_type, s.weight_kg FROM set_entries s JOIN exercises e ON e.id = s.exercise_id WHERE e.catalog_key IS NOT NULL'),
    ).toEqual([{ catalog_key: LIBRARY, load_mode: 'one', log_type: 'weighted', weight_kg: 24 }]);
  });
});
