/**
 * R-1287: the plan's buttons, a report request and a fee are parts of the membership card that ask the gym only after
 * the gym said who she is, so they came one answer later than the page and pushed "Message your gym" down. When the
 * phone keeps an answer that says she is a member, they are asked at the same time as the plan. The part takes that
 * answer when it is drawn: the gym gets the same calls as before, only earlier.
 */
export type EarlyPart = 'plan' | 'renewInfo' | 'report' | 'pay';

/** An answer that nobody took by then is old: the part asks again. */
export const EARLY_MS = 10_000;

const asked = new Map<EarlyPart, { key: string; at: number; answer: Promise<unknown> }>();

/** Ask now; `takeEarly` gives this answer to the part. */
export function askEarly<T>(part: EarlyPart, key: string, ask: () => Promise<T>, now: number = Date.now()): void {
  const answer = ask();
  // The part that takes it hears of a failure; without one it is only an answer that nobody needed.
  answer.catch((e: unknown) => console.log(`[gym] early ask of ${part} failed`, e instanceof Error ? e.message : e));
  asked.set(part, { key, at: now, answer });
}

/** The answer that was asked early for this member, once; else ask now. */
export function takeEarly<T>(part: EarlyPart, key: string, ask: () => Promise<T>, now: number = Date.now()): Promise<T> {
  const e = asked.get(part);
  asked.delete(part);
  if (e && e.key === key && Math.abs(now - e.at) < EARLY_MS) return e.answer as Promise<T>;
  return ask();
}
