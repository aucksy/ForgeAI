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
  chest: ['chest', 'pec', 'chhati', 'chati', 'chhaati', 'छाती'],
  front_delts: ['shoulder', 'kandha', 'kandhe', 'कंधा', 'कंधे'],
  side_delts: ['shoulder', 'kandha', 'kandhe', 'कंधा', 'कंधे'],
  rear_delts: ['shoulder', 'kandha', 'kandhe', 'कंधा', 'कंधे'],
  lats: ['back', 'peeth', 'pith', 'पीठ'],
  upper_back: ['back', 'peeth', 'pith', 'पीठ'],
  traps: ['back', 'peeth', 'pith', 'पीठ'],
  lower_back: ['back', 'peeth', 'pith', 'पीठ', 'kamar', 'कमर'],
  biceps: ['arm', 'baju', 'bazu', 'बाजू', 'dole', 'डोले'],
  triceps: ['arm', 'baju', 'bazu', 'बाजू'],
  forearms: ['arm', 'baju', 'bazu', 'बाजू'],
  abs: ['core', 'stomach', 'belly', 'pet', 'पेट'],
  obliques: ['core', 'stomach', 'belly', 'pet', 'पेट'],
  glutes: ['leg', 'taang', 'टांग', 'टाँग', 'butt', 'hip'],
  quads: ['leg', 'taang', 'टांग', 'टाँग', 'thigh', 'jangh', 'जांघ'],
  hamstrings: ['leg', 'taang', 'टांग', 'टाँग', 'thigh', 'jangh', 'जांघ'],
  adductors: ['leg', 'taang', 'टांग', 'टाँग', 'thigh', 'jangh', 'जांघ'],
  abductors: ['leg', 'taang', 'टांग', 'टाँग'],
  calves: ['leg', 'taang', 'टांग', 'टाँग', 'pindli', 'पिंडली'],
  cardio: [],
};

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
