/**
 * R-1287: after a tap on Start the Workout tab stays as it was until the workout page covers it. Before, the tab turned
 * into "Workout in progress · Resume workout" for a moment (half a second to 2 seconds on a slow phone), and then the
 * workout opened: two changes for one tap. PURE; `components/useStartHold.ts` is its React side.
 */

/** The start asks for the workout page at once. Not by then: nobody opens it (a start on the watch), so the card shows. */
export const START_OPENS_MS = 300;
/** After the tab lost the focus: the page change is over, nobody sees the tab turn. */
export const START_COVERED_MS = 1000;
/** The page did not come at all: the tab shows "Resume workout" in every case. */
export const START_HOLD_MAX_MS = 6000;

export function holdsStart(i: {
  /** When the workout began while this tab was in front, or null. */
  startedAt: number | null;
  /** When the workout page was asked for (workoutStart.ts). */
  openedAt: number;
  /** When the tab lost the focus, or null while it has it. */
  blurredAt: number | null;
  now: number;
}): boolean {
  if (i.startedAt == null || i.now - i.startedAt >= START_HOLD_MAX_MS) return false;
  if (i.blurredAt != null) return i.now - i.blurredAt < START_COVERED_MS;
  return i.openedAt >= i.startedAt || i.now - i.startedAt < START_OPENS_MS;
}
