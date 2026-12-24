/**
 * The finish screen's short note — a line of facts under "… done", grounded in the JUST-SAVED
 * workout: an easy week, or its kg lifted against the last workout of its kind. (Its records are
 * the "New records" row's job — never said twice.)
 *
 * Audit Phase 7: while the coach is hidden (owner decision D4) the note is not a coach. No
 * coach voice, no cheering ("Keep feeding it", "Recover hard and it'll show"), and never food,
 * protein or sleep advice while nutrition is hidden (`noteAllowed`). With nothing worth saying
 * it is null and the screen shows no card.
 *
 * Two layers, offline-first:
 *  - `buildSessionNote` is PURE + deterministic. Zero network, works with no key.
 *  - `getCloudCoachNote` is an OPT-IN richer note via Groq. It short-circuits to null BEFORE
 *    any network unless the coach switch is on, the member enabled it (trackerPrefs.coachNotes)
 *    AND a Groq key is set.
 *
 * No frozen file edited, no schema change. Reuses frozen reads only
 * (`getLastSessionOfDayType`) + the ai module's Groq provider for the opt-in path.
 */
import { UNTRUSTED_RULE, fence, stripMarkers } from '@forgeai/theme';

import { DEFAULT_GROQ_MODEL } from '@/ai/models';
import { chatGroq } from '@/ai/providers/groq';
import { FEATURES, type Features } from '@/lib/features';
import { getDb } from '@/db';
import { getLastSessionOfDayType, getSessionDetail } from '@/db/repos/workoutRepo';
import { tinyDateWithYear } from '@/lib/date';
import { MUSCLE_LABEL } from '@/tracker/catalog/muscles';
import { demoSessionIds } from '@/onboarding/db/dataActions';
import { getGroqKey } from '@/lib/keys';
import { kgNum } from '@/lib/format';
import { displayUnits, fmtVol, fmtW, liftedWords, weightUnitOf, type UnitSystem } from '@/lib/units';
import { countWord, usesBannedWord } from '@/lib/words';
import { useSettings } from '@/store/settingsStore';
import type { SessionDetail } from '@/types/models';

import { RECORD_LABEL } from '../engine/records';
import { getTrackerExercisesByIds } from '../db/exerciseInfo';
import { countingChangedNames, exerciseDeltas, explainTotal, type CompareExercise, type ExerciseDelta } from '../lib/workoutCompare';
import { dayTypeLabel } from './finishSummary';
import { fairCompare, kgHero, workingReps, workingSets, type KgHero } from './kgHero';
import { comparesNothing, reasonShows, totalChange } from '../lib/kgVerdict';
import { offKgGrid, shownTotalNoise } from '../lib/kgTarget';
import { shareTotalsOf, type PictureSource, type ShareTotals } from '../share/workoutInput';
import { recordValueText } from './recordText';
import { getSetModesForSessions, withVolume } from './volumeService';
import type { SessionSummaryData } from './finishSummary';
import { useTrackerPrefs } from '../store/trackerPrefsStore';

/**
 * Food, drink and sleep words — advice the note may give only with the nutrition switch on.
 * R-787 (F304, owner 2 Dec 2026): food names too, so "eggs, paneer and dal all help" is dropped like "protein".
 */
const NUTRITION_WORDS =
  /\b(protein|sleep|slept|eat|eating|ate|food|meal|meals|nutrition|calorie|calories|kcal|carb|carbs|diet|hydrate|hydration|water|eggs?|paneer|dal|curd|dahi|chicken|fish|mutton|whey|milk|soya|rajma|chana|sprouts|tofu|oats|rotis?|nuts)\b/i;

/** A note may show: never nutrition or sleep advice while nutrition is hidden. PURE. */
export function noteAllowed(text: string, features: Pick<Features, 'nutrition'> = FEATURES): boolean {
  // C9-6: a reply saying "volume", "PR", "session" or "1RM" is dropped like a food tip.
  if (usesBannedWord(text)) return false;
  return features.nutrition || !NUTRITION_WORDS.test(text);
}

/**
 * The kind of workout the comparison is made with, in plain words ("push workout"), or null
 * when the type says nothing about what was trained — a workout started empty is "full" until
 * it is named, so comparing two of those compares a run with a bench session.
 */
function kindWord(dayType: string): string | null {
  switch (dayType) {
    case 'push':
      return 'push workout';
    case 'pull':
      return 'pull workout';
    case 'legs':
      return 'leg workout';
    case 'upper':
      return 'upper-body workout';
    case 'lower':
      return 'lower-body workout';
    default:
      return null;
  }
}

/**
 * The deterministic note: an easy week > kg lifted against the last workout of the same kind.
 * null when none applies (no card). PURE. `units`: the member's choice — "lb lifted" and pounds
 * under "lb, miles" (review fix: it said "kg lifted" beside a pound total).
 */
export function buildSessionNote(
  data: SessionSummaryData,
  prevSameType: SessionDetail | null,
  units: UnitSystem = displayUnits(),
  /**
   * R-75: the workout compared with, in words ("Pull 1 on 15 Oct"); absent = "your last <kind>"
   * (the last workout of the same kind, as before).
   */
  against?: string | null,
): string | null {
  // Phase 4: a planned easy week — less is the point, not a dip to explain away.
  if (data.easyWeek) {
    return `Easy week: ${countWord(data.workingSetCount, 'working set')} at your usual weights, lighter on purpose.`;
  }

  // Records are NOT repeated here: the hero line already counts them ("1 lift beat its best")
  // and the "New records" row right below lists them (design critique, Oct 2026: the same record
  // showed twice on the finish screen). A record workout falls through to the kg comparison.

  // Kg lifted against the workout compared with (R-75: this routine's last time first).
  const kind = kindWord(data.session.dayType);
  const than = against ?? (kind ? `your previous ${kind}` : null);
  // R-792: the size and direction come from the one verdict module; the words are unchanged.
  const change = than && prevSameType ? totalChange(data.totalVolumeKg, prevSameType.totalVolumeKg) : null;
  if (than && prevSameType && change) {
    const lifted = liftedWords(units);
    const last = fmtVol(prevSameType.totalVolumeKg, units);
    if (change.dir === 'more') return `${change.pct}% more ${lifted} than ${than} (${last}).`;
    if (change.dir === 'less') return `${change.pct}% less ${lifted} than ${than} (${last}).`;
    return `About the same ${lifted} as ${than} (${last}).`;
  }
  return null;
}

export interface CoachNote {
  /** null: nothing worth a card. */
  text: string | null;
  source: 'engine' | 'groq';
  /** R-75: each exercise against the workout compared with (the card opens to them). */
  exercises?: ExerciseDelta[];
  /** R-75: what explains most of the change ("Mostly Barbell Row: 2 sets fewer."). */
  cause?: string | null;
  /** R-147: the finish screen's big "kg lifted vs last time" card (null = no card). */
  hero?: KgHero | null;
  /** R-311 (owner, 3 Nov 2026): the id of the workout compared with, so its line opens it (null = none). */
  againstId?: string | null;
  /**
   * R-726 (F287): the workout compared with is a fair one for the weak-day card: this routine's own last run,
   * or (today has no routine) the last of its kind, at most FAIR_DAYS days old. False with no comparison.
   */
  fair?: boolean;
}

/** R-75: a workout's exercises as the comparison reads them (warm-ups out). PURE. */
export function compareExercises(d: SessionDetail): CompareExercise[] {
  return d.exercises.map((e) => ({
    exerciseId: e.exercise.id,
    name: e.exercise.name,
    volumeKg: e.volumeKg,
    sets: e.sets.filter((x) => !x.isWarmup).map((x) => ({ weightKg: x.weightKg, reps: x.reps })),
  }));
}

/** R-726: which way "previous" was found: this routine's own last run, another routine's, or today has no routine. */
type CompareRoutine = 'same' | 'other' | 'none';

/**
 * R-75 (owner, 22 Oct 2026: "this has to be, I think, folder specific"): the workout to compare with.
 * The last time of THIS routine (the same exercises: a fair total), else the last workout of the same
 * kind in the same folder, else the last workout of the same kind anywhere (as before). With its name
 * in words ("Pull 1 on 15 Oct"); null when there is none. R-726: also how it was found (`routine`).
 */
async function comparisonWorkout(
  data: SessionSummaryData,
): Promise<{ detail: SessionDetail; against: string | null; routine: CompareRoutine } | null> {
  const db = getDb();
  const me = await db.getFirstAsync<{ routine_id: string | null; started_at: number }>(
    'SELECT routine_id, started_at FROM workout_sessions WHERE id = ?',
    [data.session.id],
  );
  const pick = async (sql: string, args: (string | number)[]): Promise<string | null> =>
    (await db.getFirstAsync<{ id: string }>(sql, args))?.id ?? null;
  const routineId = me?.routine_id && me.routine_id !== '' ? me.routine_id : null;
  let id: string | null = null;
  let routine: CompareRoutine = routineId ? 'other' : 'none';
  if (routineId && me) {
    id = await pick(
      `SELECT id FROM workout_sessions WHERE routine_id = ? AND id != ? AND source != 'seed' AND started_at < ?
        ORDER BY started_at DESC LIMIT 1`,
      [routineId, data.session.id, me.started_at],
    );
    if (id) routine = 'same';
    if (!id) {
      id = await pick(
        `SELECT ws.id FROM workout_sessions ws
           JOIN plan_days pd ON pd.id = ws.routine_id
          WHERE pd.plan_id = (SELECT plan_id FROM plan_days WHERE id = ?)
            AND ws.day_type = ? AND ws.id != ? AND ws.source != 'seed' AND ws.started_at < ?
          ORDER BY ws.started_at DESC LIMIT 1`,
        [routineId, data.session.dayType, data.session.id, me.started_at],
      );
    }
  }
  // Launch audit 3 Nov 2026 (#6): the demo's workouts never count as "last time" for the member's own
  // workout. The milestone line leaves them out too (services/milestones.ts), so a member who tried the
  // demo once could see "Your first workout" and a "Last time: ..." line together on one finish screen.
  const demo = await demoSessionIds().catch(() => new Set<string>());
  const mine = !demo.has(data.session.id);
  if (id && mine && demo.has(id)) id = null;
  if (!id && routineId) routine = 'other';
  if (id) {
    const d = await getSessionDetail(id);
    if (!d) return null;
    const [withKg] = await withVolume([d]);
    const named = await db.getFirstAsync<{ title: string | null; routine: string | null }>(
      'SELECT ws.title, (SELECT name FROM plan_days WHERE id = ws.routine_id) AS routine FROM workout_sessions ws WHERE ws.id = ?',
      [id],
    );
    const name = named?.title?.trim() || named?.routine?.trim() || null;
    return { detail: withKg, against: name ? `${name} on ${tinyDateWithYear(d.dateISO)}` : `your workout on ${tinyDateWithYear(d.dateISO)}`, routine };
  }
  // R-792 (release phone run 47600289002, part u344): the last of its kind BEFORE this workout, by start time, so an
  // earlier workout the same day counts. The box and the PREVIOUS column already use it; the old lookup (date only)
  // skipped it and compared a same-day repeat with the day before (Previous: 400 kg next to a box "matched" at 200 kg).
  const prev = me ? await lastSameTypeBefore(data, me.started_at) : await lastSameTypeWithVolume(data);
  if (prev && mine && demo.has(prev.id)) return null;
  return prev ? { detail: prev, against: null, routine } : null;
}

/** R-792: the workout of the same day type that started last before `startedAt` (any day, today included), with its volume. */
async function lastSameTypeBefore(data: SessionSummaryData, startedAt: number): Promise<SessionDetail | null> {
  const row = await getDb().getFirstAsync<{ id: string }>(
    `SELECT id FROM workout_sessions WHERE day_type = ? AND id != ? AND started_at < ?
      ORDER BY started_at DESC LIMIT 1`,
    [data.session.dayType, data.session.id, startedAt],
  );
  if (!row) return null;
  const d = await getSessionDetail(row.id);
  return d ? (await withVolume([d]))[0] : null;
}

/** The previous workout of the same day type, its volume counted by the Phase 2 rule (like today's). */
async function lastSameTypeWithVolume(data: SessionSummaryData): Promise<SessionDetail | null> {
  const prev = await getLastSessionOfDayType(data.session.dayType, data.session.dateISO);
  return prev ? (await withVolume([prev]))[0] : null;
}

/** The deterministic note (fetches the prior same-day-type session); text null = no card. */
export async function getSessionCoachNote(data: SessionSummaryData, targetsMet = false): Promise<CoachNote> {
  // R-75: this routine's last time first (else the folder's, else the last of its kind). If that
  // read ever fails, the note is worked out without it (no comparison).
  let cmp: { detail: SessionDetail; against: string | null; routine: CompareRoutine } | null = null;
  try {
    cmp = await comparisonWorkout(data);
  } catch (e) {
    console.warn('[ForgeErr] finish: the workout to compare with could not be read', e);
    cmp = null;
  }
  // T76 (R-358 family): an exercise whose Counting changed between the two workouts is counted once
  // on one side and twice on the other, so the totals are not compared at all (no "+340 kg more",
  // no "Lighter than last time" and so no sleep or protein line under it). Like a first workout
  // after the change: today's total is the number to beat next time.
  let noiseKg = 0;
  // R-858: the compared workout's share-picture totals (bar kg or reps, never body weight), counted with that
  // workout's own exercise kinds and Counting. G5 review: if those cannot be read, or an exercise of that workout
  // has no known kind, the picture gets no line (two workouts counted by different rules could post a wrong number).
  let shareLast: ShareTotals | null = null;
  if (cmp) {
    try {
      const ids = [...new Set([...data.session.exercises, ...cmp.detail.exercises].map((e) => e.exercise.id))];
      const [setModes, infos] = await Promise.all([
        getSetModesForSessions([data.session.id, cmp.detail.id]),
        getTrackerExercisesByIds(ids),
      ]);
      const current = new Map<string, string>();
      for (const [id, info] of infos) current.set(id, info.loadMode);
      const changed = countingChangedNames(data.session, cmp.detail, setModes, current);
      const lastKinds: Record<string, NonNullable<PictureSource['kinds'][string]>> = {};
      for (const [id, info] of infos) lastKinds[id] = { logType: info.logType, loadMode: info.loadMode };
      const lastMeta: Record<string, NonNullable<PictureSource['setMeta'][string]>> = {};
      for (const e of cmp.detail.exercises) for (const s of e.sets) lastMeta[s.id] = { loadMode: setModes.get(s.id) ?? null };
      const allKinds = { ...data.kinds, ...lastKinds };
      try {
        shareLast = cmp.detail.exercises.every((e) => allKinds[e.exercise.id])
          ? shareTotalsOf({ session: cmp.detail, kinds: allKinds, setMeta: lastMeta })
          : null;
      } catch (e) {
        console.warn('[ForgeErr] finish: the share picture totals of the compared workout could not be counted', e);
        shareLast = null;
      }
      // T76: weights typed as the other unit showed them (off the kg grid) may differ by a hair.
      const MULT: Record<string, number> = { one: 1, both: 2, side: 2, both_side: 4 };
      for (const d of [data.session, cmp.detail]) {
        for (const e of d.exercises) {
          for (const s of e.sets) {
            if (s.isWarmup || !offKgGrid(s.weightKg)) continue;
            noiseKg += shownTotalNoise([{ weightKg: s.weightKg, reps: s.reps }]) * (MULT[setModes.get(s.id) ?? current.get(e.exercise.id) ?? 'one'] ?? 1);
          }
        }
      }
      if (changed.length > 0) {
        console.log(`[ForgeQA] finish: not compared with last time, Counting changed on ${changed.join(', ')}`);
        cmp = null;
      }
    } catch (e) {
      console.warn('[ForgeErr] finish: the Counting of the compared workout could not be read', e);
    }
  }
  // G5 review: a throw here loses only the picture line, never the finish card.
  let shareToday: ShareTotals | null = null;
  try {
    shareToday = shareTotalsOf(data);
  } catch (e) {
    console.warn('[ForgeErr] finish: the share picture totals could not be counted', e);
  }
  const units = displayUnits();
  const text = buildSessionNote(data, cmp?.detail ?? null, units, cmp?.against);
  // R-147: the same workout the line compares with, as the big card at the top.
  const hero = kgHero(
    { kg: data.totalVolumeKg, reps: workingReps(data.session), sets: workingSets(data.session) },
    cmp ? { kg: cmp.detail.totalVolumeKg, reps: workingReps(cmp.detail), sets: workingSets(cmp.detail), against: cmp.against } : null,
    units,
    data.easyWeek,
    noiseKg,
    // R-673 (7h): every target box reached at Finish (held by the saved workout's id).
    targetsMet,
    // R-858: the share picture's line counts the picture's own box (bar kg or reps), never body weight.
    shareToday ? { today: shareToday, last: cmp ? shareLast : null } : undefined,
  );
  const againstId = cmp?.detail.id ?? null;
  // R-726 (F287): the weak-day card shows only after a fair comparison (Legs 1 against Leg 2 is not one).
  const fair = cmp ? fairCompare({ routine: cmp.routine, todayISO: data.session.dateISO, prevISO: cmp.detail.dateISO }) : false;
  // R-792 G5 review: the list and the reason follow the CARD, not the line. An empty workout ('full', no routine)
  // has no line ("your last <kind>" has no kind), yet its card compares, so it gets its list and reason too.
  if (!cmp || data.easyWeek) return { text, source: 'engine', hero, againstId, fair };
  // R-792 (Example B): the card said "A shorter workout than the previous one", so nothing else on the screen
  // compares it: no "45% less kg lifted than ..." line, no exercise list, no reason. (An easy week is never short.)
  if (hero?.verdict && comparesNothing({ tone: hero.verdict })) return { text: null, source: 'engine', hero, againstId, fair };
  const rows = exerciseDeltas(compareExercises(data.session), compareExercises(cmp.detail), (kg) => fmtW(kg, units));
  // R-792: the reason line follows the card's one verdict: always on "more" or "lighter" (a small gain names its
  // reason too), never under "Same as previous", "About the same as previous" or "Every target met.".
  // Slice 3: the row it names shows the same move (one pick for both), never "same"; with no reason, rows as they are.
  const shown = hero?.verdict && reasonShows({ tone: hero.verdict }) ? explainTotal(rows, hero.verdict === 'up' ? 1 : -1) : null;
  return { text, source: 'engine', exercises: shown?.exercises ?? rows, cause: shown?.cause ?? null, hero, againstId, fair };
}

/** Compact, grounded fact sheet handed to Groq — only real numbers, no prose. */
function factSheet(data: SessionSummaryData, prevSameType: SessionDetail | null): string {
  const lines: string[] = [
    `Day type: ${dayTypeLabel(data.session.dayType)}`,
    // C9-6: the facts use the member's words, so the model's reply does too.
    ...(data.easyWeek ? [`This was a planned easy week: half the sets at the usual weights, so fewer ${liftedWords()} is the point.`] : []),
    `${liftedWords(undefined, true)}: ${fmtVol(data.totalVolumeKg)} across ${data.workingSetCount} working sets, ${data.exerciseCount} exercises`,
  ];
  if (data.prs.length > 0) {
    lines.push(
      `Records today: ${data.prs
        .map((p) => `${p.exerciseName} ${kgNum(p.value)} ${weightUnitOf()}${p.kind === 'e1rm' ? ' estimated 1-rep max' : ''}`)
        .join('; ')}`,
    );
  }
  const others = (data.records ?? []).filter((r) => r.kind !== 'weight' && r.kind !== 'e1rm');
  if (others.length > 0) {
    lines.push(
      `Other records today: ${others
        .map((r) => `${r.exerciseName} ${RECORD_LABEL[r.kind].toLowerCase()} ${recordValueText(r, r.info)}`)
        .join('; ')}`,
    );
  }
  const muscles = data.muscles.slice(0, 3).map((m) => MUSCLE_LABEL[m.muscle].toLowerCase());
  if (muscles.length > 0) lines.push(`Top muscles: ${muscles.join(', ')}`);
  if (prevSameType && prevSameType.totalVolumeKg > 0) {
    const pct = Math.round(
      ((data.totalVolumeKg - prevSameType.totalVolumeKg) / prevSameType.totalVolumeKg) * 100,
    );
    lines.push(
      `Vs previous ${dayTypeLabel(data.session.dayType)}: ${pct >= 0 ? '+' : ''}${pct}% ${liftedWords()} (previous was ${fmtVol(prevSameType.totalVolumeKg)})`,
    );
  }
  return lines.join('\n');
}

export const cloudSystem = (): string =>
  // R-795 (A-37): exercise names in the facts can come from a gym-pushed routine or an imported file: fenced data.
  `${UNTRUSTED_RULE}\n` +
  'You are an experienced, encouraging personal trainer. In ONE sentence of at most 28 words, ' +
  'give the member a specific post-workout note grounded ONLY in the facts provided. Reference at ' +
  `least one real number from the facts. Use ${weightUnitOf()}. No emoji, no lists, no invented data. If the facts ` +
  `are thin, keep it short. Say "record", never "PR"; say "${liftedWords()}", never "volume". Say "previous workout", never "last time" or "last workout"; never call the workout "today's".` +
  (FEATURES.nutrition ? '' : ' Never mention food, protein, eating, drinking or sleep.');

/** The user turn: the fact sheet inside one fence (R-795). PURE. */
export function cloudUserText(sheet: string): string {
  return `Facts:\n${fence('data', sheet, 6000)}`;
}

/**
 * OPT-IN richer note via Groq. Returns null (no network attempted) unless the
 * user enabled coach notes AND a Groq key is set; returns null on any error so
 * the caller silently keeps the deterministic line.
 */
export async function getCloudCoachNote(data: SessionSummaryData): Promise<string | null> {
  if (!FEATURES.coach) return null; // the coach is hidden (owner decision D4) — no network
  if (!useTrackerPrefs.getState().coachNotes) return null; // opt-in gate — no network
  const key = await getGroqKey();
  if (!key) return null; // no key → stay offline
  try {
    const prevSameType = await lastSameTypeWithVolume(data);
    const model = useSettings.getState().ai.groqModel || DEFAULT_GROQ_MODEL;
    const turn = await chatGroq(
      { apiKey: key, model },
      cloudSystem(),
      [{ role: 'user', text: cloudUserText(factSheet(data, prevSameType)) }],
      [],
    );
    const text = stripMarkers(turn.text).trim();
    // Nutrition hidden: a reply that strays into food or sleep advice is dropped.
    return text.length > 0 && noteAllowed(text) ? text : null;
  } catch {
    return null; // network/API error → deterministic line stands
  }
}
