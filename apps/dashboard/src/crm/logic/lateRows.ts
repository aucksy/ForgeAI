/**
 * R-1420 (TF-582): six rows of the menu are there only when the gym's server says so (AI Assistant, All branches, Member
 * messages, Training progress, Member questions, Your web page). Each answer came a moment after the page, its row pushed
 * the rows below it down, and a tap in that moment opened the wrong page. Now each row has its place from the first
 * moment: it follows what this device was told the last time, and on a new device the usual answer for that person.
 * The side menu and the page More both ask here (ui/useLateRows.ts). Only what is drawn: the server still decides what a
 * person may read. PURE, but for the small store at the end.
 */

export type LateRow = 'assistant' | 'branches' | 'talk' | 'trainer' | 'questions' | 'webPage';
export const LATE_ROWS: readonly LateRow[] = ['assistant', 'branches', 'talk', 'trainer', 'questions', 'webPage'];

/** `yes` / `no`: the server said so. `unknown`: no answer yet (or no internet). `unread`: it answered nothing we can use. */
export type LateAnswer = 'yes' | 'no' | 'unknown' | 'unread';
export type LateAnswers = Readonly<Record<LateRow, LateAnswer>>;
/** What this device was told the last time, for one person in one branch. */
export type KeptRows = Readonly<Partial<Record<LateRow, boolean>>>;

/** The usual answer, for a device that was never told. Desk staff have no trainer pages without the owner's tick. */
export function usualRow(row: LateRow, owner: boolean): boolean {
  if (row === 'talk') return true;
  if (row === 'branches' || row === 'webPage') return false;
  return owner;
}

/** Is this row drawn now? PURE. */
export function lateRowShown(row: LateRow, answer: LateAnswer, kept: KeptRows, owner: boolean): boolean {
  if (answer === 'yes') return true;
  if (answer === 'no') return false;
  return kept[row] ?? (answer === 'unknown' && usualRow(row, owner));
}

/** What to keep after these answers; the same object when nothing is new. Only a real yes or no is kept. PURE. */
export function keepAnswers(kept: KeptRows, answers: LateAnswers): KeptRows {
  let next: Partial<Record<LateRow, boolean>> | null = null;
  for (const row of LATE_ROWS) {
    const a = answers[row];
    if (a !== 'yes' && a !== 'no') continue;
    if (kept[row] === (a === 'yes')) continue;
    next = { ...(next ?? kept), [row]: a === 'yes' };
  }
  return next ?? kept;
}

// ---------------------------------------------------------------- kept in this browser

export const LATE_ROWS_KEY = 'forgeai.menu.rows.v1';
/** People and branches kept on one device; the oldest goes first. */
export const LATE_ROWS_MAX = 12;

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

type Entry = readonly [who: string, rows: KeptRows];

function readAll(store: Store | null): Entry[] {
  if (!store) return [];
  try {
    const v = JSON.parse(store.getItem(LATE_ROWS_KEY) ?? '[]') as unknown;
    if (!Array.isArray(v)) return [];
    const out: Entry[] = [];
    for (const e of v as unknown[]) {
      if (!Array.isArray(e) || typeof e[0] !== 'string' || !e[1] || typeof e[1] !== 'object') continue;
      const raw = e[1] as Record<string, unknown>;
      const rows: Partial<Record<LateRow, boolean>> = {};
      for (const row of LATE_ROWS) if (typeof raw[row] === 'boolean') rows[row] = raw[row] as boolean;
      out.push([e[0], rows]);
    }
    return out;
  } catch (e) {
    console.warn('[menu] the kept rows are unreadable', e);
    return [];
  }
}

/** What this device was told for `who`; nothing when never told, or when storage is blocked. */
export function readKeptRows(store: Store | null, who: string): KeptRows {
  return readAll(store).find((e) => e[0] === who)?.[1] ?? {};
}

export function saveKeptRows(store: Store | null, who: string, rows: KeptRows): void {
  if (!store) return;
  try {
    const rest = readAll(store).filter((e) => e[0] !== who);
    store.setItem(LATE_ROWS_KEY, JSON.stringify([...rest, [who, rows] as Entry].slice(-LATE_ROWS_MAX)));
  } catch (e) {
    console.warn('[menu] could not keep the rows', e);
  }
}
