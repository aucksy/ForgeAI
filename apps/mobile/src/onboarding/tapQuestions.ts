/**
 * join-one-journey (review of group B, point 7): the questions that a tap asks before it joins (the 18+ tick, the age, the
 * open orders), one after the other. The page can close during each of them; then the tap ends there: no next question, no
 * words, and nothing is joined or held behind a page that she left. PURE (tapQuestions.test.ts).
 */

/** One question: words = they stand in the way (shown to her); null = go on. */
export type TapQuestion = () => string | null | Promise<string | null>;

export type TapAsked = { kind: 'go' } | { kind: 'closed' } | { kind: 'words'; words: string };

export async function tapQuestions(closed: () => boolean, questions: readonly TapQuestion[]): Promise<TapAsked> {
  for (const ask of questions) {
    if (closed()) return { kind: 'closed' };
    const words = await ask();
    if (closed()) return { kind: 'closed' };
    if (words) return { kind: 'words', words };
  }
  return { kind: 'go' };
}
