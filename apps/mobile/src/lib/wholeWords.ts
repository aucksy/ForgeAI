/**
 * R-985 (owner, 11 Dec 2026): at the largest phone text a title or tab never splits a word in the middle
 * ("Exerci / ses", "Summar / y"). The pure rules behind WholeWordsText: is a word split, how far to shrink, and
 * the plain words of a title. No React Native imports, so the unit tests can load it.
 */

/** One drawn line, as onTextLayout reports it (Android keeps the trailing space; iPhone may trim it). */
export type DrawnLine = { readonly text: string; readonly width?: number };

const WORD_CHAR = /[\p{L}\p{M}\p{N}]/u;

/** Rounding room (dp) when the reported lines are checked against the box (splitsAWord). */
export const PHANTOM_SLACK = 1.5;

/**
 * True when the phone broke a word between two letters: the end of one line and the start of the next, joined
 * with nothing between them, sit inside ONE word of the full text. A normal wrap at a space is never a split, even
 * when the phone trimmed the space (the joined piece then spans two words). A break after a hyphen, slash or dot
 * ("Pull- / up", "Push/ / Pull") is allowed, and so is a line the text itself ends with a newline.
 *
 * `boxWidth` (the width the text was really given, from onLayout): Android can REPORT "Summar / y" for a label sized
 * to its own words (a rounding in its line measure) while it DRAWS "Summary" whole (owner text 1.3, run 48817102159:
 * every tab shrank for nothing). A real split needs more room than the box: the two lines together are wider than
 * it. When both lines together fit the box, the word fits and the report is ignored. PURE.
 */
export function splitsAWord(lines: readonly DrawnLine[], full: string, boxWidth?: number): boolean {
  if (lines.length < 2) return false;
  const words = full.split(/\s+/).filter(Boolean);
  for (let i = 0; i < lines.length - 1; i++) {
    const a = lines[i].text;
    const b = lines[i + 1].text;
    if (a.length === 0 || b.length === 0) continue;
    if (/\s$/.test(a) || /^\s/.test(b)) continue;
    const last = a.charAt(a.length - 1);
    const first = b.charAt(0);
    if (!WORD_CHAR.test(last) || !WORD_CHAR.test(first)) continue;
    const tail = a.split(/\s+/).pop() ?? '';
    const head = b.split(/\s+/)[0] ?? '';
    const joined = tail + head;
    if (!words.some((w) => w.includes(joined))) continue;
    const wa = lines[i].width;
    const wb = lines[i + 1].width;
    const fitsTheBox =
      boxWidth != null && boxWidth > 0 && typeof wa === 'number' && typeof wb === 'number' && wa + wb <= boxWidth + PHANTOM_SLACK;
    if (!fitsTheBox) return true;
  }
  return false;
}

/** Each step draws the text 10 % smaller. */
export const WHOLE_WORDS_STEP = 0.9;

/**
 * The lowest factor: never smaller than the size a member on normal text sees (factor x growth >= 1). At normal
 * text (growth 1) that is 1, so the guard never changes a normal-size screen. PURE.
 */
export function wholeWordsFloor(growth: number): number {
  if (!(growth > 1)) return 1;
  return 1 / growth;
}

/** The next, smaller factor, or null when it is already at the floor (the word then breaks as before). PURE. */
export function nextWholeWordsFactor(factor: number, growth: number): number | null {
  const floor = wholeWordsFloor(growth);
  if (factor <= floor + 1e-6) return null;
  return Math.max(floor, factor * WHOLE_WORDS_STEP);
}

/**
 * How many times its own size the text is really drawn: the phone's text size, held to the cap the text passes
 * (or its size tier's cap). PURE.
 */
export function drawnGrowth(fontScale: number, cap: number | undefined): number {
  const s = fontScale > 0 ? fontScale : 1;
  if (cap == null || !(cap >= 1)) return s;
  return Math.min(s, cap);
}

/** The plain words of a title's children, or null when a child is not plain text (an icon, a styled piece). PURE. */
export function plainTextOf(children: unknown): string | null {
  if (children == null || children === false || children === true) return '';
  if (typeof children === 'string') return children;
  if (typeof children === 'number') return String(children);
  if (Array.isArray(children)) {
    let out = '';
    for (const c of children) {
      const t = plainTextOf(c);
      if (t == null) return null;
      out += t;
    }
    return out;
  }
  return null;
}
