/**
 * R-705 (approval item 19g, 30 Nov 2026): the workout screen's big button in a narrow window. PURE.
 *
 * With the phone forced sideways (Android's big-screen mode overrides the app's upright request) the app gets a
 * 252 dp window and "Finish workout" wrapped onto two lines (75 dp high instead of 54). The shared button is not
 * changed; the screen hands it the short word when the long words cannot fit on one line, and keeps the long
 * words as its spoken label.
 */

/** The button's room around its words: 28 dp padding each side, the 19 dp check icon and its 8 dp gap. */
const AROUND_WORDS = 2 * 28 + 19 + 8;
/** The label font (16 sp, bold) is about 0.504 em a letter on "Finish workout" (113 dp at text 1.0); kept a little wide. */
const EM_PER_LETTER = 0.52;
const LABEL_SP = 16;
/** Body text grows at most this much with the phone's text size (the app's cap). */
const TEXT_CAP = 1.6;

const SHORT: Readonly<Record<string, string>> = {
  'Finish workout': 'Finish',
  'Save workout': 'Save',
  'Save changes': 'Save',
  'Tick a set to finish': 'Tick a set',
};

/**
 * The words for the button: the long ones when they fit on one line in a bar `barWidth` dp wide at text size
 * `fontScale`, else the short word. An unmeasured bar (0) keeps the long words. PURE.
 */
export function buttonLabel(long: string, barWidth: number, fontScale: number): string {
  const short = SHORT[long];
  if (!short || !(barWidth > 0)) return long;
  const fs = Math.min(TEXT_CAP, Math.max(1, fontScale || 1));
  const need = Math.ceil(EM_PER_LETTER * LABEL_SP * fs * long.length) + 4;
  return need <= barWidth - AROUND_WORDS ? long : short;
}
