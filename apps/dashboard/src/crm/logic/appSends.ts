/**
 * R-1392 (openspec not-twice-in-sight): does the member's own MettleUp app send the same message by itself? Then the desk
 * reads it before the tap on WhatsApp, and nobody is told twice without knowing. PURE.
 * The days are the phone's own rule (apps/mobile/src/shop/autoReminders.ts, planGymReminders): "Plan ends soon" goes n days
 * before the last day, "Plan ends today" on it, "Plan ended" n days after it, each at 9:30 am. Not known = false.
 */
import type { DateISO, MemberView } from '../types';
import type { ReminderSettings } from './autoReminders';
import { endsInDays } from './membership';
import type { MessageKind } from './whatsapp';

/** `reach`: the list members the app can reach by the server's own rule (logic/autoWish.ts). */
export function appSends(kind: MessageKind, v: MemberView, settings: ReminderSettings | null | undefined, reach: ReadonlySet<string> | null | undefined, today: DateISO): boolean {
  if (!settings || !reach || !reach.has(v.member.id)) return false;
  if (kind === 'birthday') return settings.birthday.on;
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

/** An app that was not seen for this long can be gone from the phone. */
export const APP_SEEN_MS = 7 * 86_400_000;

export const APP_SENDS_WORDS = {
  line: 'Their MettleUp app sends them this too, if its notifications are on.',
  one: '1 of them also gets a reminder from the MettleUp app, if its notifications are on.',
  many: '{n} of them also get a reminder from the MettleUp app, if its notifications are on.',
} as const;
