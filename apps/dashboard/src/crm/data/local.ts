/**
 * Browser-local CRM store — the whole gym in one versioned JSON blob.
 *
 * Why this exists, and why it is not a toy: the build machine cannot run Postgres
 * (no Docker, 5.9 GB RAM), so without a local backend the CRM could not be run or
 * verified at all until a cloud project was provisioned. It also happens to be the
 * best possible sales demo — a full gym, instantly, with no signup — and it is the
 * offline fallback a front desk on Indian broadband will eventually want.
 *
 * Storage is injected rather than reaching for `localStorage` directly so the same
 * code is exercised by the test lane under Node with a memory stub.
 *
 * THREE RULES THIS FILE EXISTS TO ENFORCE (each one is a bug a review found):
 *
 *  1. NEVER overwrite data we could not read. An unreadable blob is backed up
 *     before anything replaces it, and a blob from a NEWER schema version is
 *     refused outright rather than seeded over.
 *  2. WRITE FIRST, then update memory. Every mutation builds the next snapshot,
 *     persists it, and only then commits it to the cache — so a failed write
 *     (quota exceeded, Safari private mode) leaves memory exactly as it was
 *     instead of holding records that were never saved and duplicating them on
 *     retry.
 *  3. RE-READ BEFORE WRITING. A shared front-desk PC has the CRM open in two
 *     tabs; each one caches the gym. Without a re-read, tab B's save silently
 *     erases tab A's and both mint the same receipt number.
 *
 * Known limit (deliberate): a JSON blob in `localStorage` is bounded at ~5 MB,
 * which is thousands of members and tens of thousands of payments — years of a
 * value gym. Rule 3 narrows the two-tab window to the microtask between re-read
 * and write but cannot close it: `localStorage` has no compare-and-swap. Real
 * multi-user safety is what the Postgres adapter in P7 is for.
 */

import type {
  Member,
  MemberDraft,
  Membership,
  Paise,
  Payment,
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
import { addDays, diffDays, formatDay, isValidDateISO, maxDate, minDate, todayISO, type DateISO } from '../logic/dates';
import { endDateForPlan, freezesOf, isGiftReason, keptFreezes, movedEndDate, moveStartProblem, unpaidForMembership } from '../logic/membership';
import {
  overDueProblem,
  priceProblem,
  receiptAmountProblem,
  receiptDateProblem,
  voidReasonProblem,
  type Role,
} from '../logic/receiptRules';
import { findDuplicatePhone } from '../logic/members';
import { applySnooze, dueDayProblem, FEE_DUE_WORDS, snoozeAllowed, withMovedDueOn } from '../logic/feeDue';
import { normalizeBatch } from '../logic/batches';
import { takeOverNear } from '../logic/checkinSpot';
import { PLAN_CHANGED_START } from '../logic/deskAsk';
import { PAID_UPFRONT } from '../logic/selling';
import { passCompanyOfVisit, passFields, settlePassVisits } from '../logic/passMembers';
import { markInReason, newerPlanFor, requestMark } from '../logic/planRequests';
import { nextImportReceiptNo, nextReceiptNo } from '../logic/receipts';
import { alreadyRewarded, friendMarkIn, friendMarkOf, referralOf } from '../logic/referrals';
import { cleanTrainer, isPtMembership, isPtPlan, PT_MAX_SESSIONS, ptDays, ptTotal } from '../logic/pt';
import { planUndo, priceBack, priceRaised } from '../logic/undoImport';
import { IMPORT_NOTE, looksLikePt, MARKED_PAID_NOTE, NOT_CHASED_NOTE, notChasedLine, notChasedPrice, OWED_AFTER_END_DAYS, readPlanRows, similarPlanName } from '../logic/importTerms';
import { formatINR } from '../logic/money';
import { cleanDraft, workoutPlanProblem } from '../logic/workoutPlans';
import {
  AlreadyRenewedError,
  DamagedDataError,
  DuplicatePhoneError,
  EARLIEST_DATE,
  FutureSchemaError,
  FutureVisitError,
  InvalidDateError,
  LATEST_DATE,
  NotFoundError,
  StorageFullError,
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

/** The `localStorage` surface we actually use — trivial to stub in tests. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STORAGE_KEY = 'forgeai-crm-v1';

/**
 * UAT U-A13: the browser key of the newest kept copy of a gym that could not be read (the copy
 * itself is under `${STORAGE_KEY}-backup-<time>`). Settings offers it for download.
 */
export const UNREADABLE_KEY = `${STORAGE_KEY}-unreadable`;

/** The kept copy of the last gym this browser could not read, or null. Never throws. */
export function unreadableCopy(store: KeyValueStore | null = safeLocalStorage()): { key: string; raw: string } | null {
  if (!store) return null;
  try {
    const key = store.getItem(UNREADABLE_KEY);
    const raw = key ? store.getItem(key) : null;
    return key && raw !== null ? { key, raw } : null;
  } catch (e) {
    console.warn('[ForgeErr] reading the kept copy:', e);
    return null;
  }
}

function safeLocalStorage(): KeyValueStore | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (e) {
    console.warn('[ForgeErr] browser storage blocked:', e);
    return null;
  }
}

/** Bump only for a shape change that needs a migration. */
export const SCHEMA_VERSION = 1;

interface Envelope {
  version: number;
  snapshot: CrmSnapshot;
}

/** In-memory store for tests and for browsers with storage disabled. */
export function memoryStore(initial?: string): KeyValueStore {
  const map = new Map<string, string>();
  if (initial) map.set(STORAGE_KEY, initial);
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

/** A fresh id for one press of a sheet (C7-1): made once when the sheet opens. */
export function newRequestId(): string {
  return newId();
}

function newId(): string {
  // `randomUUID` needs a secure context; a plain-http LAN front desk is exactly
  // where that fails, so fall back rather than throwing on save.
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `id_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

export interface LocalCrmOptions {
  store?: KeyValueStore;
  /** Injected clock so tests get deterministic `createdAt`/`updatedAt`. */
  now?: () => number;
  /** Built on first run when storage is empty. */
  seed?: () => CrmSnapshot;
  /**
   * UAT F-02: who is signed in on this device. The front desk may date a receipt at most 31 days
   * back; an owner (and a browser-only gym, which has no person) any day that has come.
   */
  role?: Role;
  /** India's day (dates.todayISO). Injected so tests are fixed in time. */
  today?: () => DateISO;
  /**
   * Offline front desk, step 3: the number for a NEW desk receipt (a sale's or a payment's). The
   * cloud copy passes this desk's own offline series when there is no internet (logic/receipts.ts,
   * `offlineReceiptNo`); such receipts are also marked `offline: true`. Default: the normal series.
   */
  receiptNo?: (existing: readonly { receiptNo: string }[], paidOn: DateISO, prefix: string | null | undefined) => string;
}

export class LocalCrmData implements CrmData {
  private readonly store: KeyValueStore;
  private readonly now: () => number;
  private readonly seed: (() => CrmSnapshot) | undefined;
  private readonly role: Role;
  private readonly today: () => DateISO;
  private readonly offlineReceiptNo: LocalCrmOptions['receiptNo'];

  private cache: CrmSnapshot | null = null;
  /** Exactly what is currently in storage, so we can detect another tab's write. */
  private lastRaw: string | null = null;

  constructor(opts: LocalCrmOptions = {}) {
    this.store =
      opts.store ?? (typeof localStorage !== 'undefined' ? localStorage : memoryStore());
    this.now = opts.now ?? (() => Date.now());
    this.seed = opts.seed;
    this.role = opts.role ?? 'owner';
    this.today = opts.today ?? (() => todayISO());
    this.offlineReceiptNo = opts.receiptNo;
  }

  /** A new desk receipt's number: the normal series, or this desk's offline one (see the option). */
  private receiptNoFor(existing: readonly { receiptNo: string }[], paidOn: DateISO, prefix: string | null | undefined): string {
    return this.offlineReceiptNo ? this.offlineReceiptNo(existing, paidOn, prefix) : nextReceiptNo(existing, paidOn, prefix);
  }

  /** `{ offline: true }` on a receipt numbered from the offline series, else nothing. */
  private offlineMark(): { offline?: true } {
    return this.offlineReceiptNo ? { offline: true } : {};
  }

  // ------------------------------------------------------------ persistence

  /**
   * Load the gym into memory, re-reading whenever storage has moved underneath us.
   * Throws `FutureSchemaError` rather than replacing data it cannot understand.
   */
  private read(): CrmSnapshot {
    const raw = this.store.getItem(STORAGE_KEY);

    if (this.cache && raw === this.lastRaw) return this.cache;

    if (raw !== null) {
      let parsed: Envelope | null = null;
      try {
        parsed = JSON.parse(raw) as Envelope;
      } catch {
        parsed = null;
      }

      if (parsed && typeof parsed.version === 'number' && parsed.snapshot) {
        if (parsed.version === SCHEMA_VERSION) {
          this.cache = normalizeSnapshot(parsed.snapshot);
          this.lastRaw = raw;
          return this.cache;
        }
        if (parsed.version > SCHEMA_VERSION) {
          // Refuse. Seeding over this is how a whole gym disappears.
          this.backUp(raw);
          throw new FutureSchemaError(parsed.version, SCHEMA_VERSION);
        }
        // An OLDER version: no migrations exist yet, so treat it as unreadable
        // rather than guessing at its shape — but keep it.
        this.backUp(raw);
        throw new FutureSchemaError(parsed.version, SCHEMA_VERSION);
      }

      // Genuinely corrupt (hand-edited, truncated write). UAT U-A13: this used to keep a copy and
      // start fresh WITHOUT A WORD, so the owner saw an empty gym. Now: keep a copy, and stop. The
      // start-up screen says so and offers Try again, Download the saved data, Start a new gym.
      throw new DamagedDataError(raw, this.keepUnreadable(raw));
    }

    const seeded = this.seed ? normalizeSnapshot(this.seed()) : emptySnapshot(this.now());
    this.persist(seeded);
    return seeded;
  }

  /** Keep an unreadable blob under a timestamped key. Never overwrite a backup. Returns the key, or null. */
  private backUp(raw: string): string | null {
    const key = `${STORAGE_KEY}-backup-${this.now()}`;
    try {
      this.store.setItem(key, raw);
      return key;
    } catch {
      // If even the backup can't be written we still must not destroy the
      // original — callers of backUp throw, and the original is only replaced
      // by persist(), which they never reach.
      return null;
    }
  }

  /**
   * U-A13: keep a gym that can't be read, once. "Try again" reads the same damaged data again; it
   * finds its own copy (UNREADABLE_KEY points at it) instead of filling the browser with copies.
   */
  private keepUnreadable(raw: string): string | null {
    try {
      const prev = this.store.getItem(UNREADABLE_KEY);
      if (prev && this.store.getItem(prev) === raw) return prev;
    } catch (e) {
      console.warn('[ForgeErr] reading the kept copy:', e);
    }
    const key = this.backUp(raw);
    if (key) {
      try {
        this.store.setItem(UNREADABLE_KEY, key);
      } catch (e) {
        // The copy is kept; only the pointer Settings uses to offer it is missing.
        console.warn('[ForgeErr] pointing at the kept copy:', e);
      }
    }
    return key;
  }

  /**
   * Persist a snapshot, then adopt it. Order matters: on failure the cache is
   * untouched, so a retry cannot double-write the same records.
   */
  private persist(next: CrmSnapshot): void {
    const raw = JSON.stringify({ version: SCHEMA_VERSION, snapshot: next } satisfies Envelope);
    try {
      this.store.setItem(STORAGE_KEY, raw);
    } catch {
      throw new StorageFullError();
    }
    this.cache = next;
    this.lastRaw = raw;
  }

  /**
   * Read-modify-write. `mutate` receives a private copy it may edit freely; the
   * copy is only adopted once it is safely on disk.
   */
  private update<T>(mutate: (db: CrmSnapshot) => T): T {
    const next = clone(this.read());
    const result = mutate(next);
    this.persist(next);
    return result;
  }

  /** Replace everything — used by "load demo gym" and "start fresh". */
  replaceAll(snapshot: CrmSnapshot): void {
    this.persist(normalizeSnapshot(snapshot));
  }

  // ------------------------------------------------------------ reads

  async load(): Promise<CrmSnapshot> {
    return clone(this.read());
  }

  // ------------------------------------------------------------ gym

  async updateGym(patch: Partial<Omit<GymRecord, 'gymId' | 'createdAt'>>): Promise<GymRecord> {
    return this.update((db) => {
      db.gym = { ...db.gym, ...patch };
      return { ...db.gym };
    });
  }

  // ------------------------------------------------------------ members

  async createMember(draft: MemberDraft): Promise<Member> {
    return this.update((db) => this.addMember(db, draft, this.now()));
  }

  /**
   * Many members in one write (the import). Each is checked against the roster AND the members added
   * before it in this list, so the same mobile twice in one list is caught too; one duplicate throws
   * and, because `update` only keeps a copy that finished, nothing of the list is saved.
   */
  async createMembers(drafts: readonly MemberDraft[]): Promise<Member[]> {
    if (drafts.length === 0) return [];
    return this.update((db) => {
      const ts = this.now();
      // One clock reading, a millisecond apart: the list keeps the file's order when sorted by time.
      return drafts.map((draft, i) => this.addMember(db, draft, ts + i));
    });
  }

  /** The one place a member is made: duplicate check, clean batch, ids. Mutates `db`. */
  private addMember(db: CrmSnapshot, draft: MemberDraft, ts: number): Member {
    const duplicate = findDuplicatePhone(db.members, draft.phone);
    if (duplicate) throw new DuplicatePhoneError(duplicate);
    const member: Member = {
      ...draft,
      batch: normalizeBatch(draft.batch),
      id: newId(),
      gymId: db.gym.gymId,
      appUserId: null,
      createdAt: ts,
      updatedAt: ts,
    };
    db.members.push(member);
    return { ...member };
  }

  async updateMember(id: string, patch: Partial<MemberDraft>, moveFrom: string | null = null): Promise<Member> {
    return this.update((db) => {
      const member = db.members.find((m) => m.id === id);
      if (!member) throw new NotFoundError('That member');

      if (patch.phone && patch.phone !== member.phone) {
        const duplicate = findDuplicatePhone(db.members, patch.phone, id);
        if (duplicate) throw new DuplicatePhoneError(duplicate);
      }

      const clean = 'batch' in patch ? { ...patch, batch: normalizeBatch(patch.batch) } : patch;
      // The first pass day follows the member on the list at this moment.
      const before = { ...member };
      const passPart = 'passCompany' in patch ? passFields(Boolean(patch.passCompany), patch.passCompany ?? '', before, this.today(), moveFrom) : {};
      Object.assign(member, clean, passPart, { updatedAt: this.now() });
      // R-829: earlier pass visits keep the company they were made for, in the same save.
      const again = new Map(settlePassVisits(before, member, db.visits, this.today(), moveFrom).map((v) => [v.id, v]));
      if (again.size > 0) db.visits = db.visits.map((v) => again.get(v.id) ?? v);
      return { ...member };
    });
  }

  async setMemberArchived(id: string, archived: boolean): Promise<Member> {
    return this.updateMember(id, { archived });
  }

  // ------------------------------------------------------------ plans

  async createPlan(draft: PlanDraft): Promise<Plan> {
    requirePrices(draft);
    return this.update((db) => {
      const ts = this.now();
      const plan: Plan = {
        ...draft,
        ...cleanPtFields(draft),
        id: newId(),
        gymId: db.gym.gymId,
        createdAt: ts,
        updatedAt: ts,
      };
      db.plans.push(plan);
      return { ...plan };
    });
  }

  async updatePlan(id: string, patch: Partial<PlanDraft>): Promise<Plan> {
    requirePrices(patch);
    return this.update((db) => {
      const plan = db.plans.find((p) => p.id === id);
      if (!plan) throw new NotFoundError('That plan');
      Object.assign(plan, patch, cleanPtFields(patch), { updatedAt: this.now() });
      return { ...plan };
    });
  }

  // ------------------------------------------------------------ memberships

  async sellMembership(input: SellMembershipInput): Promise<SellMembershipResult> {
    return this.update((db) => {
      // C7-1: this press was already saved (the background refresh sent it after "no internet").
      const done = input.requestId ? db.memberships.find((m) => m.requestId === input.requestId) : undefined;
      if (done) {
        const paid = db.payments.find((p) => p.membershipId === done.id && p.requestId === input.requestId) ?? null;
        if (done.planId !== input.planId || done.priceP !== input.priceP || (paid?.amountP ?? 0) !== input.collectNowP) {
          throw new Error(alreadySavedWords(paid?.receiptNo ?? null));
        }
        return { membership: { ...done }, payment: paid ? { ...paid } : null };
      }
      // R-1182: Approve of a request, but a plan was sold for it by hand (also by another desk a second ago: online this
      // runs again on the newest records). Nothing is sold until the desk answers "No, sell one more plan".
      if (input.forRequest && !input.sellAnyway) {
        const newer = newerPlanFor({ id: input.forRequest.id, createdAt: input.forRequest.createdAt, rosterId: input.memberId }, db.memberships, this.today());
        if (newer) throw new AlreadyRenewedError({ ...newer });
      }
      const member = db.members.find((m) => m.id === input.memberId);
      if (!member) throw new NotFoundError('That member');
      const plan = db.plans.find((p) => p.id === input.planId);
      if (!plan) throw new NotFoundError('That plan');

      requireDay(input.startsOn, 'The start date');
      // UAT F-07: whole paise only (the server refuses the rest, 0021).
      requirePrices({ priceP: input.priceP, joiningFeeP: input.joiningFeeP });
      if (input.collectNowP !== 0) {
        requireDay(input.paidOn, 'The payment date');
        // UAT F-04 / F-02 / F-01: the receipt taken with the sale follows the receipt rules.
        failWith(receiptAmountProblem(input.collectNowP));
        failWith(receiptDateProblem(input.paidOn, this.today(), this.role));
        failWith(overDueProblem(input.collectNowP, input.priceP + input.joiningFeeP));
      }

      // R-893 G5 B4: the price the discount came off (the owner's higher price, else the plan's).
      const ownPrice = input.listPriceP != null && input.listPriceP > plan.priceP;
      const listPriceP = ownPrice ? input.listPriceP! : plan.priceP;
      // R-893 (owner, 4 Dec 2026): a price below it is a discount and needs a reason, whoever sells and from
      // wherever (the sell sheet asks first; this is the save path, 2nd G5 review C1).
      if (input.priceP < listPriceP && !(input.discountReason ?? '').trim()) throw new Error('Pick a reason for the discount.');
      // R-893 G5 (coordinator, 4 Dec 2026): "Paid upfront" is only for a sale paid in full now (the sheet hides it).
      if ((input.discountReason ?? '').trim() === PAID_UPFRONT && input.priceP + input.joiningFeeP - input.collectNowP > 0) {
        throw new Error(`"${PAID_UPFRONT}" is only for a sale paid in full now. Pick another reason.`);
      }

      const ts = this.now();
      const membership: Membership = {
        id: newId(),
        gymId: db.gym.gymId,
        memberId: input.memberId,
        planId: plan.id,
        planName: plan.name,
        priceP: input.priceP,
        joiningFeeP: input.joiningFeeP,
        listPriceP,
        ...(ownPrice ? { ownPrice: true } : {}),
        startsOn: input.startsOn,
        endsOn: endDateForPlan(input.startsOn, plan),
        cancelled: false,
        notes: input.notes,
        soldBy: input.soldBy,
        soldByName: input.soldByName ?? null,
        ...(input.requestId ? { requestId: input.requestId } : {}),
        // R-893: only when given, so a sale from anywhere else is exactly what it always was.
        ...(input.discountReason ? { discountReason: input.discountReason.trim().slice(0, 60) } : {}),
        ...(input.dueOn && input.priceP + input.joiningFeeP - input.collectNowP > 0 ? { dueOn: input.dueOn, dueSetBy: input.soldBy, dueSetByName: input.soldByName ?? null, dueSetAt: ts, dueMoves: 0 } : {}),
        // PT snapshot, like the name and price: editing the plan later never changes this pack.
        // A gym plan gets no PT fields at all, so its row is exactly what it always was.
        ...(isPtPlan(plan) ? { ptSessions: plan.ptSessions, trainer: cleanTrainer(plan.trainer), ptLog: [] } : {}),
        createdAt: ts,
        updatedAt: ts,
      };

      // Sale and receipt are written in ONE persist — a term with a missing
      // payment row is the inconsistency a gym owner would spot immediately.
      let payment: Payment | null = null;
      if (input.collectNowP > 0) {
        payment = {
          id: newId(),
          gymId: db.gym.gymId,
          memberId: input.memberId,
          membershipId: membership.id,
          amountP: input.collectNowP,
          method: input.method,
          paidOn: input.paidOn,
          receiptNo: this.receiptNoFor(db.payments, input.paidOn, db.gym.receiptPrefix),
          reference: input.reference,
          note: null,
          voided: false,
          voidReason: null,
          collectedBy: input.soldBy,
          collectedByName: input.soldByName ?? null,
          ...(input.requestId ? { requestId: input.requestId } : {}),
          // R-978: only UPI money keeps which UPI ID it went to.
          ...(input.upiTo && input.method === 'upi' ? { upiTo: input.upiTo } : {}),
          ...this.offlineMark(),
          createdAt: ts,
          // Snapshot: registering for GST later must not rewrite this receipt.
          gstinAtSale: db.gym.gstin,
        };
      }

      db.memberships.push(membership);
      if (payment) db.payments.push(payment);

      return { membership: { ...membership }, payment: payment ? { ...payment } : null };
    });
  }

  async undoImport(importId: string, max: number = Number.POSITIVE_INFINITY, inUse?: ReadonlySet<string>): Promise<UndoImportResult> {
    return this.update((db) => {
      const plan = planUndo(db, importId, inUse);
      let room = max;
      const take = (ids: string[]): Set<string> => {
        const out = new Set(ids.slice(0, Math.max(0, room)));
        room -= out.size;
        return out;
      };
      // R-1065: a receipt that goes can change the price of an old plan too. Both are records in the same
      // push, so both count.
      const old = new Map(db.memberships.filter((m) => m.owedAgain || notChasedLine(m.notes) !== null).map((m) => [m.id, m]));
      const msOf = new Map(db.payments.map((p) => [p.id, p.membershipId]));
      const changed = new Set<string>();
      const pay = new Set<string>();
      for (const id of plan.payments) {
        const msId = msOf.get(id);
        const both = !!msId && old.has(msId) && !changed.has(msId);
        if (pay.size > 0 ? room < (both ? 2 : 1) : room < 1) break;
        pay.add(id);
        if (both) changed.add(msId);
        room -= both ? 2 : 1;
      }
      const balances = take(plan.balances);
      for (const id of balances) changed.add(id);
      // R-1367: the old price comes back when the last receipt of this import is off the plan, not before.
      const waits = new Set(plan.payments.filter((id) => !pay.has(id)).map((id) => msOf.get(id)));
      const prices = take(plan.prices.filter((id) => !waits.has(id)));
      const ms = take(plan.memberships);
      const mem = take(plan.members);
      const pl = take(plan.plans);
      const gone = new Map<string, number>();
      for (const p of db.payments) {
        if (pay.has(p.id) && p.membershipId) gone.set(p.membershipId, (gone.get(p.membershipId) ?? 0) + p.amountP);
      }
      db.payments = db.payments.filter((p) => !pay.has(p.id));
      db.memberships = db.memberships.filter((m) => !ms.has(m.id));
      db.members = db.members.filter((m) => !mem.has(m.id));
      db.plans = db.plans.filter((p) => !pl.has(p.id));
      for (const id of changed) undoOldPlanPrice(old.get(id)!, importId, gone.get(id) ?? 0, db.payments);
      let pricesBack = 0;
      for (const m of db.memberships) {
        if (!prices.has(m.id)) continue;
        const paidP = db.payments.filter((p) => p.membershipId === m.id && !p.voided).reduce((t, p) => t + p.amountP, 0);
        const back = priceBack(m, importId, paidP);
        if (back.priceP !== m.priceP) pricesBack += 1;
        m.priceP = back.priceP;
        if (back.priceWas) m.priceWas = back.priceWas;
        else delete m.priceWas;
      }
      const all = plan.payments.length + plan.memberships.length + plan.members.length + plan.plans.length + plan.prices.length;
      return {
        payments: pay.size,
        memberships: ms.size,
        members: mem.size,
        plans: pl.size,
        prices: pricesBack,
        kept: plan.kept,
        more: pay.size + ms.size + mem.size + pl.size + prices.size < all || balances.size < plan.balances.length,
      };
    });
  }

  /** `planIds` (the preview only): filled with the membership each row belongs to, by its place in `rows`; null = none. */
  async importTerms(rows: readonly ImportTermItem[], importId: string, planIds?: (string | null)[]): Promise<ImportTermsResult> {
    if (rows.length === 0) return { plans: 0, memberships: 0, payments: 0, skipped: 0 };
    const items = settlePriceOnly(rows);
    return this.update((db) => {
      const result: ImportTermsResult = { plans: 0, memberships: 0, payments: 0, skipped: 0 };
      const ts = this.now();
      const today = this.today();
      const byPhone = new Map(db.members.map((m) => [m.phone, m]));
      const planKey = (name: string) => name.trim().toLowerCase();
      const plans = new Map(db.plans.map((p) => [planKey(p.name), p]));
      let order = db.plans.reduce((max, p) => Math.max(max, p.sortOrder), 0);
      const priceOnlyIds = new Set<string>();
      items.forEach(({ phone, term }, i) => {
        if (planIds) planIds[i] = null;
        const member = byPhone.get(phone);
        if (!member) {
          result.skipped += 1;
          return;
        }
        // UAT F-02: no receipt is dated in the future. A plan paid for ahead (it starts next month)
        // was paid on or before today, so its imported receipt is dated today at the latest.
        const paidOn = minDate(term.paidOn ?? term.startsOn, today);
        // Review (16 Oct 2026): a repeat of a term THIS import made also matches when its dates are
        // within 3 days (a typo: 31/10 vs 30/10; a misspelt plan name), so it never makes a second,
        // overlapping plan with a false due.
        const near = (a: DateISO, b: DateISO) => Math.abs(diffDays(a, b)) <= 3;
        // Admin audit C7-4: a near match must be the same plan too ("Quartely" for "Quarterly"). A
        // gym plan and a PT plan on the same dates are two plans, never one with the other's price.
        const same =
          db.memberships.find(
            (m) => m.memberId === member.id && planKey(m.planName) === planKey(term.planName) && m.startsOn === term.startsOn && m.endsOn === term.endsOn,
          ) ??
          db.memberships.find(
            (m) =>
              m.importId === importId &&
              m.memberId === member.id &&
              near(m.startsOn, term.startsOn) &&
              near(m.endsOn, term.endsOn) &&
              similarPlanName(m.planName, term.planName),
          ) ??
          // Admin audit C7-19: a gym plan typed in by HAND for the same days, under another name
          // ("Monthly" / "1 Month"), is the same plan: never a second one with a second receipt.
          // Review: only a hand-typed gym plan, and never when either name is personal training (a
          // PT plan on a gym plan's dates is a second plan). A plan an EARLIER import made matches
          // only by its (near) name, like this import's own.
          db.memberships.find(
            (m) =>
              m.importId !== importId &&
              m.memberId === member.id &&
              !m.cancelled &&
              !isPtMembership(m) &&
              ((!m.importId &&
                !looksLikePt(m.planName) &&
                !looksLikePt(term.planName) &&
                m.startsOn === term.startsOn &&
                m.endsOn === term.endsOn) ||
                (near(m.startsOn, term.startsOn) && near(m.endsOn, term.endsOn) && similarPlanName(m.planName, term.planName))),
          );
        if (same) {
          if (planIds) planIds[i] = same.id;
          // 16 Oct 2026: a payments list repeats a term once per payment. Made by THIS import, each
          // further row's payment is another receipt. Made by an earlier import or by hand: never
          // twice, as before.
          // Admin audit C7-17: a term an EARLIER import made (a payments list split into two files)
          // still takes this file's payments, when the sheet dates them and the date and amount are
          // new to that term. A term typed in by hand never does (its receipts were typed too).
          const earlierImport = !!same.importId && same.importId !== importId && !!term.paidOnGiven;
          // R-1065: a payment row came first and made the plan at what was paid. The row with the price
          // says the rest is still due, as it does the other way round.
          const markedPaid = db.payments.some((p) => p.membershipId === same.id && !p.voided && p.note === MARKED_PAID_NOTE);
          const notChased = notChasedLine(same.notes);
          const paidSoFar = db.payments.filter((p) => p.membershipId === same.id && !p.voided).reduce((t, p) => t + p.amountP, 0);
          const ownPlan = same.importId === importId && !markedPaid && notChased === null && !same.owedAgain;
          if (ownPlan && term.paidP <= 0) {
            if (term.planInFile) same.priceP = term.planInFile.paidP + term.planInFile.dueP;
            else if (term.priceKnown) same.priceP = Math.max(same.priceP, term.priceP);
          }
          if ((same.importId !== importId && !earlierImport) || term.paidP <= 0) {
            result.skipped += 1;
            return;
          }
          // Review: a term an earlier import made already has this file's payment when it has a
          // receipt on that day, whatever the amount (a running "paid so far" was saved as the
          // difference). Importing the same file again adds nothing.
          if (earlierImport && db.payments.some((p) => p.membershipId === same.id && p.paidOn === paidOn)) {
            result.skipped += 1;
            return;
          }
          // R-1065: the owner said this plan is paid in full, so its payments add nothing more.
          if (markedPaid) {
            result.skipped += 1;
            return;
          }
          // The same amount on the same day twice is a copied row, when the sheet dates payments.
          const whole = ownPlan ? term.planInFile : undefined;
          if (!whole && term.paidOnGiven && db.payments.some((p) => p.membershipId === same.id && !!p.importId && p.amountP === term.paidP && p.paidOn === paidOn)) {
            result.skipped += 1;
            return;
          }
          let amount = term.paidP;
          const priceBeforeP = same.priceP;
          if (whole) {
            // R-1065: the plan's rows were read together (`readPlanRows`). Never more than the file's own
            // payments, so a row that is sent again adds nothing.
            amount = Math.min(whole.payP, Math.max(0, whole.paidP - paidSoFar));
            same.priceP = whole.paidP + whole.dueP;
          } else if (term.dueP != null && (notChased !== null || same.owedAgain)) {
            // R-1065: a balance for a plan that was "Not chased" (its own price is in its note). The
            // receipt is never more than the row says was paid; what is owed is the row's balance.
            const price = Math.max(same.priceP, term.totalP ?? 0, term.planInFile?.totalP ?? 0, notChased !== null ? Math.max(term.priceP, notChasedPrice(notChased)) : 0);
            amount = Math.min(amount, Math.max(0, price - term.dueP - paidSoFar));
            const was = same.priceP;
            same.priceP = paidSoFar + amount + term.dueP;
            // A file that only repeats what is already here leaves nothing for its Undo.
            if ((term.dueP > 0 || same.owedAgain) && (amount > 0 || same.priceP !== was)) {
              const { line, balances } = same.owedAgain ?? { line: notChased!, balances: [] };
              const counts = new Set([importId, ...db.payments.filter((p) => p.membershipId === same.id && p.importId).map((p) => p.importId!)]);
              same.owedAgain = {
                line,
                balances: [...balances.filter((b) => b.importId !== importId), { importId, priceP: same.priceP, counts: [...counts] }],
              };
              same.notes = (same.notes ?? '').split('\n').filter((l) => l !== line).join('\n') || null;
            }
          } else if (term.dueP != null && (term.totalP != null || same.priceP > 0)) {
            // C7-9: the sheet says what is still due, so everything paid so far is price − balance.
            // That reads a running "paid so far" column and a column of single payments alike.
            const price = Math.max(same.priceP, term.totalP ?? 0, term.planInFile?.totalP ?? 0);
            amount = Math.max(0, price - term.dueP - paidSoFar);
            same.priceP = price;
          } else if (term.priceKnown) {
            const price = Math.max(same.priceP, term.priceP);
            // A running total ("paid so far" 2000, then 4500; or a falling balance): the new money is
            // the difference. Never more than what is still unpaid.
            if (paidSoFar + amount > price && amount > paidSoFar && amount <= price) amount -= paidSoFar;
            amount = Math.min(amount, Math.max(0, price - paidSoFar));
            // R-1065: an old plan that is not chased never gets its due back from a payment row, and one
            // that is owed again owes what a balance said, less what is paid.
            same.priceP = notChased !== null ? paidSoFar + amount : same.owedAgain ? Math.max(same.priceP, paidSoFar + amount) : price;
          } else {
            // No price in this row: the price is what was paid, so no due is made up. R-1065: a higher
            // price an earlier row gave stays, or the rest of a real due would be lost.
            same.priceP = Math.max(same.priceP, paidSoFar + amount);
          }
          // R-1367: the price of a plan from an earlier file went up: keep the old one for "Undo this import".
          // Or an earlier file raised it and this file says the same price: the mark says so, so undoing the earlier one leaves it.
          const says = whole ? whole.paidP + whole.dueP : (term.totalP ?? (term.priceKnown ? term.priceP : null));
          const again = says === same.priceP && !!same.priceWas?.length && !same.priceWas.some((w) => w.importId === importId);
          if (same.importId !== importId && notChased === null && !same.owedAgain && (same.priceP !== priceBeforeP || again)) {
            same.priceWas = priceRaised(same.priceWas, importId, priceBeforeP, same.priceP);
          }
          // updatedAt stays: "Undo this import" reads a later save as the gym's own change.
          if (amount <= 0) {
            result.skipped += 1;
            return;
          }
          db.payments.push({
            id: newId(),
            gymId: db.gym.gymId,
            memberId: member.id,
            membershipId: same.id,
            amountP: amount,
            method: 'other',
            paidOn,
            receiptNo: nextImportReceiptNo(db.payments, paidOn, db.gym.receiptPrefix),
            reference: null,
            note: 'Imported from Excel',
            voided: false,
            voidReason: null,
            collectedBy: null,
            createdAt: ts + i,
            gstinAtSale: null,
            importId,
          });
          result.payments += 1;
          return;
        }
        // R-1065: a price with nothing about paying follows the owner's answer. With no answer it
        // stays due, never paid.
        const answer = term.priceOnly ? term.priceOnlyAnswer : undefined;
        if (term.priceOnly) priceOnlyIds.add(member.id);
        const markedPaid = answer === 'paid';
        const notChased = answer === 'owe' && term.endsOn < addDays(today, -OWED_AFTER_END_DAYS);
        const whole = markedPaid ? undefined : term.planInFile;
        const receiptP = markedPaid ? term.priceP : (whole?.payP ?? term.paidP);
        let plan = plans.get(planKey(term.planName));
        if (!plan) {
          order += 1;
          plan = {
            id: newId(),
            gymId: db.gym.gymId,
            name: term.planName.trim(),
            durationUnit: term.length.unit,
            durationCount: term.length.count,
            priceP: term.priceP,
            joiningFeeP: 0,
            description: null,
            active: true,
            sortOrder: order,
            importId,
            createdAt: ts,
            updatedAt: ts,
          };
          db.plans.push(plan);
          plans.set(planKey(plan.name), plan);
          result.plans += 1;
        }
        const membership: Membership = {
          id: newId(),
          gymId: db.gym.gymId,
          memberId: member.id,
          planId: plan.id,
          planName: plan.name,
          priceP: notChased ? 0 : whole ? whole.paidP + whole.dueP : term.priceP,
          joiningFeeP: 0,
          listPriceP: plan.priceP,
          startsOn: term.startsOn,
          endsOn: term.endsOn,
          cancelled: false,
          notes: notChased ? `${IMPORT_NOTE}\n${NOT_CHASED_NOTE}, price ${formatINR(term.priceP)}` : IMPORT_NOTE,
          soldBy: null,
          importId,
          createdAt: ts + i,
          updatedAt: ts + i,
        };
        db.memberships.push(membership);
        if (planIds) planIds[i] = membership.id;
        result.memberships += 1;
        // R-1207 line 4: an archived member with a new plan that still runs may come back (logic/importSave.ts decides).
        if (member.archived && term.endsOn >= today) {
          const came = (result.cameWithPlan ??= []);
          const there = came.find((c) => c.id === member.id);
          if (there) there.startsOn = maxDate(there.startsOn, term.startsOn);
          else came.push({ id: member.id, fullName: member.fullName, startsOn: term.startsOn });
        }
        if (receiptP > 0) {
          db.payments.push({
            id: newId(),
            gymId: db.gym.gymId,
            memberId: member.id,
            membershipId: membership.id,
            amountP: receiptP,
            method: 'other',
            paidOn,
            receiptNo: nextImportReceiptNo(db.payments, paidOn, db.gym.receiptPrefix),
            reference: null,
            note: markedPaid ? MARKED_PAID_NOTE : IMPORT_NOTE,
            voided: false,
            voidReason: null,
            collectedBy: null,
            createdAt: ts + i,
            gstinAtSale: null,
            importId,
          });
          result.payments += 1;
        }
      });
      if (priceOnlyIds.size > 0) result.priceOnlyMemberIds = [...priceOnlyIds];
      return result;
    });
  }

  async cancelMembership(id: string, reason: string | null): Promise<Membership> {
    return this.update((db) => {
      const membership = db.memberships.find((m) => m.id === id);
      if (!membership) throw new NotFoundError('That membership');
      // Admin audit C7-26: a double tap cancels once (the reason was written twice).
      if (membership.cancelled) return { ...membership };
      membership.cancelled = true;
      // R-1390: the day of the cancel, for "written off" and for the past days of the Fees due line.
      membership.cancelledAt = this.now();
      if (reason) membership.notes = appendNote(membership.notes, `Cancelled: ${reason}`);
      membership.updatedAt = this.now();
      return { ...membership };
    });
  }

  async uncancelMembership(id: string): Promise<Membership> {
    return this.update((db) => {
      const membership = db.memberships.find((m) => m.id === id);
      if (!membership) throw new NotFoundError('That membership');
      if (!membership.cancelled) return { ...membership };
      // Admin audit C7-25: the cancelled plan was often replaced. Bringing it back on top of the
      // replacement made two plans for the same days and doubled the due.
      if (!isPtMembership(membership)) {
        const clash = db.memberships.find(
          (m) =>
            m.memberId === membership.memberId &&
            m.id !== membership.id &&
            !m.cancelled &&
            !isPtMembership(m) &&
            m.startsOn <= membership.endsOn &&
            m.endsOn >= membership.startsOn,
        );
        if (clash) {
          throw new Error(
            `This member already has a plan for these days (${clash.planName}, ${formatDay(clash.startsOn)} → ${formatDay(clash.endsOn)}). Cancel that one first if this is the right plan.`,
          );
        }
      }
      membership.cancelled = false;
      delete membership.cancelledAt;
      membership.notes = appendNote(membership.notes, 'Cancellation reversed.');
      membership.updatedAt = this.now();
      return { ...membership };
    });
  }

  // ------------------------------------------------------------ payments

  async recordPayment(input: RecordPaymentInput): Promise<Payment> {
    return this.update((db) => {
      if (!db.members.some((m) => m.id === input.memberId)) throw new NotFoundError('That member');
      // UAT F-08: a receipt is always for one of THIS member's memberships (the server's rule, 0021).
      if (!input.membershipId) throw new Error('Pick the membership this payment is for.');
      const membership = db.memberships.find((m) => m.id === input.membershipId);
      if (!membership) throw new NotFoundError('That membership');
      if (membership.memberId !== input.memberId) {
        throw new Error('That membership belongs to another member. Pick one of this member’s memberships.');
      }
      requireDay(input.paidOn, 'The payment date');

      // C7-1: this press was already saved. The push id (crm_push_log) only stops the SAME push
      // being saved twice; a second press is a new push with a new receipt, so the press itself
      // carries an id and is looked for here.
      const done = input.requestId ? db.payments.find((p) => p.requestId === input.requestId) : undefined;
      if (done) {
        if (done.amountP !== input.amountP || done.membershipId !== input.membershipId || done.memberId !== input.memberId) {
          throw new Error(alreadySavedWords(done.receiptNo));
        }
        return { ...done };
      }

      // UAT F-04, F-02, F-01 (checked after the press look-up above: a press already saved is
      // handed back, never refused as "more than is due" now that it is paid).
      failWith(receiptAmountProblem(input.amountP));
      failWith(receiptDateProblem(input.paidOn, this.today(), this.role));
      failWith(overDueProblem(input.amountP, unpaidForMembership(membership, db.payments)));

      const payment: Payment = {
        id: newId(),
        gymId: db.gym.gymId,
        memberId: input.memberId,
        membershipId: input.membershipId,
        amountP: input.amountP,
        method: input.method,
        paidOn: input.paidOn,
        receiptNo: this.receiptNoFor(db.payments, input.paidOn, db.gym.receiptPrefix),
        reference: input.reference,
        note: input.note,
        voided: false,
        voidReason: null,
        collectedBy: input.collectedBy,
        collectedByName: input.collectedByName ?? null,
        ...(input.requestId ? { requestId: input.requestId } : {}),
        ...(input.upiTo && input.method === 'upi' ? { upiTo: input.upiTo } : {}),
        ...this.offlineMark(),
        createdAt: this.now(),
        gstinAtSale: db.gym.gstin,
      };
      db.payments.push(payment);
      return { ...payment };
    });
  }

  /**
   * Void, never delete or edit. The row stays in the ledger with its receipt
   * number consumed, because a missing number in a receipt book is a question
   * from an auditor and a re-used one is worse.
   */
  async voidPayment(id: string, reason: string): Promise<Payment> {
    return this.update((db) => {
      const payment = db.payments.find((p) => p.id === id);
      if (!payment) throw new NotFoundError('That payment');
      // A double tap cancels once: the first reason stays (the server refuses a second change, 0021).
      if (payment.voided) return { ...payment };
      // UAT F-06: a cancel says why (the server's rule too).
      failWith(voidReasonProblem(reason));
      payment.voided = true;
      payment.voidReason = reason.trim();
      return { ...payment };
    });
  }

  // ------------------------------------------------------------ attendance

  async checkIn(
    memberId: string,
    day: DateISO,
    source: Visit['source'],
    today: DateISO,
  ): Promise<Visit> {
    return this.update((db) => {
      const member = db.members.find((m) => m.id === memberId);
      if (!member) throw new NotFoundError('That member');

      // Same guard the money paths get: a `type="date"` field hands over year 0002
      // without complaint, and a visit is what the at-risk list is computed from.
      requireDay(day, 'The visit date');
      requireDay(today, 'Today’s date');
      if (day > today) throw new FutureVisitError();

      const at = db.visits.findIndex((v) => v.memberId === memberId && v.visitedOn === day);
      if (at >= 0) {
        // F221 (D4): a visit by location becomes the desk's own; every other visit of that day stays as it is.
        db.visits[at] = takeOverNear(db.visits[at], source);
        return { ...db.visits[at] };
      }

      const visit: Visit = {
        id: newId(),
        gymId: db.gym.gymId,
        memberId,
        visitedOn: day,
        checkedInAt: this.now(),
        source,
      };
      // F123: a pass member's visit names the pass company it counts for (logic/passMembers.ts).
      const pass = passCompanyOfVisit({ visitedOn: day }, member);
      if (pass) visit.passCompany = pass;
      db.visits.push(visit);
      return { ...visit };
    });
  }

  // ------------------------------------------------------------ enquiries, expenses, freeze

  async createEnquiry(draft: EnquiryDraft): Promise<Enquiry> {
    return this.update((db) => {
      if (draft.followUpOn) requireDay(draft.followUpOn, 'The follow-up date');
      const done = draft.requestId ? db.enquiries.find((e) => e.requestId === draft.requestId) : undefined;
      if (done) return { ...done };
      const ts = this.now();
      const enquiry: Enquiry = {
        ...draft,
        id: newId(),
        gymId: db.gym.gymId,
        status: 'open',
        memberId: null,
        createdAt: ts,
        updatedAt: ts,
      };
      db.enquiries.push(enquiry);
      return { ...enquiry };
    });
  }

  async updateEnquiry(id: string, patch: EnquiryPatch): Promise<Enquiry> {
    return this.update((db) => {
      const enquiry = db.enquiries.find((e) => e.id === id);
      if (!enquiry) throw new NotFoundError('That enquiry');
      if (patch.followUpOn) requireDay(patch.followUpOn, 'The follow-up date');
      // R-978 G2: Approve or Decline on a request another desk already handled is refused (the cloud adapter re-runs
      // this on fresh data after a STALE, so the check also holds across two computers). Never stored.
      const { onlyIfOpen, ...rest } = patch;
      if (onlyIfOpen && enquiry.status !== 'open') {
        throw new Error('ALREADY_DONE: Another desk already approved or declined this request.');
      }
      // R-1207 (D18): the first answer about a friend's thank-you counts; a second desk never writes over it.
      if (rest.referral?.rewardGiven && referralOf(enquiry)?.rewardGiven) rest.referral = enquiry.referral;
      Object.assign(enquiry, rest, { updatedAt: this.now() });
      return { ...enquiry };
    });
  }

  async addExpense(draft: ExpenseDraft): Promise<Expense> {
    return this.update((db) => {
      requireDay(draft.spentOn, 'The date');
      if (!Number.isInteger(draft.amountP) || draft.amountP <= 0) {
        throw new Error('Type the amount spent.');
      }
      const done = draft.requestId ? db.expenses.find((e) => e.requestId === draft.requestId) : undefined;
      if (done) return { ...done };
      const expense: Expense = { ...draft, id: newId(), gymId: db.gym.gymId, createdAt: this.now() };
      db.expenses.push(expense);
      return { ...expense };
    });
  }

  async removeExpense(id: string): Promise<void> {
    return this.update((db) => {
      db.expenses = db.expenses.filter((e) => e.id !== id);
    });
  }

  // ------------------------------------------------------------ workout plans (18 Oct 2026)

  async saveWorkoutPlan(draft: WorkoutPlanDraft): Promise<WorkoutPlan> {
    return this.update((db) => {
      const { id, ...fields } = cleanDraft(draft);
      const existing = id ? db.workoutPlans.find((p) => p.id === id) : undefined;
      if (id && !existing) throw new NotFoundError('That workout plan');
      // Review fix: an edit replaces the whole plan, so a save over someone else's newer one
      // (another desk ticked members meanwhile) would drop their change. Refuse it instead.
      if (existing && draft.baseUpdatedAt != null && existing.updatedAt !== draft.baseUpdatedAt) {
        throw new Error('Someone else changed this plan while you had it open. Close it and open it again to see their changes.');
      }
      const ts = this.now();
      // An edit keeps when it was made and who made it (the server keeps those too, 0024).
      const plan: WorkoutPlan = existing
        ? { ...existing, ...fields, updatedAt: Math.max(ts, existing.updatedAt + 1) }
        : {
            ...fields,
            id: newId(),
            gymId: db.gym.gymId,
            withdrawn: false,
            createdAt: ts,
            updatedAt: ts,
            createdBy: draft.createdBy ?? null,
            createdByName: draft.createdByName ?? null,
          };
      const problem = workoutPlanProblem(fields, plan);
      if (problem) throw new Error(problem);
      db.workoutPlans = existing ? db.workoutPlans.map((p) => (p.id === plan.id ? plan : p)) : [...db.workoutPlans, plan];
      return clone(plan);
    });
  }

  async withdrawWorkoutPlan(id: string): Promise<WorkoutPlan> {
    return this.update((db) => {
      const plan = db.workoutPlans.find((p) => p.id === id);
      if (!plan) throw new NotFoundError('That workout plan');
      if (!plan.withdrawn) Object.assign(plan, { withdrawn: true, updatedAt: Math.max(this.now(), plan.updatedAt + 1) });
      return clone(plan);
    });
  }

  async extendMembership(id: string, days: number, reason: string, pause?: { from: DateISO; to: DateISO }, seenEndsOn?: DateISO): Promise<Membership> {
    return this.update((db) => {
      const membership = db.memberships.find((m) => m.id === id);
      if (!membership) throw new NotFoundError('That membership');
      // Same rule as the button on the member's page: only the plan that ends last, and never a
      // cancelled one. Extending an earlier term under a queued renewal makes the two overlap and
      // gives the member nothing; extending a cancelled one gives days on a plan that is not on.
      if (membership.cancelled) {
        throw new Error(
          'This plan is cancelled. Undo the cancel first, or add the days to their current plan.',
        );
      }
      // R-1182: Approve of a pause, and another desk answered the same request a second ago (online this runs again on the
      // newest records): its mark is in the notes already, so the days are not added a second time.
      const mark = markInReason(reason);
      if (mark && (membership.notes ?? '').includes(mark)) return { ...membership };
      // R-1207 (D18): a friend's thank-you that another desk gave, or answered, a second ago: no day is added again.
      const friend = friendMarkIn(reason);
      const e = friend ? db.enquiries.find((x) => friendMarkOf(x.id) === friend && referralOf(x)?.memberId === membership.memberId) : undefined;
      if (e && (referralOf(e)?.rewardGiven || alreadyRewarded(db.memberships, db.enquiries, membership.memberId, e))) return { ...membership };
      // R-1367 (A-34): the desk gives days on the last day it SEES. When another desk moved that day a moment ago (online this
      // runs again on the newest records), the same freeze would count twice: stop, and let the person look.
      if (seenEndsOn && membership.endsOn !== seenEndsOn) {
        throw new Error(`${PLAN_CHANGED_START} It now ends on ${formatDay(membership.endsOn)}. Look at it, then add the days again if they are still needed.`);
      }
      // Gym plans and PT packs run side by side (logic/pt.ts), so they never block each other. Only a
      // later GYM plan blocks a gym plan. A PT pack is never blocked: packs may overlap (sessions are
      // counted per pack and used oldest first), and extending an old pack under a new one is exactly
      // how its unused paid sessions get time to be used.
      const later =
        !isPtMembership(membership) &&
        db.memberships.some(
          (m) =>
            m.memberId === membership.memberId &&
            m.id !== membership.id &&
            !m.cancelled &&
            m.endsOn > membership.endsOn &&
            !isPtMembership(m),
        );
      if (later) {
        throw new Error(
          'This member has a later plan. Add the days to the plan that ends last.',
        );
      }
      if (!Number.isInteger(days) || days < 1 || days > 365) {
        throw new Error('Days must be a whole number from 1 to 365.');
      }
      // R-1201 (D1): read before the notes and `extraDaysAt` change: a freeze that stands only there moves into the list now.
      const rows = freezesOf(membership);
      const before = membership.endsOn;
      membership.endsOn = addDays(membership.endsOn, days);
      membership.notes = appendNote(membership.notes, `+${days} days (${reason.trim() || 'extra days'}): ${before} -> ${membership.endsOn}`);
      const ts = this.now();
      // R-1182: when, and how many: a pause asked in the app is then not given a second time without a question.
      membership.extraDaysAt = ts;
      membership.extraDays = days;
      if (!isGiftReason(reason)) {
        const today = this.today();
        rows.push({ at: ts, ...(pause ?? { from: today, to: addDays(today, days) }), app: Boolean(pause) });
      }
      if (rows.length > 0) membership.freezes = keptFreezes(rows);
      membership.updatedAt = ts;
      return { ...membership };
    });
  }

  async markPauseByHand(membershipId: string, requestId: string, pause?: { from: DateISO; to: DateISO }): Promise<Membership> {
    return this.update((db) => {
      const membership = db.memberships.find((m) => m.id === membershipId);
      if (!membership) throw new NotFoundError('That membership');
      if (membership.cancelled) {
        throw new Error('This plan is cancelled. Undo the cancel first, or add the days to their current plan.');
      }
      const mark = requestMark(requestId);
      // The first tap was saved and its answer was lost: the mark is there already.
      if ((membership.notes ?? '').includes(mark)) return { ...membership };
      // R-1201 (D1): the days given by hand WERE this pause, so its own days take their place: one pause, one freeze.
      const rows = freezesOf(membership);
      membership.notes = appendNote(membership.notes, `Pause given by hand (${mark})`);
      const ts = this.now();
      if (pause) {
        // Never before `extraDaysAt`: with a slow clock here, `freezesOf` would read the replaced freeze from the notes again.
        const own = { at: Math.max(ts, membership.extraDaysAt ?? 0), ...pause, app: true };
        const i = rows.findIndex((f) => !f.app && f.at === membership.extraDaysAt);
        membership.freezes = keptFreezes(i < 0 ? [...rows, own] : rows.map((f, n) => (n === i ? own : f)));
      }
      membership.updatedAt = ts;
      return { ...membership };
    });
  }

  /**
   * R-250 (owner, 31 Oct 2026): move the start of a plan that has not started yet. A plan sold with a
   * future start could not be changed; Edit on the member page changes only the joining date. The
   * plan keeps its length (the last day moves by the same days) and a note records the move.
   */
  async moveMembershipStart(id: string, newStart: DateISO): Promise<Membership> {
    return this.update((db) => {
      const membership = db.memberships.find((m) => m.id === id);
      if (!membership) throw new NotFoundError('That membership');
      requireDay(newStart, 'The new start date');
      const plan = db.plans.find((p) => p.id === membership.planId) ?? null;
      const problem = moveStartProblem(membership, newStart, this.today(), db.memberships, plan);
      if (problem) throw new Error(problem);
      const before = membership.startsOn;
      membership.endsOn = movedEndDate(membership, newStart, plan);
      membership.startsOn = newStart;
      membership.notes = appendNote(membership.notes, `Start moved: ${before} -> ${newStart}`);
      membership.updatedAt = this.now();
      return { ...membership };
    });
  }

  async snoozeFeeDue(id: string, day: DateISO, who: { id: string | null; name: string | null }): Promise<Membership> {
    return this.update((db) => {
      const i = db.memberships.findIndex((m) => m.id === id);
      const membership = i >= 0 ? db.memberships[i] : undefined;
      if (!membership) throw new NotFoundError('That plan');
      if (!snoozeAllowed(day, this.today(), membership.endsOn)) throw new Error(FEE_DUE_WORDS.badDay);
      const next = applySnooze(membership, day, who, this.now());
      db.memberships[i] = next;
      return { ...next };
    });
  }

  async setDueOn(id: string, day: DateISO, who: { id: string | null; name: string | null }, owner: boolean): Promise<Membership> {
    return this.update((db) => {
      const i = db.memberships.findIndex((m) => m.id === id);
      const membership = i >= 0 ? db.memberships[i] : undefined;
      if (!membership) throw new NotFoundError('That plan');
      const problem = dueDayProblem(membership, day, this.today(), owner);
      if (problem) throw new Error(problem);
      const next = withMovedDueOn(membership, day, who, this.now());
      db.memberships[i] = next;
      return { ...next };
    });
  }

  // ------------------------------------------------------------ PT sessions

  async markPtSession(membershipId: string, day: DateISO, today: DateISO): Promise<Membership> {
    return this.update((db) => {
      requireDay(day, 'The session date');
      requireDay(today, 'Today’s date');
      if (day > today) {
        throw new Error('You can’t mark a session for a day that hasn’t happened yet.');
      }
      const membership = db.memberships.find((m) => m.id === membershipId);
      if (!membership) throw new NotFoundError('That plan');
      if (!isPtMembership(membership)) throw new Error('This plan has no PT sessions.');
      if (membership.cancelled) throw new Error('This PT plan was cancelled.');
      if (day < membership.startsOn) {
        throw new Error('This PT plan had not started on that day.');
      }
      if (day > membership.endsOn) {
        // A session after the last day is a free session; the owner gives days back with Extend.
        throw new Error(
          `This PT plan ended on ${formatDay(membership.endsOn)}. The owner can extend it (Freeze / extra days).`,
        );
      }
      const days = ptDays(membership);
      // One session a day: a double tap at the desk must not use up two.
      if (days.includes(day)) return { ...membership };
      const total = ptTotal(membership);
      if (days.length >= total) {
        throw new Error(
          `All ${total} PT sessions are used. Renew the PT plan first.`,
        );
      }
      membership.ptLog = [...days, day].sort();
      membership.updatedAt = this.now();
      return { ...membership };
    });
  }

  async undoPtSession(membershipId: string, day: DateISO): Promise<Membership> {
    return this.update((db) => {
      requireDay(day, 'The session date');
      const membership = db.memberships.find((m) => m.id === membershipId);
      if (!membership) throw new NotFoundError('That plan');
      if (!isPtMembership(membership)) throw new Error('This plan has no PT sessions.');
      const days = ptDays(membership);
      // Nothing on that day (a double tap on Undo): a quiet no-op, never a second session gone.
      if (!days.includes(day)) return { ...membership };
      membership.ptLog = days.filter((d) => d !== day);
      membership.updatedAt = this.now();
      return { ...membership };
    });
  }

  async undoCheckIn(memberId: string, day: DateISO): Promise<void> {
    return this.update((db) => {
      requireDay(day, 'The visit date');
      // Filtered on BOTH keys. Dropping either one deletes a member's whole
      // attendance history, or everybody's attendance for the day, from what the
      // desk thinks is a single undo.
      db.visits = db.visits.filter((v) => !(v.memberId === memberId && v.visitedOn === day));
    });
  }
}

// ---------------------------------------------------------------- helpers

/**
 * A plan's PT fields as they are saved: sessions a whole number from 1 to PT_MAX_SESSIONS (or null
 * for a gym plan), the trainer trimmed. Only the fields the caller sent: a patch without them
 * leaves an old plan exactly as it was (no `ptSessions: null` added to a plan nobody touched).
 */
function cleanPtFields(p: Partial<Pick<Plan, 'ptSessions' | 'trainer'>>): Partial<Pick<Plan, 'ptSessions' | 'trainer'>> {
  const out: Partial<Pick<Plan, 'ptSessions' | 'trainer'>> = {};
  if ('ptSessions' in p) {
    const n = p.ptSessions;
    if (n === null || n === undefined || n === 0) out.ptSessions = null;
    else if (!Number.isInteger(n) || n < 1 || n > PT_MAX_SESSIONS) {
      throw new Error(
        `PT sessions must be a whole number from 1 to ${PT_MAX_SESSIONS}.`,
      );
    } else out.ptSessions = n;
  }
  if ('trainer' in p) out.trainer = cleanTrainer(p.trainer);
  return out;
}

export { looksLikePt, similarPlanName };

/**
 * R-1065: "Undo this import" took receipts of `goneP` off an old plan. A "Not chased" plan's price is
 * what was paid on it, so it goes down with them. A plan a later file made owed again goes back to the
 * last balance another import gave; with none left it is "Not chased" again and owes nothing.
 */
function undoOldPlanPrice(m: Membership, importId: string, goneP: Paise, payments: readonly Payment[]): void {
  if (!m.owedAgain) {
    if (goneP > 0 && notChasedLine(m.notes) !== null) m.priceP = Math.max(0, m.priceP - goneP);
    return;
  }
  const { line, balances } = m.owedAgain;
  if (goneP <= 0 && !balances.some((b) => b.importId === importId)) return;
  const left = balances
    .filter((b) => b.importId !== importId)
    .map((b) => (b.counts.includes(importId) ? { ...b, priceP: Math.max(0, b.priceP - goneP) } : b));
  const last = left[left.length - 1];
  const receiptsP = payments.filter((p) => p.membershipId === m.id && !p.voided).reduce((t, p) => t + p.amountP, 0);
  if (last) {
    m.priceP = Math.max(last.priceP, receiptsP);
    m.owedAgain = { line, balances: left };
    return;
  }
  m.priceP = receiptsP;
  m.notes = appendNote(m.notes, line);
  delete m.owedAgain;
}

/**
 * R-1065: a plan is asked about as a whole. When another row of the same plan (the same match
 * `importTerms` uses) says anything about paying, its price-only rows stop being price-only, so a part
 * payment is never marked as paid in full. Run on the whole file, before it is cut into parts;
 * running it twice is safe.
 *
 * It also tells every row of a plan what the whole file says is still due (`planInFile`), so the order
 * of the rows, and the parts a big file is saved in, change nothing. PURE.
 */
export function settlePriceOnly(items: readonly ImportTermItem[]): ImportTermItem[] {
  const byPhone = new Map<string, ImportTermItem['term'][]>();
  for (const { phone, term } of items) {
    const list = byPhone.get(phone);
    if (list) list.push(term);
    else byPhone.set(phone, [term]);
  }
  const near = (a: DateISO, b: DateISO) => Math.abs(diffDays(a, b)) <= 3;
  return items.map((item) => {
    const { term } = item;
    const all = byPhone.get(item.phone)!;
    if (all.length < 2) return item;
    const rows = all.filter((o) => near(o.startsOn, term.startsOn) && near(o.endsOn, term.endsOn) && similarPlanName(o.planName, term.planName));
    const answered = !!term.priceOnly && rows.some((o) => o.moneySaid || o.paidP > 0 || o.dueP != null);
    // A part of the file never reads again what the whole file already said.
    let planInFile = term.planInFile;
    const read = planInFile || rows.length < 2 ? null : readPlanRows(rows);
    if (read) planInFile = { paidP: read.paidP, dueP: read.dueP, totalP: read.totalP, payP: read.pays.get(term) ?? 0 };
    if (!answered && !planInFile) return item;
    return { ...item, term: { ...term, ...(answered ? { priceOnly: false } : {}), ...(planInFile ? { planInFile } : {}) } };
  });
}

/** C7-1: the same press came again with different numbers: say what was already saved. */
function alreadySavedWords(receiptNo: string | null): string {
  return receiptNo
    ? `Your earlier entry was saved just now (receipt ${receiptNo}). Check the member’s page before you take money again.`
    : "Your earlier entry was saved just now. Check the member’s page before you do it again.";
}

/** Throw the words of a rule that failed (receiptRules.ts); nothing when it passed. */
function failWith(problem: string | null): void {
  if (problem) throw new Error(problem);
}

/** UAT F-07: a price and joining fee, when given, are whole paise, zero or more. */
function requirePrices(p: { priceP?: unknown; joiningFeeP?: unknown }): void {
  if ('priceP' in p && p.priceP !== undefined) failWith(priceProblem(p.priceP, 'price'));
  if ('joiningFeeP' in p && p.joiningFeeP !== undefined) failWith(priceProblem(p.joiningFeeP, 'joining fee'));
}

function appendNote(existing: string | null, line: string): string {
  return existing ? `${existing}\n${line}` : line;
}

/**
 * Refuse a day that is not real, or that is outside any century a gym trades in.
 * Called before anything is written, because a bad date does not just store badly:
 * `nextReceiptNo` derives the financial-year series from it.
 */
function requireDay(value: DateISO, what: string): DateISO {
  if (!isValidDateISO(value) || value < EARLIEST_DATE || value > LATEST_DATE) {
    throw new InvalidDateError(what);
  }
  return value;
}

export function emptySnapshot(now: number, gymName = 'My Gym'): CrmSnapshot {
  return {
    gym: {
      gymId: newId(),
      name: gymName,
      joinCode: randomJoinCode(),
      phone: null,
      address: null,
      gstin: null,
      createdAt: now,
    },
    members: [],
    plans: [],
    memberships: [],
    payments: [],
    visits: [],
    enquiries: [],
    expenses: [],
    workoutPlans: [],
  };
}

export function randomJoinCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I/O/0/1 — read aloud at a desk
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

/**
 * Guard against a hand-edited or partially-written blob missing whole collections, or one saved
 * before a collection existed (enquiries and expenses arrived on 15 Oct 2026, workout plans on 18 Oct).
 */
export function normalizeSnapshot(s: CrmSnapshot): CrmSnapshot {
  return {
    gym: s.gym,
    members: (s.members ?? []).map(normalizeMember),
    plans: s.plans ?? [],
    memberships: s.memberships ?? [],
    payments: s.payments ?? [],
    visits: s.visits ?? [],
    enquiries: s.enquiries ?? [],
    expenses: s.expenses ?? [],
    workoutPlans: s.workoutPlans ?? [],
  };
}

/**
 * A member as every screen expects it. A member saved before batches existed has no `batch`: it
 * reads as null (no batch), and a stray spelling ("  Morning   6-8 ") is cleaned. The cloud copy
 * builds its snapshot through this too, so its before/after copies agree and an action never
 * re-sends every untouched member just because one side gained `batch: null`.
 */
export function normalizeMember(m: Member): Member {
  return { ...m, batch: normalizeBatch(m.batch) };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
