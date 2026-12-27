/**
 * The AI Fitness OS surface: every read/write the model performs goes through
 * these tools, which hit the exact same repos/services as the UI. Tool results
 * sent back to the model are compact summaries — never raw row dumps.
 */
import * as exerciseRepo from '@/db/repos/exerciseRepo';
import * as nutritionRepo from '@/db/repos/nutritionRepo';
import * as prRepo from '@/db/repos/prRepo';
import * as userRepo from '@/db/repos/userRepo';
import * as workoutRepo from '@/db/repos/workoutRepo';
import { todayISO } from '@/lib/date';
import { fmtInt } from '@/lib/format';
import { getTrackerExercise, getTrackerExercisesByIds } from '@/tracker/db/exerciseInfo';
import { fmtSetCompact, fmtDuration, storedWeight, type LogType } from '@/tracker/engine/logTypes';
import { targetLine } from '@/tracker/engine/progression';
import { getTodaysWorkoutWithTargets } from '@/tracker/services/coachTargets';
import { getExerciseOverview, overviewFacts } from '@/tracker/services/exerciseStats';
import { countWord } from '@/lib/words';
import { getDashboardDataPhase2 } from '@/tracker/services/dashboardPhase2';
import { getMeaningfulPrs, meaningfulPrs } from '@/tracker/services/records';
import { getSessionDetailWithVolume, withVolume } from '@/tracker/services/volumeService';
import type { PlanDayFull } from '@/db/repos/planRepo';
import { cleanWeeklyGoal, useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';
import { readPlanGoal } from '@/tracker/services/planState';
import { getWorkoutCounts } from '@/tracker/services/upNextService';
import { isRepRangeChoice, rangeForRow, type RepRangeChoice } from '@/tracker/engine/repRanges';
import { cvol, cwTight } from '@/ai/unitText';
import * as routineRepo from '@/tracker/db/routineRepo';
import { isRoutineLimitError } from '@/plan/routineLimit';
import { FREE_OWN_ROUTINES } from '@forgeai/theme';
import { getRecentSessionDetailsBatched } from '@/tracker/db/sessionDetails';
import type { ConfirmDeleteView } from '@/components/chat/payload';
import { confirmTitle } from '@/ai/pendingDelete';
import { getSessionSetMeta } from '@/tracker/db/trackerSets';
import type { SetMeta } from '@/tracker/db/trackerSets';
import type {
  DayType,
  Exercise,
  Goal,
  MuscleGroup,
  NutritionDay,
  PersonalRecord,
  SessionDetail,
  UserProfile,
} from '@/types/models';

import type { CoachTool, ToolRunResult } from '@/ai/types';

// ------------------------------------------------------------------ helpers

const DAY_TYPES: DayType[] = ['push', 'pull', 'legs', 'upper', 'lower', 'full', 'rest'];

function asString(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

function asNumber(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return undefined;
}

function asDayType(v: unknown): DayType | undefined {
  const s = asString(v)?.toLowerCase();
  return DAY_TYPES.find((d) => d === s);
}

function titleCase(s: string): string {
  return s
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

const MUSCLE_KEYWORDS: [MuscleGroup, RegExp][] = [
  ['chest', /(chest|bench|pec|fly|flye|push[- ]?up|dips?\b|incline press|decline)/],
  ['back', /(row|pull[- ]?down|pulldown|pull[- ]?up|chin[- ]?up|lat\b|deadlift|back|shrug)/],
  ['shoulders', /(shoulder|ohp|overhead|military|lateral|front raise|rear delt|delt|arnold|face pull)/],
  ['biceps', /(curl|bicep|preacher|hammer)/],
  ['triceps', /(tricep|pushdown|push[- ]?down|skull|kickback|close[- ]?grip|overhead extension)/],
  ['quads', /(squat|leg press|lunge|quad|leg extension|hack|step[- ]?up|bulgarian)/],
  ['hamstrings', /(hamstring|leg curl|rdl|romanian|good morning|nordic)/],
  ['glutes', /(glute|hip thrust|kickback machine|abduction)/],
  ['calves', /(calf|calves|raise machine)/],
  ['core', /(ab\b|abs|crunch|plank|core|sit[- ]?up|leg raise|russian twist|woodchop)/],
  ['forearms', /(forearm|wrist|grip|farmer)/],
];

function guessMuscleGroup(name: string): MuscleGroup {
  const n = name.toLowerCase();
  for (const [group, re] of MUSCLE_KEYWORDS) {
    if (re.test(n)) return group;
  }
  return 'core';
}

function inferDayType(groups: MuscleGroup[]): DayType {
  const push: MuscleGroup[] = ['chest', 'shoulders', 'triceps'];
  const pull: MuscleGroup[] = ['back', 'biceps', 'forearms'];
  const legs: MuscleGroup[] = ['quads', 'hamstrings', 'glutes', 'calves'];
  let p = 0;
  let pl = 0;
  let lg = 0;
  for (const g of groups) {
    if (push.includes(g)) p++;
    else if (pull.includes(g)) pl++;
    else if (legs.includes(g)) lg++;
  }
  const max = Math.max(p, pl, lg);
  if (max === 0) return 'full';
  if (lg === max) return p + pl > 0 ? 'full' : 'legs';
  if (p === max && pl === 0) return 'push';
  if (pl === max && p === 0) return 'pull';
  return 'upper';
}

export type PrWithName = PersonalRecord & { exerciseName: string };

export interface LoggedWorkout {
  detail: SessionDetail;
  newPrs: PrWithName[];
  /** Phase 2: exercises logged by time or distance. Chat can't log those (see chatSets). */
  skipped: string[];
}

/**
 * What a chat-logged "weight × reps" means for an exercise of this type (Phase 2). PURE.
 *  - assisted: the number is the machine's help, stored negative (20 kg of help → −20);
 *  - time / distance: chat can't say how long or how far ("plank 3x45" reads as 3 kg ×
 *    45 reps), so nothing is logged — null — and the reply points to the workout screen;
 *  - everything else as said.
 */
export function chatSets(logType: LogType, sets: readonly WorkoutSetInput[]): WorkoutSetInput[] | null {
  if (logType === 'time' || logType === 'distance' || logType === 'time_distance') return null;
  return sets.map((s) => ({ weightKg: storedWeight(logType, s.weightKg), reps: s.reps }));
}

/** The reply line for exercises chat couldn't log ("" when none). */
export function skippedNote(skipped: readonly string[]): string {
  if (skipped.length === 0) return '';
  const names = skipped.join(', ');
  return skipped.length === 1
    ? `${names} is logged by time or distance — log it from the workout screen.`
    : `${names} are logged by time or distance — log them from the workout screen.`;
}

export interface WorkoutSetInput {
  weightKg: number;
  reps: number;
}

export interface WorkoutExerciseInput {
  name: string;
  sets: WorkoutSetInput[];
}

/**
 * Shared write-path for chat-driven workout logging (cloud tool + localCoach).
 * Resolves names, reuses today's session if one exists, records sets + PRs.
 */
export async function logWorkoutCore(
  exercises: WorkoutExerciseInput[],
  dayType?: DayType,
  dateISO?: string,
): Promise<LoggedWorkout> {
  const day = dateISO ?? todayISO();
  const resolved: { exercise: Exercise; sets: WorkoutSetInput[] }[] = [];
  const skipped: string[] = [];
  for (const input of exercises) {
    const sets = input.sets.filter(
      (s) => s.weightKg >= 0 && s.weightKg <= 500 && s.reps >= 1 && s.reps <= 100,
    );
    if (!sets.length) continue;
    let exercise = await exerciseRepo.findExerciseByName(input.name);
    if (!exercise) {
      exercise = await exerciseRepo.createExercise({
        name: titleCase(input.name.trim()),
        aliases: [input.name.trim().toLowerCase()],
        muscleGroup: guessMuscleGroup(input.name),
        secondaryMuscles: [],
        equipment: 'other',
        isCompound: false,
        incrementKg: 2.5,
      });
    }
    // Phase 2: the exercise's type decides what "20 kg × 8" means (help on an assisted
    // move), and timed / distance exercises can't be logged from a sentence at all.
    const info = await getTrackerExercise(exercise.id).catch(() => null);
    const typed = chatSets(info?.logType ?? 'weight_reps', sets);
    if (!typed) {
      if (!skipped.includes(exercise.name)) skipped.push(exercise.name);
      continue;
    }
    resolved.push({ exercise, sets: typed });
  }
  if (!resolved.length) throw new Error(skipped.length ? skippedNote(skipped) : 'No valid sets to log.');

  const existing = await workoutRepo.getSessionsBetween(day, day);
  // Only fold chat-logged sets into an OPEN chat session for that day — never into
  // a finished manual/seed session (that would silently corrupt its finish summary,
  // day type and duration). Manual sessions are 'manual'; chat sessions stay open
  // (endedAt === null), so this reuses today's running chat log and nothing else.
  let session = existing.find((s) => s.source === 'chat' && s.endedAt == null);
  if (!session) {
    session = await workoutRepo.createSession({
      dateISO: day,
      dayType: dayType ?? inferDayType(resolved.map((r) => r.exercise.muscleGroup)),
      source: 'chat',
    });
  }

  await workoutRepo.addSets(
    session.id,
    resolved.flatMap((r) =>
      r.sets.map((s) => ({ exerciseId: r.exercise.id, weightKg: s.weightKg, reps: s.reps })),
    ),
  );

  const newPrs: PrWithName[] = [];
  const seen = new Set<string>();
  for (const r of resolved) {
    if (seen.has(r.exercise.id)) continue;
    seen.add(r.exercise.id);
    const history = await prRepo.getPrHistory(r.exercise.id);
    for (const pr of history) {
      if (pr.sessionId === session.id) newPrs.push({ ...pr, exerciseName: r.exercise.name });
    }
  }

  // Phase 2: the same volume the workout screens show (body weight on pull-ups, both dumbbells…).
  const detail = await getSessionDetailWithVolume(session.id);
  if (!detail) throw new Error('Could not load the logged workout.');
  return { detail, newPrs: await meaningfulPrs(newPrs).catch(() => newPrs), skipped };
}

export interface NutritionSnapshot {
  day: NutritionDay;
  targets: { calories: number; proteinG: number; carbsG: number; fatG: number };
  remaining: { calories: number; proteinG: number; carbsG: number; fatG: number };
}

/** Day totals + profile targets + remaining (floored at 0 for display sanity). */
export async function nutritionSnapshot(dateISO: string): Promise<NutritionSnapshot> {
  const [day, profile] = await Promise.all([
    nutritionRepo.getNutritionDay(dateISO),
    userRepo.getProfile(),
  ]);
  const targets = {
    calories: profile.calorieTarget,
    proteinG: profile.proteinTargetG,
    carbsG: profile.carbsTargetG,
    fatG: profile.fatTargetG,
  };
  return {
    day,
    targets,
    remaining: {
      calories: Math.max(0, Math.round(targets.calories - day.calories)),
      proteinG: Math.max(0, Math.round(targets.proteinG - day.proteinG)),
      carbsG: Math.max(0, Math.round(targets.carbsG - day.carbsG)),
      fatG: Math.max(0, Math.round(targets.fatG - day.fatG)),
    },
  };
}

export interface WorkoutRangeSummary {
  fromISO: string;
  toISO: string;
  sessions: number;
  totalVolumeKg: number;
  dayTypeCounts: Record<string, number>;
  topExercises: { name: string; volumeKg: number; sets: number }[];
}

/** Compact workout summary for a date range (shared by cloud tool + localCoach). */
export async function summarizeWorkoutRange(
  fromISO: string,
  toISO: string,
): Promise<WorkoutRangeSummary> {
  const sessions = await workoutRepo.getSessionsBetween(fromISO, toISO);
  const dayTypeCounts: Record<string, number> = {};
  const perExercise = new Map<string, { name: string; volumeKg: number; sets: number }>();
  let totalVolumeKg = 0;
  for (const s of sessions) {
    dayTypeCounts[s.dayType] = (dayTypeCounts[s.dayType] ?? 0) + 1;
    const detail = await getSessionDetailWithVolume(s.id);
    if (!detail) continue;
    totalVolumeKg += detail.totalVolumeKg;
    for (const ex of detail.exercises) {
      const cur = perExercise.get(ex.exercise.id) ?? {
        name: ex.exercise.name,
        volumeKg: 0,
        sets: 0,
      };
      cur.volumeKg += ex.volumeKg;
      cur.sets += ex.sets.filter((set) => !set.isWarmup).length;
      perExercise.set(ex.exercise.id, cur);
    }
  }
  const topExercises = [...perExercise.values()]
    .sort((a, b) => b.volumeKg - a.volumeKg)
    .slice(0, 5)
    .map((e) => ({ ...e, volumeKg: Math.round(e.volumeKg) }));
  return {
    fromISO,
    toISO,
    sessions: sessions.length,
    totalVolumeKg: Math.round(totalVolumeKg),
    dayTypeCounts,
    topExercises,
  };
}

function fmtSet(weightKg: number, reps: number): string {
  return `${cwTight(weightKg)} × ${reps}`;
}

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Average working-set RPE for a session (additive column; null when unrecorded). */
function avgRpe(sets: { id: string }[], meta: Record<string, SetMeta>): number | null {
  const rpes = sets
    .map((s) => meta[s.id]?.rpe)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return rpes.length ? r1(rpes.reduce((a, b) => a + b, 0) / rpes.length) : null;
}

function workoutLoggedCardText(detail: SessionDetail, newPrs: PrWithName[]): string {
  const setCount = detail.exercises.reduce(
    (n, e) => n + e.sets.filter((s) => !s.isWarmup).length,
    0,
  );
  const pr = newPrs.length
    ? ` New record${newPrs.length > 1 ? 's' : ''}: ${newPrs
        .map((p) => `${p.exerciseName} ${cwTight(p.value)} (${p.kind === 'e1rm' ? 'estimated 1-rep max' : p.kind})`)
        .join(', ')}.`
    : '';
  return `Logged ${countWord(detail.exercises.length, 'exercise')}, ${countWord(setCount, 'set')} — ${cvol(detail.totalVolumeKg)} lifted.${pr}`;
}

/** Build the 'workout_logged' card (payload = SessionDetail + newPrs). */
export function buildWorkoutLoggedCard(logged: LoggedWorkout): ToolRunResult['card'] {
  return {
    kind: 'workout_logged',
    text: workoutLoggedCardText(logged.detail, logged.newPrs),
    payload: { ...logged.detail, newPrs: logged.newPrs },
  };
}

// -------------------------------------------------- routine (plan-day) helpers

/**
 * Resolve a routine by name — exact, then fuzzy, then by day type. 16 Oct 2026 audit (C3-10):
 * from EVERY folder (the followed one first), as the Routines screen lists them.
 */
async function resolveRoutine(name: string): Promise<PlanDayFull | null> {
  const q = name.trim().toLowerCase();
  if (!q) return null;
  const routines = await routineRepo.listAllRoutines();
  return (
    routines.find((r) => r.name.toLowerCase() === q) ??
    routines.find((r) => r.name.toLowerCase().includes(q) || q.includes(r.name.toLowerCase())) ??
    routines.find((r) => r.dayType === q) ??
    null
  );
}

/**
 * R-795: what a delete tool returns instead of deleting. The card carries the stored id; the member's tap on it is
 * the only delete (ai/pendingDelete.ts). The AI is told not to say it is deleted.
 */
const NEEDS_CONFIRM = 'The member must tap Delete on the card. Do not say it is deleted.';
function confirmDelete(view: ConfirmDeleteView, extra?: Record<string, unknown>): ToolRunResult {
  const what = view.what === 'routine_exercise' ? 'remove' : 'delete';
  return {
    resultForModel: {
      shownCard: `${what} ${view.what.replace('_', ' ')}`,
      name: view.name,
      ...(view.parentName ? { routine: view.parentName } : {}),
      ...(view.dateISO ? { dateISO: view.dateISO } : {}),
      ...(extra ?? {}),
      needsConfirm: NEEDS_CONFIRM,
    },
    card: { kind: 'confirm_delete', text: confirmTitle(view), payload: view },
  };
}

/** Find one exercise inside a routine by name/alias (for update / remove). */
function findRoutineExercise(
  routine: PlanDayFull,
  exName: string,
): PlanDayFull['exercises'][number] | null {
  const q = exName.trim().toLowerCase();
  if (!q) return null;
  return (
    routine.exercises.find((pe) => pe.exercise.name.toLowerCase() === q) ??
    routine.exercises.find((pe) => pe.exercise.aliases.some((a) => a.toLowerCase() === q)) ??
    routine.exercises.find((pe) => pe.exercise.name.toLowerCase().includes(q)) ??
    null
  );
}

/**
 * The reps a routine row is trained at: Settings -> Rep range when it is not "Match my goal"
 * (it then sets every row), else the row's own (16 Oct 2026: the coach saw the stored range).
 */
function repsInUse(pe: PlanDayFull['exercises'][number]): string {
  let choice: RepRangeChoice = 'goal';
  try {
    const c = useTrackerPrefs.getState().repRange;
    if (isRepRangeChoice(c)) choice = c;
  } catch {
    // quiet: an unreadable settings store means the routine's own range, as before
  }
  const r = rangeForRow(pe, pe.exercise, choice);
  return `${r.repRangeMin}-${r.repRangeMax}`;
}

/**
 * 16 Oct 2026 audit (C3-18): the exercises among `routines` logged as a timed hold — their line
 * has no rep range (as on the routine page). A failed read: every line keeps its range.
 */
async function timedIn(routines: readonly PlanDayFull[]): Promise<Set<string>> {
  const ids = [...new Set(routines.flatMap((r) => r.exercises.map((pe) => pe.exerciseId)))];
  if (ids.length === 0) return new Set();
  try {
    const infos = await getTrackerExercisesByIds(ids);
    return new Set([...infos].filter(([, i]) => i.logType === 'time').map(([id]) => id));
  } catch (e) {
    console.warn('[ForgeErr] coach: how the routine exercises are logged could not be read', e);
    return new Set();
  }
}

/** "Bench Press — 3 × 8-12"; a timed hold "Plank — 3 sets". */
function exerciseLine(pe: PlanDayFull['exercises'][number], timed: ReadonlySet<string>): string {
  return timed.has(pe.exerciseId) ? `${pe.exercise.name} — ${countWord(pe.targetSets, 'set')}` : `${pe.exercise.name} — ${pe.targetSets} × ${repsInUse(pe)}`;
}

/** Compact routine summary for tool results. */
async function routineSummary(r: PlanDayFull): Promise<{
  name: string;
  dayType: DayType;
  exercises: string[];
}> {
  const timed = await timedIn([r]);
  return {
    name: r.name,
    dayType: r.dayType,
    exercises: r.exercises.map((pe) => exerciseLine(pe, timed)),
  };
}

const GOALS: Goal[] = ['muscle', 'fat_loss', 'strength', 'general'];

function clampInt(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

// ------------------------------------------------------------------- tools

/**
 * R-1143: the weekly goal (the member's own, else the days the followed plan states) and the workouts since
 * Monday, the two numbers of the Workout tab's "This week" line. null: no goal, or one of the reads failed.
 */
async function weekGoalFacts(): Promise<{ goal: number; workoutsDone: number } | null> {
  try {
    const goal = cleanWeeklyGoal(useTrackerPrefs.getState().weeklyGoal) ?? (await readPlanGoal());
    if (goal == null) return null;
    return { goal, workoutsDone: (await getWorkoutCounts(todayISO())).thisWeek };
  } catch (e) {
    console.warn('[coach] the weekly goal could not be read', e);
    return null;
  }
}

export const COACH_TOOLS: CoachTool[] = [
  {
    name: 'log_workout',
    description:
      'Log a workout the member describes. Pass every exercise with its sets (weight in kg, reps). ' +
      'Unknown exercise names are created automatically. Reuses the existing workout for that day.',
    parameters: {
      type: 'object',
      properties: {
        dayType: {
          type: 'string',
          enum: ['push', 'pull', 'legs', 'upper', 'lower', 'full'],
          description: 'Optional workout day type; inferred from muscle groups when omitted.',
        },
        dateISO: {
          type: 'string',
          description: "Local calendar day 'YYYY-MM-DD'. Omit for today.",
        },
        exercises: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string', description: 'Exercise name as the member said it.' },
              sets: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    weightKg: { type: 'number', description: 'Weight in kg.' },
                    reps: { type: 'integer' },
                  },
                  required: ['weightKg', 'reps'],
                },
              },
            },
            required: ['name', 'sets'],
          },
        },
      },
      required: ['exercises'],
    },
    async execute(args) {
      const rawList = Array.isArray(args.exercises) ? args.exercises : [];
      const exercises: WorkoutExerciseInput[] = [];
      for (const raw of rawList) {
        if (typeof raw !== 'object' || raw === null) continue;
        const obj = raw as Record<string, unknown>;
        const name = asString(obj.name);
        const rawSets = Array.isArray(obj.sets) ? obj.sets : [];
        if (!name) continue;
        const sets: WorkoutSetInput[] = [];
        for (const rs of rawSets) {
          if (typeof rs !== 'object' || rs === null) continue;
          const so = rs as Record<string, unknown>;
          const weightKg = asNumber(so.weightKg);
          const reps = asNumber(so.reps);
          if (weightKg === undefined || reps === undefined) continue;
          sets.push({ weightKg, reps: Math.round(reps) });
        }
        if (sets.length) exercises.push({ name, sets });
      }
      if (!exercises.length) {
        return {
          resultForModel: {
            error: 'No valid exercises/sets provided. Each set needs weightKg and reps.',
          },
        };
      }
      const logged = await logWorkoutCore(exercises, asDayType(args.dayType), asString(args.dateISO));
      return {
        resultForModel: {
          logged: true,
          dateISO: logged.detail.dateISO,
          dayType: logged.detail.dayType,
          totalVolumeKg: Math.round(logged.detail.totalVolumeKg),
          exercises: logged.detail.exercises.map((e) => ({
            name: e.exercise.name,
            sets: e.sets
              .filter((s) => !s.isWarmup)
              .map((s) => fmtSet(s.weightKg, s.reps))
              .join(', '),
          })),
          newPrs: logged.newPrs.map(
            (p) => `${p.exerciseName} ${p.kind} ${cwTight(p.value)} (${fmtSet(p.weightKg, p.reps)})`,
          ),
          ...(logged.skipped.length ? { notLogged: skippedNote(logged.skipped) } : {}),
        },
        card: buildWorkoutLoggedCard(logged),
      };
    },
  },

  {
    name: 'get_todays_workout',
    description:
      "Get today's planned workout with per-exercise progressive-overload targets: last workout, today's target weight/reps and the reason behind it.",
    parameters: { type: 'object', properties: {} },
    async execute() {
      const tw = await getTodaysWorkoutWithTargets();
      return {
        resultForModel: {
          dayName: tw.dayName,
          dayType: tw.dayType,
          headline: tw.headline,
          exercises: tw.targets.map((t) => ({
            name: t.exerciseName,
            last: t.free && !t.off
              ? 'not summarised here (see the exercise history)'
              : t.last
              ? `${
                  t.logType === 'time'
                    ? `${t.last.sets} timed sets`
                    : t.logType === 'assisted'
                      ? `${t.last.topReps} ${t.last.topReps === 1 ? 'rep' : 'reps'} with ${cwTight(Math.abs(t.last.weightKg))} of help`
                      : t.bodyweightOnly
                        ? `${t.last.topReps} ${t.last.topReps === 1 ? 'rep' : 'reps'}`
                        : fmtSet(t.last.weightKg, t.last.topReps)
                } on ${t.last.dateISO}`
              : 'never performed',
            target: t.off
              ? `suggestions are off in Settings: ${targetLine(t)}`
              : t.free
              ? `no target rule for this one: log the ${targetLine(t).toLowerCase()} done`
              : t.logType === 'time'
                ? `${targetLine(t)}, ${t.targetSets} sets`
                : `${targetLine(t)}, ${t.targetSets} sets (range ${t.targetRepsMin}-${t.targetRepsMax})`,
            action: t.off ? 'none' : t.action,
            reason: t.reason,
          })),
        },
        card: { kind: 'workout_plan', text: tw.headline, payload: tw },
      };
    },
  },

  {
    name: 'log_meal',
    description:
      'Log a meal. YOU estimate calories and macros yourself (from the description or photo) and pass the numbers here — this tool only stores them.',
    parameters: {
      type: 'object',
      properties: {
        description: { type: 'string', description: 'Short human description of the meal.' },
        calories: { type: 'number' },
        proteinG: { type: 'number' },
        carbsG: { type: 'number' },
        fatG: { type: 'number' },
        dateISO: { type: 'string', description: "Local day 'YYYY-MM-DD'. Omit for today." },
      },
      required: ['description', 'calories', 'proteinG', 'carbsG', 'fatG'],
    },
    async execute(args) {
      const description = asString(args.description);
      const calories = asNumber(args.calories);
      const proteinG = asNumber(args.proteinG);
      const carbsG = asNumber(args.carbsG);
      const fatG = asNumber(args.fatG);
      if (!description || calories === undefined || proteinG === undefined || carbsG === undefined || fatG === undefined) {
        return {
          resultForModel: {
            error: 'log_meal needs description, calories, proteinG, carbsG and fatG.',
          },
        };
      }
      const meal = await nutritionRepo.logMeal({
        dateISO: asString(args.dateISO) ?? todayISO(),
        description,
        calories: Math.round(calories),
        proteinG: Math.round(proteinG),
        carbsG: Math.round(carbsG),
        fatG: Math.round(fatG),
        source: 'text',
      });
      const snap = await nutritionSnapshot(meal.dateISO);
      return {
        resultForModel: {
          logged: true,
          meal: { description: meal.description, calories: meal.calories, proteinG: meal.proteinG },
          dayTotals: snap.day,
          remaining: snap.remaining,
        },
        card: {
          kind: 'meal_logged',
          text: `${meal.description} — ${fmtInt(meal.calories)} kcal · ${Math.round(meal.proteinG)}g protein`,
          payload: meal,
        },
      };
    },
  },

  {
    name: 'get_nutrition',
    description:
      "Get the member's nutrition for a day: totals eaten, daily targets and what's remaining.",
    parameters: {
      type: 'object',
      properties: {
        dateISO: { type: 'string', description: "Local day 'YYYY-MM-DD'. Omit for today." },
      },
    },
    async execute(args) {
      const dateISO = asString(args.dateISO) ?? todayISO();
      const [snap, meals] = await Promise.all([
        nutritionSnapshot(dateISO),
        nutritionRepo.getMealsForDay(dateISO),
      ]);
      return {
        resultForModel: {
          dateISO,
          eaten: {
            calories: Math.round(snap.day.calories),
            proteinG: Math.round(snap.day.proteinG),
            carbsG: Math.round(snap.day.carbsG),
            fatG: Math.round(snap.day.fatG),
            meals: snap.day.mealCount,
          },
          // Individual meals so the coach can reference/delete a specific one.
          mealsList: meals.slice(0, 25).map((m) => ({
            description: m.description,
            calories: Math.round(m.calories),
            proteinG: Math.round(m.proteinG),
          })),
          targets: snap.targets,
          remaining: snap.remaining,
        },
        card: {
          kind: 'nutrition_summary',
          text: `${fmtInt(snap.day.calories)} / ${fmtInt(snap.targets.calories)} kcal · ${Math.round(snap.day.proteinG)} / ${snap.targets.proteinG}g protein`,
          payload: snap,
        },
      };
    },
  },

  {
    name: 'get_nutrition_range',
    description: 'Get daily nutrition totals and averages across a date range (inclusive).',
    parameters: {
      type: 'object',
      properties: {
        fromISO: { type: 'string', description: "Start day 'YYYY-MM-DD'." },
        toISO: { type: 'string', description: "End day 'YYYY-MM-DD'." },
      },
      required: ['fromISO', 'toISO'],
    },
    async execute(args) {
      const fromISO = asString(args.fromISO);
      const toISO = asString(args.toISO);
      if (!fromISO || !toISO) {
        return { resultForModel: { error: 'get_nutrition_range needs fromISO and toISO.' } };
      }
      const days = await nutritionRepo.getNutritionRange(fromISO, toISO);
      const logged = days.filter((d) => d.mealCount > 0);
      const avg = (sel: (d: NutritionDay) => number) =>
        logged.length ? Math.round(logged.reduce((n, d) => n + sel(d), 0) / logged.length) : 0;
      return {
        resultForModel: {
          fromISO,
          toISO,
          dayCount: days.length,
          daysLogged: logged.length,
          avgPerLoggedDay: {
            calories: avg((d) => d.calories),
            proteinG: avg((d) => d.proteinG),
            carbsG: avg((d) => d.carbsG),
            fatG: avg((d) => d.fatG),
          },
        },
      };
    },
  },

  {
    name: 'get_workout_summary',
    description:
      'Summarise training across a date range (inclusive): workout count, kg lifted (weight × reps, added up), top exercises by kg lifted and day-type mix.',
    parameters: {
      type: 'object',
      properties: {
        fromISO: { type: 'string', description: "Start day 'YYYY-MM-DD'." },
        toISO: { type: 'string', description: "End day 'YYYY-MM-DD'." },
      },
      required: ['fromISO', 'toISO'],
    },
    async execute(args) {
      const fromISO = asString(args.fromISO);
      const toISO = asString(args.toISO);
      if (!fromISO || !toISO) {
        return { resultForModel: { error: 'get_workout_summary needs fromISO and toISO.' } };
      }
      return { resultForModel: await summarizeWorkoutRange(fromISO, toISO) };
    },
  },

  {
    name: 'get_prs',
    description: "List the member's personal records (best weight and best estimated 1-rep max per exercise). Call them records.",
    parameters: { type: 'object', properties: {} },
    async execute() {
      const prs = await getMeaningfulPrs(); // no "Plank 0 kg" or negative assisted records
      return {
        resultForModel: prs.slice(0, 15).map((p) => ({
          exercise: p.exerciseName,
          kind: p.kind,
          valueKg: Math.round(p.value * 10) / 10,
          set: fmtSet(p.weightKg, p.reps),
          dateISO: p.dateISO,
        })),
        card: {
          kind: 'pr_list',
          text: prs.length
            ? `${prs.length} personal records on file.`
            : 'No personal records yet.',
          payload: prs,
        },
      };
    },
  },

  {
    name: 'get_exercise_stats',
    description:
      'Get progress stats for one exercise by name: best set, estimated 1-rep max, averages and recent trend.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Exercise name (aliases and Hinglish names work).' },
      },
      required: ['name'],
    },
    async execute(args) {
      const name = asString(args.name);
      if (!name) return { resultForModel: { error: 'get_exercise_stats needs a name.' } };
      const exercise = await exerciseRepo.findExerciseByName(name);
      if (!exercise) {
        return { resultForModel: { error: `No exercise found matching "${name}".` } };
      }
      // Phase 2: timed, distance, bodyweight-reps and assisted exercises have their own
      // numbers (longest hold, best pace, most reps, least help).
      const overview = await getExerciseOverview(exercise.id).catch(() => null);
      if (overview && !overview.weightStats) {
        return {
          resultForModel: {
            name: overview.exercise.name,
            loggedAs: overview.exercise.logType,
            sessionsCount: overview.history.length,
            ...Object.fromEntries(overviewFacts(overview).map((t) => [t.label, t.value])),
            recentSessions: overview.history.slice(0, 5).map((h) => ({
              dateISO: h.dateISO,
              sets: h.sets
                .filter((s) => !s.isWarmup)
                .map((s) => fmtSetCompact(s, overview.exercise.logType, overview.exercise.distUnit))
                .join(', '),
            })),
          },
        };
      }
      // No fallback to the frozen weight × reps stats: they'd disagree with every screen.
      if (!overview?.weightStats) {
        return { resultForModel: { error: `Could not read the stats for ${exercise.name} right now.` } };
      }
      const stats = overview.weightStats;
      // RPE-aware: attach each recent session's average working-set RPE (opt-in
      // additive column; null when the member never logged RPE). Keyed by session
      // so same-day sessions don't collide.
      const recentHistory = stats.history.slice(0, 5); // newest first
      const rpeBySession = new Map<string, number | null>();
      await Promise.all(
        recentHistory.map(async (h) => {
          const meta = await getSessionSetMeta(h.sessionId);
          rpeBySession.set(h.sessionId, avgRpe(h.sets, meta));
        }),
      );
      // `progress` is `history` in chronological order (1:1 reverse), so align the
      // newest 5 progress points to the same sessions BY INDEX — robust to two
      // sessions on one calendar date (a date-keyed join would collide/overwrite).
      const chrono = [...recentHistory].reverse(); // oldest→newest, matches progress tail
      const recent = stats.progress.slice(-5);
      return {
        resultForModel: {
          name: stats.exercise.name,
          muscleGroup: stats.exercise.muscleGroup,
          sessionsCount: stats.sessionsCount,
          bestSet: stats.bestSet
            ? `${fmtSet(stats.bestSet.weightKg, stats.bestSet.reps)} on ${stats.bestSet.dateISO}`
            : null,
          prE1rmKg: stats.prE1rmKg !== null ? r1(stats.prE1rmKg) : null,
          avgWeightKg: stats.avgWeightKg !== null ? r1(stats.avgWeightKg) : null,
          avgReps: stats.avgReps !== null ? r1(stats.avgReps) : null,
          recentSessions: recent.map((p, i) => ({
            dateISO: p.dateISO,
            topWeightKg: p.topWeightKg,
            e1rmKg: r1(p.e1rmKg),
            volumeKg: Math.round(p.volumeKg),
            avgRpe: rpeBySession.get(chrono[i]?.sessionId ?? '') ?? null,
          })),
        },
      };
    },
  },

  {
    name: 'log_body_weight',
    description: "Log the member's body weight for a day (kg). Upserts by date.",
    parameters: {
      type: 'object',
      properties: {
        weightKg: { type: 'number', description: 'Body weight in kg.' },
        dateISO: { type: 'string', description: "Local day 'YYYY-MM-DD'. Omit for today." },
      },
      required: ['weightKg'],
    },
    async execute(args) {
      const weightKg = asNumber(args.weightKg);
      if (weightKg === undefined || weightKg < 20 || weightKg > 400) {
        return { resultForModel: { error: 'log_body_weight needs a plausible weightKg.' } };
      }
      const entry = await userRepo.logBodyWeight(asString(args.dateISO) ?? todayISO(), weightKg);
      const history = await userRepo.getBodyWeightHistory(60);
      const prev = history.filter((h) => h.dateISO < entry.dateISO).pop();
      return {
        resultForModel: {
          logged: true,
          dateISO: entry.dateISO,
          weightKg: entry.weightKg,
          changeSinceLastKg: prev ? Math.round((entry.weightKg - prev.weightKg) * 10) / 10 : null,
          lastEntry: prev ? { dateISO: prev.dateISO, weightKg: prev.weightKg } : null,
        },
      };
    },
  },

  {
    name: 'get_routines',
    description:
      "List the member's saved workout routines (every folder, the followed one first): each routine's name, its folder, day type, and its exercises with target sets and rep ranges. Use to answer 'what routines do I have?' or to build a workout from a routine.",
    parameters: { type: 'object', properties: {} },
    async execute() {
      // C3-10: every folder's routines, as the Routines screen lists them.
      const routines = await routineRepo.listAllRoutines();
      const timed = await timedIn(routines);
      return {
        resultForModel: {
          count: routines.length,
          routines: routines.map((d) => ({
            name: d.name,
            folder: d.folderName,
            followed: d.following,
            dayType: d.dayType,
            exerciseCount: d.exercises.length,
            exercises: d.exercises.map((pe) => exerciseLine(pe, timed)),
          })),
        },
      };
    },
  },

  {
    name: 'get_recent_workouts',
    description:
      'Get the most recent logged workouts in detail: date, day type, kg lifted, each exercise with its working sets, average RPE (if recorded), any supersets, and exercise notes. Use for "how did my last workout go?", "did I overreach (RPE)?", or superset questions.',
    parameters: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          description: 'How many recent workouts to return (default 5, max 10).',
        },
      },
    },
    async execute(args) {
      const n = asNumber(args.limit);
      const limit = Math.min(10, Math.max(1, n === undefined ? 5 : Math.round(n)));
      const raw = await getRecentSessionDetailsBatched(limit);
      const sessions = await withVolume(raw).catch(() => raw);
      const kinds = await getTrackerExercisesByIds(sessions.flatMap((s) => s.exercises.map((g) => g.exercise.id))).catch(
        () => new Map(),
      );
      const workouts = await Promise.all(
        sessions.map(async (s) => {
          const meta = await getSessionSetMeta(s.id);
          const exercises = s.exercises.map((g) => {
            const working = g.sets.filter((st) => !st.isWarmup);
            const noteSet = working.find((st) => meta[st.id]?.note?.trim());
            const info = kinds.get(g.exercise.id);
            const lt = info?.logType ?? 'weight_reps';
            return {
              name: g.exercise.name,
              sets: working
                .map((st) =>
                  lt === 'weight_reps'
                    ? fmtSet(st.weightKg, st.reps)
                    : lt === 'time'
                      ? fmtDuration(meta[st.id]?.durationSec ?? 0)
                      : fmtSetCompact(
                          { weightKg: st.weightKg, reps: st.reps, durationSec: meta[st.id]?.durationSec, distanceM: meta[st.id]?.distanceM },
                          lt,
                          info?.distUnit ?? 'km',
                        ),
                )
                .join(', '),
              avgRpe: avgRpe(working, meta),
              note: noteSet ? meta[noteSet.id]?.note ?? null : null,
            };
          });
          // Supersets: group working-set exercise names by their superset_group.
          const groups = new Map<number, Set<string>>();
          for (const g of s.exercises) {
            for (const st of g.sets) {
              if (st.isWarmup) continue;
              const grp = meta[st.id]?.supersetGroup;
              if (grp == null) continue;
              const set = groups.get(grp) ?? new Set<string>();
              set.add(g.exercise.name);
              groups.set(grp, set);
            }
          }
          const supersets = [...groups.values()]
            .map((names) => [...names])
            .filter((names) => names.length > 1);
          return {
            dateISO: s.dateISO,
            dayType: s.dayType,
            volumeKg: Math.round(s.totalVolumeKg),
            exercises,
            ...(supersets.length ? { supersets } : {}),
          };
        }),
      );
      return { resultForModel: { count: workouts.length, workouts } };
    },
  },

  {
    name: 'get_dashboard_snapshot',
    description:
      "Compact snapshot of the member's day and trends (streak, calories/protein vs targets, recovery, strength, weekly kg lifted, body weight, last workout; weekGoal = the weekly goal and the workouts of this week that count for it, the same two numbers as on the Workout tab, null when the member has no goal). Use for open coaching questions.",
    parameters: { type: 'object', properties: {} },
    async execute() {
      // Phase 2: exactly what Home shows (volume, recovery, records, today's Targets).
      const d = await getDashboardDataPhase2();
      const weekGoal = await weekGoalFacts();
      return {
        resultForModel: {
          today: {
            dayName: d.todaysWorkout.dayName,
            headline: d.todaysWorkout.headline,
            exercises: d.todaysWorkout.targets.map((t) => t.exerciseName),
          },
          streakDays: d.streakDays,
          workoutsThisWeek: d.workoutsThisWeek,
          weekGoal,
          calories: { eaten: Math.round(d.caloriesToday), target: d.calorieTarget },
          protein: { eatenG: Math.round(d.proteinTodayG), targetG: d.proteinTargetG },
          recovery: { score: d.recovery.score, label: d.recovery.label, note: d.recovery.note },
          strength: { score: d.strength.score, label: d.strength.label },
          weeklyVolumeKg: Math.round(d.weeklyVolumeKg),
          weeklyVolumeDeltaPct: d.weeklyVolumeDeltaPct,
          bodyWeightKg: d.bodyWeightKg,
          lastWorkout: d.lastWorkout,
          insight: d.insight,
        },
      };
    },
  },

  // ------------------------------------------------- write / edit / delete tools
  // These mutate stored data. R-795: the destructive ones (delete_*, remove_*) never delete: they find the item
  // and return a "Delete this?" card; only the member's tap deletes it (ai/pendingDelete.ts).

  {
    name: 'create_routine',
    description:
      "Create a new empty workout routine (a day in the member's active plan). Add exercises afterwards with add_exercise_to_routine.",
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Routine name, e.g. "Push Day A".' },
        dayType: {
          type: 'string',
          enum: ['push', 'pull', 'legs', 'upper', 'lower', 'full'],
          description: 'Training split for this routine.',
        },
      },
      required: ['name', 'dayType'],
    },
    async execute(args) {
      const name = asString(args.name);
      const dayType = asDayType(args.dayType);
      if (!name || !dayType || dayType === 'rest') {
        return {
          resultForModel: {
            error: 'create_routine needs a name and a dayType (push/pull/legs/upper/lower/full).',
          },
        };
      }
      // Use the returned id (names aren't unique — resolveRoutine could return an
      // older same-named routine).
      let id: string;
      try {
        id = await routineRepo.createRoutine({ name, dayType });
      } catch (e) {
        // R-721: Basic keeps up to 4 routines of the member's own. Say plainly it was NOT made (never "done").
        if (!isRoutineLimitError(e)) throw e;
        return {
          resultForModel: {
            created: false,
            error:
              `Not created: on Basic the member can have up to ${FREE_OWN_ROUTINES} routines of their own and already has ${e.have}. ` +
              'Nothing was deleted. Routines from their gym do not count, and MettleUp Plus (free through a gym that uses MettleUp) has no limit. ' +
              'They can see their plan in Settings, Plan. Offer to add the exercises to one of their existing routines instead.',
          },
        };
      }
      const routine = await routineRepo.getRoutine(id);
      return {
        resultForModel: {
          created: true,
          routine: routine ? await routineSummary(routine) : { name, dayType, exercises: [] },
        },
      };
    },
  },

  {
    name: 'add_exercise_to_routine',
    description:
      "Add an exercise to one of the member's routines (creates the exercise if it doesn't exist). Call get_routines first to use the exact routine name.",
    parameters: {
      type: 'object',
      properties: {
        routineName: { type: 'string', description: 'Routine name as shown by get_routines.' },
        exerciseName: { type: 'string' },
        targetSets: { type: 'integer', description: 'Target working sets (default 3).' },
        repRangeMin: { type: 'integer', description: "Min reps (default: picked from the member's goal and the exercise type)." },
        repRangeMax: { type: 'integer', description: "Max reps (default: picked from the member's goal and the exercise type)." },
      },
      required: ['routineName', 'exerciseName'],
    },
    async execute(args) {
      const routineName = asString(args.routineName);
      const exerciseName = asString(args.exerciseName);
      if (!routineName || !exerciseName) {
        return {
          resultForModel: { error: 'add_exercise_to_routine needs routineName and exerciseName.' },
        };
      }
      const routine = await resolveRoutine(routineName);
      if (!routine) {
        return {
          resultForModel: {
            error: `No routine found named "${routineName}". Use get_routines to list them, or create_routine first.`,
          },
        };
      }
      let exercise = await exerciseRepo.findExerciseByName(exerciseName);
      if (!exercise) {
        exercise = await exerciseRepo.createExercise({
          name: titleCase(exerciseName.trim()),
          aliases: [exerciseName.trim().toLowerCase()],
          muscleGroup: guessMuscleGroup(exerciseName),
          secondaryMuscles: [],
          equipment: 'other',
          isCompound: false,
          incrementKg: 2.5,
        });
      }
      if (routine.exercises.some((pe) => pe.exerciseId === exercise.id)) {
        return {
          resultForModel: {
            error: `"${exercise.name}" is already in "${routine.name}". Use update_routine_exercise to change its sets/reps.`,
          },
        };
      }
      const sets = asNumber(args.targetSets);
      const rmin = asNumber(args.repRangeMin);
      const rmax = asNumber(args.repRangeMax);
      let repMin = rmin !== undefined ? clampInt(rmin, 1, 100) : undefined;
      let repMax = rmax !== undefined ? clampInt(rmax, 1, 100) : undefined;
      if (repMin !== undefined && repMax !== undefined && repMin > repMax) {
        [repMin, repMax] = [repMax, repMin]; // keep min ≤ max
      }
      await routineRepo.addExerciseToRoutine(routine.id, exercise.id, {
        targetSets: sets !== undefined ? clampInt(sets, 1, 20) : undefined,
        repRangeMin: repMin,
        repRangeMax: repMax,
      });
      const updated = await routineRepo.getRoutine(routine.id);
      return {
        resultForModel: { added: exercise.name, routine: updated ? await routineSummary(updated) : null },
      };
    },
  },

  {
    name: 'update_routine_exercise',
    description:
      'Change the target sets and/or rep range of an exercise already in a routine.',
    parameters: {
      type: 'object',
      properties: {
        routineName: { type: 'string' },
        exerciseName: { type: 'string' },
        targetSets: { type: 'integer' },
        repRangeMin: { type: 'integer' },
        repRangeMax: { type: 'integer' },
      },
      required: ['routineName', 'exerciseName'],
    },
    async execute(args) {
      const routineName = asString(args.routineName);
      const exerciseName = asString(args.exerciseName);
      if (!routineName || !exerciseName) {
        return {
          resultForModel: { error: 'update_routine_exercise needs routineName and exerciseName.' },
        };
      }
      const routine = await resolveRoutine(routineName);
      if (!routine) return { resultForModel: { error: `No routine named "${routineName}".` } };
      const pe = findRoutineExercise(routine, exerciseName);
      if (!pe) {
        return { resultForModel: { error: `"${exerciseName}" is not in "${routine.name}".` } };
      }
      const sets = asNumber(args.targetSets);
      const rmin = asNumber(args.repRangeMin);
      const rmax = asNumber(args.repRangeMax);
      if (sets === undefined && rmin === undefined && rmax === undefined) {
        return {
          resultForModel: {
            error: 'Nothing to update — pass targetSets, repRangeMin and/or repRangeMax.',
          },
        };
      }
      // Resolve the effective rep range (falling back to the stored bound) so a
      // partial update can't leave an inverted min > max.
      let effMin = rmin !== undefined ? clampInt(rmin, 1, 100) : pe.repRangeMin;
      let effMax = rmax !== undefined ? clampInt(rmax, 1, 100) : pe.repRangeMax;
      if (effMin > effMax) [effMin, effMax] = [effMax, effMin];
      await routineRepo.updateRoutineExercise(pe.id, {
        targetSets: sets !== undefined ? clampInt(sets, 1, 20) : undefined,
        repRangeMin: rmin !== undefined || rmax !== undefined ? effMin : undefined,
        repRangeMax: rmin !== undefined || rmax !== undefined ? effMax : undefined,
      });
      const updated = await routineRepo.getRoutine(routine.id);
      return {
        resultForModel: {
          updated: pe.exercise.name,
          routine: updated ? await routineSummary(updated) : null,
        },
      };
    },
  },

  {
    name: 'remove_exercise_from_routine',
    description:
      'Ask to remove an exercise from a routine. Never removes by itself: shows the member a card, and only their tap on it removes.',
    parameters: {
      type: 'object',
      properties: {
        routineName: { type: 'string' },
        exerciseName: { type: 'string' },
      },
      required: ['routineName', 'exerciseName'],
    },
    async execute(args) {
      const routineName = asString(args.routineName);
      const exerciseName = asString(args.exerciseName);
      if (!routineName || !exerciseName) {
        return {
          resultForModel: {
            error: 'remove_exercise_from_routine needs routineName and exerciseName.',
          },
        };
      }
      const routine = await resolveRoutine(routineName);
      if (!routine) return { resultForModel: { error: `No routine named "${routineName}".` } };
      const pe = findRoutineExercise(routine, exerciseName);
      if (!pe) {
        return { resultForModel: { error: `"${exerciseName}" is not in "${routine.name}".` } };
      }
      // R-795: the tool only asks. The member's tap on the card removes this one row by its id.
      return confirmDelete({
        what: 'routine_exercise',
        id: pe.id,
        name: pe.exercise.name,
        parentId: routine.id,
        parentName: routine.name,
        state: 'ask',
      });
    },
  },

  {
    name: 'delete_routine',
    description:
      'Ask to delete an entire routine and all its exercises. Never deletes by itself: shows the member a card, and only their tap on it deletes.',
    parameters: {
      type: 'object',
      properties: { routineName: { type: 'string' } },
      required: ['routineName'],
    },
    async execute(args) {
      const routineName = asString(args.routineName);
      if (!routineName) return { resultForModel: { error: 'delete_routine needs routineName.' } };
      const routine = await resolveRoutine(routineName);
      if (!routine) return { resultForModel: { error: `No routine named "${routineName}".` } };
      // R-795: the tool only asks. The member's tap on the card deletes this routine by its id.
      return confirmDelete({
        what: 'routine',
        id: routine.id,
        name: routine.name,
        count: routine.exercises.length,
        state: 'ask',
      });
    },
  },

  {
    name: 'update_targets',
    description:
      "Update the member's profile: display name, primary goal, and/or daily nutrition targets (calories, protein, carbs, fat in grams). Only pass the fields being changed.",
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        goal: { type: 'string', enum: ['muscle', 'fat_loss', 'strength', 'general'] },
        calorieTarget: { type: 'integer' },
        proteinTargetG: { type: 'integer' },
        carbsTargetG: { type: 'integer' },
        fatTargetG: { type: 'integer' },
      },
    },
    async execute(args) {
      const patch: Partial<Omit<UserProfile, 'id'>> = {};
      const name = asString(args.name);
      if (name) patch.name = name;
      const goal = asString(args.goal)?.toLowerCase();
      if (goal && (GOALS as string[]).includes(goal)) patch.goal = goal as Goal;
      const cal = asNumber(args.calorieTarget);
      if (cal !== undefined) patch.calorieTarget = clampInt(cal, 0, 20000);
      const pro = asNumber(args.proteinTargetG);
      if (pro !== undefined) patch.proteinTargetG = clampInt(pro, 0, 1000);
      const carb = asNumber(args.carbsTargetG);
      if (carb !== undefined) patch.carbsTargetG = clampInt(carb, 0, 2000);
      const fat = asNumber(args.fatTargetG);
      if (fat !== undefined) patch.fatTargetG = clampInt(fat, 0, 1000);
      if (Object.keys(patch).length === 0) {
        return {
          resultForModel: {
            error: 'Nothing to update — pass name, goal, or a calorie/protein/carb/fat target.',
          },
        };
      }
      const updated = await userRepo.updateProfile(patch);
      return {
        resultForModel: {
          updated: true,
          profile: {
            name: updated.name,
            goal: updated.goal,
            calorieTarget: updated.calorieTarget,
            proteinTargetG: updated.proteinTargetG,
            carbsTargetG: updated.carbsTargetG,
            fatTargetG: updated.fatTargetG,
          },
        },
      };
    },
  },

  {
    name: 'delete_meal',
    description:
      "Ask to delete a logged meal, identified by a word or two from its description (and optionally the day). Never deletes by itself: shows the member a card, and only their tap on it deletes. Call get_nutrition to see the day's meals.",
    parameters: {
      type: 'object',
      properties: {
        description: {
          type: 'string',
          description: 'A word or phrase from the meal to delete, e.g. "butter chicken".',
        },
        dateISO: { type: 'string', description: "Local day 'YYYY-MM-DD'. Omit for today." },
      },
    },
    async execute(args) {
      const dateISO = asString(args.dateISO) ?? todayISO();
      const query = asString(args.description)?.toLowerCase();
      const meals = await nutritionRepo.getMealsForDay(dateISO);
      if (!meals.length) return { resultForModel: { error: `No meals logged on ${dateISO}.` } };
      let target = meals[0];
      let otherMatches = 0;
      if (query) {
        const matches = meals.filter((m) => m.description.toLowerCase().includes(query));
        if (!matches.length) {
          return {
            resultForModel: {
              error: `No meal matching "${query}" on ${dateISO}.`,
              mealsThatDay: meals.map((m) => m.description),
            },
          };
        }
        target = matches[matches.length - 1]; // most recently logged match
        otherMatches = matches.length - 1;
      } else if (meals.length > 1) {
        return {
          resultForModel: {
            error: `${meals.length} meals logged on ${dateISO} — say which one to delete.`,
            mealsThatDay: meals.map((m) => m.description),
          },
        };
      }
      // R-795: the tool only asks. The member's tap on the card deletes this meal by its id.
      return confirmDelete(
        { what: 'meal', id: target.id, name: target.description, dateISO, state: 'ask' },
        // Let the coach mention the others rather than assume the card covers them all.
        otherMatches > 0
          ? { note: `${otherMatches} other meal(s) also matched "${query}"; the card is for the latest one.` }
          : undefined,
      );
    },
  },

  {
    name: 'delete_session',
    description:
      'Ask to delete a logged workout (all its sets) on a given day. Never deletes by itself: shows the member a card, and only their tap on it deletes. Call get_recent_workouts to see recent workouts and their dates.',
    parameters: {
      type: 'object',
      properties: {
        dateISO: {
          type: 'string',
          description: "Local day 'YYYY-MM-DD' of the workout to delete.",
        },
      },
      required: ['dateISO'],
    },
    async execute(args) {
      const dateISO = asString(args.dateISO);
      if (!dateISO) {
        return { resultForModel: { error: 'delete_session needs the dateISO of the workout.' } };
      }
      const sessions = await workoutRepo.getSessionsBetween(dateISO, dateISO);
      if (!sessions.length) return { resultForModel: { error: `No workout logged on ${dateISO}.` } };
      const target = sessions[sessions.length - 1]; // most recent that day (asc order)
      const detail = await workoutRepo.getSessionDetail(target.id);
      // R-795: the tool only asks. The member's tap deletes by id through deleteSessionAndReconcile
      // (ai/pendingDelete.ts), the same path as the History-screen delete, so records are rebuilt.
      return confirmDelete(
        { what: 'workout', id: target.id, name: target.dayType || 'workout', dateISO, state: 'ask' },
        {
          exercises: detail ? detail.exercises.map((e) => e.exercise.name) : [],
          ...(sessions.length > 1
            ? { note: `${sessions.length} workouts were on ${dateISO}; the card is for the most recent.` }
            : {}),
        },
      );
    },
  },
];
