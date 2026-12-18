/**
 * F438 (part A, task 4.4, review.md items 1-3): "Start workout" on "Pick exercises", safely.
 *  1. Load a workout saved before Android closed the app (`hydrate`).
 *  2. A workout already open (the widget, an app-icon shortcut): ask as every other start does. "Resume" opens it
 *     and nothing is replaced.
 *  3. Build the picked cards, then open the workout in one step (`startPicked`); show it; only then clear the picks.
 * A failure throws to the caller (runGuarded shows "Couldn't start the workout. Try again.") and the picks stay.
 * The steps are passed in so the order is testable without a phone.
 */
export interface PickStartSteps {
  hydrate: () => Promise<void>;
  ask: () => Promise<'none' | 'resume' | 'replaced'>;
  resume: () => void;
  start: () => Promise<void>;
  show: () => void;
  clearPicks: () => void;
}

export async function pickSafeStart(s: PickStartSteps): Promise<'resumed' | 'started'> {
  await s.hydrate();
  const open = await s.ask();
  if (open === 'resume') {
    s.resume();
    return 'resumed';
  }
  await s.start();
  s.show();
  s.clearPicks();
  return 'started';
}

/**
 * F438 build fix (parent chat item 2, 18 Dec 2026: "A tap must never do nothing"): "Create “<name>”" on "Pick
 * exercises" starts as "Start workout" does, then ALWAYS opens the new-exercise form: after a start (Save adds the
 * new exercise to the new workout, design D8) and after "Resume workout" too (Save adds it to the open workout;
 * nothing is replaced and the picks stay). Before, Resume opened the workout and the form never came.
 * A failed start throws before the form opens (the caller shows "Couldn't start the workout. Try again.").
 */
export async function pickSafeCreate(s: PickStartSteps & { openForm: () => void }): Promise<'resumed' | 'started'> {
  const how = await pickSafeStart(s);
  s.openForm();
  return how;
}
