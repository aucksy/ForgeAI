/**
 * The gym's space on MettleUp is full (the server's GYM_FULL): true words everywhere, one waiting item never stops the
 * other members' items, and a refused save without an answer never stops the desk.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { goOnlineErrorWords } from '../../src/crm/auth/GoOnlineCard';
import { authErrorCode, authErrorWords } from '../../src/crm/auth/signin';
import { brandErrorWords } from '../../src/crm/brand/brandLogic';
import type { RecordPaymentInput } from '../../src/crm/data/adapter';
import { CloudCrmData, GYM_FULL_WAIT_MS, STILL_SENDING_WORDS, STUCK_CANCEL_WORDS, STUCK_WORDS, type CrmCloudApi, type CrmRecord, type PullResult } from '../../src/crm/data/cloud';
import { saveMayLand } from '../../src/crm/logic/formTyped';
import { newRequestId } from '../../src/crm/data/local';
import { NOT_SAVED, NOT_SAVED_ABOVE, saveImport, type ImportSaver, type ImportSaveResult } from '../../src/crm/logic/importSave';
import type { ImportRow } from '../../src/crm/logic/importMembers';
import { memoryOutbox } from '../../src/crm/data/outbox';
import { thrownWords } from '../../src/crm/gympage/logic';
import { LATE_SAVE_WORDS } from '../../src/crm/logic/deskAsk';
import { setLang } from '../../src/crm/lang/lang';
import { dietErrorWords } from '../../src/crm/logic/dietPlans';
import { photoServerWords } from '../../src/crm/logic/memberPhoto';
import { CLOUD_GYM_KEY } from '../../src/crm/shop/cloudGym';
import { GYM_FULL_WAITS_WORDS, gymFullWaitsWords, saysGymFull } from '../../src/crm/shop/gymFull';
import { errorCode, errorWords } from '../../src/crm/shop/logic';
import { uploadErrorWords } from '../../src/crm/shop/photo';
import type { Member, MemberDraft, Payment } from '../../src/crm/types';
import { DeskBar } from '../../src/crm/ui/offline';
import { DoneCard } from '../../src/crm/ui/screens/ImportMembers';

vi.mock('../../src/crm/auth/AuthProvider', async (real) => ({ ...(await real<object>()), useRole: () => 'owner' }));

const TODAY = '2026-12-25';
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-25T12:00:00+05:30') });
});
afterAll(() => {
  vi.useRealTimers();
});
const FULL = 'GYM_FULL TOO_MANY PLAN_BASIC';
const NEW_GYM = 'This was not saved, because your gym’s space on MettleUp is full. Everything saved before is safe. Write to contact@mettleup.fit and we will add space.';
const DEMO = 'This was not saved, because your gym’s space on MettleUp is full. Everything saved before is safe. To go on, open Settings and follow “This is the demo gym”.';
const PAID_BEFORE = 'An earlier payment of this member is kept on this device and goes by itself when there is space. Do not take it again. Write to contact@mettleup.fit and we will add space.';
const PICTURES = 'No more pictures can be added today. Everything else still saves. Try again after 24 hours, or write to contact@mettleup.fit.';

class Server implements CrmCloudApi {
  version = 0;
  rows = new Map<string, { r: CrmRecord; ver: number }>();
  log = new Map<string, number>();
  down = false;
  /** Every save that arrived, refused or not. */
  asked: CrmRecord[][] = [];
  refuse: ((records: CrmRecord[]) => string | null) | null = null;
  /** Bytes left for this gym in this test (null: enough). A save that does not fit is refused, whole. */
  room: number | null = null;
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
    this.asked.push(records);
    const why = this.refuse?.(records);
    if (why) throw new Error(why);
    const size = JSON.stringify(records).length;
    if (this.room !== null && size > this.room) throw new Error(FULL);
    if (this.room !== null) this.room -= size;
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

const of = (memberId: string) => (records: CrmRecord[]) => records.some((r) => (r.d as { memberId?: string } | null)?.memberId === memberId);

/** Asha and Bina each owe ₹1,500; then the internet goes. Asha pays ₹200 and ₹300, Bina ₹400, all offline. */
async function threeWaiting() {
  const t = { now: Date.parse('2026-12-25T12:00:00+05:30') };
  const server = new Server();
  const outbox = memoryOutbox();
  const open = () => new CloudCrmData('k', server, { outbox, now: () => t.now, today: () => TODAY, wait: async () => undefined });
  const desk = open();
  await desk.load();
  await desk.prepareOfflinePayments();
  await desk.createPlan({ name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150_000, joiningFeeP: 0, description: null, active: true, sortOrder: 1 });
  const plan = (await desk.load()).plans[0];
  const owing = async (name: string, phone: string) => {
    const m = await desk.createMember(draft(name, phone));
    const { membership } = await desk.sellMembership({
      memberId: m.id, planId: plan.id, startsOn: TODAY, priceP: 150_000, joiningFeeP: 0, notes: null, collectNowP: 0, method: 'cash', reference: null, paidOn: TODAY, soldBy: null, requestId: newRequestId(),
    });
    return { id: m.id, membershipId: membership.id };
  };
  const asha = await owing('Asha Verma', '+919829011111');
  const bina = await owing('Bina Rao', '+919829022222');
  server.down = true;
  await desk.refresh().catch(() => undefined);
  await desk.recordPayment(pay(asha.id, asha.membershipId, 20_000));
  t.now += 1000;
  await desk.recordPayment(pay(asha.id, asha.membershipId, 30_000));
  t.now += 1000;
  await desk.recordPayment(pay(bina.id, bina.membershipId, 40_000));
  expect(desk.deskState().waiting).toBe(3);
  server.down = false;
  server.asked = [];
  return { server, desk, asha, bina, t, open, outbox };
}

const bar = (desk: CloudCrmData) =>
  renderToStaticMarkup(
    createElement(DeskBar, {
      state: desk.deskState(), allSent: false, names: () => 'A member', onSendAgain: () => undefined, onDismiss: () => undefined, onAction: async () => undefined,
    }),
  );

const paid = (server: Server) => server.list<Payment>('payment').map((p) => p.amountP).sort((a, b) => a - b);

describe('the waiting list when the gym’s space is full', () => {
  it('another member’s receipt goes out; the same member’s second item waits and is not even sent', async () => {
    const { server, desk, asha, bina } = await threeWaiting();
    server.refuse = (r) => (of(asha.id)(r) ? FULL : null);
    await desk.refresh();
    expect(paid(server)).toEqual([40_000]);
    expect(server.asked.filter(of(asha.id))).toHaveLength(1);
    expect(server.asked.filter(of(bina.id))).toHaveLength(1);
    const state = desk.deskState();
    expect(state.held).toEqual([]);
    expect(state.waits.map((w) => [w.memberId, w.words])).toEqual([[asha.id, GYM_FULL_WAITS_WORDS], [asha.id, GYM_FULL_WAITS_WORDS]]);
  });

  it('is not asked again before five minutes; then both go, in order, each once', async () => {
    const { server, desk, asha, t } = await threeWaiting();
    server.refuse = (r) => (of(asha.id)(r) ? FULL : null);
    await desk.refresh();
    server.refuse = null;
    server.asked = [];
    t.now += GYM_FULL_WAIT_MS - 1;
    await desk.refresh();
    expect(server.asked).toEqual([]);
    expect(desk.deskState().waits).toHaveLength(2);
    t.now += 1;
    await desk.refresh();
    expect(server.asked.map((r) => (r.find((x) => x.k === 'payment')?.d as Payment).amountP)).toEqual([20_000, 30_000]);
    expect(paid(server)).toEqual([20_000, 30_000, 40_000]);
    expect(desk.deskState().waiting).toBe(0);
  });

  it('a clock that was set back: asked at once, not hours later', async () => {
    const { server, desk, t } = await threeWaiting();
    server.room = 0;
    await desk.refresh();
    server.room = null;
    t.now -= 3 * 3_600_000;
    await desk.refresh();
    expect(paid(server)).toEqual([20_000, 30_000, 40_000]);
  });

  it('opening the panel does not ask for them; the first look after it does', async () => {
    const { server, desk, open } = await threeWaiting();
    server.room = 0;
    await desk.refresh();
    expect(desk.deskState().waits).toHaveLength(3);
    server.room = null;
    server.asked = [];
    const again = open();
    await again.load();
    expect(server.asked).toEqual([]);
    expect(again.deskState().waits).toHaveLength(3);
    await again.refresh();
    expect(paid(server)).toEqual([20_000, 30_000, 40_000]);
  });

  it('a new member with a payment behind them: both wait, only the member is asked for; later both go in order', async () => {
    const { server, desk, t } = await threeWaiting();
    await desk.refresh();
    server.down = true;
    await desk.refresh().catch(() => undefined);
    const plan = (await desk.load()).plans[0];
    const dev = await desk.createMember(draft('Dev Shah', '+919829066666'));
    t.now += 1000;
    await desk.sellMembership({
      memberId: dev.id, planId: plan.id, startsOn: TODAY, priceP: 150_000, joiningFeeP: 0, notes: null, collectNowP: 50_000, method: 'cash', reference: null, paidOn: TODAY, soldBy: null, requestId: newRequestId(),
    });
    server.down = false;
    server.room = 100;
    server.asked = [];
    await desk.refresh();
    expect(server.asked.map((r) => r[0].k)).toEqual(['member']);
    expect(desk.deskState()).toMatchObject({ waiting: 2, held: [], heldMoney: [] });
    expect(desk.deskState().waits.map((w) => w.noSpace)).toEqual([true, true]);
    server.room = null;
    server.asked = [];
    t.now += GYM_FULL_WAIT_MS;
    await desk.refresh();
    expect(server.asked.map((r) => r[0].k)).toEqual(['member', 'membership']);
    expect(paid(server)).toContain(50_000);
  });

  it('a long list: three answers, then the rest waits without asking; the bar has one line', async () => {
    const { server, desk, t } = await threeWaiting();
    await desk.refresh();
    server.down = true;
    await desk.refresh().catch(() => undefined);
    for (let i = 0; i < 40; i += 1) await desk.createMember(draft(`Member ${i}`, `+9198290${70_000 + i}`));
    server.down = false;
    server.room = 0;
    server.asked = [];
    await desk.refresh();
    expect(server.asked).toHaveLength(3);
    expect(desk.deskState().waits).toHaveLength(40);
    await desk.refresh();
    expect(server.asked).toHaveLength(3);
    const html = bar(desk);
    expect(html).toContain('Do not clear this browser.');
    expect(html).toContain('40 things are not sent yet, because your gym’s space on MettleUp is full.');
    expect(html.match(/space on MettleUp is full/g)).toHaveLength(1);
    expect(html).not.toContain('Internet is back');
    server.room = null;
    t.now += GYM_FULL_WAIT_MS;
    await desk.refresh();
    expect(desk.deskState().waiting).toBe(0);
    expect(server.list<Member>('member')).toHaveLength(42);
  });

  it('the Refresh button and "Try sending again" ask at once; the look of every few seconds does not', async () => {
    for (const tap of ['refresh', 'again'] as const) {
      const { server, desk } = await threeWaiting();
      server.room = 0;
      await desk.refresh();
      server.room = null;
      await desk.refresh();
      expect(paid(server)).toEqual([]);
      await (tap === 'refresh' ? desk.refresh(true) : desk.sendAgain());
      expect(paid(server)).toEqual([20_000, 30_000, 40_000]);
    }
  });

  it('a refused item that now finds no space keeps its own reason', async () => {
    const { server, desk, asha } = await threeWaiting();
    server.refuse = (r) => (of(asha.id)(r) ? 'TOO_OLD' : null);
    await desk.refresh();
    const before = desk.deskState().held.map((h) => h.words);
    expect(before).toHaveLength(2);
    server.refuse = null;
    server.room = 0;
    await desk.sendAgain();
    expect(desk.deskState().held.map((h) => h.words)).toEqual(before);
    expect(desk.deskState().waits).toEqual([]);
  });

  it('the list stops for another reason: nothing says any more that the space is full', async () => {
    const { server, desk, t } = await threeWaiting();
    server.room = 0;
    await desk.refresh();
    expect(desk.deskState().waits).toHaveLength(3);
    server.refuse = () => 'PLAN_BASIC';
    t.now += GYM_FULL_WAIT_MS;
    await desk.refresh();
    expect(desk.deskState()).toMatchObject({ waiting: 3, waits: [], held: [] });
  });

  it('new money online for a member whose offline payment waits for space: not a second time; offline it is as before', async () => {
    const { server, desk, asha, bina } = await threeWaiting();
    server.refuse = (r) => (of(asha.id)(r) ? FULL : null);
    await desk.refresh();
    await expect(desk.recordPayment(pay(asha.id, asha.membershipId, 20_000))).rejects.toThrow(PAID_BEFORE);
    await desk.recordPayment(pay(bina.id, bina.membershipId, 5_000));
    expect(paid(server)).toEqual([5_000, 40_000]);
    server.down = true;
    await desk.refresh().catch(() => undefined);
    await desk.recordPayment(pay(asha.id, asha.membershipId, 10_000));
    expect(desk.deskState().waiting).toBe(3);
  });

  it('the cancel of a receipt waits for space too, and then arrives', async () => {
    const { server, desk, asha, t } = await threeWaiting();
    await desk.refresh();
    const p = server.list<Payment>('payment').find((x) => x.memberId === asha.id && x.amountP === 20_000)!;
    server.down = true;
    await expect(desk.voidPayment(p.id, 'Typed twice')).rejects.toThrow(STUCK_CANCEL_WORDS);
    server.down = false;
    server.room = 0;
    await desk.refresh();
    expect(desk.deskState().waits).toMatchObject([{ memberId: asha.id, noSpace: true }]);
    await expect(desk.recordPayment(pay(asha.id, asha.membershipId, 5_000))).rejects.toThrow(NEW_GYM);
    server.room = null;
    t.now += GYM_FULL_WAIT_MS;
    await desk.refresh();
    expect(server.list<Payment>('payment').find((x) => x.id === p.id)).toMatchObject({ voided: true, voidReason: 'Typed twice' });
  });

  it('two tabs share the list: each thing is saved once', async () => {
    const { server, desk, open, t } = await threeWaiting();
    server.room = 0;
    const second = open();
    await desk.refresh();
    await second.load();
    await second.refresh();
    expect(second.deskState().waits).toHaveLength(3);
    server.room = null;
    t.now += GYM_FULL_WAIT_MS;
    await Promise.all([desk.refresh(), second.refresh()]);
    await Promise.all([desk.refresh(), second.refresh()]);
    expect(paid(server)).toEqual([20_000, 30_000, 40_000]);
    expect([desk.deskState().waiting, second.deskState().waiting]).toEqual([0, 0]);
  });

  it('an online payment that got no answer, then no space: it waits, and new money for that member hears why', async () => {
    const { server, desk, asha, t } = await threeWaiting();
    await desk.refresh();
    server.down = true;
    await expect(desk.recordPayment(pay(asha.id, asha.membershipId, 50_000))).rejects.toThrow(STUCK_WORDS);
    await expect(desk.recordPayment(pay(asha.id, asha.membershipId, 50_000))).rejects.toThrow(STILL_SENDING_WORDS);
    server.down = false;
    server.room = 0;
    await desk.refresh();
    expect(desk.deskState().waits).toMatchObject([{ memberId: asha.id, noSpace: true }]);
    await expect(desk.recordPayment(pay(asha.id, asha.membershipId, 50_000))).rejects.toThrow(PAID_BEFORE);
    server.room = null;
    t.now += GYM_FULL_WAIT_MS;
    await desk.refresh();
    expect(paid(server)).toEqual([20_000, 30_000, 40_000, 50_000]);
  });

  it('two members’ payments got no answer and wait: when only one of them is sent, the desk does not take that money again', async () => {
    const { server, desk, asha, bina, t } = await threeWaiting();
    await desk.refresh();
    for (const m of [asha, bina]) {
      server.room = null;
      server.down = true;
      await expect(desk.recordPayment(pay(m.id, m.membershipId, 50_000))).rejects.toThrow(STUCK_WORDS);
      server.down = false;
      server.room = 0;
      await desk.refresh();
      t.now += GYM_FULL_WAIT_MS / 2;
    }
    expect(desk.deskState().waits).toHaveLength(2);
    server.room = null;
    await expect(desk.recordPayment(pay(asha.id, asha.membershipId, 50_000))).rejects.toThrow(LATE_SAVE_WORDS);
    expect(paid(server).filter((p) => p === 50_000)).toHaveLength(1);
  });

  it('the internet drops just after the first of two waiting payments is sent: that money is not taken again', async () => {
    const { server, desk, asha, bina, t } = await threeWaiting();
    await desk.refresh();
    for (const m of [asha, bina]) {
      server.room = null;
      server.down = true;
      await expect(desk.recordPayment(pay(m.id, m.membershipId, 50_000))).rejects.toThrow(STUCK_WORDS);
      server.down = false;
      server.room = 0;
      await desk.refresh();
    }
    server.room = null;
    t.now += GYM_FULL_WAIT_MS;
    server.asked = [];
    server.refuse = () => {
      if (server.asked.length > 1) throw new TypeError('Failed to fetch');
      return null;
    };
    await expect(desk.recordPayment(pay(asha.id, asha.membershipId, 50_000))).rejects.toThrow(LATE_SAVE_WORDS);
    expect(paid(server).filter((p) => p === 50_000)).toHaveLength(1);
    expect(desk.deskState().waiting).toBe(1);
  });

  it('the desk can go on: a new save goes through while an item waits', async () => {
    const { server, desk, asha } = await threeWaiting();
    server.refuse = (r) => (of(asha.id)(r) ? FULL : null);
    await desk.createMember(draft('Chitra Das', '+919829033333'));
    expect(server.list<Member>('member').map((m) => m.fullName)).toContain('Chitra Das');
    expect(desk.deskState().waits).toHaveLength(2);
  });

  it('a check-in that waits for space is taken back at once, and never goes out later', async () => {
    const { server, desk, asha, bina, t } = await threeWaiting();
    await desk.refresh();
    server.down = true;
    await desk.refresh().catch(() => undefined);
    await desk.checkIn(asha.id, TODAY, 'desk', TODAY);
    await desk.checkIn(bina.id, TODAY, 'desk', TODAY);
    server.down = false;
    server.room = 0;
    await desk.refresh();
    expect((await desk.load()).visits.map((v) => v.memberId).sort()).toEqual([asha.id, bina.id].sort());
    await desk.undoCheckIn(asha.id, TODAY);
    expect((await desk.load()).visits.map((v) => v.memberId)).toEqual([bina.id]);
    server.room = null;
    t.now += GYM_FULL_WAIT_MS;
    await desk.refresh();
    expect(server.list<{ memberId: string }>('visit').map((v) => v.memberId)).toEqual([bina.id]);
  });

  it('space is added: new money for a member whose payment waited goes at once, not after five minutes', async () => {
    const { server, desk, asha } = await threeWaiting();
    server.room = 0;
    await desk.refresh();
    server.room = null;
    server.asked = [];
    await desk.recordPayment(pay(asha.id, asha.membershipId, 5_000));
    expect(server.asked.map((x) => (x.find((y) => y.k === 'payment')?.d as Payment).amountP)).toEqual([20_000, 30_000, 5_000]);
    expect(desk.deskState().waits).toHaveLength(1);
  });

  it('a plan with nothing paid now is not sold while something of that member waits; negative: another member is sold one', async () => {
    const { server, desk, asha, bina } = await threeWaiting();
    server.refuse = (r) => (of(asha.id)(r) ? FULL : null);
    await desk.refresh();
    const plan = (await desk.load()).plans[0];
    const free = (memberId: string) =>
      desk.sellMembership({ memberId, planId: plan.id, startsOn: '2027-01-25', priceP: 150_000, joiningFeeP: 0, notes: null, collectNowP: 0, method: 'cash', reference: null, paidOn: TODAY, soldBy: null, requestId: newRequestId() });
    await expect(free(asha.id)).rejects.toThrow(PAID_BEFORE);
    await free(bina.id);
    expect(server.list<{ memberId: string }>('membership').filter((m) => m.memberId === bina.id)).toHaveLength(2);
  });

  it('two members’ payments got no answer and wait for space: after space is added a new sheet does not take the same money again', async () => {
    const { server, desk, asha, bina } = await threeWaiting();
    await desk.refresh();
    server.down = true;
    for (const m of [asha, bina]) {
      await expect(desk.recordPayment(pay(m.id, m.membershipId, 50_000))).rejects.toThrow(STUCK_WORDS);
      server.down = false;
      server.room = 0;
      await desk.refresh(true);
      server.down = true;
    }
    server.down = false;
    await desk.refresh(true);
    expect(desk.deskState().waits).toHaveLength(2);
    server.room = null;
    await expect(desk.recordPayment(pay(asha.id, asha.membershipId, 50_000))).rejects.toThrow(LATE_SAVE_WORDS);
    expect(paid(server).filter((p) => p === 50_000)).toHaveLength(1);
  });

  it('a plan with nothing paid that waited for space is not sold a second time after space is added; negative: a new payment goes on', async () => {
    for (const again of ['sale', 'payment'] as const) {
      const { server, desk, asha } = await threeWaiting();
      await desk.refresh();
      const plan = (await desk.load()).plans[0];
      const sell = () =>
        desk.sellMembership({ memberId: asha.id, planId: plan.id, startsOn: '2027-01-25', priceP: 150_000, joiningFeeP: 0, notes: null, collectNowP: 0, method: 'cash', reference: null, paidOn: TODAY, soldBy: null, requestId: newRequestId() });
      server.down = true;
      await desk.refresh().catch(() => undefined);
      await sell();
      server.down = false;
      server.room = 0;
      await desk.refresh();
      await expect(sell()).rejects.toThrow(NEW_GYM);
      server.room = null;
      if (again === 'sale') await expect(sell()).rejects.toThrow(LATE_SAVE_WORDS);
      else await desk.recordPayment(pay(asha.id, asha.membershipId, 5_000));
      expect(server.list<{ memberId: string }>('membership').filter((m) => m.memberId === asha.id)).toHaveLength(2);
    }
  });

  it('"Try sending again" keeps the order of one member: what was refused never goes before what waits in front of it', async () => {
    const { server, desk, asha, outbox } = await threeWaiting();
    server.down = true;
    await desk.refresh().catch(() => undefined);
    for (let i = 0; i < 3; i += 1) await desk.createMember(draft(`Member ${i}`, `+9198290${70_000 + i}`));
    server.down = false;
    server.room = 0;
    await desk.refresh();
    await outbox.update('g1', (doc) => ({ ...doc, items: doc.items.map((x, n) => (n === 1 ? { ...x, held: 'Not sent: refused.', waitReason: null } : x)) }));
    server.room = null;
    server.asked = [];
    await desk.sendAgain();
    expect(server.asked.filter(of(asha.id)).map((x) => (x.find((y) => y.k === 'payment')?.d as Payment).amountP)).toEqual([20_000, 30_000]);
    expect(desk.deskState()).toMatchObject({ waiting: 0, held: [] });
  });

  it('a long list with one thing that is never asked: the others still take turns', async () => {
    const { server, desk, outbox, t } = await threeWaiting();
    await desk.refresh();
    server.down = true;
    await desk.refresh().catch(() => undefined);
    for (let i = 0; i < 4; i += 1) await desk.createMember(draft(`Member ${i}`, `+9198290${70_000 + i}`));
    // A plan behind a new member who was refused: it waits, and nobody ever asks for it.
    await outbox.update('g1', (doc) => ({ ...doc, items: [...doc.items,
      { id: 'no', kind: 'member', at: t.now, memberId: 'gone', records: [{ k: 'member', id: 'gone', d: { id: 'gone', fullName: 'Gone' } }], held: 'Not sent', heldAt: t.now },
      { id: 'behind', kind: 'sale', at: t.now, memberId: 'gone', records: [{ k: 'membership', id: 'b', d: { id: 'b', memberId: 'gone' } }] }] }));
    server.down = false;
    server.room = 0;
    const seen = new Set<string>();
    for (let round = 0; round < 4; round += 1) {
      server.asked = [];
      await desk.refresh();
      if (round > 1) server.asked.forEach((x) => seen.add((x[0].d as Member).fullName));
      t.now += GYM_FULL_WAIT_MS;
    }
    expect([...seen].sort()).toEqual(['Member 0', 'Member 1', 'Member 2', 'Member 3']);
  });

  it('Undo of a check-in while the list stands still for another reason: it is gone and never goes out', async () => {
    const { server, desk, bina } = await threeWaiting();
    await desk.refresh();
    server.down = true;
    await desk.refresh().catch(() => undefined);
    await desk.checkIn(bina.id, TODAY, 'desk', TODAY);
    server.down = false;
    server.refuse = () => 'PLAN_BASIC';
    await desk.refresh();
    expect(desk.deskState()).toMatchObject({ waiting: 1, waits: [] });
    await desk.undoCheckIn(bina.id, TODAY);
    server.refuse = null;
    await desk.refresh(true);
    expect(server.list('visit')).toEqual([]);
    expect(desk.deskState().waiting).toBe(0);
  });

  it('a long list: the next time the others are asked first, so one that is too big never blocks the small ones', async () => {
    const { server, desk, t } = await threeWaiting();
    await desk.refresh();
    server.down = true;
    await desk.refresh().catch(() => undefined);
    for (let i = 0; i < 8; i += 1) await desk.createMember(draft(`Member ${i}`, `+9198290${70_000 + i}`));
    server.down = false;
    const names = () => server.asked.map((r) => (r[0].d as Member).fullName);
    server.room = 0;
    server.asked = [];
    await desk.refresh();
    expect(names()).toEqual(['Member 0', 'Member 1', 'Member 2']);
    server.asked = [];
    t.now += GYM_FULL_WAIT_MS;
    await desk.refresh();
    expect(names()).toEqual(['Member 3', 'Member 4', 'Member 5']);
    server.asked = [];
    t.now += GYM_FULL_WAIT_MS;
    await desk.refresh();
    expect(names()).toEqual(['Member 6', 'Member 7', 'Member 0']);
    server.room = null;
    t.now += GYM_FULL_WAIT_MS;
    await desk.refresh();
    expect(desk.deskState().waiting).toBe(0);
  });

  it('"Save as cancelled receipt" that finds no space says so, and the true reason stays beside the receipt', async () => {
    const { server, desk, asha } = await threeWaiting();
    server.refuse = (r) => (of(asha.id)(r) ? 'TOO_OLD' : null);
    await desk.refresh();
    const before = desk.deskState().held;
    server.refuse = null;
    server.room = 0;
    await expect(desk.saveHeldAsCancelled(before[0].id)).rejects.toThrow(NEW_GYM);
    expect(desk.deskState().held.map((h) => h.words)).toEqual(before.map((h) => h.words));
  });

  it('an import that an older panel kept here never stops a payment; negative: a payment kept here does', async () => {
    for (const importId of ['i1', undefined]) {
      const { server, desk, asha, outbox, t } = await threeWaiting();
      await desk.refresh();
      const old = server.list<Payment>('payment').find((x) => x.memberId === asha.id)!;
      const d = { ...old, id: 'kept', receiptNo: 'OLD-1', importId };
      await outbox.update('g1', (doc) => ({ ...doc, items: [...doc.items, { id: 'kept', kind: 'push', at: t.now, memberId: asha.id, records: [{ k: 'payment', id: 'kept', d }], base: 0, takenBy: null }] }));
      server.down = true;
      await desk.refresh().catch(() => undefined);
      const money = desk.recordPayment(pay(asha.id, asha.membershipId, 5_000));
      if (importId) await expect(money).resolves.toMatchObject({ amountP: 5_000 });
      else await expect(money).rejects.toThrow(STILL_SENDING_WORDS);
    }
  });

  it('Undo of a waiting check-in on a device that cannot write: it says so, and the check-in stays on the screen', async () => {
    const { server, desk, bina, outbox } = await threeWaiting();
    await desk.refresh();
    server.down = true;
    await desk.refresh().catch(() => undefined);
    await desk.checkIn(bina.id, TODAY, 'desk', TODAY);
    const write = outbox.update;
    outbox.update = async () => Promise.reject(new Error('QuotaExceededError'));
    await expect(desk.undoCheckIn(bina.id, TODAY)).rejects.toThrow('This check-in was not removed: this device is out of space.');
    expect((await desk.load()).visits).toHaveLength(1);
    outbox.update = write;
    await desk.undoCheckIn(bina.id, TODAY);
    expect((await desk.load()).visits).toEqual([]);
  });

  it('negative: a plan refusal still stops at the first item and says no reason', async () => {
    const { server, desk } = await threeWaiting();
    server.refuse = () => 'PLAN_BASIC';
    await desk.refresh();
    expect(server.asked).toHaveLength(1);
    expect(paid(server)).toEqual([]);
    expect(desk.deskState()).toMatchObject({ waiting: 3, held: [], waits: [] });
  });
});

describe('R-1314: what a form says when it closes after a save that failed', () => {
  const failed = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as Error);

  it('no answer: a new member may still land, and lands at the next refresh; a payment is kept on the device instead', async () => {
    const { server, desk, asha } = await threeWaiting();
    await desk.refresh();
    server.down = true;
    const member = await failed(desk.createMember(draft('Dev Mehta', '+919829033333')));
    expect(member?.message).toMatch(/internet/);
    expect(saveMayLand(member)).toBe(true);
    server.down = false;
    await desk.refresh();
    expect(server.list<{ fullName: string }>('member').filter((m) => m.fullName === 'Dev Mehta')).toHaveLength(1);
    server.down = true;
    const money = await failed(desk.recordPayment(pay(asha.id, asha.membershipId, 50_000)));
    expect(money?.message).toBe(STUCK_WORDS);
    expect(saveMayLand(money)).toBe(false);
  });

  it('a refused save never lands', async () => {
    const { server, desk } = await threeWaiting();
    await desk.refresh();
    server.refuse = () => 'INVALID';
    const e = await failed(desk.createMember(draft('Dev Mehta', '+919829033333')));
    expect(e).toBeInstanceOf(Error);
    expect(saveMayLand(e)).toBe(false);
  });
});

describe('an old save that got no answer', () => {
  /** A desk with no waiting list in this browser: the save stays in memory, and goes first next time. */
  async function unanswered() {
    const server = new Server();
    const desk = new CloudCrmData('k', server, { wait: async () => undefined });
    await desk.load();
    server.refuse = () => '503 busy';
    await expect(desk.createMember(draft('Old Save', '+919829044444'))).rejects.toThrow();
    server.asked = [];
    return { server, desk };
  }

  it('refused for good: it is dropped, and the save of now goes through', async () => {
    const { server, desk } = await unanswered();
    server.refuse = (r) => (r.some((x) => (x.d as Member | null)?.fullName === 'Old Save') ? FULL : null);
    await desk.createMember(draft('Next One', '+919829055555'));
    await desk.refresh();
    expect(server.asked).toHaveLength(2);
    expect(server.list<Member>('member').map((m) => m.fullName)).toEqual(['Next One']);
  });

  it('refused for good, and so is the save of now: that one says why', async () => {
    const { server, desk } = await unanswered();
    server.refuse = null;
    server.room = 0;
    await expect(desk.createMember(draft('Next One', '+919829055555'))).rejects.toThrow(NEW_GYM);
  });

  it('negative: signed out: it is not dropped', async () => {
    const { server, desk } = await unanswered();
    server.refuse = () => 'BAD_KEY';
    await expect(desk.createMember(draft('Next One', '+919829055555'))).rejects.toThrow(/signed out/);
    server.refuse = null;
    await desk.refresh();
    expect(server.list<Member>('member').map((m) => m.fullName)).toEqual(['Old Save']);
  });

  it('negative: still no clear answer: it is kept, and goes first when the server is back', async () => {
    const { server, desk } = await unanswered();
    await expect(desk.createMember(draft('Next One', '+919829055555'))).rejects.toThrow();
    server.refuse = null;
    await desk.refresh();
    expect(server.list<Member>('member').map((m) => m.fullName)).toEqual(['Old Save']);
  });
});

describe('the words', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setLang('en');
  });

  const session = (demo: boolean, person: unknown = null) => {
    const kept = new Map([[CLOUD_GYM_KEY, JSON.stringify({ gymId: 'g1', ownerKey: 'k'.repeat(48), joinCode: 'ABC123', name: 'Iron Temple', demo, person })]]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  };

  it('a gym with a signed-in person: the reason and who to write to, wherever the code is read', () => {
    session(false, { staffId: 's1', name: 'Ramesh', phone: '9829012345', role: 'owner' });
    for (const e of [{ message: FULL }, { message: 'GYM_FULL' }, new Error(FULL)]) {
      expect(authErrorCode(e)).toBe('GYM_FULL');
      expect(authErrorWords(e)).toBe(NEW_GYM);
      expect(errorCode(e)).toBe('GYM_FULL');
      expect(dietErrorWords(e) ?? errorWords(e)).toBe(NEW_GYM);
      expect(photoServerWords(e) ?? errorWords(e)).toBe(NEW_GYM);
    }
  });

  it('a "Start demo" gym: set up your own; the shop of a gym in this browser is not a demo', () => {
    session(false);
    expect(errorWords({ message: 'GYM_FULL' })).toBe(NEW_GYM);
    session(true);
    expect(authErrorWords({ message: FULL })).toBe(DEMO);
    expect(errorWords({ message: 'GYM_FULL' })).toBe(DEMO);
  });

  it('"Put gym online": the button has a use only after space is added', () => {
    expect(goOnlineErrorWords({ message: FULL }, true)).toBe(`${NEW_GYM} Nothing in this browser was lost. After we add space, tap “Finish going online”.`);
    expect(goOnlineErrorWords(new TypeError('Failed to fetch'), true)).toMatch(/lost\. Tap the button again to continue\.$/);
    expect(goOnlineErrorWords(new TypeError('Failed to fetch'), false)).toMatch(/lost\.$/);
  });

  const row = (rowNumber: number, over: object = {}) =>
    ({
      rowNumber, status: 'add', name: `Member ${rowNumber}`, existing: null, sameAsRow: null, term: null, gymId: '',
      draft: draft(`Member ${rowNumber}`, `+91982900${1000 + rowNumber}`), ...over,
    }) as unknown as ImportRow;
  /** saveImport with a store that fails with these words, at the members or only at the plans. */
  async function imported(why: string, at: 'members' | 'plans' = 'members'): Promise<ImportSaveResult> {
    const no = () => Promise.reject(new Error(why));
    const saver: ImportSaver = {
      createMembers: (list) => (at === 'plans' ? Promise.resolve(list.map((d, i) => ({ ...d, id: `m${i}` }) as unknown as Member)) : no()),
      updateMember: no,
      setMemberArchived: no,
      importTerms: no,
    };
    const term = { planName: 'Monthly' } as unknown as ImportRow['term'];
    return saveImport({
      rows: [row(2, { term }), row(3, { term })], dupMode: 'skip', importId: 'imp-1', role: 'owner', saverFor: () => Promise.resolve(saver),
    });
  }
  const page = (result: ImportSaveResult, multi = false) =>
    renderToStaticMarkup(
      createElement(DoneCard, {
        result, multi, currentGymId: '', branchName: (id: string) => (id === 'b2' ? 'Vesu' : 'Adajan'), onDownload: () => undefined, onRetry: () => undefined, nextSheet: null, onNextSheet: () => undefined, onStartOver: () => undefined,
      } as unknown as Parameters<typeof DoneCard>[0]),
    );
  const PLANS_LEFT =
    'Members are saved, but not all their plans and payments, because your gym’s space on MettleUp is full. Write to contact@mettleup.fit. After we add space, tap “Undo this import”, then import the same file again.';

  it('an import whose members found no space: the reason, and rows that do not blame the internet', async () => {
    const result = await imported(NEW_GYM);
    expect(result.skipped.map((x) => [x.reason, x.waiting])).toEqual([[NOT_SAVED_ABOVE, true], [NOT_SAVED_ABOVE, true]]);
    const html = page(result);
    expect(html).toContain(NEW_GYM);
    expect(html.match(/Not saved\. The reason is above\./g)).toHaveLength(2);
    expect(html).not.toMatch(/internet|halfway/);
  });

  it('an import whose plans found no space: undo and import again, after space is added; with several branches, by name', async () => {
    const result = await imported(NEW_GYM, 'plans');
    expect(result.branches[0]!.termsError).toBe(NEW_GYM);
    expect(page(result)).toContain(PLANS_LEFT);
    const two = page({ ...result, branches: [{ ...result.branches[0]!, gymId: 'b1', termsError: null }, { ...result.branches[0]!, gymId: 'b2' }] }, true);
    expect(two).toContain('Vesu: members are saved, but not all their plans and payments, because your gym’s space on MettleUp is full.');
    expect(two).toContain('After we add space, open that branch and tap “Undo this import” on this page');
    expect(two).not.toContain('Adajan: members are saved');
  });

  it('negative: no internet: the words of before', async () => {
    const result = await imported('Can’t reach the internet.');
    expect(result.skipped.map((x) => x.reason)).toEqual([NOT_SAVED, NOT_SAVED]);
    expect(page(result)).toMatch(/Saving stopped halfway: .*When the internet is back/);
    expect(page(await imported('Can’t reach the internet.', 'plans'))).toContain('Tap “Undo this import” below.');
  });

  it('too many member photos: its own sentence; no space at all keeps the general one', () => {
    expect(photoServerWords({ message: 'PHOTOS_FULL' })).toBe('No more member photos can be added yet. Everything else still saves. Write to contact@mettleup.fit and we will add space.');
    expect(photoServerWords({ message: 'GYM_FULL' }) ?? errorWords({ message: 'GYM_FULL' })).toBe(NEW_GYM);
    expect(photoServerWords({ message: 'TOO_BIG' })).toMatch(/too big/);
  });

  it('one thing or many, and the sentence is known in both languages', () => {
    expect(gymFullWaitsWords(1)).toMatch(/^1 thing is not sent yet/);
    expect(gymFullWaitsWords(2)).toMatch(/^2 things are not sent yet/);
    expect(saysGymFull(DEMO)).toBe(true);
    setLang('hinglish');
    expect(saysGymFull(errorWords({ message: 'GYM_FULL' }))).toBe(true);
    expect(saysGymFull('Can’t reach the internet.')).toBe(false);
    expect(saysGymFull(null)).toBe(false);
  });

  it('negative: the older codes alone keep their own words', () => {
    expect(authErrorWords({ message: 'TOO_MANY' })).toBe('Too many tries right now. Wait a little, then try again.');
    expect(authErrorCode({ message: 'PLAN_BASIC' })).toBe('PLAN_BASIC');
    expect(errorCode({ message: 'TOO_MANY' })).toBe('TOO_MANY');
  });

  it('the pictures of the day, and not for the short wait of a few minutes', () => {
    expect(uploadErrorWords({ message: 'PICTURES_TODAY BUSY' })).toBe(PICTURES);
    expect(brandErrorWords({ message: 'PICTURES_TODAY BUSY' })).toBe(PICTURES);
    expect(thrownWords(new Error('PICTURES_TODAY TOO_MANY'))).toBe(PICTURES);
    expect(uploadErrorWords({ message: 'BUSY' })).toMatch(/last few minutes/);
    expect(brandErrorWords({ message: 'BUSY' })).toMatch(/last few minutes/);
    expect(thrownWords(new Error('TOO_MANY'))).toMatch(/Wait a few minutes/);
  });

  it('in Hinglish when the panel is in Hinglish', () => {
    setLang('hinglish');
    expect(authErrorWords({ message: FULL })).toMatch(/^Yeh save nahi hua/);
    expect(uploadErrorWords({ message: 'PICTURES_TODAY BUSY' })).toMatch(/^Aaj aur photos/);
  });
});
