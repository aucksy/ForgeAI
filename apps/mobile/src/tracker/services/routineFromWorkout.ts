/**
 * F438 part B (design D5): which routines were saved from a finished workout, and on which day, so the routine's
 * card on the Workout tab can say "You did these exercises on Monday." until the routine is started once.
 *
 * Kept in `meta` (ROUTINE_FROM_KEY) as `{ v: 1, r: { [routineId]: dateISO } }`; in the backup file
 * (META_IN_BACKUP) and in the cloud copy as the packed item 'rfrom' (pack.ts packRoutineFrom). An id whose routine
 * is gone stays in the map (a restore may bring the routine back) and is only hidden by the card; an id whose
 * routine was started and finished once is dropped.
 */
import { getMeta, setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';

export const ROUTINE_FROM_KEY = 'routine_from_workout_v1';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The map from its stored text; anything damaged = {}. PURE. */
export function parseSavedFrom(raw: string | null | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const o = JSON.parse(raw) as { v?: unknown; r?: unknown };
    if (!o || o.v !== 1 || !o.r || typeof o.r !== 'object' || Array.isArray(o.r)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(o.r as Record<string, unknown>)) {
      if (k && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) out[k] = v.slice(0, 10);
    }
    return out;
  } catch {
    return {};
  }
}

export function serializeSavedFrom(map: Record<string, string>): string {
  return JSON.stringify({ v: 1, r: map });
}

export async function readSavedFrom(): Promise<Record<string, string>> {
  try {
    return parseSavedFrom(await getMeta(ROUTINE_FROM_KEY));
  } catch {
    return {};
  }
}

/** Write the whole map (the Workout tab's prune, a restore). */
export function writeSavedFrom(map: Record<string, string>): Promise<void> {
  return enqueueWrite(() => setMeta(ROUTINE_FROM_KEY, serializeSavedFrom(map)));
}

/** R-1287: drop routines that were started once from the kept map, as it is now (a day marked meanwhile stays). */
export function dropStartedFrom(startedRoutineIds: readonly string[]): Promise<void> {
  return enqueueWrite(async () => {
    const map = parseSavedFrom(await getMeta(ROUTINE_FROM_KEY));
    await setMeta(ROUTINE_FROM_KEY, serializeSavedFrom(pruneSavedFrom(map, startedRoutineIds)));
  });
}

/** Remember that routine `routineId` was saved from a workout done on `dateISO`. */
export function markSavedFrom(routineId: string, dateISO: string): Promise<void> {
  return enqueueWrite(async () => {
    const map = parseSavedFrom(await getMeta(ROUTINE_FROM_KEY));
    map[routineId] = dateISO.slice(0, 10);
    await setMeta(ROUTINE_FROM_KEY, serializeSavedFrom(map));
  });
}

/** The map without the routines that were started once; ids with no routine stay. PURE. */
export function pruneSavedFrom(map: Record<string, string>, startedRoutineIds: readonly string[]): Record<string, string> {
  const started = new Set(startedRoutineIds);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(map)) if (!started.has(k)) out[k] = v;
  return out;
}

const dayOf = (iso: string): Date => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
const dayStart = (ms: number): number => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/** "Monday" within the 6 days before, else "3 Nov" (with the year when it is not this year). */
function dayWords(at: Date, now: Date): string | null {
  const days = Math.round((dayStart(now.getTime()) - dayStart(at.getTime())) / 86_400_000);
  if (days >= 0 && days <= 6) return WEEKDAYS[at.getDay()];
  return null;
}

/** "You did these exercises on Monday." / "... on 3 Nov." / "... on 3 Nov 2025." PURE. */
export function savedFromLine(dateISO: string, todayISO: string): string {
  const at = dayOf(dateISO);
  const now = dayOf(todayISO);
  const weekday = dayWords(at, now);
  const year = at.getFullYear() === now.getFullYear() ? '' : ` ${at.getFullYear()}`;
  const day = weekday ?? `${at.getDate()} ${MONTHS[at.getMonth()]}${year}`;
  return `You did these exercises on ${day}.`;
}

/** The not-saved card's title: "Monday’s workout" within the 6 days before, else "Your previous workout". PURE. */
export function notSavedTitle(atMs: number, nowMs: number): string {
  const weekday = dayWords(new Date(atMs), new Date(nowMs));
  return weekday ? `${weekday}’s workout` : 'Your previous workout';
}
