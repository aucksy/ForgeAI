/**
 * F472 (R-1133): where a typed number sits in a number box. PURE.
 *
 * The set boxes and the treadmill boxes are multi-line (R-79: a drag that starts on one scrolls the page). Android puts
 * a multi-line box's text in the middle (`textAlignVertical`); iPhone has no such setting and draws it at the top, so
 * on iPhone the space above the number is worked out here. The grey hint is drawn on its own and was always centred.
 */

/** The height of one line of Space Grotesk, the number font, for each point of its size. */
const LINE = 1.276;
/** The box's top and bottom border together. */
const BORDERS = 2;

/** The space above the number that puts it in the middle of the box: 0 on Android, never below 0. */
export function boxTopPad(os: string, boxHeight: number, fontSize: number): number {
  return os === 'ios' ? Math.max(0, Math.floor((boxHeight - BORDERS - fontSize * LINE) / 2)) : 0;
}
