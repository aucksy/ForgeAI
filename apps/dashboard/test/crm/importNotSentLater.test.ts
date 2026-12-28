/**
 * R-1261 (openspec/changes/import-never-sends-itself-later): an import that got no answer never waits on the device, for its
 * page tells the owner to undo it and to import the file again. The cancel of a receipt does wait, and arrives.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { ImportTermItem, RecordPaymentInput } from '../../src/crm/data/adapter';
import { CloudCrmData, STUCK_CANCEL_WORDS, cancelWaitsWords, payAfterCancelWords, STUCK_WORDS, type CrmCloudApi, type CrmRecord, type PullResult } from '../../src/crm/data/cloud';
import { newRequestId } from '../../src/crm/data/local';
import { IMPORT_NOT_FINISHED_WORDS, isMoneyPush, memoryOutbox, waitingList, waitingSummary, type OutboxItem } from '../../src/crm/data/outbox';
import { DeskBar, waitingRowWords } from '../../src/crm/ui/offline';
import { saysAllSent } from '../../src/crm/ui/offlineContext';
import type { Member, MemberDraft, Membership, Payment } from '../../src/crm/types';

// The bar reads who is signed in: here the front desk (staff), who gets no button to repair anything.
vi.mock('../../src/crm/auth/AuthProvider', async (real) => ({ ...(await real<object>()), useRole: () => 'staff' }));

const TODAY = '2026-12-25';
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-25T12:00:00+05:30') });
});
afterAll(() => {
  vi.useRealTimers();
});
const RAMESH = { staffId: 's-ramesh', name: 'Ramesh', role: 'owner' as const };
const SITA = { staffId: 's-sita', name: 'Sita', role: 'owner' as const };
const DESK = { staffId: 's-desk', name: 'Dev', role: 'staff' as const };

class Server implements CrmCloudApi {
  version = 0;
  rows = new Map<string, { r: CrmRecord; ver: number }>();
  log = new Map<string, number>();
  down = false;
  /** The save goes in and only its answer is lost. */
  loseAnswer = false;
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
    if (base !== this.version) throw new Error('STALE');
    const taken = new Set([...this.rows.values()].filter((x) => x.r.k === 'payment' && !x.r.x).map((x) => (x.r.d as Payment).receiptNo));
    for (const r of records) {
      if (r.k !== 'payment' || r.x || this.rows.has(`payment:${r.id}`)) continue;
      const no = (r.d as Payment).receiptNo;
      if (taken.has(no)) throw new Error('DUP_RECEIPT');
      taken.add(no);
    }
    this.version += 1;
    for (const r of records) this.rows.set(`${r.k}:${r.id}`, { r: JSON.parse(JSON.stringify(r)) as CrmRecord, ver: this.version });
    this.log.set(pushId, this.version);
    if (this.loseAnswer) {
      this.down = true;
      throw new TypeError('Failed to fetch');
    }
    return this.version;
  }
  list<T>(k: string): T[] {
    return [...this.rows.values()].filter((x) => x.r.k === k && !x.r.x).map((x) => x.r.d as T);
  }
}

const draft = (fullName: string, phone: string) =>
  ({ fullName, phone, email: null, gender: 'female', dateOfBirth: null, address: null, emergencyName: null, emergencyPhone: null, joinedOn: TODAY, photoUri: null, notes: null, archived: false }) as MemberDraft;

const term = (phone: string, startsOn: string, endsOn: string, paidP: number): ImportTermItem =>
  ({
    phone,
    term: { planName: 'Monthly', length: { unit: 'month', count: 1 }, startsOn, endsOn, priceP: 150_000, priceKnown: true, paidP, paidOn: startsOn, paidOnGiven: true, dueP: null, totalP: null },
  }) as unknown as ImportTermItem;

const pay = (memberId: string, membershipId: string, amountP: number): RecordPaymentInput => ({
  memberId, membershipId, amountP, method: 'cash', paidOn: TODAY, reference: null, note: null, collectedBy: null, requestId: newRequestId(),
});

const ASHA = '+919829011111';
const BINA = '+919829022222';
const FOUR = [
  term(ASHA, '2026-10-01', '2026-10-31', 150_000),
  term(ASHA, '2026-11-01', '2026-11-30', 100_000),
  term(BINA, '2026-10-05', '2026-11-04', 150_000),
  term(BINA, '2026-11-05', '2026-12-04', 120_000),
];

async function gym() {
  const t = { now: Date.parse('2026-12-25T12:00:00+05:30') };
  const server = new Server();
  const outbox = memoryOutbox();
  const open = (key: string, person: typeof RAMESH | typeof SITA | typeof DESK = RAMESH, store = outbox) =>
    new CloudCrmData(key, server, { outbox: store, now: () => (t.now += 1), today: () => TODAY, wait: async () => undefined, person, role: person.role });
  const desk = open('k');
  await desk.load();
  await desk.prepareOfflinePayments();
  await desk.createPlan({ name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150_000, joiningFeeP: 0, description: null, active: true, sortOrder: 1 });
  const asha = await desk.createMember(draft('Asha Verma', ASHA));
  const bina = await desk.createMember(draft('Bina Rao', BINA));
  const other = open('k2', SITA, memoryOutbox());
  await other.load();
  return { server, desk, other, outbox, open, asha, bina, t };
}

const amounts = (s: Server) => s.list<Payment>('payment').map((p) => p.amountP).sort((a, b) => a - b);

/** The import's own save gets no answer. */
async function stoppedImport(g: Awaited<ReturnType<typeof gym>>, lands = false) {
  if (lands) g.server.loseAnswer = true;
  else g.server.down = true;
  const err = (await g.desk.importTerms(FOUR, 'imp-1').catch((e: Error) => e)) as Error;
  g.server.loseAnswer = false;
  g.server.down = false;
  return err;
}

/** An import that a panel of before this change kept on the device. */
async function keptByOldPanel(g: Awaited<ReturnType<typeof gym>>, records: CrmRecord[], base: number) {
  const item: OutboxItem = { id: newRequestId(), kind: 'push', at: g.t.now, memberId: g.asha.id, takenBy: { staffId: RAMESH.staffId, name: RAMESH.name }, records, base };
  await g.outbox.update('g1', (doc) => ({ ...doc, items: [...doc.items, item] }));
}

const importRecords = (s: Server): CrmRecord[] => [...s.rows.values()].filter((x) => x.r.k === 'membership' || x.r.k === 'payment').map((x) => JSON.parse(JSON.stringify(x.r)) as CrmRecord);

describe('R-1261: an import that got no answer', () => {
  it('nothing of it waits on this device, and no words about a payment are shown', async () => {
    const g = await gym();
    const err = await stoppedImport(g);
    expect(err.message).not.toBe(STUCK_WORDS);
    expect(g.outbox.docs.get('g1')?.items ?? []).toEqual([]);
    expect(g.desk.deskState()).toMatchObject({ waiting: 0, held: [] });
  });

  it('another device imports the same file: each plan and receipt is there once, also after this device looks again', async () => {
    const g = await gym();
    await stoppedImport(g);
    await g.other.refresh();
    await g.other.importTerms(FOUR, 'imp-2');
    await g.desk.refresh();
    await g.desk.refresh();
    // The next action of this device sends nothing of the old import either.
    await g.desk.createMember(draft('Chitra Das', '+919829033333'));
    expect(g.server.list<Membership>('membership')).toHaveLength(4);
    expect(amounts(g.server)).toEqual([100_000, 120_000, 150_000, 150_000]);
  });

  it('R-1367: the answer of the undo was lost: the next tap finishes it and never says that it was not undone', async () => {
    const g = await gym();
    await g.desk.importTerms(FOUR, 'imp-1');
    g.server.loseAnswer = true;
    await expect(g.desk.undoImport('imp-1')).rejects.toThrow();
    g.server.loseAnswer = false;
    g.server.down = false;
    expect(await g.desk.undoImport('imp-1')).toMatchObject({ payments: 0, memberships: 0, more: false });
    expect(g.server.list<Payment>('payment')).toEqual([]);
  });

  it('it had landed and only the answer was lost: undo, then the same file again, gives each record once', async () => {
    const g = await gym();
    await stoppedImport(g, true);
    await g.desk.refresh();
    await g.desk.undoImport('imp-1');
    expect(g.server.list<Payment>('payment')).toEqual([]);
    await g.desk.importTerms(FOUR, 'imp-2');
    expect(g.server.list<Membership>('membership')).toHaveLength(4);
    expect(amounts(g.server)).toEqual([100_000, 120_000, 150_000, 150_000]);
  });

  it('the page stays open: nothing of the import is sent at the next look, and the next payment is saved at once', async () => {
    const g = await gym();
    await g.desk.importTerms([term(ASHA, '2026-12-01', '2026-12-31', 50_000)], 'imp-0');
    const plan = g.server.list<Membership>('membership')[0];
    await stoppedImport(g);
    await g.desk.refresh();
    expect(g.server.list<Payment>('payment')).toHaveLength(1);
    await g.desk.recordPayment(pay(g.asha.id, plan.id, 20_000));
    expect(amounts(g.server)).toEqual([20_000, 50_000]);
  });
});

describe('R-1261: an import of plans without a paid amount that got no answer', () => {
  const UNPAID = FOUR.map((x) => ({ ...x, term: { ...x.term, paidP: 0 } }));

  /** Asha has a plan of an earlier import. */
  async function withPlan() {
    const g = await gym();
    await g.desk.importTerms([term(ASHA, '2026-12-01', '2026-12-31', 50_000)], 'imp-0');
    return { ...g, plan: g.server.list<Membership>('membership')[0] };
  }

  async function stoppedUnpaid() {
    const g = await withPlan();
    g.server.down = true;
    await expect(g.desk.importTerms(UNPAID, 'imp-1')).rejects.toThrow();
    g.server.down = false;
    return g;
  }

  it('no plan arrives by itself at the next look, and the next payment is saved at once', async () => {
    const { server, desk, asha, plan } = await stoppedUnpaid();
    await desk.refresh();
    expect(server.list<Membership>('membership').map((m) => m.importId)).toEqual(['imp-0']);
    await desk.recordPayment(pay(asha.id, plan.id, 20_000));
    expect(amounts(server)).toEqual([20_000, 50_000]);
    expect(server.list<Membership>('membership')).toHaveLength(1);
  });

  it('the next payment is saved at once, also before this device looks again', async () => {
    const { server, desk, asha, plan } = await stoppedUnpaid();
    await desk.recordPayment(pay(asha.id, plan.id, 20_000));
    expect(amounts(server)).toEqual([20_000, 50_000]);
    expect(server.list<Membership>('membership')).toHaveLength(1);
  });

  it('still works: more days, a cancel or a renewal of an imported plan that got no answer is sent at the next look', async () => {
    type G = Awaited<ReturnType<typeof withPlan>>;
    const edits: [string, (g: G) => Promise<unknown>, (all: Membership[]) => unknown, unknown][] = [
      ['more days', (g) => g.desk.extendMembership(g.plan.id, 5, 'Gym closed'), (all) => all.map((m) => m.endsOn), ['2027-01-05']],
      ['a cancel', (g) => g.desk.cancelMembership(g.plan.id, 'Moved away'), (all) => all.map((m) => m.cancelled), [true]],
      ['a renewal', (g) => g.desk.sellMembership({
        memberId: g.asha.id, planId: g.plan.planId, startsOn: '2027-01-01', priceP: 150_000, joiningFeeP: 0, collectNowP: 0, method: 'cash',
        paidOn: TODAY, reference: null, notes: null, soldBy: null, requestId: newRequestId(),
      } as unknown as Parameters<CloudCrmData['sellMembership']>[0]), (all) => all.map((m) => m.startsOn).sort(), ['2026-12-01', '2027-01-01']],
    ];
    for (const [name, edit, read, want] of edits) {
      const g = await withPlan();
      g.server.down = true;
      await expect(edit(g), name).rejects.toThrow();
      expect(read(g.server.list<Membership>('membership')), name).not.toEqual(want);
      g.server.down = false;
      await g.desk.refresh();
      expect(read(g.server.list<Membership>('membership')), name).toEqual(want);
    }
  });
});

describe('R-1261: an import that an older panel kept on this device', () => {
  /** The records of an import, from a second gym with the same members. */
  async function made() {
    const from = await gym();
    await from.desk.importTerms(FOUR, 'imp-1');
    return importRecords(from.server);
  }

  it('another device saved meanwhile: no part of it is sent, and the desk reads what to do', async () => {
    const records = await made();
    const g = await gym();
    await keptByOldPanel(g, records, g.server.version - 1);
    const was = { waiting: 1, takenOff: g.desk.deskState().takenOff };
    await g.desk.refresh();
    // Never "All sent" beside "did not finish".
    expect(saysAllSent(was, g.desk.deskState())).toBe(false);
    expect(g.server.list<Membership>('membership')).toEqual([]);
    expect(g.server.list<Payment>('payment')).toEqual([]);
    expect(g.desk.deskState()).toMatchObject({ waiting: 0, held: [] });
    expect(g.desk.deskState().notes.map((n) => n.text)).toEqual([IMPORT_NOT_FINISHED_WORDS]);
  });

  it('it is on the server already: it leaves the list without a word', async () => {
    const g = await gym();
    await g.desk.importTerms(FOUR, 'imp-1');
    await keptByOldPanel(g, importRecords(g.server), g.server.version - 1);
    await g.desk.refresh();
    expect(g.server.list<Payment>('payment')).toHaveLength(4);
    expect(g.desk.deskState()).toMatchObject({ waiting: 0, held: [], notes: [] });
  });
});

describe('a cancelled receipt that got no answer', () => {
  async function stuckCancel() {
    const g = await gym();
    await g.desk.importTerms([FOUR[0]], 'imp-1');
    const p = g.server.list<Payment>('payment')[0];
    g.server.down = true;
    await expect(g.desk.voidPayment(p.id, 'Typed twice')).rejects.toThrow(STUCK_CANCEL_WORDS);
    g.server.down = false;
    return { ...g, p };
  }

  it('while it waits, it is shown as a cancel and never as money taken', async () => {
    const { outbox, p } = await stuckCancel();
    const items = outbox.docs.get('g1')!.items;
    expect(waitingSummary(items)).toMatchObject({ waiting: 1, payments: 0, paidP: 0 });
    expect(waitingList(items).map(waitingRowWords)).toEqual([`Cancel of receipt ${p.receiptNo}, ₹1,500 (not confirmed yet)`]);
  });

  it('another device saved meanwhile: the cancel arrives, and nothing else of the receipt changes', async () => {
    const { server, desk, other, p } = await stuckCancel();
    await other.createMember(draft('Chitra Das', '+919829033333'));
    await desk.refresh();
    expect(server.list<Payment>('payment')).toEqual([{ ...p, voided: true, voidReason: 'Typed twice' }]);
    expect(desk.deskState().waiting).toBe(0);
  });

  it('another owner sends it from this device: the money keeps the person who took it', async () => {
    const { server, open, other, p } = await stuckCancel();
    await other.createMember(draft('Chitra Das', '+919829033333'));
    const owner = open('k4', SITA);
    const seen = (await owner.load()).payments.find((x) => x.id === p.id)!;
    expect([seen.voided, seen.collectedBy ?? null, seen.collectedByName ?? null]).toEqual([true, p.collectedBy ?? null, p.collectedByName ?? null]);
    expect(server.list<Payment>('payment')[0].voided).toBe(true);
  });

  it('the front desk signs in on this device: it reads why the right payment cannot be saved yet, and an owner frees it', async () => {
    const { server, open, asha, p } = await stuckCancel();
    const front = open('k5', DESK);
    await front.load();
    expect(front.deskState().waits.map((w) => w.words)).toEqual([cancelWaitsWords('Ramesh')]);
    const right = () => pay(asha.id, p.membershipId!, 120_000);
    await expect(front.recordPayment(right())).rejects.toThrow(payAfterCancelWords('Ramesh'));
    expect(server.list<Payment>('payment').map((x) => [x.amountP, x.voided])).toEqual([[150_000, false]]);
    // The bar at the top of the page: only the cancel waits; it says nothing about the payment that was not saved.
    const onBar = (desk: CloudCrmData) =>
      renderToStaticMarkup(
        createElement(DeskBar, { state: desk.deskState(), allSent: false, names: () => 'Asha Verma', onSendAgain: () => undefined, onDismiss: () => undefined, onAction: async () => undefined }),
      ).replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
    expect(onBar(front)).toContain(`Asha Verma: ${cancelWaitsWords('Ramesh')}`);
    expect(onBar(front)).not.toMatch(/Sending|Internet is back|₹1,200/);
    // Another owner signs in here: the cancel goes, and the desk takes the payment.
    await open('k4', SITA).load();
    const again = open('k5', DESK);
    await again.load();
    expect(onBar(again)).toBe('');
    await again.recordPayment(right());
    expect(server.list<Payment>('payment').map((x) => [x.amountP, x.voided])).toEqual([[150_000, true], [120_000, false]]);
  });

  it('still works: with no cancel that waits, a payment on a paid membership is refused in the words of before', async () => {
    const g = await gym();
    await g.desk.importTerms([FOUR[0]], 'imp-1');
    const p = g.server.list<Payment>('payment')[0];
    await expect(g.desk.recordPayment(pay(g.asha.id, p.membershipId!, 120_000))).rejects.toThrow('This membership is fully paid. Nothing is due on it.');
  });

  it('negative: another device cancelled it first: its reason stays', async () => {
    const { server, desk, other, p } = await stuckCancel();
    await other.refresh();
    await other.voidPayment(p.id, 'Wrong member');
    await desk.refresh();
    expect(server.list<Payment>('payment').map((x) => x.voidReason)).toEqual(['Wrong member']);
    expect(desk.deskState().waiting).toBe(0);
  });
});

it('negative: one payment without an answer is sent once, as before', async () => {
  const { server, desk, other, asha } = await gym();
  await desk.importTerms([term(ASHA, '2026-12-01', '2026-12-31', 50_000)], 'imp-1');
  const plan = server.list<Membership>('membership')[0];
  server.down = true;
  // The desk still believes it is online: the save itself gets no answer.
  await expect(desk.recordPayment(pay(asha.id, plan.id, 20_000))).rejects.toThrow(STUCK_WORDS);
  server.down = false;
  await other.createMember(draft('Chitra Das', '+919829033333'));
  await desk.refresh();
  await desk.refresh();
  expect(amounts(server)).toEqual([20_000, 50_000]);
  expect(server.list<Member>('member')).toHaveLength(3);
});

it('R-1261: a payment on an imported plan, and the cancel of an imported receipt, are still money that waits here', () => {
  const receipt = (more: object) => [{ k: 'payment', id: 'p1', d: { id: 'p1', importId: null, voided: false, ...more } } as unknown as CrmRecord];
  expect(isMoneyPush(receipt({}))).toBe(true);
  expect(isMoneyPush(receipt({ importId: 'imp-1', voided: true }))).toBe(true);
  expect(isMoneyPush(receipt({ importId: 'imp-1' }))).toBe(false);
});
