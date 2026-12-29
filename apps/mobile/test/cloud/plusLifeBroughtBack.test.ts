/**
 * R-1405 "a new phone": workouts that come back from the account start the ask for MettleUp Plus for life, after they are
 * in the database; a bring-back that brings no workout does not. The app's own copy runs on two REAL databases; the server
 * is a map, and the ask itself (tested in test/plan/plusForLifeAsk.test.ts) is written down here. Made-up data.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { QueueOp, ServerItem } from '@/cloud/copyPlan';
import type { CopyApi } from '@/cloud/copySync';
import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

const h = vi.hoisted(() => ({ asks: [] as { reason: string; workoutsHere: number }[], count: (): number => 0 }));
vi.mock('@/plan/planSync', () => ({ followPlusLife: async (reason: string) => void h.asks.push({ reason, workoutsHere: h.count() }) }));
// The legacy file system and AsyncStorage are one stub module (vitest.config.ts): both shapes here.
vi.mock('expo-file-system/legacy', () => ({
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async () => ({ exists: false, size: 0 }),
  deleteAsync: async () => undefined,
  readDirectoryAsync: async () => [],
  getFreeDiskStorageAsync: async () => 1e12,
}));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: { supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'k' } } } }));
vi.mock('@/cloud/client', () => ({ getSupabase: () => ({ auth: { getSession: async () => ({ data: { session: null }, error: null }) } }), hasSupabase: () => false }));

const MEMBER: OnboardingInput = {
  name: 'Copy Owner',
  phoneE164: null,
  goal: 'muscle',
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: '',
  bodyWeightKg: null,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};
const T = Date.UTC(2026, 11, 20, 6) + 1_234;
const DAY = 86_400_000;

let db: RealDb;
const saved = new Map<string, ServerItem>();
const place = (r: { kind: string; id: string }): string => `${r.kind}\u0000${r.id}`;
const api: CopyApi = {
  put: async (ops: readonly QueueOp[]) => {
    for (const o of ops) saved.set(place(o), { kind: o.kind, id: o.id, v: 1, data: o.data, editedAt: o.editedAt });
    return { ok: true, data: { saved: ops.length, older: 0, olderIds: [] } };
  },
  get: async (afterKind: string, afterId: string, limit: number) => {
    const items = [...saved.values()].sort((a, b) => (place(a) < place(b) ? -1 : 1)).filter((r) => place(r) > place({ kind: afterKind, id: afterId })).slice(0, limit);
    const last = items[items.length - 1];
    return { ok: true, data: { items, rows: items.length, last: last ? { kind: last.kind, id: last.id } : null } };
  },
};

/** A phone with a finished setup, signed in to the same account. */
async function phone(): Promise<typeof import('@/cloud/copySync')> {
  vi.resetModules();
  db = await bootRealApp();
  h.count = () => db.all('SELECT id FROM workout_sessions').length;
  await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
  await (await import('@/cloud/accountMeta')).setStoredAccount({ userId: 'user-1', email: null, name: null, since: 1 });
  const copy = await import('@/cloud/copySync');
  copy.setCopyApi(api);
  return copy;
}
async function firstPhoneSaves(workouts: number): Promise<void> {
  const copy = await phone();
  for (let i = 0; i < workouts; i++) {
    const at = T + i * DAY;
    db.raw.run('INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source) VALUES (?, ?, ?, ?, ?, ?)', [`w-${i}`, new Date(at).toISOString().slice(0, 10), at, at + 3_600_000, 'push', 'manual']);
    db.raw.run("INSERT INTO set_entries (id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup) SELECT ?, ?, id, 1, 60, 8, 0 FROM exercises WHERE name = 'Barbell Bench Press'", [`s-${i}`, `w-${i}`]);
  }
  await copy.scanCopy(() => T + 5 * DAY);
  expect((await copy.drainCopy(() => T + 5 * DAY)).left).toBe(0);
}
/** The ask starts by itself, next to the bring-back: give it time to start (or not). */
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 50));

beforeEach(() => {
  saved.clear();
  h.asks.length = 0;
});

describe('workouts come back on a new phone', () => {
  it('4 workouts come back: Plus for life is asked once, when they are all in; the next bring-back asks nothing', async () => {
    await firstPhoneSaves(4);
    const copy = await phone();
    const back = await copy.bringBackCopy(() => T + 6 * DAY);
    expect(back).toMatchObject({ ok: true, result: { workouts: 4 } });
    await vi.waitFor(() => expect(h.asks).toEqual([{ reason: 'broughtBack', workoutsHere: 4 }]));
    expect(await copy.bringBackCopy(() => T + 7 * DAY)).toMatchObject({ ok: true, result: { workouts: 0 } });
    await settle();
    expect(h.asks).toHaveLength(1);
  });
  it('an account with a profile and no workout: it comes back, and nothing is asked', async () => {
    await firstPhoneSaves(0);
    expect(saved.size).toBeGreaterThan(0);
    const copy = await phone();
    expect(await copy.bringBackCopy(() => T + 6 * DAY)).toMatchObject({ ok: true, result: { workouts: 0 } });
    await settle();
    expect(h.asks).toEqual([]);
  });
});
