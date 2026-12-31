import type { WorkoutSession } from '@/types/models';

/**
 * Audit HI-04 — a workout's name and notes, as History and the workout page show them. PURE.
 *
 * The NAME is `sessionTitle` (`tracker/services/finishSummary.ts`): the name it was saved
 * with ("Push 1", "Morning workout"), else its day type ("Push Day").
 *
 * The NOTES: an imported Hevy workout keeps its title as the first line of its notes (that is
 * where older imports put the name). Once the name shows as the title, repeating it as the
 * note's first line says nothing — so it is left out; the rest of the note stays exactly.
 * R-1141: only for an import. A note that the member typed always shows whole, also when its first
 * line is the name. The saved note itself never changes.
 */
export function shownNotes(
  s: Pick<WorkoutSession, 'notes' | 'source' | 'startedAt' | 'endedAt'> & { title?: string | null },
): string | null {
  const raw = (s.notes ?? '').replace(/\r\n?/g, '\n');
  if (raw.trim() === '') return null;
  if (!looksImported(s)) return raw.trim();
  const t = (s.title ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (t) {
    const lines = raw.split('\n');
    if (lines[0].replace(/\s+/g, ' ').trim().toLowerCase() === t) {
      const rest = lines.slice(1).join('\n').trim();
      return rest === '' ? null : rest;
    }
  }
  return raw.trim();
}

/**
 * No column says "import". The sign is the one of `importClockRepair.ts`: a file's times are whole
 * seconds, and the app's own starts never are (`liveStart`). Both ends move by whole days when the
 * date is changed, so the sign stays.
 */
function looksImported(s: Pick<WorkoutSession, 'source' | 'startedAt' | 'endedAt'>): boolean {
  return s.source === 'manual' && s.startedAt % 1000 === 0 && (s.endedAt == null || s.endedAt % 1000 === 0);
}
