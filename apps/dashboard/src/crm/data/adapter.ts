/**
 * The storage seam. Everything above this line is plain data and pure functions;
 * everything below it is either the browser-local store (`local.ts`) or Supabase
 * (`supabase.ts`, Phase P7).
 *
 * Shape: load the gym ONCE into memory, then mutate through named operations that
 * return the written row. A value gym is a few hundred members and a few thousand
 * payments — that fits in memory comfortably, keeps every list instant, and lets
 * the derived views (`logic/membership.ts`) run over plain arrays. When the cloud
 * adapter lands it does the same thing with a handful of `select`s, so no screen
 * has to learn about pagination or query state to switch backends.
 */

import type { FamilyDiscount } from '../logic/familyDiscount';
import type { ImportTerm } from '../logic/importTerms';
import type {
  DateISO,
  Member,
  MemberDraft,
  Membership,
  Paise,
  Payment,
  PaymentMethod,
  Plan,
  PlanDraft,
  Visit,
  Enquiry,
  EnquiryDraft,
  EnquiryPatch,
  Expense,
  ExpenseDraft,
  WorkoutPlan,
  WorkoutPlanDraft,
} from '../types';

/** The gym itself — the tenant row. */
export interface GymRecord {
  gymId: string;
  name: string;
  /** Code a member types in the app to link to this gym. */
  joinCode: string;
  phone: string | null;
  address: string | null;
  /** GSTIN, when the gym is registered. Drives invoice formatting in P6. */
  gstin: string | null;
  /**
   * #41 branches (24 Oct 2026): the start of this branch's receipt numbers ("B2" -> B2/2026-27/0001)
   * so two branches under one GST number never print the same number. The server sets it when the
   * branch is added and keeps it (supabase 0031); null or absent = the first branch's own series.
   */
  receiptPrefix?: string | null;
  /**
   * Launch audit 3 Nov 2026: the gym's UPI ID ("irontemple@okhdfc"), typed in Settings -> Gym
   * details. Fee, renewal and receipt messages carry it with a upi://pay link (logic/upiPay.ts).
   * Kept on the gym's details record (a JSON document on the server), so no database change.
   * Absent or null = not set.
   */
  upiId?: string | null;
  /**
   * F147 Bring a friend: free days the owner gives a member for each friend who joins (Settings ->
   * Member app). 1 to 60; absent, null or 0 = off. Kept on the gym's details record; the gym server
   * reads it so the member app can say what the gym gives (supabase 0056 _friend_reward_days).
   */
  friendRewardDays?: number | null;
  /**
   * F210: the free trial new people may pick on the gym's "Become a member" link (Settings -> Member app). 1, 3 or 7
   * days; absent or null = off (the default). Kept on the gym's details record; the gym server reads the same key
   * (supabase 0088 _self_join_trial_days).
   */
  joinTrialDays?: number | null;
  /**
   * R-950: the owner's "This number is on WhatsApp" for the gym's phone (Settings -> Gym details, and the Set up your
   * gym step). Kept on the gym's details record; the gym server reads the same key (supabase 0147 _desk_contact:
   * data->>'phoneWhatsApp'). Absent or null = never set: the server then uses the web page's WhatsApp switch. Once the
   * owner ticks or unticks it, true or false. Not the web page's "Show my phone number" switch.
   */
  phoneWhatsApp?: boolean | null;
  /**
   * F314: the one family discount for all gym plans (Plans page). Absent or null = off (the default). Kept on the gym's
   * details record; only the panel reads it (logic/familyDiscount.ts familyDiscountOf).
   */
  familyDiscount?: FamilyDiscount | null;
  /**
   * R-1211: the quick buttons on Today for the whole gym, in order (logic/quickActions.ts). Absent or null = the owner
   * has not picked for the gym, so each device shows its own; an empty list = no buttons, on purpose.
   */
  quickButtons?: string[] | null;
  createdAt: number;
}

/** Everything the CRM holds for one gym, loaded in one go. */
export interface CrmSnapshot {
  gym: GymRecord;
  members: Member[];
  plans: Plan[];
  memberships: Membership[];
  payments: Payment[];
  visits: Visit[];
  /** Step 5 (15 Oct 2026). Older saved gyms have none: read as []. */
  enquiries: Enquiry[];
  expenses: Expense[];
  /** Workout plans from the gym or trainer (18 Oct 2026). Older saved gyms have none: read as []. */
  workoutPlans: WorkoutPlan[];
}

/**
 * Selling a term and taking money are one act at the front desk, so they are one
 * operation here — a membership that exists with no payment row because the second
 * call failed is exactly the inconsistency a gym would notice and never forgive.
 */
export interface SellMembershipInput {
  memberId: string;
  planId: string;
  startsOn: DateISO;
  /** Agreed price — may sit below the plan's list price after a discount. */
  priceP: Paise;
  joiningFeeP: Paise;
  notes: string | null;
  /** Money taken right now. 0 means "they'll pay later" and creates a due. */
  collectNowP: Paise;
  method: PaymentMethod;
  reference: string | null;
  paidOn: DateISO;
  soldBy: string | null;
  /** C7-12: the signed-in person's name, kept with `soldBy` on the plan and its receipt. */
  soldByName?: string | null;
  /** C7-1: one id per press of the sheet; the same press twice is saved once (types.ts Payment.requestId). */
  requestId?: string | null;
  /** R-893: why a discount was given, and the day the rest is paid (the sell sheet; others leave them out). */
  discountReason?: string | null;
  dueOn?: DateISO | null;
  /** F314: the family member the discount is for (an id). Saved only with a discount, and never the buyer's own id. */
  familyWith?: string | null;
  /**
   * R-893 G5 B4: the owner's own price ABOVE the plan's ("Change price"), so a discount off it is recorded as that
   * discount. Lower or absent: the plan's price is kept (a lower price is a discount off the plan's, with a reason).
   */
  listPriceP?: Paise | null;
  /**
   * R-978: the UPI ID the money went to (logic/oneForm.ts upiToFor). Kept only on UPI money; never printed.
   */
  upiTo?: string | null;
  /**
   * R-1182: this sale is the Approve of a renewal request from the app (its id, and when the member asked, epoch ms).
   * The store then refuses it with AlreadyRenewedError when the desk already sold a plan for it by hand. Only a
   * question to the store: never saved.
   */
  forRequest?: { id: string; createdAt: number } | null;
  /** R-1182: the desk answered "No, sell one more plan": sell it all the same. Never saved. */
  sellAnyway?: boolean;
}

export interface SellMembershipResult {
  membership: Membership;
  /** Null when nothing was collected at the time of sale. */
  payment: Payment | null;
}

/** Data migration (15 Oct 2026): one imported row's membership, for the member with this mobile. */
export interface ImportTermItem {
  phone: string;
  term: ImportTerm;
}

export interface ImportTermsResult {
  plans: number;
  memberships: number;
  payments: number;
  /** Already in the gym (same member, plan, start and end) or the member was not found. */
  skipped: number;
  /** R-1065: members with a new plan the owner's answer applies to (left out when none). Read only by the preview. */
  priceOnlyMemberIds?: string[];
  /**
   * R-1207 line 4: archived members who got a new plan that ends today or later; `startsOn` = the first day of the latest
   * of these plans. Left out when there is nobody.
   */
  cameWithPlan?: { id: string; fullName: string; startsOn: DateISO }[];
}

/** What "Undo this import" took out, and what it kept because the gym used it since. */
export interface UndoImportResult {
  members: number;
  plans: number;
  memberships: number;
  payments: number;
  kept: { members: number; memberships: number; plans: number };
  /** Online the work goes in parts; true = this part stopped at its cap and more is left. */
  more: boolean;
}

export interface RecordPaymentInput {
  memberId: string;
  membershipId: string | null;
  amountP: Paise;
  method: PaymentMethod;
  paidOn: DateISO;
  reference: string | null;
  note: string | null;
  collectedBy: string | null;
  /** C7-12: the signed-in person's name, kept with `collectedBy`. */
  collectedByName?: string | null;
  /** C7-1: one id per press of the sheet; the same press twice is saved once. */
  requestId?: string | null;
  /**
   * R-978: the UPI ID the money went to (logic/oneForm.ts upiToFor). Kept only on UPI money; never printed.
   */
  upiTo?: string | null;
}

/** Named errors the UI can react to rather than showing a raw message. */
export class DuplicatePhoneError extends Error {
  constructor(public readonly existing: Member) {
    super('A member with this mobile number already exists.');
    this.name = 'DuplicatePhoneError';
  }
}

/**
 * R-1182: Approve of a renewal request, but the desk already sold this member a newer plan (`membership`). Nothing was
 * sold. The screen asks whether that plan answered the request.
 */
export class AlreadyRenewedError extends Error {
  constructor(public readonly membership: Membership) {
    super('This member already has a newer plan.');
    this.name = 'AlreadyRenewedError';
  }
}

export class NotFoundError extends Error {
  constructor(what: string) {
    super(`${what} no longer exists.`);
    this.name = 'NotFoundError';
  }
}

/**
 * A date arrived that is not a real calendar day, or is so far from the present
 * that it can only be a typo.
 *
 * The adapter checks rather than trusting the form because a date is the one field
 * a browser will hand over half-finished: a `type="date"` input gives `''` while
 * being typed and cheerfully accepts year `0002`. Both reached storage, and a year
 * outside four digits produced a receipt number that could not be read back — so
 * the next receipt reused it.
 */
export class InvalidDateError extends Error {
  constructor(what: string) {
    super(`${what} is not a real date.`);
    this.name = 'InvalidDateError';
  }
}

/**
 * Somebody tried to record a visit on a day that has not happened yet.
 *
 * Back-dating the register is legitimate — a desk PC that was down yesterday has to
 * be caught up, and attendance is the entire basis of the at-risk list, so refusing
 * the catch-up would silently poison it. Forward-dating never is: a visit tomorrow
 * is not a correction, it is a mistyped year, and it would sit in the data marking
 * an absent member present until the calendar caught up with it.
 */
export class FutureVisitError extends Error {
  constructor() {
    super('You can’t add a check-in for a day that hasn’t come yet.');
    this.name = 'FutureVisitError';
  }
}

/**
 * A bulk save (`createMembers` online, split into several pushes) stopped part-way. `saved` are the
 * members that DID reach the server, so the import can say exactly which rows went in; the rest did
 * not (or are still waiting to be resent). `reason` is the failure that stopped it.
 */
export class PartialSaveError extends Error {
  constructor(
    public readonly saved: Member[],
    public readonly reason: unknown,
  ) {
    super(
      reason instanceof Error && reason.message
        ? reason.message
        : 'Saving stopped halfway. Please try again.',
    );
    this.name = 'PartialSaveError';
  }
}

/** No gym transacts outside this window; anything else is a mistyped year. */
export const EARLIEST_DATE: DateISO = '2000-01-01';
export const LATEST_DATE: DateISO = '2100-12-31';

/**
 * The browser refused to save — almost always the ~5 MB storage quota, or Safari
 * private mode where the quota is zero. Nothing was written and nothing was kept
 * in memory either, so the caller can safely tell the user it did not happen.
 */
export class StorageFullError extends Error {
  constructor() {
    super(
      'This browser is full. Nothing was saved. Free up space, or put your gym online in Settings.',
    );
    this.name = 'StorageFullError';
  }
}

/**
 * The saved gym was written by a NEWER version of the app than this one. Refusing
 * is the whole point: seeding a fresh gym over it would silently destroy every
 * member and payment, and this happens for mundane reasons (a stale cached bundle,
 * a rolled-back deploy, two machines on different versions).
 */
export class FutureSchemaError extends Error {
  constructor(
    public readonly found: number,
    public readonly supported: number,
  ) {
    super(
      (`This gym was saved by a newer version of MettleUp (v${found}; this app reads v${supported}). ` +
          'Reload the page to get the new version. Your data is safe.'),
    );
    this.name = 'FutureSchemaError';
  }
}

/**
 * UAT U-A13 (17 Oct 2026): the gym saved in this browser can't be read (a save cut off half-way, a
 * hand-edited or damaged file). It used to be set aside silently and a new, empty gym opened, so the
 * owner saw the first screen as if his gym were gone. Now the panel stops and says so, and the copy
 * is kept (never deleted by the panel): `keptAs` is the browser key that holds it, null when even the
 * copy could not be written (then the original is still in place, untouched).
 */
export class DamagedDataError extends Error {
  constructor(
    public readonly raw: string,
    public readonly keptAs: string | null,
  ) {
    super('We couldn’t read the gym saved in this browser. Your data is kept.');
    this.name = 'DamagedDataError';
  }
}

export interface CrmData {
  /** Read the whole gym. Called once on load and after a destructive reset. */
  load(): Promise<CrmSnapshot>;

  updateGym(patch: Partial<Omit<GymRecord, 'gymId' | 'createdAt'>>): Promise<GymRecord>;

  createMember(draft: MemberDraft): Promise<Member>;
  /**
   * Import (15 Oct 2026): many members in ONE save. Every mobile is checked against the roster and
   * against the members earlier in the same list, exactly like `createMember`; one duplicate throws
   * `DuplicatePhoneError` (naming it) and saves NONE of the list. Online it is one push, unless the
   * list is too big for one (`BULK_ONE_PUSH`): then several, and a failure after the first throws
   * `PartialSaveError` with the members already saved.
   */
  createMembers(drafts: readonly MemberDraft[]): Promise<Member[]>;
  /** `moveFrom` (R-829): the pass company the owner picked by mistake; its earlier visits move to the new one. */
  updateMember(id: string, patch: Partial<MemberDraft>, moveFrom?: string | null): Promise<Member>;
  setMemberArchived(id: string, archived: boolean): Promise<Member>;

  createPlan(draft: PlanDraft): Promise<Plan>;
  updatePlan(id: string, patch: Partial<PlanDraft>): Promise<Plan>;

  sellMembership(input: SellMembershipInput): Promise<SellMembershipResult>;
  /**
   * Data migration (15 Oct 2026): memberships exactly as the old system had them (its own start and
   * end — never re-computed from a plan), with one receipt for what was already paid. A plan of
   * that name is used, or made (its length from the sheet). Each record carries `importId`. A term
   * already here (same member, plan name, start and end) is skipped, so importing the same file
   * twice adds nothing. All in ONE save; online it is split so no push passes the server's cap.
   */
  importTerms(items: readonly ImportTermItem[], importId: string): Promise<ImportTermsResult>;
  /**
   * "Undo this import": remove what that import made, keeping what the gym used since
   * (logic/undoImport.ts). `max` caps the records removed in one call (the online store's parts).
   */
  undoImport(importId: string, max?: number): Promise<UndoImportResult>;
  cancelMembership(id: string, reason: string | null): Promise<Membership>;
  /** Undo a cancellation — a misclick on an irreversible money action is not acceptable. */
  uncancelMembership(id: string): Promise<Membership>;

  recordPayment(input: RecordPaymentInput): Promise<Payment>;
  voidPayment(id: string, reason: string): Promise<Payment>;

  /**
   * Idempotent per member per day — scanning twice does not double-count a visit.
   * `today` is passed in rather than read from a clock so the adapter can refuse a
   * visit dated in the future without disagreeing with the screen about what day it
   * is (the store re-resolves `today` across midnight).
   */
  checkIn(memberId: string, day: DateISO, source: Visit['source'], today: DateISO): Promise<Visit>;

  /**
   * Remove one member's check-in on one day. Attendance is not money: a mis-tapped
   * name on a busy evening is the commonest thing that happens at a front desk, and
   * until now there was no way to take it back — which is worse than an audit gap,
   * because the at-risk list is built on exactly these rows. Silent no-op when there
   * was no such visit, so a double-tap on Undo cannot fail.
   */
  undoCheckIn(memberId: string, day: DateISO): Promise<void>;

  // Step 5 (15 Oct 2026)
  createEnquiry(draft: EnquiryDraft): Promise<Enquiry>;
  updateEnquiry(id: string, patch: EnquiryPatch): Promise<Enquiry>;
  addExpense(draft: ExpenseDraft): Promise<Expense>;
  /** An expense typed wrong is taken out (it is not a receipt: no number to keep). */
  removeExpense(id: string): Promise<void>;
  /**
   * Workout plans (18 Oct 2026): make one (no `id`) or change one (its `id`). The shape is checked
   * as the server checks it (logic/workoutPlans.ts); `createdAt` and who made it never change.
   */
  saveWorkoutPlan(draft: WorkoutPlanDraft): Promise<WorkoutPlan>;
  /** Members stop seeing it (never deleted: the routines already on their phones stay). */
  withdrawWorkoutPlan(id: string): Promise<WorkoutPlan>;
  /**
   * Freeze or gift days: the membership's last day moves `days` (1-365) later, with the reason in
   * its notes. Days only move forward here; a mistake is fixed by cancelling and selling again.
   * R-1201: `pause` = the first and last day the member asked for in the app; without it a freeze begins today.
   */
  extendMembership(id: string, days: number, reason: string, pause?: { from: DateISO; to: DateISO }): Promise<Membership>;
  /**
   * R-1182: the desk says the days it gave by hand were this pause request: one line in the plan's notes with the
   * request's mark (the server and a retry find it). The days do not change. Given twice: one line.
   * R-1201: `pause` = the days the member asked for; they take the place of the freeze that was given by hand.
   */
  markPauseByHand(membershipId: string, requestId: string, pause?: { from: DateISO; to: DateISO }): Promise<Membership>;
  /** R-250: a plan that has not started yet starts on [newStart]; it keeps its length. */
  moveMembershipStart(id: string, newStart: DateISO): Promise<Membership>;
  /**
   * R-893 "Remind me later": the plan's due reminder comes back on [day] (tomorrow .. 15 days, never after the plan's
   * last day), for the whole gym; [who] is the person who moved it (the server re-checks the day, 0126).
   */
  snoozeFeeDue(id: string, day: DateISO, who: { id: string | null; name: string | null }): Promise<Membership>;
  /**
   * R-893 G5 "Change pay-by day" / "Set pay-by day": the plan's pay-by day becomes [day] (logic/feeDue.ts
   * dueDayProblem: the desk's one move of up to 15 days; the server re-checks it, 0126); any snooze ends.
   */
  setDueOn(id: string, day: DateISO, who: { id: string | null; name: string | null }, owner: boolean): Promise<Membership>;

  /**
   * PT (15 Oct 2026, logic/pt.ts): one session used on `day` on a PT pack. Refuses a day that is not
   * real or is after `today`, a pack that is not PT or is cancelled, a day before the pack started or
   * after its last day, and a pack with every session used. At most one session a day: marking the same day again
   * changes nothing. Only `ptLog` moves, never `cancelled` or `endsOn`, so the server (0014) lets
   * Staff do it.
   */
  markPtSession(membershipId: string, day: DateISO, today: DateISO): Promise<Membership>;
  /** Take back the session marked on `day`. Silent no-op when there is none (a double tap). */
  undoPtSession(membershipId: string, day: DateISO): Promise<Membership>;
}
