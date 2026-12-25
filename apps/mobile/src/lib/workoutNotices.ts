/**
 * Release A, A12 (docs/ux/MEMBER-APP-MAP.md §3.2): the Workout tab shows at most ONE notice card above
 * Up next, and Up next itself at most ONE extra line. Before, up to 6 cards could stack above Up next
 * and push Start below the fold on a large-text phone.
 *
 *  - Notices, in this order: "That link didn't work" (the answer to the member's own tap, gone after
 *    a few seconds), What's new, the watch app offer (F67, once), "Your plan ends on Friday" (a gym member,
 *    within a week of the plan's end: shop/planEnds.ts), "Backups now go to your MettleUp account" (R-320, once, for a phone with Drive linked), and "Your workouts are
 *    only on this phone" (launch audit 3 Nov 2026, lib/safekeepNudge.ts). Once the member has closed one
 *    today (Later, Got it), the others wait for the next day; What's new after an update never waits.
 *  - Inside Up next: the easy week, else the easy-week offer, else the muscle tip.
 * R-336: a new version is no longer a notice here: the orange line above everything says it
 * (components/UpdateLine.tsx).
 * The cards still decide for themselves whether they have something to say (`want`); this only
 * decides which one is drawn.
 */
import { getMeta, setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';

export type NoticeKind = 'link' | 'verified' | 'backupStopped' | 'setupGuess' | 'whatsNew' | 'gymAdded' | 'watch' | 'planEnds' | 'backup' | 'safekeep';

/** R-587 review: 'setupGuess', a member who went straight into the gym is told what the app picked for them. */
/** F239 (R-629): 'gymAdded', "Iron Gym added you as a member." with Join and Not now (shop/gymAddedYou.ts). */
/** R-942: 'backupStopped' (the backup stopped: sign in again) comes right after a link the member just tapped. */
/**
 * R-1099 F445 (design W7): 'verified', "Your {gym} membership is verified." (shop/verifiedNote.ts), right after the
 * link: the answer to the verify the member just finished (or the desk's add), shown once per app run.
 */
export const NOTICE_ORDER: readonly NoticeKind[] = ['link', 'verified', 'backupStopped', 'setupGuess', 'whatsNew', 'gymAdded', 'watch', 'planEnds', 'backup', 'safekeep'];

/** Notices that never wait a day after another was closed: answers and facts, not offers. */
// F239: a gym adding the member is a fact about them; its own "Not now" hides it 14 days, then for good.
const NEVER_WAIT: ReadonlySet<NoticeKind> = new Set<NoticeKind>(['link', 'verified', 'backupStopped', 'setupGuess', 'whatsNew', 'gymAdded', 'planEnds']);

/**
 * The one notice to draw now, or null. `restDay`: the day a notice was last closed; `undefined` =
 * not read yet (0.56.0 review): then nothing is drawn, so a notice closed earlier today never
 * flashes up for a moment before the saved day arrives. PURE.
 */
export function pickNotice(wants: Partial<Record<NoticeKind, boolean>>, restDay: string | null | undefined, today: string): NoticeKind | null {
  if (restDay === undefined) return null;
  for (const kind of NOTICE_ORDER) {
    if (!wants[kind]) continue;
    // A link the member just tapped is always answered, and so is their own update: What's new waits for
    // nothing (owner, 30 Oct 2026: 0.61.0 came the same day as 0.60.0, whose news he had closed, so its
    // news never showed). The rest wait a day after one was closed.
    // Launch audit 3 Nov 2026: nor does "Your plan ends on Friday", a fact with a deadline.
    if (!NEVER_WAIT.has(kind) && restDay === today) continue;
    return kind;
  }
  return null;
}

/**
 * R-1287: the notices that show the moment they are known, also after the first picture of a visit: the answer to a
 * tap, a stopped backup, a verified membership, and the gym that just added this member (she stands at the desk).
 */
export const AT_ONCE: ReadonlySet<NoticeKind> = new Set<NoticeKind>(['link', 'verified', 'backupStopped', 'gymAdded']);

/**
 * One notice for each visit to the tab. `open` = this visit's first picture is drawn: from then on a late or a more
 * important notice waits for the next visit, and a closed one leaves its place empty. PURE.
 */
export function noticeForVisit(i: { picked: NoticeKind | null; held: NoticeKind | null; open: boolean; heldStillWants: boolean }): NoticeKind | null {
  if (!i.open || (i.picked && AT_ONCE.has(i.picked))) return i.picked;
  return i.heldStillWants ? i.held : null;
}

export type UpNextExtra = 'easyWeek' | 'easyOffer' | 'muscleTip' | null;

/** The one extra line inside Up next. PURE. */
export function upNextExtra(o: { easyNow: boolean; offerEasy: boolean; tip: boolean }): UpNextExtra {
  if (o.easyNow) return 'easyWeek';
  if (o.offerEasy) return 'easyOffer';
  if (o.tip) return 'muscleTip';
  return null;
}

const REST_KEY = 'notice_rest_day';

/** The day a notice was last closed, or null. Never throws (a failed read shows the notice). */
export async function readNoticeRestDay(): Promise<string | null> {
  try {
    return await getMeta(REST_KEY);
  } catch (e) {
    console.warn('[notices] could not read the rest day', e);
    return null;
  }
}

/** A notice was closed today: the others wait until tomorrow. */
export async function restNoticesToday(today: string): Promise<void> {
  await enqueueWrite(() => setMeta(REST_KEY, today));
}
