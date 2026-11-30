/**
 * R-705 (approval item 19g, 30 Nov 2026): the workout screen's big button, rest bar and header in a narrow or short
 * window. PURE.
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
 * The rest bar in a narrow window. Its row is [−15] [Resting 0:20] [+15] [Skip]: three 58 dp pills, three 8 dp
 * gaps and 8 dp padding each side take 214 dp, and the countdown gets what is left. Forced sideways the bar is
 * about 211 dp wide, so the countdown got nothing and vanished (R-705 run 46353334825). Below this much room the
 * bar stacks instead: the countdown on its own line above the three pills.
 */
const REST_ROW_FIXED = 3 * 58 + 3 * 8 + 2 * 8;
/** "Resting 1:48" at half size, the least its shrink-to-fit allows, is about 48 dp at text 1.0; kept a little wide. */
const REST_CLOCK_MIN = 64;

/** True when the rest bar, `barWidth` dp wide, has no room for its countdown between the pills. Unmeasured (0) = false. PURE. */
export function restBarStacked(barWidth: number): boolean {
  return barWidth > 0 && barWidth - REST_ROW_FIXED < REST_CLOCK_MIN;
}

/**
 * A short window: below this height the workout screen's clock and total scroll with the list. Forced sideways
 * at the largest text (a 360 dp tall window) the fixed header, rest bar and Finish took all of it and the list got
 * no height at all (R-705 run 46353334825). Upright phones are 560 dp tall or more, so they never get here.
 */
const SHORT_WINDOW_DP = 480;

/** True when a window `winH` dp tall is too short to pin the header above the list. Unmeasured (0) = false. PURE. */
export function headerScrolls(winH: number): boolean {
  return winH > 0 && winH < SHORT_WINDOW_DP;
}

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
