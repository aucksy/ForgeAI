/**
 * How much room the Android keyboard takes — the pure half of `components/KeyboardRoom`
 * (Phase 3, third review). PURE.
 */

/** The open keyboard: its top edge and its height in dp (as React Native reports them), or null. */
export type KeyboardFrame = { screenY: number; height: number } | null;

/**
 * How much of a view that starts at the top of the screen and is `viewHeight` dp tall the
 * keyboard covers: from the keyboard's top edge down, or its reported height when the edge is
 * unknown. Never negative, never more than the view.
 */
export function keyboardRoom(viewHeight: number, kb: KeyboardFrame): number {
  if (!kb || !(viewHeight > 0)) return 0;
  const covered = Number.isFinite(kb.screenY) && kb.screenY > 0 ? viewHeight - kb.screenY : kb.height;
  return Number.isFinite(covered) ? Math.max(0, Math.min(viewHeight, covered)) : 0;
}

/**
 * UAT U-M6 (17 Oct 2026): can React Native's own "is the keyboard open?" be believed? Android
 * closes the keyboard while the app is away without telling React Native, so after the member
 * typed a set, pressed Home and came back through the app-icon shortcut (the screens are made
 * afresh), the new tab bar read "open", hid itself and the app padded the bottom for a keyboard
 * that was not there: Minimise left the member on a Workout page with no tabs, and Back closed
 * the app. Belief goes when the app leaves the screen and comes back with the next keyboard.
 * PURE: the next belief after an event.
 */
export function keyboardCacheTrusted(trusted: boolean, event: 'background' | 'show' | 'hide'): boolean {
  if (event === 'background') return false;
  if (event === 'show') return true;
  return trusted;
}

/**
 * UAT U-M6 again (21 Oct 2026, phone run 39604087736 part UK2; owner run 39604091364 part UR): the
 * app-icon shortcut made the screens afresh and Android reported a keyboard that was not on screen,
 * so the resumed workout had a blank band at the bottom and, after Minimise, no tab bar; taps could
 * land on the wrong set row. A keyboard counts as ours only while one of our text boxes has the
 * focus: with nothing focused, nobody is typing, whatever the keyboard events said. PURE.
 */
export function keyboardIfTyping(frame: KeyboardFrame, typing: boolean): KeyboardFrame {
  return typing ? frame : null;
}

/** F438 build: the room kept free above the iPhone keyboard for the bar on it ("Done") and a small gap, in dp. */
export const ABOVE_KEYBOARD_GAP = 72;

/**
 * F438 build (20 Dec 2026, iPhone try-out 50607538547, picture step-283): on iPhone the keyboard covered the set box
 * that had the cursor (Android moves it up by itself). How far the list must scroll down so a box whose bottom edge
 * is at `boxBottom` (window dp) ends `gap` dp above the keyboard's top edge `keyboardTop`. 0 when it already shows.
 * PURE.
 */
export function scrollAboveKeyboard(boxBottom: number, keyboardTop: number, gap: number = ABOVE_KEYBOARD_GAP): number {
  if (!Number.isFinite(boxBottom) || !Number.isFinite(keyboardTop) || !(keyboardTop > 0)) return 0;
  return Math.max(0, Math.ceil(boxBottom + gap - keyboardTop));
}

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
