/**
 * R-721: the pop-up a screen shows about the 4-routine limit on Basic. Two ways in:
 *  - `roomForRoutines` BEFORE a write the screen knows will add routines (a new routine, a duplicate, a program,
 *    a file): true = go ahead; false = the pop-up was shown and nothing is written.
 *  - `showIfRoutineLimit` in the catch of any routine write: when the store refused (RoutineLimitError, also the
 *    race of two quick taps), the same pop-up; true = it was the limit (the screen stops quietly).
 * Never blocks on a doubt: a failed count or an unreadable plan answers "go ahead" (the store still has the last say).
 */
import { FREE_OWN_ROUTINES, ownRoutinesWouldGoOver } from '@forgeai/theme';

import { askConfirm } from '@/components/ui/confirmStore';

import { memberAccessNow } from './memberPlanStore';
import { lockedBody, NOT_NOW, ownRoutinesHeading, routinesImportOverLine, SEE_PLUS } from './planWords';
import { countOwnRoutines, isRoutineLimitError } from './routineLimit';

/** The pop-up: the member's real count, why, "See your plan" / "Not now". `file` = routines in a file or program. */
async function showLimit(have: number, openPlan: () => void, file?: number, what?: 'file' | 'program' | 'plan'): Promise<void> {
  const room = Math.max(0, FREE_OWN_ROUTINES - have);
  const body = file != null && file > 1 ? `${routinesImportOverLine(file, room, what)} ${lockedBody('ownRoutines')}` : lockedBody('ownRoutines');
  const yes = await askConfirm({ title: ownRoutinesHeading(have), body, confirmLabel: SEE_PLUS, cancelLabel: NOT_NOW });
  if (yes) openPlan();
}

/**
 * May `adding` routines of the member's own be added now? Shows the pop-up and answers false when Basic would go
 * over. `file`: how many routines the file, program or built plan holds (`what`), for "This file has N routines".
 */
export async function roomForRoutines(
  adding: number,
  openPlan: () => void,
  opts?: { file?: number; what?: 'file' | 'program' | 'plan' },
): Promise<boolean> {
  if (adding <= 0) return true;
  let have: number;
  try {
    const a = memberAccessNow();
    if (a.all) return true;
    have = await countOwnRoutines();
    if (!ownRoutinesWouldGoOver(a, have, adding)) return true;
  } catch (e) {
    console.warn('[plan] routine room check failed; going ahead', e);
    return true;
  }
  await showLimit(have, openPlan, opts?.file, opts?.what);
  return false;
}

/** In a write's catch: true when the store refused for the limit (the pop-up is shown), false for anything else. */
export function showIfRoutineLimit(e: unknown, openPlan: () => void): boolean {
  if (!isRoutineLimitError(e)) return false;
  void showLimit(e.have, openPlan);
  return true;
}
