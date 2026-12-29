/**
 * F658 (R-1415, owner, 29 Dec 2026: Today "is overloaded with information ... show only what's important at the time"):
 * the rules of the calm Today page. One list says who needs somebody now, one button a line; the members who stopped
 * coming stand in the same card; everything else is a closed row that already tells its number. PURE; the page is
 * ui/screens/Today.tsx, its parts ui/TodayNeeds.tsx and ui/Fold.tsx.
 */
import type { AtRiskRow } from './attendance';
import { trialState, waitingOnlineJoins } from './selfJoin';
import type { DateISO, Enquiry } from '../types';

/** Words for t(): the English key and its values. */
export interface Say {
  key: string;
  vars?: Record<string, string | number>;
}

/** The requests that are answered on Today itself: each opens its own card, under its line. */
export const SLOTS = ['phone-link', 'plan-request', 'online-join', 'desk-ask'] as const;
export type SlotKind = (typeof SLOTS)[number];

/** The place of each card (an alert, and a line of "Needs you", land there). */
export const SLOT_ANCHOR: Record<SlotKind, string> = {
  'phone-link': 'needs-phone-links',
  'plan-request': 'needs-plan-requests',
  'online-join': 'needs-online-joins',
  'desk-ask': 'needs-desk-asks',
};

export function isSlot(kind: string): kind is SlotKind {
  return (SLOTS as readonly string[]).includes(kind);
}

export function slotOfAnchor(anchor: string): SlotKind | null {
  return SLOTS.find((k) => SLOT_ANCHOR[k] === anchor) ?? null;
}

/** At most so many lines stand before "Show 3 more": the members who stopped coming must still be on a phone's first screen. */
export const LINES_FIRST = 3;
/** So many people who stopped coming stand on Today; the rest are one tap away. */
export const STOPPED_FIRST = 3;

/**
 * The lines that show. "Show 1 more" would take the place of the line itself, so one more line just shows.
 * A line whose card is open always shows, also from behind "Show more". PURE.
 */
export function firstLines<T extends { id: string }>(lines: readonly T[], all: boolean, open: string | null): { shown: T[]; more: number } {
  if (all || lines.length <= LINES_FIRST + 1) return { shown: [...lines], more: 0 };
  const shown = lines.filter((l, i) => i < LINES_FIRST || l.id === open);
  return { shown, more: lines.length - shown.length };
}

/** "Meera", or the full name where two that are named share a first name. */
function shortNames(names: readonly string[]): string[] {
  const full = names.map((n) => n.trim());
  const first = full.map((n) => n.split(/\s+/)[0] || n);
  return full.map((n, i) => (first.filter((f) => f === first[i]).length > 1 ? n : first[i]));
}

/** The people behind a line: "Asha Verma" for one, "Asha and Om", "Asha, Om and 3 more"; null when no name is known. PURE. */
export function namesLine(names: readonly (string | null | undefined)[]): Say | null {
  const known = names.filter((n): n is string => typeof n === 'string' && n.trim() !== '');
  if (known.length === 0 || known.length < names.length) return null;
  if (known.length === 1) return { key: '{name}', vars: { name: known[0].trim() } };
  const [a, b] = shortNames(known);
  if (known.length === 2) return { key: '{a} and {b}', vars: { a, b } };
  return { key: '{names} and {n} more', vars: { names: `${a}, ${b}`, n: known.length - 2 } };
}

/** Under "2 requests to answer": who asks for what, "Priya: pause." "Asha: renewal." ("Om: first plan."), the first two and how many more. PURE. */
export function planAskers(rows: readonly { kind: 'freeze' | 'renew'; memberName: string; first?: boolean }[]): Say[] {
  const names = shortNames(rows.map((r) => r.memberName));
  const said = rows.slice(0, 2).map((r, i): Say => ({ key: r.kind === 'freeze' ? '{name}: pause.' : r.first ? '{name}: first plan.' : '{name}: renewal.', vars: { name: names[i] } }));
  return rows.length > 2 ? [...said, { key: '{n} more.', vars: { n: rows.length - 2 } }] : said;
}

const days = (n: number, one: Say, many: Say): Say => (n === 1 ? one : many);

/**
 * The small line under a member of "Stopped coming": how long they are away, and what is usual for them. A new member did
 * not stop, they did not start well: `isNew` puts the word "New" beside the name. A freeze and closed days are not days
 * away (`awayDaysN`, the number that put them on the list). PURE.
 */
export function stoppedWords(row: Pick<AtRiskRow, 'profile' | 'band'>): { isNew: boolean; say: Say } {
  const { profile, band } = row;
  const joined = Math.max(1, profile.tenureDays);
  const v = profile.totalVisitsN;
  if (band === 'settling_in') {
    if (v === 0) return { isNew: true, say: days(joined, { key: 'Joined yesterday. No visit yet.' }, { key: 'Joined {n} days ago. No visit yet.', vars: { n: joined } }) };
    return { isNew: true, say: v === 1 ? { key: 'Only 1 visit in {n} days.', vars: { n: joined } } : { key: 'Only {v} visits in {n} days.', vars: { v, n: joined } } };
  }
  const away = profile.awayDaysN;
  if (profile.daysSinceVisit === null) return { isNew: false, say: days(joined, { key: 'Joined yesterday. Never checked in.' }, { key: 'Joined {n} days ago. Never checked in.', vars: { n: joined } }) };
  if (profile.usualGapDays === null) return { isNew: false, say: { key: '{n} days away.', vars: { n: away } } };
  const k = Math.round(7 / profile.usualGapDays);
  if (k >= 7) return { isNew: false, say: { key: '{n} days away. Usually comes every day.', vars: { n: away } } };
  if (k >= 2) return { isNew: false, say: { key: '{n} days away. Usually comes {k} times a week.', vars: { n: away, k } } };
  return { isNew: false, say: { key: '{n} days away. Usually comes every {gap} days.', vars: { n: away, gap: Math.round(profile.usualGapDays) } } };
}

/**
 * The requests of "Joined online" that wait for nobody: a free trial that still runs, or a request moved to a later day.
 * They are in no count of "Needs you" (joinsToReviewIds), so without a line of their own nobody could find them. PURE.
 */
export function quietJoins(enquiries: readonly Enquiry[] | null | undefined, today: DateISO): { trials: number; later: number } {
  let trials = 0;
  let later = 0;
  for (const { enquiry, join } of waitingOnlineJoins(enquiries)) {
    if (join.paid) continue; // counted: joinsToReviewIds
    const trial = trialState(join, today);
    if (trial && trial.kind !== 'ended') trials += 1;
    else if (typeof enquiry.followUpOn === 'string' && enquiry.followUpOn > today) later += 1;
  }
  return { trials, later };
}
