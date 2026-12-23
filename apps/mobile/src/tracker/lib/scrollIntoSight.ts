import { scrollAboveKeyboard } from '@/lib/keyboardRoom';

/** The gap kept between the box with the cursor and the list's own bottom edge, in dp. */
export const LIST_END_GAP = 12;

/**
 * 0.86.0 (22 Dec 2026, whole iPhone run 50984956156, f438b-routine): the list on the live workout ends higher than the
 * keyboard's top (the bottom bar sits between them), so a row moved only above the keyboard stopped half hidden behind
 * that bar: the number was cut off and a tap on REPS or the tick did nothing. The box must end above both: the
 * keyboard's top and the list's own bottom edge `listBottom` (window dp). An unknown `listBottom` counts the keyboard
 * alone. PURE.
 */
export function scrollIntoSight(boxBottom: number, keyboardTop: number, listBottom: number): number {
  const aboveKeyboard = scrollAboveKeyboard(boxBottom, keyboardTop);
  if (!Number.isFinite(boxBottom) || !Number.isFinite(listBottom) || !(listBottom > 0)) return aboveKeyboard;
  return Math.max(aboveKeyboard, Math.ceil(boxBottom + LIST_END_GAP - listBottom));
}
