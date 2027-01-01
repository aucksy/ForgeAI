/**
 * R-506/R-510 (owner, 14 Nov 2026): the gym's alerts, one list of everything a member did that the gym should hear
 * about (supabase/migrations/0075_gym_alerts.sql owner_alerts): a trainer question, a message, feedback or a
 * complaint, a plan request, a check-in number, a shop order, an online payment, a report sent, a member who joined,
 * a friend who asked about joining, someone who asked to join online (R-513, 0077), the gym's AI credits running low (F209, 0078). The server writes each line (the member's first name, what happened, where to
 * go) and shows each person only what they may see. The admin app rings for a new one while it is open (Needs you)
 * and lists the latest on Today. PURE: the polling lives in ui/NeedsYou.tsx.
 */

import { QUESTION_WORDS } from './askQuestions';

/** The trainer questions page, as the menu names it. */
const QUESTIONS_PAGE = QUESTION_WORDS.title;

/**
 * F210 (owner, 15 Nov 2026, "yes to the trial words"): a free trial started online, in the approved words. The live
 * server (0088) writes "Ravi started a free 3-day trial online (14 Nov to 16 Nov). Let them in until 16 Nov, and make
 * them a member on Today when they join."; 0089 (NOT LIVE) writes the new words itself; both read the same here. Keep in
 * step with deploy/hq/panelPush.js trialAlertWords. PURE.
 */
export function trialAlertWords(line: string): string {
  return line.replace(/^(.+?) started a free (\d+)-day trial online \((.+?) to (.+?)\)\. Let them in until (.+?), and make them a member on Today when they join\.$/, '$1 started a free $2-day trial online, from $3 to $4. Please let them in until $5. If they join, make them a member from Today.');
}

/**
 * R-533 (owner, 14 Nov 2026): a member's workout question, in the words the admin app uses. The live server (0075)
 * writes "Asha asked a trainer a question. Open Questions to reply." (the member may have asked the owner, and the
 * page is "Member questions"); 0086 writes the new words itself once live; both read the same here. PURE.
 */
export function questionAlertWords(line: string): string {
  return line
    .replace(/\basked a trainer a question\b/g, 'asked a workout question')
    .replace(/\bOpen Questions( for trainers)?(?= to reply\b)/g, `Open ${QUESTIONS_PAGE}`);
}

export type GymAlertKind =
  | 'trainer_question'
  | 'member_question'
  | 'member_feedback'
  | 'member_complaint'
  | 'plan_request'
  | 'phone_link'
  | 'shop_order'
  | 'paid_online'
  | 'report_sent'
  | 'member_joined'
  | 'friend_referred'
  // R-513 (supabase 0077): someone filled the gym's "Become a member" page. Urgent: sent at once.
  | 'online_join'
  // F209 (supabase 0078): the gym's AI credits are down to 10 or fewer (once per top-up), for the owner.
  | 'ai_credits_low'
  // F207 (supabase 0080): a visitor asked a question on the gym's web page; it is an Enquiry.
  | 'page_question'
  // R-531 (supabase 0083): members used this month's AI answers (the owner's limit), once a month, for the owner.
  | 'ai_members_limit'
  // R-653 (supabase 0121): a person's PIN was reset with a WhatsApp code and all their sign-ins ended. Owners only,
  // urgent, so a reset by someone who got hold of the number is seen at once.
  | 'pin_reset'
  // R-1188 (supabase 0193): someone asks for a new PIN on a new phone or computer (the card on every page asks Yes or
  // No), and an owner whom MettleUp brought back after a call. Owners only, urgent.
  | 'new_pin_ask'
  | 'owner_back'
  // R-893 (supabase 0126): members whose pay-by day is today, once at 9:30 am India time. Urgent. The stored line is a
  // count ("3 members have fees due today."); the card lists names and numbers LIVE (logic/feeDue.ts). Every staff key (0127).
  | 'fee_due'
  // R-1097 change 1b (desk-adds-missing-member E1/E15): a member in the app says they are a member, but their number is
  // not on the gym's list ("Ask the desk to add me"). Urgent, every staff login (audience 'all', E28). Its subject is
  // the enquiry id; the enquiry carries a `deskAsk` block whose `at` is this alert's time.
  | 'desk_ask'
  // R-1224 (F552, supabase 0179): MettleUp opened the gym's records in an emergency. Owners only, urgent; it opens Help
  // and feedback, where "MettleUp access" shows the reason.
  | 'support_open'
  // R-1235 (F569, supabase 0192): MettleUp confirmed or refused the payment that the owner sent (Pay MettleUp). Owners only, urgent.
  | 'plan_paid'
  | 'plan_payment_refused'
  // F658 (supabase 0230): a member is new on the list "Stopped coming". Once a day at most, in the morning; every login of the
  // gym, urgent. The line is a count, never a name; it opens Visits, "Stopped coming", where the new ones stand first.
  | 'stopped_coming'
  // F673 (supabase 0236): the winners of an ended challenge are final and wait for the owner's Give. Once for each challenge, at
  // 12 noon on the day after its end. Owners only, urgent. The line has a count and the challenge's name, never a member's name.
  | 'challenge_winners'
  // R-1402 (supabase 0239): a member reported a workout or a person in the Gym feed. Owner and desk, urgent: the app promises an
  // answer within 24 hours. The line names nobody. A trainer does not get it (the server, _alert_visible).
  | 'feed_report';

export const GYM_ALERT_KINDS: readonly GymAlertKind[] = [
  'trainer_question',
  'member_question',
  'member_feedback',
  'member_complaint',
  'plan_request',
  'phone_link',
  'shop_order',
  'paid_online',
  'report_sent',
  'member_joined',
  'friend_referred',
  'online_join',
  'ai_credits_low',
  'page_question',
  'ai_members_limit',
  'pin_reset',
  'new_pin_ask',
  'owner_back',
  'fee_due',
  'desk_ask',
  'support_open',
  'plan_paid',
  'plan_payment_refused',
  'stopped_coming',
  'challenge_winners',
  'feed_report',
];

export interface GymAlert {
  id: string;
  kind: GymAlertKind;
  /** The server's own words, e.g. "Asha asked a trainer a question. Open Questions to reply." */
  line: string;
  /** An admin app page: '/questions', '/members/<id>', ... */
  route: string;
  /** Sent at once whatever the digest setting. */
  urgent: boolean;
  /** ms since 1970. */
  at: number;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const ROUTE = /^\/[A-Za-z0-9/_-]{0,100}$/;

/** owner_alerts' answer, checked: every alert that is one; null when the answer is not one at all. PURE. */
export function gymAlertsFrom(raw: unknown): GymAlert[] | null {
  if (!isObj(raw) || raw.ok !== true || !Array.isArray(raw.alerts)) return null;
  const out: GymAlert[] = [];
  for (const a of raw.alerts) {
    if (!isObj(a)) continue;
    const kind = a.kind as GymAlertKind;
    if (typeof a.id !== 'string' || !GYM_ALERT_KINDS.includes(kind)) continue;
    if (typeof a.line !== 'string' || !a.line.trim()) continue;
    const at = Number(a.at);
    if (!Number.isFinite(at)) continue;
    out.push({ id: a.id, kind, line: a.line.trim(), route: typeof a.route === 'string' && ROUTE.test(a.route) ? a.route : '/', urgent: a.urgent === true, at });
  }
  return out.sort((x, y) => y.at - x.at || x.id.localeCompare(y.id));
}

/**
 * The alerts that were not there last time. The first look (`seen` null) finds nothing new, so opening the panel
 * never rings for what came before. PURE.
 */
export function freshAlerts(seen: ReadonlySet<string> | null, list: readonly GymAlert[]): GymAlert[] {
  if (seen === null) return [];
  return list.filter((a) => !seen.has(a.id));
}

/** R-1235: MettleUp's answer to the owner's own payment. PURE. */
const isPaymentAnswer = (a: Pick<GymAlert, 'kind'>): boolean => a.kind === 'plan_paid' || a.kind === 'plan_payment_refused';

/** The words after a line that MettleUp sent: how many of the new alerts came from members. PURE. */
function alsoFromMembers(fresh: readonly GymAlert[]): string {
  const n = fresh.filter((a) => a.kind !== 'support_open' && !isPaymentAnswer(a)).length;
  return n === 0 ? '' : ` You also have ${n} new ${n === 1 ? 'update' : 'updates'} from your members.`;
}

/** The browser notice's words for what just came in. PURE. */
export function alertNotice(fresh: readonly GymAlert[]): { title: string; body: string; route: string } | null {
  if (fresh.length === 0) return null;
  // R-1224 (F552): MettleUp opened the records. It goes first, under its own title, never as news from members.
  const support = fresh.filter((a) => a.kind === 'support_open').sort((x, y) => y.at - x.at)[0];
  if (support) {
    return { title: ALERT_WORDS.supportTitle, body: `${support.line}${alsoFromMembers(fresh)}`, route: support.route };
  }
  // R-1235: MettleUp's answer to the gym's own payment is not news from members either. The refused one first.
  const byKind = (kind: GymAlertKind) => fresh.filter((a) => a.kind === kind).sort((x, y) => y.at - x.at)[0];
  const answer = byKind('plan_payment_refused') ?? byKind('plan_paid');
  if (answer) {
    return { title: ALERT_WORDS.paymentTitle, body: `${answer.line}${alsoFromMembers(fresh)}`, route: answer.route };
  }
  // R-893 (A3): fee_due's notice is always the server's count words, never a name (it can show on a locked screen). F658: the
  // same for "Stopped coming".
  if (fresh.length === 1 && (fresh[0].kind === 'fee_due' || fresh[0].kind === 'stopped_coming')) {
    return { title: ALERT_WORDS.noticeTitle, body: fresh[0].line, route: fresh[0].route };
  }
  if (fresh.length === 1) {
    const shown = alertShown(fresh[0]);
    return { title: ALERT_WORDS.noticeTitle, body: shown.line, route: shown.route };
  }
  return { title: ALERT_WORDS.noticeTitle, body: `${fresh.length} new updates from your members. Open Today to see them.`, route: '/' };
}

/** "Just now", "12 min ago", "3 h ago", "Yesterday", "2 days ago". PURE. */
export function alertAge(at: number, now: number): string {
  const min = Math.floor((now - at) / 60_000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'Yesterday' : `${d} days ago`;
}

/** The latest few for Today: the last 24 hours, newest first. PURE. */
export function latestAlerts(list: readonly GymAlert[], now: number, max = 5): GymAlert[] {
  return list.filter((a) => now - a.at < 24 * 60 * 60 * 1000).slice(0, max);
}

/**
 * Fresh eyes (14 Nov 2026): complaints are the owner's alone (0069; 0075 audience 'owner'). The server already keeps
 * them from the desk and trainers; the admin app checks again, so a desk phone never shows or rings one. PURE.
 */
export function alertsFor(list: readonly GymAlert[], role: 'owner' | 'staff'): GymAlert[] {
  if (role === 'owner') return [...list];
  // R-893 (owner, 4 Dec 2026, "I'm okay with second"): fee_due goes to every staff key, also one ticked as Trainer
  // (a trainer here is always front-desk staff too; 0127 does the same on the server).
  // F673: the free days of a challenge are the owner's to give (0236 audience 'owner').
  return list.filter((a) => a.kind !== 'member_complaint' && a.kind !== 'challenge_winners');
}

/** What an order is now, for its line on Today (shop/logic.ts Order: only what is needed). */
export interface AlertOrder {
  orderNo: number;
  status: 'ordered' | 'ready' | 'collected' | 'cancelled';
}

const SHOP_LINE = /^New shop order (\d+) from (.+?)\. Get it ready on Shop\.$/;

/**
 * How Today and the in-tab notice show an alert. The server's words (0075) stay the source; three things are put right
 * here (fresh eyes, 14 Nov 2026):
 *  - the trainer questions page is "Member questions" now (R-533: the owner answers them too; Member messages has its
 *    own Questions type), so a question's line says what happened and that name (questionAlertWords);
 *  - a shop order says "#12", and once the desk has moved it on (`orders`: the shop's own list, the one "Shop today"
 *    counts) the line says ready, collected or cancelled instead of "Get it ready", so the two never disagree;
 *  - a member message opens Member messages on its own type (Complaints, Feedback, Questions).
 * `done`: the shop order needs nothing more. PURE.
 */
export function alertShown(a: GymAlert, orders: readonly AlertOrder[] = []): { line: string; route: string; done: boolean } {
  let line = a.line;
  let route = a.route;
  let done = false;
  if (a.kind === 'trainer_question') line = questionAlertWords(line);
  if (a.kind === 'online_join') line = trialAlertWords(line);
  if (a.kind === 'shop_order') {
    const m = SHOP_LINE.exec(line);
    if (m) {
      const no = Number(m[1]);
      const who = m[2];
      const now = orders.find((o) => o.orderNo === no)?.status ?? 'ordered';
      done = now !== 'ordered';
      line =
        now === 'ready'
          ? `Shop order #${no} from ${who} is ready for pickup.`
          : now === 'collected'
            ? `${who} collected shop order #${no}.`
            : now === 'cancelled'
              ? `Shop order #${no} from ${who} was cancelled.`
              : `New shop order #${no} from ${who}. Get it ready on Shop.`;
    } else {
      line = line.replace(/\bshop order (\d+)\b/, 'shop order #$1');
    }
  }
  if (route === '/member-messages') {
    if (a.kind === 'member_complaint') route = '/member-messages/complaint';
    else if (a.kind === 'member_feedback') route = '/member-messages/feedback';
    else if (a.kind === 'member_question') route = '/member-messages/question';
  }
  return { line, route, done };
}

/** Where a tap on an alert goes: the panel's hash address (what the service worker opens too). PURE. */
export function alertHref(route: string): string {
  return `/#${ROUTE.test(route) ? route : '/'}`;
}

export const ALERT_WORDS = {
  noticeTitle: 'MettleUp: news from your members',
  // The same words as the server's pop-up (supabase 0179 hq_panel_push_instant).
  supportTitle: 'MettleUp: your records were opened',
  // The same words as the pop-up with the admin app closed (deploy/hq/panelPush.js PAYMENT_TITLE).
  paymentTitle: 'Your MettleUp plan payment',
  latest: 'Latest from your members',
  // R-1224 (F552), R-1235: while the card lists a line that MettleUp sent, not a member.
  latestWithSupport: 'Latest from your members and MettleUp',
} as const;

/** The title of Today's card of new alerts, for what it lists. PURE. */
export function latestTitle(list: readonly Pick<GymAlert, 'kind'>[]): string {
  return list.some((a) => a.kind === 'support_open' || isPaymentAnswer(a)) ? ALERT_WORDS.latestWithSupport : ALERT_WORDS.latest;
}
