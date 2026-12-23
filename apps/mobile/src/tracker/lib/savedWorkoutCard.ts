/**
 * R-1132 (D7b): the words of the Workout tab's card for a workout this phone keeps but has not opened: its reads failed
 * at the start ('unread'), or it was set aside when a new workout began ('kept'). PURE; the card is
 * components/SavedWorkoutCard.tsx.
 */
import type { SavedWorkout } from '../store/activeWorkoutStore';

export interface SavedWorkoutWords {
  title: string;
  line: string;
  /** The line says that a tap did not open it: shown and spoken as an error. */
  failed: boolean;
  /** null = no button (a workout is open). */
  button: string | null;
}

const TITLE = 'Your earlier workout is saved';
const COULD_NOT = 'MettleUp could not open the workout you were doing. It is still on this phone.';
const STILL_NOT = 'MettleUp still could not open it. Your workout is still on this phone. Close MettleUp fully, then open it again.';
const FINISH_FIRST =
  'It is still on this phone. Finish the workout you are doing now. Then you can open the earlier one here.';
const CAN_OPEN = 'It is still on this phone. You can open it now.';

/**
 * null = no card: nothing is saved, or a saved workout is open for editing. `active` = a workout is open; `failedAgain`
 * = the last tap on the button did not open it.
 */
export function savedWorkoutCard(state: SavedWorkout, active: boolean, editing: boolean, failedAgain: boolean): SavedWorkoutWords | null {
  if (state === 'none' || editing) return null;
  if (active) return { title: TITLE, line: FINISH_FIRST, failed: false, button: null };
  const button = state === 'kept' ? 'Open earlier workout' : 'Try again';
  if (failedAgain) return { title: TITLE, line: STILL_NOT, failed: true, button };
  return { title: TITLE, line: state === 'kept' ? CAN_OPEN : COULD_NOT, failed: false, button };
}
