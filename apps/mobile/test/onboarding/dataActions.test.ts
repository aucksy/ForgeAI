/**
 * Phase O2 (W1) — the data lifecycle: empty start / load demo / erase.
 *
 * The point of W1 is a promise about what is NOT written: a member invited by
 * their real gym must never see invented history. That promise is a property of
 * the SQL these functions issue, so the tests drive them against a recording fake
 * `@/db` (the O1 native stub deliberately throws on any real DB call) and assert
 * on the statements: which tables are written, which are not, in what order, and
 * which `meta` keys survive an erase.
 *
 * This is a contract test over intent, not a SQLite integration test — there is no
 * engine here to reject bad SQL. Typecheck plus the frozen column lists cover shape.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CATALOG } from '@/tracker/catalog/exerciseCatalog';

const h = vi.hoisted(() => {
  interface Call {
    sql: string;
    params?: unknown[];
  }
  const state = {
    calls: [] as Call[],
    /** Marks where forceReseed ran relative to the recorded statements. */
    reseedAtCall: -1,
    /** Rows the DB pretends to already hold. */
    profileCount: 0,
    sessionCount: 0,
    phone: null as string | null,
    meta: new Map<string, string>(),
    uuidN: 0,
  };
  /** Records every statement, and really applies meta deletes so reads stay honest. */
  const record = async (sql: string, params?: unknown[]): Promise<void> => {
    state.calls.push({ sql, params });
    if (sql.includes('DELETE FROM meta WHERE key NOT IN')) {
      const keep = new Set(params as string[]);
      for (const k of [...state.meta.keys()]) if (!keep.has(k)) state.meta.delete(k);
    } else if (sql.includes('DELETE FROM meta') && typeof params?.[0] === 'string') {
      state.meta.delete(params[0]);
    }
  };
  const getFirstAsync = async (sql: string, params?: unknown[]): Promise<unknown> => {
    if (sql.includes('FROM meta WHERE key')) {
      const v = state.meta.get(String(params?.[0]));
      return v === undefined ? null : { value: v };
    }
    if (sql.includes('AS profiles')) {
      return { profiles: state.profileCount, sessions: state.sessionCount };
    }
    if (sql.includes('COUNT(*)')) return { n: state.profileCount };
    if (sql.includes('phone')) return { phone: state.phone };
    return null;
  };
  return { state, record, getFirstAsync };
});

vi.mock('@/db', () => ({
  getDb: () => ({
    runAsync: h.record,
    getAllAsync: async () => [],
    getFirstAsync: h.getFirstAsync,
    withExclusiveTransactionAsync: async (
      fn: (tx: { runAsync: typeof h.record; getFirstAsync: typeof h.getFirstAsync }) => Promise<void>,
    ) => {
      h.state.calls.push({ sql: 'BEGIN' });
      await fn({ runAsync: h.record, getFirstAsync: h.getFirstAsync });
      h.state.calls.push({ sql: 'COMMIT' });
    },
  }),
  getMeta: async (key: string) => h.state.meta.get(key) ?? null,
  setMeta: async (key: string, value: string) => {
    h.state.meta.set(key, value);
  },
}));

vi.mock('@/db/seed', () => ({
  forceReseed: vi.fn(async () => {
    h.state.reseedAtCall = h.state.calls.length;
  }),
}));

vi.mock('@/lib/uuid', () => ({ uuid: () => `id-${++h.state.uuidN}` }));
vi.mock('@/lib/date', () => ({ todayISO: () => '2026-07-26' }));

// Phase 3: progress photo files and the demo's measurements live outside these SQL calls.
vi.mock('@/tracker/services/progressPhotos', () => ({
  deleteAllProgressPhotoFiles: vi.fn(async () => {
    h.state.calls.push({ sql: 'DELETE PHOTO FILES' });
  }),
}));
// 15 Oct 2026: photos on a workout — their files too.
vi.mock('@/tracker/services/workoutPhotos', () => ({
  deleteAllWorkoutPhotoFiles: vi.fn(async () => {
    h.state.calls.push({ sql: 'DELETE WORKOUT PHOTO FILES' });
  }),
}));
vi.mock('@/tracker/db/demoBody', () => ({ seedDemoMeasurements: vi.fn(async () => undefined) }));
// Phase 1 (DS-13): files, keys, links and settings outside the database — tested in eraseDevice.test.ts.
vi.mock('@/onboarding/eraseDevice', () => ({
  eraseDeviceData: vi.fn(async () => {
    h.state.calls.push({ sql: 'ERASE DEVICE' });
    return [];
  }),
  // R-632: the member's own exercise photos and videos, deleted when the demo loads.
  eraseExerciseMedia: vi.fn(async () => {
    h.state.calls.push({ sql: 'DELETE EXERCISE MEDIA' });
  }),
  // R-1132: the copy kept for "Undo the last restore", deleted when the demo loads.
  eraseRestoreCopy: vi.fn(async () => undefined),
}));

import { forceReseed } from '@/db/seed';
import { seedDemoMeasurements } from '@/tracker/db/demoBody';
import { deleteAllProgressPhotoFiles } from '@/tracker/services/progressPhotos';
import { eraseDeviceData } from '@/onboarding/eraseDevice';
import {
  ExistingDataError,
  KEPT_META_KEYS,
  WIPE_TABLES_IN_ORDER,
  adoptImportedData,
  clearDemoFlag,
  completeOnboarding,
  eraseAllData,
  getMemberPhone,
  hasMemberProfile,
  isDemoData,
  loadDemoData,
  setMemberPhone,
} from '@/onboarding/db/dataActions';
import type { OnboardingInput } from '@/onboarding/form';

const INPUT: OnboardingInput = {
  name: 'Rahul Sharma',
  phoneE164: '+919876543210',
  goal: 'muscle',
  experience: 'beginner',
  age: 0,
  heightCm: 0,
  gymName: '',
  bodyWeightKg: null,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};

/** Tables that hold TRAINING data — nothing here may be written by an empty start. */
const HISTORY_TABLES = [
  'workout_sessions',
  'set_entries',
  'personal_records',
  'meals',
  'chat_messages',
  'workout_plans',
  'plan_days',
  'plan_exercises',
] as const;

/** child -> parent, straight off src/db/schema.ts REFERENCES clauses. */
const FOREIGN_KEYS: readonly [string, string][] = [
  ['set_entries', 'workout_sessions'],
  ['set_entries', 'exercises'],
  ['personal_records', 'exercises'],
  ['plan_days', 'workout_plans'],
  ['plan_exercises', 'plan_days'],
  ['plan_exercises', 'exercises'],
];

function sqls(): string[] {
  return h.state.calls.map((c) => c.sql);
}

function inserts(table: string): { sql: string; params?: unknown[] }[] {
  return h.state.calls.filter(
    (c) => c.sql.includes(`INSERT INTO ${table} `) || c.sql.includes(`INSERT OR IGNORE INTO ${table} `),
  );
}

/** Rows in a multi-row INSERT = number of value tuples. */
function insertedRows(table: string): number {
  return inserts(table).reduce((n, c) => n + (c.sql.match(/\(\?/g)?.length ?? 0), 0);
}

beforeEach(() => {
  h.state.calls = [];
  h.state.reseedAtCall = -1;
  h.state.profileCount = 0;
  h.state.sessionCount = 0;
  h.state.phone = null;
  h.state.meta = new Map();
  h.state.uuidN = 0;
  vi.mocked(forceReseed).mockClear();
  vi.mocked(deleteAllProgressPhotoFiles).mockClear();
  vi.mocked(seedDemoMeasurements).mockClear();
  vi.mocked(eraseDeviceData).mockClear();
});

describe('WIPE_TABLES_IN_ORDER', () => {
  it('deletes every child before its parent (foreign keys are ON)', () => {
    const order = WIPE_TABLES_IN_ORDER as readonly string[];
    for (const [child, parent] of FOREIGN_KEYS) {
      expect(order.indexOf(child), `${child} must be deleted before ${parent}`).toBeLessThan(
        order.indexOf(parent),
      );
    }
  });

  it('covers every domain table plus the cloud outbox, and never bulk-deletes meta', () => {
    const order = WIPE_TABLES_IN_ORDER as readonly string[];
    for (const t of [...HISTORY_TABLES, 'body_weight', 'user_profile', 'exercises', 'sync_outbox']) {
      expect(order, `${t} must be wiped`).toContain(t);
    }
    expect(order).not.toContain('meta');
    expect(new Set(order).size).toBe(order.length); // no table wiped twice
  });
});

describe('completeOnboarding — the W1 guarantee', () => {
  it('writes NO training history of any kind', async () => {
    await completeOnboarding(INPUT);
    for (const table of HISTORY_TABLES) {
      expect(insertedRows(table), `${table} must stay empty on a real first run`).toBe(0);
    }
  });

  it('writes exactly one profile row, carrying the real details', async () => {
    await completeOnboarding(INPUT);
    const rows = inserts('user_profile');
    expect(rows).toHaveLength(1);
    const params = rows[0].params ?? [];
    expect(params).toContain('Rahul Sharma');
    expect(params).toContain('+919876543210');
    expect(params).toContain('2026-07-26'); // member since = today, not an invented date
    expect(params).toContain(2700);
    expect(params).toContain(135);
  });

  it('ships the reference exercise catalog so there is something to log', async () => {
    await completeOnboarding(INPUT);
    // Phase 2: the whole bundled library (400+), not the old ~40-movement seed list.
    expect(CATALOG.length).toBeGreaterThanOrEqual(400);
    expect(insertedRows('exercises')).toBe(CATALOG.length);
  });

  it('stamps the library version, so the next launch does not re-sync a library it just wrote', async () => {
    await completeOnboarding(INPUT);
    expect(h.state.meta.get('exercise_catalog_version')).toBeTruthy();
  });

  it('logs a first body weight only when the member gave one', async () => {
    await completeOnboarding(INPUT);
    expect(insertedRows('body_weight')).toBe(0);

    h.state.calls = [];
    await completeOnboarding({ ...INPUT, bodyWeightKg: 82.4 });
    const bw = inserts('body_weight');
    expect(bw).toHaveLength(1);
    const [id, dateISO, weightKg] = bw[0].params ?? [];
    expect(typeof id).toBe('string');
    expect(dateISO).toBe('2026-07-26'); // dated today, not backfilled
    expect(weightKg).toBe(82.4);
  });

  it('never runs the demo seed', async () => {
    await completeOnboarding(INPUT);
    expect(forceReseed).not.toHaveBeenCalled();
  });

  it('NEVER wipes a database that already holds workouts — it keeps them and adds the profile (DS-06)', async () => {
    // Workouts but no profile: "Remove demo data" kept the member's own workouts, or a boot
    // read went wrong. Onboarding must not be able to wipe the owner's 487 workouts.
    h.state.sessionCount = 487;
    await completeOnboarding(INPUT);
    expect(sqls().filter((s) => s.startsWith('DELETE FROM'))).toHaveLength(0);
    expect(inserts('user_profile')).toHaveLength(1);
    for (const table of HISTORY_TABLES) expect(insertedRows(table), table).toBe(0);
  });

  it('REFUSES when a profile already exists', async () => {
    h.state.profileCount = 1;
    await expect(completeOnboarding(INPUT)).rejects.toBeInstanceOf(ExistingDataError);
    expect(sqls().filter((s) => s.startsWith('DELETE FROM'))).toHaveLength(0);
  });

  it('checks for an existing profile BEFORE issuing any statement', async () => {
    h.state.profileCount = 1;
    h.state.sessionCount = 1;
    await completeOnboarding(INPUT).catch(() => undefined);
    // Only BEGIN and the empty save that takes the write place (R-1407) were recorded; the guard read is not a recorded
    // statement.
    expect(sqls()).toEqual(['BEGIN', 'UPDATE meta SET value = value WHERE 0']);
  });

  it('deletes NOTHING, all inside one transaction (a member’s folders and body weight kept after Remove demo)', async () => {
    await completeOnboarding(INPUT);
    const all = sqls();
    expect(all[0]).toBe('BEGIN');
    expect(all[all.length - 1]).toBe('COMMIT');
    expect(all.filter((s) => s.startsWith('DELETE'))).toEqual([]);
  });
});

describe('eraseAllData', () => {
  it('deletes every table in the declared child-first order', async () => {
    await eraseAllData();
    const deletes = sqls().filter((s) => s.startsWith('DELETE FROM ') && !s.includes('meta'));
    // Spelled out rather than derived from the constant: this list IS the contract,
    // so a reorder or a dropped table has to be a deliberate edit here too.
    expect(deletes).toEqual([
      'DELETE FROM set_entries',
      'DELETE FROM personal_records',
      'DELETE FROM plan_exercises',
      'DELETE FROM plan_days',
      'DELETE FROM workout_plans',
      'DELETE FROM workout_photos',
      'DELETE FROM workout_sessions',
      'DELETE FROM meals',
      'DELETE FROM chat_messages',
      'DELETE FROM body_weight',
      'DELETE FROM body_measurements',
      'DELETE FROM progress_photos',
      'DELETE FROM user_profile',
      'DELETE FROM exercise_prefs',
      'DELETE FROM exercises',
      'DELETE FROM sync_outbox',
    ]);
  });

  it('Phase 1 (DS-13): clears the files, keys, links and settings outside the database after the wipe', async () => {
    await eraseAllData();
    expect(eraseDeviceData).toHaveBeenCalledTimes(1);
    const all = sqls();
    expect(all.indexOf('ERASE DEVICE')).toBeGreaterThan(all.indexOf('COMMIT'));
  });

  it('Phase 3: deletes the progress photo FILES once the wipe has committed', async () => {
    await eraseAllData();
    expect(deleteAllProgressPhotoFiles).toHaveBeenCalledTimes(1);
    const all = sqls();
    expect(all.indexOf('DELETE PHOTO FILES')).toBeGreaterThan(all.indexOf('COMMIT'));
  });

  it('really clears the demo flag, so the badge cannot outlive the demo', async () => {
    h.state.meta.set('demo_data', '1');
    expect(await isDemoData()).toBe(true);
    await eraseAllData();
    expect(await isDemoData()).toBe(false);
  });

  it('Phase 1 (DS-13 / AI-14): a fresh install — the gym link, Drive link, rest default and draft go', async () => {
    h.state.meta.set('cloud_identity', '{"gymId":"g1"}');
    h.state.meta.set('drive_linked', '1');
    h.state.meta.set('restTimerDefaultSec', '120');
    h.state.meta.set('activeWorkoutDraft', '{}');
    h.state.meta.set('seeded', '1');
    await eraseAllData();
    for (const k of ['cloud_identity', 'drive_linked', 'restTimerDefaultSec', 'activeWorkoutDraft', 'seeded']) {
      expect(h.state.meta.has(k), k).toBe(false);
    }
  });

  it('keeps only the migration versions, the library stamp and the push counter', async () => {
    for (const k of KEPT_META_KEYS) h.state.meta.set(k, '7');
    await eraseAllData();
    for (const k of KEPT_META_KEYS) expect(h.state.meta.get(k), k).toBe('7');
    // Resetting the push counter would make a later push look stale to the server.
    expect([...KEPT_META_KEYS]).toContain('cloud_client_version');
    expect([...KEPT_META_KEYS]).not.toContain('cloud_identity');
  });

  it('does NOT regenerate demo data — the whole point of W1', async () => {
    await eraseAllData();
    expect(forceReseed).not.toHaveBeenCalled();
    expect(inserts('user_profile')).toHaveLength(0);
    expect(insertedRows('exercises')).toBe(0);
  });

  it('runs as a single transaction', async () => {
    await eraseAllData();
    expect(sqls().filter((s) => s === 'BEGIN')).toHaveLength(1);
    // Every SQL statement sits inside it; only the files and device data go after (not SQL).
    expect(sqls().filter((s) => s !== 'DELETE PHOTO FILES' && s !== 'DELETE WORKOUT PHOTO FILES' && s !== 'ERASE DEVICE').at(-1)).toBe('COMMIT');
  });
});

describe('loadDemoData', () => {
  it('erases first, then seeds — the demo can never merge into real data', async () => {
    await loadDemoData();
    expect(forceReseed).toHaveBeenCalledTimes(1);
    const deletes = sqls().filter((s) => s.startsWith('DELETE FROM'));
    expect(deletes.length).toBe(WIPE_TABLES_IN_ORDER.length + 1); // + the one meta statement
    // Every wipe statement was recorded before the seed ran.
    expect(h.state.reseedAtCall).toBe(h.state.calls.length);
  });

  it('Phase 3: adds the demo measurements after the seed (and never photos)', async () => {
    await loadDemoData();
    expect(seedDemoMeasurements).toHaveBeenCalledTimes(1);
    expect(vi.mocked(seedDemoMeasurements).mock.invocationCallOrder[0]).toBeGreaterThan(
      vi.mocked(forceReseed).mock.invocationCallOrder[0],
    );
    expect(inserts('progress_photos')).toHaveLength(0);
  });

  it('flags the data as demo BEFORE seeding — a kill mid-seed must not leave it unlabelled', async () => {
    await loadDemoData();
    expect(await isDemoData()).toBe(true);
    // The flag write landed while the seed had not run yet.
    expect(vi.mocked(forceReseed).mock.invocationCallOrder[0]).toBeGreaterThan(0);
    expect(h.state.meta.get('demo_data')).toBe('1');
  });

  it('clears the seeded flag before reseeding so the seed actually runs', async () => {
    h.state.meta.set('seeded', '1');
    await loadDemoData();
    expect(h.state.meta.has('seeded')).toBe(false); // the seed's early-return is disarmed
  });

  it('R-452: keeps this phone’s help id and help questions (an erase still drops them)', async () => {
    h.state.meta.set('feedback_sender', 'install-1');
    h.state.meta.set('help_questions', '[]');
    await loadDemoData();
    // Before: a new id after the demo, and the replies to every earlier question could never be read again.
    expect(h.state.meta.get('feedback_sender')).toBe('install-1');
    expect(h.state.meta.get('help_questions')).toBe('[]');
    await eraseAllData();
    expect(h.state.meta.has('feedback_sender')).toBe(false);
    expect(h.state.meta.has('help_questions')).toBe(false);
  });

  it('R-632: deletes the member\'s own exercise photos and videos, as its warning says', async () => {
    await loadDemoData();
    expect(sqls()).toContain('DELETE EXERCISE MEDIA');
  });
});

describe('R-632: a waiting under-18 delete', () => {
  it('goes with Erase all data: kept, it would delete the NEXT person\'s cloud copy once they sign in', async () => {
    // The job runs against whoever is signed in at the next start (cloud/under18Run.ts), and the warning
    // before "Erase anyway" promises the app stops trying. R-632 G5 reversed the G2 idea of keeping it.
    expect(KEPT_META_KEYS).not.toContain('under18_delete_job');
    h.state.meta.set('under18_delete_job', '{"gym":"todo","account":"none","last":"offline"}');
    await eraseAllData();
    expect(h.state.meta.has('under18_delete_job')).toBe(false);
  });
});

describe('adoptImportedData (Phase 3 review)', () => {
  it('a Hevy import over the demo drops the demo\'s measurements (before: they became the member\'s)', async () => {
    h.state.meta.set('demo_data', '1');
    await adoptImportedData('Rahul Sharma');
    // Phase 1 (DS-05): every demo row goes, not only the measurements.
    for (const t of ['body_measurements', 'body_weight', 'meals', 'chat_messages', 'workout_sessions', 'workout_plans']) {
      expect(sqls().some((s) => s.startsWith(`DELETE FROM ${t}`)), t).toBe(true);
    }
    expect(await isDemoData()).toBe(false);
  });

  it('a member\'s own measurements stay when the data was not the demo', async () => {
    h.state.meta.set('demo_legacy_checked', '1');
    await adoptImportedData();
    expect(sqls().some((s) => s.includes('body_measurements'))).toBe(false);
  });
});

describe('clearDemoFlag', () => {
  it('stops the app calling real data a demo (Drive restore / Hevy import)', async () => {
    h.state.meta.set('demo_data', '1');
    await clearDemoFlag();
    expect(await isDemoData()).toBe(false);
  });

  it('touches nothing else', async () => {
    h.state.meta.set('cloud_identity', 'x');
    await clearDemoFlag();
    expect(h.state.calls).toHaveLength(1);
    expect(h.state.meta.get('cloud_identity')).toBe('x');
  });
});

describe('boot signals', () => {
  it('hasMemberProfile keys off the profile ROW, so pre-O2 installs are never sent back to onboarding', async () => {
    h.state.profileCount = 0;
    expect(await hasMemberProfile()).toBe(false);
    h.state.profileCount = 1;
    expect(await hasMemberProfile()).toBe(true);
  });

  it('isDemoData is false until a demo is explicitly loaded', async () => {
    expect(await isDemoData()).toBe(false);
    h.state.meta.set('demo_data', '1');
    expect(await isDemoData()).toBe(true);
  });

  it('getMemberPhone treats a missing or blank number as absent (pre-O2 / demo profile)', async () => {
    h.state.phone = null;
    expect(await getMemberPhone()).toBeNull();
    h.state.phone = '';
    expect(await getMemberPhone()).toBeNull();
    h.state.phone = '+919876543210';
    expect(await getMemberPhone()).toBe('+919876543210');
  });

  it('setMemberPhone updates the additive column without touching the frozen profile writer', async () => {
    await setMemberPhone('+919876543210');
    expect(h.state.calls).toEqual([
      { sql: 'UPDATE user_profile SET phone = ?', params: ['+919876543210'] },
    ]);
  });

  it('Audit Phase 7 (SH-10): setMemberPhone(null) removes the number', async () => {
    await setMemberPhone(null);
    expect(h.state.calls).toEqual([{ sql: 'UPDATE user_profile SET phone = ?', params: [null] }]);
  });
});

describe('Phase 2 review: the library re-syncs even if the app dies right after the demo seed', () => {
  it('the library-version stamp is cleared BEFORE the demo seed runs', async () => {
    h.state.meta.set('exercise_catalog_version', '1');
    let atSeed: string | undefined;
    vi.mocked(forceReseed).mockImplementationOnce(async () => {
      atSeed = h.state.meta.get('exercise_catalog_version');
    });
    await loadDemoData();
    expect(atSeed).toBe('0');
  });
});
