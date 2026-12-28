/**
 * CRM domain types — the gym's operating record.
 *
 * THE LOAD-BEARING DECISION: a `Member` is a row the GYM owns, not an app account.
 * The pre-existing cloud schema keyed members off `auth.users` (see
 * `supabase/migrations/0001_init.sql`), which means a member only exists once they
 * install the app and sign up. A real value gym's roster is mostly people who never
 * will — walk-ins, cash payers, older members. A CRM that cannot hold them is not a
 * CRM, so `Member` stands alone and `appUserId` links to an account only if and when
 * one appears. Everything else (memberships, payments, attendance) hangs off
 * `Member.id`, never off an auth id.
 *
 * Conventions: money is integer paise (`logic/money.ts`), days are `'YYYY-MM-DD'`
 * local calendar days (`logic/dates.ts`), timestamps are epoch milliseconds.
 */

import type { DateISO } from './logic/dates';
import type { Paise } from './logic/money';

export type { DateISO } from './logic/dates';
export type { Paise } from './logic/money';

/** Every CRM row is scoped to exactly one gym — the tenant boundary. */
export interface GymScoped {
  id: string;
  gymId: string;
}

// ---------------------------------------------------------------- members

export type Gender = 'male' | 'female' | 'other';

/** R-1244: the parent or guardian who agreed that a member under 18 joins: the name, the day, who at the desk asked. */
export interface Guardian {
  name: string;
  on: DateISO;
  by: string | null;
}

/**
 * A person the gym does business with. `archived` hides someone from day-to-day
 * lists without destroying their payment history — gyms need the record for
 * accounts long after a member leaves, so nothing here is ever hard-deleted by
 * ordinary use.
 */
export interface Member extends GymScoped {
  /**
   * Data migration (15 Oct 2026): which import made this record (absent = made in the panel).
   * "Undo this import" finds the records by it.
   */
  importId?: string | null;
  fullName: string;
  /** Normalised to `+91XXXXXXXXXX` where possible. The gym's real primary key for a human. */
  phone: string;
  email: string | null;
  gender: Gender | null;
  dateOfBirth: DateISO | null;
  address: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  /** First day this person was a member of this gym. */
  joinedOn: DateISO;
  photoUri: string | null;
  notes: string | null;
  /**
   * The time slot they train in ("Morning 6-8", "Ladies 11-12"); null = no batch. OPTIONAL only so
   * a member saved before batches existed (15 Oct 2026) still opens: undefined reads as null
   * everywhere (`logic/batches.ts`), and the stores fill it in when they load.
   */
  batch?: string | null;
  /**
   * #47 AI import (23 Oct 2026): the gym's own extra details for this member, brought in from an
   * old file ("Locker No." -> "12", "Blood Group" -> "B+"), label -> value as written. Stored inside
   * the member record like every other field: no gym-database change. Absent = none.
   */
  extra?: Record<string, string> | null;
  /**
   * #41 branches (24 Oct 2026): true when this member may train at EVERY branch of the gym (the desk
   * of another branch, or the member app's QR there, may check them in; supabase 0031). Absent or
   * false = their own branch only. Kept inside the member record: no gym-database change.
   */
  allBranches?: boolean;
  /**
   * Offline front desk, step 3 (owner #7, 24 Oct 2026): this member was added on a desk with no
   * internet, and when it was sent another member already had the same mobile number (that member's
   * id). Both are kept, never merged: the member's page says "Check this member" until someone taps
   * "Checked" there (which saves null). Absent or null = nothing to check.
   */
  duplicateOf?: string | null;
  /**
   * F123 (4 Nov 2026): this person trains here on a pass bought from another company (FITPASS,
   * cultpass...), named as the desk picked or typed it. A pass member has no plan and no dues, is never
   * on the renewal list, and each check-in counts as a pass visit for that company (logic/passMembers.ts).
   * Kept inside the member record like `batch`: no gym-database change. Absent or null = pays the gym.
   */
  passCompany?: string | null;
  /**
   * F123: the day they became a pass member of this company; an unnamed visit before it is not a pass visit. R-829: the
   * earlier visits of another company carry its name themselves (logic/passMembers.ts, settlePassVisits).
   */
  passSince?: DateISO | null;
  /**
   * R-916 (owner approved 5 Dec 2026): the MettleUp app entry (gym_members.member_id) this person was added from, or
   * that the desk said is them, while that app entry has no confirmed number. The panel then shows them as ONE person
   * (shop/logic.ts splitAppMembers). Display only: no server function reads it, so nothing reaches the member's app
   * on the desk's word; their app opens their plan only after they confirm the number. Kept inside the member record
   * like `allBranches`: no gym-database change. Absent or null = none.
   */
  appMemberId?: string | null;
  /** R-916: app entries the desk said are NOT this person ("Not the same person"); the panel never asks again. */
  notSameAppMembers?: string[] | null;
  /**
   * R-1244 (24 Dec 2026): the yes of a parent or guardian for a member under 18 (logic/guardian.ts). Kept inside the
   * member record like `passCompany`: no gym-database change. Absent or null = nobody asked, or 18 and over.
   */
  guardian?: Guardian | null;
  archived: boolean;
  /** Set once the member installs the app and links; null for everyone else. */
  appUserId: string | null;
  createdAt: number;
  updatedAt: number;
}

/** What the add/edit form collects. Server-side fields are filled by the adapter. */
export type MemberDraft = Omit<Member, 'id' | 'gymId' | 'createdAt' | 'updatedAt' | 'appUserId'>;

// ---------------------------------------------------------------- plans

/** Gyms sell in months ("3 months", "annual") and occasionally short day passes. */
export type DurationUnit = 'day' | 'month';

/**
 * A sellable membership plan. Prices change over time, so a `Membership` snapshots
 * name and price at the moment of sale rather than pointing at live plan fields —
 * a receipt printed last year must not change because the owner raised prices today.
 */
export interface Plan extends GymScoped {
  /**
   * Data migration (15 Oct 2026): which import made this record (absent = made in the panel).
   * "Undo this import" finds the records by it.
   */
  importId?: string | null;
  name: string;
  durationUnit: DurationUnit;
  durationCount: number;
  priceP: Paise;
  /** Optional joining/admission fee charged once, on the first membership only. */
  joiningFeeP: Paise;
  description: string | null;
  /** Inactive plans stay sellable-in-history but are hidden from the sell flow. */
  active: boolean;
  /** Display order in the sell flow; ties break by name. */
  sortOrder: number;
  /**
   * Personal training (15 Oct 2026): how many PT sessions this plan includes ("PT 12 sessions"),
   * or null for an ordinary gym plan. OPTIONAL so a plan saved before PT existed still opens:
   * undefined reads as null everywhere (`logic/pt.ts`). A PT plan is an ADD-ON — it is sold on top
   * of a running gym plan and never decides the member's gym status while they have a gym plan.
   */
  ptSessions?: number | null;
  /** The trainer named on a PT plan ("Rohit"); null when none is named. */
  trainer?: string | null;
  createdAt: number;
  updatedAt: number;
}

export type PlanDraft = Omit<Plan, 'id' | 'gymId' | 'createdAt' | 'updatedAt'>;

// ---------------------------------------------------------------- memberships

export type MembershipState =
  | 'upcoming'
  | 'active'
  | 'expiring'
  | 'expired'
  | 'cancelled';

/**
 * One sold membership term. `endsOn` is the LAST day the member may train
 * (inclusive), so a renewal starts the very next day with no gap and no overlap:
 * a 1-month membership starting 26 Jul ends 25 Aug and the next one starts 26 Aug.
 */
export interface Membership extends GymScoped {
  /**
   * Admin audit C7-1 (16 Oct 2026): the id of the press that made this record, made once when the
   * sheet opens. Pressing again after a "no internet" (while the first press was in fact saved by
   * the background refresh) finds this record instead of making a second receipt.
   */
  requestId?: string | null;
  /**
   * Data migration (15 Oct 2026): which import made this record (absent = made in the panel).
   * "Undo this import" finds the records by it.
   */
  importId?: string | null;
  memberId: string;
  planId: string;
  /** Snapshot — the plan may be renamed or deleted later. */
  planName: string;
  /** Snapshot of the agreed price, which may sit below list price after a discount. */
  priceP: Paise;
  /** Joining fee actually charged on this membership (usually 0 after the first). */
  joiningFeeP: Paise;
  /** List price at time of sale, kept so reports can show discount given. */
  listPriceP: Paise;
  startsOn: DateISO;
  endsOn: DateISO;
  cancelled: boolean;
  /** R-1390: when it was cancelled (epoch ms). Absent on a plan that was cancelled before 28 Dec 2026. */
  cancelledAt?: number;
  notes: string | null;
  /**
   * R-1065: later imports gave a balance for a plan that was "Not chased", so it is owed again. `line`
   * is the note line that was taken away. Each balance keeps its import, the price it set and the
   * imports whose receipts are inside that price. "Undo this import" takes away only its own.
   */
  owedAgain?: { line: string; balances: { importId: string; priceP: Paise; counts: string[] }[] };
  /**
   * R-1367: a later import raised this plan's price: the price before it and the price it set, oldest first. "Undo this
   * import" puts the price back.
   */
  priceWas?: { importId: string; fromP: Paise; toP: Paise }[];
  /** Who sold it — a staff member id, or null in single-operator gyms. */
  soldBy: string | null;
  /** Admin audit C7-12: that person's name when it was sold (the server stamps both, 0019). */
  soldByName?: string | null;
  /**
   * PT snapshot (15 Oct 2026), copied from the plan at sale like `planName`: the sessions bought
   * and the trainer. Absent on an ordinary gym plan (and on every row sold before PT existed).
   */
  ptSessions?: number | null;
  trainer?: string | null;
  /**
   * The days a PT session was used, oldest first, at most one per day. Sessions used is its
   * length. Kept on the membership row on purpose: the server (0014) lets Staff save a membership
   * as long as `cancelled` and `endsOn` stay the same, so the front desk can mark a session.
   */
  ptLog?: DateISO[];
  /**
   * R-893 (owner, 4 Dec 2026): why a discount was given (a chip word or up to 60 characters; never on a receipt or a
   * member message), and the day the member will pay the rest (`dueOn`, only when something was left due). Absent on
   * older sales, imports, approvals and assistant sales: they keep the old "late from the plan's start" rule
   * (logic/feeDue.ts dueState). The server stamps who set or moved the day (dueSetBy...) and who moved the staff
   * reminder ("Remind me later": dueSnoozeUntil...), supabase 0126.
   */
  discountReason?: string | null;
  /** R-893 G5 (2nd review) B1: listPriceP is the owner's own higher price ("Change price"), not the plan's. */
  ownPrice?: boolean | null;
  dueOn?: DateISO | null;
  dueSetBy?: string | null;
  dueSetByName?: string | null;
  dueSetAt?: number | null;
  dueMoves?: number | null;
  dueSnoozeUntil?: DateISO | null;
  dueSnoozedBy?: string | null;
  dueSnoozedByName?: string | null;
  dueSnoozedAt?: number | null;
  /**
   * R-1182: when extra days (a freeze, a gift) were last given to this plan in the panel, and how many. The time tells
   * whether a pause that a member asked for in the app was given by hand already (logic/planRequests.ts handPauseFor).
   * Absent: none given, or given before 23 Dec 2026, or by the server (a reward).
   */
  extraDaysAt?: number | null;
  extraDays?: number | null;
  /**
   * R-1201: the freezes of this plan, oldest first, the newest 10 at most. "Who stopped coming" does not list a member
   * while one runs (logic/attendance.ts awayFacts). Read them with logic/membership.ts `freezesOf`: a freeze given before
   * this field, or by an old open tab, stands only in `extraDaysAt`. Absent: none.
   */
  freezes?: Freeze[] | null;
  createdAt: number;
  updatedAt: number;
}

/**
 * R-1201: one freeze of a plan. `at`: when it was given. `from` and `to`: its first and last day. `app`: these are the
 * days the member asked for in the app; false = given by hand, so `from` is the day it was given.
 */
export interface Freeze {
  at: number;
  from: DateISO;
  to: DateISO;
  app: boolean;
}

/** A membership plus the derived facts every screen needs. */
export interface MembershipView extends Membership {
  state: MembershipState;
  /** Days until `endsOn`; negative once expired, 0 on the last valid day. */
  daysRemaining: number;
  /** `priceP + joiningFeeP` — what the member owes for this term. */
  totalDueP: Paise;
}

// ---------------------------------------------------------------- payments

/** How the money actually arrived. Indian value gyms are cash-and-UPI first. */
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank' | 'other';

/**
 * One receipt of money against one membership. Part-payments are simply several
 * rows against the same `membershipId` — the ledger is append-only, because the
 * fastest way to lose a gym's trust is for a payment they remember taking to
 * quietly change. Corrections are recorded as a `voided` flag plus a new row,
 * never an in-place edit of the original amount.
 */
export interface Payment extends GymScoped {
  /**
   * Admin audit C7-1 (16 Oct 2026): the id of the press that made this record, made once when the
   * sheet opens. Pressing again after a "no internet" (while the first press was in fact saved by
   * the background refresh) finds this record instead of making a second receipt.
   */
  requestId?: string | null;
  /**
   * Data migration (15 Oct 2026): which import made this record (absent = made in the panel).
   * "Undo this import" finds the records by it.
   */
  importId?: string | null;
  memberId: string;
  /** Null for money not tied to a term (a PT pack, a joining fee taken standalone). */
  membershipId: string | null;
  amountP: Paise;
  method: PaymentMethod;
  paidOn: DateISO;
  /** Human receipt number, unique within a gym. */
  receiptNo: string;
  /** UPI reference / cheque number / card last-4 — whatever the owner wrote down. */
  reference: string | null;
  note: string | null;
  /** Voided rows stay visible in the ledger but stop counting toward collections. */
  voided: boolean;
  voidReason: string | null;
  collectedBy: string | null;
  /**
   * Admin audit C7-12 (16 Oct 2026): the name of the person who took it, as signed in. The server
   * stamps id and name from the session (0019), so a desk can never put a colleague's name on it.
   */
  collectedByName?: string | null;
  createdAt: number;
  /**
   * The gym's GSTIN at the moment this receipt was issued, or null if the gym was
   * not registered then. SNAPSHOT, for the same reason the plan name and price are
   * snapshotted onto a membership: a gym that registers for GST in August must not
   * turn June's receipts into tax invoices when one is reprinted. Reading the gym's
   * live GSTIN made a duplicate copy of an old receipt assert that tax had been
   * collected on a supply where none was.
   *
   * Optional only so a blob written before this field existed still opens; when it
   * is absent the receipt falls back to the gym's current GSTIN, which is exactly
   * the old behaviour and no worse than it was.
   */
  gstinAtSale?: string | null;
  /**
   * R-978 (owner, 10 Dec 2026, decision 4): the UPI ID this money went to, for the desk's own records. Set on UPI money
   * taken at the desk (the gym's UPI ID shown on the form) or paid against a request that carried a UPI ID. Never on a
   * payment company's money. Never printed, never on the WhatsApp receipt, never in the app. JSON only, no migration.
   */
  upiTo?: string | null;
  /**
   * Offline front desk, step 3: true on a receipt taken with no internet (its number is from this
   * desk's own series, `2026-27/D1-0001`, logic/receipts.ts). Absent on every other receipt.
   */
  offline?: boolean;
}

export type PaymentDraft = Omit<
  Payment,
  'id' | 'gymId' | 'receiptNo' | 'createdAt' | 'voided' | 'voidReason' | 'gstinAtSale'
>;

// ---------------------------------------------------------------- attendance

/** One visit. At most one row per member per day — re-scanning does not double-count. */
export interface Visit extends GymScoped {
  memberId: string;
  visitedOn: DateISO;
  /** Epoch ms of the first check-in that day, for peak-hour reporting. */
  checkedInAt: number;
  /** 'machine' (F103): an entry machine at the door (eSSL / ZKTeco ADMS; crm/machines). */
  source: 'desk' | 'app' | 'import' | 'machine';
  /** F221: 'near' = saved by the member's app at the gym's spot, with no scan (source 'app'). Absent = any other way. */
  how?: 'near';
  /**
   * F123: the pass company of a pass member's visit, written when the desk checks them in (the QR
   * check-in on the server leaves it out; logic/passMembers.ts then reads the member's own). Absent =
   * not a pass visit, or a QR one.
   */
  passCompany?: string | null;
  /**
   * #41 branches: set when the member trained at ANOTHER branch of the gym (its desk or its QR
   * checked them in; the visit is kept here, in their own branch, so their attendance stays true).
   * Absent = at this branch.
   */
  atGymId?: string | null;
  atGymName?: string | null;
}

// ---------------------------------------------------------------- enquiries and expenses (step 5)

/**
 * Someone who asked about joining but has not joined yet (a walk-in, a call). Owners chase these
 * with a follow-up date; "Member banao" turns one into a member. Never deleted: closed as
 * `joined` (with the member) or `lost`.
 */
export interface Enquiry extends GymScoped {
  /** C7-1: see Payment.requestId. */
  requestId?: string | null;
  name: string;
  /** E.164, like a member's. */
  phone: string;
  /** What they asked about, in the owner's words ("3 months, evening batch"). */
  interest: string | null;
  /** Day to call them again; null = no date set. */
  followUpOn: DateISO | null;
  status: 'open' | 'joined' | 'lost';
  memberId: string | null;
  /**
   * Launch audit 3 Nov 2026 (owner side #8): where they heard about the gym, when the desk asked.
   * Optional; an older enquiry has none. Kept on the enquiry record (JSON), no database change.
   */
  source?: EnquirySource | null;
  /** Launch audit 3 Nov 2026: why they did not join, when the desk knows. Only on a lost enquiry. */
  lostReason?: EnquiryLostReason | null;
  /**
   * F147 Bring a friend: set by the gym server when a friend filled a member's invite page (supabase
   * 0056). Absent on every enquiry the desk typed. Read it through logic/referrals.ts `referralOf`.
   */
  referral?: EnquiryReferral | null;
  /**
   * R-513 Join online: set by the gym server when the person filled the gym's "Become a member" page
   * (app.mettleup.fit/m/<code>, supabase 0077). Absent on every enquiry the desk typed. Read it through
   * logic/selfJoin.ts `selfJoinOf`.
   */
  selfJoin?: EnquirySelfJoin | null;
  /**
   * R-978 (owner, 10 Dec 2026, decision 3): set when the desk declined a membership request. The reason and the note
   * stay with the gym; the person only hears one kind standard line. Read it through logic/decline.ts `declinedOf`.
   */
  declined?: EnquiryDeclined | null;
  /**
   * R-1082 (change 1b, desk-adds-missing-member): set by the gym server (member_ask_desk) when a member whose verified
   * number is not on the gym's list tapped "Ask the desk to add me" in the app. Absent on every enquiry the desk typed.
   * Read it through logic/deskAsk.ts `deskAskOf`.
   */
  deskAsk?: EnquiryDeskAsk | null;
  /**
   * R-653 (supabase 0123): set by the gym server on an enquiry a web form made ("Ask the gym", "Bring a friend", the
   * web page chat): the number was typed and nobody confirmed it. Never on Join online. Read it through
   * logic/numberNotChecked.ts `numberNotChecked`.
   */
  numberNotChecked?: boolean | null;
  /**
   * F207: set by the gym server when the person asked a question on the gym's web page (supabase 0080
   * gym_page_ask_send). The newest question only. Read it through gympage/logic.ts `pageAskOf`.
   */
  pageAsk?: EnquiryPageAsk | null;
  /**
   * R-539: set by the gym server when a member's friend invite carried the number of this OPEN enquiry (supabase 0085
   * friend_invite_send): the newest such invite only. Read it through logic/referrals.ts `invitedAgainOf`.
   */
  invitedAgain?: EnquiryInvitedAgain | null;
  /**
   * F208: set by the gym server for a chat with the AI helper on the gym's web page (supabase 0094): the whole chat,
   * newest last, and its status. One enquiry per visitor chat. Read it through logic/pageChat.ts `pageChatOf`. The
   * owner's "Mark as done" writes `doneAt` here.
   */
  pageChat?: EnquiryPageChat | null;
  createdAt: number;
  updatedAt: number;
}

/** F208: one line of a web page chat. A visitor's line carries what happened to it. */
export interface PageChatMessage {
  id: string;
  from: 'visitor' | 'ai';
  text: string;
  /** When (ms). */
  at: number;
  /** A visitor's line: answered by the AI, not known to it, the AI failed, not sent (a limit or no credits), or still waiting. */
  state?: 'waiting' | 'answered' | 'unknown' | 'failed' | 'limit';
}

/** F208: what the owner scans: "AI answered", "Needs you", "Wants a call", "Asked to join". */
export type PageChatStatus = 'answered' | 'needs_you' | 'wants_call' | 'join';

/** F208: a visitor's chat with the AI helper on the gym's web page (supabase 0094). */
export interface EnquiryPageChat {
  v: 1;
  messages: PageChatMessage[];
  status: PageChatStatus;
  wants: 'call' | 'join' | null;
  startedAt?: number;
  lastAt?: number;
  /** The last time the owner was needed (ms). */
  needAt?: number;
  /** The owner's "Mark as done" (ms). Needed again when a newer needAt comes. */
  doneAt?: number;
  /** The messages were deleted after 90 days (the enquiry and its number stay). */
  cleared?: boolean;
}

/** R-539: a member invited someone who had already asked about joining. */
export interface EnquiryInvitedAgain {
  v: 1;
  /** The member's name as the gym's list has it (else their app name). */
  by: string;
  time: 'morning' | 'afternoon' | 'evening' | 'any';
  /** When (ms). */
  at: number;
}

/**
 * R-513: what the person picked on the "Become a member" page. The prices are the gym's own, read by the
 * gym server when the request came in (paise). Nothing is paid online yet (phase 1): `pay` is 'desk'.
 */
export interface EnquirySelfJoin {
  v: 1;
  name: string;
  gender: Gender | null;
  planId: string;
  planName: string;
  durationUnit: 'day' | 'month';
  durationCount: number;
  priceP: number;
  joiningFeeP: number;
  totalP: number;
  startsOn: DateISO;
  pay: 'desk';
  paid: boolean;
  /** The number was checked with "Verify with WhatsApp" (always true from the page). */
  phoneChecked: boolean;
  lang: 'en' | 'hi';
  /** When each box was ticked (ms), and which wording they saw (a date). */
  consents: { adultAt: number; healthAt: number; wording: string };
  /** When the request came in (ms). */
  at: number;
  /**
   * F210 (supabase 0088): they picked the gym's free trial instead of a plan. Then planId and planName are '' and every
   * amount is 0; the desk picks the plan when they join. They may visit from `startsOn` to `endsOn` (both included).
   */
  trial?: EnquirySelfJoinTrial | null;
}

/**
 * R-1082: a member's request from the app to be added to the gym's list (design E1). `appMember` and `name` are removed
 * by the nightly keep rule after 30 days (E18), so both may be missing.
 */
export interface EnquiryDeskAsk {
  /** When she last asked (ms). */
  at: number;
  /** Her app entry (gym_members.member_id); null after the 30-day tidy. */
  appMember: string | null;
  /** Her name in the app; null after the 30-day tidy. */
  name: string | null;
  /** The list member that already has this number but whose plan ended too long ago to link (or null). */
  oldRecord: string | null;
}

/** F210: a free trial picked on the "Become a member" page. */
export interface EnquirySelfJoinTrial {
  days: number;
  /** The last day they may visit ('YYYY-MM-DD'): startsOn + days - 1. */
  endsOn: DateISO;
  /** Always 0 for now: the trial fee (R-524) waits for online join payments. */
  feeP: number;
}

/** F207: a question from the gym's web page (join.mettleup.fit/<gym>), as the gym server keeps it. */
export interface EnquiryPageAsk {
  v: 1;
  name: string;
  question: string;
  /** When the question came in (ms). */
  at: number;
}

/** F147: who brought this friend in, and the owner's thank-you once given. */
export interface EnquiryReferral {
  /** The member's name as the gym's list has it (else their app name). */
  by: string;
  /** Their id on the gym's list; null when the app member is not matched to it. */
  memberId: string | null;
  /** When the friend would like to train. */
  time?: 'morning' | 'afternoon' | 'evening' | 'any' | null;
  /** The free days the owner gave the member for this friend (one tap, once). */
  rewardGiven?: { days: number; membershipId: string; on: DateISO } | null;
}

export type EnquirySource = 'walk-in' | 'instagram' | 'friend' | 'google' | 'justdial' | 'other';
export type EnquiryLostReason = 'price' | 'distance' | 'timings' | 'other-gym' | 'just-asking' | 'other';

/** R-978: a declined membership request. `reason` is one of logic/decline.ts DECLINE_REASONS, or null. */
export interface EnquiryDeclined {
  reason: string | null;
  note: string | null;
  /** ms since epoch. */
  at: number;
  byName: string | null;
  /** Paise the desk ticked it gave back before declining a paid request (team only; never sent to the person). */
  gaveBackP?: number | null;
}

/**
 * R-978: every change an enquiry can take. `onlyIfOpen` is never stored: the store refuses the change (ALREADY_DONE)
 * when the enquiry is no longer open, so two desks cannot both approve and decline one request.
 */
export type EnquiryPatch = Partial<
  EnquiryDraft & Pick<Enquiry, 'status' | 'memberId' | 'lostReason' | 'referral' | 'pageChat' | 'declined'>
> & { onlyIfOpen?: boolean };

export type EnquiryDraft = Pick<Enquiry, 'name' | 'phone' | 'interest' | 'followUpOn'> & {
  requestId?: string | null;
  source?: EnquirySource | null;
};

export type ExpenseCategory = 'rent' | 'salary' | 'electricity' | 'equipment' | 'stock' | 'repairs' | 'other';

/** Money going OUT (kharcha): rent, salaries, electricity… so the panel can show profit. */
export interface Expense extends GymScoped {
  /** C7-1: see Payment.requestId. */
  requestId?: string | null;
  spentOn: DateISO;
  amountP: Paise;
  category: ExpenseCategory;
  note: string | null;
  createdAt: number;
}

export type ExpenseDraft = Pick<Expense, 'spentOn' | 'amountP' | 'category' | 'note'> & { requestId?: string | null };

// ---------------------------------------------------------------- workout plans (18 Oct 2026)

/**
 * The kind of day a routine is. The member app's routine file takes these six
 * (apps/mobile/src/tracker/plans/routineFile.ts); anything else lands there as 'full'.
 */
export type WorkoutDayType = 'push' | 'pull' | 'legs' | 'upper' | 'lower' | 'full';

/**
 * How the phone logs an exercise: the library's type (logic/exerciseCatalog.ts `CatalogLogType`);
 * an exercise typed by hand is weight and reps.
 */
export type WorkoutLogType = 'weight_reps' | 'reps' | 'weighted' | 'assisted' | 'time';

/**
 * One set's starting numbers: the member app's `PlanSet` (apps/mobile/src/tracker/plans/routineSets.ts).
 * The builder writes only 'normal' sets: `reps` + `weightKg` (for a 'weighted' exercise, the kg
 * ADDED to body weight), or `durationSec` for a timed hold.
 */
export interface WorkoutSet {
  type: 'warmup' | 'normal' | 'drop' | 'failure';
  reps?: number | null;
  weightKg?: number | null;
  durationSec?: number | null;
}

/** One exercise in a routine, in the member app's routine-file shape (`SharedExercise`). */
export interface WorkoutExercise {
  name: string;
  /** The library key (logic/exerciseCatalog.ts); null = typed by hand, the phone makes it new. */
  catalogKey: string | null;
  logType: WorkoutLogType;
  /**
   * The working sets with their starting weight (or time), one per set; absent = no starting
   * numbers (the member picks). The phone fills its boxes from it until the member has logged the
   * exercise; after that their own numbers lead.
   */
  setList?: WorkoutSet[] | null;
  sets: number;
  repMin: number;
  repMax: number;
  /** Main muscles (the member app's names), so an exercise typed by hand can be made again. */
  primary: string[];
  /** Rest between sets, in seconds; null = the member's own default. */
  restSec?: number | null;
  note?: string | null;
  /**
   * F148: the trainer's own video of this exercise (YouTube only, logic/trainerVideos.ts). The member's
   * exercise page shows "Watch your trainer". Absent or null: none.
   */
  videoUrl?: string | null;
}

/** One routine (one day): the member app's `SharedRoutine`. */
export interface WorkoutRoutine {
  name: string;
  dayType: WorkoutDayType;
  exercises: WorkoutExercise[];
}

/**
 * Workout plan from the gym or trainer (OWNER-INBOX #6; supabase/migrations/0024_workout_plans.sql):
 * routines the gym sends to members, who see them in the MettleUp app "From <gym> · <trainer>".
 * Sent to named members (`assign.memberIds`) and/or everyone on a plan today (`assign.planIds`).
 * Never deleted: `withdrawn` hides it from members. Who made it is stamped by the server.
 */
export interface WorkoutPlan extends GymScoped {
  name: string;
  note: string | null;
  routines: WorkoutRoutine[];
  assign: { memberIds: string[]; planIds: string[] };
  withdrawn: boolean;
  createdAt: number;
  updatedAt: number;
  /** The signed-in person who made it (from the session, online gyms only). */
  createdBy?: string | null;
  createdByName?: string | null;
}

/** What the builder saves: with an `id`, that plan is changed; without, a new one is made. */
export type WorkoutPlanDraft = Pick<WorkoutPlan, 'name' | 'note' | 'routines' | 'assign'> & {
  id?: string | null;
  /** An edit: the plan's updatedAt when the builder opened it (a newer one = someone else saved). */
  baseUpdatedAt?: number | null;
  /** A new plan: who is making it (the server stamps its own anyway, 0024; this shows it at once). */
  createdBy?: string | null;
  createdByName?: string | null;
};

// ---------------------------------------------------------------- roster view

/** Roster-level status for a member, derived from their memberships. */
export type MemberState = MembershipState | 'never' | 'pass';

/**
 * A member joined to everything a list row or detail header needs. Built by pure
 * functions from raw rows so the same derivation serves the local and cloud adapters.
 */
export interface MemberView {
  member: Member;
  /** The membership running today (else the nearest upcoming, else the most recent). */
  current: MembershipView | null;
  /**
   * Last day the member is covered, following every back-to-back renewal forward.
   * Null when nothing covers today. This — not `current.endsOn` — is what "expires"
   * means to a member who has already renewed.
   */
  coversUntil: DateISO | null;
  state: MemberState;
  /** Days until `coversUntil`; falls back to the current term when uncovered. */
  daysRemaining: number | null;
  /** Total still owed across every membership this member has ever bought. */
  outstandingP: Paise;
  /**
   * R-1186: the part of `outstandingP` that is due now. A plan that has not started is "booked", not due, until its
   * first day or its pay-by day (logic/membership.ts `owedSince`). The booked part is `bookedP(view)`.
   */
  dueNowP: Paise;
  /** R-1186: the first day of their next booked gym plan when one plan runs now ("renewed, starts 2 Jan"), else null. */
  renewsOn: DateISO | null;
  /**
   * R-1390 (R-852 Q5): nothing covers today and a plan is booked: the last day of all their booked gym plans. Else null.
   * Read it through `lastPlanDay` (logic/membership.ts).
   */
  bookedUntil?: DateISO | null;
  /** Most recent check-in day, or null if they have never checked in. */
  lastVisitOn: DateISO | null;
  /** Whole days since `lastVisitOn`; null when they have never visited. */
  daysSinceVisit: number | null;
}
