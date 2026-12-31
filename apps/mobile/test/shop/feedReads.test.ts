/**
 * F153 Gym feed, task 2.7: what feedSync.ts reads for a post and for the numbers, on the app's real database: nothing in it
 * holds the body weight (R-858).
 */
import { describe, expect, it, vi } from 'vitest';

import { bootRealApp, type RealDb } from '../helpers/realDb';

const { phone } = vi.hoisted(() => ({ phone: { default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined }, cacheDirectory: 'cache/', documentDirectory: 'doc/', EncodingType: {}, NativeModules: {}, Platform: { OS: 'android' }, AppState: { addEventListener: () => ({ remove: () => undefined }) } } }));
vi.mock('@react-native-async-storage/async-storage', () => phone);
vi.mock('expo-file-system/legacy', () => phone);
vi.mock('react-native', () => phone);
vi.mock('@/shop/gymApi', () => ({ gymCall: async () => ({ ok: false, error: { kind: 'offline' } }), GYM_READ_MS: 1, GYM_WRITE_MS: 1 }));
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: async () => null }));

let db: RealDb;
let sync: typeof import('@/shop/feed/feedSync');
const at = (day: string, hour: number): number => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).getTime();

async function workout(day: string, hour: number, title: string, sets: { key: string; kg: number; reps: number }[]): Promise<string> {
  const { createSession } = await import('@/db/repos/workoutRepo');
  const { addSetsWithMeta } = await import('@/tracker/db/trackerSets');
  const s = await createSession({ dateISO: day, dayType: 'full', source: 'manual', startedAt: at(day, hour), endedAt: at(day, hour) + 45 * 60_000 });
  await db.runAsync('UPDATE workout_sessions SET title = ? WHERE id = ?', [title, s.id]);
  const id = (key: string): string => db.all<{ id: string }>('SELECT id FROM exercises WHERE catalog_key = ?', [key])[0].id;
  await addSetsWithMeta(s.id, sets.map((x) => ({ exerciseId: id(x.key), weightKg: x.kg, reps: x.reps })));
  return s.id;
}

describe('the reads of the feed', () => {
  it('a post and the numbers of the Profile: bar kg only, also with a body weight of 83 kg', { timeout: 60_000 }, async () => {
    db = await bootRealApp();
    sync = await import('@/shop/feed/feedSync');
    await (await import('@/tracker/catalog/catalogSync')).syncExerciseCatalog({ force: true, demo: false });
    await db.runAsync("INSERT INTO body_weight(id, date_iso, weight_kg) VALUES('bw', '2026-12-01', 83)", []);
    await workout('2026-12-21', 9, 'Pull 1', [{ key: 'pull_up', kg: 0, reps: 10 }]);
    const id = await workout('2026-12-28', 18, 'Push 1', [{ key: 'barbell_bench_press', kg: 60, reps: 8 }, { key: 'pull_up', kg: 0, reps: 10 }]);

    const { feedItemFrom } = await import('@/shop/feed/feedText');
    const w = (await sync.readOwnWorkout(id))!;
    expect(w.endedAt).toBe(at('2026-12-28', 18) + 45 * 60_000);
    const item = feedItemFrom(w.post)!;
    expect(item).toMatchObject({ day: '2026-12-28', name: 'Push 1', min: 45, kg: 480 });
    expect(item.ex.split('\n').map((l) => l.split('\t').slice(1))).toEqual([['barbell_bench_press', 'w', '60x8'], ['pull_up', expect.any(String), expect.stringMatching(/^(0x)?10$/)]]);

    const { sumText } = await import('@/shop/feed/feedOutbox');
    const h = await sync.readOwnHistory('2026-12-28');
    const { getRecordEvents } = await import('@/tracker/services/recordsService');
    const sum = sumText(h, new Set(), '2026-12-28').split(';');
    expect(sum[0]).toBe(`2,2,${(await getRecordEvents()).length}`);
    expect(sum.slice(-2)).toEqual(['1,45,0,10', '1,45,480,18']);
    expect(await sync.readOwnWorkout('gone')).toBeNull();
  });
});
