/**
 * R-985 build check (owner, 11 Dec 2026): find every title and tab label in the phone app that could split a word
 * in the middle at the largest text ("Exerci / ses", "Summar / y"). Runs in seconds, no phone.
 *
 * A TITLE is a <Text> (or Animated.Text) that is a heading (accessibilityRole="header" / role="heading") or uses a
 * title font (type.display, type.displaySemi, type.heading), at 20 sp or more. A TAB LABEL is any <Text> inside a
 * Pressable with accessibilityRole="tab". A COLUMN LABEL is a <Text> with a fixed width (width: N) holding written words
 * ("Set" over the set numbers split "Se / t" on the iPhone at the largest text). Each must be drawn by WholeWordsText (with plain words inside), or be a
 * one-line shrink (numberOfLines={1} + adjustsFontSizeToFit). A size the check cannot work out counts as big: the
 * site must then be guarded or listed in EXEMPT with its reason.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const SIZE: Record<string, number> = { hero: 40, h1: 28, h2: 22, h3: 17, body: 15, sub: 13, caption: 11 };
export const TITLE_MIN_SP = 20;

export type Finding = { file: string; line: number; why: string; snippet: string };

/** Words written in the element itself: raw text, or quoted strings inside {...}; null when there are none. PURE. */
export function literalWords(body: string): string | null {
  const noComments = body.replace(/\/\*[\s\S]*?\*\//g, '');
  const kept = noComments.replace(/\{[^}]*\}/g, (m) => (m.match(/'[^']*'|"[^"]*"/g) ?? []).join(' '));
  return /\p{L}{2,}/u.test(kept) ? kept.trim() : null;
}

/** Sites that are not words (initials, numbers, clock art) or are frozen shared pieces reviewed by hand. */
export const EXEMPT: readonly { file: string; has: string; why: string }[] = [
  { file: 'app/report/[period].tsx', has: '{big}', why: 'a big number' },
  { file: 'onboarding/components/GymFirstJoin.tsx', has: 'gymInitial(', why: 'one or two initials in a badge' },
  { file: 'onboarding/components/WelcomePhone.tsx', has: 'gymInitial(', why: 'one or two initials in a badge' },
  { file: 'onboarding/components/JoinQuiet.tsx', has: 'gymInitial(', why: 'one or two initials in a badge' },
  { file: 'onboarding/components/SignFirst.tsx', has: 'gymInitial(', why: 'one or two initials in a badge' },
  { file: 'onboarding/components/IntroSlides.tsx', has: 'WATCH_ART.time', why: 'a clock time in a drawing' },
  { file: 'onboarding/components/IntroSlides.tsx', has: 'GYM_ART.initials', why: 'initials in a drawing' },
  { file: 'onboarding/components/IntroSlides.tsx', has: 'BEAT_CARD.setHead', why: "'SET' in a drawing whose text is capped at 1.2x (ART_CAP): fits its 34 wide column" },
  { file: 'shop/MateProfileScreen.tsx', has: 'initialsOf(', why: 'initials in a round picture' },
  { file: 'tracker/components/profile/Avatar.tsx', has: 'initialOf(', why: 'one initial in a round picture' },
  { file: 'tracker/components/progress/TodayGoalCard.tsx', has: '{t.big}', why: 'a big number' },
  { file: 'app/calendar.tsx', has: '{year}', why: 'a year number' },
  { file: 'tracker/components/TrackerTabBar.tsx', has: "badge > 9 ? '9+'", why: 'the unread-count badge number on a tab' },
  { file: 'components/ui/LoadError.tsx', has: '{title}', why: 'frozen shared piece; at most h3 (17 sp), centred on the full width' },
];

function walk(dir: string, out: string[]): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.tsx')) out.push(p);
  }
  return out;
}

/** The opening tag starting at i (braces counted, so `=>` and `{...}` inside do not end it). */
export function openingTag(s: string, i: number): string {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0 && s[j - 1] !== '=') return s.slice(i, j + 1);
  }
  return s.slice(i);
}

/** Largest size named in a fontSize expression; null when none can be read (a variable, a sum of unknowns). */
export function sizeOfExpr(expr: string): number | null {
  const found: number[] = [];
  for (const m of expr.matchAll(/type\.size\.(\w+)/g)) if (SIZE[m[1]] != null) found.push(SIZE[m[1]]);
  for (const m of expr.matchAll(/(?<![\w.])(\d+(?:\.\d+)?)(?![\w.])/g)) found.push(Number(m[1]));
  if (/\*/.test(expr) && found.length > 0) return Math.max(...found) * 1.5; // a scaled size: treat as big
  return found.length ? Math.max(...found) : null;
}

/** The text's size: from its own style, else from a style variable or function defined in the same file. */
export function sizeOf(tag: string, file: string): number | null {
  const own = tag.match(/fontSize:\s*([^,}\n]+)/);
  if (own) return sizeOfExpr(own[1]);
  const ref = tag.match(/style=\{\s*\[?\s*(?:\{\s*\.\.\.)?([A-Za-z_]\w*)/);
  if (ref) {
    const def = file.match(new RegExp(`(?:const|function|let)\\s+${ref[1]}\\b[\\s\\S]{0,500}?fontSize:\\s*([^,}\\n]+)`));
    if (def) return sizeOfExpr(def[1]);
  }
  return null;
}

function guarded(tag: string): boolean {
  if (tag.startsWith('<WholeWordsText')) return true;
  return /numberOfLines=\{1\}/.test(tag) && /adjustsFontSizeToFit/.test(tag);
}

function children(s: string, openEnd: number, name: string): string {
  const close = s.indexOf(`</${name}>`, openEnd);
  return close < 0 ? '' : s.slice(openEnd, close);
}

export function scanFile(rel: string, s: string): Finding[] {
  const out: Finding[] = [];
  const lineOf = (i: number) => s.slice(0, i).split('\n').length;
  const exempt = (body: string) => EXEMPT.some((e) => e.file === rel && body.includes(e.has));
  // Style constants with a fixed width (`const key = { ..., width: 64 }`); minWidth / maxWidth do not count.
  const fixedWidthStyles = [...s.matchAll(/const (\w+)\s*=\s*\{[^{}]*\bwidth:\s*\d+[^{}]*\}/g)].map((m) => m[1]);

  // Tab rows: every Text inside a Pressable that is a tab.
  const tabRanges: [number, number][] = [];
  for (const m of s.matchAll(/<Pressable\b/g)) {
    const tag = openingTag(s, m.index);
    if (!/accessibilityRole="tab"|role="tab"/.test(tag)) continue;
    const end = s.indexOf('</Pressable>', m.index + tag.length);
    tabRanges.push([m.index + tag.length, end < 0 ? s.length : end]);
  }

  for (const m of s.matchAll(/<(WholeWordsText|Animated\.Text|Text)\b/g)) {
    const name = m[1];
    const tag = openingTag(s, m.index);
    const body = children(s, m.index + tag.length, name);
    const inTab = tabRanges.some(([a, b]) => m.index > a && m.index < b);
    const heading = /accessibilityRole="header"|role="heading"/.test(tag);
    const titleFont = /fontFamily:\s*type\.(display|displaySemi|heading)\b/.test(tag);
    let title = false;
    if (heading || titleFont) {
      const size = sizeOf(tag, s);
      title = size == null || size >= TITLE_MIN_SP;
    }
    // R-1023 (run 48984323076): "Nam / e" and "Phon / e" at the largest text came from a style constant
    // (`const key = { ..., width: 64 }`, `<Text style={key}>{W.nameRow}</Text>`), which the inline check could not see.
    // So a fixed width also counts when the Text's style names such a constant in the same file, and the words also
    // count when they come from a words object (`{W.nameRow}`, `{WORDS.title}`).
    const namedWidth = fixedWidthStyles.some((c) => new RegExp(`style=\\{\\[?\\s*${c}\\b`).test(tag));
    const wordsRef = /^\{\s*[A-Z]\w*\.\w+\s*\}$/.test(body.trim());
    const column = (/\bwidth:\s*\d+/.test(tag) || namedWidth) && (literalWords(body) != null || wordsRef);
    if (!inTab && !title && !column && name !== 'WholeWordsText') continue;
    if (exempt(body)) continue;
    const snippet = (tag.split('\n')[0] + ' ' + body.trim().split('\n')[0]).slice(0, 120);
    if (name === 'WholeWordsText') {
      if (body.includes('<')) out.push({ file: rel, line: lineOf(m.index), why: 'WholeWordsText needs plain words inside (no icon or styled piece)', snippet });
      continue;
    }
    if (guarded(tag)) continue;
    out.push({ file: rel, line: lineOf(m.index), why: inTab ? 'tab label can split a word at large text' : title ? 'title can split a word at large text' : 'column label in a fixed width can split a word at large text', snippet });
  }
  return out;
}

export function scanApp(srcDir: string): Finding[] {
  const out: Finding[] = [];
  for (const p of walk(srcDir, [])) {
    const rel = relative(srcDir, p).split(sep).join('/');
    out.push(...scanFile(rel, readFileSync(p, 'utf8')));
  }
  return out;
}
