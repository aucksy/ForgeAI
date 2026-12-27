/**
 * The gym's records ONLINE (14 Oct 2026; Gym Panel for Jaipur owners, step 1).
 *
 * Same shape as the browser store: the whole gym sits in memory and every screen reads plain
 * arrays. The difference is where a change goes. Each action runs through the SAME code as the
 * browser store (a `LocalCrmData` over a private in-memory copy), so every check it makes — the
 * duplicate mobile, the real date, the receipt number series — is made identically. Then only the
 * rows the action changed are sent, named against the version this copy was built on.
 *
 * Two desks at once: the server takes one push at a time per gym and refuses a push built on an
 * older version (STALE). This copy then pulls what the other desk wrote and does the action again
 * on top of it — so the second desk's receipt gets the NEXT number and a mobile added at desk A is
 * seen as a duplicate at desk B.
 *
 * A reply lost on the way (timeout) after the server already saved: every push carries an id, and
 * the copy sends the SAME push again (same id, same rows) before saying "failed". The server
 * answers a push it already has with the version it got — so a payment is never saved twice. A
 * push still unanswered after that is kept and sent again first, before the next action.
 *
 * Why that alone still made two receipts (admin audit C7-1): the 15-second refresh sends the kept
 * push quietly, and the desk, told "no internet", presses the SAME sheet again. That second press is
 * a new action — a new push id, a new receipt id and number — so the push id cannot see it. Each
 * money sheet now makes one id per press (`requestId`, kept on the record); the shared action code
 * (local.ts) finds a record with that id and hands it back instead of saving a second one.
 *
 * Every read and write goes through one queue, so a poll that was already on its way can never
 * paint older rows over a change this copy just made.
 *
 * Server side: supabase/migrations/0010_signin_and_records.sql (crm_pull, crm_push).
 *
 * Offline front desk (owner #7): step 1 keeps a copy of the gym on this device (savedCopy.ts); step 3
 * (24 Oct 2026) keeps check-ins, new members, member changes, payments and plans sold, made with no
 * internet, in this device's waiting list (outbox.ts), shows them at once and sends them, in order,
 * when the internet is back. Payments made offline get this desk's own receipt series.
 */

import type { Enquiry, Expense, Member, MemberDraft, Membership, Payment, Plan, Visit, WorkoutPlan } from '../types';
import {
  PartialSaveError,
  type CrmData,
  type CrmSnapshot,
  type GymRecord,
  type RecordPaymentInput,
  type SellMembershipInput,
  type SellMembershipResult,
  type ImportTermItem,
  type ImportTermsResult,
  type UndoImportResult,
} from './adapter';
import { authErrorCode, authErrorWords, PLAN_REFUSALS, RECEIPT_REFUSALS, SUSPENDED_WORDS } from '../auth/signin';
import { isOverDueWords, type Role } from '../logic/receiptRules';
import { maxDate, todayISO, type DateISO } from '../logic/dates';
import { LATE_SAVE_WORDS } from '../logic/deskAsk';
import { GYM_FULL_WAITS_WORDS, gymFullWords, isGymFull, paymentWaitsWords } from '../shop/gymFull';
import { LocalCrmData, memoryStore, normalizeMember, SCHEMA_VERSION, settlePriceOnly } from './local';
import { isNetworkFailure, keepForGood, keyId, rowsToRecords, type SavedCopyStore, type SavedGym } from './savedCopy';
import {
  carriesMoneyOrPlan,
  deskClaimOwner,
  deskClaimRecord,
  heldMoneyOf,
  refusedMembersOf,
  isDeskClaim,
  isImportSave,
  isMoneyPush,
  IMPORT_NOT_FINISHED_WORDS,
  isReceiptCancel,
  isRemovedRefusal,
  memberMissingWords,
  moneyMemberId,
  nameOnDevice,
  nextDeskNo,
  overlay,
  replayRecords,
  updateWithRoom,
  R947_FULL_BROWSER,
  stuckIds,
  unconfirmedReceiptIds,
  waitingList,
  waitingSummary,
  type DeskSeries,
  type HeldMoney,
  type RefusedMember,
  type OutboxDoc,
  type OutboxItem,
  type OutboxKind,
  type OutboxNote,
  type OutboxStore,
  type Replay,
  type TakenBy,
  type WaitingRow,
} from './outbox';
import { financialYear, highestOfflineSeq, nextReceiptNo, offlineReceiptNo } from '../logic/receipts';

export type RecordKind =
  | 'gym'
  | 'member'
  | 'plan'
  | 'membership'
  | 'payment'
  | 'visit'
  | 'enquiry'
  | 'expense'
  // 0024 (18 Oct 2026): workout plans from the gym or trainer.
  | 'workout_plan';

/** One row on the wire: `d` is the record, or `x: true` when it was deleted. */
export interface CrmRecord {
  k: RecordKind;
  id: string;
  d: unknown;
  x?: boolean;
}

export interface CloudGymRow {
  gymId: string;
  name: string;
  joinCode: string;
  /** Epoch ms. */
  createdAt: number;
}

export interface PullResult {
  version: number;
  gym: CloudGymRow;
  records: CrmRecord[];
}

export interface CrmCloudApi {
  pull(key: string, since: number): Promise<PullResult>;
  /**
   * Resolves to the new version; rejects with a message containing STALE on a race. The same
   * `pushId` sent again returns the version it already got (0011) — never saved twice.
   */
  push(key: string, base: number, records: CrmRecord[], pushId: string): Promise<number>;
}

/** The gym's own details that live in a record (name, join code and created date are the server's). */
type GymDetails = Pick<GymRecord, 'name' | 'phone' | 'address' | 'gstin' | 'receiptPrefix' | 'upiId' | 'friendRewardDays' | 'joinTrialDays' | 'phoneWhatsApp' | 'quickButtons'>;

/** The keys of the gym record this version reads; every other stored key is kept as it is (`GymRow.kept`). */
const GYM_KEYS: ReadonlySet<string> = new Set(['name', 'phone', 'address', 'gstin', 'receiptPrefix', 'upiId', 'friendRewardDays', 'joinTrialDays', 'phoneWhatsApp', 'quickButtons']);

/**
 * The gym record as pulled. Fresh-eyes review (15 Nov 2026): saving gym details writes the whole record, so a
 * version that did not know a key (an older bundle and the free trial's joinTrialDays) dropped it. `kept` holds every
 * stored key this version does not read, and the next save sends it back unchanged (a merge). A tab still running a
 * bundle from before this fix cannot be fixed by it: it still writes only the keys it knows.
 */
type GymRow = GymDetails & { kept?: Record<string, unknown> };

const COLLECTIONS = [
  ['member', 'members'],
  ['plan', 'plans'],
  ['membership', 'memberships'],
  ['payment', 'payments'],
  ['visit', 'visits'],
  ['enquiry', 'enquiries'],
  ['expense', 'expenses'],
  ['workout_plan', 'workoutPlans'],
] as const;

type ListKey = (typeof COLLECTIONS)[number][1];

/** Rows by kind, then id. */
export type Rows = Record<Exclude<RecordKind, 'gym'>, Map<string, unknown>> & { gym: GymRow | null };

export function emptyRows(): Rows {
  return {
    gym: null,
    member: new Map(),
    plan: new Map(),
    membership: new Map(),
    payment: new Map(),
    visit: new Map(),
    enquiry: new Map(),
    expense: new Map(),
    workout_plan: new Map(),
  };
}

export function isStale(err: unknown): boolean {
  const msg =
    err instanceof Error ? err.message : typeof err === 'object' && err ? String((err as { message?: unknown }).message ?? '') : String(err ?? '');
  return /\bSTALE\b/.test(msg);
}

function isRecordObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** Fold pulled or pushed rows into `rows`. Returns true when anything was in the list. PURE (mutates `rows`). */
export function applyRecords(rows: Rows, records: readonly CrmRecord[]): boolean {
  for (const r of records) {
    if (r.k === 'gym') {
      if (!r.x && isRecordObject(r.d)) {
        const d = r.d;
        const kept = Object.fromEntries(Object.entries(d).filter(([k]) => !GYM_KEYS.has(k)));
        rows.gym = {
          ...(Object.keys(kept).length > 0 ? { kept } : {}),
          name: typeof d.name === 'string' ? d.name : '',
          phone: typeof d.phone === 'string' ? d.phone : null,
          address: typeof d.address === 'string' ? d.address : null,
          gstin: typeof d.gstin === 'string' ? d.gstin : null,
          // #41: a branch's receipt prefix; the server writes it on the record and keeps it (0031).
          receiptPrefix: typeof d.receiptPrefix === 'string' && d.receiptPrefix ? d.receiptPrefix : null,
          // Launch audit 3 Nov 2026: the gym's UPI ID, on the same record (no database change).
          upiId: typeof d.upiId === 'string' && d.upiId ? d.upiId : null,
          // F147: free days per friend who joins (supabase 0056 reads the same key).
          friendRewardDays: typeof d.friendRewardDays === 'number' && Number.isInteger(d.friendRewardDays) && d.friendRewardDays > 0 ? d.friendRewardDays : null,
          // F210: the free trial on the join link (supabase 0088 reads the same key): 1, 3 or 7 days, else off.
          joinTrialDays: d.joinTrialDays === 1 || d.joinTrialDays === 3 || d.joinTrialDays === 7 ? d.joinTrialDays : null,
          // R-950: "This number is on WhatsApp" (supabase 0147 reads the same key): true or false once set, else unset.
          phoneWhatsApp: typeof d.phoneWhatsApp === 'boolean' ? d.phoneWhatsApp : null,
          // R-1211: the gym's quick buttons on Today; an empty list is a choice, so it stays an empty list.
          quickButtons: Array.isArray(d.quickButtons) ? d.quickButtons.filter((x): x is string => typeof x === 'string').slice(0, 12) : null,
        };
      }
      continue;
    }
    const map = rows[r.k];
    if (!map) continue;
    if (r.x) map.delete(r.id);
    else if (isRecordObject(r.d)) map.set(r.id, r.d);
  }
  return records.length > 0;
}

function byTime<T extends { id: string }>(list: T[], at: (t: T) => number): T[] {
  return list.sort((a, b) => at(a) - at(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The whole gym as the screens read it. The server's name and code win over the record's. PURE. */
export function buildSnapshot(rows: Rows, gym: CloudGymRow): CrmSnapshot {
  const list = <T,>(m: Map<string, unknown>) => [...m.values()] as T[];
  return {
    gym: {
      gymId: gym.gymId,
      name: gym.name || rows.gym?.name || 'My Gym',
      joinCode: gym.joinCode,
      phone: rows.gym?.phone ?? null,
      address: rows.gym?.address ?? null,
      gstin: rows.gym?.gstin ?? null,
      receiptPrefix: rows.gym?.receiptPrefix ?? null,
      upiId: rows.gym?.upiId ?? null,
      friendRewardDays: rows.gym?.friendRewardDays ?? null,
      joinTrialDays: rows.gym?.joinTrialDays ?? null,
      phoneWhatsApp: rows.gym?.phoneWhatsApp ?? null,
      quickButtons: rows.gym?.quickButtons ?? null,
      createdAt: gym.createdAt,
    },
    members: byTime(list<Member>(rows.member), (m) => m.createdAt ?? 0).map(normalizeMember),
    plans: byTime(list<Plan>(rows.plan), (p) => p.createdAt ?? 0),
    memberships: byTime(list<Membership>(rows.membership), (m) => m.createdAt ?? 0),
    payments: byTime(list<Payment>(rows.payment), (p) => p.createdAt ?? 0),
    visits: byTime(list<Visit>(rows.visit), (v) => v.checkedInAt ?? 0),
    // Step 3: a desk device's receipt-series claim is kept as an enquiry record; it is not an enquiry.
    enquiries: byTime(list<Enquiry>(rows.enquiry).filter((e) => !isDeskClaim(String(e.id ?? ''))), (e) => e.createdAt ?? 0),
    expenses: byTime(list<Expense>(rows.expense), (e) => e.createdAt ?? 0),
    workoutPlans: byTime(list<WorkoutPlan>(rows.workout_plan), (w) => w.updatedAt ?? 0),
  };
}

function gymDetails(g: GymRecord): GymDetails {
  const out: GymDetails = { name: g.name, phone: g.phone, address: g.address, gstin: g.gstin };
  // Only a branch has one; the first branch's record stays exactly as it always was.
  if (g.receiptPrefix) out.receiptPrefix = g.receiptPrefix;
  // Only once a UPI ID is set, so a gym without one keeps exactly the record it always had.
  if (g.upiId) out.upiId = g.upiId;
  // F147: only once the owner sets free days for a friend who joins; clearing it removes the key.
  if (g.friendRewardDays) out.friendRewardDays = g.friendRewardDays;
  // F210: only once the owner switches a free trial on; switching it off removes the key.
  if (g.joinTrialDays) out.joinTrialDays = g.joinTrialDays;
  // R-950: only once the owner ticks or unticks "This number is on WhatsApp"; false is kept (it overrides the page's).
  if (typeof g.phoneWhatsApp === 'boolean') out.phoneWhatsApp = g.phoneWhatsApp;
  // R-1211: only once the owner picks for the gym; an empty list is kept (no buttons, on purpose).
  if (Array.isArray(g.quickButtons)) out.quickButtons = g.quickButtons;
  return out;
}

/**
 * The rows that differ between two copies of the gym: changed or new, and deleted. `keptGymKeys`: the stored gym
 * record's keys this version does not read (GymRow.kept), sent back with a changed gym record so none is lost. PURE.
 */
export function diffSnapshots(before: CrmSnapshot, after: CrmSnapshot, keptGymKeys?: Record<string, unknown>): CrmRecord[] {
  const out: CrmRecord[] = [];
  const a = gymDetails(before.gym);
  const b = gymDetails(after.gym);
  if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ k: 'gym', id: 'gym', d: keptGymKeys ? { ...keptGymKeys, ...b } : b });

  for (const [kind, key] of COLLECTIONS) {
    const old = new Map<string, string>();
    for (const row of before[key as ListKey] as readonly { id: string }[]) old.set(row.id, JSON.stringify(row));
    const seen = new Set<string>();
    for (const row of after[key as ListKey] as readonly { id: string }[]) {
      seen.add(row.id);
      if (old.get(row.id) !== JSON.stringify(row)) out.push({ k: kind, id: row.id, d: row });
    }
    for (const id of old.keys()) if (!seen.has(id)) out.push({ k: kind, id, d: null, x: true });
  }
  return out;
}

/**
 * Every row of a gym, ready to upload (moving a browser's records online). PURE.
 * A browser gym saved before enquiries, expenses or workout plans existed has no such lists at all: a missing
 * list is an empty one, never a crash half-way through putting the gym online.
 */
export function allRecords(snap: CrmSnapshot, gymId: string): CrmRecord[] {
  const out: CrmRecord[] = [{ k: 'gym', id: 'gym', d: gymDetails(snap.gym) }];
  for (const [kind, key] of COLLECTIONS) {
    for (const row of (snap[key as ListKey] ?? []) as readonly { id: string }[]) {
      out.push({ k: kind, id: row.id, d: { ...row, gymId } });
    }
  }
  return out;
}

export const UPLOAD_CHUNK = 400;

/** `createMembers`: up to this many new members go in one push (the server's cap is 1000 rows). */
export const BULK_ONE_PUSH = 900;
/** `importTerms`: this many imported terms per push. */
export const IMPORT_TERMS_BATCH = 300;
/** `createMembers` over BULK_ONE_PUSH: this many members per push. */
export const BULK_BATCH = 500;

/**
 * Send a whole browser gym to the cloud gym `key` opens, in chunks. Safe to run again after a
 * failure part-way: rows are written by id, so a second run only overwrites with the same rows.
 */
export async function uploadSnapshot(api: CrmCloudApi, key: string, snap: CrmSnapshot, gymId: string): Promise<void> {
  const records = allRecords(snap, gymId);
  let version = (await api.pull(key, Number.MAX_SAFE_INTEGER)).version;
  for (let i = 0; i < records.length; i += UPLOAD_CHUNK) {
    const chunk = records.slice(i, i + UPLOAD_CHUNK);
    try {
      version = await api.push(key, version, chunk, newPushId());
    } catch (e) {
      if (!isStale(e)) throw e;
      // Someone else wrote meanwhile (a second device already signed in): take their version, resend.
      version = (await api.pull(key, Number.MAX_SAFE_INTEGER)).version;
      version = await api.push(key, version, chunk, newPushId());
    }
  }
}

export interface CloudCrmOptions {
  /** R-1316: money and members on a full device push the offline copy out (default the switch R947_FULL_BROWSER). */
  fullBrowserSafe?: boolean;
  now?: () => number;
  /** The key no longer opens the gym (signed out elsewhere, or removed by the owner). */
  onSignedOut?: () => void;
  /** Injected so tests do not sleep. */
  wait?: (ms: number) => Promise<void>;
  /** UAT F-02: who is signed in (the desk's 31-day limit on receipt dates). Default owner. */
  role?: Role;
  /** India's day; injected so tests are fixed in time. */
  today?: () => DateISO;
  /**
   * Offline front desk, step 1 (owner #7, R-55): where this device keeps a copy of the gym
   * (savedCopy.ts). Without one the panel behaves as before: no internet at start, no panel.
   */
  saved?: SavedCopyStore;
  /**
   * Step 3: where this device keeps what it did with no internet until it is sent (outbox.ts). Without
   * one nothing can be done offline (each save says it waits for the internet).
   */
  outbox?: OutboxStore;
  /**
   * Step 3 (review SHOULD 6): the person signed in on this device (null: an old owner key). Money
   * kept for later remembers who took it, and only that person, or an owner, sends it.
   */
  person?: { staffId: string; name: string; role: Role } | null;
}

/** Saving something that cannot wait offline (everything but check-ins, payments, plans sold and members). */
export const OFFLINE_SAVE_WORDS =
  "No internet, so this can't be saved now. Check-ins, payments and new members still work. Try this again when the internet is back.";

/** Step 3: a device that never had its receipt series (it was never online since this update). */
export const NO_DESK_SERIES_WORDS =
  "Connect this device to the internet once so it can take payments offline. Until then, take this payment when the internet is back.";

/** Step 3: a payment for this member is not confirmed by the server yet (the same sheet, or an earlier one). */
export const STILL_SENDING_WORDS =
  "A payment for this member is still being sent. When the internet is back, check the member's page before you take money again.";

/**
 * Review MUST 1: an online payment or sale got no answer. It may already be on the server, so it is
 * kept on this device and sent again with the same push id (never saved twice), and shows on the
 * member's page as waiting. Taking the money again would make two receipts.
 */
export const STUCK_WORDS =
  "The internet dropped while saving, so it may not have gone through yet. It is kept on this device and sent when the internet is back. Don't take this payment again: it shows on the member's page.";

/** The same for the cancel of a receipt (R-1261): no money was taken, so there is nothing to say about taking it again. */
export const STUCK_CANCEL_WORDS =
  'The internet dropped while saving, so this receipt may not be cancelled yet. Your cancel is kept on this device and sent when the internet is back.';

/** Step 3: IndexedDB refused to keep it (a full or blocked browser). Nothing was taken. */
export const NOT_KEPT_WORDS =
  "Nothing was saved: this device is out of space. Free up space, or try again when the internet is back.";

/** The same for Undo of a check-in that waits on this device. */
export const NOT_REMOVED_WORDS = 'This check-in was not removed: this device is out of space. Free up space and try again.'; // member-words

/** Review nit: the server says the date is later than its today (this device's clock is ahead). */
export const CLOCK_AHEAD_WORDS =
  "Not sent yet: its date is later than today on the internet, so this device's clock may be wrong. It goes by itself when that day comes, or an owner can send it with today's date.";

/** Review SHOULD 6: money another person took waits for them (or an owner) to send it. */
export function waitForTakerWords(name: string): string {
  return `Waiting for ${name} or an owner to sign in on this device and send it, so the receipt shows who took the money.`;
}

/** R-1261: the same for the cancel of a receipt: only an owner cancels, so only an owner's sign-in can send it. */
export function cancelWaitsWords(name: string): string {
  return `A cancelled receipt is not sent yet. Waiting for ${name} or another owner to sign in on this device.`;
}

/** R-1261: the desk takes the right payment while the cancel of the wrong one still waits here: the internet copy still says "paid". */
export function payAfterCancelWords(owner: string | null): string {
  const first = 'This payment cannot be saved yet, because a cancelled receipt of this member is not sent yet.';
  return owner ? `${first} Ask ${owner} or another owner to sign in on this device first.` : `${first} Wait a minute, then try again.`;
}

const waitWords = (item: OutboxItem): string =>
  isReceiptCancel(item) ? cancelWaitsWords(item.takenBy?.name ?? 'the owner') : waitForTakerWords(item.takenBy?.name ?? 'the person who took it');

/** What the offline bar says: since when, how old the copy on screen is, how much is waiting. */
export interface OfflineState {
  since: number;
  savedAt: number;
  /** Items made offline, not yet on the server. */
  queued: number;
}

/** Step 3: one refused item, as the banner shows it. */
export interface HeldItem {
  id: string;
  kind: OutboxKind;
  memberId: string;
  words: string;
  /** It carries a receipt: the owner may save it as a cancelled receipt (the series stays unbroken). */
  hasReceipt: boolean;
  /** This member's later items wait with it (a refused new member's plan and payment). */
  withIt: number;
  /** R-1183: the member's name (from the item itself for a refused new member). */
  memberName: string;
  /** A refused new member only: the money and the plan that wait with them, and go when they are removed. */
  moneyWithIt: { amountP: number; at: number; n: number } | null;
  planWithIt: boolean;
  /** Its member is not on the gym's list: it can never be sent, so no "Save as cancelled receipt". */
  memberMissing: boolean;
  /** R-1363: the member has a page here, so the bar can open it. */
  onList: boolean;
}

/** R-1363: why the server takes nothing at all now: MettleUp paused the gym, or the gym's MettleUp plan ran out. */
export type DeskBlocked = 'paused' | 'plan' | 'waits' | null;

/** Step 3: everything the banner and the screens need about this desk's waiting list. */
export interface DeskState {
  offline: boolean;
  /** When the server stopped answering (null: it answers). */
  since: number | null;
  /** When the copy on screen was last brought up to date by the server. */
  savedAt: number;
  /** Items not yet on the server, the refused ones included. */
  waiting: number;
  /** R-1183: how many of them are not saved (refused, or behind a refused new member): they wait for the owner. */
  stuck: number;
  /** R-1183: the money and plans among those, for the lines beside the member. */
  heldMoney: HeldMoney[];
  /** R-1183 (D7): the refused new members here, for the warning when the same mobile is added again. */
  refusedMembers: RefusedMember[];
  /** R-1183 (D8): how many things left this list without being sent (removed or cleared, in any window of the panel). */
  takenOff: number;
  /** Refused by the server: kept on this device, with plain words (never in the totals). */
  held: HeldItem[];
  /** Not refused, not sent yet, with the reason (tried again on every look). */
  waits: { id: string; memberId: string; words: string; clockAhead: boolean; noSpace?: boolean }[];
  /** One-line notes from sending (a duplicate mobile, another device's change). */
  notes: OutboxNote[];
  /** Ids of the records still waiting (members, plans, receipts, check-ins). */
  waitingIds: string[];
  /** Receipts from an online save that got no answer: the number is sure only once sent. */
  unconfirmedIds: string[];
  payments: number;
  paidP: number;
  /** This device has its own receipt series, so it can take payments offline. */
  canPayOffline: boolean;
  /** Everything waiting on this device, oldest first ("See the list" on the bar). */
  list: WaitingRow[];
  /** R-1363: what was not refused cannot be sent now, for this reason. Null: it is on its way, or nothing waits. */
  blocked: DeskBlocked;
}

/** A refusal is final: kept as "pending" it would be sent again before every later action. */
// SUSPENDED (#51): MettleUp paused the gym; sending the same save again cannot help.
// Billing step 1 (0062): a plan refusal stays until the owner pays; resending cannot help either.
// R-915 G2 A2: MEMBER_REMOVED (0132): the person was removed completely on a test gym; sending again cannot help.
// GYM_FULL: the gym's space is full; the same save sent again at once gets the same answer.
const FINAL_REFUSAL = new RegExp(`(^|[^A-Z_])(GYM_FULL|BAD_KEY|INVALID|OWNER_ONLY|SUSPENDED|MEMBER_REMOVED|${RECEIPT_REFUSALS.join('|')}|${PLAN_REFUSALS.join('|')})($|[^A-Z_])`);

const MAX_TRIES = 4;

/** An item that found the gym's space full is asked again after this long, not before every save of the desk. */
export const GYM_FULL_WAIT_MS = 5 * 60_000;
/** After this many such answers in one go the rest of the list waits too, without asking: a long list never holds up the desk. */
export const GYM_FULL_ANSWERS = 3;

/** Review nit: a refused member or change (personal data) is kept at most this long on the device. */
export const HELD_PERSONAL_DAYS = 30;

/** Waits before sending the same push again after a failure (ms). */
export const RESEND_WAITS = [1500, 4000];

/** A random UUID (the server's push id column is a uuid), also on a plain-http desk PC. */
export function newPushId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const h = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < 36; i += 1) {
    if (i === 8 || i === 13 || i === 18 || i === 23) out += '-';
    else if (i === 14) out += '4';
    else if (i === 19) out += h[8 + Math.floor(Math.random() * 4)];
    else out += h[Math.floor(Math.random() * 16)];
  }
  return out;
}

interface PendingPush {
  base: number;
  changes: CrmRecord[];
  pushId: string;
}

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : typeof e === 'object' && e ? String((e as { message?: unknown }).message ?? '') : String(e ?? '');
}

/** SUSPENDED (#51), as the server raised it or after plainError turned it into words. */
function isSuspended(e: unknown): boolean {
  return authErrorCode(e) === 'SUSPENDED' || (e instanceof Error && e.message === SUSPENDED_WORDS);
}

/** A server or network failure in words for the owner (never a raw database message). */
function plainError(e: unknown): Error {
  return new Error(authErrorWords(e));
}

/** Step 3: why the server refused something made offline, in words for the desk (it stays kept). */
export function heldWords(e: unknown): string {
  const code = authErrorCode(e);
  if (code === 'OVER_DUE') {
    return 'Not sent: it is more than this member owes now (another device took money for the same plan). It is kept on this device. Ask the owner to check this member.';
  }
  if (code === 'TOO_OLD') {
    return 'Not sent: the payment is more than 31 days old, and the front desk can’t send those. It is kept on this device. Ask the owner to sign in here to send it.';
  }
  return `Not sent: ${authErrorWords(e)} It is kept on this device.`;
}

/** R-1363: the same line when the owner reads it (after they signed in on the device of the desk): never "ask the owner". */
export function heldWordsForOwner(words: string): string {
  if (words === heldWords(new Error('TOO_OLD'))) {
    return 'Not sent: the payment is more than 31 days old, and only the owner can send those. It is kept on this device. Tap “Try sending again” to send it.';
  }
  return words.replace(' Ask the owner to check this member.', ' Open their page and check what they still owe.');
}

/** No internet (the browser's own failure, or a pull that said so). */
function isOffline(e: unknown): boolean {
  return (e as { offline?: boolean } | null)?.offline === true || isNetworkFailure(e);
}

/** Step 3: someone else kept saving while an item was sent; it waits for the next try (never refused). */
class BusyError extends Error {}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/** Money records with the taker left for the server to keep as written (an owner sends another's). */
function asWrittenBy(records: CrmRecord[], takenBy: TakenBy): CrmRecord[] {
  return records.map((r) => {
    // R-1261: the cancel of a receipt: who took that money does not change.
    if (r.k === 'payment' && (r.d as Payment | null)?.voided) return r;
    if (r.k === 'payment' && r.d && typeof r.d === 'object') return { ...r, d: { ...(r.d as object), collectedBy: null, collectedByName: takenBy.name } };
    if (r.k === 'membership' && r.d && typeof r.d === 'object') return { ...r, d: { ...(r.d as object), soldBy: null, soldByName: takenBy.name } };
    return r;
  });
}

const DAY_MS = 86_400_000;

export class CloudCrmData implements CrmData {
  private rows: Rows = emptyRows();
  private gym: CloudGymRow | null = null;
  private version = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly now: () => number;
  /** A push that never got an answer: sent again (same id) before anything else. */
  private pending: PendingPush | null = null;
  private readonly wait: (ms: number) => Promise<void>;
  /** R-55: set while the server cannot be reached (the screens show the kept copy). */
  private offlineSince: number | null = null;
  /** When the copy on screen was last brought up to date by the server. */
  private savedAt = 0;
  /** Step 3: this device's waiting list for this gym (a mirror of the outbox document). */
  private items: OutboxItem[] = [];
  private notes: OutboxNote[] = [];
  private desk: DeskSeries | null = null;
  /** Review SHOULD 4: a series claimed while the outbox could not be written is kept here. */
  private memDesk: DeskSeries | null = null;
  /** Review SHOULD 4: the outbox could be read last time (no claims while it can't). */
  private outboxReadable = true;
  private seqSeen: Record<string, number> = {};
  /** R-1183 (D6): what was not saved when the screens were last drawn (stuckKey). */
  private drawnStuck = '';
  /** R-1183 (D8): things that left the list and are not on the server, and what this window itself sent. */
  private takenOff = 0;
  private readonly sentHere = new Set<string>();
  /** Waiting items that found the gym's space full, and when (this window only). */
  private readonly fullAt = new Map<string, number>();
  /** R-1316: the offline copy was removed to make room for what waits (this window only). */
  private copyGone = false;
  private askedToKeep = false;
  /** Whose items were asked and found no space (a member, or an item without one), the last one asked at the end. */
  private readonly fullTried = new Set<string>();
  /** R-1363: the reason that stopped the last sending for everything, and the one that the screen shows. */
  private blockedBy: DeskBlocked = null;
  private drawnBlocked: DeskBlocked = null;

  constructor(
    private readonly key: string,
    private readonly api: CrmCloudApi,
    private readonly opts: CloudCrmOptions = {},
  ) {
    this.now = opts.now ?? (() => Date.now());
    this.wait = opts.wait ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  /** One thing at a time: reads and writes never overlap. */
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn, fn);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private signedOutCheck(e: unknown): void {
    if (/\bBAD_KEY\b/.test(messageOf(e))) {
      // The key no longer opens the gym: the copy on this device goes too. The waiting list does NOT
      // (it is filed by gym, outbox.ts): the next sign-in to this gym here sends it.
      this.opts.saved?.clear().catch((err: unknown) => console.warn('[offline copy] not cleared', err));
      this.opts.onSignedOut?.();
    }
  }

  /** R-55: offline (with when the copy on screen is from), or null when the server answers. */
  offlineState(): OfflineState | null {
    return this.offlineSince === null ? null : { since: this.offlineSince, savedAt: this.savedAt, queued: this.items.length };
  }

  /** Step 3: the whole picture for the banner and the "Waiting to send" marks. */
  deskState(): DeskState {
    const s = waitingSummary(this.items);
    const stuck = stuckIds(this.items);
    const onScreen = stuck.size > 0 && this.gym ? new Map(this.current().members.map((m) => [m.id, m.fullName])) : new Map<string, string>();
    const heldMoney = heldMoneyOf(this.items, (id) => onScreen.get(id));
    const owner = (this.opts.person?.role ?? this.opts.role) === 'owner';
    return {
      offline: this.offlineSince !== null,
      since: this.offlineSince,
      savedAt: this.savedAt,
      waiting: s.waiting,
      stuck: s.held,
      heldMoney,
      refusedMembers: refusedMembersOf(this.items),
      takenOff: this.takenOff,
      held: this.items
        .filter((i) => i.held)
        .map((i) => {
          const memberName = nameOnDevice(this.items, i.memberId) ?? onScreen.get(i.memberId) ?? 'A member';
          const behind = i.kind === 'member' ? heldMoney.filter((h) => h.memberId === i.memberId) : [];
          const paid = behind.filter((h) => h.amountP > 0);
          return {
            id: i.id,
            kind: i.kind,
            memberId: i.memberId,
            words: i.memberMissing ? memberMissingWords(i, memberName, owner) : owner ? heldWordsForOwner(i.held ?? '') : (i.held ?? ''),
            hasReceipt: i.records.some((r) => r.k === 'payment'),
            withIt: i.kind === 'member' ? this.items.filter((x) => !x.held && x.memberId === i.memberId).length : 0,
            memberName,
            moneyWithIt: paid.length > 0 ? { amountP: paid.reduce((sum, h) => sum + h.amountP, 0), at: paid[0].at, n: paid.length } : null,
            planWithIt: behind.some((h) => h.plan),
            memberMissing: i.memberMissing === true,
            onList: onScreen.has(i.memberId),
          };
        }),
      waits: this.items
        .filter((i) => !stuck.has(i.id) && i.waitReason)
        .map((i) => ({ id: i.id, memberId: i.memberId, words: i.waitReason ?? '', clockAhead: i.waitReason === CLOCK_AHEAD_WORDS, noSpace: i.waitReason === GYM_FULL_WAITS_WORDS })),
      notes: [...this.notes],
      waitingIds: [...s.ids],
      unconfirmedIds: [...unconfirmedReceiptIds(this.items)],
      payments: s.payments,
      paidP: s.paidP,
      canPayOffline: this.desk !== null && Boolean(this.opts.outbox),
      list: waitingList(this.items),
      // 'waits': each thing has its own line with a reason (it waits for the person who took it, or for space).
      blocked:
        s.waiting <= s.held ? null : (this.blockedBy ?? (this.offlineSince === null && this.items.every((i) => stuck.has(i.id) || i.waitReason) ? 'waits' : null)),
    };
  }

  /** Step 3: anything made on this device that is not on the server yet. */
  hasUnsent(): boolean {
    return this.items.length > 0;
  }

  /** R-55: keep the gym as it is now on this device (never waited for; a failure is logged). */
  private keep(): void {
    void this.keepCopy();
  }

  /**
   * R-1316: while the copy is gone for the sake of what waits, it stays away until that is sent, or it would take the
   * room that the waiting list needs. `putBack`: nothing was kept, so it comes back at once.
   */
  private async keepCopy(putBack = false): Promise<void> {
    const saved = this.opts.saved;
    // What can still be sent needs the room. What was refused for good ("not saved") does not hold the copy back.
    if (!saved || !this.gym || (this.copyGone && !putBack && this.items.length > stuckIds(this.items).size)) return;
    // Step 3: what is waiting is kept in the outbox, not in this copy (the copy goes on sign-out).
    const copy: SavedGym = { v: 1, savedAt: this.savedAt, version: this.version, gym: this.gym, records: rowsToRecords(this.rows) };
    try {
      await saved.save(keyId(this.key), copy);
      this.copyGone = false;
    } catch (err) {
      console.warn('[offline copy] not saved', err);
    }
  }

  private async readKept(): Promise<SavedGym | null> {
    const copy = await this.opts.saved?.load(keyId(this.key)).catch((err: unknown) => {
      console.warn('[offline copy] could not be read', err);
      return null;
    });
    return copy ?? null;
  }

  /** R-55: no internet at start: open the copy kept on this device, if there is one. */
  private openFrom(copy: SavedGym | null): boolean {
    if (!copy) return false;
    this.rows = emptyRows();
    applyRecords(this.rows, copy.records);
    this.gym = copy.gym;
    this.version = copy.version;
    this.savedAt = copy.savedAt;
    this.offlineSince = this.now();
    return true;
  }

  // ---------------------------------------------------------------- step 3: the waiting list

  private gymIdForOutbox(): string | null {
    return this.gym?.gymId || null;
  }

  /** The server's rows here hold everything this item made. A change to details cannot be told apart: not known. */
  private onServer(item: OutboxItem): boolean {
    if (item.kind === 'memberEdit') return false;
    const rows = this.rows as unknown as Record<string, unknown>;
    return item.records.every((r) => {
      const list = rows[r.k];
      return list instanceof Map && list.has(r.id);
    });
  }

  private applyDoc(doc: OutboxDoc): void {
    // R-1183 (D8): another window of the panel shares this list. What it removed was not sent.
    const kept = new Set(doc.items.map((i) => i.id));
    this.takenOff += this.items.filter((i) => !kept.has(i.id) && !this.sentHere.has(i.id) && !this.onServer(i)).length;
    this.items = doc.items;
    this.notes = doc.notes;
    this.desk = doc.desk ?? this.memDesk;
    this.seqSeen = doc.seq;
  }

  /** Read the waiting list again (another tab on this desk may have added to it). */
  private async reloadOutbox(): Promise<void> {
    const store = this.opts.outbox;
    const g = this.gymIdForOutbox();
    if (!store || !g) return;
    try {
      this.applyDoc(await store.load(g));
      this.outboxReadable = true;
    } catch (e) {
      this.outboxReadable = false;
      console.warn('[offline desk] waiting list not read', e);
    }
  }

  /** R-1316: put a new item on the waiting list. On a full device the offline copy gives way, but not for a check-in. */
  private async addToOutbox(
    store: OutboxStore,
    g: string,
    kind: OutboxKind,
    change: (doc: OutboxDoc) => OutboxDoc | null,
  ): Promise<{ doc: OutboxDoc; changed: boolean }> {
    const saved = this.opts.saved;
    const res =
      saved && kind !== 'checkIn' && (this.opts.fullBrowserSafe ?? R947_FULL_BROWSER)
        ? await updateWithRoom(store, g, change, {
            make: async () => {
              await saved.clear();
              this.copyGone = true;
            },
            // Tried one time here, so the desk hears at once that nothing was kept; then at each look (pullNow).
            putBack: () => this.keepCopy(true),
            pause: this.wait,
          })
        : await store.update(g, change);
    if (res.changed && !this.askedToKeep) {
      this.askedToKeep = true;
      void keepForGood();
    }
    return res;
  }

  /** Change the waiting list; false when the device could not write it (it is logged). */
  private async changeOutbox(change: (doc: OutboxDoc) => OutboxDoc | null, adds?: OutboxKind): Promise<boolean> {
    const store = this.opts.outbox;
    const g = this.gymIdForOutbox();
    if (!store || !g) return false;
    try {
      this.applyDoc((await (adds ? this.addToOutbox(store, g, adds, change) : store.update(g, change))).doc);
      return true;
    } catch (e) {
      // The item stays on the list: sent again later, which never saves twice (outbox.ts).
      console.warn('[offline desk] waiting list not saved', e);
      return false;
    }
  }

  /** Step 2 kept check-ins inside the saved copy; they move to the waiting list once. */
  private async takeOldCheckIns(copy: SavedGym | null): Promise<boolean> {
    const old = copy?.queued ?? [];
    if (!this.opts.outbox || !copy || old.length === 0 || copy.gym.gymId !== this.gymIdForOutbox()) return false;
    const moved: OutboxItem[] = old.map((q) => ({
      id: newPushId(),
      kind: 'checkIn',
      at: q.at,
      memberId: q.memberId,
      records: [{ k: 'visit', id: q.visit.id, d: q.visit }],
    }));
    await this.changeOutbox((doc) => {
      const have = new Set(doc.items.flatMap((i) => i.records.map((r) => r.id)));
      const add = moved.filter((i) => !have.has(i.records[0].id));
      return add.length > 0 ? { ...doc, items: [...doc.items, ...add] } : null;
    });
    return true;
  }

  private async quietly(what: string, fn: () => Promise<unknown>): Promise<void> {
    try {
      await fn();
    } catch (e) {
      console.warn(`[offline desk] ${what}`, e);
    }
  }

  /** Money waits for the person who took it, or an owner (review SHOULD 6). The records to send, or null. */
  private recordsForSender(item: OutboxItem, records: CrmRecord[]): CrmRecord[] | null {
    const by = item.takenBy;
    const me = this.opts.person;
    if (!by || !me || by.staffId === me.staffId) return records;
    // The server always puts the SENDER's name on a new receipt from the front desk (0019), so only
    // an owner may send it, written as the taker's (an owner's save keeps a receipt as written).
    return me.role === 'owner' ? asWrittenBy(records, by) : null;
  }

  /**
   * Send one waiting item against the server's rows as they are now (outbox.ts, replayRecords). The
   * item's id is the push id, so a reply lost on the way is answered with the version it got (0011).
   */
  private async sendItem(item: OutboxItem): Promise<Replay> {
    let triedAsIs = false;
    for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
      // A push that got no answer goes first exactly as it was: the server answers its id with the
      // version it got if it has it; STALE proves it never landed (then it is sent like an offline sale).
      if (item.kind === 'push' && item.base !== undefined && !triedAsIs) {
        triedAsIs = true;
        const rs = this.recordsForSender(item, item.records);
        if (!rs) return { records: [], wait: waitWords(item) };
        try {
          await this.api.push(this.key, item.base, rs, item.id);
          await this.pullNow();
          return { records: rs };
        } catch (e) {
          if (!isStale(e)) throw e;
        }
      }
      const r = replayRecords(item, this.current(false), {
        renumber: (p, server) => nextReceiptNo(server.payments, p.paidOn, server.gym.receiptPrefix),
      });
      if (r.drop || r.hold || r.records.length === 0) return r;
      const rs = this.recordsForSender(item, r.records);
      if (!rs) return { records: [], wait: waitWords(item) };
      const base = this.version;
      try {
        const v = await this.api.push(this.key, base, rs, item.id);
        if (v === base + 1) {
          this.version = v;
          this.adopt(rs);
        } else {
          // Saved before (the same push id came back with its old version): read what is there.
          await this.pullNow();
        }
        return { ...r, records: rs };
      } catch (e) {
        if (isStale(e)) {
          await this.pullNow();
          continue;
        }
        throw e;
      }
    }
    throw new BusyError('busy');
  }

  /** R-1183 (D6): what is not saved right now, as one string. */
  private stuckKey(): string {
    return [...stuckIds(this.items)].sort().join(' ');
  }

  /** True once after something became, or stopped being, "not saved": the totals on the screen must follow. */
  private stuckChanged(): boolean {
    const now = this.stuckKey();
    const changed = now !== this.drawnStuck;
    this.drawnStuck = now;
    return changed;
  }

  /** R-1363: true once after the reason why nothing can be sent came, changed or went: the bar must follow. */
  private blockedChanged(): boolean {
    const changed = this.blockedBy !== this.drawnBlocked;
    this.drawnBlocked = this.blockedBy;
    return changed;
  }

  /** R-1183 (D5): the member of a plan sold here is on the server's list, or still waits here to be sent. */
  private memberKnown(memberId: string): boolean {
    return this.current(false).members.some((m) => m.id === memberId) || this.items.some((i) => i.kind === 'member' && i.memberId === memberId);
  }

  /**
   * Step 3: send what this desk did offline, oldest first, each once. No internet again, a busy or
   * unknown failure (503, a login page on the wifi): stop, keep the rest for the next look. Refused by
   * the server with one of its final codes: kept, with the reason in the banner (money is never
   * dropped). A refused new member holds back that member's later items. The gym's space is full: the item waits with the
   * reason, that member's later items wait behind it, and the other members' items go. True when anything was sent.
   * `opening` and `again` send the refused ones once more; `opening` never asks for what waits for space (the next look
   * does), so the panel opens at once; `again` and `now` (a person tapped) ask for it at once. `member`: new money for
   * this member stands behind what waits for them, so theirs is asked for at once too.
   */
  private async flushOutbox(how: 'look' | 'now' | 'opening' | 'again' = 'look', member?: string): Promise<boolean> {
    const includeHeld = how === 'opening' || how === 'again';
    if (!this.opts.outbox || !this.gymIdForOutbox()) return false;
    this.blockedBy = null;
    await this.reloadOutbox();
    await this.forgetOldHeld();
    let sent = false;
    const heldMembers = new Set(this.items.filter((i) => i.held && i.kind === 'member').map((i) => i.memberId));
    // What waits for space (written to the list in one go, after the loop), and the members it is for.
    const full = new Set<string>();
    const fullMembers = new Set<string>();
    let fullAnswers = 0;
    let stopped = false;
    const waitsForSpace = (i: OutboxItem) => {
      full.add(i.id);
      if (i.memberId) fullMembers.add(i.memberId);
    };
    for (const item of this.inTurn()) {
      if (this.offlineSince !== null) break;
      if (item.held && !includeHeld) continue;
      // Review nit: a refused new member's plan and payment wait with it (never sent for nobody).
      if (!item.held && item.kind !== 'member' && heldMembers.has(item.memberId)) continue;
      // Space full: a later item of the same member can build on the one that waits, so it waits too.
      if (
        (!item.held && fullMembers.has(item.memberId)) ||
        (fullAnswers >= GYM_FULL_ANSWERS && !(member && item.memberId === member)) ||
        (how === 'opening' && item.waitReason === GYM_FULL_WAITS_WORDS) ||
        ((how === 'look' || how === 'opening') && !(member && item.memberId === member) && this.askedJustNow(item.id))
      ) {
        if (fullAnswers >= GYM_FULL_ANSWERS) this.fullAt.set(item.id, this.now());
        waitsForSpace(item);
        continue;
      }
      let r: Replay;
      try {
        // R-1183 (D5): a plan for a person who is not on the list is never sent. This copy can be old: read once more first.
        if (item.kind === 'sale' && !this.memberKnown(item.memberId)) {
          await this.pullNow();
          await this.reloadOutbox();
          if (!this.memberKnown(item.memberId)) {
            console.warn('[offline desk] its member is not on the list; kept on this device', item.kind, item.id);
            const name = nameOnDevice(this.items, item.memberId) ?? 'A member';
            await this.markItem(item.id, { held: memberMissingWords(item, name, false), heldAt: this.now(), waitReason: null, memberMissing: true });
            continue;
          }
        }
        if (item.memberMissing) {
          // Their member is on the list now: an ordinary waiting sale again, whatever the server says next.
          await this.markItem(item.id, { held: null, memberMissing: false });
        }
        r = await this.sendItem(item);
      } catch (e) {
        if (isOffline(e)) {
          if (this.offlineSince === null) this.offlineSince = this.now();
          break;
        }
        this.signedOutCheck(e);
        if (authErrorCode(e) === 'BAD_DATE') {
          // The desk's clock was ahead: not refused, it goes when that day comes (or an owner sends it today).
          await this.markItem(item.id, { waitReason: CLOCK_AHEAD_WORDS });
          continue;
        }
        const msg = messageOf(e);
        // R-915 G2 A2: its person was removed completely ("Remove test member", 0132). It can never be sent and must
        // never bring them back: taken off this device's list (logged), not held for ever.
        if (isRemovedRefusal(msg)) {
          console.warn('[offline desk] its member was removed completely; taken off the list', item.kind, item.id);
          await this.changeOutbox((doc) => ({ ...doc, items: doc.items.filter((i) => i.id !== item.id) }));
          sent = true;
          continue;
        }
        // Before the plan codes: PLAN_BASIC stands beside it for older panels, and would stop the loop.
        if (isGymFull(msg)) {
          console.warn('[offline desk] no space left for this gym; kept to send later', item.kind, item.id);
          fullAnswers += 1;
          this.fullAt.set(item.id, this.now());
          this.fullTried.delete(item.memberId || item.id);
          this.fullTried.add(item.memberId || item.id);
          waitsForSpace(item);
          continue;
        }
        // Billing step 1 (0062): the plan ran out (basic mode, read-only): kept, sent once the owner pays.
        if (e instanceof BusyError || isSuspended(e) || /\bBAD_KEY\b/.test(msg) || /\bPLAN_(READ_ONLY|BASIC|NO_NEW_MEMBERS)\b/.test(msg) || !FINAL_REFUSAL.test(msg)) {
          // #51 paused, signed out, busy, or not a refusal at all (503, 429, a wifi login page):
          // it really happened; it waits for the next look.
          console.warn('[offline desk] not sent now; kept to send later', item.kind, item.id, e);
          // R-1363: these two last for days, so the bar says them; a busy or broken server is "Sending".
          if (isSuspended(e)) this.blockedBy = 'paused';
          else if (/\bPLAN_(READ_ONLY|BASIC|NO_NEW_MEMBERS)\b/.test(msg)) this.blockedBy = 'plan';
          stopped = true;
          break;
        }
        console.warn('[offline desk] refused when sent; kept on this device', item.kind, item.id, e);
        await this.markItem(item.id, { held: heldWords(e), heldAt: this.now(), waitReason: null, memberMissing: false });
        if (item.kind === 'member') heldMembers.add(item.memberId);
        continue;
      }
      if (r.wait) {
        await this.markItem(item.id, { waitReason: r.wait });
        continue;
      }
      if (r.hold) {
        console.warn('[offline desk] cannot be sent yet; kept on this device', item.kind, item.id, r.hold);
        await this.markItem(item.id, { held: `Not sent: ${r.hold} It is kept on this device. Ask the owner to check this member.`, heldAt: this.now(), waitReason: null, memberMissing: false });
        continue;
      }
      if (r.drop) console.warn('[offline desk] could not be sent; taken off the list', item.kind, item.id, r.drop);
      else if (r.note !== IMPORT_NOT_FINISHED_WORDS) this.sentHere.add(item.id); // else the bar says "All sent" beside it
      const note: OutboxNote | null = r.note ? { id: newPushId(), at: this.now(), memberId: item.memberId, text: r.note } : null;
      await this.changeOutbox((doc) => ({
        ...doc,
        items: doc.items.filter((i) => i.id !== item.id),
        notes: note ? [...doc.notes, note].slice(-20) : doc.notes,
      }));
      sent = true;
    }
    await this.markFull(full, stopped);
    return sent;
  }

  /**
   * The waiting list in the order it is asked: oldest first, but those who found no space come after the others, and the
   * one asked last comes last, so three big items never stand in front of small ones that fit. The order for one member
   * never changes, also not for what was refused (`held`).
   */
  private inTurn(): OutboxItem[] {
    const asked = [...this.fullTried];
    const turn = (i: OutboxItem) => asked.indexOf(i.memberId || i.id);
    return [...this.items].sort((a, b) => turn(a) - turn(b));
  }

  /** This item found the gym's space full a moment ago. A clock that was set back since then: ask now. */
  private askedJustNow(id: string): boolean {
    const at = this.fullAt.get(id);
    if (at === undefined) return false;
    const since = this.now() - at;
    return since >= 0 && since < GYM_FULL_WAIT_MS;
  }

  /**
   * The gym's space is full: say why these items wait. One that was refused before keeps its own reason. `stopped`: the
   * list stopped for another reason, so the items that were not looked at no longer say that the space is full.
   */
  private async markFull(ids: ReadonlySet<string>, stopped: boolean): Promise<void> {
    const reason = (i: OutboxItem): string | null | undefined => {
      if (!i.held && ids.has(i.id)) return GYM_FULL_WAITS_WORDS;
      return stopped && i.waitReason === GYM_FULL_WAITS_WORDS ? null : i.waitReason;
    };
    if (this.items.every((i) => reason(i) === i.waitReason)) return;
    await this.changeOutbox((doc) => ({ ...doc, items: doc.items.map((i) => (reason(i) === i.waitReason ? i : { ...i, waitReason: reason(i) })) }));
  }

  private markItem(id: string, patch: Partial<OutboxItem>): Promise<boolean> {
    return this.changeOutbox((doc) => ({ ...doc, items: doc.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  }

  /**
   * Review nit: a refused member or member change (personal details) leaves the device after 30 days. R-1183 (D3): a
   * refused new member stays while a plan or payment waits with them (money is never dropped, nor sent for nobody).
   */
  private async forgetOldHeld(): Promise<void> {
    const cutoff = this.now() - HELD_PERSONAL_DAYS * DAY_MS;
    const old = this.items.filter((i) => i.held && (i.kind === 'member' || i.kind === 'memberEdit' || i.kind === 'checkIn') && (i.heldAt ?? i.at) < cutoff)
      .filter((i) => i.kind !== 'member' || !this.items.some((x) => x.id !== i.id && x.memberId === i.memberId && carriesMoneyOrPlan(x)));
    if (old.length === 0) return;
    console.warn('[offline desk] refused items older than 30 days removed from this device', old.map((i) => i.id));
    const ids = new Set(old.map((i) => i.id));
    await this.changeOutbox((doc) => ({ ...doc, items: doc.items.filter((i) => !ids.has(i.id)) }));
  }

  /**
   * Step 3: this device's own receipt series (D1, D2 ...), claimed once while online (outbox.ts,
   * "the desk's receipt series number"). Review SHOULD 5: only when a money sheet first opens on this
   * device, so a device that never takes money never uses up a number. Review SHOULD 4: never while
   * the waiting list cannot be read, and a claim the device could not write is kept in memory.
   */
  private async ensureDesk(): Promise<void> {
    const g = this.gymIdForOutbox();
    if (!this.opts.outbox || !g || this.offlineSince !== null) return;
    await this.reloadOutbox();
    if (!this.outboxReadable) return;
    const mine = this.desk;
    if (mine && deskClaimOwner(this.rows.enquiry, mine.no) === mine.deviceId) return;
    const deviceId = mine?.deviceId ?? newPushId();
    for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
      // Our own number that never reached the server is claimed again, unless another device has it.
      const no = mine && deskClaimOwner(this.rows.enquiry, mine.no) === null ? mine.no : nextDeskNo(this.rows.enquiry.keys());
      const at = this.now();
      const claim = deskClaimRecord(no, deviceId, at, g);
      const base = this.version;
      try {
        const v = await this.api.push(this.key, base, [claim], newPushId());
        this.version = v;
        this.adopt([claim]);
      } catch (e) {
        if (isStale(e)) {
          await this.pullNow();
          continue;
        }
        throw e;
      }
      const desk: DeskSeries = { no, deviceId, claimedAt: at };
      this.memDesk = desk;
      this.desk = desk;
      await this.changeOutbox((doc) => ({ ...doc, desk }));
      return;
    }
  }

  /** Review SHOULD 5: a money sheet opened: make sure this device can number receipts offline later. */
  prepareOfflinePayments(): Promise<void> {
    return this.serial(() => this.quietly('receipt series not set up yet', () => this.ensureDesk()));
  }

  /** Bring this copy up to date. True when anything changed. Runs inside the queue. */
  private async pullNow(): Promise<boolean> {
    let r: PullResult;
    try {
      r = await this.api.pull(this.key, this.gym ? this.version : 0);
    } catch (e) {
      this.signedOutCheck(e);
      // R-55: no internet: the screens keep the copy they have, under the offline bar.
      const offline = isNetworkFailure(e);
      if (offline && this.gym && this.offlineSince === null) this.offlineSince = this.now();
      // R-1316: the copy could not come back at once: tried again at each look, also with no internet.
      if (offline && this.copyGone) this.keep();
      const err = plainError(e) as Error & { offline?: boolean };
      err.offline = offline;
      throw err;
    }
    const first = this.gym === null;
    if (first) this.rows = emptyRows();
    const gymChanged = !this.gym || this.gym.name !== r.gym.name || this.gym.joinCode !== r.gym.joinCode;
    const changed = applyRecords(this.rows, r.records);
    this.gym = r.gym;
    this.version = r.version;
    this.savedAt = this.now();
    const wasOffline = this.offlineSince !== null;
    this.offlineSince = null;
    if (first || changed || gymChanged || this.copyGone) this.keep();
    return first || changed || gymChanged || wasOffline;
  }

  /** The gym as the screens show it: the server's rows, with what is waiting on this device on top. */
  private current(withWaiting = true): CrmSnapshot {
    if (!this.gym) throw new Error('The gym is not loaded yet.');
    const snap = buildSnapshot(this.rows, this.gym);
    return withWaiting ? overlay(snap, this.items) : snap;
  }

  /**
   * For the poll: pull what other devices wrote, and send what this desk kept. True when the screens should redraw.
   * `askAll` (the Refresh button): what waits for space is asked for now, not only every five minutes.
   */
  async refresh(askAll = false): Promise<boolean> {
    return this.serial(async () => {
      let pendingSent = false;
      if (this.pending) {
        try {
          pendingSent = await this.flushPending();
        } catch {
          // quiet: still offline; the next tick tries again (the push is kept).
        }
      }
      const before = this.items.length;
      const pulled = await this.pullNow();
      await this.reloadOutbox();
      let sent = false;
      if (this.offlineSince === null) sent = await this.flushOutbox(askAll ? 'now' : 'look');
      const stuckChanged = this.stuckChanged();
      const blockedChanged = this.blockedChanged();
      return pulled || pendingSent || sent || stuckChanged || blockedChanged || this.items.length !== before;
    });
  }

  /** Step 3: "Try sending again" on the banner: send the refused ones once more (the others go anyway). */
  async sendAgain(): Promise<boolean> {
    return this.serial(async () => {
      if (this.offlineSince !== null) {
        try {
          await this.pullNow();
        } catch (e) {
          if (isOffline(e)) return false;
          throw e;
        }
      }
      const sent = await this.flushOutbox('again');
      const blockedChanged = this.blockedChanged();
      return this.stuckChanged() || blockedChanged || sent;
    });
  }

  /** Step 3: the desk read a note ("OK"). */
  dismissNote(id: string): Promise<void> {
    return this.serial(async () => {
      await this.changeOutbox((doc) => (doc.notes.some((n) => n.id === id) ? { ...doc, notes: doc.notes.filter((n) => n.id !== id) } : null));
    });
  }

  /**
   * Review SHOULD 3, owner only: a refused receipt is saved as a CANCELLED receipt with the reason
   * (the server takes a receipt saved already cancelled without the "more than due" check, 0021), so
   * the series stays unbroken and nothing counts as money taken. A refused plan sold with it is saved
   * cancelled too. Not saved this time (no space, a bad date): it stays with its own reason, and the tap says why not.
   */
  saveHeldAsCancelled(id: string): Promise<void> {
    return this.serial(async () => {
      await this.reloadOutbox();
      const item = this.items.find((i) => i.id === id && i.held);
      if (!item) return;
      // R-1183 (D5): this would send the plan of a person who does not exist (the button is not shown for it).
      if (item.memberMissing) throw new Error(memberMissingWords(item, nameOnDevice(this.items, item.memberId) ?? 'A member', true));
      if (this.offlineSince !== null) await this.pullNow();
      const server = this.current(false);
      const reason = 'Not sent from the desk: refused by the server';
      const records: CrmRecord[] = [];
      for (const r of item.records) {
        if (r.k === 'membership' && !server.memberships.some((m) => m.id === r.id)) {
          const d = r.d as Membership;
          records.push({ ...r, d: { ...d, cancelled: true, notes: d.notes ? `${d.notes}\nCancelled: ${reason}` : `Cancelled: ${reason}` } });
        } else if (r.k === 'payment' && !server.payments.some((p) => p.id === r.id)) {
          records.push({ ...r, d: { ...(r.d as Payment), voided: true, voidReason: reason } });
        }
      }
      if (records.length > 0) {
        try {
          this.version = await this.pushOnce(records, { keepIfStuck: false });
          this.adopt(records);
        } catch (e) {
          if (isStale(e)) {
            await this.pullNow();
            throw new Error('Someone else saved at the same moment. Please try again.');
          }
          throw e;
        }
      }
      await this.changeOutbox((doc) => ({ ...doc, items: doc.items.filter((i) => i.id !== id) }));
    });
  }

  /**
   * Review SHOULD 3, owner only, after a confirm: take a refused item off this device for good. R-1183 (D4): with a
   * refused new member, everything of theirs goes in the same change (their plan and money are never sent for nobody).
   */
  removeHeld(id: string): Promise<void> {
    return this.serial(async () => {
      await this.reloadOutbox();
      const item = this.items.find((i) => i.id === id && i.held);
      if (!item) return;
      const all = item.kind === 'member';
      console.warn('[offline desk] a refused item was removed from this device by the owner', id);
      await this.changeOutbox((doc) => ({ ...doc, items: doc.items.filter((i) => i.id !== id && !(all && i.memberId === item.memberId)) }));
    });
  }

  /** Review nit, owner only: the desk's clock was ahead: send it now with today's date (the number stays). */
  sendWithToday(id: string): Promise<boolean> {
    return this.serial(async () => {
      await this.reloadOutbox();
      const today = (this.opts.today ?? todayISO)();
      const item = this.items.find((i) => i.id === id);
      if (!item) return false;
      const records = item.records.map((r) => (r.k === 'payment' && r.d ? { ...r, d: { ...(r.d as Payment), paidOn: today } } : r));
      await this.markItem(id, { records, waitReason: null });
      return this.flushOutbox();
    });
  }

  /**
   * Review nit, owner only: "Clear this device's saved data" (Settings -> Your data): the copy of the
   * gym and everything waiting on this device for it. The screen asks first and lists what goes.
   */
  clearDevice(): Promise<void> {
    return this.serial(async () => {
      await this.opts.saved?.clear();
      this.copyGone = false;
      await this.changeOutbox((doc) => ({ ...doc, items: [], notes: [] }));
    });
  }

  /**
   * Send the unanswered push again, same id. Applied (now or before) -> fold it in. STALE -> it was
   * never applied and never can be (the gym moved on), so drop it. Refused for good -> it was never applied either: drop
   * it, and the action of now gets its own answer. Signed out and other failures throw, and it is kept.
   */
  private async flushPending(): Promise<boolean> {
    const p = this.pending;
    if (!p) return false;
    try {
      const v = await this.api.push(this.key, p.base, p.changes, p.pushId);
      this.pending = null;
      if (this.version === p.base) {
        this.version = v;
        this.adopt(p.changes);
      } else {
        await this.pullNow();
      }
      return true;
    } catch (e) {
      if (isStale(e)) {
        this.pending = null;
        return false;
      }
      this.signedOutCheck(e);
      if (FINAL_REFUSAL.test(messageOf(e)) && !/\bBAD_KEY\b/.test(messageOf(e))) {
        console.warn('[cloud] a save that got no answer before is refused now; not sent again', p.pushId, e);
        this.pending = null;
        return false;
      }
      throw plainError(e);
    }
  }

  /**
   * Push, and on a failure that is not STALE send the very same push again before giving up.
   * Review MUST 1: a payment or sale that still got no answer is kept in the waiting list with this
   * push id (it survives a reload, shows on the member's page, is sent exactly once) and the desk is
   * told not to take the money again. Anything else stays the in-memory `pending` push, as before.
   */
  private async pushOnce(changes: CrmRecord[], { keepIfStuck = true }: { keepIfStuck?: boolean } = {}): Promise<number> {
    const pushId = newPushId();
    const base = this.version;
    let last: unknown = null;
    for (let i = 0; i <= RESEND_WAITS.length; i += 1) {
      if (i > 0) await this.wait(RESEND_WAITS[i - 1]);
      try {
        return await this.api.push(this.key, base, changes, pushId);
      } catch (e) {
        if (isStale(e)) throw e;
        this.signedOutCheck(e);
        // OWNER_ONLY too (review of 0018): a refusal is final. Kept as "pending", it was sent again
        // before every later action, and the whole desk froze until the page was reloaded.
        // UAT WP3: the receipt refusals of 0021 are final too.
        if (FINAL_REFUSAL.test(messageOf(e))) {
          throw plainError(e);
        }
        last = e;
      }
    }
    if (keepIfStuck && isMoneyPush(changes) && this.opts.outbox && this.gymIdForOutbox()) {
      const by = this.opts.person ? { staffId: this.opts.person.staffId, name: this.opts.person.name } : null;
      const item: OutboxItem = { id: pushId, kind: 'push', at: this.now(), memberId: moneyMemberId(changes), records: changes, base, takenBy: by };
      if (await this.changeOutbox((doc) => ({ ...doc, items: [...doc.items, item] }), 'push')) {
        // The internet is most likely gone: the bar says so at once.
        if (isOffline(last) && this.offlineSince === null) this.offlineSince = this.now();
        throw new Error(changes.some((c) => c.k === 'payment' && (c.d as Payment | null)?.voided) ? STUCK_CANCEL_WORDS : STUCK_WORDS);
      }
    }
    // R-1261: a stopped import (plans, with or without receipts) is undone and done again by hand (its page says so), so it never sends itself later, and it
    // never stands in front of the desk's next payment.
    if (isImportSave(changes)) throw plainError(last);
    this.pending = { base, changes, pushId };
    // R-1314: a form that closes now must not say "lost": the next refresh sends this save.
    throw Object.assign(plainError(last), { mayLand: true });
  }

  load(): Promise<CrmSnapshot> {
    return this.serial(async () => {
      if (!this.gym) {
        const kept = await this.readKept();
        try {
          await this.pullNow();
        } catch (e) {
          // R-55: no internet at start: the copy kept on this device, under the offline bar.
          if (!(e as { offline?: boolean }).offline || !this.openFrom(kept)) throw e;
        }
        await this.reloadOutbox();
        if (await this.takeOldCheckIns(kept)) this.keep();
        if (this.offlineSince === null) {
          // Opened online: what this desk kept from before goes now.
          await this.quietly('waiting list not sent at start', () => this.flushOutbox('opening'));
        }
      }
      this.drawnStuck = this.stuckKey();
      return clone(this.current());
    });
  }

  /**
   * Why no new money can be taken for this member now, or null: an online save of theirs got no answer and is not
   * confirmed yet (review MUST 1), or something of theirs waits for space. The second counts only `online`, where the
   * save starts from the server's rows and cannot see what waits here; offline the desk works on both together.
   * The cancel of a receipt is none (R-1261): the right payment often comes just after it, and it waits behind the cancel, in order.
   */
  private unconfirmedWords(memberId: string, online: boolean): string | null {
    // An import that an older panel kept here is no payment of this member: it only leaves a note when it goes.
    const mine = this.items.filter((i) => i.memberId === memberId && !i.held && ['push', 'member', 'sale', 'payment'].includes(i.kind) && !(i.kind === 'push' && isImportSave(i.records)));
    const noSpace = mine.filter((i) => i.waitReason === GYM_FULL_WAITS_WORDS && (online || (i.kind === 'push' && !isReceiptCancel(i))));
    if (noSpace.some((i) => i.records.some((r) => r.k === 'payment' && !r.x && !(r.d as Payment | null)?.voided))) return paymentWaitsWords();
    if (noSpace.length > 0) return gymFullWords();
    return mine.some((i) => i.kind === 'push' && !isReceiptCancel(i)) ? STILL_SENDING_WORDS : null;
  }

  /** R-1261: refused as "fully paid" only because the cancel of this member's receipt still waits here: the true reason. */
  private behindCancel(memberId: string | undefined, e: unknown): Error | null {
    const cancel = memberId ? this.items.find((i) => !i.held && i.memberId === memberId && isReceiptCancel(i)) : undefined;
    if (!cancel || !isOverDueWords(messageOf(e))) return null;
    return new Error(payAfterCancelWords(cancel.waitReason ? (cancel.takenBy?.name ?? 'the owner') : null));
  }

  /**
   * Run one action on a private copy with the browser store's own code, then send what changed.
   * `lateSaveIsSafe`: the action can never save the same thing twice by itself (adding members: a
   * mobile already in the gym is refused), so a late save going through first does not stop it.
   * `moneyFor`: a payment or sale for this member (refused while one is still unconfirmed). `sale`: it is a sale.
   * `sameAnswer`: the change that waits IS this action (the same button, tapped again after it failed): when it lands,
   * the action is done and gives this back.
   */
  private run<T>(
    op: (d: LocalCrmData) => Promise<T>,
    {
      lateSaveIsSafe = false,
      moneyFor,
      sale = false,
      sameAnswer,
    }: { lateSaveIsSafe?: boolean; moneyFor?: string; sale?: boolean; sameAnswer?: { waits: (p: PendingPush) => boolean; done: (now: CrmSnapshot) => T | undefined } } = {},
  ): Promise<T> {
    return this.serial(async () => {
      if (!this.gym) await this.pullNow();
      // R-55: showing the kept copy: only once the server answers again can anything be saved.
      if (this.offlineSince !== null) {
        try {
          await this.pullNow();
        } catch (e) {
          if ((e as { offline?: boolean }).offline) throw new Error(OFFLINE_SAVE_WORDS);
          throw e;
        }
      }
      // Step 3: what this desk did offline goes first, in order (an offline payment lands before a new one).
      if (this.items.some((i) => !i.held)) {
        const push = (i: OutboxItem) => i.kind === 'push' && !i.held && !isImportSave(i.records);
        const hadPush = this.items.some(push);
        // What this member would get a second time from the same sheet, saved again: the money of a save that got no answer,
        // and (`sale`) a plan that waited for space.
        const twice = this.items.filter(
          (i) => i.memberId === moneyFor && ((push(i) && !isReceiptCancel(i)) || (sale && i.kind === 'sale' && i.waitReason === GYM_FULL_WAITS_WORDS)),
        );
        await this.flushOutbox('look', moneyFor);
        const landed = twice.some((i) => !this.items.some((x) => x.id === i.id));
        // Landed, and then the internet dropped: never "no internet", because then the same money is kept here to be sent again.
        if (this.offlineSince !== null && !landed) throw new Error(OFFLINE_SAVE_WORDS);
        // Same rule as the in-memory push below: a save that got no answer just landed. Stop.
        const lateSave = landed || (hadPush && !this.items.some(push));
        if (lateSave && !lateSaveIsSafe) {
          throw new Error(LATE_SAVE_WORDS);
        }
      }
      const unconfirmed = moneyFor ? this.unconfirmedWords(moneyFor, true) : null;
      if (unconfirmed) throw new Error(unconfirmed);
      // A change that never got an answer goes first. If it lands now, STOP: the person is most
      // likely pressing the same button again because the first time "failed", and doing this
      // action too would save it twice. They see it on screen and decide.
      // UAT U-A11 (17 Oct 2026): an import run again after "no internet" sent the stuck batch, then
      // stopped with "No new members were saved" although every member was in. Adding members
      // carries on instead: the members the late save brought in now read as "already a member".
      const same = this.pending !== null && sameAnswer !== undefined && sameAnswer.waits(this.pending);
      const landed = this.pending !== null && (await this.flushPending());
      const done = landed && same ? sameAnswer?.done(this.current(false)) : undefined;
      if (done !== undefined) return clone(done);
      if (landed && !lateSaveIsSafe) {
        throw new Error(LATE_SAVE_WORDS);
      }
      for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
        // The server's rows only: what is still waiting here (a refused receipt) is never sent along.
        const before = this.current(false);
        const raw = JSON.stringify({ version: SCHEMA_VERSION, snapshot: before });
        const copy = new LocalCrmData({ store: memoryStore(raw), now: this.now, role: this.opts.role, today: this.opts.today });
        const result = await op(copy).catch((e: unknown) => {
          throw this.behindCancel(moneyFor, e) ?? e;
        });
        const after = await copy.load();
        const changes = diffSnapshots(before, after, this.rows.gym?.kept);
        if (changes.length === 0) return result;
        try {
          this.version = await this.pushOnce(changes);
          this.adopt(changes);
          return result;
        } catch (e) {
          if (isStale(e)) {
            await this.pullNow();
            continue;
          }
          throw e;
        }
      }
      throw new Error('Someone else is saving at the same time. Please try again.');
    });
  }

  /**
   * Step 3: with no internet, do the action with the browser store's own rules on the gym as this
   * desk sees it (server rows + what is waiting), and keep what it made on the waiting list. A
   * receipt gets this desk's next offline number; the number and the item are written in one
   * transaction, so a second tab on the same desk can never take the same number.
   */
  private keepOffline<T>(
    kind: OutboxKind,
    memberId: string,
    op: (d: LocalCrmData) => Promise<T>,
    extra: { numbered?: boolean; money?: boolean; requestId?: string | null; patch?: Partial<MemberDraft>; moveFrom?: string | null } = {},
  ): Promise<T> {
    return this.serial(async () => {
      const store = this.opts.outbox;
      const g = this.gymIdForOutbox();
      if (!store || !g || !this.gym) throw new Error(OFFLINE_SAVE_WORDS);
      await this.reloadOutbox();
      // Review MUST 1: an online save of money for this member got no answer and may already be on
      // the server; the same sheet pressed again (`pending`) the same.
      const unconfirmed = extra.money ? this.unconfirmedWords(memberId, false) : null;
      if (unconfirmed) throw new Error(unconfirmed);
      if (extra.requestId && this.pending?.changes.some((c) => (c.d as { requestId?: unknown } | null)?.requestId === extra.requestId)) {
        throw new Error(STILL_SENDING_WORDS);
      }
      for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
        if (attempt > 0) await this.reloadOutbox();
        const desk = this.desk;
        if (extra.numbered && !desk) throw new Error(NO_DESK_SERIES_WORDS);
        const before = this.current();
        const baseMember = before.members.find((m) => m.id === memberId);
        const seen = this.seqSeen;
        let taken: { key: string; seq: number } | null = null;
        const receiptNo =
          extra.numbered && desk
            ? (existing: readonly { receiptNo: string }[], paidOn: DateISO, prefix: string | null | undefined) => {
                const key = `${desk.no}:${financialYear(paidOn).slice(2)}`;
                const seq = Math.max(seen[key] ?? 0, highestOfflineSeq(existing, desk.no, paidOn, prefix)) + 1;
                const no = offlineReceiptNo(desk.no, seq, paidOn, prefix);
                taken = { key, seq };
                return no;
              }
            : undefined;
        const raw = JSON.stringify({ version: SCHEMA_VERSION, snapshot: before });
        const copy = new LocalCrmData({ store: memoryStore(raw), now: this.now, role: this.opts.role, today: this.opts.today, receiptNo });
        const result = await op(copy);
        const changes = diffSnapshots(before, await copy.load()).filter((c) => c.k !== 'gym');
        // Nothing new (the same check-in again, the same press again): what is on screen is the answer.
        if (changes.length === 0) return result;
        const valuesOf = (m: Record<string, unknown>) => Object.fromEntries(Object.keys(extra.patch ?? {}).map((k) => [k, m[k] ?? null]));
        const baseValues = extra.patch && baseMember ? valuesOf(baseMember as unknown as Record<string, unknown>) : undefined;
        // An earlier save of this member that got no answer can still reach the gym, or never: what it holds is kept too.
        const sentBefore = extra.patch ? this.pending?.changes.find((c) => c.k === 'member' && c.id === memberId)?.d : undefined;
        const sentValues = isRecordObject(sentBefore) ? valuesOf(sentBefore) : undefined;
        const person = this.opts.person;
        const item: OutboxItem = {
          id: newPushId(),
          kind,
          at: this.now(),
          memberId: memberId || (changes.find((c) => c.k === 'member')?.id ?? ''),
          records: changes,
          ...(kind === 'sale' && baseMember ? { memberName: baseMember.fullName } : {}),
          ...(extra.patch ? { patch: extra.patch, ...(baseMember ? { baseUpdatedAt: baseMember.updatedAt, baseValues, ...(sentValues ? { sentValues } : {}) } : {}) } : {}),
          ...(extra.moveFrom ? { moveFrom: extra.moveFrom } : {}),
          ...(extra.money ? { takenBy: person ? { staffId: person.staffId, name: person.name } : null } : {}),
        };
        const got = taken as { key: string; seq: number } | null;
        const expected = got ? (seen[got.key] ?? 0) : 0;
        let res: { doc: OutboxDoc; changed: boolean };
        try {
          res = await this.addToOutbox(store, g, kind, (doc) => {
            // Another tab took a number meanwhile: build it again with the next one.
            if (got && (doc.seq[got.key] ?? 0) !== expected) return null;
            return { ...doc, items: [...doc.items, item], seq: got ? { ...doc.seq, [got.key]: got.seq } : doc.seq };
          });
        } catch (e) {
          console.warn('[offline desk] not kept on this device', e);
          throw new Error(NOT_KEPT_WORDS);
        }
        if (!res.changed) continue;
        this.applyDoc(res.doc);
        return result;
      }
      throw new Error('Someone else is saving at the same time. Please try again.');
    });
  }

  /** Online as before; with no internet, kept on this device and sent later (`keepOffline`). */
  private async orKeep<T>(online: () => Promise<T>, offline: () => Promise<T>): Promise<T> {
    try {
      return await online();
    } catch (e) {
      // run() tried the server first and it cannot be reached.
      if (e instanceof Error && e.message === OFFLINE_SAVE_WORDS) return offline();
      throw e;
    }
  }

  /** Our own push succeeded: fold it in (and the gym's new name, which the server copied). */
  private adopt(changes: CrmRecord[]): void {
    applyRecords(this.rows, changes);
    const g = changes.find((c) => c.k === 'gym');
    if (g && this.gym && isRecordObject(g.d) && typeof g.d.name === 'string' && g.d.name.trim()) {
      this.gym = { ...this.gym, name: g.d.name.trim().slice(0, 60) };
    }
    this.savedAt = this.now();
    this.keep();
  }

  updateGym(patch: Partial<Omit<GymRecord, 'gymId' | 'createdAt'>>): Promise<GymRecord> {
    // The join code is the server's; a patch to it (old "Start demo" path) changes nothing here.
    const { joinCode: _ignored, ...rest } = patch;
    void _ignored;
    // R-1211: the same list saved twice does no harm, so a save that lands late never stops the next "Done".
    const keys = Object.keys(rest);
    if (keys.length === 1 && keys[0] === 'quickButtons') return this.run((d) => d.updateGym(rest), { lateSaveIsSafe: true });
    return this.run((d) => d.updateGym(rest));
  }
  /** Step 3: offline, a new member is kept here (the mobile is checked against the copy first). */
  createMember(draft: Parameters<CrmData['createMember']>[0]) {
    return this.orKeep(
      () => this.run((d) => d.createMember(draft)),
      () => this.keepOffline('member', '', (d) => d.createMember(draft)),
    );
  }
  /**
   * The import's bulk save: one push for up to BULK_ONE_PUSH members (the server takes at most 1000
   * rows a push). A bigger list goes BULK_BATCH at a time, each its own push; if one fails after
   * others went through, `PartialSaveError` says which members are saved.
   */
  async createMembers(drafts: readonly MemberDraft[]): Promise<Member[]> {
    if (drafts.length <= BULK_ONE_PUSH) return this.run((d) => d.createMembers(drafts), { lateSaveIsSafe: true });
    const saved: Member[] = [];
    for (let i = 0; i < drafts.length; i += BULK_BATCH) {
      const part = drafts.slice(i, i + BULK_BATCH);
      try {
        saved.push(...(await this.run((d) => d.createMembers(part), { lateSaveIsSafe: true })));
      } catch (e) {
        if (saved.length === 0) throw e;
        throw new PartialSaveError(saved, e);
      }
    }
    return saved;
  }
  /** Step 3: offline, a change to a member's details is kept here; sent later, merged field by field. */
  updateMember(id: string, patch: Parameters<CrmData['updateMember']>[1], moveFrom: string | null = null) {
    return this.orKeep(
      () => this.run((d) => d.updateMember(id, patch, moveFrom)),
      () => this.keepOffline('memberEdit', id, (d) => d.updateMember(id, patch, moveFrom), { patch, moveFrom }),
    );
  }
  setMemberArchived(id: string, archived: boolean) {
    return this.run((d) => d.setMemberArchived(id, archived));
  }
  createPlan(draft: Parameters<CrmData['createPlan']>[0]) {
    return this.run((d) => d.createPlan(draft));
  }
  updatePlan(id: string, patch: Parameters<CrmData['updatePlan']>[1]) {
    return this.run((d) => d.updatePlan(id, patch));
  }
  /** Undo in parts of BULK_ONE_PUSH records, so no push passes the server's 1000-row cap. */
  async undoImport(importId: string, _max?: number, inUse?: ReadonlySet<string>): Promise<UndoImportResult> {
    const total: UndoImportResult = { members: 0, plans: 0, memberships: 0, payments: 0, prices: 0, kept: { members: 0, memberships: 0, plans: 0 }, more: false };
    for (let guard = 0; guard < 1000; guard += 1) {
      // R-1367: an undo can run twice: when its lost save lands first, it goes on with what is left and never says "not undone".
      const r = await this.run((d) => d.undoImport(importId, BULK_ONE_PUSH, inUse), { lateSaveIsSafe: true });
      total.members += r.members;
      total.plans += r.plans;
      total.memberships += r.memberships;
      total.payments += r.payments;
      total.prices += r.prices;
      total.kept = r.kept;
      if (!r.more) break;
    }
    return total;
  }

  /**
   * Data migration: terms in pushes of IMPORT_TERMS_BATCH (a term is up to 3 records: plan,
   * membership, receipt — well under the server's 1000-row cap). Already-imported terms are
   * skipped inside each push, so a stop part-way is safe to run again.
   */
  async importTerms(rows: readonly ImportTermItem[], importId: string): Promise<ImportTermsResult> {
    // R-1065: a plan's price row and paid row can fall in two parts, so this looks at the whole file.
    const items = settlePriceOnly(rows);
    const total: ImportTermsResult = { plans: 0, memberships: 0, payments: 0, skipped: 0 };
    for (let i = 0; i < items.length; i += IMPORT_TERMS_BATCH) {
      const part = items.slice(i, i + IMPORT_TERMS_BATCH);
      const r = await this.run((d) => d.importTerms(part, importId));
      total.plans += r.plans;
      total.memberships += r.memberships;
      total.payments += r.payments;
      total.skipped += r.skipped;
      for (const c of r.cameWithPlan ?? []) {
        const came = (total.cameWithPlan ??= []);
        const there = came.find((x) => x.id === c.id);
        if (there) there.startsOn = maxDate(there.startsOn, c.startsOn);
        else came.push({ ...c });
      }
    }
    return total;
  }
  /** Step 3: offline, a plan sold (with its payment and this desk's receipt number) is kept here. */
  sellMembership(input: SellMembershipInput): Promise<SellMembershipResult> {
    // Also a plan with nothing paid now: the same plan can still wait here, and it would be sold twice.
    const online = () => this.run((d) => d.sellMembership(input), { moneyFor: input.memberId, sale: true });
    // R-1182: Approve needs the server for its answer, and an old copy cannot know what another desk sold: with no
    // internet nothing is sold and nothing is kept to send later.
    if (input.forRequest) return online();
    return this.orKeep(
      online,
      () =>
        this.keepOffline('sale', input.memberId, (d) => d.sellMembership(input), {
          numbered: input.collectNowP > 0,
          money: true,
          requestId: input.requestId,
        }),
    );
  }
  cancelMembership(id: string, reason: string | null) {
    return this.run((d) => d.cancelMembership(id, reason));
  }
  uncancelMembership(id: string) {
    return this.run((d) => d.uncancelMembership(id));
  }
  /** Step 3: offline, a payment is kept here with this desk's own receipt number, printed at once. */
  recordPayment(input: RecordPaymentInput) {
    return this.orKeep(
      () => this.run((d) => d.recordPayment(input), { moneyFor: input.memberId }),
      () => this.keepOffline('payment', input.memberId, (d) => d.recordPayment(input), { numbered: true, money: true, requestId: input.requestId }),
    );
  }
  voidPayment(id: string, reason: string) {
    return this.run((d) => d.voidPayment(id, reason));
  }
  /**
   * Step 2 (R-55): with no internet a desk check-in is kept on this device and shown at once; it is
   * sent when the internet is back, with the time it was made. Online, as before.
   */
  checkIn(memberId: string, day: string, source: Visit['source'], today: string): Promise<Visit> {
    return this.orKeep(
      () => this.run((d) => d.checkIn(memberId, day, source, today)),
      () => this.keepOffline('checkIn', memberId, (d) => d.checkIn(memberId, day, source, today)),
    );
  }
  /**
   * A check-in that is still on this device (no internet, no space, refused) is taken off first, so it can never go out
   * later; then the server's one, if it has it. With no internet only the first is possible.
   */
  undoCheckIn(memberId: string, day: string): Promise<void> {
    const takeOff = () =>
      this.serial(async () => {
        await this.reloadOutbox();
        const it = this.items.find(
          (i) => i.kind === 'checkIn' && i.records.some((r) => r.k === 'visit' && (r.d as Visit).memberId === memberId && (r.d as Visit).visitedOn === day),
        );
        if (it && !(await this.changeOutbox((doc) => ({ ...doc, items: doc.items.filter((i) => i.id !== it.id) })))) throw new Error(NOT_REMOVED_WORDS);
        return it !== undefined;
      });
    let taken = false;
    return this.orKeep(
      async () => {
        taken = await takeOff();
        await this.run((d) => d.undoCheckIn(memberId, day));
      },
      async () => {
        if (!taken) throw new Error(OFFLINE_SAVE_WORDS);
      },
    );
  }
  createEnquiry(draft: Parameters<CrmData['createEnquiry']>[0]) {
    return this.run((d) => d.createEnquiry(draft));
  }
  updateEnquiry(id: string, patch: Parameters<CrmData['updateEnquiry']>[1]) {
    // A request marked joined saves nothing twice, so a plan that waited on this device may go first (R-1191 review). The
    // check before a sale (`onlyIfOpen` alone) still stops there: that stop guards against a second sale.
    // R-1189: the same answer to the same request that failed before (closed, or joined) and lands now: it is done. Without
    // this the row went away with no word, because the card of a last request leaves with it.
    const answer = patch.status === 'lost' || patch.status === 'joined' ? patch.status : null;
    // desk-day-fixes: the same new day tapped again after no answer is that same save, not a second one.
    const day = patch.status === undefined && typeof patch.followUpOn === 'string' ? patch.followUpOn : null;
    const isIt = (e: { status?: unknown; followUpOn?: unknown } | null): boolean =>
      (answer !== null && e?.status === answer) || (day !== null && e?.status === 'open' && e.followUpOn === day);
    return this.run((d) => d.updateEnquiry(id, patch), {
      lateSaveIsSafe: patch.status === 'joined',
      sameAnswer: {
        waits: (p) => p.changes.some((c) => c.k === 'enquiry' && c.id === id && isIt(c.d as { status?: unknown; followUpOn?: unknown } | null)),
        done: (now) => now.enquiries.find((e) => e.id === id && isIt(e)),
      },
    });
  }
  addExpense(draft: Parameters<CrmData['addExpense']>[0]) {
    return this.run((d) => d.addExpense(draft));
  }
  removeExpense(id: string) {
    return this.run((d) => d.removeExpense(id));
  }
  saveWorkoutPlan(draft: Parameters<CrmData['saveWorkoutPlan']>[0]) {
    return this.run((d) => d.saveWorkoutPlan(draft));
  }
  withdrawWorkoutPlan(id: string) {
    return this.run((d) => d.withdrawWorkoutPlan(id));
  }
  extendMembership(id: string, days: number, reason: string, pause?: { from: DateISO; to: DateISO }, seenEndsOn?: DateISO) {
    return this.run((d) => d.extendMembership(id, days, reason, pause, seenEndsOn));
  }
  markPauseByHand(membershipId: string, requestId: string, pause?: { from: DateISO; to: DateISO }) {
    return this.run((d) => d.markPauseByHand(membershipId, requestId, pause));
  }

  moveMembershipStart(id: string, newStart: DateISO) {
    return this.run((d) => d.moveMembershipStart(id, newStart));
  }
  snoozeFeeDue(id: string, day: DateISO, who: { id: string | null; name: string | null }) {
    return this.run((d) => d.snoozeFeeDue(id, day, who));
  }
  setDueOn(id: string, day: DateISO, who: { id: string | null; name: string | null }, owner: boolean) {
    return this.run((d) => d.setDueOn(id, day, who, owner));
  }
  markPtSession(membershipId: string, day: string, today: string) {
    return this.run((d) => d.markPtSession(membershipId, day, today));
  }
  undoPtSession(membershipId: string, day: string) {
    return this.run((d) => d.undoPtSession(membershipId, day));
  }
}
