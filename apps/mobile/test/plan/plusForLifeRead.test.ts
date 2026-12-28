/**
 * R-1405: the count of 4 on the app's own database (real SQL): live, imported, typed-in, unfinished, warm-up-only and demo
 * workouts next to each other.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { bootRealApp, type RealDb } from '../helpers/realDb';

const T0 = Date.UTC(2026, 11, 24, 6, 0, 0);
const HOUR = 3_600_000;
const SINCE = '2026-12-24';

let db: RealDb;
let read: typeof import('@/plan/plusForLifeRead');

function workout(id: string, startedAt: number, p: { source?: string; ended?: boolean; warmUpOnly?: boolean; day?: string } = {}): void {
  const { source = 'manual', ended = true, warmUpOnly = false, day = SINCE } = p;
  db.raw.run('INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source) VALUES (?, ?, ?, ?, ?, ?)', [id, day, startedAt, ended ? startedAt + HOUR : null, 'push', source]);
  for (const [n, warm] of [[1, 1], ...(warmUpOnly ? [] : [[2, 0]])]) {
    db.raw.run('INSERT INTO set_entries (id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup) VALUES (?, ?, ?, ?, 20, 10, ?)', [`${id}-${n}`, id, 'x-press', n, warm]);
  }
}
const ids = async (lifeFrom: number | null = null): Promise<string[]> => (await read.readLifeRows(SINCE, lifeFrom)).map((r) => r.id);

beforeEach(async () => {
  db = await bootRealApp();
  read = await import('@/plan/plusForLifeRead');
  db.raw.run("INSERT OR IGNORE INTO exercises (id, name, muscle_group, equipment) VALUES ('x-press', 'Test press', 'chest', 'barbell')");
});

describe('the workouts of this phone that count', () => {
  it('1, 2, 3 and 4 live workouts, oldest first', async () => {
    expect(await ids()).toEqual([]);
    for (let i = 1; i <= 4; i++) {
      workout(`live${5 - i}`, T0 + (5 - i) * HOUR + 1_234);
      expect(await ids()).toHaveLength(i);
    }
    expect(await ids()).toEqual(['live1', 'live2', 'live3', 'live4']);
  });
  it('an import, a typed-in workout, an open one, warm-ups only, an older day and the demo do not count', async () => {
    workout('live', T0 + 1_234);
    workout('import', T0 + HOUR);
    workout('typed', T0 + 2 * HOUR + 1);
    workout('open', T0 + 3 * HOUR + 1_234, { ended: false });
    workout('warm', T0 + 4 * HOUR + 1_234, { warmUpOnly: true });
    workout('before', T0 - 24 * HOUR + 1_234, { day: '2026-12-23' });
    workout('demo', T0 + 5 * HOUR + 1_234, { source: 'seed' });
    expect(await ids()).toEqual(['live']);
  });
  it('after a deleted account only later workouts count', async () => {
    workout('old', T0 + 1_234);
    workout('new', T0 + HOUR + 1_234);
    expect(await ids(T0 + 1_300)).toEqual(['new']);
  });
});
