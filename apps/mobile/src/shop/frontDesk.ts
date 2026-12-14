/**
 * R-950 (owner approved the design on 9 Dec 2026, ~23:35 IST: "now you can get to building it"): the member is NOT on
 * the gym's list, or her plan has ended. The PURE half: the server's answers (supabase 0147 member_not_on_list,
 * member_join_ticket, member_relink; member_membership's deskPhone / deskWhatsApp / joinWaiting), which buttons show,
 * the ready WhatsApp message and the links. The screens are VerifyMembership.tsx (not on the list) and
 * MembershipCard.tsx (the Gym tab). Words: the approved prototype's, copied exactly; the few new ones are marked
 * "member-words" (R-950 build decisions in docs/designs/R-950.md). Shared code: Android and iPhone alike.
 */

/** The gym's front desk: a number the phone can dial, and whether it takes WhatsApp (mobiles only, owner's switch). */
export interface Desk {
  /** "+919820012345" or a landline "+918012345678". */
  phone: string;
  whatsApp: boolean;
}

export type NotOnListAnswer =
  | {
      ok: true;
      gymName: string;
      /** An OLD record has this number (0133: too old to link by itself): "Become a member" would make a second one. */
      onList: boolean;
      /** The gym takes members online (its join page is open). */
      joinOpen: boolean;
      /** null: the gym saved no number, or this number asked for it too often today (deskLimited). */
      desk: Desk | null;
    }
  /** CLAIMABLE: the gym's list has this number now (the desk just added it): link it as usual. */
  | { ok: false; problem: 'CLAIMABLE' | 'BAD_PROOF' | 'OFFLINE' | 'OTHER' };

export type JoinTicketAnswer =
  | { ok: true; ticket: string; joinCode: string }
  | { ok: false; problem: 'BAD_PROOF' | 'ADULT' | 'CLOSED' | 'MEMBER' | 'TOO_MANY' | 'OFFLINE' | 'OTHER' };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const DESK_PHONE = /^\+91\d{10}$/;

/** The desk in a server answer (member_not_on_list or member_membership), checked; null when none. PURE. */
export function deskFrom(r: Record<string, unknown>): Desk | null {
  const phone = str(r.deskPhone);
  if (!DESK_PHONE.test(phone)) return null;
  // WhatsApp only for a mobile (6-9 after +91), whatever the answer says.
  return { phone, whatsApp: r.deskWhatsApp === true && /^\+91[6-9]/.test(phone) };
}

/** member_not_on_list's answer, checked. PURE. */
export function notOnListFrom(raw: unknown): NotOnListAnswer {
  const r = Array.isArray(raw) ? raw[0] : raw;
  if (!isObj(r)) return { ok: false, problem: 'OTHER' };
  if (r.error === 'CLAIMABLE' || r.error === 'BAD_PROOF') return { ok: false, problem: r.error };
  if (r.ok !== true) return { ok: false, problem: 'OTHER' };
  return {
    ok: true,
    gymName: str(r.gymName),
    onList: r.onList === true,
    joinOpen: r.joinOpen === true,
    desk: r.deskLimited === true ? null : deskFrom(r),
  };
}

const TICKET_ERRORS = ['BAD_PROOF', 'ADULT', 'CLOSED', 'MEMBER', 'TOO_MANY'] as const;

/** member_join_ticket's answer, checked. PURE. */
export function joinTicketFrom(raw: unknown): JoinTicketAnswer {
  const r = Array.isArray(raw) ? raw[0] : raw;
  if (!isObj(r)) return { ok: false, problem: 'OTHER' };
  const e = TICKET_ERRORS.find((x) => x === r.error);
  if (e) return { ok: false, problem: e };
  const ticket = str(r.ticket);
  const joinCode = str(r.joinCode).toUpperCase();
  if (r.ok !== true || !/^[0-9a-f]{48}$/.test(ticket) || !/^[A-Z0-9]{6}$/.test(joinCode)) return { ok: false, problem: 'OTHER' };
  return { ok: true, ticket, joinCode };
}

/** member_relink's answer: true when her pending number is now linked (the desk added it). PURE. */
export function relinkedFrom(raw: unknown): boolean {
  const r = Array.isArray(raw) ? raw[0] : raw;
  return isObj(r) && r.ok === true && r.linked === true;
}

/** Which buttons the "not on the list" card shows. PURE. */
export interface NotOnListButtons {
  /** "Become a member": adults only, the gym takes members online, and no old record has this number. */
  become: boolean;
  /** "Contact the front desk" (WhatsApp), "Call the front desk" (not on WhatsApp), or none (no number saved). */
  desk: 'whatsApp' | 'call' | null;
}

export function notOnListButtons(a: NotOnListAnswer | null, under18: boolean): NotOnListButtons {
  if (!a || !a.ok) return { become: false, desk: null };
  return {
    become: !under18 && a.joinOpen && !a.onList,
    desk: a.desk ? (a.desk.whatsApp ? 'whatsApp' : 'call') : null,
  };
}

export type DeskWhy = 'add' | 'renew' | 'declined' | 'join';

/**
 * The ready WhatsApp message (approved prototype words; R-1014 'declined' and 'join' are member-words, Gemini-styled
 * 12 Dec 2026). `name` and `number` are left out when unknown. PURE.
 */
export function deskMessage(why: DeskWhy, gymName: string, name: string, number: string): string {
  const first =
    why === 'renew'
      ? `Hi ${gymName}, my plan has ended. I want to renew it.`
      : why === 'declined'
        ? `Hi ${gymName}, I asked to join your gym in the MettleUp app, and it shows that my membership was not confirmed. Could you help me with this?`
        : why === 'join'
          ? `Hi ${gymName}, the MettleUp app shows I have no plan with you yet. I would like to buy a plan.`
          : `Hi ${gymName}, please add my number to your member list in the MettleUp app.`;
  const lines = [first];
  if (name.trim()) lines.push(`Name: ${name.trim()}`);
  if (number.trim()) lines.push(`Number: ${number.trim()}`);
  return lines.join('\n');
}

/** The desk's link: WhatsApp with the message typed in, or the phone's dialer. PURE. */
export function deskLink(desk: Desk, message: string): string {
  const digits = desk.phone.replace(/\D/g, '');
  return desk.whatsApp ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : `tel:${desk.phone}`;
}

/** The gym's join-online page with the one-use ticket after # (never in the page address the server sees). PURE. */
export function joinPageUrl(joinCode: string, ticket: string | null): string {
  const base = `https://app.mettleup.fit/m/${encodeURIComponent(joinCode.trim().toUpperCase())}`;
  return ticket ? `${base}#t=${ticket}` : base;
}

/** "Priya Sharma" -> first "Priya", last "Sharma" (the join page asks for both; R-696 keeps one value). PURE. */
export function splitName(full: string): { first: string; last: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  return { first: parts[0] ?? '', last: parts.slice(1).join(' ') };
}

/** Her open "Joined online" request at the desk (member_membership's joinWaiting), checked. PURE. */
export function joinWaitingFrom(v: unknown): { planName: string; startsOn: string | null } | null {
  if (!isObj(v)) return null;
  const startsOn = typeof v.startsOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.startsOn) ? v.startsOn : null;
  return { planName: str(v.planName).slice(0, 60), startsOn };
}

export const FRONT_DESK_WORDS = {
  // The approved prototype (9 Dec 2026).
  title: 'Your number is not on the list',
  change: 'Change',
  bodyAdult: 'New here? Become a member. Already a member? Ask the desk to add this number.',
  bodyKid: 'Already a member? Ask the desk to add this number.',
  become: 'Become a member',
  contact: 'Contact the front desk',
  call: 'Call the front desk',
  skip: 'Skip for now',
  // The design note's line when the gym saved no number (R-950 B-decisions), and when this number asked too often.
  askAtDesk: 'Ask at the front desk.',
  waitingTitle: (gym: string) => `Waiting for ${gym} to confirm`,
  // member-words (R-950 B11): the app cannot know an online payment (the panel Worker does), so one line for both.
  waitingLine: 'The front desk confirms your membership soon.',
  waitingPlan: (plan: string, starts: string | null) => (starts ? `Your plan: ${plan}, starting ${starts}.` : `Your plan: ${plan}.`),
  // R-1014: the desk declined her join request. The desk's approved decline line (admin prototype v2 F1, owner's
  // 10 Dec 2026 decision; apps/dashboard declineMessage, the same words her WhatsApp gets). Never the reason.
  declinedTitle: (gym: string) => `${gym} could not accept your request`,
  declinedLine: 'Talk to the front desk if this is a mistake.',
  declinedWorkouts: 'You can still log your workouts in the app.', // member-words (R-1014)
  // R-1014 (G6): "Become a member" is hidden (the gym does not take members online, or an old record has the number).
  bodyNoJoin: 'New here? Ask the front desk how to join. Already a member? Ask the desk to add this number.', // member-words
  // R-1014, QA builds only: the phone tests' made-up Gym tab answer says so on the card.
  qaTestAnswer: "Test build: a made-up answer, not your gym's server.",
  endedTitle: 'Your plan has ended',
  endedLine: (day: string) => `Your plan ended on ${day}. Renew it to keep checking in.`,
  // member-words (R-950 build): "Become a member" could not open the join page.
  ticketErrors: {
    BAD_PROOF: 'Your verification has timed out. Tap “Change” and verify your number again.',
    CLOSED: (gym: string) => `${gym} is not taking members online right now. Ask at the front desk.`,
    MEMBER: (gym: string) => `${gym} already has this number. Ask the desk to link it to your app.`,
    TOO_MANY: 'You have tried this many times today. Ask at the front desk.',
    OTHER: 'We could not open the join page. Please try again.',
  },
} as const;

/** R-1014 (G6): the "not on the list" body; it names "Become a member" only when that button shows. PURE. */
export function notOnListBody(buttons: NotOnListButtons, under18: boolean): string {
  if (under18) return FRONT_DESK_WORDS.bodyKid;
  return buttons.become ? FRONT_DESK_WORDS.bodyAdult : FRONT_DESK_WORDS.bodyNoJoin;
}

/** The words under "Become a member" when it could not open the join page. PURE. */
export function ticketErrorWords(problem: Exclude<JoinTicketAnswer, { ok: true }>['problem'], gymName: string): string {
  const w = FRONT_DESK_WORDS.ticketErrors;
  if (problem === 'BAD_PROOF') return w.BAD_PROOF;
  if (problem === 'CLOSED') return w.CLOSED(gymName);
  if (problem === 'MEMBER') return w.MEMBER(gymName);
  if (problem === 'TOO_MANY') return w.TOO_MANY;
  return w.OTHER;
}
