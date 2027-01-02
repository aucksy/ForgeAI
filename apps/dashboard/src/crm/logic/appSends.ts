/**
 * R-1392 (openspec not-twice-in-sight): does the member's own MettleUp app send the same message by itself? Then the desk
 * reads it before the tap on WhatsApp, and nobody is told twice without knowing. PURE.
 * The days are the phone's own rule (apps/mobile/src/shop/autoReminders.ts, planGymReminders): "Plan ends soon" goes n days
 * before the last day, "Plan ends today" on it, "Plan ended" n days after it, each at 9:30 am. Not known = false.
 */
import type { DateISO, Membership, MemberView, Payment } from '../types';
import type { ReminderSettings } from './autoReminders';
import { addDays, diffDays } from './dates';
import { dueOnOf } from './feeDue';
import { isBirthdayToday } from './homeTiles';
import { endsInDays, unpaidForMembership } from './membership';
import { yearsWithGym, type MessageKind } from './whatsapp';

/**
 * `reach`: the list members the app can reach by the server's own rule (logic/autoWish.ts). `feeDay`: the pay-by day that the
 * phone knows (feeDays). A fee counts only on the day of its reminder (F687), because the panel can not promise a coming one.
 */
export function appSends(kind: MessageKind, v: MemberView, settings: ReminderSettings | null | undefined, reach: ReadonlySet<string> | null | undefined, today: DateISO, feeDay?: DateISO | null): boolean {
  if (!settings || !reach || !reach.has(v.member.id)) return false;
  if (kind === 'birthday') return settings.birthday.on;
  if (kind === 'fees') return autoToday(v, settings, feeDay, today) === 'fees';
  if (kind === 'ending') {
    // The phone sends none when a later plan is booked.
    if (v.bookedUntil || v.renewsOn || !v.current || v.current.endsOn !== v.coversUntil) return false;
    const left = endsInDays(v, today);
    if (left === null) return false;
    return settings.plan_ends_today.on || (settings.plan_ends_soon.on && settings.plan_ends_soon.days.some((n) => n <= left));
  }
  if (kind === 'ended') {
    const since = v.state === 'expired' && v.daysRemaining !== null ? -v.daysRemaining : null;
    return since !== null && settings.plan_ended.on && settings.plan_ended.days.some((n) => n >= since);
  }
  return false;
}

/** The server gives the phone a pay-by day until this many days after it (0127, `_fee_due_on`). */
const FEE_DAYS_BACK = 30;

/** The pay-by day that each member's phone knows: the earliest one of their plans that are not paid in full and not cancelled. */
export function feeDays(memberships: readonly Membership[], payments: readonly Payment[], today: DateISO): Map<string, DateISO> {
  const from = addDays(today, -FEE_DAYS_BACK);
  const withDay = memberships.filter((m) => !m.cancelled && (dueOnOf(m) ?? '') >= from);
  const plans = new Set(withDay.map((m) => m.id));
  const paid = payments.filter((p) => p.membershipId !== null && plans.has(p.membershipId));
  const out = new Map<string, DateISO>();
  for (const m of withDay) {
    const day = dueOnOf(m);
    if (!day || unpaidForMembership(m, paid) <= 0) continue;
    const had = out.get(m.memberId);
    if (!had || day < had) out.set(m.memberId, day);
  }
  return out;
}

/**
 * F687 (openspec app-first-messages, D5): the ONE reminder that the member's own phone shows today, as the message of the desk
 * that says the same; null when it shows none that the panel can know. A phone shows at most one a day, and the first of its
 * own list wins (AUTO_CASES: birthday, plan ends today, fee due, plan ends soon, plan ended, and the anniversary last). So with
 * a birthday and a fee on one day the phone wishes, and the fee message of the desk still goes out. "Welcome" and "we have not
 * seen you" are never here: the phone picks their day. `appSends` above speaks about the coming days, this one about today only.
 */
export function autoToday(v: MemberView, settings: ReminderSettings, feeDay: DateISO | null | undefined, today: DateISO): MessageKind | null {
  const on = (key: keyof ReminderSettings, n?: number): boolean => settings[key].on && (n === undefined || settings[key].days.includes(n));
  // The phone sends nothing about the plan to a pass member, or when a later plan is booked.
  const plan = v.state !== 'pass' && !v.bookedUntil && !v.renewsOn;
  const left = plan && v.current && v.current.endsOn === v.coversUntil ? endsInDays(v, today) : null;
  const since = plan && v.state === 'expired' && v.daysRemaining !== null ? -v.daysRemaining : null;
  if (on('birthday') && isBirthdayToday(v.member.dateOfBirth, today)) return 'birthday';
  if (left === 0 && on('plan_ends_today')) return 'ending';
  if (feeDay && on('fee_due', diffDays(feeDay, today))) return 'fees';
  if (left !== null && on('plan_ends_soon', left)) return 'ending';
  if (since !== null && on('plan_ended', since)) return 'ended';
  if (on('anniversary') && yearsWithGym(v.member.joinedOn, today) !== null) return 'anniversary';
  return null;
}

/** An app that was not seen for this long can be gone from the phone. */
export const APP_SEEN_MS = 7 * 86_400_000;

export const APP_SENDS_WORDS = {
  line: 'Their MettleUp app sends them this too, if its notifications are on.',
  one: '1 of them also gets a reminder from the MettleUp app, if its notifications are on.',
  many: '{n} of them also get a reminder from the MettleUp app, if its notifications are on.',
} as const;
