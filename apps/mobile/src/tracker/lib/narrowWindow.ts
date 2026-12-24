/**
 * R-705 (approval item 19g, 30 Nov 2026): the workout screen's big button, rest bar and header in a narrow or short
 * window. PURE.
 *
 * With the phone forced sideways (Android's big-screen mode overrides the app's upright request) the app gets a
 * 252 dp window and "Finish workout" wrapped onto two lines (75 dp high instead of 54). The shared button is not
 * changed; the screen hands it the short word when the long words cannot fit on one line, and keeps the long
 * words as its spoken label.
 */

/**
 * The button's room around its words and its label size. primary (Finish, Save): 28 dp padding each side, the 19 dp
 * check icon and its 8 dp gap, 16 sp. ghost (the shared GhostButton, "+ Add exercise"): 20 dp padding each side,
 * the 18 dp icon, its 8 dp gap and the 1 dp border, 15 sp.
 */
const LOOK = {
  primary: { around: 2 * 28 + 19 + 8, sp: 16 },
  ghost: { around: 2 * 20 + 18 + 8 + 2, sp: 15 },
} as const;
/** The label font (bold) is about 0.504 em a letter on "Finish workout" (113 dp at text 1.0); kept a little wide. */
const EM_PER_LETTER = 0.52;
/** Body text grows at most this much with the phone's text size (the app's cap). */
const TEXT_CAP = 1.6;

const SHORT: Readonly<Record<string, string>> = {
  'Finish workout': 'Finish',
  'Save workout': 'Save',
  'Save changes': 'Save',
  'Tick a set to finish': 'Tick a set',
  // R-705 (19g): the "+" stays beside it, so "+ Exercise" still reads as adding one.
  'Add exercise': 'Exercise',
  // R-705 (19g): the picker's button before anything is picked; it stays off until one is, then reads "Add 3".
  'Pick exercises to add': 'Add',
  // F438 part B: the Finish sheet's main button with the save choice.
  'Save as routine and finish': 'Save routine and finish',
};

/**
 * The rest bar in a narrow window. Its row is [−15] [Resting 0:20] [+15] [Skip]: three 58 dp pills, three 8 dp
 * gaps and 8 dp padding each side take 214 dp, and the countdown gets what is left. Forced sideways the bar is
 * about 211 dp wide, so the countdown got nothing and vanished (R-705 run 46353334825). Below this much room the
 * bar stacks instead: the countdown on its own line above the three pills.
 * R-1047 (approved card layout, 13 Dec 2026): 56 dp pills, 6 dp gaps and 6 dp padding (198 dp).
 */
const REST_ROW_FIXED = 3 * 56 + 3 * 6 + 2 * 6;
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
 * Large text: the phone's text size 1.3 and up. Android hands the size over as a 32-bit number, so the phone's
 * "1.3" arrives as 1.2999999523 and a plain `>= 1.3` was false at exactly 1.3 (phone run 47690488006, profile
 * owner: the picker kept its title, "Add / exer / cise", and its list was 33 dp). A hundredth of slack. PURE.
 */
export function largeText(fontScale: number): boolean {
  return (fontScale || 1) >= 1.3 - 0.01;
}

/**
 * A short window with large text (1.3 and up). The Finish sheet pins only Finish and moves "Keep going" to the end
 * of the part that scrolls (the two pinned buttons did not fit and it ran under the system bar); the picker's search
 * box reads "Search". At text 1.0 both fit as they are. PURE.
 */
export function tightWindow(winH: number, fontScale: number): boolean {
  return headerScrolls(winH) && largeText(fontScale);
}

/**
 * The exercise pickers drop their page title in ANY short window (R-934 / TF-030): at text 1.0 in a split window
 * (291 x 411 dp) "Add exercise" still took two lines and left the list 111 dp; at large text it broke one piece per
 * line. Create and Close stay, and the list's rows ("Select", "Swap to") say what the page is. PURE.
 */
export function pickerTitleHidden(winH: number): boolean {
  return headerScrolls(winH);
}

/**
 * The words for the button: the long ones when they fit on one line in a bar `barWidth` dp wide at text size
 * `fontScale` (on a `look` button), else the short word. An unmeasured bar (0) keeps the long words. PURE.
 */
export function buttonLabel(long: string, barWidth: number, fontScale: number, look: keyof typeof LOOK = 'primary'): string {
  const short = SHORT[long];
  if (!short || !(barWidth > 0)) return long;
  const fs = Math.min(TEXT_CAP, Math.max(1, fontScale || 1));
  const need = Math.ceil(EM_PER_LETTER * LOOK[look].sp * fs * long.length) + 4;
  return need <= barWidth - LOOK[look].around ? long : short;
}
