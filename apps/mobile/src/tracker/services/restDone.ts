/**
 * Phase 6, point 4 — "Done" on the rest card: log the next set from the phone's shade, the lock
 * screen or the watch, without opening the app. PURE (the runner is `restDoneRun.ts`).
 *
 *  - `restTarget`: the row the card names ("Bench Press, set 2") and its Done ticks — the first
 *    unticked row after the exercise's last ticked row (a new exercise starts with its warm-up),
 *    else its first unticked working set. A warm-up the member skipped is never gone back to.
 *    The exercise is the one `nextUpLabel` picks (the first, from the one just trained, with an
 *    unticked working set), so the card and the in-app "Next up" agree.
 *  - `cardDoneTarget`: what the card's Done carries — the workout (its start time) and the row's
 *    own keys, so a card left over from another workout or a removed set can never tick a
 *    different row; `open` when the row has nothing to save (no typed numbers, no grey hint):
 *    Done then opens the app on that set instead of ticking. Review fix: also the grey hint the row
 *    showed (`values`), so a tap read after a cold start, before the routine's Targets are
 *    back, can never save last session's numbers instead of the Target: a row whose hint
 *    changed since is opened, never ticked. (Numbers typed into the row still win, as on screen.)
 *  - `decideRestDone`: what a Done tap does once the app reads it (at once, or when it next
 *    starts): tick exactly what the row shows (`setTick.tickValues` with the row's own hint),
 *    open the app on the set ("Add reps first", or its numbers changed since the card), never tick
 *    a tap older than 10 minutes that carries no numbers (R-764: up to 3 hours it opens the set saying
 *    so, 'late'; R-1164: a watch set is saved up to 3 hours, at its own time, with the numbers the watch
 *    showed), stay quiet when that row is already ticked (a second tap, or ticked in the app), or —
 *    the workout ended or changed, the set is gone — save nothing.
 */
import { hasReps, hasWeight, type LogType } from '../engine/logTypes';
import type { DraftExercise, DraftSet, SetFill } from '../store/activeWorkoutStore';
import { boxWeight, shownValues } from './setEntry';
import { missingText, tickValues, type TickMissing } from './setTick';

const KG_PER_LB = 0.45359237;

/**
 * Watch logging (3 Nov 2026): the numbers the member logged on the watch's own Done, as the watch
 * showed them (`unit`), and the effort picked there (null = skipped, or "Track RPE" is off).
 */
export interface WatchLog {
  w: number | null;
  r: number | null;
  rpe: number | null;
  unit: 'kg' | 'lb';
  /** R-674: when he pressed Done on the watch (epoch ms); absent from an older watch app. */
  at?: number;
}

/** A watch log from the phone's message (an object or its JSON); null when it is not one. PURE. */
export function parseWatchLog(raw: unknown): WatchLog | null {
  let v: unknown = raw;
  if (typeof raw === 'string') {
    if (!raw) return null;
    try {
      v = JSON.parse(raw);
    } catch {
      // quiet: a message that is not JSON is simply not a watch log; the caller treats null as "no log".
      return null;
    }
  }
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const num = (x: unknown, min: number, max: number): number | null =>
    typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : null;
  const w = num(o.w, 0, 2000);
  const r = num(o.r, 0, 1000);
  const rpe = num(o.rpe, 1, 10);
  if (w == null && r == null) return null;
  const out: WatchLog = { w, r: r == null ? null : Math.round(r), rpe, unit: o.unit === 'lb' ? 'lb' : 'kg' };
  if (typeof o.at === 'number' && Number.isFinite(o.at) && o.at > 0) out.at = Math.round(o.at);
  return out;
}

/** R-674: a watch Done time older than this is a wrong clock; the rest then starts when the phone hears it. */
export const WATCH_AT_MAX_MS = 10 * 60_000;

/**
 * R-674 (one rest clock): when the rest after a watch Done starts. The watch Done time [at] when it is
 * believable; [now] when there is none, it is after now (the watch clock ahead) or older than WATCH_AT_MAX_MS;
 * null when that rest ([restSec] long) already ran out on the watch. Kotlin twin: WearWire.restStart. PURE.
 */
export function watchRestStart(at: number | undefined | null, now: number, restSec: number | null | undefined): number | null {
  if (at == null || !Number.isFinite(at) || at <= 0 || at > now || now - at > WATCH_AT_MAX_MS) return now;
  if (restSec != null && restSec > 0 && at + restSec * 1000 <= now) return null;
  return at;
}

/** R-1179: the kilos of this row now (typed, else its grey hint), as the watch's box is made from them; null = empty. PURE. */
export function rowKg(s: DraftSet, fill: SetFill | null, lt: LogType): number | null {
  return shownValues(s, fill, lt).weightKg ?? null;
}

/**
 * The boxes a watch log fills on a row of this log type (stored kg). R-1179: a weight that is the one the box showed for
 * the row (`kg`, from `rowKg`) was not changed on the watch: the row keeps its own kilos, as with a tick on the phone. PURE.
 */
export function watchPatch(log: WatchLog, lt: LogType, kg: number | null = null): { weightKg?: number; reps?: number } {
  const out: { weightKg?: number; reps?: number } = {};
  if (hasWeight(lt) && log.w != null) {
    const same = kg != null && Math.abs(boxWeight(kg, log.unit === 'lb' ? 'imperial' : 'metric') - log.w) < 0.001;
    out.weightKg = same ? kg : log.unit === 'lb' ? Math.round(log.w * KG_PER_LB * 1000) / 1000 : log.w;
  }
  if (hasReps(lt) && log.r != null) out.reps = log.r;
  return out;
}

/** The row's grey hint with the watch's numbers over it: what the tick saves (`kg`: see `watchPatch`). PURE. */
function watchFill(log: WatchLog, lt: LogType, fill: SetFill | null, kg: number | null): SetFill | null {
  const p = watchPatch(log, lt, kg);
  if (p.weightKg == null && p.reps == null) return fill;
  // No weight from the watch: never invent 0 kg. The weight comes from the row or its hint, exactly as a tick on
  // the phone; an empty box with no hint comes back as "weight missing", so the phone opens the row.
  if (hasWeight(lt) && p.weightKg == null) return fill;
  return { ...(fill ?? { weightKg: 0, reps: 0 }), weightKg: p.weightKg ?? fill?.weightKg ?? 0, reps: p.reps ?? fill?.reps ?? 0 };
}

/**
 * A Done tap older than this is late: the row's hint of now is never saved for it (the numbers may be wrong by
 * now). R-1164: a watch set is still saved up to LATE_MAX_AGE_MS, only with the numbers the watch showed.
 */
export const DONE_MAX_AGE_MS = 10 * 60_000;
/**
 * A Done tap older than DONE_MAX_AGE_MS and at most this old: a watch set is saved with its own numbers and its
 * own time, and starts no rest (R-1164); a tap that carries no numbers opens its set with a short "not saved"
 * note ('late') instead of vanishing without a word (R-764, D-46). Older than this it is dropped quietly.
 */
export const LATE_MAX_AGE_MS = 3 * 60 * 60_000;

/** The row a rest card names and its Done ticks. */
export interface RestTarget {
  exKey: string;
  setKey: string;
  /** "Bench Press, set 2" / "Squat, warm-up 1". */
  label: string;
}

/** What the card's Done button carries (handed to the native card). */
export interface CardDone {
  /** The workout's start time (epoch ms): its identity. */
  workout: number;
  exKey: string;
  setKey: string;
  /** True: the row has nothing to save, so Done opens the app on it. */
  open: boolean;
  /** The row's grey hint when the card was posted (`hintSignature`); null with `open`. */
  values: string | null;
}

/** A Done tap as the phone kept it. */
export interface DoneRequest {
  workout: number;
  exKey: string;
  setKey: string;
  /** The rest's end when the button was posted (kept for the record). */
  endsAt: number;
  /** When it was tapped (epoch ms). */
  at: number;
  open: boolean;
  label: string | null;
  /** The row's hint when the card was posted (`hintSignature`); null = not carried ("open" Done). */
  values: string | null;
  /** Watch logging: the numbers (and effort) logged on the watch's own Done; absent = a plain Done. */
  log?: WatchLog | null;
}

/** The grey hint a row shows (`fillForSet` with the card's Target). */
export type RowFill = (ex: DraftExercise, setKey: string) => SetFill | null;

export type DoneStep =
  /** Too old: dropped without a word. */
  | { do: 'ignore' }
  /** The card no longer fits the workout: save nothing, at most open the app. */
  | { do: 'stale' }
  /** That row is already ticked (a second tap, or ticked in the app): nothing to do or say. */
  | { do: 'already' }
  /** R-764: a tap read too late to tick, with no numbers of its own: open the set saying it was not saved (never ticked). */
  | { do: 'late'; exKey: string; setKey: string }
  /** `late` (R-1164): a watch set read more than 10 minutes later: saved at its own time, and no rest starts. */
  | { do: 'tick'; exKey: string; setKey: string; fill: SetFill | null; log?: WatchLog | null; late?: true }
  | { do: 'open'; exKey: string; setKey: string; missing: TickMissing | null; text: string | null };

/**
 * "Bench Press, set 2" (warm-ups and drops not counted: rows 1, D, 2, R-660 2.4), "Bench Press, drop set 1" or
 * "Bench Press, warm-up 1".
 */
export function rowLabel(ex: DraftExercise, setKey: string): string | null {
  let warm = 0;
  let work = 0;
  let drops = 0;
  for (const s of ex.sets) {
    if (s.isWarmup) warm += 1;
    else if (s.setType === 'drop') drops += 1;
    else work += 1;
    if (s.key === setKey) {
      return s.isWarmup ? `${ex.name}, warm-up ${warm}` : s.setType === 'drop' ? `${ex.name}, drop set ${drops}` : `${ex.name}, set ${work}`;
    }
  }
  return null;
}

/** R-1179: "Bench Press, set 2" for a note: the set first, then the name. Twin: RestWords.waitingNote (Kotlin). PURE. */
export function noteParts(label: string | null): { set: string; name: string } {
  const full = label?.trim() ?? '';
  const m = /^(.*), ((?:set|drop set|warm-up) \d+)$/.exec(full);
  if (!m) return { set: 'Your set', name: full };
  return { set: m[2][0].toUpperCase() + m[2].slice(1), name: m[1] };
}

function nextRow(ex: DraftExercise): DraftSet | null {
  let last = -1;
  ex.sets.forEach((s, i) => {
    if (s.done) last = i;
  });
  for (let i = last + 1; i < ex.sets.length; i += 1) {
    if (!ex.sets[i].done) return ex.sets[i];
  }
  return ex.sets.find((s) => !s.done && !s.isWarmup) ?? null;
}

/** The row the card names next, from the exercise just trained (or its superset partner). */
export function restTarget(exercises: readonly DraftExercise[], fromExKey: string): RestTarget | null {
  const start = exercises.findIndex((e) => e.key === fromExKey);
  if (start < 0) return null;
  const order = [...exercises.slice(start), ...exercises.slice(0, start)];
  for (const ex of order) {
    if (!ex.sets.some((s) => !s.done && !s.isWarmup)) continue;
    const r = nextRow(ex);
    const label = r ? rowLabel(ex, r.key) : null;
    if (r && label) return { exKey: ex.key, setKey: r.key, label };
  }
  return null;
}

type TickCheck = { ok: true; fill: SetFill | null } | { ok: false; missing: TickMissing };

/** "80|8||" (no hint: "none"): the row's grey hint in one string the card carries and compares. */
export function hintSignature(fill: SetFill | null): string {
  if (!fill) return 'none';
  const n = (v: number | null | undefined): string => (v == null ? '' : String(v));
  return `${n(fill.weightKg)}|${n(fill.reps)}|${n(fill.durationSec)}|${n(fill.distanceM)}`;
}

/** Could a tick on this row save something right now (typed numbers, else its grey hint)? */
function checkRow(ex: DraftExercise, s: DraftSet, fillFor: RowFill): TickCheck {
  const fill = fillFor(ex, s.key);
  const out = tickValues(ex.logType ?? 'weight_reps', s, fill);
  return out.ok ? { ok: true, fill } : { ok: false, missing: out.missing };
}

/** The card's Done for `t`, or null (no next row, or no live workout). */
export function cardDoneTarget(
  w: { startedAt: number | null; exercises: readonly DraftExercise[] },
  t: RestTarget | null,
  fillFor: RowFill,
): CardDone | null {
  if (!t || w.startedAt == null) return null;
  const ex = w.exercises.find((e) => e.key === t.exKey);
  const s = ex?.sets.find((x) => x.key === t.setKey);
  if (!ex || !s || s.done) return null;
  const c = checkRow(ex, s, fillFor);
  return { workout: w.startedAt, exKey: t.exKey, setKey: t.setKey, open: !c.ok, values: c.ok ? hintSignature(c.fill) : null };
}

/**
 * v0.37.1 (C1): a "Complete set" / Done tapped while ForgeAI was closed. The phone already started
 * that set's rest and moved its cards on (OfflineTick.kt); the tick waits for the app.
 */
export interface QueuedTick {
  workout: number;
  exKey: string;
  setKey: string;
  /** The numbers the card showed (`hintSignature`), which the tick saves; null = none carried. */
  values: string | null;
  /** When it was tapped (epoch ms). */
  at: number;
  label: string | null;
  /** Watch logging: the numbers (and effort) logged on the watch; absent = the card's numbers. */
  log?: WatchLog | null;
  /** R-1175: the open app put it there (restDoneRun.ts `keepFirst`): the phone started no rest for it. */
  byApp?: true;
}

/** The fill a `hintSignature` stands for ("80|8||" → 80 kg × 8; "none" → null). PURE. */
export function fillFromSignature(sig: string | null): SetFill | null {
  if (sig == null || sig === 'none') return null;
  const [w, r, d, m] = sig.split('|');
  const num = (v: string | undefined): number | null => {
    if (v == null || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const out: SetFill = { weightKg: num(w) ?? 0, reps: num(r) ?? 0 };
  const dur = num(d);
  const dist = num(m);
  if (dur != null) out.durationSec = dur;
  if (dist != null) out.distanceM = dist;
  return out;
}

/**
 * What the app does with a tick the phone queued while it was closed: save exactly the numbers
 * the card showed — even when the row's hint has changed since (a cold start before the Targets
 * are back): the member saw those numbers and the rest already ran — unless the row is already
 * ticked (never twice) or the workout is not that one any more (nothing is saved). Never a rest:
 * the phone started it. PURE.
 */
export function decideQueuedTick(
  q: QueuedTick,
  w: {
    active: boolean;
    startedAt: number | null;
    editingSessionId: string | null;
    pastLog: boolean;
    exercises: readonly DraftExercise[];
  },
): DoneStep {
  if (!w.active || w.editingSessionId != null || w.pastLog || w.startedAt !== q.workout) return { do: 'stale' };
  const ex = w.exercises.find((e) => e.key === q.exKey);
  const s = ex?.sets.find((x) => x.key === q.setKey);
  if (!ex || !s) return { do: 'stale' };
  if (s.done) return { do: 'already' };
  const lt = ex.logType ?? 'weight_reps';
  if (q.log) {
    // Watch logging: the numbers the member chose on the watch, over the card's.
    const kg = rowKg(s, fillFromSignature(q.values), lt);
    const fill = watchFill(q.log, lt, fillFromSignature(q.values), kg);
    const out = tickValues(lt, { ...s, ...watchPatch(q.log, lt, kg) }, fill);
    if (!out.ok) return { do: 'open', exKey: ex.key, setKey: s.key, missing: out.missing, text: missingText(out.missing) };
    return { do: 'tick', exKey: ex.key, setKey: s.key, fill, log: q.log };
  }
  const fill = fillFromSignature(q.values);
  const out = tickValues(lt, s, fill);
  if (!out.ok) return { do: 'open', exKey: ex.key, setKey: s.key, missing: out.missing, text: missingText(out.missing) };
  return { do: 'tick', exKey: ex.key, setKey: s.key, fill };
}

/** What a Done tap does, read against the workout as it is now. */
export function decideRestDone(
  req: DoneRequest,
  w: {
    active: boolean;
    startedAt: number | null;
    editingSessionId: string | null;
    pastLog: boolean;
    exercises: readonly DraftExercise[];
  },
  fillFor: RowFill,
  now: number,
): DoneStep {
  // A clock moved back a lot also reads as "old": never act on a tap from the future.
  const age = now - req.at;
  if (age > LATE_MAX_AGE_MS || req.at - now > 60_000) return { do: 'ignore' };
  const late = age > DONE_MAX_AGE_MS;
  // A late tap whose workout ended, changed or lost the set stays quiet, as before R-764 (no "out of date" word).
  if (!w.active || w.editingSessionId != null || w.pastLog || w.startedAt !== req.workout) return late ? { do: 'ignore' } : { do: 'stale' };
  const ex = w.exercises.find((e) => e.key === req.exKey);
  const s = ex?.sets.find((x) => x.key === req.setKey);
  if (!ex || !s) return late ? { do: 'ignore' } : { do: 'stale' };
  // Already ticked (in the app, or a second tap — a watch can lag behind the newer card): the
  // set IS saved, so nothing is said. Done never moves on to another row by itself.
  if (s.done) return { do: 'already' };
  if (late && !req.log) {
    // R-1164: only the numbers that the watch showed, as for a queued tick: after a cold start the Targets are not back yet.
    const fill = fillFromSignature(req.values);
    if (!req.open && req.values != null && tickValues(ex.logType ?? 'weight_reps', s, fill).ok) {
      return { do: 'tick', exKey: ex.key, setKey: s.key, fill, late: true };
    }
    return { do: 'late', exKey: ex.key, setKey: s.key };
  }
  if (req.log) {
    // Watch logging: the member saw and chose these numbers on the watch, so they are saved as
    // chosen (the row's own hint is not compared): exactly as typing them and ticking on the phone.
    const lt = ex.logType ?? 'weight_reps';
    const shown = fillFromSignature(req.values);
    // R-1274: a box that the watch showed empty stays empty (`none` is a word too). Help and added weight may be empty, so there the hint of now
    // never counts, also not for an open row, which carries no hint. A normal exercise needs a weight: with no word about it the hint of now counts.
    // Late: only the numbers that the watch showed, as for a queued tick; the hint of now can be another one.
    const mayBeEmpty = lt === 'assisted' || lt === 'weighted';
    const hint = late || mayBeEmpty || req.values != null ? shown : fillFor(ex, s.key);
    // R-1179: the box was made from the hint that the card carried; after a cold start the hint of now is last session's.
    const kg = rowKg(s, req.values != null ? shown : hint, lt);
    const fill = watchFill(req.log, lt, hint, kg);
    const out = tickValues(lt, { ...s, ...watchPatch(req.log, lt, kg) }, fill);
    if (!out.ok) return { do: 'open', exKey: ex.key, setKey: s.key, missing: out.missing, text: missingText(out.missing) };
    return { do: 'tick', exKey: ex.key, setKey: s.key, fill, log: req.log, ...(late ? { late: true as const } : {}) };
  }
  const c = checkRow(ex, s, fillFor);
  if (!c.ok) return { do: 'open', exKey: ex.key, setKey: s.key, missing: c.missing, text: missingText(c.missing) };
  // The hint is not the one the card's Done was for (a cold start before the Targets are back
  // shows last session's; or the set above was changed since): open the set, never guess.
  if (req.open || req.values == null || req.values !== hintSignature(c.fill)) {
    return { do: 'open', exKey: ex.key, setKey: s.key, missing: null, text: null };
  }
  return { do: 'tick', exKey: ex.key, setKey: s.key, fill: c.fill };
}
