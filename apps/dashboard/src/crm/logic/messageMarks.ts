/**
 * R-1199: the line "Meena opened WhatsApp: Plan ending, 10:40 am" beside a member, so nobody at the desk sends the same
 * message twice. The panel knows that WhatsApp was opened, not that Send was tapped, so the line says only that. PURE;
 * the reading and writing is shop/messageMarks.ts, the server half is migration 0196 (gym_message_marks).
 */
import { t } from '../lang/lang';
import { dateISOFromEpoch, addDays, formatDayShort, hourOfEpoch, minuteOfEpoch } from './dates';
import { kindLabel, type MessageKind } from './whatsapp';

/** The ready message that was opened; 'other' = an empty chat, or the same words for a whole group. */
export type MarkKind = MessageKind | 'other';

export interface MessageMark {
  memberId: string;
  kind: MarkKind;
  /** When WhatsApp was opened (epoch ms). */
  at: number;
  /** Who opened it; null for a sign-in with no person (the old owner key). */
  byName: string | null;
}

/** A line shows for 3 days. */
export const MARK_KEEP_MS = 3 * 86_400_000;

const KINDS: readonly MarkKind[] = ['fees', 'ending', 'ended', 'birthday', 'welcome', 'away', 'anniversary', 'other'];

/** desk_message_marks' answer; a row that is not readable is left out. */
export function marksFromAnswer(raw: unknown): MessageMark[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x: unknown): MessageMark[] => {
    const r = (x ?? {}) as Record<string, unknown>;
    if (typeof r.memberId !== 'string' || r.memberId === '' || typeof r.at !== 'number' || !Number.isFinite(r.at)) return [];
    const kind = KINDS.find((k) => k === r.kind) ?? 'other';
    return [{ memberId: r.memberId, kind, at: r.at, byName: typeof r.byName === 'string' && r.byName.trim() ? r.byName.trim() : null }];
  });
}

/** The newest line of each member, from the server's lines and this device's own. */
export function newestMarks(server: readonly MessageMark[], own: readonly MessageMark[]): Map<string, MessageMark> {
  const newest = new Map<string, MessageMark>();
  for (const m of [...server, ...own]) {
    const had = newest.get(m.memberId);
    if (!had || m.at > had.at) newest.set(m.memberId, m);
  }
  return newest;
}

/**
 * F592: did somebody open WhatsApp for this member with this ready message in the last 3 days? Only the same message
 * counts: a notice to the whole gym or an empty chat never stands for a reminder. A newer note about another thing hides
 * the older one (the server gives one note of each member), so that member counts again: the safe side.
 */
export function wroteAbout(mark: MessageMark | null | undefined, kind: 'ending' | 'birthday' | 'away', now: number): boolean {
  return Boolean(mark && mark.kind === kind && now - mark.at < MARK_KEEP_MS);
}

/** F592: the same list in the same order, with the people somebody wrote to (`written`: member ids) at the end. */
export function writtenLast<T>(list: readonly T[], idOf: (x: T) => string, written: ReadonlySet<string>): T[] {
  return [...list.filter((x) => !written.has(idOf(x))), ...list.filter((x) => written.has(idOf(x)))];
}

/** F592: how long nobody may have touched the page before a list may change its order. */
export const ORDER_IDLE_MS = 60_000;
/** Back in the panel after a shorter time than this (for example from WhatsApp) counts as a touch. */
export const ORDER_AWAY_MS = 10 * 60_000;

/** "today, 10:40 am", then "yesterday", then "22 Dec" (days in India). */
export function whenLine(at: number, now: number): string {
  const today = dateISOFromEpoch(now);
  const day = dateISOFromEpoch(at);
  if (day === addDays(today, -1)) return t('yesterday');
  if (day < today) return formatDayShort(day);
  const h = hourOfEpoch(at) ?? 0;
  return t('today, {time}', { time: `${h % 12 === 0 ? 12 : h % 12}:${String(minuteOfEpoch(at) ?? 0).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}` });
}

/** The words of the line, or null when there is none or it is 3 days old. */
export function markLine(mark: MessageMark | null | undefined, now: number): string | null {
  if (!mark || now - mark.at >= MARK_KEEP_MS) return null;
  const when = whenLine(mark.at, now);
  const { byName: name } = mark;
  if (mark.kind === 'other') return name ? t('{name} opened WhatsApp ({when})', { name, when }) : t('WhatsApp opened ({when})', { when });
  const kind = t(kindLabel(mark.kind));
  return name ? t('{name} opened WhatsApp with “{kind}” ({when})', { name, kind, when }) : t('WhatsApp opened with “{kind}” ({when})', { kind, when });
}
