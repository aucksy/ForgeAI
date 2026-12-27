/**
 * R-1345 (F364): one set stands one time in a list of records. PURE.
 * A record is one best that was beaten (`recordsTotal` counts them). A row is one set, and its labels (`hits`) are
 * its records, so the labels of all rows always add up to the total.
 */
import { RECORD_KINDS, type RecordKind, type RecordSet } from './records';

export interface RecordSetRow<T> {
  key: string;
  /** The first label's kind. */
  kind: RecordKind;
  exerciseId: string;
  sessionId: string;
  dateISO: string;
  /** The records of this set, in the order of RECORD_KINDS. */
  hits: T[];
}

/** Two sets with the same numbers in one workout read the same, so they are one row. "Best workout" has no set: its kind. */
function rowKey(e: { exerciseId: string; sessionId: string; kind: RecordKind; set: RecordSet | null }): string {
  const s = e.set;
  const what = s ? [s.weightKg, s.reps, s.durationSec ?? '', s.distanceM ?? '', s.loadMode ?? ''].join('/') : e.kind;
  return `${e.sessionId}|${e.exerciseId}|${what}`;
}

/** The records as rows, one for each set, in the order they came in (newest first). */
export function recordSetRows<T extends { exerciseId: string; sessionId: string; dateISO: string; kind: RecordKind; set: RecordSet | null }>(
  events: readonly T[],
): RecordSetRow<T>[] {
  const rows = new Map<string, RecordSetRow<T>>();
  for (const e of events) {
    const key = rowKey(e);
    const row = rows.get(key);
    if (row) row.hits.push(e);
    else rows.set(key, { key, kind: e.kind, exerciseId: e.exerciseId, sessionId: e.sessionId, dateISO: e.dateISO, hits: [e] });
  }
  const out = [...rows.values()];
  for (const row of out) {
    row.hits.sort((a, b) => RECORD_KINDS.indexOf(a.kind) - RECORD_KINDS.indexOf(b.kind));
    row.kind = row.hits[0].kind;
  }
  return out;
}

/** The first row of each exercise, at most `n` (the short list on Charts). */
export function previewRows<T extends { exerciseId: string }>(rows: readonly T[], n: number): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const r of rows) {
    if (out.length >= n) break;
    if (seen.has(r.exerciseId)) continue;
    seen.add(r.exerciseId);
    out.push(r);
  }
  return out;
}
