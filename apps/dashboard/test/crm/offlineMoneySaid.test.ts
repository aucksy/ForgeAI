/**
 * offline-money-said (R-1183, 23 Dec 2026): money taken with no internet that the server refused is said where the
 * desk asks for money, is never dropped by itself, and is never sent for a person who does not exist.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { RecordPaymentInput, SellMembershipInput } from '../../src/crm/data/adapter';
import { CloudCrmData, HELD_PERSONAL_DAYS, type CloudCrmOptions, type CrmCloudApi, type CrmRecord, type PullResult } from '../../src/crm/data/cloud';
import { newRequestId } from '../../src/crm/data/local';
import { heldMoneyOf, memoryOutbox, stuckIds, waitingList, waitingSummary, type OutboxItem, type OutboxStore } from '../../src/crm/data/outbox';
import type { MemberDraft, Membership, Payment } from '../../src/crm/types';
import {
  clearDeviceWaitingWords,
  heldMemberMoneyWords,
  heldMoneyWords,
  removeHeldWords,
  HELD_MONEY_SHORT_WORDS,
} from '../../src/crm/ui/offline';

const TODAY = '2026-12-23';
const NOW = Date.parse('2026-12-23T12:00:00+05:30');
const DAY = 86_400_000;

class Server implements CrmCloudApi {
  version = 0;
  rows = new Map<string, { r: CrmRecord; ver: number }>();
  log = new Map<string, number>();
  down = false;
  pulls = 0;
  /** Every push that arrived, refused or not. */
  asked: CrmRecord[][] = [];
  /** Called at the start of a pull (another device saves something in between). */
  onPull: (() => void) | null = null;
  refuse: ((records: CrmRecord[]) => string | null) | null = null;
  gym = { gymId: 'g1', name: 'Iron Temple', joinCode: 'ABC123', createdAt: 1 };
  put(r: CrmRecord) {
    this.version += 1;
    this.rows.set(`${r.k}:${r.id}`, { r: JSON.parse(JSON.stringify(r)) as CrmRecord, ver: this.version });
  }
  async pull(_key: string, since: number): Promise<PullResult> {
    if (this.down) throw new TypeError('Failed to fetch');
    this.pulls += 1;
    this.onPull?.();
    const records = [...this.rows.values()].filter((x) => x.ver > since).map((x) => JSON.parse(JSON.stringify(x.r)) as CrmRecord);
    return { version: this.version, gym: { ...this.gym }, records };
  }
  async push(_key: string, base: number, records: CrmRecord[], pushId: string): Promise<number> {
    if (this.down) throw new TypeError('Failed to fetch');
    const done = this.log.get(pushId);
    if (done !== undefined) return done;
    if (base !== this.version) throw new Error('STALE');
    this.asked.push(records);
    const why = this.refuse?.(records);
    if (why) throw new Error(why);
    this.version += 1;
    for (const r of records) this.rows.set(`${r.k}:${r.id}`, { r: JSON.parse(JSON.stringify(r)) as CrmRecord, ver: this.version });
    this.log.set(pushId, this.version);
    return this.version;
  }
  list<T>(k: string): T[] {
    return [...this.rows.values()].filter((x) => x.r.k === k && !x.r.x).map((x) => x.r.d as T);
  }
}

const draft = (fullName: string, phone: string) =>
  ({ fullName, phone, email: null, gender: 'female', dateOfBirth: null, address: null, emergencyName: null, emergencyPhone: null, joinedOn: TODAY, photoUri: null, notes: null, archived: false }) as MemberDraft;

const pay = (memberId: string, membershipId: string, amountP: number): RecordPaymentInput => ({
  memberId, membershipId, amountP, method: 'cash', paidOn: TODAY, reference: null, note: null, collectedBy: null, requestId: newRequestId(),
});

const sale = (memberId: string, planId: string, collectNowP: number): SellMembershipInput => ({
  memberId, planId, startsOn: TODAY, priceP: 500_000, joiningFeeP: 0, notes: null, collectNowP, method: 'cash', reference: null, paidOn: TODAY, soldBy: null, requestId: newRequestId(),
});

const OWNER = { staffId: 's-owner', name: 'Ramesh', role: 'owner' as const };
const STAFF = { staffId: 's-sunita', name: 'Sunita', role: 'staff' as const };

async function gym(extra: Partial<CloudCrmOptions> = {}, outbox: ReturnType<typeof memoryOutbox> = memoryOutbox()) {
  const t = { now: NOW };
  const server = new Server();
  const open = (key: string, more: Partial<CloudCrmOptions> = {}, store: OutboxStore = outbox) =>
    new CloudCrmData(key, server, { outbox: store, now: () => t.now, today: () => TODAY, wait: async () => undefined, person: OWNER, ...more });
  const desk = open('k', extra);
  await desk.load();
  await desk.prepareOfflinePayments();
  await desk.createPlan({ name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 500_000, joiningFeeP: 0, description: null, active: true, sortOrder: 1 });
  const plan = (await desk.load()).plans[0];
  const asha = await desk.createMember(draft('Asha Verma', '+919829011111'));
  const { membership } = await desk.sellMembership(sale(asha.id, plan.id, 0));
  await desk.load();
  server.asked = [];
  return { server, desk, outbox, asha, membership, plan, t, open };
}

async function offline(server: Server, desk: CloudCrmData) {
  server.down = true;
  await desk.refresh().catch(() => undefined);
}

const hasPayment = (records: CrmRecord[]) => records.some((r) => r.k === 'payment' && !(r.d as Payment).voided);
const hasMember = (records: CrmRecord[]) => records.some((r) => r.k === 'member');

/** Asha's ₹2,000, taken offline and refused as too old. */
async function refusedPayment(person: typeof OWNER | typeof STAFF = OWNER) {
  const g = await gym({ person });
  await offline(g.server, g.desk);
  await g.desk.recordPayment(pay(g.asha.id, g.membership.id, 200_000));
  await g.desk.load();
  g.server.refuse = (r) => (hasPayment(r) ? 'TOO_OLD' : null);
  g.server.down = false;
  return g;
}

/** Ravi: a new member the server refuses, with his plan and ₹2,000 behind him. */
async function refusedMember(collectP = 200_000, sell = true) {
  const g = await gym();
  await offline(g.server, g.desk);
  const ravi = await g.desk.createMember(draft('Ravi Kumar', '+919829022222'));
  if (sell) await g.desk.sellMembership(sale(ravi.id, g.plan.id, collectP));
  g.server.refuse = (r) => (hasMember(r) ? 'INVALID' : null);
  g.server.down = false;
  await g.desk.refresh();
  return { ...g, ravi };
}

const item = (id: string, kind: OutboxItem['kind'], memberId: string, records: CrmRecord[], more: Partial<OutboxItem> = {}): OutboxItem => ({ id, kind, at: NOW, memberId, records, ...more });
const payRec = (id: string, memberId: string, amountP: number): CrmRecord => ({ k: 'payment', id, d: { id, memberId, amountP, receiptNo: `2026-27/D1-${id}` } });
const planRec = (id: string, memberId: string): CrmRecord => ({ k: 'membership', id, d: { id, memberId } });
const memRec = (id: string, fullName: string): CrmRecord => ({ k: 'member', id, d: { id, fullName } });

describe('what counts as not saved (D1)', () => {
  it('a refused payment, a refused sale with and without money', () => {
    const items = [
      item('1', 'payment', 'm1', [payRec('p1', 'm1', 200_000)], { held: 'no' }),
      item('2', 'sale', 'm1', [planRec('s1', 'm1'), payRec('p2', 'm1', 50_000)], { held: 'no' }),
      item('3', 'sale', 'm2', [planRec('s2', 'm2')], { held: 'no' }),
      item('4', 'payment', 'm3', [payRec('p3', 'm3', 70_000)]),
    ];
    expect([...stuckIds(items)]).toEqual(['1', '2', '3']);
    expect(heldMoneyOf(items, (id) => (id === 'm1' ? 'Asha' : undefined))).toEqual([
      { memberId: 'm1', memberName: 'Asha', amountP: 200_000, at: NOW, plan: false, receiptNo: '2026-27/D1-p1' },
      { memberId: 'm1', memberName: 'Asha', amountP: 50_000, at: NOW, plan: true, receiptNo: '2026-27/D1-p2' },
      { memberId: 'm2', memberName: 'A member', amountP: 0, at: NOW, plan: true, receiptNo: null },
    ]);
  });

  it('money behind a refused new member: stuck, with the name from the item', () => {
    const items = [
      item('1', 'member', 'm9', [memRec('m9', 'Ravi Kumar')], { held: 'no' }),
      item('2', 'sale', 'm9', [planRec('s1', 'm9'), payRec('p1', 'm9', 200_000)]),
      item('3', 'checkIn', 'm1', []),
    ];
    expect([...stuckIds(items)]).toEqual(['1', '2']);
    expect(heldMoneyOf(items)).toEqual([{ memberId: 'm9', memberName: 'Ravi Kumar', amountP: 200_000, at: NOW, plan: true, receiptNo: '2026-27/D1-p1' }]);
    expect(waitingSummary(items)).toMatchObject({ waiting: 3, held: 2, payments: 0, paidP: 0 });
    expect(waitingList(items).map((r) => r.state)).toEqual(['held', 'held', 'sending']);
  });

  it('a new member that only waits holds nothing back', () => {
    const items = [item('1', 'member', 'm9', [memRec('m9', 'Ravi')]), item('2', 'sale', 'm9', [planRec('s1', 'm9'), payRec('p1', 'm9', 200_000)])];
    expect(stuckIds(items).size).toBe(0);
    expect(heldMoneyOf(items)).toEqual([]);
    expect(waitingSummary(items)).toMatchObject({ held: 0, payments: 1, paidP: 200_000 });
  });
});

describe('the words', () => {
  const row = (amountP: number, plan = false) => ({ memberId: 'm1', memberName: 'Asha', amountP, at: NOW, plan, receiptNo: null });
  it('the full line, for staff and for the owner', () => {
    expect(heldMoneyWords([row(200_000)], false)).toBe('₹2,000 was taken on 23 Dec 2026 on this device, but it is not saved. Do not take it or type it in again. Ask the owner.');
    expect(heldMoneyWords([row(200_000)], true)).toBe('₹2,000 was taken on 23 Dec 2026 on this device, but it is not saved. Do not take it or type it in again. The bar at the top of the page shows why.');
  });
  it('several payments, a plan with no money, nothing', () => {
    expect(heldMoneyWords([row(200_000), row(50_000, true), row(0, true)], false)).toBe('₹2,500 was taken in 2 payments on this device, but it is not saved. Do not take it or type it in again. Ask the owner.');
    expect(heldMoneyWords([row(0, true)], false)).toBe('A plan was sold on 23 Dec 2026 on this device, but it is not saved. Do not sell it again. Ask the owner.');
    expect(heldMoneyWords([row(0, true)], true)).toBe('A plan was sold on 23 Dec 2026 on this device, but it is not saved. Do not sell it again. The bar at the top of the page shows why.');
    expect(heldMoneyWords([], true)).toBeNull();
  });
  it('the short line has no amount', () => {
    expect(HELD_MONEY_SHORT_WORDS).toBe('A payment or plan of this member is not saved. Open their page first.');
  });
  it('the question before a removal', () => {
    const h = { memberName: 'Asha Verma', moneyWithIt: { amountP: 200_000, at: NOW, n: 1 }, planWithIt: true };
    expect(removeHeldWords(h)).toBe('Remove Asha Verma from this device for good? Their plan and ₹2,000 taken on 23 Dec 2026 will be gone too. They were never saved.');
    expect(removeHeldWords({ ...h, moneyWithIt: { amountP: 250_000, at: NOW, n: 2 } })).toBe('Remove Asha Verma from this device for good? Their plan and ₹2,500 taken in 2 payments will be gone too. They were never saved.');
    expect(removeHeldWords({ ...h, moneyWithIt: null })).toBe('Remove Asha Verma from this device for good? Their plan will be gone too. It was never saved.');
    expect(removeHeldWords({ ...h, moneyWithIt: null, planWithIt: false })).toBe('Remove it from this device for good? It was never sent, so it will be gone.');
    expect(heldMemberMoneyWords(h)).toBe('₹2,000 taken on 23 Dec 2026 waits with this member and is not saved.');
    expect(heldMemberMoneyWords({ ...h, moneyWithIt: null })).toBeNull();
  });
  it('"Clear offline copy" names money that was never saved', () => {
    expect(clearDeviceWaitingWords(1, 0, 0, 1, 200_000)).toBe(`${clearDeviceWaitingWords(1, 0, 0)} ₹2,000 in 1 payment was never saved. It will be gone too.`);
    expect(clearDeviceWaitingWords(2, 0, 0, 2, 250_000)).toBe(`${clearDeviceWaitingWords(2, 0, 0)} ₹2,500 in 2 payments was never saved. It will be gone too.`);
  });
});

describe('a refused payment', () => {
  it('refused while the panel is open: refresh() says "draw again" once, and the totals leave it out', async () => {
    const { desk, asha } = await refusedPayment();
    expect((await desk.load()).payments.map((p) => p.amountP)).toEqual([200_000]);
    expect(await desk.refresh()).toBe(true);
    expect((await desk.load()).payments).toEqual([]);
    expect(desk.deskState()).toMatchObject({ stuck: 1, payments: 0, paidP: 0, heldMoney: [{ memberId: asha.id, memberName: 'Asha Verma', amountP: 200_000, plan: false }] });
    expect(await desk.refresh()).toBe(false);
  });

  it('refused during another save: the next refresh() draws the screens again', async () => {
    const { desk } = await refusedPayment();
    await desk.createMember(draft('Meena', '+919829033333'));
    expect(desk.deskState().stuck).toBe(1);
    expect(await desk.refresh()).toBe(true);
  });

  it('"Try sending again" works: no longer in the list, and the receipt counts', async () => {
    const { server, desk } = await refusedPayment();
    await desk.refresh();
    server.refuse = null;
    expect(await desk.sendAgain()).toBe(true);
    expect(desk.deskState().heldMoney).toEqual([]);
    expect((await desk.load()).payments).toHaveLength(1);
  });

  it('saved as cancelled, or removed: no longer in the list', async () => {
    for (const act of ['cancelled', 'remove'] as const) {
      const { desk } = await refusedPayment();
      await desk.refresh();
      const id = desk.deskState().held[0].id;
      await (act === 'remove' ? desk.removeHeld(id) : desk.saveHeldAsCancelled(id));
      expect(desk.deskState().heldMoney).toEqual([]);
    }
  });

  it('removing it takes only that one thing; its question is as today', async () => {
    const { desk, asha, server } = await refusedPayment();
    await desk.refresh();
    await offline(server, desk);
    await desk.updateMember(asha.id, { notes: 'Knee' });
    const [h] = desk.deskState().held;
    expect(h).toMatchObject({ memberName: 'Asha Verma', moneyWithIt: null, planWithIt: false, memberMissing: false });
    await desk.removeHeld(h.id);
    expect(desk.deskState().list.map((r) => r.kind)).toEqual(['memberEdit']);
  });
});

describe('a refused new member with money', () => {
  it('the money is in no total, nothing of it "waits to be sent", and sign out and branches do not wait', async () => {
    const { desk } = await refusedMember();
    const s = desk.deskState();
    expect(s.waiting - s.stuck).toBe(0);
    expect(s).toMatchObject({ payments: 0, paidP: 0, waits: [], waitingIds: [] });
    expect(s.list.map((r) => r.state)).toEqual(['held', 'held']);
    expect(s.held).toEqual([expect.objectContaining({ kind: 'member', memberName: 'Ravi Kumar', withIt: 1, planWithIt: true, moneyWithIt: { amountP: 200_000, at: NOW, n: 1 } })]);
    const snap = await desk.load();
    expect(snap.payments).toEqual([]);
    expect(snap.memberships).toHaveLength(1);
  });

  it('something else that waits is still counted', async () => {
    const { desk, server, asha } = await refusedMember();
    await offline(server, desk);
    await desk.checkIn(asha.id, TODAY, 'desk', TODAY);
    const s = desk.deskState();
    expect(s.waiting - s.stuck).toBe(1);
  });

  it('31 days later member, plan and money are still here, and nothing was sent', async () => {
    const { desk, server, t } = await refusedMember();
    server.asked = [];
    t.now += (HELD_PERSONAL_DAYS + 1) * DAY;
    await desk.refresh();
    await desk.refresh();
    expect(desk.deskState().list.map((r) => r.kind)).toEqual(['member', 'sale']);
    expect(server.asked).toEqual([]);
  });

  it('31 days later, with a plan and no money: still here; with neither: gone, as today', async () => {
    const withPlan = await refusedMember(0);
    withPlan.t.now += (HELD_PERSONAL_DAYS + 1) * DAY;
    await withPlan.desk.refresh();
    expect(withPlan.desk.deskState().list).toHaveLength(2);
    const alone = await refusedMember(0, false);
    alone.t.now += (HELD_PERSONAL_DAYS + 1) * DAY;
    await alone.desk.refresh();
    expect(alone.desk.deskState().list).toEqual([]);
  });

  it('the owner removes the member: plan and money go in the same change, and nothing is ever sent', async () => {
    const { desk, server, ravi, asha } = await refusedMember();
    await offline(server, desk);
    await desk.checkIn(asha.id, TODAY, 'desk', TODAY);
    server.asked = [];
    await desk.removeHeld(desk.deskState().held[0].id);
    expect(desk.deskState().list.map((r) => r.kind)).toEqual(['checkIn']);
    server.down = false;
    server.refuse = null;
    await desk.refresh();
    expect(server.asked.flat().some((r) => (r.d as Membership).memberId === ravi.id && r.k !== 'visit')).toBe(false);
  });

  it('"Try sending again" with the member refused once more sends nothing behind them', async () => {
    const { desk, server } = await refusedMember();
    server.asked = [];
    await desk.sendAgain();
    expect(server.asked.every((r) => hasMember(r))).toBe(true);
    expect(desk.deskState().stuck).toBe(2);
  });
});

describe('a sale for nobody is not sent (D5)', () => {
  /** The old clean-up already ran on this device: the member's item is gone, the sale is still here. */
  async function orphan(person: typeof OWNER | typeof STAFF = OWNER, collectP = 200_000) {
    const g = await gym({ person });
    await offline(g.server, g.desk);
    const ravi = await g.desk.createMember(draft('Ravi Kumar', '+919829022222'));
    const raviRow = g.outbox.docs.get('g1')!.items[0].records[0];
    await g.desk.sellMembership(sale(ravi.id, g.plan.id, collectP));
    const doc = g.outbox.docs.get('g1')!;
    g.outbox.docs.set('g1', { ...doc, items: doc.items.filter((i) => i.kind !== 'member') });
    g.server.asked = [];
    g.server.down = false;
    return { ...g, ravi, raviRow };
  }

  it('kept with the words of the role, no cancelled receipt for it, and never sent', async () => {
    const { desk, server, outbox, open } = await orphan();
    await desk.refresh();
    expect(server.asked).toEqual([]);
    expect(desk.deskState().held).toEqual([
      expect.objectContaining({
        kind: 'sale',
        memberMissing: true,
        memberName: 'Ravi Kumar',
        words: 'Not saved: Ravi Kumar is not on your member list. ₹2,000 from 23 Dec 2026 is kept on this device. Add the member and this payment again by hand, then remove this one.',
      }),
    ]);
    // The same device, signed in as staff: the words of their role.
    const staff = open('k-staff', { person: STAFF }, outbox);
    await staff.load();
    expect(staff.deskState().held[0].words).toBe('Not saved: Ravi Kumar is not on your member list. ₹2,000 from 23 Dec 2026 is kept on this device. Ask the owner.');
    // The one way round it is closed too.
    await expect(desk.saveHeldAsCancelled(desk.deskState().held[0].id)).rejects.toThrow('is not on your member list');
    await desk.sendAgain();
    expect(server.asked).toEqual([]);
  });

  it('a plan with no money', async () => {
    const { desk } = await orphan(OWNER, 0);
    await desk.refresh();
    expect(desk.deskState().held[0].words).toBe('Not saved: Ravi Kumar is not on your member list. Add the member and the plan again by hand, then remove this one.');
  });

  it('an old copy: the second read finds the member, and the sale is sent', async () => {
    const { desk, server, raviRow, ravi } = await orphan();
    server.pulls = 0;
    // The member reaches the server after this device's first read.
    server.onPull = () => {
      if (server.pulls === 2) server.put(raviRow);
    };
    await desk.refresh();
    expect(desk.deskState().held).toEqual([]);
    expect(server.list<Payment>('payment').map((p) => p.memberId)).toEqual([ravi.id]);
  });

  it('the member is added on another device later: "Try sending again" sends it', async () => {
    const { desk, server, raviRow } = await orphan();
    await desk.refresh();
    server.put(raviRow);
    expect(await desk.sendAgain()).toBe(true);
    expect(desk.deskState().list).toEqual([]);
    expect(server.list<Payment>('payment')).toHaveLength(1);
  });

  it('a lone payment is not guarded: a person removed with "Remove test member" leaves the list, as today', async () => {
    const { desk, server, asha } = await refusedPayment();
    server.put({ k: 'member', id: asha.id, x: true, d: null } as CrmRecord);
    server.refuse = () => 'MEMBER_REMOVED';
    await desk.refresh();
    expect(desk.deskState().list).toEqual([]);
  });
});

describe('every screen that asks for money says it, or has a written reason (D2)', () => {
  const UI = join(process.cwd(), 'src/crm/ui');
  /** File, component, how many places. */
  const PLACES: [string, 'HeldMoneyLine' | 'HeldMoneyMark', number][] = [
    ['screens/MemberDetail.tsx', 'HeldMoneyLine', 1],
    ['screens/Money.tsx', 'HeldMoneyLine', 2], // the phone card and the table row of Dues
    ['forms/CollectPaymentSheet.tsx', 'HeldMoneyLine', 1],
    ['forms/SellMembershipSheet.tsx', 'HeldMoneyLine', 1],
    ['screens/Today.tsx', 'HeldMoneyMark', 2], // the fee rows; came in today
    ['FeeDueCard.tsx', 'HeldMoneyMark', 1],
    ['screens/Members.tsx', 'HeldMoneyMark', 2], // the table row and the phone card
    ['OwnerNumbers.tsx', 'HeldMoneyMark', 1], // "Money owed": each row opens the fee message
    ['WhatsAppSheet.tsx', 'HeldMoneyMark', 1], // the fee messages one by one: the sheet covers the list
  ];
  const REASONS: Record<string, string> = {
    'screens/Attendance.tsx': 'a mark only; the money is asked on the member page',
    'forms/DueDaySheet.tsx': 'sets a day, takes no money',
    'screens/Receipt.tsx': 'a saved receipt',
  };
  const ASKS = /\b(outstandingP|unpaidP)\b|\bbuildMessage\(|message: 'fees'/;

  const files = (readdirSync(UI, { recursive: true }) as string[])
    .map((f) => relative(UI, join(UI, f)).split('\\').join('/'))
    .filter((f) => /\.tsx?$/.test(f));
  const text = (f: string) => readFileSync(join(UI, f), 'utf8');

  it.each(PLACES)('%s shows %s', (file, component, times) => {
    expect(text(file).split(`<${component} `).length - 1).toBe(times);
  });

  it('no other file asks for money without the line or a reason', () => {
    const known = new Set([...PLACES.map(([f]) => f), ...Object.keys(REASONS)]);
    expect(files.length).toBeGreaterThan(50);
    expect(files.filter((f) => ASKS.test(text(f)) && !known.has(f))).toEqual([]);
  });

  it('a reason is only for a file that still needs one', () => {
    for (const f of Object.keys(REASONS)) expect(ASKS.test(text(f)), f).toBe(true);
  });
});
