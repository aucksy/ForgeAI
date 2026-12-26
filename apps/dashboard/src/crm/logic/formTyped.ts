/**
 * R-1314 (audit L9-forms-01): a form with typed words asks before it closes. PURE: what counts as typed, and which question fits.
 */

/** A question to show: the English words and what stands in them. */
export interface CloseQuestion {
  words: string;
  vars?: Record<string, string>;
  /** Nothing is left to type: the button says "Stay here". 'close': to close is also the right step, so that button is the bright one. */
  stay?: 'stay' | 'close';
}

export const CLOSE_WORDS = {
  typed: 'Close this form? What you typed and did not save will be lost.',
  planMissing: '{name} is saved. The plan is not. Close this form?',
  mayLand: 'The last save may still go through. Close this form, then look at the page before you do it again.',
  close: 'Close form',
  keep: 'Keep typing',
  stay: 'Stay here',
} as const;

/** True when any text of the two records differs. Spaces around a text do not count. */
export function formTyped(first: Readonly<Record<string, unknown>>, now: Readonly<Record<string, unknown>>): boolean {
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : v);
  return [...new Set([...Object.keys(first), ...Object.keys(now)])].some((k) => text(first[k]) !== text(now[k]));
}

/** True when any of these boxes holds words. */
export function anyText(...values: string[]): boolean {
  return values.some((v) => v.trim() !== '');
}

/** The save got no answer and waits in memory: the next refresh sends it (`mayLand` is set in data/cloud.ts, pushOnce). */
export function saveMayLand(e: unknown): boolean {
  const marked = (x: unknown) => typeof x === 'object' && x !== null && (x as { mayLand?: unknown }).mayLand === true;
  return marked(e) || (typeof e === 'object' && e !== null && marked((e as { reason?: unknown }).reason));
}

export interface CloseState {
  typed: boolean;
  /** The save is on its way, or it is done and only "Done" is left. */
  saving: boolean;
  /** The plan and the money are on this device and go by themselves (STUCK_WORDS). */
  kept: boolean;
  mayLand: boolean;
  /** The member is saved and their plan is not. */
  savedName: string | null;
}

/** The question before the form closes, or null: it closes at once. The first row that fits. */
export function closeQuestion(s: CloseState): CloseQuestion | null {
  if (s.saving || s.kept) return null;
  if (s.mayLand) return { words: CLOSE_WORDS.mayLand, stay: 'close' };
  if (s.savedName !== null) return { words: CLOSE_WORDS.planMissing, vars: { name: s.savedName }, stay: 'stay' };
  return s.typed ? { words: CLOSE_WORDS.typed } : null;
}
