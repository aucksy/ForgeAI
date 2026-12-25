/**
 * Volume everywhere — Phase 2. Every screen that shows a volume number reads it through
 * here, so the Home card, History, the finish screen, Progress, the exercise page, the
 * coach and the export all apply the SAME rule (`engine/volume.ts`):
 *   pull-ups and dips count body weight, dumbbells counted "each" count both, time and
 *   distance sets count 0 kg, warm-ups never count.
 *
 * The frozen reads (`getSessionDetail`, `getWeeklyVolume`, `getConsistency`…) still sum
 * `weight × reps`; they stay untouched for their other callers. Here they are either
 * corrected after the fact (session details keep their exact shape, only the volume
 * numbers change) or replaced by an equivalent read.
 */
import { getDb } from '@/db';
import { onWriteFailed, quietSince, writeQueueMark } from '@/db/writeQueue';
import { getSessionDetail } from '@/db/repos/workoutRepo';
import { buildInsight } from '@/engine/insights';
import { computeRecovery } from '@/engine/recovery';
import { addDays, todayISO, weekStartISO } from '@/lib/date';
import type { ConsistencyCell, DashboardData, MuscleGroup, RecoveryStatus, SessionDetail, VolumePoint } from '@/types/models';

import { dataStamp } from '../db/dataStamp';
import { getTrackerExercisesByIds, type TrackerExercise } from '../db/exerciseInfo';
import { historyScopeSql } from '../db/historyScope';
import { getRecentSessionDetailsAndModes } from '../db/sessionDetails';
import { nameKey } from '../plans/todayPlan';
import { isLoadMode, type LoadMode } from '../engine/logTypes';
import {
  barSetKg,
  bodyweightOn,
  missesBodyweight,
  muscleSets,
  setVolumeKg,
  type BodyweightPoint,
  type MuscleSetsSlice,
  type VolumeExercise,
  type VolumeSession,
} from '../engine/volume';
import { setShares } from '../catalog/muscles';
import type { CountedSet } from '../engine/muscleBalance';

export interface VolumeContext {
  bw: BodyweightPoint[];
  exercises: Map<string, TrackerExercise>;
  /** Sets that keep their own counting (logged before the member changed it), by set id. */
  setModes?: Map<string, LoadMode>;
}

/** Body weight entries, oldest first. */
export async function getBodyweightTimeline(): Promise<BodyweightPoint[]> {
  const rows = await getDb().getAllAsync<{ date_iso: string; weight_kg: number }>(
    'SELECT date_iso, weight_kg FROM body_weight ORDER BY date_iso ASC',
  );
  return rows.map((r) => ({ dateISO: r.date_iso, weightKg: r.weight_kg }));
}

/**
 * Sets of these exercises that keep their own counting. Few: only sets logged before the
 * member changed an exercise's counting, and Hevy rows imported into an "each" exercise.
 */
export async function getSetModes(exerciseIds: readonly string[]): Promise<Map<string, LoadMode>> {
  const out = new Map<string, LoadMode>();
  const unique = [...new Set(exerciseIds)];
  for (let i = 0; i < unique.length; i += 400) {
    const chunk = unique.slice(i, i + 400);
    const rows = await getDb().getAllAsync<{ id: string; load_mode: string | null }>(
      `SELECT id, load_mode FROM set_entries
        WHERE load_mode IS NOT NULL AND exercise_id IN (${chunk.map(() => '?').join(', ')})`,
      chunk,
    );
    for (const r of rows) if (isLoadMode(r.load_mode)) out.set(r.id, r.load_mode);
  }
  return out;
}

/** What the volume rule needs for these exercise ids (plus the body-weight timeline). */
export async function getVolumeContext(exerciseIds: readonly string[]): Promise<VolumeContext> {
  const [base, setModes] = await Promise.all([
    getBaseContext(exerciseIds),
    getSetModes(exerciseIds).catch(() => new Map<string, LoadMode>()),
  ]);
  return { ...base, setModes };
}

/**
 * Audit Phase 8 (packet C): sets of these WORKOUTS that keep their own counting — found through
 * the workouts' own sets, where `getSetModes` walked every set of their lifts across all history.
 * The same answer for any set of these workouts.
 */
export async function getSetModesForSessions(sessionIds: readonly string[]): Promise<Map<string, LoadMode>> {
  const out = new Map<string, LoadMode>();
  const unique = [...new Set(sessionIds)];
  for (let i = 0; i < unique.length; i += 400) {
    const chunk = unique.slice(i, i + 400);
    const rows = await getDb().getAllAsync<{ id: string; load_mode: string | null }>(
      `SELECT id, load_mode FROM set_entries
        WHERE load_mode IS NOT NULL AND session_id IN (${chunk.map(() => '?').join(', ')})`,
      chunk,
    );
    for (const r of rows) if (isLoadMode(r.load_mode)) out.set(r.id, r.load_mode);
  }
  return out;
}

/** Raw stored counting values → the valid ones (as `getSetModes` keeps them). PURE. */
export function validSetModes(raw: ReadonlyMap<string, string | null>): Map<string, LoadMode> {
  const out = new Map<string, LoadMode>();
  for (const [id, m] of raw) if (isLoadMode(m)) out.set(id, m);
  return out;
}

/**
 * Audit Phase 8 (packet C): the body-weight timeline and the exercises' settings, kept until
 * anything is saved (`dataStamp`). History read both again for every page of 30 workouts, and
 * Home, Progress and the reports each read them again per call. A kept exercise is only read
 * once; the timeline once per change. Callers get their own copies.
 */
let kept: {
  stamp: string;
  bw: Promise<BodyweightPoint[]>;
  exercises: Map<string, TrackerExercise | null>;
} | null = null;

/** Drop the kept context (tests; a new data source; a failed write). */
export function forgetVolumeContext(): void {
  kept = null;
}

// Audit Phase 8 review: a failed (rolled-back) write — nothing read while it ran is trusted.
onWriteFailed(forgetVolumeContext);

/**
 * The exercises' settings and the body-weight timeline, without the per-set counting lookup
 * (`getSetModes` walks every set of these lifts across all history). For a caller whose rows carry
 * their own counting, as the workout screen's running total (R-688) does.
 */
export async function getBaseContext(exerciseIds: readonly string[]): Promise<Omit<VolumeContext, 'setModes'>> {
  // A write that starts during the read makes what it read unkeepable (its rows may roll back).
  const mark = writeQueueMark();
  const stamp = await dataStamp().catch(() => null);
  if (stamp == null) {
    // Can't tell whether anything changed: read it all, keep nothing.
    const [bw, exercises] = await Promise.all([getBodyweightTimeline(), getTrackerExercisesByIds(exerciseIds)]);
    return { bw, exercises };
  }
  if (!kept || kept.stamp !== stamp) {
    const bw = getBodyweightTimeline();
    kept = { stamp, bw, exercises: new Map() };
    // A failed read is never kept.
    const mine = kept;
    bw.catch(() => {
      if (kept === mine) kept = null;
    });
  }
  const cache = kept;
  const missing = [...new Set(exerciseIds)].filter((id) => !cache.exercises.has(id));
  const [bw, fresh] = await Promise.all([
    cache.bw,
    missing.length > 0 ? getTrackerExercisesByIds(missing) : Promise.resolve(new Map<string, TrackerExercise>()),
  ]);
  if (!quietSince(mark)) {
    // A write ran during the read: hand this read on, keep none of it.
    if (kept === cache) kept = null;
  } else {
    for (const id of missing) cache.exercises.set(id, fresh.get(id) ?? null);
  }
  const exercises = new Map<string, TrackerExercise>();
  for (const id of exerciseIds) {
    const info = cache.exercises.has(id) ? cache.exercises.get(id) : fresh.get(id);
    if (info) exercises.set(id, info);
  }
  return { bw: bw.slice(), exercises };
}

const PLAIN: Omit<VolumeExercise, 'id' | 'muscles'> = { logType: 'weight_reps', loadMode: 'one', bwShare: 0 };

/** A session detail with every volume number recomputed by the Phase 2 rule. PURE. */
export function applyVolume(detail: SessionDetail, ctx: VolumeContext): SessionDetail {
  const body = bodyweightOn(ctx.bw, detail.dateISO);
  const exercises = detail.exercises.map((g) => {
    const info = ctx.exercises.get(g.exercise.id);
    const rule = info ?? PLAIN;
    const volumeKg = g.sets.reduce(
      (sum, s) => sum + setVolumeKg({ ...s, loadMode: ctx.setModes?.get(s.id) ?? null }, rule, body),
      0,
    );
    return { ...g, volumeKg };
  });
  return { ...detail, exercises, totalVolumeKg: exercises.reduce((sum, g) => sum + g.volumeKg, 0) };
}

/** The volume-rule view of a session (for muscle sets and the body-weight hint). PURE. */
export function toVolumeSession(detail: SessionDetail, ctx: VolumeContext): VolumeSession {
  return {
    dateISO: detail.dateISO,
    dayType: detail.dayType,
    exercises: detail.exercises.map((g) => {
      const info = ctx.exercises.get(g.exercise.id);
      const exercise: VolumeExercise = info
        ? { id: info.id, logType: info.logType, loadMode: info.loadMode, bwShare: info.bwShare, muscles: info.muscles }
        : { id: g.exercise.id, ...PLAIN, muscles: { primary: [], secondary: [] } };
      return { exercise, sets: g.sets };
    }),
  };
}

/**
 * Recompute a batch of details (one context read for all of them). `setModes` — the details'
 * own sets' stored counting (`detailsAndModesFor`) — saves looking them up again.
 */
export async function withVolume(
  details: SessionDetail[],
  setModes?: ReadonlyMap<string, string | null>,
): Promise<SessionDetail[]> {
  if (details.length === 0) return details;
  const ids = details.flatMap((d) => d.exercises.map((g) => g.exercise.id));
  const [base, modes] = await Promise.all([
    getBaseContext(ids),
    setModes
      ? Promise.resolve(validSetModes(setModes))
      : getSetModesForSessions(details.map((d) => d.id)).catch(() => new Map<string, LoadMode>()),
  ]);
  const ctx: VolumeContext = { ...base, setModes: modes };
  return details.map((d) => applyVolume(d, ctx));
}

/** The frozen `getSessionDetail`, with Phase 2 volume. */
export async function getSessionDetailWithVolume(id: string): Promise<SessionDetail | null> {
  const d = await getSessionDetail(id);
  if (!d) return null;
  return (await withVolume([d]))[0];
}

/**
 * The frozen `getRecentSessionDetails`, with Phase 2 volume. Audit Phase 8: the same details
 * from three reads (`getRecentSessionDetailsAndModes`), not two per workout.
 */
export async function getRecentSessionDetailsWithVolume(limit: number): Promise<SessionDetail[]> {
  const { details, setModes } = await getRecentSessionDetailsAndModes(limit);
  return withVolume(details, setModes);
}

/** A muscle worked only by timed or distance sets (a plank, a run) still counts as worked. */
const WORKED_TOKEN_KG = 1e-6;

/** Per-session muscle volume (main muscle full, the others half), like the frozen dashboard. */
function muscleVolumesOf(detail: SessionDetail): { muscleGroup: MuscleGroup; volumeKg: number }[] {
  const acc = new Map<MuscleGroup, number>();
  const bump = (m: MuscleGroup, v: number) => acc.set(m, (acc.get(m) ?? 0) + v);
  for (const g of detail.exercises) {
    const v = g.volumeKg > 0 ? g.volumeKg : g.sets.some((s) => !s.isWarmup) ? WORKED_TOKEN_KG : 0;
    bump(g.exercise.muscleGroup, v);
    for (const m of g.exercise.secondaryMuscles) bump(m, v * 0.5);
  }
  return [...acc.entries()].map(([muscleGroup, volumeKg]) => ({ muscleGroup, volumeKg }));
}

/**
 * Home's recovery score by the Phase 2 volume rule: the frozen dashboard's maths, fed
 * Phase 2 session volumes and weeks — pull-ups and dips now mark their muscles as worked,
 * and the "volume is X% above your usual week" note agrees with the Volume card. PURE.
 */
export function phase2Recovery(details: readonly SessionDetail[], weeks: readonly { volumeKg: number }[], today: string): RecoveryStatus {
  const floor = addDays(today, -6);
  const fullWeeks = weeks.slice(0, -1).slice(-4);
  const avgWeeklyVolumeKg = fullWeeks.length > 0 ? fullWeeks.reduce((s, w) => s + w.volumeKg, 0) / fullWeeks.length : 0;
  return computeRecovery({
    todayISO: today,
    recentSessions: details
      .filter((d) => d.dateISO >= floor && d.dateISO <= today)
      .map((d) => ({ dateISO: d.dateISO, dayType: d.dayType, volumeKg: d.totalVolumeKg, muscleVolumes: muscleVolumesOf(d) })),
    avgWeeklyVolumeKg,
  });
}

/** The exercise the frozen insight called flat, if that is what it said. */
function plateauFrom(insight: string): string | null {
  const m = /^(.+) has been flat for three weeks/.exec(insight);
  return m ? m[1] : null;
}

/**
 * Phase 2: the frozen dashboard sums `weight × reps` and counts every stored record. Home
 * (and the coach's snapshot) must show the same volume as every other screen, so its
 * volume numbers, its recovery score and its insight line are recomputed with the one
 * volume rule. Phase 3 (D10): the insight's record count is the LIFTS that beat a best this
 * week by the one record rule (`liftsUp`), never the frozen PR table. PURE.
 */
export function withPhase2Volume(
  raw: DashboardData,
  weeks: { volumeKg: number }[],
  lastWorkoutVolumeKg: number | null,
  today: string,
  extra: {
    /** Lifts that beat a best this week, by the one record rule (null = unknown). */
    liftsUp?: number | null;
    /** Recent sessions with Phase 2 volume, newest first (null = keep the frozen recovery). */
    recentDetails?: readonly SessionDetail[] | null;
  } = {},
): DashboardData {
  const cur = weeks.length > 0 ? weeks[weeks.length - 1].volumeKg : 0;
  const prev = weeks.length > 1 ? weeks[weeks.length - 2].volumeKg : 0;
  const delta = prev > 0 ? Math.round(((cur - prev) / prev) * 100) : cur > 0 ? 100 : 0;
  const todayTrained = raw.lastWorkout?.dateISO === today;
  const streakWeeks = raw.streakWeeks ?? 0;
  let insight: string;
  if (extra.liftsUp != null) {
    // The frozen insight's own inputs, with the one record rule and the new volume.
    insight = buildInsight({
      streakWeeks,
      proteinGapG: Math.round(raw.proteinTargetG - raw.proteinTodayG),
      liftsUp: extra.liftsUp,
      plateauedExercise: plateauFrom(raw.insight),
      weeklyVolumeDeltaPct: delta,
      todayTrained,
    });
  } else {
    // The frozen insight puts records, a plateau and protein ahead of volume; only when it
    // fell through to the volume / streak / rest lines can the new volume change it.
    // (The volume-up line also says "protein", so match the protein lines exactly.)
    const higherPriority = /beat (?:its|their) best|flat for three weeks|protein goal|of protein to go/.test(raw.insight);
    insight = higherPriority
      ? raw.insight
      : buildInsight({
          streakWeeks,
          proteinGapG: 0,
          liftsUp: 0,
          plateauedExercise: null,
          weeklyVolumeDeltaPct: delta,
          todayTrained,
        });
  }
  return {
    ...raw,
    weeklyVolumeKg: cur,
    weeklyVolumeDeltaPct: delta,
    insight,
    ...(extra.liftsUp != null ? { liftsUpThisWeek: extra.liftsUp } : {}),
    recovery: extra.recentDetails ? phase2Recovery(extra.recentDetails, weeks, today) : raw.recovery,
    lastWorkout:
      raw.lastWorkout && lastWorkoutVolumeKg != null ? { ...raw.lastWorkout, volumeKg: lastWorkoutVolumeKg } : raw.lastWorkout,
  };
}

/** Did this session's pull-ups / dips miss out on body weight (none logged yet)? */
export async function sessionMissesBodyweight(detail: SessionDetail): Promise<boolean> {
  const ctx = await getVolumeContext(detail.exercises.map((g) => g.exercise.id));
  return missesBodyweight(toVolumeSession(detail, ctx), ctx.bw);
}

// ---------------------------------------------------------------- ranges

interface RangeRow {
  session_id: string;
  date_iso: string;
  exercise_id: string;
  weight_kg: number;
  reps: number;
  is_warmup: number;
  load_mode: string | null;
}

async function readRange(fromISO: string, toISO: string): Promise<{ rows: RangeRow[]; ctx: VolumeContext }> {
  const rows = await getDb().getAllAsync<RangeRow>(
    `SELECT se.session_id, ws.date_iso AS date_iso, se.exercise_id, se.weight_kg, se.reps, se.is_warmup, se.load_mode
       FROM set_entries se
       JOIN workout_sessions ws ON ws.id = se.session_id
      WHERE ws.date_iso BETWEEN ? AND ?`,
    [fromISO, toISO],
  );
  // Each row carries its own counting (`load_mode`), so the per-set lookup is not needed here.
  const ctx = await getBaseContext([...new Set(rows.map((r) => r.exercise_id))]);
  return { rows, ctx };
}

function rowVolume(r: RangeRow, ctx: VolumeContext): number {
  const info = ctx.exercises.get(r.exercise_id);
  return setVolumeKg(
    { weightKg: r.weight_kg, reps: r.reps, isWarmup: r.is_warmup === 1, loadMode: isLoadMode(r.load_mode) ? r.load_mode : null },
    info ?? PLAIN,
    bodyweightOn(ctx.bw, r.date_iso),
  );
}

/** One workout's totals for the Profile's history chart (redesign R2). */
export interface SessionTotals {
  sessionId: string;
  dateISO: string;
  /** 0 when the workout has no end time (as in the reports). */
  durationSec: number;
  /** By the one volume rule — the same per-set reading as `getWeeklyVolumeKg`. */
  volumeKg: number;
  /** Reps of the working sets (warm-ups never count). */
  reps: number;
  /** R-132: working sets (warm-ups never count; a plank or a run is a set too, as `muscleSets`). */
  sets: number;
}

/**
 * Every workout between two days with its length, kg lifted and reps — two reads (the workouts,
 * their sets), however many workouts. Workouts with no sets are there too (0 kg, 0 reps).
 */
export async function getSessionTotalsBetween(fromISO: string, toISO: string): Promise<SessionTotals[]> {
  const [sessions, { rows, ctx }] = await Promise.all([
    getDb().getAllAsync<{ id: string; date_iso: string; started_at: number; ended_at: number | null }>(
      'SELECT id, date_iso, started_at, ended_at FROM workout_sessions WHERE date_iso BETWEEN ? AND ?',
      [fromISO, toISO],
    ),
    readRange(fromISO, toISO),
  ]);
  const out = new Map<string, SessionTotals>();
  for (const s of sessions) {
    out.set(s.id, {
      sessionId: s.id,
      dateISO: s.date_iso,
      durationSec: s.ended_at != null ? Math.max(0, Math.round((s.ended_at - s.started_at) / 1000)) : 0,
      volumeKg: 0,
      reps: 0,
      sets: 0,
    });
  }
  for (const r of rows) {
    const t = out.get(r.session_id);
    if (!t) continue;
    t.volumeKg += rowVolume(r, ctx);
    if (r.is_warmup !== 1) {
      t.reps += Math.max(0, r.reps);
      t.sets += 1;
    }
  }
  return [...out.values()];
}

/** What the gym leaderboard counts for one workout: the kg on the bar, the dumbbells, the machine or the belt (`barSetKg`). */
export interface LiftedTotals {
  sessionId: string;
  dateISO: string;
  liftedKg: number;
  /** Working sets (warm-ups never count; a plank or a run is a set too). */
  sets: number;
}

/** Every workout between two days that has a working set, by the leaderboard's rule. The member's own totals keep `getSessionTotalsBetween`. */
export async function getLiftedTotalsBetween(fromISO: string, toISO: string): Promise<LiftedTotals[]> {
  const { rows, ctx } = await readRange(fromISO, toISO);
  const out = new Map<string, LiftedTotals>();
  for (const r of rows) {
    if (r.is_warmup === 1) continue;
    const t = out.get(r.session_id) ?? { sessionId: r.session_id, dateISO: r.date_iso, liftedKg: 0, sets: 0 };
    t.liftedKg += barSetKg(
      { weightKg: r.weight_kg, reps: r.reps, isWarmup: false, loadMode: isLoadMode(r.load_mode) ? r.load_mode : null },
      ctx.exercises.get(r.exercise_id) ?? PLAIN,
    );
    t.sets += 1;
    out.set(r.session_id, t);
  }
  return [...out.values()];
}

/**
 * R-132: the newest workout of a routine (any source, so the demo shows it too) with its totals by the
 * same per-set reading as the chart; null when the routine was never done.
 */
export async function getLastRoutineTotals(routineId: string, routineName = ''): Promise<SessionTotals | null> {
  // "Same routine" as the live workout reads it (historyScope): its id, or, for a workout with no known
  // routine (the demo, older imports), the routine's name (phone run 40208458017: the demo's Push Day A
  // read "Your first time doing this workout" after 13 weeks of it).
  const name = nameKey(routineName);
  const scope = historyScopeSql('ws', { routineIds: [routineId], names: name ? [name] : [] });
  const last = await getDb().getFirstAsync<{ id: string; date_iso: string }>(
    // A workout with no working set (started, then left empty) is not "last time".
    `SELECT ws.id, ws.date_iso FROM workout_sessions ws
      WHERE EXISTS (SELECT 1 FROM set_entries se WHERE se.session_id = ws.id AND se.is_warmup != 1) ${scope.sql}
      ORDER BY ws.started_at DESC LIMIT 1`,
    scope.params,
  );
  if (!last) return null;
  const all = await getSessionTotalsBetween(last.date_iso, last.date_iso);
  return all.find((t) => t.sessionId === last.id) ?? null;
}

/**
 * R-499: one read of the volume rule for these exercises, then a counter for any of their sets on any
 * day (that day's body weight on pull-ups and dips; each set counted the exercise's current way, as the
 * Targets and their last sets are both in that counting). The Next line counts its plan and the same
 * exercises' previous sets with it, so both sides follow one rule.
 */
export async function setsKgCounter(
  exerciseIds: readonly string[],
): Promise<(exerciseId: string, sets: readonly { weightKg: number; reps: number }[], dateISO: string) => number> {
  const ctx = await getBaseContext([...new Set(exerciseIds)]);
  return (exerciseId, sets, dateISO) => {
    const rule = ctx.exercises.get(exerciseId) ?? PLAIN;
    const bw = bodyweightOn(ctx.bw, dateISO);
    return sets.reduce((kg, s) => kg + setVolumeKg({ weightKg: s.weightKg, reps: s.reps, isWarmup: false, loadMode: null }, rule, bw), 0);
  };
}


/** Weekly volume, Monday buckets, the trailing `weeks` weeks incl. this one (frozen shape). */
export async function getWeeklyVolumeKg(weeks: number): Promise<VolumePoint[]> {
  if (weeks <= 0) return [];
  const firstWeek = addDays(weekStartISO(todayISO()), -7 * (weeks - 1));
  const buckets = new Map<string, number>();
  for (let i = 0; i < weeks; i++) buckets.set(addDays(firstWeek, i * 7), 0);
  const { rows, ctx } = await readRange(firstWeek, '9999-12-31');
  for (const r of rows) {
    const week = weekStartISO(r.date_iso);
    if (buckets.has(week)) buckets.set(week, (buckets.get(week) ?? 0) + rowVolume(r, ctx));
  }
  return [...buckets.entries()].map(([dateISO, volumeKg]) => ({ dateISO, volumeKg }));
}

/**
 * Every day of the window, ascending; 0 on rest days, else the day's volume quartile
 * 1..4. A day with only timed or distance work is a workout day too: at least level 1.
 */
export async function getConsistencyCells(days: number): Promise<ConsistencyCell[]> {
  if (days <= 0) return [];
  const today = todayISO();
  const from = addDays(today, -(days - 1));
  const { rows, ctx } = await readRange(from, today);
  const sessions = await getDb().getAllAsync<{ date_iso: string }>(
    'SELECT DISTINCT date_iso FROM workout_sessions WHERE date_iso BETWEEN ? AND ?',
    [from, today],
  );
  const trained = new Set(sessions.map((s) => s.date_iso));
  const volumeByDay = new Map<string, number>();
  for (const r of rows) volumeByDay.set(r.date_iso, (volumeByDay.get(r.date_iso) ?? 0) + rowVolume(r, ctx));
  return consistencyLevels(from, days, trained, volumeByDay);
}

/** PURE: quartile levels; trained days are never level 0. */
export function consistencyLevels(
  from: string,
  days: number,
  trained: ReadonlySet<string>,
  volumeByDay: ReadonlyMap<string, number>,
): ConsistencyCell[] {
  const nonZero = [...volumeByDay.values()].filter((v) => v > 0).sort((a, b) => a - b);
  const levelFor = (dateISO: string): ConsistencyCell['level'] => {
    const volume = volumeByDay.get(dateISO) ?? 0;
    if (volume <= 0 || nonZero.length === 0) return trained.has(dateISO) ? 1 : 0;
    let atOrBelow = 0;
    for (const v of nonZero) if (v <= volume) atOrBelow += 1;
    const quartile = Math.ceil((atOrBelow / nonZero.length) * 4);
    return Math.min(4, Math.max(1, quartile)) as ConsistencyCell['level'];
  };
  const cells: ConsistencyCell[] = [];
  for (let i = 0; i < days; i++) {
    const dateISO = addDays(from, i);
    cells.push({ dateISO, level: levelFor(dateISO) });
  }
  return cells;
}

/**
 * R-58: the missing-muscle check's logged sets between two days (inclusive): each working set with
 * its day and its muscle shares (1 main, 0.5 helper), and how many workouts had a working set that
 * is not cardio (the check waits for 4 such workouts).
 */
export async function getBalanceSets(fromISO: string, toISO: string): Promise<{ sets: CountedSet[]; workouts: number }> {
  const { rows, ctx } = await readRange(fromISO, toISO);
  const sets: CountedSet[] = [];
  const workouts = new Set<string>();
  for (const r of rows) {
    if (r.is_warmup === 1) continue;
    const info = ctx.exercises.get(r.exercise_id);
    if (!info) continue;
    const shares = setShares(info.muscles);
    sets.push({ dateISO: r.date_iso, shares });
    if ([...shares.keys()].some((m) => m !== 'cardio')) workouts.add(r.session_id);
  }
  return { sets, workouts: workouts.size };
}

/** Working sets per finer muscle between two days (inclusive). */
export async function getMuscleSetsBetween(fromISO: string, toISO: string): Promise<MuscleSetsSlice[]> {
  const { rows, ctx } = await readRange(fromISO, toISO);
  const bySession = new Map<string, VolumeSession>();
  for (const r of rows) {
    let s = bySession.get(r.session_id);
    if (!s) {
      s = { dateISO: r.date_iso, exercises: [] };
      bySession.set(r.session_id, s);
    }
    const info = ctx.exercises.get(r.exercise_id);
    if (!info) continue;
    let g = s.exercises.find((x) => x.exercise.id === r.exercise_id);
    if (!g) {
      g = {
        exercise: { id: info.id, logType: info.logType, loadMode: info.loadMode, bwShare: info.bwShare, muscles: info.muscles },
        sets: [],
      };
      s.exercises.push(g);
    }
    g.sets.push({ weightKg: r.weight_kg, reps: r.reps, isWarmup: r.is_warmup === 1 });
  }
  return muscleSets([...bySession.values()]);
}
