/**
 * Quick action buttons at the top of Today (owner backlog, Planned; built 21 Oct 2026): big icon
 * buttons for the desk's most common jobs, which the owner picks and puts in order. Each button is a
 * link to a page that already does the job (two open their "add" form straight away). The choice is
 * kept with the gym (R-1211), so each device shows the same buttons; until the owner picks for the gym, a device shows its
 * own old choice. A person only sees buttons for pages they may open. PURE.
 */
import type { IconName } from '../ui/icons';

export type QuickActionId = 'new-member' | 'dues' | 'check-in' | 'shop' | 'new-enquiry' | 'expense' | 'invite' | 'workouts';

export interface QuickAction {
  id: QuickActionId;
  label: string;
  path: string;
  icon: IconName;
}

export const QUICK_ACTIONS: readonly QuickAction[] = [
  { id: 'new-member', label: 'New member', path: '/members/new', icon: 'members' },
  { id: 'dues', label: 'Collect dues', path: '/money/dues', icon: 'money' },
  { id: 'check-in', label: 'Check in', path: '/attendance', icon: 'visits' },
  { id: 'shop', label: 'Shop orders', path: '/shop', icon: 'shop' },
  { id: 'new-enquiry', label: 'New enquiry', path: '/enquiries/new', icon: 'today' },
  { id: 'expense', label: 'Add expense', path: '/expenses', icon: 'money' },
  { id: 'invite', label: 'Invite poster', path: '/settings/invite', icon: 'more' },
  { id: 'workouts', label: 'Workout plans', path: '/workouts', icon: 'workouts' },
];

export const DEFAULT_QUICK: readonly QuickActionId[] = ['new-member', 'dues', 'check-in', 'shop'];
export const MAX_QUICK = 6;

const byId = new Map(QUICK_ACTIONS.map((a) => [a.id, a]));

/** A saved list made safe: known ids only, no repeats, at most 6; nothing saved = the default. */
export function normalizeQuick(saved: unknown): QuickActionId[] {
  if (!Array.isArray(saved)) return [...DEFAULT_QUICK];
  const out: QuickActionId[] = [];
  for (const id of saved) {
    if (typeof id === 'string' && byId.has(id as QuickActionId) && !out.includes(id as QuickActionId)) out.push(id as QuickActionId);
    if (out.length === MAX_QUICK) break;
  }
  return out;
}

/** R-1211: the gym's own list when the owner picked one (also an empty one), else what this device had, else the default. */
export function quickFor(gym: string[] | null | undefined, device: unknown): QuickActionId[] {
  return normalizeQuick(Array.isArray(gym) ? gym : device);
}

/** Same buttons in the same order? */
export function sameQuick(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/**
 * R-1211: the list to save when the sheet closes; null = nothing to save. "Done" with nothing changed still shares this
 * device's buttons the first time (the gym has no list yet); closing in another way then sends nothing.
 */
export function quickToSave(shown: readonly QuickActionId[], opened: readonly QuickActionId[], gymHas: boolean, how: 'done' | 'close'): QuickActionId[] | null {
  return !sameQuick(shown, opened) || (how === 'done' && !gymHas) ? [...shown] : null;
}

/** The buttons to draw, in order, leaving out pages this person may not open. */
export function quickButtons(ids: readonly QuickActionId[], mayOpen: (path: string) => boolean): QuickAction[] {
  return ids.map((id) => byId.get(id)).filter((a): a is QuickAction => Boolean(a) && mayOpen(a!.path));
}

/** Turn a button on (added at the end, while there is room) or off. */
export function toggleQuick(ids: readonly QuickActionId[], id: QuickActionId): QuickActionId[] {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  return ids.length >= MAX_QUICK ? [...ids] : [...ids, id];
}

/** Move a button one place earlier (-1) or later (+1). */
export function moveQuick(ids: readonly QuickActionId[], id: QuickActionId, dir: -1 | 1): QuickActionId[] {
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return [...ids];
  const out = [...ids];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** One row of the "Quick buttons" sheet. `at`: place in the saved order (-1 when not chosen). */
export interface QuickSheetRow {
  action: QuickAction;
  on: boolean;
  at: number;
  /** The first row that is not chosen, when chosen rows sit above it: a line separates the two groups. */
  groupStart: boolean;
}

/**
 * R-846: the sheet's rows: the chosen buttons first, in the order Today shows them, then every other button in
 * catalogue order. An arrow press or a tick therefore moves the row where the owner can see it.
 */
export function sheetRows(ids: readonly QuickActionId[]): QuickSheetRow[] {
  const chosen = ids.map((id) => byId.get(id)).filter((a): a is QuickAction => Boolean(a));
  const rest = QUICK_ACTIONS.filter((a) => !ids.includes(a.id));
  return [
    ...chosen.map((action, at) => ({ action, on: true, at, groupStart: false })),
    ...rest.map((action, i) => ({ action, on: false, at: -1, groupStart: i === 0 && chosen.length > 0 })),
  ];
}

/** How long after a tick a tap on a DIFFERENT row is taken as the same double tap (that row just slid in). */
export const TOGGLE_SETTLE_MS = 500;

/**
 * R-846: may this tick or untick go ahead? A tick moves its row, so the second tap of a double tap lands on the
 * row that slid under the finger; that tap is ignored. The same row (a keyboard user pressing Space twice) is
 * always taken.
 */
export function acceptToggle(last: { id: QuickActionId; at: number } | null, id: QuickActionId, now: number): boolean {
  return !last || last.id === id || now - last.at >= TOGGLE_SETTLE_MS;
}

/** R-846 G5: the last arrow press (which row, which way, when). */
export interface MoveTap {
  id: QuickActionId;
  dir: -1 | 1;
  at: number;
}

/**
 * R-846 G5 (code review): which row an arrow press moves. A move slides another row under the finger, so a quick
 * second press (within TOGGLE_SETTLE_MS) on a different row's arrow moves the row that just moved on, the way the
 * owner meant it; a quick press the other way on a different row is ignored (null). The same row is always taken.
 */
export function moveTarget(last: MoveTap | null, id: QuickActionId, dir: -1 | 1, now: number): QuickActionId | null {
  if (!last || last.id === id || now - last.at >= TOGGLE_SETTLE_MS) return id;
  return last.dir === dir ? last.id : null;
}

/** R-846: what a screen reader hears after a move or tick: "Shop orders, place 3 of 4" or "..., not on Today". */
export function placeWords(label: string, ids: readonly QuickActionId[], id: QuickActionId): string {
  const i = ids.indexOf(id);
  return i < 0 ? `${label}, not on Today` : `${label}, place ${i + 1} of ${ids.length}`;
}
