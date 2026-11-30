/**
 * R-709 (30 Nov 2026): a tap on a box selects its whole text, so typing replaces it, and every key
 * after the first one is kept, however slowly it comes. PURE (components/TapSelectInput.tsx uses it).
 *
 * Why not React Native's `selectTextOnFocus`: on Android it selects once, at the box's first layout
 * while it has the cursor (ReactEditText.onLayout). That layout often comes AFTER the first key (the
 * box re-measures its text, or the keyboard was already up so nothing laid out on the tap), so the
 * first key ends up selected and the next one, typed a moment later, replaces it: 3, then 7, saved 7.
 * Fast typing hid it (both keys landed before the layout). R-637 found it in the rest picker.
 */

/** The selection a box asks for: the whole text from a tap until the first key, then nothing (the phone's own). */
export function tapSelection(whole: boolean, len: number): { start: number; end: number } | undefined {
  return whole ? { start: 0, end: len } : undefined;
}

/**
 * The text a box keeps for the FIRST key after a tap. The tap asked for the whole text to be selected;
 * if the key came before the phone applied that (the finger's touch-up put the cursor where it landed),
 * the key was inserted into the old text instead of replacing it ("60" and 8 = "608"). A first key that
 * is one character inserted into the old text therefore keeps only that character ("8"). Anything else
 * (the selection had landed and the key replaced it, a delete, a paste of more than one character, such
 * as a gym code "AB3XQ9" over "AB") is kept as it is.
 */
export function firstKeyText(prev: string, next: string): string {
  if (next.length <= prev.length) return next;
  let p = 0;
  while (p < prev.length && next[p] === prev[p]) p++;
  const added = next.length - prev.length;
  if (added !== 1) return next; // a paste, not a key
  if (next.slice(p + added) !== prev.slice(p)) return next;
  return next.slice(p, p + added);
}
