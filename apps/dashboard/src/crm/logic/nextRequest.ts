/**
 * R-1189 (design D5): after a member is saved, the next person who asked today is one tap away (ui/NextRequestButton.tsx).
 * Only this day, and the newest first: a request stays open until the person comes in and pays, so the oldest one is often
 * somebody who never came. Older requests stay on Today. PURE.
 */
import type { DateISO, Enquiry } from '../types';
import { dateISOFromEpoch } from './dates';
import { firstName } from './decline';
import { deskAskOf } from './deskAsk';
import { joinsToReviewIds, openDeskAskIds } from './needsYou';
import { hasRealName } from './oneForm';
import { selfJoinOf } from './selfJoin';

export interface NextRequest {
  kind: 'online-join' | 'desk-ask';
  /** The enquiry's id, as the row on Today has it. */
  id: string;
  /** Their first name; '' when their app sent none. */
  first: string;
  /** How many asked today and still wait, with this one. */
  waiting: number;
}

/** The newest request of this day (India) that still waits, by the rule of "Needs you"; null when nobody waits. PURE. */
export function nextRequest(enquiries: readonly Enquiry[] | null | undefined, today: DateISO): NextRequest | null {
  const joins = new Set(joinsToReviewIds(enquiries, today));
  const asks = new Set(openDeskAskIds(enquiries));
  const waiting: { kind: NextRequest['kind']; id: string; name: string; at: number }[] = [];
  for (const e of enquiries ?? []) {
    const kind = joins.has(e.id) ? 'online-join' : asks.has(e.id) ? 'desk-ask' : null;
    if (!kind) continue;
    const at = kind === 'online-join' ? selfJoinOf(e)?.at : deskAskOf(e)?.at;
    if (at !== undefined && dateISOFromEpoch(at) === today) waiting.push({ kind, id: e.id, name: e.name, at });
  }
  waiting.sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1));
  const next = waiting[0];
  if (!next) return null;
  return { kind: next.kind, id: next.id, first: hasRealName(next.name) ? firstName(next.name) : '', waiting: waiting.length };
}

/** The button's words (English; drawn through t()). */
export const NEXT_REQUEST_WORDS = {
  one: 'Next request: {first}', // member-words
  more: 'Next request: {first} ({n} asked today)', // member-words
  noName: 'Next request', // member-words
} as const;

/** What the button says for this person. PURE. */
export function nextRequestLine(next: NextRequest): { words: string; values?: Record<string, string | number> } {
  if (!next.first) return { words: NEXT_REQUEST_WORDS.noName };
  if (next.waiting === 1) return { words: NEXT_REQUEST_WORDS.one, values: { first: next.first } };
  return { words: NEXT_REQUEST_WORDS.more, values: { first: next.first, n: next.waiting } };
}
