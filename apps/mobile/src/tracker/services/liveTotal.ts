/**
 * R-688 (F225, owner 18 Nov 2026): the workout screen's running total, "1,470 kg lifted · 3 sets",
 * under the clock, as Hevy shows volume and sets while you train. It is hidden until the first
 * working set is ticked (G5 feel review, 29 Nov 2026): no "0 kg lifted · 0 sets" at the start.
 *
 * Before, the screen had no workout total, and the kg line beside a lift appeared only when that
 * lift had a previous workout to beat. An empty workout of new lifts (every new custom exercise)
 * showed no total anywhere until Finish.
 *
 * One rule with the finish screen, so the two can never disagree:
 *  - the rows are the ones Save writes: in a live workout Finish's own (`draftToRichSets`, ticked
 *    only: a typed but unticked row is out); while correcting a saved workout or logging a past
 *    one, the correction's own (`correctionRows`: every typed row, ticked or not, minus a saved set
 *    the member unticked), so the line equals history after Save;
 *  - each row's kg is `setVolumeKg` (warm-ups never count, drop and failure sets do, pull-ups and
 *    dips add body weight, "each" dumbbells count both, time and distance count 0 kg);
 *  - the body weight is the one on the workout's own day: its START day, as Finish dates it (a
 *    workout that runs past midnight in India belongs to the day it began), or a corrected past
 *    workout's date;
 *  - the words are the finish screen's line (`finishHeadline`): kg, else the distance, else the sets.
 */
import { toISO } from '@/lib/date';
import { fmtVol } from '@/lib/units';
import { countWord } from '@/lib/words';
import type { UnitSystem } from '@/types/models';
import { fmtTotalDistance, type LoadMode, type LogType } from '@/tracker/engine/logTypes';
import { bodyweightOn, setVolumeKg, type BodyweightPoint } from '@/tracker/engine/volume';
import { correctionRows, draftLogType, draftToRichSets } from '@/tracker/services/draftSets';
import { getBaseContext } from '@/tracker/services/volumeService';
import type { DraftExercise } from '@/tracker/store/activeWorkoutStore';

/** How one exercise's sets are counted (its row in the exercises table). */
export interface LiveRule {
  logType: LogType;
  loadMode: LoadMode;
  /** Share of body weight lifted on each rep (1 for pull-ups and dips, else 0). */
  bwShare: number;
}

export interface LiveTotal {
  /** Kg lifted by the ticked working sets. */
  kg: number;
  /** Ticked working sets (warm-ups never count; a plank or a run is a set too). */
  sets: number;
  /** Metres of the ticked working sets. */
  distanceM: number;
}

/**
 * The running total of the working sets Save would write: the ticked ones in a live workout, the
 * correction's rows while `correcting` (an edit of a saved workout, or a past workout being
 * logged). `rules` holds each exercise's saved settings; one not read yet is counted from its card
 * (type and counting as shown), with no body weight. PURE.
 */
export function liveTotal(
  cards: readonly DraftExercise[],
  rules: ReadonlyMap<string, LiveRule>,
  bodyweightKg: number | null,
  opts: { correcting?: boolean } = {},
): LiveTotal {
  // The card's counting wins: changing it on a card saves it for the exercise too (setLoadMode).
  const fromCard = new Map<string, { logType: LogType; loadMode: LoadMode | undefined }>();
  for (const c of cards) if (!fromCard.has(c.exerciseId)) fromCard.set(c.exerciseId, { logType: draftLogType(c), loadMode: c.loadMode });
  let kg = 0;
  let sets = 0;
  let distanceM = 0;
  const rows = opts.correcting ? correctionRows(cards) : draftToRichSets(cards, { tickedOnly: true });
  for (const row of rows) {
    if (row.isWarmup) continue;
    sets += 1;
    const saved = rules.get(row.exerciseId);
    const card = fromCard.get(row.exerciseId);
    const rule: LiveRule = {
      logType: saved?.logType ?? card?.logType ?? 'weight_reps',
      loadMode: card?.loadMode ?? saved?.loadMode ?? 'one',
      bwShare: saved?.bwShare ?? 0,
    };
    kg += setVolumeKg({ weightKg: row.weightKg, reps: row.reps, isWarmup: false, loadMode: row.loadMode ?? null }, rule, bodyweightKg);
    distanceM += Math.max(0, row.distanceM ?? 0);
  }
  return { kg, sets, distanceM };
}

/**
 * The line under the clock: the finish screen's words for the same sets ("1,470 kg lifted · 3 sets",
 * "5 km · 1 set", "3 sets"). The screen shows it only once a working set is ticked
 * (`liveTotalShown`), so "0 kg lifted · 0 sets" is never on screen. Weight and distance both take
 * the units `u`, so the line can never mix "lb lifted" with "km". PURE.
 */
export function liveTotalText(t: LiveTotal, u: UnitSystem): string {
  const sets = countWord(t.sets, 'set');
  if (t.kg > 0 || t.sets === 0) return `${fmtVol(t.kg, u)} lifted · ${sets}`;
  return t.distanceM > 0 ? `${fmtTotalDistance(t.distanceM, u)} · ${sets}` : sets;
}

/**
 * Whether the line shows: only once a working set is ticked (G5 feel review, 29 Nov 2026). At 0 it
 * sat beside a ticked warm-up as "0 kg lifted · 0 sets" (looked wrong), repeated the card's
 * "0 kg done" and cost a row at the workout start. PURE.
 */
export function liveTotalShown(t: LiveTotal): boolean {
  return t.sets > 0;
}

/**
 * R-705 (19c): whether the line shows for these cards, before their saved settings are read (the set count does
 * not depend on them). The workout screen drops the clock's "WORKOUT DURATION" caption once it does. PURE.
 */
export function liveTotalShowsFor(cards: readonly DraftExercise[], correcting: boolean): boolean {
  return liveTotalShown(liveTotal(cards, new Map(), null, { correcting }));
}

/** What a screen reader says: "This workout so far: 1,470 kg lifted, 3 sets". PURE. */
export function liveTotalA11y(t: LiveTotal, u: UnitSystem): string {
  return `This workout so far: ${liveTotalText(t, u).replace(' · ', ', ')}`;
}

/** The workout's day for its body weight: a corrected workout's own date, else its start day. PURE. */
export function liveTotalDateISO(startedAt: number, editDateISO: string | null | undefined): string {
  return editDateISO ?? toISO(new Date(startedAt));
}

/**
 * The saved settings of these exercises and the body-weight timeline (the finish screen's read,
 * kept until anything is saved). Not the per-set counting of their past sets: each open row
 * carries its own, so that full-history scan would only be thrown away.
 */
export async function loadLiveRules(exerciseIds: readonly string[]): Promise<{ rules: Map<string, LiveRule>; bw: BodyweightPoint[] }> {
  const ctx = await getBaseContext(exerciseIds);
  const rules = new Map<string, LiveRule>();
  for (const [id, ex] of ctx.exercises) rules.set(id, { logType: ex.logType, loadMode: ex.loadMode, bwShare: ex.bwShare });
  return { rules, bw: ctx.bw };
}

/** The body weight on the workout's day (null when none is saved). PURE. */
export function liveBodyweight(bw: readonly BodyweightPoint[], dateISO: string): number | null {
  return bodyweightOn(bw, dateISO);
}
