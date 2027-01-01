/**
 * F153 Gym feed: a workout becomes the text of a post, and the text is read back (design D1.2).
 * PURE. Kg is counted here with `barSetKg` alone, and nothing in the input holds the body weight, so a gym mate
 * can never work it out from pull-ups or dips (R-858). No hour of the workout is in the text.
 */
import { MUSCLES, isMuscle, type Muscle } from '@/tracker/catalog/muscles';
import { hasReps } from '@/tracker/engine/logTypes';
import { barSetKg } from '@/tracker/engine/volume';
import { timeOfDayName } from '@/tracker/services/finishCheck';

import {
  FEED_MAX_BODY_BYTES,
  FEED_MAX_EXERCISES,
  FEED_MAX_MUSCLES_CHARS,
  FEED_MAX_SETS,
  type FeedExercise,
  type FeedItem,
  type FeedKind,
  type FeedMuscles,
  type FeedSet,
  type FeedWorkout,
  type FeedWorkoutExercise,
  type FeedWorkoutSet,
} from './feedTypes';

const NAME_MAX = 60;
const KEY_OK = /^[A-Za-z0-9_.-]{1,64}$/;
/** The server's own test of one line (`u`: letters are counted as the server counts them). */
const LINE_OK = /^[^\t\n]{1,60}\t[A-Za-z0-9_.-]{0,64}\t[wrtd]\t[ud]?[+-]?[0-9.]{1,7}(x[0-9]{1,4})?(,[ud]?[+-]?[0-9.]{1,7}(x[0-9]{1,4})?){0,29}$/u;
const SET = /^([ud]?)([+-]?)(\d+(?:\.\d+)?)(?:x(\d{1,4}))?$/;

/** The names the app gives by the time of day ("Evening workout"), taken from the rule itself. */
const TIME_OF_DAY: ReadonlySet<string> = new Set(Array.from({ length: 24 }, (_, h) => timeOfDayName(new Date(2026, 0, 1, h).getTime())));

const finite = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

/** One line, no control characters, at most 60 letters (a letter outside the basic plane is never cut in two). */
function clean(s: string): string {
  const one = (s ?? '').replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim();
  return [...one].slice(0, NAME_MAX).join('').trim();
}

/** The name of the post. A name that the app gave by the time of day becomes "Workout". PURE. */
export function feedName(name: string): string {
  const n = clean(name);
  return !n || TIME_OF_DAY.has(n) ? 'Workout' : n;
}

/** At most 2 decimals and 7 characters, never negative. */
const amount = (n: number): string => String(Math.round(Math.min(9999, Math.abs(n)) * 100) / 100);
const reps = (s: FeedWorkoutSet): number => Math.min(9999, Math.max(0, Math.floor(finite(s.reps))));
const seconds = (s: FeedWorkoutSet): number => Math.min(86400, Math.max(0, Math.round(finite(s.durationSec))));
const metres = (s: FeedWorkoutSet): number => Math.min(999999, Math.max(0, Math.round(finite(s.distanceM))));
const mark = (s: FeedWorkoutSet): string => (s.isWarmup ? 'u' : s.isDrop ? 'd' : '');

/** How this exercise's sets are written, by what they hold. */
function kindOf(ex: FeedWorkoutExercise): FeedKind {
  if (hasReps(ex.logType) && ex.sets.some((s) => reps(s) > 0)) {
    return ex.logType === 'reps' && ex.sets.every((s) => finite(s.weightKg) === 0) ? 'r' : 'w';
  }
  if (ex.logType === 'time') return 't';
  if (ex.logType === 'distance') return 'd';
  // A run: as distance, or as time when more of its sets have only a time.
  const far = ex.sets.filter((s) => metres(s) > 0).length;
  const long = ex.sets.filter((s) => seconds(s) > 0).length;
  if (far === 0) return 't';
  return far >= long ? 'd' : 't';
}

/** The weight of one set with its sign: "12.5", "+10", "-20", "0". */
function weight(ex: FeedWorkoutExercise, s: FeedWorkoutSet): string {
  const kg = finite(s.weightKg);
  if (ex.logType === 'weight_reps') return amount(Math.max(0, kg));
  const n = amount(kg);
  if (n === '0') return '0';
  // As the app shows it: a belt weight on an assisted exercise, or help on a weighted one, is body weight alone.
  if (kg > 0) return ex.logType === 'assisted' ? '0' : `+${n}`;
  return ex.logType === 'weighted' ? '0' : `-${n}`;
}

function setText(ex: FeedWorkoutExercise, kind: FeedKind, s: FeedWorkoutSet): string | null {
  if (kind === 't') return seconds(s) > 0 ? `${mark(s)}${seconds(s)}` : null;
  if (kind === 'd') return metres(s) > 0 ? `${mark(s)}${metres(s)}` : null;
  const r = reps(s);
  if (r === 0) return null;
  return kind === 'r' ? `${mark(s)}${r}` : `${mark(s)}${weight(ex, s)}x${r}`;
}

function lineOf(ex: FeedWorkoutExercise): string | null {
  const name = clean(ex.name);
  if (!name) return null;
  const kind = kindOf(ex);
  const sets = ex.sets.map((s) => setText(ex, kind, s)).filter((s): s is string => s != null);
  if (sets.length === 0) return null;
  const key = ex.key && KEY_OK.test(ex.key) ? ex.key : '';
  return `${name}\t${key}\t${kind}\t${sets.slice(0, FEED_MAX_SETS).join(',')}`;
}

function utf8Bytes(s: string): number {
  let n = 0;
  for (const c of s) {
    const p = c.codePointAt(0)!;
    n += p < 0x80 ? 1 : p < 0x800 ? 2 : p < 0x10000 ? 3 : 4;
  }
  return n;
}

/** The exercises of a workout as the text of a post; '' when no exercise has a done set. PURE. */
export function buildBody(exercises: readonly FeedWorkoutExercise[]): string {
  const out: string[] = [];
  let bytes = 0;
  for (const ex of exercises) {
    if (out.length >= FEED_MAX_EXERCISES) break;
    const line = lineOf(ex);
    if (!line) continue;
    const more = utf8Bytes(line) + (out.length > 0 ? 1 : 0);
    if (bytes + more > FEED_MAX_BODY_BYTES) break;
    bytes += more;
    out.push(line);
  }
  return out.join('\n');
}

/** The muscles of a workout as text, "chest:2,triceps:1": the main ones first; '' for a run. PURE. */
export function buildMuscles(exercises: readonly FeedWorkoutExercise[]): string {
  const level = new Map<Muscle, 1 | 2>();
  for (const ex of exercises) {
    if (!lineOf(ex)) continue;
    for (const m of ex.muscles.primary) level.set(m, 2);
    for (const m of ex.muscles.secondary) if (!level.has(m)) level.set(m, 1);
  }
  let out = '';
  for (const want of [2, 1] as const) {
    for (const m of MUSCLES) {
      // The body drawing has no part for cardio.
      if (m === 'cardio' || level.get(m) !== want) continue;
      const next = `${out ? `${out},` : ''}${m}:${want}`;
      if (next.length > FEED_MAX_MUSCLES_CHARS) return out;
      out = next;
    }
  }
  return out;
}

/** Kg lifted of a post: the weight on the bar, dumbbells, machine or belt, never the body weight. PURE. */
export function feedKg(exercises: readonly FeedWorkoutExercise[]): number {
  let kg = 0;
  for (const ex of exercises) for (const s of ex.sets) kg += barSetKg(s, ex);
  return Math.round(kg * 10) / 10;
}

/** A finished workout as one post for the server; null when it has no done set (then there is no post). PURE. */
export function feedItemFrom(w: FeedWorkout): FeedItem | null {
  const ex = buildBody(w.exercises);
  if (!ex) return null;
  return {
    id: w.id,
    day: w.day,
    name: feedName(w.name),
    // The server refuses a post over these.
    min: Math.min(1440, Math.max(0, Math.round(finite(w.minutes)))),
    kg: Math.min(60_000, feedKg(w.exercises)),
    rec: Math.min(99, Math.max(0, Math.round(finite(w.records)))),
    mus: buildMuscles(w.exercises),
    ex,
  };
}

function readSet(kind: FeedKind, text: string): FeedSet | null {
  const m = SET.exec(text);
  if (!m) return null;
  const n = Number(m[3]);
  const set: FeedSet = { mark: m[1] === 'u' ? 'warmup' : m[1] === 'd' ? 'drop' : null, load: 'none', kg: 0, reps: 0, sec: 0, metres: 0 };
  if (kind === 't') return { ...set, sec: n };
  if (kind === 'd') return { ...set, metres: n };
  if (kind === 'r') return { ...set, reps: n };
  if (m[4] == null) return null;
  return { ...set, load: n === 0 ? 'none' : m[2] === '+' ? 'added' : m[2] === '-' ? 'help' : 'bar', kg: n, reps: Number(m[4]) };
}

/** The exercises and sets in the text of a post; a line that is not right is left out. PURE. */
export function readBody(body: string): FeedExercise[] {
  const out: FeedExercise[] = [];
  for (const line of body.split('\n').slice(0, FEED_MAX_EXERCISES)) {
    if (!LINE_OK.test(line)) continue;
    const [name, key, k, sets] = line.split('\t');
    const kind = k as FeedKind;
    const read = sets.split(',').map((s) => readSet(kind, s)).filter((s): s is FeedSet => s != null);
    if (read.length > 0) out.push({ name, key: key || null, kind, sets: read });
  }
  return out;
}

/** The muscles in the text of a post, ready for `BodyMap` (`levels`). PURE. */
export function readMuscles(muscles: string): FeedMuscles {
  const out: FeedMuscles = new Map();
  for (const part of muscles.split(',')) {
    const [m, n] = part.split(':');
    if (isMuscle(m) && (n === '1' || n === '2')) out.set(m, n === '2' ? 2 : 1);
  }
  return out;
}

/** How many sets the short line of a post counts: without warm-ups, or all when there is nothing else. PURE. */
export function feedSetCount(ex: FeedExercise): number {
  return ex.sets.filter((s) => s.mark !== 'warmup').length || ex.sets.length;
}
