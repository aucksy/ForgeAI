/**
 * R-1397 (openspec arrow-keys-and-open-pages): a row of buttons that acts as one choice (role "radiogroup") moves with the
 * arrow keys, as a screen reader says it does: the next or the previous choice is picked, and after the last comes the first.
 */
import type { KeyboardEvent } from 'react';

const STEP = new Map([['ArrowRight', 1], ['ArrowDown', 1], ['ArrowLeft', -1], ['ArrowUp', -1]]);

/** Where an arrow key goes from choice `at` of `count`; null for every other key. PURE. */
export function radioStep(key: string, at: number, count: number): number | null {
  const step = STEP.get(key);
  if (!step || count < 2 || at < 0) return null;
  return (at + step + count) % count;
}

/** `onKeyDown` of the element with role "radiogroup". Its choices are buttons with role "radio". */
export function radioKeys(e: KeyboardEvent<HTMLElement>): void {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="radio"]:not(:disabled)')];
  const to = radioStep(e.key, all.indexOf(e.target as HTMLButtonElement), all.length);
  if (to === null) return;
  e.preventDefault();
  all[to]!.focus();
  all[to]!.click();
}
