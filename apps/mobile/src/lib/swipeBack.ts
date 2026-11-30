/**
 * R-715 (30 Nov 2026): screens where iPhone's edge swipe-back is turned off. A swipe from the left edge there
 * would drop the member out of work in progress without the screen's own question ("Finish or discard?",
 * "Leave without saving?"). Each one keeps its own on-screen back, close or minimise control, which still asks.
 * Android has no edge swipe-back, so nothing changes there. Used by the root Stack in app/_layout.tsx.
 */
export const NO_SWIPE_BACK = ['session/active', 'plan/build', 'routines/first', 'import/routines'] as const;

/**
 * R-716 (30 Nov 2026): the import screen (import/index) changes with its step, so it sets the swipe itself.
 * Off while the import writes (leaving would hide the result and its Undo; no Back button shows then either)
 * and while the routine steps are open (a swipe would drop the routine picks). On while picking a file, on the
 * preview, on Done and after Undo. Android has no edge swipe-back. PURE.
 */
export function importSwipeAllowed(phase: string): boolean {
  return phase !== 'importing' && phase !== 'routines';
}
