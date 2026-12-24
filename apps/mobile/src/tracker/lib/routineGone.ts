/**
 * R-1136: a new version of a gym plan can take an exercise, or a whole routine, away while the member has the routine
 * open. A change to it then finds nothing to write. The save says so with this error (routineRepo.ts), and the editor
 * tells the member and shows the routine as it is now. "Try again" would never help there.
 */
export class RoutineGoneError extends Error {
  constructor(
    readonly what: 'exercise' | 'routine',
    /** The id of the row that is no longer there. */
    readonly id: string,
  ) {
    super(`this ${what} is no longer there`);
    this.name = 'RoutineGoneError';
  }
}

/**
 * What the member reads then. `exercise`: its name, or null when the page does not know it. `onPage`: the routine's page
 * is still in front (false: the member left it with a note or a name not saved yet). PURE.
 */
export function goneWords(what: 'exercise' | 'routine', exercise: string | null, onPage: boolean): { title: string; body: string } {
  const title = 'Your last change was not saved';
  if (what === 'routine') return { title, body: 'This routine was removed while you had it open.' };
  const why = `This routine changed while you had it open, and ${exercise ?? 'that exercise'} is no longer in it.`;
  return { title, body: onPage ? `${why} You now see the newest version. To put the exercise back, tap "Add exercise".` : why };
}
