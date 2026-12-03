/**
 * R-702 (family C-63): how a save on New exercise / Edit exercise ends, as one rule. PURE.
 *
 * Two facts decide it: was the exercise row already created ("saved"), and did something go wrong. A save that
 * already created the exercise never turns busy off again (a second tap would save it twice), never says
 * "Could not save" (it was saved), and leaves like a normal save. The own-exercise limit pop-up ends a save that
 * created nothing: busy turns off once the pop-up has closed, so Save works again.
 */

export type SaveEndState = {
  /** The exercise row was created or updated in this attempt. */
  saved: boolean;
  /** Something threw. */
  error: boolean;
  /** The own-exercise limit pop-up ended this attempt (it has closed). */
  limit: boolean;
  /** Made from a workout's exercise picker (it is added to that workout after the save). */
  forWorkout?: boolean;
};

export type SaveEnd = {
  /** Turn `saving` and `savingRef` off so Save can be tapped again. */
  clearBusy: boolean;
  /** Show "Could not save". */
  tellCouldNotSave: boolean;
  /** Write the error to the log (a try-again message must log). */
  log: boolean;
  /** Close the screen with router.back(): it was saved but a later step failed. */
  leaveBack: boolean;
  /** R-702 G5 review: saved from a workout, but a later step failed, so it is not in the workout: say so. */
  tellSavedNotAdded: boolean;
};

export function saveEnd(s: SaveEndState): SaveEnd {
  if (s.saved) {
    return { clearBusy: false, tellCouldNotSave: false, log: s.error, leaveBack: s.error, tellSavedNotAdded: s.error && !!s.forWorkout };
  }
  if (s.error) return { clearBusy: true, tellCouldNotSave: true, log: true, leaveBack: false, tellSavedNotAdded: false };
  return { clearBusy: s.limit, tellCouldNotSave: false, log: false, leaveBack: false, tellSavedNotAdded: false };
}

/**
 * When the screen closes: delete the photos and videos picked in this visit only when nothing was saved and no
 * save is still running (R-702 G5 review: back pressed mid-save must not delete the file the save is about to use;
 * a save that then fails without saving deletes them itself).
 */
export function dropPickedOnClose(saved: boolean, saving: boolean): boolean {
  return !saved && !saving;
}
