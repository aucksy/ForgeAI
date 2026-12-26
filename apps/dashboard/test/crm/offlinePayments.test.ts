import { describe, expect, it } from 'vitest';

import { DuplicatePhoneError, type RecordPaymentInput } from '../../src/crm/data/adapter';
import {
  CloudCrmData,
  NOT_KEPT_WORDS,
  NO_DESK_SERIES_WORDS,
  OFFLINE_SAVE_WORDS,
  type CloudCrmOptions,
  type CrmCloudApi,
  type CrmRecord,
  type PullResult,
} from '../../src/crm/data/cloud';
import { newRequestId } from '../../src/crm/data/local';
import type { SavedCopyStore, SavedGym } from '../../src/crm/data/savedCopy';
import {
  deskClaimRecord,
  emptyOutbox,
  isDeskClaim,
  memoryOutbox,
  nextDeskNo,
  overlay,
  overPaidP,
  replayRecords,
  usableOutbox,
  waitingList,
  waitingSummary,
  type OutboxItem,
  type OutboxStore,
  type WaitingRow,
} from '../../src/crm/data/outbox';
import { detailsFrom, offlineHeadline, waitingRowWords, waitingStateWords } from '../../src/crm/ui/offline';
import { highestOfflineSeq, nextReceiptNo, offlineReceiptNo, parseOfflineReceiptNo } from '../../src/crm/logic/receipts';
import { dateISOFromEpoch } from '../../src/crm/logic/dates';
import { memberEditPatch, memberToForm, validateMember, type MemberFormDraft } from '../../src/crm/logic/members';
import { passCompanyOf, passVisitLines } from '../../src/crm/logic/passMembers';
import type { Member, MemberDraft, Membership, Payment, PlanDraft, Visit } from '../../src/crm/types';

const TODAY = '2026-10-24';

const draft = (fullName: string, phone: string): MemberDraft =>
  ({
    fullName,
    phone,
    email: null,
    gender: 'female',
    dateOfBirth: null,
    address: null,
    emergencyName: null,
    emergencyPhone: null,
    joinedOn: TODAY,
    photoUri: null,
    notes: null,
    archived: false,
  }) as MemberDraft;

const MONTHLY: PlanDraft = {
  name: 'Monthly',
  durationUnit: 'month',
  durationCount: 1,
  priceP: 150_000,
  joiningFeeP: 0,
  description: null,
  active: true,
  sortOrder: 1,
};

/**
 * crm_pull / crm_push with the server's rules that matter here: one version per push, STALE on a
 * race, a push id seen before answers with its first version (0011), a network that can drop, a
 * reply that can be lost after the save, and an optional refusal.
 */
class Server implements CrmCloudApi {
  version = 0;
  rows = new Map<string, { r: CrmRecord; ver: number }>();
  log = new Map<string, number>();
  down = false;
  loseReply = 0;
  pushes = 0;
  /** How many saves were refused because another desk saved first. */
  stale = 0;
  /** The records of the save that went in last. */
  last: CrmRecord[] = [];
  refuse: ((records: CrmRecord[], server: Server) => string | null) | null = null;
  gym = { gymId: 'g1', name: 'Iron Temple', joinCode: 'ABC123', createdAt: 1 };
  async pull(_key: string, since: number): Promise<PullResult> {
    if (this.down) throw new TypeError('Failed to fetch');
    const records = [...this.rows.values()].filter((x) => x.ver > since).map((x) => JSON.parse(JSON.stringify(x.r)) as CrmRecord);
    return { version: this.version, gym: { ...this.gym }, records };
  }
  async push(_key: string, base: number, records: CrmRecord[], pushId: string): Promise<number> {
    if (this.down) throw new TypeError('Failed to fetch');
    const done = this.log.get(pushId);
    if (done !== undefined) return done;
    if (base !== this.version) {
      this.stale += 1;
      throw new Error('STALE');
    }
    const why = this.refuse?.(records, this);
    if (why) throw new Error(why);
    this.version += 1;
    for (const r of records) this.rows.set(`${r.k}:${r.id}`, { r: JSON.parse(JSON.stringify(r)), ver: this.version });
    this.log.set(pushId, this.version);
    this.pushes += 1;
    this.last = records;
    if (this.loseReply > 0) {
      this.loseReply -= 1;
      throw new TypeError('Failed to fetch');
    }
    return this.version;
  }
  list<T>(k: string): T[] {
    return [...this.rows.values()].filter((x) => x.r.k === k && !x.r.x).map((x) => x.r.d as T);
  }
}

/** A device of the gym: its own key, its own waiting list (unless shared: two tabs). */
function device(server: Server, key: string, t = { now: 10_000 }, outbox = memoryOutbox(), today: () => string = () => TODAY, more: Partial<CloudCrmOptions> = {}) {
  const desk = new CloudCrmData(key, server, { outbox, now: () => t.now, today, wait: async () => undefined, ...more });
  return { desk, outbox, t };
}

const pay = (memberId: string, membershipId: string, amountP: number, requestId = newRequestId()): RecordPaymentInput => ({
  memberId,
  membershipId,
  amountP,
  method: 'cash',
  paidOn: TODAY,
  reference: null,
  note: null,
  collectedBy: null,
  requestId,
});

/** A gym with one plan and Asha, who owes Rs 1,500 on it; the desk device is online (series D1). */
async function gymWithDue(outbox = memoryOutbox(), more: Partial<CloudCrmOptions> = {}) {
  const server = new Server();
  const d = device(server, 'key-desk', undefined, outbox, undefined, more);
  await d.desk.load();
  // A money sheet opened online (review SHOULD 5: the series is claimed only then).
  await d.desk.prepareOfflinePayments();
  await d.desk.createPlan(MONTHLY);
  const plan = (await d.desk.load()).plans[0];
  const asha = await d.desk.createMember(draft('Asha Verma', '+919829011111'));
  const { membership } = await d.desk.sellMembership({
    memberId: asha.id,
    planId: plan.id,
    startsOn: TODAY,
    priceP: 150_000,
    joiningFeeP: 0,
    notes: null,
    collectNowP: 0,
    method: 'cash',
    reference: null,
    paidOn: TODAY,
    soldBy: null,
  });
  return { server, ...d, plan, asha, membership };
}

async function goOffline(server: Server, desk: CloudCrmData) {
  server.down = true;
  await desk.refresh().catch(() => undefined);
  expect(desk.offlineState()).not.toBeNull();
}

describe('offline front desk, step 3: the desk receipt series (pure)', () => {
  it('spells each series within 16 characters, branches with their prefix', () => {
    expect(offlineReceiptNo(1, 1, TODAY)).toBe('2026-27/D1-0001');
    expect(offlineReceiptNo(12, 37, TODAY)).toBe('2026-27/D12-0037');
    expect(offlineReceiptNo(123, 1, TODAY)).toBe('26-27/D123-0001');
    expect(offlineReceiptNo(1, 1, TODAY, 'B2')).toBe('B2/26-27/D1-0001');
    expect(offlineReceiptNo(10, 1, TODAY, 'B2')).toBe('B2/26/D10-0001');
    expect(offlineReceiptNo(1, 1, TODAY, 'B10')).toBe('B10/26/D1-0001');
    expect(offlineReceiptNo(1234, 1, TODAY)).toBe('26-27/D1234-0001');
    expect(offlineReceiptNo(12345, 1, TODAY)).toBe('26/D12345-0001');
    // Review SHOULD 5: every prefix the server allows (up to 4 characters) fits for D1..D99.
    for (const px of ['B2', 'B10', 'B999', 'ABCD']) {
      for (const n of [1, 9, 10, 99]) expect(offlineReceiptNo(n, 9999, TODAY, px).length).toBeLessThanOrEqual(16);
    }
    expect(() => offlineReceiptNo(100, 1, TODAY, 'ABCD')).toThrow(/too long/);
    for (const no of [offlineReceiptNo(9, 9999, TODAY), offlineReceiptNo(2, 1, TODAY, 'B9'), offlineReceiptNo(99, 1, TODAY)]) {
      expect(no.length).toBeLessThanOrEqual(16);
      // The branch rule of 0031: a prefixed branch's receipt starts with its prefix and a slash.
      expect(/^[A-Za-z0-9/-]{1,16}$/.test(no)).toBe(true);
    }
    // A March receipt is last year's series.
    expect(offlineReceiptNo(1, 1, '2027-03-31')).toBe('2026-27/D1-0001');
    expect(offlineReceiptNo(1, 1, '2027-04-01')).toBe('2027-28/D1-0001');
  });

  it('reads every spelling back, per desk and year; the normal series never reads them', () => {
    expect(parseOfflineReceiptNo('2026-27/D1-0007')).toEqual({ deskNo: 1, fy: '26-27', seq: 7 });
    expect(parseOfflineReceiptNo('26-27/D123-0001')).toEqual({ deskNo: 123, fy: '26-27', seq: 1 });
    expect(parseOfflineReceiptNo('B2/26-27/D1-0002', 'B2')).toEqual({ deskNo: 1, fy: '26-27', seq: 2 });
    expect(parseOfflineReceiptNo('B10/2627/D1-0003', 'B10')).toEqual({ deskNo: 1, fy: '26-27', seq: 3 });
    expect(parseOfflineReceiptNo('B10/26/D1-0004', 'B10')).toEqual({ deskNo: 1, fy: '26-27', seq: 4 });
    expect(parseOfflineReceiptNo('99/D1-0004')).toEqual({ deskNo: 1, fy: '99-00', seq: 4 });
    expect(parseOfflineReceiptNo('B2/26-27/D1-0002')).toBeNull();
    expect(parseOfflineReceiptNo('2026-27/0004')).toBeNull();
    const rows = [{ receiptNo: '2026-27/0004' }, { receiptNo: '2026-27/D1-0009' }, { receiptNo: '2026-27/D2-0040' }, { receiptNo: '2025-26/D1-0050' }];
    expect(highestOfflineSeq(rows, 1, TODAY)).toBe(9);
    expect(highestOfflineSeq(rows, 2, TODAY)).toBe(40);
    expect(highestOfflineSeq(rows, 3, TODAY)).toBe(0);
    // Online receipts keep the normal series, unmoved by the offline ones.
    expect(nextReceiptNo(rows, TODAY)).toBe('2026-27/0005');
  });

  it('desk numbers: the first free one; claims are not enquiries', () => {
    expect(nextDeskNo([])).toBe(1);
    expect(nextDeskNo(['e1', 'deskseries-1', 'deskseries-3'])).toBe(4);
    expect(isDeskClaim(deskClaimRecord(2, 'dev', 1, 'g1').id)).toBe(true);
    expect(usableOutbox({ v: 1, gymId: 'other', items: [] }, 'g1')).toEqual(emptyOutbox('g1'));
  });
});

describe('offline front desk, step 3: each desk gets its own series, once, while online', () => {
  it('two devices get D1 and D2, even when they claim at the same moment', async () => {
    const server = new Server();
    const a = device(server, 'key-a');
    const b = device(server, 'key-b');
    await Promise.all([a.desk.load(), b.desk.load()]);
    // Opening alone claims nothing (review SHOULD 5).
    expect([...server.rows.keys()].filter((k) => k.startsWith('enquiry:deskseries-'))).toEqual([]);
    await Promise.all([a.desk.prepareOfflinePayments(), b.desk.prepareOfflinePayments()]);
    const nos = [a.outbox.docs.get('g1')?.desk?.no, b.outbox.docs.get('g1')?.desk?.no].sort();
    expect(nos).toEqual([1, 2]);
    // A third load does not claim again.
    const before = server.pushes;
    await a.desk.refresh();
    await a.desk.prepareOfflinePayments();
    expect(server.pushes).toBe(before);
    // Claims never show as enquiries.
    expect((await a.desk.load()).enquiries).toEqual([]);
  });

  it('no series kept and no internet: the payment is refused in plain words; check-ins still work', async () => {
    const { server, asha, membership } = await gymWithDue();
    // A second device: online once, but no money sheet ever opened on it (so no series).
    const b = device(server, 'key-b');
    await b.desk.load();
    await goOffline(server, b.desk);
    await expect(b.desk.recordPayment(pay(asha.id, membership.id, 50_000))).rejects.toThrow(NO_DESK_SERIES_WORDS);
    await b.desk.checkIn(asha.id, TODAY, 'desk', TODAY);
    expect(b.outbox.docs.get('g1')?.items).toHaveLength(1);
  });
});

describe('offline front desk, step 3: payments taken with no internet', () => {
  it('a payment offline gets the desk number, shows at once as waiting, and goes exactly once', async () => {
    const { server, desk, outbox, asha, membership } = await gymWithDue();
    await goOffline(server, desk);
    const p1 = await desk.recordPayment(pay(asha.id, membership.id, 50_000));
    const p2 = await desk.recordPayment(pay(asha.id, membership.id, 30_000));
    expect(p1.receiptNo).toBe('2026-27/D1-0001');
    expect(p2.receiptNo).toBe('2026-27/D1-0002');
    expect(p1.offline).toBe(true);
    const snap = await desk.load();
    expect(snap.payments.map((p) => p.receiptNo)).toEqual(['2026-27/D1-0001', '2026-27/D1-0002']);
    const state = desk.deskState();
    expect(state.offline).toBe(true);
    expect(state.waiting).toBe(2);
    expect(state.waitingIds).toEqual(expect.arrayContaining([p1.id, p2.id]));
    expect(state.paidP).toBe(80_000);
    expect(server.list<Payment>('payment')).toEqual([]);

    server.down = false;
    await desk.refresh();
    await desk.refresh(); // a second look sends nothing again
    const sent = server.list<Payment>('payment');
    expect(sent.map((p) => p.receiptNo).sort()).toEqual(['2026-27/D1-0001', '2026-27/D1-0002']);
    expect(sent.find((p) => p.id === p1.id)).toMatchObject({ amountP: 50_000, receiptNo: '2026-27/D1-0001', offline: true });
    expect(desk.deskState().waiting).toBe(0);
    expect(outbox.docs.get('g1')?.items).toEqual([]);
    // Back online, the next payment is from the normal series.
    const p3 = await desk.recordPayment(pay(asha.id, membership.id, 10_000));
    expect(p3.receiptNo).toBe('2026-27/0001');
    expect(p3.offline).toBeUndefined();
  });

  it('the same press twice offline (the same sheet) is one payment, never two', async () => {
    const { server, desk, outbox, asha, membership } = await gymWithDue();
    await goOffline(server, desk);
    const input = pay(asha.id, membership.id, 50_000);
    const a = await desk.recordPayment(input);
    const b = await desk.recordPayment(input);
    expect(b.id).toBe(a.id);
    expect(outbox.docs.get('g1')?.items).toHaveLength(1);
  });

  it('the reply is lost after the server saved it: sent again with the same push id, saved once', async () => {
    const { server, desk, asha, membership } = await gymWithDue();
    await goOffline(server, desk);
    const p = await desk.recordPayment(pay(asha.id, membership.id, 50_000));
    server.down = false;
    server.loseReply = 1;
    await desk.refresh().catch(() => undefined); // saved on the server; the answer never came
    expect(desk.deskState().waiting).toBe(1); // still waiting here: the desk could not know
    await desk.refresh();
    const onServer = server.list<Payment>('payment').filter((x) => x.id === p.id);
    expect(onServer).toHaveLength(1);
    expect(server.list<Payment>('payment')).toHaveLength(1);
    expect(desk.deskState().waiting).toBe(0);
  });

  it('a plan sold offline (renewal) carries its payment and number; both arrive', async () => {
    const { server, desk, asha, plan } = await gymWithDue();
    await goOffline(server, desk);
    const r = await desk.sellMembership({
      memberId: asha.id,
      planId: plan.id,
      startsOn: '2026-11-24',
      priceP: 150_000,
      joiningFeeP: 0,
      notes: null,
      collectNowP: 150_000,
      method: 'upi',
      reference: null,
      paidOn: TODAY,
      soldBy: null,
      requestId: newRequestId(),
    });
    expect(r.payment?.receiptNo).toBe('2026-27/D1-0001');
    server.down = false;
    await desk.refresh();
    expect(server.list<Membership>('membership').map((m) => m.id)).toContain(r.membership.id);
    expect(server.list<Payment>('payment').map((p) => p.receiptNo)).toEqual(['2026-27/D1-0001']);
  });

  it('two tabs on the same desk, both offline, never print the same number', async () => {
    const { server, desk, outbox, asha, membership, t } = await gymWithDue();
    const tab2 = new CloudCrmData('key-desk', server, { outbox, now: () => t.now, today: () => TODAY, wait: async () => undefined });
    await tab2.load();
    await goOffline(server, desk);
    await goOffline(server, tab2);
    const [a, b] = await Promise.all([
      desk.recordPayment(pay(asha.id, membership.id, 20_000)),
      tab2.recordPayment(pay(asha.id, membership.id, 20_000)),
    ]);
    expect([a.receiptNo, b.receiptNo].sort()).toEqual(['2026-27/D1-0001', '2026-27/D1-0002']);
    expect(outbox.docs.get('g1')?.items).toHaveLength(2);
  });

  it('the page restarted offline: the waiting payment is still on screen, and goes when online', async () => {
    const { server, desk, outbox, asha, membership, t } = await gymWithDue();
    await goOffline(server, desk);
    const p = await desk.recordPayment(pay(asha.id, membership.id, 50_000));
    // Restart: a fresh copy of the panel, with the copy of the gym kept... the outbox carries it.
    server.down = false;
    const again = new CloudCrmData('key-desk', server, { outbox, now: () => t.now, today: () => TODAY, wait: async () => undefined });
    await again.load(); // opens online and sends at once
    expect(server.list<Payment>('payment').map((x) => x.id)).toEqual([p.id]);
  });

  it('signed out and in again (a new key, the same gym): the waiting payment is sent, never lost', async () => {
    const { server, desk, outbox, asha, membership, t } = await gymWithDue();
    await goOffline(server, desk);
    const p = await desk.recordPayment(pay(asha.id, membership.id, 50_000));
    server.down = false;
    const newKey = new CloudCrmData('key-new-sign-in', server, { outbox, now: () => t.now, today: () => TODAY, wait: async () => undefined });
    await newKey.load();
    expect(server.list<Payment>('payment').map((x) => x.id)).toEqual([p.id]);
  });

  it('another device took money for the same plan meanwhile: ours is refused but KEPT, on screen, with words', async () => {
    const { server, desk, outbox, asha, membership } = await gymWithDue();
    await goOffline(server, desk);
    const ours = await desk.recordPayment(pay(asha.id, membership.id, 150_000));
    // The server's OVER_DUE rule (0021): more than the plan still owes.
    server.refuse = (records, s) => {
      for (const r of records) {
        if (r.k !== 'payment') continue;
        const p = r.d as Payment;
        const paid = s.list<Payment>('payment').filter((x) => x.membershipId === p.membershipId && !x.voided && x.id !== p.id).reduce((n, x) => n + x.amountP, 0);
        if (p.amountP + paid > 150_000) return 'OVER_DUE';
      }
      return null;
    };
    server.down = false;
    const other = device(server, 'key-other');
    await other.desk.load();
    await other.desk.recordPayment(pay(asha.id, membership.id, 150_000));
    await desk.refresh();
    const state = desk.deskState();
    expect(state.waiting).toBe(1);
    expect(state.held).toHaveLength(1);
    expect(state.held[0].words).toMatch(/kept on this device/);
    // Review SHOULD 3: refused is not money taken: banner only, never in the totals or lists.
    expect((await desk.load()).payments.some((p) => p.id === ours.id)).toBe(false);
    expect(state.paidP).toBe(0);
    expect(outbox.docs.get('g1')?.items[0].held).toMatch(/more than this member owes/);
    // The owner sorts it out (here: the other receipt is cancelled); Try again sends it.
    server.refuse = null;
    expect(await desk.sendAgain()).toBe(true);
    expect(server.list<Payment>('payment').some((p) => p.id === ours.id)).toBe(true);
    expect(desk.deskState().waiting).toBe(0);
  });
});

describe('offline front desk, step 3: new members and their changes', () => {
  it('a member added offline keeps their id; the payment and check-in made for them follow it', async () => {
    const { server, desk, plan } = await gymWithDue();
    await goOffline(server, desk);
    const ravi = await desk.createMember(draft('Ravi Kumar', '+919829022222'));
    const sale = await desk.sellMembership({
      memberId: ravi.id,
      planId: plan.id,
      startsOn: TODAY,
      priceP: 150_000,
      joiningFeeP: 0,
      notes: null,
      collectNowP: 100_000,
      method: 'cash',
      reference: null,
      paidOn: TODAY,
      soldBy: null,
      requestId: newRequestId(),
    });
    await desk.checkIn(ravi.id, TODAY, 'desk', TODAY);
    expect((await desk.load()).members.map((m) => m.fullName)).toContain('Ravi Kumar');
    expect(desk.deskState().waiting).toBe(3);

    server.down = false;
    await desk.refresh();
    const members = server.list<Member>('member').filter((m) => m.fullName === 'Ravi Kumar');
    expect(members).toHaveLength(1);
    expect(members[0].id).toBe(ravi.id);
    expect(server.list<Membership>('membership').find((m) => m.id === sale.membership.id)?.memberId).toBe(ravi.id);
    expect(server.list<Payment>('payment').find((p) => p.id === sale.payment?.id)?.memberId).toBe(ravi.id);
    expect(server.list<{ memberId: string }>('visit').map((v) => v.memberId)).toEqual([ravi.id]);
  });

  it('a mobile already in the copy on this device is refused offline, as online', async () => {
    const { server, desk } = await gymWithDue();
    await goOffline(server, desk);
    await expect(desk.createMember(draft('Asha again', '+919829011111'))).rejects.toBeInstanceOf(DuplicatePhoneError);
  });

  it('another device added the same mobile meanwhile: both are kept, ours says "Check", never merged', async () => {
    const { server, desk } = await gymWithDue();
    await goOffline(server, desk);
    const ours = await desk.createMember(draft('Ravi Kumar', '+919829022222'));
    server.down = false;
    const other = device(server, 'key-other');
    await other.desk.load();
    const theirs = await other.desk.createMember(draft('Ravi K', '+919829022222'));
    await desk.refresh();
    const both = server.list<Member>('member').filter((m) => m.phone === '+919829022222');
    expect(both.map((m) => m.id).sort()).toEqual([ours.id, theirs.id].sort());
    expect(both.find((m) => m.id === ours.id)?.duplicateOf).toBe(theirs.id);
    expect(desk.deskState().notes.map((n) => n.text)).toEqual(['Check Ravi Kumar: Ravi K already has the same mobile number. Both are kept.']);
    const note = desk.deskState().notes[0];
    await desk.dismissNote(note.id);
    expect(desk.deskState().notes).toEqual([]);
  });

  it('a change made here offline, then a NEWER one on another device: the newer one wins, the desk is told', async () => {
    const { server, desk, asha, t } = await gymWithDue();
    await goOffline(server, desk);
    t.now = 20_000;
    await desk.updateMember(asha.id, { address: 'Old street' });
    server.down = false;
    const o = device(server, 'key-other', { now: 30_000 });
    await o.desk.load();
    await o.desk.updateMember(asha.id, { address: 'New street' });
    await desk.refresh();
    expect(server.list<Member>('member').find((m) => m.id === asha.id)?.address).toBe('New street');
    expect(desk.deskState().notes[0].text).toMatch(/changed on another device later, so that newer change was kept/);
    expect((await desk.load()).members.find((m) => m.id === asha.id)?.address).toBe('New street');
  });

  it('another device changed the member EARLIER than the change made here: ours is newer and wins', async () => {
    const { server, desk, asha, t } = await gymWithDue();
    await goOffline(server, desk);
    server.down = false;
    const o = device(server, 'key-other', { now: 15_000 });
    await o.desk.load();
    await o.desk.updateMember(asha.id, { notes: 'Knee' });
    server.down = true;
    t.now = 40_000;
    await desk.updateMember(asha.id, { address: 'Desk street' });
    server.down = false;
    await desk.refresh();
    const s = server.list<Member>('member').find((m) => m.id === asha.id);
    expect(s?.address).toBe('Desk street');
    expect(s?.notes).toBe('Knee'); // review nit: merged field by field, both changes kept
    expect(desk.deskState().notes).toEqual([]); // different fields: nothing to tell
  });

  it('the SAME field changed on both, ours later: ours is kept, the desk is told', async () => {
    const { server, desk, asha, t } = await gymWithDue();
    await goOffline(server, desk);
    server.down = false;
    const o = device(server, 'key-other', { now: 15_000 });
    await o.desk.load();
    await o.desk.updateMember(asha.id, { address: 'Their street' });
    server.down = true;
    t.now = 40_000;
    await desk.updateMember(asha.id, { address: 'Desk street' });
    server.down = false;
    await desk.refresh();
    expect(server.list<Member>('member').find((m) => m.id === asha.id)?.address).toBe('Desk street');
    expect(desk.deskState().notes[0].text).toMatch(/newer, so it was kept/);
  });

  it('not safe to keep offline (plans, archive, receipts cancelled): refused in plain words', async () => {
    const { server, desk, asha } = await gymWithDue();
    await goOffline(server, desk);
    await expect(desk.setMemberArchived(asha.id, true)).rejects.toThrow(OFFLINE_SAVE_WORDS);
    await expect(desk.updatePlan('x', { priceP: 1 })).rejects.toThrow(OFFLINE_SAVE_WORDS);
  });
});

describe('offline front desk, step 3: replay and overlay (pure)', () => {
  const snap = () => ({
    gym: { gymId: 'g1', name: 'G', joinCode: 'J', phone: null, address: null, gstin: null, createdAt: 1 },
    members: [{ id: 'm1', fullName: 'Asha', phone: '+911', updatedAt: 5 } as Member],
    plans: [],
    memberships: [{ id: 'ms1', memberId: 'm1' } as Membership],
    payments: [] as Payment[],
    visits: [],
    enquiries: [],
    expenses: [],
    workoutPlans: [],
  });
  const item = (over: Partial<OutboxItem>): OutboxItem => ({ id: 'i1', kind: 'payment', at: 10, memberId: 'm1', records: [], ...over });

  it('a payment already on the server is not sent again; one whose number is taken is held', () => {
    const p = { id: 'p1', memberId: 'm1', membershipId: 'ms1', receiptNo: '2026-27/D1-0001', amountP: 5 } as Payment;
    const it = item({ records: [{ k: 'payment', id: 'p1', d: p }] });
    expect(replayRecords(it, snap()).records).toHaveLength(1);
    expect(replayRecords(it, { ...snap(), payments: [p] }).records).toEqual([]);
    const clash = { ...p, id: 'p9' };
    expect(replayRecords(it, { ...snap(), payments: [clash] }).hold).toMatch(/already has the number/);
    const lost = item({ records: [{ k: 'payment', id: 'p1', d: { ...p, membershipId: 'gone' } }] });
    expect(replayRecords(lost, snap()).hold).toMatch(/not on the server/);
  });

  it('overlay shows waiting records once, and the summary counts them', () => {
    const v = { id: 'v1', memberId: 'm1', visitedOn: TODAY };
    const items = [item({ kind: 'checkIn', records: [{ k: 'visit', id: 'v1', d: v }] }), item({ id: 'i2', records: [{ k: 'payment', id: 'p1', d: { id: 'p1', amountP: 700 } }] })];
    const out = overlay(snap(), items);
    expect(out.visits).toHaveLength(1);
    expect(out.payments).toHaveLength(1);
    // The server already has a visit that day: the waiting one is not shown twice.
    const withServerVisit = overlay({ ...snap(), visits: [{ id: 'v0', memberId: 'm1', visitedOn: TODAY } as never] }, items);
    expect(withServerVisit.visits.map((x) => x.id)).toEqual(['v0']);
    expect(waitingSummary(items)).toMatchObject({ waiting: 2, payments: 1, paidP: 700 });
  });

  it('two desks took money for the same plan: the offline receipt is sent as printed, and the desk is told how much too much', () => {
    const plan = { id: 'ms1', memberId: 'm1', priceP: 150_000, joiningFeeP: 0 } as Membership;
    const theirs = { id: 'p0', memberId: 'm1', membershipId: 'ms1', receiptNo: '2026-27/0001', amountP: 100_000 } as Payment;
    const ours = { id: 'p1', memberId: 'm1', membershipId: 'ms1', receiptNo: '2026-27/D1-0001', amountP: 100_000, offline: true } as Payment;
    const server = { ...snap(), memberships: [plan], payments: [theirs] };
    expect(overPaidP(ours, plan, server)).toBe(50_000);
    expect(overPaidP(ours, plan, { ...server, payments: [{ ...theirs, voided: true }] })).toBe(0);
    const r = replayRecords(item({ records: [{ k: 'payment', id: 'p1', d: ours }] }), server);
    expect(r.records.map((x) => x.id)).toEqual(['p1']);
    expect((r.records[0].d as Payment).receiptNo).toBe('2026-27/D1-0001');
    expect(r.note).toBe('Asha has now paid ₹500 too much: another desk also took money for the same plan. Please ask the owner to check.');
    // Within what is owed: no note.
    expect(replayRecords(item({ records: [{ k: 'payment', id: 'p1', d: { ...ours, amountP: 50_000 } }] }), server).note).toBeUndefined();
  });

  it('the review list: every waiting thing, oldest first, with its money, receipt and where it stands', () => {
    const asha = { id: 'm2', fullName: 'Ravi Kumar', phone: '+912' } as Member;
    const rows = waitingList([
      item({ id: 'b', kind: 'member', at: 20, memberId: 'm2', records: [{ k: 'member', id: 'm2', d: asha }] }),
      item({ id: 'a', at: 10, records: [{ k: 'payment', id: 'p1', d: { id: 'p1', amountP: 700, receiptNo: '2026-27/D1-0001' } }], held: 'Not sent' }),
      item({ id: 'c', kind: 'checkIn', at: 30, memberId: 'm2', records: [{ k: 'visit', id: 'v1', d: { id: 'v1' } }], waitReason: 'later' }),
    ]);
    expect(rows.map((r) => [r.id, r.state, r.name, r.amountP, r.receiptNo])).toEqual([
      ['a', 'held', null, 700, '2026-27/D1-0001'],
      ['b', 'sending', 'Ravi Kumar', null, null],
      ['c', 'waits', null, null, null],
    ]);
  });
});

describe('offline front desk: the words on the bar (pure)', () => {
  const row = (over: Partial<WaitingRow>): WaitingRow => ({ id: 'i', kind: 'payment', at: 0, memberId: 'm', name: null, amountP: null, receiptNo: null, state: 'sending', ...over });
  it('says how many wait, and what each one is', () => {
    expect(offlineHeadline(3)).toBe('Offline: 3 waiting to send.');
    expect(offlineHeadline(0)).toBe('Offline: nothing waiting to send.');
    expect(waitingRowWords(row({ amountP: 100_000, receiptNo: '2026-27/D1-0001' }))).toBe('Payment ₹1,000, receipt 2026-27/D1-0001');
    expect(waitingRowWords(row({ kind: 'sale', amountP: 150_000, receiptNo: 'B2/26-27/D1-0002' }))).toBe('Plan sold, ₹1,500 paid, receipt B2/26-27/D1-0002');
    expect(waitingRowWords(row({ kind: 'sale' }))).toBe('Plan sold');
    expect(waitingRowWords(row({ kind: 'push', amountP: 50_000, receiptNo: '2026-27/0002' }))).toBe('Payment ₹500 (not confirmed yet), receipt 2026-27/0002');
    expect(waitingRowWords(row({ kind: 'checkIn' }))).toBe('Check-in');
    expect(waitingRowWords(row({ kind: 'member' }))).toBe('New member');
    expect(waitingRowWords(row({ kind: 'memberEdit' }))).toBe('Change to details');
    expect(waitingStateWords('held')).toBe('Not sent: ask the owner');
    expect(waitingStateWords('waits')).toBe('Waiting to send');
  });
});

// ---------------------------------------------------------------- two desks and the whole "Edit member" form

const at = (s: string) => Date.parse(`${s}:00+05:30`);
const TWELVE = Array.from({ length: 12 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);

/** QR visits written by the gym server: no pass company on them. */
function qr(server: Server, memberId: string, ...days: string[]) {
  server.version += 1;
  for (const d of days) {
    const id = `qr-${memberId}-${d}`;
    const visit = { id, gymId: 'g1', memberId, visitedOn: d, checkedInAt: at(`${d}T07:00`), source: 'app' };
    server.rows.set(`visit:${id}`, { r: { k: 'visit', id, d: visit } as CrmRecord, ver: server.version });
  }
}

/** Riya, on FITPASS since 1 Nov 2026 with 12 QR visits of 1 to 12 Nov; desk A and desk B, 20 Nov, 10:00. */
async function riyaOnTwoDesks(over: Partial<MemberDraft> = {}) {
  const server = new Server();
  const ta = { now: at('2026-11-20T10:00') };
  const tb = { now: at('2026-11-20T10:00') };
  const a = device(server, 'key-a', ta, memoryOutbox(), () => dateISOFromEpoch(ta.now));
  const b = device(server, 'key-b', tb, memoryOutbox(), () => dateISOFromEpoch(tb.now));
  await a.desk.load();
  const base = { ...draft('Riya Shah', '+919829044444'), address: 'Old street', joinedOn: '2026-11-01' };
  const { id } = await a.desk.createMember({ ...base, passCompany: 'FITPASS', passSince: '2026-11-01', ...over });
  qr(server, id, ...TWELVE);
  await a.desk.refresh();
  await b.desk.load();
  const open = async () => (await a.desk.load()).members.find((m) => m.id === id)!;
  const riya = () => server.list<Member>('member').find((m) => m.id === id)!;
  const online = async () => {
    server.down = false;
    await a.desk.refresh();
  };
  const notes = () => a.desk.deskState().notes.map((n) => n.text);
  return { server, a, b, id, open, riya, online, notes };
}

const boxes = (m: Member, change: Partial<MemberFormDraft>) => {
  const typed = { ...memberToForm(m), ...change };
  const checked = validateMember(typed, '2026-11-28');
  if (!checked.ok) throw new Error(checked.message);
  return checked.value;
};

/** What "Edit member" sends for these boxes; `opened` is the member when the form opened. */
function form(opened: Member, change: Partial<MemberFormDraft> = {}, pass: string | null = passCompanyOf(opened)): Partial<MemberDraft> {
  return memberEditPatch(opened, boxes(opened, change), { passCompany: pass });
}

/** An edit that holds all details of the member, not only the changed ones. */
function allDetails(opened: Member, change: Partial<MemberFormDraft>): Partial<MemberDraft> {
  const pass = passCompanyOf(opened);
  return { ...boxes(opened, change), allBranches: opened.allBranches === true, passCompany: pass, passSince: pass ? (opened.passSince ?? '2026-11-28') : null };
}

/** Pass visits per company on the server, as the page counts them: { FITPASS: 12 }. */
function counts(server: Server): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of passVisitLines(server.list<Member>('member'), server.list<Visit>('visit'))) out[l.company] = (out[l.company] ?? 0) + 1;
  return out;
}

const NEWER_HERE = 'Riya Shah’s details were also changed on another device, but the change made here is newer, so it was kept.';
const NEWER_THERE = 'Riya Shah’s details were changed on another device later, so that newer change was kept.';
const THEIRS = { fullName: 'Riya Sen', phone: '+919829055555' };

describe('a save sends only what this person changed (member-edit-own-fields)', () => {
  it('both online', async () => {
    const { server, a, b, id, open, riya, notes } = await riyaOnTwoDesks();
    const opened = await open();
    b.t.now = at('2026-11-27T10:00');
    await b.desk.updateMember(id, { ...THEIRS, passCompany: 'cultpass' });
    await a.desk.refresh();
    a.t.now = at('2026-11-28T10:00');
    await a.desk.updateMember(id, form(opened, { address: 'New street' }));
    expect(riya()).toMatchObject({ ...THEIRS, passCompany: 'cultpass', address: 'New street' });
    expect(server.stale).toBe(0);
    expect(notes()).toEqual([]);
  });

  it('sent again after a refusal', async () => {
    const { server, a, b, id, open, riya } = await riyaOnTwoDesks();
    const opened = await open();
    await b.desk.updateMember(id, { ...THEIRS, passCompany: 'cultpass' });
    const before = server.pushes;
    await a.desk.updateMember(id, form(opened, { address: 'New street' }));
    expect(riya()).toMatchObject({ ...THEIRS, passCompany: 'cultpass', address: 'New street' });
    expect(server.stale).toBe(1);
    expect(server.pushes - before).toBe(1);
  });

  it('without internet', async () => {
    const { server, a, b, id, open, riya, online, notes } = await riyaOnTwoDesks();
    const opened = await open();
    await goOffline(server, a.desk);
    a.t.now = at('2026-11-28T11:00');
    await a.desk.updateMember(id, form(opened, { address: 'New street' }));
    server.down = false;
    b.t.now = at('2026-11-28T12:00');
    await b.desk.updateMember(id, THEIRS);
    await online();
    expect(riya()).toMatchObject({ ...THEIRS, address: 'New street' });
    expect(notes()).toEqual([]);
  });

  it('without internet, after a refresh', async () => {
    const { server, a, b, id, open, riya, online, notes } = await riyaOnTwoDesks();
    const opened = await open();
    await b.desk.updateMember(id, THEIRS);
    await a.desk.refresh();
    await goOffline(server, a.desk);
    a.t.now = at('2026-11-28T11:00');
    await a.desk.updateMember(id, form(opened, { address: 'New street' }));
    await online();
    expect(riya()).toMatchObject({ ...THEIRS, address: 'New street' });
    expect(notes()).toEqual([]);
  });

  for (const when of ['2026-11-28T09:00', '2026-11-28T12:00']) {
    it(`a waiting edit that holds all details (the other desk saved at ${when.slice(11)})`, async () => {
      const { server, a, b, id, open, riya, online, notes } = await riyaOnTwoDesks();
      const opened = await open();
      await goOffline(server, a.desk);
      a.t.now = at('2026-11-28T11:00');
      await a.desk.updateMember(id, allDetails(opened, { address: 'New street' }));
      server.down = false;
      b.t.now = at(when);
      await b.desk.updateMember(id, { ...THEIRS, passCompany: 'cultpass', allBranches: true });
      await online();
      expect(riya()).toMatchObject({ ...THEIRS, passCompany: 'cultpass', allBranches: true, address: 'New street' });
      expect(notes()).toEqual([]);
    });
  }

  it('a waiting edit of a pass member with no saved first day', async () => {
    const { server, a, id, open, riya, online } = await riyaOnTwoDesks({ passSince: null });
    const opened = await open();
    await goOffline(server, a.desk);
    a.t.now = at('2026-11-28T11:00');
    await a.desk.updateMember(id, allDetails(opened, { notes: 'Knee' }));
    await online();
    expect(riya().notes).toBe('Knee');
    expect(riya().passSince ?? null).toBeNull();
    expect(counts(server)).toEqual({ FITPASS: 12 });
  });

  it('the pass company and its first day go together', async () => {
    const { server, a, b, id, open, riya, online } = await riyaOnTwoDesks({ passCompany: null, passSince: null });
    b.t.now = at('2026-11-28T08:00');
    await b.desk.updateMember(id, { passCompany: 'FITPASS' });
    qr(server, id, '2026-11-28');
    await a.desk.refresh();
    const opened = await open();
    expect(opened.passSince).toBe('2026-11-28');
    await goOffline(server, a.desk);
    a.t.now = at('2026-11-28T11:00');
    await a.desk.updateMember(id, form(opened, {}, 'cultpass'));
    server.down = false;
    b.t.now = at('2026-11-28T10:00');
    await b.desk.updateMember(id, { passCompany: null });
    await online();
    expect(riya()).toMatchObject({ passCompany: 'cultpass', passSince: '2026-11-28' });
    expect(counts(server)).toEqual({ cultpass: 1 });
  });

  it('a number that another member has now', async () => {
    const { server, a, b, id, open, riya, online, notes } = await riyaOnTwoDesks();
    const opened = await open();
    await goOffline(server, a.desk);
    a.t.now = at('2026-11-28T11:00');
    await a.desk.updateMember(id, allDetails(opened, { notes: 'Knee' }));
    server.down = false;
    await b.desk.updateMember(id, { phone: '+919829055555' });
    await b.desk.createMember(draft('Meena Shah', '+919829044444'));
    await online();
    expect(riya()).toMatchObject({ phone: '+919829055555', notes: 'Knee' });
    expect(riya().duplicateOf ?? null).toBeNull();
    expect(notes()).toEqual([]);
  });

  it('the app closed before sending: the edit still waits and goes once', async () => {
    const { server, a, id, open, riya } = await riyaOnTwoDesks();
    const opened = await open();
    await goOffline(server, a.desk);
    await a.desk.updateMember(id, form(opened, { address: 'New street' }));
    const before = server.pushes;
    server.down = false;
    const again = device(server, 'key-a', a.t, a.outbox, () => dateISOFromEpoch(a.t.now));
    await again.desk.load();
    await again.desk.refresh();
    expect(riya().address).toBe('New street');
    expect(server.pushes - before).toBe(1);
    expect(again.desk.deskState().waiting).toBe(0);
  });

  for (const online of [true, false]) {
    it(`a save gets no answer, then the first text is typed back (${online ? 'the internet is back' : 'still no internet'})`, async () => {
      const { server, a, id, open, riya } = await riyaOnTwoDesks();
      const opened = await open();
      // The gym gets the first save, and the internet goes before its answer.
      const push = server.push.bind(server);
      server.push = async (...args) => {
        await push(...args);
        server.push = push;
        server.down = true;
        throw new TypeError('Failed to fetch');
      };
      const first = form(opened, { address: 'New street' });
      await expect(a.desk.updateMember(id, first)).rejects.toThrow();
      expect(riya().address).toBe('New street');
      const undo = memberEditPatch(opened, boxes(opened, {}), { passCompany: passCompanyOf(opened) }, Object.keys(first) as (keyof MemberDraft)[]);
      expect(undo).toEqual({ address: 'Old street' });
      if (!online) {
        await goOffline(server, a.desk);
        a.t.now = at('2026-11-28T11:00');
        await a.desk.updateMember(id, undo);
      }
      server.down = false;
      await a.desk.refresh();
      if (online) await a.desk.updateMember(id, undo);
      expect(riya().address).toBe('Old street');
      expect(a.desk.deskState().waiting).toBe(0);
    });
  }

  /** Desk A saves "Street B" online, but the save does not reach the gym; then it saves `change` without internet. */
  async function notReached(change: Partial<MemberFormDraft>) {
    const r = await riyaOnTwoDesks();
    const opened = await r.open();
    const first = form(opened, { address: 'Street B' });
    r.server.down = true;
    await expect(r.a.desk.updateMember(r.id, first)).rejects.toThrow();
    expect(r.riya().address).toBe('Old street');
    await goOffline(r.server, r.a.desk);
    r.a.t.now = at('2026-11-28T11:00');
    await r.a.desk.updateMember(r.id, memberEditPatch(opened, boxes(opened, change), { passCompany: passCompanyOf(opened) }, Object.keys(first) as (keyof MemberDraft)[]));
    expect(r.a.desk.deskState().waiting).toBe(1);
    return r;
  }

  it('an edit that waits is sent after the page was closed', async () => {
    const { server, a, riya } = await notReached({ address: 'Street B' });
    server.down = false;
    const again = device(server, 'key-a', a.t, a.outbox, () => dateISOFromEpoch(a.t.now));
    await again.desk.load();
    await again.desk.refresh();
    expect(riya().address).toBe('Street B');
    expect(again.desk.deskState().waiting).toBe(0);
    expect(again.desk.deskState().notes).toEqual([]);
  });

  it('an edit that waits is sent after another desk checked somebody in', async () => {
    const { server, a, b, id, riya, online, notes } = await notReached({ address: 'Street B' });
    server.down = false;
    b.t.now = at('2026-11-28T12:00');
    await b.desk.checkIn(id, '2026-11-28', 'desk', '2026-11-28');
    await online();
    expect(riya().address).toBe('Street B');
    expect(a.desk.deskState().waiting).toBe(0);
    expect(notes()).toEqual([]);
  });

  it('an edit that waits holds a third text, and another desk saves the name later: both are there', async () => {
    const { server, b, id, riya, online, notes } = await notReached({ address: 'Street C' });
    server.down = false;
    b.t.now = at('2026-11-28T12:00');
    await b.desk.updateMember(id, { fullName: 'Riya Sen' });
    await online();
    expect(riya()).toMatchObject({ fullName: 'Riya Sen', address: 'Street C' });
    expect(notes()).toEqual([]);
  });

  it('the same detail, both online: the newer save wins', async () => {
    const { a, b, id, open, riya, notes } = await riyaOnTwoDesks();
    const opened = await open();
    await b.desk.updateMember(id, { address: 'Street B' });
    await a.desk.refresh();
    await a.desk.updateMember(id, form(opened, { address: 'Street A' }));
    expect(riya().address).toBe('Street A');
    expect(notes()).toEqual([]);
  });

  for (const [title, when, kept, note] of [
    ['ours without internet, and later', '2026-11-28T09:00', 'Street A', NEWER_HERE],
    ['ours without internet, and earlier', '2026-11-28T12:00', 'Street B', NEWER_THERE],
  ] as const) {
    it(`the same detail, ${title}: the newer save wins, and the desk reads which one`, async () => {
      const { server, a, b, id, open, riya, online, notes } = await riyaOnTwoDesks();
      const opened = await open();
      await goOffline(server, a.desk);
      a.t.now = at('2026-11-28T11:00');
      await a.desk.updateMember(id, form(opened, { address: 'Street A' }));
      server.down = false;
      b.t.now = at(when);
      await b.desk.updateMember(id, { address: 'Street B' });
      await online();
      expect(riya().address).toBe(kept);
      expect(notes()).toEqual([note]);
    });
  }
});

describe('old pass visits keep their company, with two desks (R-829)', () => {
  /** Desk A has no internet; it saves on 28 Nov, 11:00. Then Riya scans the QR on 28 and 29 Nov, and it is sent on 30 Nov. */
  async function changedOffline(passCompany: string | null) {
    const r = await riyaOnTwoDesks();
    await goOffline(r.server, r.a.desk);
    r.a.t.now = at('2026-11-28T11:00');
    await r.a.desk.updateMember(r.id, { passCompany });
    qr(r.server, r.id, '2026-11-28', '2026-11-29');
    r.a.t.now = at('2026-11-30T10:00');
    await r.online();
    return r;
  }

  it('the company is changed without internet: the day of the change counts, not the day it was sent', async () => {
    const { server, riya, notes } = await changedOffline('cultpass');
    expect(riya()).toMatchObject({ passCompany: 'cultpass', passSince: '2026-11-28' });
    expect(counts(server)).toEqual({ FITPASS: 12, cultpass: 2 });
    expect(notes()).toEqual([]);
  });

  it('unticked without internet: the visit of that day stays too, the next day is a normal visit', async () => {
    const { server } = await changedOffline(null);
    expect(counts(server)).toEqual({ FITPASS: 13 });
    const next = server.list<Visit>('visit').find((v) => v.visitedOn === '2026-11-29')!;
    expect(next.passCompany ?? null).toBeNull();
  });

  it('two desks pick the same new company: the first day of the first desk stays', async () => {
    const { server, a, b, id, riya, online, notes } = await riyaOnTwoDesks();
    await goOffline(server, a.desk);
    server.down = false;
    b.t.now = at('2026-11-27T10:00');
    await b.desk.updateMember(id, { passCompany: 'cultpass' });
    qr(server, id, '2026-11-27');
    server.down = true;
    a.t.now = at('2026-11-28T11:00');
    await a.desk.updateMember(id, { passCompany: 'cultpass' });
    await online();
    expect(riya().passSince).toBe('2026-11-27');
    expect(counts(server)).toEqual({ FITPASS: 12, cultpass: 1 });
    expect(notes()).toEqual([]);
  });

  it('the owner moves the earlier visits without internet', async () => {
    const { server, a, id, riya, online } = await riyaOnTwoDesks();
    await goOffline(server, a.desk);
    a.t.now = at('2026-11-28T11:00');
    await a.desk.updateMember(id, { passCompany: 'cultpass' }, 'FITPASS');
    await online();
    expect(riya().passSince).toBe('2026-11-01');
    expect(counts(server)).toEqual({ cultpass: 12 });
  });

  for (const how of ['online', 'without internet'] as const) {
    it(`the owner moves the earlier visits ${how}, and another desk picked the same company meanwhile`, async () => {
      const { server, a, b, id, riya, online, notes } = await riyaOnTwoDesks();
      if (how === 'without internet') await goOffline(server, a.desk);
      server.down = false;
      b.t.now = at('2026-11-27T10:00');
      await b.desk.updateMember(id, { passCompany: 'cultpass' });
      a.t.now = at('2026-11-28T11:00');
      server.down = how === 'without internet';
      await a.desk.updateMember(id, { passCompany: 'cultpass' }, 'FITPASS');
      await online();
      expect(riya()).toMatchObject({ passCompany: 'cultpass', passSince: '2026-11-27' });
      expect(counts(server)).toEqual({ cultpass: 12 });
      expect(notes()).toEqual([]);
    });
  }

  it('another desk picked a third company later: it stays, nothing moves, and the desk reads so', async () => {
    const { server, a, b, id, riya, online, notes } = await riyaOnTwoDesks();
    await goOffline(server, a.desk);
    a.t.now = at('2026-11-28T11:00');
    await a.desk.updateMember(id, { passCompany: 'cultpass' }, 'FITPASS');
    server.down = false;
    b.t.now = at('2026-11-29T10:00');
    await b.desk.updateMember(id, { passCompany: 'Fitternity' });
    await online();
    expect(riya().passCompany).toBe('Fitternity');
    expect(counts(server)).toEqual({ FITPASS: 12 });
    expect(notes()).toEqual([`${NEWER_THERE} Earlier visits were not moved.`]);
  });

  it('a member scans while the desk saves: refused once, saved once, and that visit is counted right', async () => {
    const { server, a, id } = await riyaOnTwoDesks();
    a.t.now = at('2026-11-28T10:00');
    qr(server, id, '2026-11-27');
    const before = server.pushes;
    await a.desk.updateMember(id, { passCompany: 'cultpass' });
    expect(server.stale).toBe(1);
    expect(server.pushes - before).toBe(1);
    expect(counts(server)).toEqual({ FITPASS: 13 });
  });

  it('the save gets no answer: the member and the 12 visits went in one save, once', async () => {
    const { server, a, id } = await riyaOnTwoDesks();
    a.t.now = at('2026-11-28T10:00');
    const before = server.pushes;
    server.loseReply = 1;
    await a.desk.updateMember(id, { passCompany: 'cultpass' });
    await a.desk.refresh();
    expect(server.pushes - before).toBe(1);
    expect(server.last.map((r) => r.k).sort()).toEqual(['member', ...Array.from({ length: 12 }, () => 'visit')]);
    expect(counts(server)).toEqual({ FITPASS: 12 });
  });
});

// ------------------------------------------------------------------ a full desk computer (R-1316)

/**
 * A computer on which the offline copy and the waiting list share the room. `full`: a new item fits only when the copy is
 * gone, and a new copy only when nothing waits. `hopeless`: nothing fits. `blocked`: the browser gives no storage at all.
 * `noCopy`: the room of the removed copy is not back yet, so no copy fits.
 */
function smallComputer() {
  const s = { full: false, hopeless: false, blocked: false, noCopy: false, clears: 0, asked: 0 };
  const kept = new Map<string, SavedGym>();
  const inner = memoryOutbox();
  const quota = () => Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' });
  const outbox: typeof inner = {
    ...inner,
    async update(gymId: string, change: Parameters<OutboxStore['update']>[1]) {
      s.asked += 1;
      if (s.blocked) throw new Error('the waiting list on this device could not be opened');
      if (s.hopeless || (s.full && kept.size > 0)) throw quota();
      return inner.update(gymId, change);
    },
  };
  const saved: SavedCopyStore = {
    load: async (id) => kept.get(id) ?? null,
    async save(id, copy) {
      if (s.noCopy || (s.full && (inner.docs.get('g1')?.items.length ?? 0) > 0)) throw quota();
      kept.clear();
      kept.set(id, JSON.parse(JSON.stringify(copy)));
    },
    async clear() {
      s.clears += 1;
      kept.clear();
    },
  };
  return { s, kept, outbox, saved, waiting: () => (inner.docs.get('g1')?.items ?? []).map((i) => i.kind) };
}

const soon = () => new Promise((r) => setTimeout(r, 0));

async function smallDesk(more: Partial<CloudCrmOptions> = {}) {
  const pc = smallComputer();
  const waits: number[] = [];
  const g = await gymWithDue(pc.outbox, { saved: pc.saved, wait: async (ms) => void waits.push(ms), ...more });
  await soon();
  expect(pc.kept.size).toBe(1);
  await goOffline(g.server, g.desk);
  waits.length = 0;
  return { ...g, pc, waits };
}

describe('R-1316: a full desk computer with no internet', () => {
  it('money pushes the offline copy out; it stays out until the money is sent, and then it comes back', async () => {
    const { server, desk, asha, membership, pc } = await smallDesk();
    pc.s.full = true;
    await desk.recordPayment(pay(asha.id, membership.id, 50_000));
    expect([pc.waiting(), pc.kept.size, pc.s.clears]).toEqual([['payment'], 0, 1]);
    // A second payment has room: the copy went already.
    await desk.recordPayment(pay(asha.id, membership.id, 30_000));
    expect([pc.waiting().length, pc.s.clears]).toEqual([2, 1]);

    server.down = false;
    await desk.refresh();
    await desk.refresh();
    await soon();
    expect(server.list<Payment>('payment').map((p) => p.amountP).sort()).toEqual([30_000, 50_000]);
    expect([pc.waiting(), pc.kept.size]).toEqual([[], 1]);
    expect([...pc.kept.values()][0].records.filter((r) => r.k === 'payment')).toHaveLength(2);
  });

  it('a new member pushes the copy out too; a check-in does not, and does not hold up the desk', async () => {
    const { desk, asha, pc, waits } = await smallDesk();
    pc.s.full = true;
    await expect(desk.checkIn(asha.id, TODAY, 'desk', TODAY)).rejects.toThrow(NOT_KEPT_WORDS);
    expect([pc.waiting(), pc.kept.size, waits]).toEqual([[], 1, []]);
    await desk.createMember(draft('Riya Sharma', '+919829022222'));
    expect([pc.waiting(), pc.kept.size]).toEqual([['member'], 0]);
  });

  it('even that is not enough: the desk is told, and the offline copy is back', async () => {
    const { server, desk, asha, membership, pc, waits } = await smallDesk();
    pc.s.full = true;
    pc.s.hopeless = true;
    const input = pay(asha.id, membership.id, 50_000);
    await expect(desk.recordPayment(input)).rejects.toThrow(NOT_KEPT_WORDS);
    expect(waits).toEqual([300, 1000, 3000]);
    expect([pc.waiting(), pc.kept.size]).toEqual([[], 1]);
    // The panel still opens from the copy that was put back.
    const again = device(server, 'key-desk', undefined, pc.outbox, undefined, { saved: pc.saved });
    expect((await again.desk.load()).members.map((m) => m.fullName)).toEqual(['Asha Verma']);
    // The same press again, with room: one payment.
    pc.s.hopeless = false;
    await desk.recordPayment(input);
    server.down = false;
    await desk.refresh();
    expect(server.list<Payment>('payment')).toHaveLength(1);
  });

  it('the copy cannot come back at once: it comes back at a later look, also with no internet', async () => {
    const { desk, asha, membership, pc } = await smallDesk();
    Object.assign(pc.s, { full: true, hopeless: true, noCopy: true });
    await expect(desk.recordPayment(pay(asha.id, membership.id, 50_000))).rejects.toThrow(NOT_KEPT_WORDS);
    expect([pc.waiting(), pc.kept.size]).toEqual([[], 0]);
    pc.s.noCopy = false;
    await desk.refresh().catch(() => undefined);
    await soon();
    expect([pc.waiting(), pc.kept.size]).toEqual([[], 1]);
  });

  it('"Clear this device" while the copy is out: the next copy is kept as always', async () => {
    const { server, desk, asha, membership, pc } = await smallDesk();
    pc.s.full = true;
    await desk.recordPayment(pay(asha.id, membership.id, 50_000));
    expect([pc.waiting(), pc.kept.size]).toEqual([['payment'], 0]);
    await desk.clearDevice();
    server.down = false;
    pc.s.full = false;
    await desk.refresh();
    await soon();
    expect([pc.waiting(), pc.kept.size]).toEqual([[], 0]);
    await desk.createMember(draft('Riya Sharma', '+919829022222'));
    await soon();
    expect(pc.kept.size).toBe(1);
  });

  it('the browser blocks its storage: the same words as before, and the copy is not touched', async () => {
    const { desk, asha, membership, pc, waits } = await smallDesk();
    pc.s.blocked = true;
    await expect(desk.recordPayment(pay(asha.id, membership.id, 50_000))).rejects.toThrow(NOT_KEPT_WORDS);
    expect([pc.s.clears, pc.kept.size, waits]).toEqual([0, 1, []]);
  });

  it('switched off, a full computer refuses the payment as before, and the copy stays', async () => {
    const { desk, asha, membership, pc } = await smallDesk({ fullBrowserSafe: false });
    pc.s.full = true;
    await expect(desk.recordPayment(pay(asha.id, membership.id, 50_000))).rejects.toThrow(NOT_KEPT_WORDS);
    expect([pc.s.clears, pc.kept.size]).toEqual([0, 1]);
  });

  it('still works: with room, the payment waits and the copy stays', async () => {
    const { desk, asha, membership, pc } = await smallDesk();
    await desk.recordPayment(pay(asha.id, membership.id, 50_000));
    expect([pc.waiting(), pc.kept.size, pc.s.clears]).toEqual([['payment'], 1, 0]);
  });

  it('the offline line names the day when the details are not from today', () => {
    const at = new Date(2026, 9, 24, 19, 42).getTime();
    expect(detailsFrom(at, new Date(2026, 9, 24, 22, 0).getTime())).toMatch(/^7:42\s?pm$/i);
    expect(detailsFrom(at, new Date(2026, 9, 25, 9, 0).getTime())).toMatch(/^24 Oct, 7:42\s?pm$/i);
  });
});
