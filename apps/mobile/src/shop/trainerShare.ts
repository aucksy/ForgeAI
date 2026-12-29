/**
 * F109 "Trainers see their members' progress" (OWNER-INBOX #46, DECIDED 24 Oct 2026: no tick box; one line on
 * the join screen and an off switch, on by default; supabase/migrations/0050_trainer_view.sql). The PURE half:
 *  - the weekly summary this phone sends while "Share my workouts with my trainers" is on (`trainerSummaryFrom`):
 *    workouts and kg lifted per week (12 weeks), the best set of the 5 most-done exercises, the new bests of the
 *    last 30 days (the phone's own "Heaviest weight" records, R-1143), and the day of the last workout. Never body weight, photos, notes or food, and no list
 *    of sets. The kg is counted with `barSetKg` (as for the gym mates): two dumbbells count two times, and the body
 *    weight is never in it, so no one can divide a pull-up's kg back into a body weight;
 *  - the gym's answers read defensively;
 *  - every word a member reads (TRAINER_WORDS, held to the member-words rules by a test).
 * trainerSync.ts sends it (mateShare.ts's sharer decides when) and talks to the server.
 */
import { addDays } from '@/lib/date';

export const TRAINER_WEEKS = 12;
export const TRAINER_BEST = 5;
export const TRAINER_RECORD_DAYS = 30;
export const TRAINER_RECORDS = 5;
const NAME_MAX = 40;

/** Every word a member reads about it. The owner approved them as written, 3 Nov 2026 (#86). */
export const TRAINER_WORDS = {
  // words: owner approved 3 Nov 2026 (#86); "gym and your trainer" R-296
  joinNote: 'Your gym and your trainer see your workouts, so they can help you progress.',
  // words: owner approved 3 Nov 2026 (#86)
  shareSwitch: 'Share my workouts with my trainers',
  // words: owner approved 3 Nov 2026 (#86); "gym and your trainer" R-296; last sentence owner approved 5 Dec 2026
  // ("Yes to new line"): MettleUp's server deletes it, once the phone is online (was "Off: the gym deletes it at once").
  shareCaption:
    'Your gym and your trainer see a weekly summary: how many workouts, kg lifted, your best sets and new bests. Never your body weight, photos or notes. If you switch this off or leave the gym, MettleUp deletes what your trainers can see as soon as your phone is online.',
  // words: owner approved 14 Nov 2026 (R-551), exactly as written; last sentence owner approved 5 Dec 2026 ("Yes to new line"); shown once the gym's server has 0053. The phone sends
  // a year (trainerRecent.ts SHARE_A_YEAR) and never before the day the member joined this gym (trainerSync.ts).
  shareCaptionRecent:
    "Your phone sends your gym your workouts since you joined, up to the last 12 months. For each workout, it sends the day, the workout's name, and, for each exercise, your heaviest set and how many sets you did. It also sends a weekly total of the weight you lifted and your new best lifts. Your gym and your trainers see this as charts, to check that you are getting stronger. They never see your body weight, photos or notes. If you switch this off or leave the gym, MettleUp deletes what your trainers can see as soon as your phone is online.",
  // words: owner approved 3 Nov 2026 (#86)
  yourTrainer: (name: string): string => `Your trainer: ${name}`,
  // words: owner approved 3 Nov 2026 (#86)
  helpButton: 'Ask my trainer for help',
  // words: owner approved 3 Nov 2026 (#86)
  helpSent: 'Sent. Your trainer will get in touch.',
  // words: owner approved 3 Nov 2026 (#86)
  helpAlready: 'Already sent today. Your trainer will get in touch.',
  // words: owner approved 3 Nov 2026 (#86)
  helpFailed: 'Could not send. Check your internet and try again.',
} as const;

/** One working set as this phone reads it (warm-ups already left out). */
export interface TrainerSetRow {
  workoutId: string;
  /** "YYYY-MM-DD". */
  dateISO: string;
  exerciseId: string;
  name: string;
  weightKg: number;
  reps: number;
  /** The kg that this set counts, by `barSetKg` (trainerSync.ts fills it). */
  kg: number;
}

/** One "Heaviest weight" record that the phone itself shows (recordsService), with the set that made it. */
export interface TrainerRecordRow {
  exerciseId: string;
  name: string;
  weightKg: number;
  reps: number;
  /** "YYYY-MM-DD". */
  dateISO: string;
}

export interface TrainerWeek {
  /** The week's Monday, "YYYY-MM-DD". */
  w: string;
  /** Workouts that week. */
  n: number;
  /** kg lifted that week (each set counted with `barSetKg`, whole kg). */
  kg: number;
}

export interface TrainerBest {
  n: string;
  w: number;
  r: number;
  /** Workouts with this exercise in the 12 weeks. */
  t: number;
}

export interface TrainerRecord {
  n: string;
  w: number;
  r: number;
  d: string;
}

export interface TrainerSummary {
  weeks: TrainerWeek[];
  best: TrainerBest[];
  records: TrainerRecord[];
  last: string | null;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const finite = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
// Whole characters (release review, 3 Nov): a cut emoji half makes the server refuse the whole summary.
const clean = (s: string): string => Array.from(s.replace(/\s+/g, ' ').trim()).slice(0, NAME_MAX).join('').trim();
const kg1 = (w: number): number => Math.round(Math.min(1000, Math.max(0, finite(w))) * 10) / 10;
const reps = (r: number): number => Math.min(1000, Math.max(0, Math.floor(finite(r))));

/** The Monday of a day's week, "YYYY-MM-DD". PURE. */
export function mondayOf(dayISO: string): string {
  const d = new Date(`${dayISO}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // Monday 0 .. Sunday 6
  return addDays(dayISO, -dow);
}

/** The first day the summary covers: the Monday 11 weeks before this week's. PURE. */
export function trainerFrom(today: string): string {
  return addDays(mondayOf(today), -7 * (TRAINER_WEEKS - 1));
}

/**
 * The summary. `rows`: working sets from `trainerFrom(today)` to today. `newBests`: the phone's own "Heaviest
 * weight" records of the last 30 days, newest first (trainerSync.ts reads them), so the trainer and the member
 * always see the same new bests. PURE.
 */
export function trainerSummaryFrom(rows: readonly TrainerSetRow[], newBests: readonly TrainerRecordRow[], today: string): TrainerSummary {
  const from = trainerFrom(today);
  const ok = rows.filter((r) => ISO_DAY.test(r.dateISO) && r.dateISO >= from && r.dateISO <= today && r.workoutId && r.exerciseId);

  // Weeks: every week of the 12, newest first, even an empty one (the trainer sees the gap).
  const weekWorkouts = new Map<string, Set<string>>();
  const weekKg = new Map<string, number>();
  let last: string | null = null;
  for (const r of ok) {
    const w = mondayOf(r.dateISO);
    if (!weekWorkouts.has(w)) weekWorkouts.set(w, new Set());
    weekWorkouts.get(w)!.add(r.workoutId);
    weekKg.set(w, (weekKg.get(w) ?? 0) + Math.max(0, finite(r.kg)));
    if (!last || r.dateISO > last) last = r.dateISO;
  }
  const weeks: TrainerWeek[] = [];
  for (let i = 0; i < TRAINER_WEEKS; i++) {
    const w = addDays(mondayOf(today), -7 * i);
    weeks.push({ w, n: Math.min(21, weekWorkouts.get(w)?.size ?? 0), kg: Math.min(2000000, Math.round(weekKg.get(w) ?? 0)) });
  }

  // Per exercise: workouts it was in and its best set over the 12 weeks.
  type Ex = { name: string; workouts: Set<string>; best: { w: number; r: number } | null };
  const byEx = new Map<string, Ex>();
  for (const r of ok) {
    const name = clean(r.name ?? '');
    const w = kg1(r.weightKg);
    const rp = reps(r.reps);
    if (!name || (w === 0 && rp === 0)) continue;
    let e = byEx.get(r.exerciseId);
    if (!e) {
      e = { name, workouts: new Set(), best: null };
      byEx.set(r.exerciseId, e);
    }
    e.workouts.add(r.workoutId);
    if (!e.best || w > e.best.w || (w === e.best.w && rp > e.best.r)) e.best = { w, r: rp };
  }

  const best: TrainerBest[] = [...byEx.values()]
    .filter((e) => e.best)
    .sort((a, b) => b.workouts.size - a.workouts.size || a.name.localeCompare(b.name))
    .slice(0, TRAINER_BEST)
    .map((e) => ({ n: e.name, w: e.best!.w, r: e.best!.r, t: Math.min(500, e.workouts.size) }));

  // New bests: the newest record of each exercise. On one day the first of the list wins (it is newest first).
  const newest = new Map<string, TrainerRecord>();
  for (const b of newBests) {
    const n = clean(b.name ?? '');
    const w = kg1(b.weightKg);
    if (!n || w <= 0) continue;
    const have = newest.get(b.exerciseId);
    if (!have || b.dateISO > have.d) newest.set(b.exerciseId, { n, w, r: reps(b.reps), d: b.dateISO });
  }
  const records = [...newest.values()];
  records.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : a.n.localeCompare(b.n)));

  return { weeks, best, records: records.slice(0, TRAINER_RECORDS), last };
}

// ------------------------------------------------------------------ the gym's answers

export interface TrainerStatus {
  shared: boolean;
  /** The trainer's first name, or null (none picked yet). */
  trainer: string | null;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** member_trainer_status's answer; null when it is not one. PURE. */
export function trainerStatusFrom(raw: unknown): TrainerStatus | null {
  const r = Array.isArray(raw) ? raw[0] : raw;
  if (!isObj(r) || r.ok !== true) return null;
  const t = typeof r.trainer === 'string' ? r.trainer.trim().slice(0, 40) : '';
  return { shared: r.shared === true, trainer: t || null };
}

/** member_trainer_help's answer: 'sent', 'already', or null when it is not one. PURE. */
export function trainerHelpFrom(raw: unknown): 'sent' | 'already' | null {
  const r = Array.isArray(raw) ? raw[0] : raw;
  if (!isObj(r) || r.ok !== true) return null;
  return r.already === true ? 'already' : 'sent';
}
