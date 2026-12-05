/**
 * R-788 (OWNER-INBOX F306): the words for the body AREA each muscle is in. Trainers, like new
 * members, type "back", "legs", "core", "arms" (or the Hindi gym words "peeth", "taang"), not
 * "lats" or "quads". The exercise picker lists every exercise whose MAIN muscle is in the area.
 *
 * The member app holds the same list (apps/mobile/src/tracker/catalog/muscles.ts, BODY_AREA); a
 * mobile test reads this file and fails when the two differ. Keep ONE muscle per line.
 */
import type { Muscle } from './exerciseCatalog';

export const BODY_AREA: Record<Muscle, readonly string[]> = {
  chest: ['chest', 'pec', 'chhati', 'chati', 'chhaati', 'छाती', 'chaati', 'seena', 'सीना'],
  front_delts: ['shoulder', 'kandha', 'kandhe', 'कंधा', 'कंधे', 'kandhon'],
  side_delts: ['shoulder', 'kandha', 'kandhe', 'कंधा', 'कंधे', 'kandhon'],
  rear_delts: ['shoulder', 'kandha', 'kandhe', 'कंधा', 'कंधे', 'kandhon'],
  lats: ['back', 'peeth', 'pith', 'पीठ'],
  upper_back: ['back', 'peeth', 'pith', 'पीठ'],
  traps: ['back', 'peeth', 'pith', 'पीठ'],
  lower_back: ['back', 'peeth', 'pith', 'पीठ', 'kamar', 'कमर'],
  biceps: ['arm', 'baju', 'bazu', 'बाजू', 'dole', 'डोले', 'baaju', 'baazu', 'haath', 'हाथ'],
  triceps: ['arm', 'baju', 'bazu', 'बाजू', 'baaju', 'baazu', 'haath', 'हाथ'],
  forearms: ['arm', 'baju', 'bazu', 'बाजू', 'baaju', 'baazu', 'haath', 'हाथ'],
  abs: ['core', 'stomach', 'pet', 'पेट', 'tummy'],
  obliques: ['core', 'stomach', 'pet', 'पेट', 'tummy', 'kamar', 'कमर'],
  glutes: ['leg', 'taang', 'टांग', 'टाँग', 'butt', 'hip', 'tang', 'tange', 'taange'],
  quads: ['leg', 'taang', 'टांग', 'टाँग', 'thigh', 'jangh', 'जांघ', 'tang', 'tange', 'taange', 'जाँघ'],
  hamstrings: ['leg', 'taang', 'टांग', 'टाँग', 'thigh', 'jangh', 'जांघ', 'tang', 'tange', 'taange', 'जाँघ'],
  adductors: ['leg', 'taang', 'टांग', 'टाँग', 'thigh', 'jangh', 'जांघ', 'tang', 'tange', 'taange', 'जाँघ'],
  abductors: ['leg', 'taang', 'टांग', 'टाँग', 'tang', 'tange', 'taange', 'hip', 'thigh'],
  calves: ['leg', 'taang', 'टांग', 'टाँग', 'pindli', 'पिंडली', 'tang', 'tange', 'taange'],
  cardio: [],
};

/**
 * R-788 G2 (6 Dec 2026): words that say nothing about the exercise ("leg day", "peeth ki exercise",
 * "belly fat") and short misspellings, read the same way as the member app's search.
 */
const FILLER = new Set(['with', 'the', 'and', 'a', 'an', 'on', 'of', 'for', 'exercise', 'exercises', 'workout', 'using', 'to', 'day', 'ki', 'ke', 'ka', 'liye', 'wala', 'wali', 'fat']);
const SPELLING: Record<string, string> = { lag: 'leg', lags: 'leg', bak: 'back', belly: 'stomach', bellies: 'stomach' };

/** The typed words the search uses: misspellings fixed, filler words dropped (all kept if only filler). */
export function searchWords(words: readonly string[]): string[] {
  const fixed = words.map((w) => (Object.prototype.hasOwnProperty.call(SPELLING, w) ? SPELLING[w] : w));
  const kept = fixed.filter((w) => !FILLER.has(w));
  return kept.length > 0 ? kept : fixed;
}

/** Every area word (for "is this whole search only area words?"). */
const ALL_AREA_WORDS = new Set(Object.values(BODY_AREA).flat());

/**
 * One typed word against one exercise's area words: the whole word, a plural ("legs" → leg), or
 * its first 3+ letters ("bac" → back). Two letters ("pe", "le") never match.
 */
export function areaWordHit(typed: string, areas: readonly string[]): boolean {
  const single = typed.length > 3 && typed.endsWith('s') ? typed.slice(0, -1) : typed;
  return areas.some((a) => a === typed || a === single || (typed.length >= 3 && a.startsWith(typed)));
}

/** True when every typed word is a body-area word ("back", "legs", "पीठ"). */
export function isAreaOnly(words: readonly string[]): boolean {
  return (
    words.length > 0 &&
    words.every((w) => {
      const single = w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w;
      return ALL_AREA_WORDS.has(w) || ALL_AREA_WORDS.has(single);
    })
  );
}

/** The area words of an exercise's main muscles. */
export function areaWordsOf(primary: readonly Muscle[]): string[] {
  return [...new Set(primary.flatMap((m) => BODY_AREA[m] ?? []))];
}
