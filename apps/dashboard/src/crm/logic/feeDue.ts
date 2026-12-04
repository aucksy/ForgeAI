/**
 * R-893 (owner, 4 Dec 2026): pay-by days and the staff "Due amount reminders" card. PURE.
 * G3 (tests first): the shapes only; every function is built in the next commit.
 */
import type { DateISO, Member, Membership, Paise, Payment } from '../types';

export type DueStateKind = 'paid' | 'coming' | 'today' | 'late' | 'not_started';

export interface DueState {
  unpaidP: Paise;
  dueOn: DateISO | null;
  state: DueStateKind;
  lateDays: number;
  lateFrom: DateISO | null;
}

const notYet = (): never => {
  throw new Error('R-893: not built yet');
};

/** One plan's due state: the pay-by day wins when there is one; else the old rule (late from the plan's start). */
export function dueState(_m: Membership, _payments: readonly Payment[], _today: DateISO): DueState {
  return notYet();
}

export interface FeeDueRow {
  memberId: string;
  membershipId: string;
  name: string;
  phone: string | null;
}

export interface FeeDueList {
  day: DateISO;
  rows: FeeDueRow[];
  total: number;
}

export function feeDueRows(_o: {
  members: readonly Member[];
  memberships: readonly Membership[];
  payments: readonly Payment[];
  today: DateISO;
  max?: number;
}): FeeDueList {
  return notYet();
}

export function snoozeRange(_today: DateISO, _endsOn: DateISO): { from: DateISO; to: DateISO } | null {
  return notYet();
}

export function snoozeAllowed(_day: DateISO, _today: DateISO, _endsOn: DateISO): boolean {
  return notYet();
}

export function applySnooze(_m: Membership, _day: DateISO, _who: { id: string | null; name: string | null }, _now: number): Membership {
  return notYet();
}

export function feeDuePushWords(_n: number): string {
  return notYet();
}

export function feeDueTitle(_day: DateISO): string {
  return notYet();
}
