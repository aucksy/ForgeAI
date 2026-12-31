/**
 * Offline front desk, step 3 (owner #7, decided 18 Oct 2026; built 24 Oct 2026): the things a desk
 * did with NO internet, kept on this device until they reach the server.
 *
 * What can wait here: check-ins (step 2 kept them inside the saved copy; they moved here), new
 * members, changes to a member's details, payments (dues), and plans sold with their payment
 * (renewals, new plans). Everything else waits for the internet (cloud.ts, OFFLINE_SAVE_WORDS).
 *
 * Each item holds the exact records the desk made (a payment with its id and its printed receipt
 * number), so what is sent later is what was shown and printed. Sending the same item twice can
 * never save twice: every record goes by its own id, the server takes the same record again as a
 * resend (0021: "Sending the same receipt again is fine"), and the item's id is also its push id
 * (0011: the same push id answers with the version it already got).
 *
 * Kept where: IndexedDB, database `forgeai-outbox`, ONE document per gym (by gym id, not by the
 * sign-in key), so signing out, a key that stops working, or a new sign-in never loses an unsent
 * payment: the next sign-in to the same gym on this device sends it. Another gym never sees it.
 * Every change is one read-change-write inside a single IndexedDB transaction, so two tabs on the
 * same desk never overwrite each other's items (nor take the same receipt number).
 *
 * Member ids: the panel makes every record's id itself (a random UUID, online too) and the server
 * keeps it. A member added offline therefore keeps its id when sent: the payments and check-ins
 * made for them offline already point at the right member, and nothing has to be renamed.
 */
import type { CrmSnapshot } from './adapter';
import type { CrmRecord } from './cloud';
import { takeOverNear } from '../logic/checkinSpot';
import { dateISOFromEpoch, formatDay } from '../logic/dates';
import { findDuplicatePhone } from '../logic/members';
import { formatINR } from '../logic/money';
import { twoPlansNote } from '../logic/planRequests';
import { passFields, samePass, settlePassVisits } from '../logic/passMembers';
import { isPtMembership } from '../logic/pt';
import type { Member, MemberDraft, Membership, Payment, Visit } from '../types';

/**
 * `push` (review MUST, 24 Oct 2026): an ONLINE payment or sale whose save got no answer (the server
 * may or may not have it). It is kept here with the very push id it was sent with, so it survives a
 * reload and is sent again exactly once: the server answers a push id it already has with its
 * version (0011), and refuses one it never took as STALE, which proves it never landed.
 */
export type OutboxKind = 'checkIn' | 'member' | 'memberEdit' | 'payment' | 'sale' | 'push';

/** Who was signed in when money was taken (the receipt's "Taken by"). */
export interface TakenBy {
  staffId: string;
  name: string;
}

export interface OutboxItem {
  /** A UUID: the item's id and the push id it is sent with (never saved twice, 0011). */
  id: string;
  kind: OutboxKind;
  /** Epoch ms when the desk did it. */
  at: number;
  memberId: string;
  /** The records as the desk made them (shown on screen until sent). */
  records: CrmRecord[];
  /** memberEdit: only the fields the desk changed, and the member's `updatedAt` it changed them on. */
  patch?: Partial<MemberDraft>;
  baseUpdatedAt?: number;
  /** memberEdit: those fields as they were when the edit started (merged field by field when sent). */
  baseValues?: Record<string, unknown>;
  /** memberEdit: those fields as an earlier save with no answer sent them. It may have reached the gym, or not. */
  sentValues?: Record<string, unknown>;
  /** memberEdit (R-829): the pass company the owner picked by mistake; its earlier visits move to the new one. */
  moveFrom?: string;
  /** push: the version the push was built on. */
  base?: number;
  /** payment / sale / push: who took the money (null: no person, an old owner key). */
  takenBy?: TakenBy | null;
  /**
   * Set when the server refused it (plain words). Money is never dropped: the item stays on this
   * device and in the banner (never in the totals), and is tried again on the next start or when
   * someone taps "Try sending again". `heldAt`: when it was refused.
   */
  held?: string | null;
  heldAt?: number;
  /** R-1183 (D5): held because its member is neither on the server nor waiting here (memberMissingWords). */
  memberMissing?: boolean;
  /** sale: the member's name when it was sold, so the bar can still name them if they are gone. */
  memberName?: string;
  /**
   * Not refused, just not sent yet, with the reason (the desk's clock was ahead; another person took
   * the money). It stays in the totals and is tried again on every look.
   */
  waitReason?: string | null;
}

/** This device's own receipt series for one gym (logic/receipts.ts, offlineReceiptNo). */
export interface DeskSeries {
  no: number;
  deviceId: string;
  claimedAt: number;
}

/** A one-line note for the desk after sending (a duplicate mobile, a change another device made). */
export interface OutboxNote {
  id: string;
  at: number;
  memberId: string;
  text: string;
}

export interface OutboxDoc {
  v: 1;
  gymId: string;
  items: OutboxItem[];
  desk: DeskSeries | null;
  notes: OutboxNote[];
  /** Highest offline receipt number used, per `${deskNo}:${short year}` (also across tabs). */
  seq: Record<string, number>;
}

export interface OutboxStore {
  load(gymId: string): Promise<OutboxDoc>;
  /**
   * Read, change, write in ONE transaction. `change` must be synchronous; returning null leaves the
   * document as it is. Resolves to the document now kept and whether it changed.
   */
  update(gymId: string, change: (doc: OutboxDoc) => OutboxDoc | null): Promise<{ doc: OutboxDoc; changed: boolean }>;
}

export function emptyOutbox(gymId: string): OutboxDoc {
  return { v: 1, gymId, items: [], desk: null, notes: [], seq: {} };
}

/** A kept document that can be used (this shape, this gym), else an empty one. Never throws. PURE. */
export function usableOutbox(raw: unknown, gymId: string): OutboxDoc {
  if (!raw || typeof raw !== 'object') return emptyOutbox(gymId);
  const d = raw as Partial<OutboxDoc>;
  if (d.v !== 1 || d.gymId !== gymId || !Array.isArray(d.items)) return emptyOutbox(gymId);
  const desk =
    d.desk && typeof d.desk === 'object' && Number.isInteger(d.desk.no) && d.desk.no > 0 && typeof d.desk.deviceId === 'string' ? d.desk : null;
  return {
    v: 1,
    gymId,
    items: d.items.filter((i) => i && typeof i.id === 'string' && Array.isArray(i.records)),
    desk,
    notes: Array.isArray(d.notes) ? d.notes : [],
    seq: d.seq && typeof d.seq === 'object' ? d.seq : {},
  };
}

/** Kept in memory: tests, and a browser without IndexedDB (nothing survives a reload there). */
export function memoryOutbox(): OutboxStore & { docs: Map<string, OutboxDoc> } {
  const docs = new Map<string, OutboxDoc>();
  const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  return {
    docs,
    async load(gymId) {
      return copy(docs.get(gymId) ?? emptyOutbox(gymId));
    },
    async update(gymId, change) {
      const cur = copy(docs.get(gymId) ?? emptyOutbox(gymId));
      const next = change(cur);
      if (next) docs.set(gymId, copy(next));
      return { doc: copy(next ?? cur), changed: next !== null };
    },
  };
}

const DB = 'forgeai-outbox';
const STORE = 'gyms';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('the waiting list on this device could not be opened'));
  });
}

/** The browser's own store (IndexedDB). Survives closing the tab, a restart and signing out. */
export function browserOutbox(): OutboxStore | undefined {
  if (typeof indexedDB === 'undefined') return undefined;
  const run = (gymId: string, change: ((doc: OutboxDoc) => OutboxDoc | null) | null) =>
    openDb().then(
      (db) =>
        new Promise<{ doc: OutboxDoc; changed: boolean }>((resolve, reject) => {
          const t = db.transaction(STORE, change ? 'readwrite' : 'readonly');
          const s = t.objectStore(STORE);
          let out: { doc: OutboxDoc; changed: boolean } = { doc: emptyOutbox(gymId), changed: false };
          const req = s.get(gymId);
          req.onsuccess = () => {
            const cur = usableOutbox(req.result, gymId);
            out = { doc: cur, changed: false };
            if (!change) return;
            // Synchronous, inside the same transaction: another tab's write waits for this one.
            const next = change(cur);
            if (next) {
              s.put(next, gymId);
              out = { doc: next, changed: true };
            }
          };
          t.oncomplete = () => {
            db.close();
            resolve(out);
          };
          t.onerror = (ev) => {
            db.close();
            reject(requestError(ev) ?? t.error ?? new Error('the waiting list on this device was not saved'));
          };
          t.onabort = () => {
            db.close();
            reject(t.error ?? new Error('the waiting list on this device was not saved'));
          };
        }),
    );
  return {
    async load(gymId) {
      return (await run(gymId, null)).doc;
    },
    update(gymId, change) {
      return run(gymId, change);
    },
  };
}

// ---------------------------------------------------------------- what a signed-out device still holds (R-1363)

/** What this device holds for one gym. Counts only: it is shown to people who are not signed in. */
export interface LeftHere {
  gymId: string;
  /** Everything not on the server yet, the refused things too. */
  things: number;
  /** Of those, the payments (the cancel of a receipt is none). */
  payments: number;
}

/** One row for each gym with something left in these kept documents. PURE. */
export function leftHereOf(docs: readonly unknown[]): LeftHere[] {
  return docs.flatMap((raw) => {
    const gymId = raw && typeof raw === 'object' ? (raw as { gymId?: unknown }).gymId : null;
    if (typeof gymId !== 'string' || !gymId) return [];
    const { items } = usableOutbox(raw, gymId);
    return items.length > 0 ? [{ gymId, things: items.length, payments: items.filter((i) => moneyIn(i).pay !== undefined).length }] : [];
  });
}

/** What this browser still holds, for any gym. Reads only. A browser that cannot tell: nothing (the page stays as it was). */
export async function browserLeftHere(): Promise<LeftHere[]> {
  if (typeof indexedDB === 'undefined') return [];
  try {
    const db = await openDb();
    try {
      return leftHereOf(
        await new Promise<unknown[]>((resolve, reject) => {
          const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
          req.onsuccess = () => resolve(req.result as unknown[]);
          req.onerror = () => reject(req.error ?? new Error('the waiting list on this device could not be read'));
        }),
      );
    } finally {
      db.close();
    }
  } catch (e) {
    console.warn('[offline desk] could not read what this device still holds', e);
    return [];
  }
}

// ---------------------------------------------------------------- a full browser (R-947)

/**
 * The protection of a full desk computer, ON since R-1316 (his yes of 26 Dec 2026, for this part only). cloud.ts gives
 * new money and members room (updateWithRoom), and savedCopy.ts writes the new offline copy before the old one goes. The
 * warning screens of R-947 still wait for his yes, so deskGaps.ts and storageBudget.ts are imported by no screen
 * (test/crm/r947Protection.test.ts pins all of this). false: the desk as it was before R-947.
 */
export const R947_FULL_BROWSER = true;

/**
 * The error of the IndexedDB request that failed (R-1316). Inside a transaction's `onerror` its own `error` is still
 * empty, so "this device is full" came out as a general error and nothing made room. PURE.
 */
export function requestError(ev: unknown): unknown {
  return (ev as { target?: { error?: unknown } | null } | null | undefined)?.target?.error ?? null;
}

/** Is this failure "the browser is full" (every browser's spelling)? PURE. */
export function isQuotaError(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false;
  const { name, message, code } = e as { name?: unknown; message?: unknown; code?: unknown };
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22 || code === 1014) return true;
  return typeof message === 'string' && /quota|NS_ERROR_DOM_QUOTA_REACHED/i.test(message);
}

/** R-1316: how long updateWithRoom waits before each new try, in milliseconds. */
export const ROOM_WAITS: readonly number[] = [300, 1000, 3000];

export interface Room {
  /** Take away something that can be had again (the offline copy of the gym). */
  make(): Promise<void>;
  /** Even that was not enough: put it back, so the desk is not worse off than before. */
  putBack(): Promise<void>;
  pause(ms: number): Promise<void>;
}

/**
 * R-1316 (R-947): put something NEW on the waiting list of a FULL browser. When it does not fit, `room.make` takes the
 * offline copy of the gym away and the change is tried again: at once, and after each wait of ROOM_WAITS, because a
 * browser may give the room of a deleted record back a moment later. `change` starts each time from what is on the
 * device, so nothing is kept two times. When nothing helps, the copy is put back and the last failure goes up: the desk
 * is told that the payment was not kept (never a silent drop). Only for a new item: a removal, a mark or a note is not
 * worth the copy, and it must not hold up the desk (cloud.ts changeOutbox).
 */
export async function updateWithRoom(
  store: OutboxStore,
  gymId: string,
  change: (doc: OutboxDoc) => OutboxDoc | null,
  room: Room,
): Promise<{ doc: OutboxDoc; changed: boolean }> {
  let last: unknown;
  try {
    return await store.update(gymId, change);
  } catch (e) {
    if (!isQuotaError(e)) throw e;
    last = e;
  }
  console.warn('[offline desk] this device is full: the offline copy of the gym is removed to keep the waiting list', last);
  try {
    await room.make();
  } catch (roomErr) {
    console.warn('[offline desk] the offline copy could not be removed', roomErr);
    throw last;
  }
  for (const ms of [0, ...ROOM_WAITS]) {
    if (ms > 0) await room.pause(ms);
    try {
      return await store.update(gymId, change);
    } catch (e) {
      last = e;
      if (!isQuotaError(e)) break;
    }
  }
  await room.putBack();
  throw last;
}

// ---------------------------------------------------------------- the desk's receipt series number

/**
 * Each device claims its desk number (D1, D2 ...) ONCE, while online, as a record the server already
 * keeps: an enquiry record with the id `deskseries-<n>` (0013 lets the owner and the front desk save
 * enquiries; no server function reads them, and the panel never shows these: buildSnapshot leaves
 * them out). The server takes one push at a time per gym and refuses a push built on an old version
 * (STALE), so two devices claiming at once can never both get the same number: the second pulls,
 * sees the first one's claim and takes the next. Claims are never deleted (the server refuses to
 * delete an enquiry), so a number is never given out twice, even after a device is wiped.
 */
export const DESK_CLAIM_PREFIX = 'deskseries-';

export function isDeskClaim(id: string): boolean {
  return id.startsWith(DESK_CLAIM_PREFIX);
}

export function deskClaimId(no: number): string {
  return `${DESK_CLAIM_PREFIX}${no}`;
}

/** The first number no device of this gym has claimed. PURE. */
export function nextDeskNo(ids: Iterable<string>): number {
  let highest = 0;
  for (const id of ids) {
    if (!isDeskClaim(id)) continue;
    const n = Number(id.slice(DESK_CLAIM_PREFIX.length));
    if (Number.isInteger(n) && n > highest) highest = n;
  }
  return highest + 1;
}

export function deskClaimRecord(no: number, deviceId: string, at: number, gymId: string): CrmRecord {
  const id = deskClaimId(no);
  return { k: 'enquiry', id, d: { id, gymId, deskSeries: no, deviceId, claimedAt: at } };
}

/** The device that holds claim `no`, from the rows, or null when nobody claimed it. PURE. */
export function deskClaimOwner(enquiries: Map<string, unknown>, no: number): string | null {
  const d = enquiries.get(deskClaimId(no)) as { deviceId?: unknown } | undefined;
  return d && typeof d.deviceId === 'string' ? d.deviceId : null;
}

// ---------------------------------------------------------------- what the screens show

const LIST = { member: 'members', membership: 'memberships', payment: 'payments', visit: 'visits' } as const;
type ListKind = keyof typeof LIST;

function isListKind(k: string): k is ListKind {
  return k in LIST;
}

/**
 * R-1183 (D1): the ids of what is NOT SAVED: refused by the server, or behind a new member the server refused
 * (their plan and payment are never sent for nobody). Never in a total, never "waiting to send". PURE.
 */
export function stuckIds(items: readonly OutboxItem[]): Set<string> {
  const refused = new Set(items.filter((i) => i.held && i.kind === 'member').map((i) => i.memberId));
  return new Set(items.filter((i) => i.held || refused.has(i.memberId)).map((i) => i.id));
}

/** Money (or a plan with nothing paid: `amountP` 0) taken on this device that is not saved. */
export interface HeldMoney {
  memberId: string;
  memberName: string;
  amountP: number;
  at: number;
  /** A plan was sold with it. */
  plan: boolean;
  receiptNo: string | null;
}

/** R-1261: this item only cancels a receipt: it takes no money and sells no plan. PURE. */
export function isReceiptCancel(i: OutboxItem): boolean {
  return i.kind === 'push' && i.records.length > 0 && i.records.every((r) => r.k === 'payment' && !r.x && (r.d as Payment | null)?.voided === true);
}

/** The payment and the plan an item carries, if any (the cancel of a receipt carries none). PURE. */
function moneyIn(i: OutboxItem): { pay: Payment | undefined; plan: boolean } {
  return {
    pay: isReceiptCancel(i) ? undefined : (i.records.find((r) => r.k === 'payment' && !r.x)?.d as Payment | undefined),
    plan: i.records.some((r) => r.k === 'membership' && !r.x),
  };
}

/** The item carries money or a plan. PURE. */
export function carriesMoneyOrPlan(i: OutboxItem): boolean {
  const m = moneyIn(i);
  return Boolean(m.pay) || m.plan;
}

/** The name kept on this device for a member (a refused new member is not in the records). PURE. */
export function nameOnDevice(items: readonly OutboxItem[], memberId: string): string | undefined {
  for (const i of items) {
    if (i.memberId !== memberId) continue;
    const m = i.records.find((r) => r.k === 'member' && !r.x)?.d as Member | undefined;
    const name = m?.fullName || i.memberName;
    if (name) return name;
  }
  return undefined;
}

/** R-1183 (D1): one line for each payment and each plan on this device that is not saved. PURE. */
export function heldMoneyOf(items: readonly OutboxItem[], nameOf: (memberId: string) => string | undefined = () => undefined): HeldMoney[] {
  const stuck = stuckIds(items);
  return items
    .filter((i) => stuck.has(i.id) && carriesMoneyOrPlan(i))
    .map((i) => {
      const { pay, plan } = moneyIn(i);
      return {
        memberId: i.memberId,
        memberName: nameOnDevice(items, i.memberId) ?? nameOf(i.memberId) ?? 'A member',
        amountP: Number(pay?.amountP) || 0,
        at: i.at,
        plan,
        receiptNo: pay && typeof pay.receiptNo === 'string' ? pay.receiptNo : null,
      };
    });
}

/** A new member the server refused, still on this device: `amountP` is the money taken for them that is not saved. */
export interface RefusedMember {
  memberId: string;
  name: string;
  /** E.164, as the desk typed it. */
  phone: string;
  amountP: number;
}

/** R-1183 (D7): the refused new members on this device, for the warning before the same person is added again. PURE. */
export function refusedMembersOf(items: readonly OutboxItem[]): RefusedMember[] {
  const money = heldMoneyOf(items);
  return items
    .filter((i) => i.held && i.kind === 'member')
    .flatMap((i): RefusedMember[] => {
      const m = i.records.find((r) => r.k === 'member' && !r.x)?.d as Member | undefined;
      if (!m?.phone) return [];
      const amountP = money.filter((h) => h.memberId === i.memberId).reduce((sum, h) => sum + h.amountP, 0);
      return [{ memberId: i.memberId, name: m.fullName || 'A member', phone: m.phone, amountP }];
    });
}

/** R-1183 (D5): a plan whose member is not on the gym's list any more: what the bar says, by role. PURE. */
export function memberMissingWords(i: OutboxItem, name: string, owner: boolean): string {
  const amountP = Number(moneyIn(i).pay?.amountP) || 0;
  const money = amountP > 0 ? ` ${formatINR(amountP)} from ${formatDay(dateISOFromEpoch(i.at))} is kept on this device.` : '';
  const todo = !owner
    ? 'Ask the owner.'
    : amountP > 0
      ? 'Add the member and this payment again by hand, then remove this one.'
      : 'Add the member and the plan again by hand, then remove this one.';
  return `Not saved: ${name} is not on your member list.${money} ${todo}`;
}

/**
 * The gym as this desk sees it: the server's rows with everything still waiting on top, in the
 * order it was done (a later change to the same record wins). A check-in waiting for a member who
 * already has one that day on the server shows once (one visit per member per day; one by location shows as the desk's). PURE: returns a
 * new snapshot.
 */
export function overlay(snap: CrmSnapshot, all: readonly OutboxItem[]): CrmSnapshot {
  // Review SHOULD 3: what the server refused is not money taken (yet): it shows in the banner only,
  // never in dues, totals, lists or exports.
  // R-1183 (D1): nor what waits behind a new member the server refused.
  const stuck = stuckIds(all);
  const items = all.filter((i) => !stuck.has(i.id));
  if (items.length === 0) return snap;
  const out: CrmSnapshot = {
    ...snap,
    members: [...snap.members],
    memberships: [...snap.memberships],
    payments: [...snap.payments],
    visits: [...snap.visits],
  };
  for (const item of items) {
    for (const r of item.records) {
      if (!isListKind(r.k) || r.x || !r.d || typeof r.d !== 'object') continue;
      const key = LIST[r.k];
      const list = out[key] as { id: string }[];
      if (r.k === 'visit') {
        const v = r.d as Visit;
        const other = list.findIndex((x) => x.id !== v.id && (x as Visit).memberId === v.memberId && (x as Visit).visitedOn === v.visitedOn);
        if (other >= 0) {
          // F221 (D4): the server's one came by location: it shows as the desk's, as it will be once this is sent.
          list[other] = takeOverNear(list[other] as Visit, v.source);
          continue;
        }
      }
      const at = list.findIndex((x) => x.id === r.id);
      if (at >= 0) list[at] = r.d as { id: string };
      else list.push(r.d as { id: string });
    }
  }
  return out;
}

/** Ids of every record still waiting (for the "Waiting to send" marks), and the counts (`held`: not saved, stuckIds). PURE. */
export function waitingSummary(items: readonly OutboxItem[]): { ids: Set<string>; waiting: number; held: number; payments: number; paidP: number } {
  const ids = new Set<string>();
  let held = 0;
  let payments = 0;
  let paidP = 0;
  const stuck = stuckIds(items);
  for (const i of items) {
    if (stuck.has(i.id)) {
      held += 1;
      continue;
    }
    for (const r of i.records) {
      ids.add(r.id);
      // R-1261: the cancel of a receipt is no money that was taken here.
      if (r.k === 'payment' && r.d && typeof r.d === 'object' && !(r.d as Payment).voided) {
        payments += 1;
        paidP += Number((r.d as Payment).amountP) || 0;
      }
    }
  }
  return { ids, waiting: items.length, held, payments, paidP };
}

/**
 * One line of the "See the list" review on the desk bar (owner #7, step 3 finish, 29 Oct 2026): what
 * the desk did, for whom, when, and where it stands. `state`: `sending` goes by itself when the
 * internet is back; `waits` is not refused but waits for a reason shown on the bar; `held` was refused
 * by the server, or stands behind a refused new member, and waits for the owner (never in the totals).
 */
export interface WaitingRow {
  id: string;
  kind: OutboxKind;
  at: number;
  memberId: string;
  /** The member's name as the desk typed it (a new member, or any record that carries it). */
  name: string | null;
  /** The money on the receipt, in paise (payments and sales), else null. */
  amountP: number | null;
  receiptNo: string | null;
  /** R-1261: it cancels this receipt. */
  cancel?: true;
  state: 'sending' | 'waits' | 'held';
}

/** Everything on this device's waiting list, oldest first, for the desk to review. PURE. */
export function waitingList(items: readonly OutboxItem[]): WaitingRow[] {
  const stuck = stuckIds(items);
  return items
    .map((i): WaitingRow => {
      const pay = i.records.find((r) => r.k === 'payment' && !r.x)?.d as Payment | undefined;
      const mem = i.records.find((r) => r.k === 'member' && !r.x)?.d as Member | undefined;
      return {
        id: i.id,
        kind: i.kind,
        at: i.at,
        memberId: i.memberId,
        name: mem && typeof mem.fullName === 'string' ? mem.fullName : null,
        amountP: pay && Number.isFinite(Number(pay.amountP)) ? Number(pay.amountP) : null,
        receiptNo: pay && typeof pay.receiptNo === 'string' ? pay.receiptNo : null,
        ...(i.kind === 'push' && pay?.voided ? { cancel: true as const } : {}),
        state: stuck.has(i.id) ? 'held' : i.waitReason ? 'waits' : 'sending',
      };
    })
    .sort((a, b) => a.at - b.at);
}

/** Receipts from an online save that got no answer: their number is only sure once sent. PURE. */
export function unconfirmedReceiptIds(items: readonly OutboxItem[]): Set<string> {
  const out = new Set<string>();
  for (const i of items) if (i.kind === 'push' && !i.held) for (const r of i.records) if (r.k === 'payment') out.add(r.id);
  return out;
}

/** What the desk reads when an import that waited on this device can no longer be saved as it was (R-1261). */
export const IMPORT_NOT_FINISHED_WORDS =
  'An import from this device did not finish. Open “Import members” and tap “Undo this import”. Then import the same file again. If you did this already, you are done.';

/**
 * The save of an import: it has a new receipt or a new membership of the import. PURE.
 * The cancel of an imported receipt is not that. A later change of an imported membership (more days, a pause, a cancel) is
 * not that either: the import writes createdAt = updatedAt, and each later change moves updatedAt (planUndo reads the same mark).
 */
export function isImportSave(changes: readonly CrmRecord[]): boolean {
  return changes.some((c) => {
    if (c.x || !c.d) return false;
    if (c.k === 'payment') return Boolean((c.d as Payment).importId) && !(c.d as Payment).voided;
    if (c.k === 'membership') return Boolean((c.d as Membership).importId) && (c.d as Membership).updatedAt === (c.d as Membership).createdAt;
    return false;
  });
}

/**
 * An online save of money: only new or changed memberships and receipts (a sale, a payment). PURE.
 * R-1261: never an import. Its page tells the owner to undo it and to import the file again, so an import that sent itself
 * later would come in twice.
 */
export function isMoneyPush(changes: readonly CrmRecord[]): boolean {
  if (isImportSave(changes)) return false;
  return changes.length > 0 && changes.some((c) => c.k === 'payment' && !c.x) && changes.every((c) => (c.k === 'payment' || c.k === 'membership') && !c.x);
}

/** The member a set of money records is for. PURE. */
export function moneyMemberId(records: readonly CrmRecord[]): string {
  for (const r of records) {
    const d = r.d as { memberId?: unknown } | null;
    if ((r.k === 'payment' || r.k === 'membership') && d && typeof d.memberId === 'string') return d.memberId;
  }
  return '';
}

/**
 * How much `pay` takes the plan past its price + joining fee, counting the live receipts already on
 * the server (the same sum as the server's OVER_DUE check, 0021). 0 when it fits. PURE.
 */
export function overPaidP(pay: Payment, plan: Membership, server: CrmSnapshot): number {
  const paid = server.payments
    .filter((p) => p.id !== pay.id && p.membershipId === plan.id && !p.voided)
    .reduce((sum, p) => sum + (Number(p.amountP) || 0), 0);
  const owed = (Number(plan.priceP) || 0) + (Number(plan.joiningFeeP) || 0) - paid;
  return Math.max(0, (Number(pay.amountP) || 0) - Math.max(0, owed));
}

/**
 * R-915 G2 A2: the server refused a save because its person was removed completely ("Remove test member", 0132).
 * Final, and the item can never be sent: it is taken off the waiting list (never held for ever). PURE.
 */
export function isRemovedRefusal(msg: string): boolean {
  return /(^|[^A-Z_])MEMBER_REMOVED($|[^A-Z_])/.test(msg);
}

/**
 * R-1182 (D10): another gym plan of the same member on the server whose days overlap the plan `mine` this desk sold
 * with no internet (of several, the one that ends last), or null. A cancelled plan and a pack never count. PURE.
 */
export function overlappingPlan(mine: Membership, server: CrmSnapshot): Membership | null {
  if (mine.cancelled || isPtMembership(mine)) return null;
  let best: Membership | null = null;
  for (const m of server.memberships) {
    if (m.id === mine.id || m.memberId !== mine.memberId || m.cancelled || isPtMembership(m)) continue;
    if (m.startsOn > mine.endsOn || m.endsOn < mine.startsOn) continue;
    if (!best || m.endsOn > best.endsOn) best = m;
  }
  return best;
}

/** Same value, as the server keeps it (JSON). */
function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** The same tick ("Can train at every branch"): absent, null and false are all "no". */
function sameTick(a: unknown, b: unknown): boolean {
  return (a === true) === (b === true);
}

// ---------------------------------------------------------------- sending one item

export interface Replay {
  /** The records to send now (empty: nothing left to send, the item is done). */
  records: CrmRecord[];
  /** A one-line note for the desk. */
  note?: string;
  /** Can never be sent (a check-in for a member who is gone): taken off the list, logged. */
  drop?: string;
  /** Cannot be sent now, but is money or a member: kept, with these words. */
  hold?: string;
  /** Not refused: waits (another person took the money), tried again on every look. */
  wait?: string;
}

function rec<T extends { id: string }>(k: CrmRecord['k'], d: T): CrmRecord {
  return { k, id: d.id, d };
}

/**
 * What to send for `item`, against the server's rows as they are now (`server`). PURE.
 *  - check-in: one visit per member per day (another desk's check-in that day wins, nothing is sent). A visit by
 *    location (F221) does not win: it is sent back as the desk's own, the same record.
 *  - new member: sent with its own id. Another member with the same mobile reached the server first:
 *    both are kept (never merged), this one marked `duplicateOf`, and the desk gets "Check this member".
 *  - member change: newest wins. Nobody else changed the member: sent. Someone did: the change made
 *    later (by its time) is kept, and the desk gets one line saying which.
 *  - payment / sale: always sent as made (the same id and receipt number that were printed). Only a
 *    record already on the server is left out (sent before). R-1182: a plan sold here while another desk sold one for
 *    the same days is sent too (it was really sold), and the desk is told.
 *  - push: the same, and the cancel of a receipt (R-1261): sent when the server still has the receipt as good. An import
 *    that an older panel kept here is not sent in part: the desk is told to import the file again.
 */
export function replayRecords(item: OutboxItem, server: CrmSnapshot, opts: { renumber?: (p: Payment, server: CrmSnapshot) => string } = {}): Replay {
  const members = new Map(server.members.map((m) => [m.id, m]));
  switch (item.kind) {
    case 'checkIn': {
      const r = item.records.find((x) => x.k === 'visit');
      const v = r?.d as Visit | undefined;
      if (!v) return { records: [], drop: 'no visit in the item' };
      if (!members.has(v.memberId)) return { records: [], drop: 'the member is no longer in the gym' };
      const there = server.visits.find((x) => x.memberId === v.memberId && x.visitedOn === v.visitedOn);
      // F221 (D4): that one came by location: the desk takes it over, with the server's id and first time.
      if (there?.how === 'near') return { records: [rec('visit', takeOverNear(there, v.source))] };
      if (there) return { records: [] };
      return { records: [rec('visit', v)] };
    }
    case 'member': {
      const m = item.records.find((x) => x.k === 'member')?.d as Member | undefined;
      if (!m) return { records: [], drop: 'no member in the item' };
      if (members.has(m.id)) return { records: [] };
      const dup = findDuplicatePhone(server.members, m.phone, m.id);
      if (!dup) return { records: [rec('member', m)] };
      return {
        records: [rec('member', { ...m, duplicateOf: dup.id })],
        note: `Check ${m.fullName}: ${dup.fullName} already has the same mobile number. Both are kept.`,
      };
    }
    case 'memberEdit': {
      const s = members.get(item.memberId);
      if (!s) return { records: [], drop: 'the member is no longer in the gym' };
      const patch = item.patch ?? {};
      const changedElsewhere = item.baseUpdatedAt !== undefined && s.updatedAt !== item.baseUpdatedAt;
      let merged: Member;
      let clash: 'ours' | 'theirs' | null = null;
      const day = dateISOFromEpoch(item.at);
      // R-829: the owner's tick counts only while the member has the company picked with it.
      let moveFrom: string | null = null;
      let notMoved = '';
      if (item.baseValues) {
        // Review nit: field by field against the member as it was when the edit started. A field
        // only this desk changed is ours; one only another device changed is theirs; one both
        // changed to different values goes to the later change (and the desk is told).
        const out: Record<string, unknown> = { ...s };
        let changes = 0;
        for (const [k, ours] of Object.entries(patch)) {
          // The first pass day goes with the company (below), never on its own.
          if (k === 'passSince') continue;
          const theirs = (s as unknown as Record<string, unknown>)[k];
          const was = item.baseValues[k];
          // member-edit-own-fields: a save sends only what this person changed.
          const eq = k === 'allBranches' ? sameTick : same;
          const pass = k === 'passCompany';
          const alike = pass ? samePass : eq;
          // This desk's earlier save got no answer, and the gym has it: that is no change of another device.
          const landed = item.sentValues !== undefined && !alike(item.sentValues[k], was) && alike(theirs, item.sentValues[k]);
          if (eq(theirs, ours) || (eq(ours, was) && !landed)) continue;
          // A new spelling is not a new company, and the same company from both desks is no clash.
          if (pass && (samePass(ours, was) && !landed ? !samePass(theirs, was) : samePass(ours, theirs))) continue;
          if (!alike(theirs, was) && !landed) {
            if (item.at < s.updatedAt) {
              if (clash !== 'ours') clash = 'theirs';
              continue;
            }
            clash = 'ours';
          }
          out[k] = ours;
          changes += 1;
          if (pass) Object.assign(out, passFields(typeof ours === 'string', typeof ours === 'string' ? ours : '', s, day, item.moveFrom ?? null));
        }
        if (item.moveFrom && samePass(out.passCompany, patch.passCompany)) moveFrom = item.moveFrom;
        else if (item.moveFrom) notMoved = ' Earlier visits were not moved.';
        if (changes === 0) {
          // Both desks picked the same company: the tick is still done, with the visits alone.
          const moved = moveFrom ? settlePassVisits(s, s, server.visits, day, moveFrom).map((v) => rec('visit', v)) : [];
          return clash
            ? { records: moved, note: `${s.fullName}’s details were changed on another device later, so that newer change was kept.${notMoved}` }
            : { records: moved };
        }
        merged = { ...(out as unknown as Member), updatedAt: Math.max(item.at, s.updatedAt + 1) };
      } else {
        // An item kept before field-by-field merging: the later change wins as a whole.
        if (changedElsewhere && s.updatedAt > item.at) {
          return { records: [], note: `${s.fullName}’s details were changed on another device later, so that newer change was kept.` };
        }
        if (changedElsewhere) clash = 'ours';
        merged = { ...s, ...patch, updatedAt: Math.max(item.at, s.updatedAt + 1) };
      }
      if (merged.phone !== s.phone) {
        const dup = findDuplicatePhone(server.members, merged.phone, s.id);
        if (dup) merged.duplicateOf = dup.id;
      }
      const note = merged.duplicateOf && merged.duplicateOf !== s.duplicateOf
        ? `Check ${merged.fullName}: ${members.get(merged.duplicateOf)?.fullName ?? 'another member'} already has the same mobile number. Both are kept.`
        : clash === 'ours'
          ? `${s.fullName}’s details were also changed on another device, but the change made here is newer, so it was kept.${notMoved}`
          : clash === 'theirs'
            ? `${s.fullName}’s details were changed on another device later, so that newer change was kept.${notMoved}`
            : undefined;
      // R-829: the visits as the server has them now, with the India day on which the desk made the edit.
      const visits = settlePassVisits(s, merged, server.visits, day, moveFrom);
      return { records: [rec('member', merged), ...visits.map((v) => rec('visit', v))], ...(note ? { note } : {}) };
    }
    case 'payment':
    case 'sale':
    case 'push': {
      const ms = item.records.find((x) => x.k === 'membership')?.d as Membership | undefined;
      const made = item.records.find((x) => x.k === 'payment')?.d as Payment | undefined;
      if (item.kind === 'push' && isImportSave(item.records)) {
        const there = item.records.every((x) => x.k !== 'payment' || server.payments.some((p) => p.id === x.id));
        return there ? { records: [] } : { records: [], note: IMPORT_NOT_FINISHED_WORDS };
      }
      if (item.kind === 'push' && made?.voided) {
        // A cancel that got no answer. Cancelled by another device meanwhile, the first reason stays; a receipt that is gone
        // has nothing left to cancel.
        const there = server.payments.find((x) => x.id === made.id);
        return { records: there && !there.voided ? [rec('payment', { ...there, voided: true, voidReason: made.voidReason })] : [] };
      }
      const out: CrmRecord[] = [];
      // As the server has it when it got there before (its answer was lost, and the desk was not told yet).
      const mine = ms ? (server.memberships.find((x) => x.id === ms.id) ?? ms) : undefined;
      const other = mine ? overlappingPlan(mine, server) : null;
      const twoPlans = mine && other ? twoPlansNote(members.get(mine.memberId)?.fullName ?? 'This member', other) : null;
      if (ms && !server.memberships.some((x) => x.id === ms.id)) out.push(rec('membership', ms));
      if (made && !server.payments.some((x) => x.id === made.id)) {
        // A push that got no answer was proven never saved (STALE); its normal-series number may have
        // gone to another desk meanwhile. It was never confirmed (the receipt page says so), so it
        // takes the next free number now. An offline (D1-) number is never changed.
        const taken = server.payments.some((x) => x.id !== made.id && x.receiptNo.trim() === made.receiptNo.trim());
        const pay: Payment = taken && item.kind === 'push' && opts.renumber && !made.offline ? { ...made, receiptNo: opts.renumber(made, server) } : made;
        const plan = server.memberships.find((x) => x.id === pay.membershipId) ?? (ms && ms.id === pay.membershipId ? ms : undefined);
        // R-915 G2 A2: the member AND the plan are gone from the server (removed completely on a test gym, or an import
        // undone): the server says which (MEMBER_REMOVED = taken off this list), instead of holding it here for ever.
        if (!plan && !members.has(pay.memberId)) return { records: [...out, rec('payment', pay)] };
        if (!plan || plan.memberId !== pay.memberId) {
          return { records: [], hold: 'The plan this payment is for is not on the server.' };
        }
        if (server.payments.some((x) => x.id !== pay.id && x.receiptNo.trim() === pay.receiptNo.trim())) {
          return { records: [], hold: `Another receipt already has the number ${pay.receiptNo}.` };
        }
        out.push(rec('payment', pay));
        // Two devices took money for the same plan while apart. The cash was taken and the receipt
        // printed, so an offline receipt is sent as it is (the server takes it once 0041 is live; until
        // then it refuses it as OVER_DUE and the bar keeps it for the owner). The desk is told.
        const over = pay.offline && !pay.voided ? overPaidP(pay, plan, server) : 0;
        if (over > 0) {
          const who = members.get(pay.memberId)?.fullName ?? 'This member';
          return {
            records: out,
            note: [`${who} has now paid ${formatINR(over)} too much: another desk also took money for the same plan. Please ask the owner to check.`, twoPlans].filter(Boolean).join(' '),
          };
        }
      }
      return { records: out, ...(twoPlans ? { note: twoPlans } : {}) };
    }
    default:
      return { records: [], drop: 'unknown kind' };
  }
}
