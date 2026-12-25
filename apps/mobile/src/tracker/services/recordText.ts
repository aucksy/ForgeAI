/**
 * Records in words — Phase 3. PURE. One wording for a record wherever it shows: the live
 * pop-up, the finish screen, the exercise page, Progress, the monthly report and the
 * share picture.
 */
import { trimNum, weightUnit } from '@/lib/format';
import { displayUnits, fmtVol, wNum } from '@/lib/units';
import type { UnitSystem } from '@/types/models';

import { fmtDistance, fmtDuration, weightIsEach, type DistUnit, type LoadMode, type LogType } from '../engine/logTypes';
import type { RecordGroup } from '../engine/recordGroups';
import { fmtPace, RECORD_LABEL, sessionUnit, type RecordHit } from '../engine/records';
import { monthOf, monthTitle } from '../lib/months';

export interface RecordTextContext {
  logType: LogType;
  loadMode: LoadMode;
  distUnit: DistUnit;
  /** Default: the member's choice (Profile → Units). */
  units?: UnitSystem;
}

/**
 * A set's weight as the set table and "Last time" rows print it: 2 decimals in kg ("61.25 kg",
 * C2-5, 16 Oct 2026 audit), 1 in lb (`wNum`). `dp` 1 for an estimate or a total.
 */
function kg(n: number, units: UnitSystem, dp?: number): string {
  return `${wNum(n, units, dp)} ${weightUnit(units)}`;
}

/** "each" when the typed weight is one of two dumbbells. */
function each(hit: RecordHit, ctx: RecordTextContext): string {
  const mode = hit.set?.loadMode ?? ctx.loadMode;
  return ctx.logType === 'weight_reps' && weightIsEach(mode) ? ' each' : '';
}

/**
 * A record's weight as a member reads it: "+10 kg" on an added-weight move (a weighted pull-up),
 * "20 kg each" for one of two dumbbells, else "100 kg". The pop-up's "Heaviest weight" and the
 * exercise page's Set records rows both say it this way (13 Oct 2026 audit, B7: the Set records
 * printed a bare "10 kg" for a +10 kg belt). `loadMode`: the set's own counting, when known.
 */
export function recordWeightText(weightKg: number, ctx: RecordTextContext, loadMode?: LoadMode | null): string {
  const units = ctx.units ?? displayUnits();
  if (ctx.logType === 'weighted') return `+${kg(weightKg, units)}`;
  const mode = loadMode ?? ctx.loadMode;
  return `${kg(weightKg, units)}${ctx.logType === 'weight_reps' && weightIsEach(mode) ? ' each' : ''}`;
}

/** The record's number as a member reads it: "85 kg", "80 kg × 8", "15 reps", "1:30", "5:12 /km", "5 km". */
export function recordValueText(hit: RecordHit, ctx: RecordTextContext): string {
  const units = ctx.units ?? displayUnits();
  const s = hit.set;
  switch (hit.kind) {
    case 'weight':
      return recordWeightText(hit.value, { ...ctx, units }, hit.set?.loadMode);
    case 'e1rm':
      return kg(hit.value, units, 1); // an estimate: one place
    case 'rep_record':
      // 13 Oct 2026: the set itself — "22.5 kg × 12" ("+10 kg × 8" on an added-weight move).
      if (!s) return kg(hit.value, units);
      return ctx.logType === 'weighted' ? `+${kg(s.weightKg, units)} × ${s.reps}` : `${kg(s.weightKg, units)}${each(hit, ctx)} × ${s.reps}`;
    case 'best_set': {
      if (!s) return kg(hit.value, units, 1); // a set's kg lifted, not a weight
      if (ctx.logType === 'weighted' || ctx.logType === 'reps' || ctx.logType === 'assisted') {
        return s.weightKg > 0 ? `+${kg(s.weightKg, units)} × ${s.reps}` : `${s.reps} ${s.reps === 1 ? 'rep' : 'reps'}`;
      }
      return `${kg(s.weightKg, units)}${each(hit, ctx)} × ${s.reps}`;
    }
    case 'best_session':
      return sessionUnit(ctx.logType) === 'reps' ? `${Math.round(hit.value)} ${Math.round(hit.value) === 1 ? 'rep' : 'reps'}` : fmtVol(hit.value, units);
    case 'reps':
      return `${Math.round(hit.value)} ${Math.round(hit.value) === 1 ? 'rep' : 'reps'}`;
    case 'duration':
      return fmtDuration(hit.value);
    case 'pace':
      return fmtPace(hit.value, ctx.distUnit);
    case 'distance':
      return fmtDistance(hit.value, ctx.distUnit);
    default:
      return trimNum(hit.value);
  }
}

/**
 * A short second line, or null: "3 reps", "from 85 kg × 4", "680 kg in one set", "at +10 kg",
 * "5 km in 26:00".
 */
export function recordDetailText(hit: RecordHit, ctx: RecordTextContext): string | null {
  const units = ctx.units ?? displayUnits();
  const s = hit.set;
  switch (hit.kind) {
    case 'weight':
      return s ? `${s.reps} ${s.reps === 1 ? 'rep' : 'reps'}` : null;
    case 'e1rm':
      return s ? `from ${kg(s.weightKg, units)}${each(hit, ctx)} × ${s.reps}` : null;
    case 'rep_record': {
      // Review fix: what it beat — fewer reps before ("more reps at this weight"), or a lighter
      // weight for at least these reps ("more weight for these reps"). 13 Oct 2026 audit (B8): fewer
      // reps AND a lighter weight before (40 × 12, now 60 × 15) is "more weight and more reps".
      const prev = (hit as RecordHit & { previousSet?: { weightKg: number; reps: number } | null }).previousSet;
      if (s && prev && prev.reps < s.reps) return s.weightKg > prev.weightKg ? 'more weight and more reps' : 'more reps at this weight';
      return 'more weight for these reps';
    }
    case 'best_set':
      return `${fmtVol(hit.value, units)} in one set`;
    case 'best_session':
      return 'in one workout';
    case 'reps':
      if (!s) return null;
      if (s.weightKg > 0) return `at +${kg(s.weightKg, units)}`;
      if (s.weightKg < 0) return `with ${kg(-s.weightKg, units)} of help`;
      return null;
    case 'pace':
      return s && (s.distanceM ?? 0) > 0 && (s.durationSec ?? 0) > 0
        ? `${fmtDistance(s.distanceM ?? 0, ctx.distUnit)} in ${fmtDuration(s.durationSec ?? 0)}`
        : null;
    default:
      return null;
  }
}

/** The pop-up line: "Best set · 85 kg × 8". */
export function recordToastLabel(hit: RecordHit, ctx: RecordTextContext): string {
  return `${RECORD_LABEL[hit.kind]} · ${recordValueText(hit, ctx)}`;
}

/**
 * R-1159: the value of one row. One record: its own number, as always. Several records of one set: the set itself
 * ("85 kg × 8", "5 km in 26:00").
 */
export function recordGroupValue(group: RecordGroup<RecordHit>, ctx: RecordTextContext): string {
  const first = group.hits[0];
  if (group.hits.length > 1) {
    if (ctx.logType === 'weight_reps' || ctx.logType === 'weighted') return recordValueText({ ...first, kind: 'best_set' }, ctx);
    if (ctx.logType === 'time_distance') return recordDetailText({ ...first, kind: 'pace' }, ctx) ?? recordValueText(first, ctx);
  }
  return recordValueText(first, ctx);
}

/** R-1159: the grey text beside one badge. With several badges the row shows the set, so each badge says its number. */
export function recordBadgeText(hit: RecordHit, group: RecordGroup<RecordHit>, ctx: RecordTextContext): string | null {
  if (group.hits.length <= 1 || hit.kind === 'rep_record' || hit.kind === 'best_set') return recordDetailText(hit, ctx);
  return recordValueText(hit, ctx);
}

/** R-1159: one row as a screen reader says it: the name, each record with its text, the value, then the date. */
export function recordRowSpoken(group: RecordGroup<RecordHit & { exerciseName: string; info: RecordTextContext }>, date?: string): string {
  const hits = group.hits.flatMap((h) => [RECORD_LABEL[h.kind], recordBadgeText(h, group, group.info)]);
  return [group.exerciseName, ...hits, recordGroupValue(group, group.info), date].filter(Boolean).join(', ');
}

export type MonthItem<T> = { kind: 'month'; key: string; title: string } | { kind: 'record'; key: string; row: T };

/** A newest-first list of records with a heading at each new month (the full records list). */
export function withMonthHeadings<T extends { dateISO: string; exerciseId: string; kind: string; sessionId: string }>(
  rows: readonly T[],
): MonthItem<T>[] {
  const out: MonthItem<T>[] = [];
  let month = '';
  rows.forEach((row, i) => {
    const m = monthOf(row.dateISO);
    if (m !== month) {
      month = m;
      out.push({ kind: 'month', key: `m-${m}`, title: monthTitle(m) });
    }
    out.push({ kind: 'record', key: `r-${i}-${row.exerciseId}-${row.kind}-${row.sessionId}`, row });
  });
  return out;
}

/** Records grouped per exercise, keeping their order (one row per exercise on a summary). */
export function groupByExercise<T extends { exerciseId: string; exerciseName: string }>(
  records: readonly T[],
): { exerciseId: string; exerciseName: string; rows: T[] }[] {
  const out: { exerciseId: string; exerciseName: string; rows: T[] }[] = [];
  for (const r of records) {
    const g = out.find((x) => x.exerciseId === r.exerciseId);
    if (g) g.rows.push(r);
    else out.push({ exerciseId: r.exerciseId, exerciseName: r.exerciseName, rows: [r] });
  }
  return out;
}
