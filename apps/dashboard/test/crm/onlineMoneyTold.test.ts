// R-1381 (openspec online-money-told-right): what the panel says about money that came in online. The server half is
// deploy/panel/payToldRight.test.mjs; the real screens are e2e/online-money-told.spec.mjs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { moneyBackLine } from '../../src/crm/logic/needsYou';
import type { DeskPay, PayRequest } from '../../src/crm/pay/payApi';
import { onlineReceiptLine } from '../../src/crm/pay/payWords';
import { addShopPaid, askedOrders, mustGoBack, newlyPaidLine, orderMoney, readShopPaid, setShopPaid, shopPaidOf, type ShopPaid } from '../../src/crm/pay/shopPaid';
import { closeShopLinks, load, setDeskPay } from '../../src/crm/pay/useDeskPay';

const order = (status: string) => ({ orderId: 'o-1', totalP: 90_000, status });
const paid = (over: Partial<ShopPaid> = {}): ShopPaid => ({ orderId: 'o-1', paidP: 90_000, id: 'p-1', by: 'Razorpay', settled: false, ...over });

describe('what an order says about online money', () => {
  it('nothing paid online, or another order is: nothing', () => {
    expect(orderMoney(order('ready'), [])).toEqual({ kind: 'none' });
    expect(orderMoney(order('ready'), [paid({ orderId: 'o-2' })])).toEqual({ kind: 'none' });
  });

  it('all of it, or a part of it', () => {
    expect(orderMoney(order('ordered'), [paid()])).toEqual({ kind: 'paid', paidP: 90_000 });
    expect(orderMoney(order('ready'), [paid({ paidP: 30_000 })])).toEqual({ kind: 'part', paidP: 30_000, leftP: 60_000 });
    expect(orderMoney(order('collected'), [paid()])).toEqual({ kind: 'paid', paidP: 90_000 });
  });

  it('cancelled: the money must go back, until the owner says it did; two payments are given back one by one', () => {
    expect(orderMoney(order('cancelled'), [paid()])).toEqual({ kind: 'give-back', paidP: 90_000, by: 'Razorpay', id: 'p-1' });
    expect(orderMoney(order('cancelled'), [paid({ settled: true })])).toEqual({ kind: 'given-back', paidP: 90_000 });
    expect(orderMoney(order('cancelled'), [paid({ settled: true }), paid({ id: 'p-2' })])).toMatchObject({ kind: 'give-back', id: 'p-2' });
  });

  it('paid two times: the extra must go back; when it is given back, the order is paid', () => {
    const two = [paid(), paid({ id: 'p-2' })];
    expect(orderMoney(order('ready'), two)).toEqual({ kind: 'over', paidP: 180_000, extraP: 90_000, by: 'Razorpay', id: 'p-1' });
    expect(orderMoney(order('ready'), [paid({ settled: true }), paid({ id: 'p-2' })])).toEqual({ kind: 'paid', paidP: 90_000 });
    // No payment is just the extra: the amount is said, and there is nothing to mark.
    const odd = orderMoney(order('ready'), [paid({ paidP: 50_000 }), paid({ id: 'p-2', paidP: 60_000 })]);
    expect(odd).toMatchObject({ kind: 'over', extraP: 20_000, id: null });
    expect([mustGoBack(orderMoney(order('ready'), two)), mustGoBack(odd), mustGoBack(orderMoney(order('ready'), [paid()])), mustGoBack(orderMoney(order('cancelled'), [paid()]))]).toEqual([true, false, false, true]);
  });

  it('paid online after the hand-over: the desk took the money too, so it must go back; paid before it: fine', () => {
    const handed = { ...order('collected'), updatedAt: Date.parse('2026-12-27T06:00:00Z') };
    expect(orderMoney(handed, [paid({ paidAt: '2026-12-27T06:05:00.000Z' })])).toEqual({ kind: 'over', paidP: 90_000, extraP: 90_000, by: 'Razorpay', id: 'p-1' });
    expect(orderMoney(handed, [paid({ paidAt: '2026-12-27T05:59:00.000Z' })])).toEqual({ kind: 'paid', paidP: 90_000 });
    expect(orderMoney(handed, [paid({ settled: true, paidAt: '2026-12-27T06:05:00.000Z' })])).toEqual({ kind: 'none' });
  });

  it('all the money of an open order went back: the desk takes it as for any order', () => {
    expect(orderMoney(order('ready'), [paid({ settled: true })])).toEqual({ kind: 'none' });
  });

  it('an older server sends no id and no company: the line stays, with nothing to tap', () => {
    expect(orderMoney(order('cancelled'), [{ orderId: 'o-1', paidP: 90_000 }])).toEqual({ kind: 'give-back', paidP: 90_000, by: null, id: null });
  });

  it('the list belongs to one gym key', () => {
    setShopPaid('branch-a', [paid()]);
    expect(readShopPaid('branch-a')).toHaveLength(1);
    expect(readShopPaid('branch-b')).toEqual([]);
    expect(readShopPaid(null)).toEqual([]);
    setShopPaid('branch-b', (old) => [...old, paid({ id: 'p-9' })]);
    expect(readShopPaid('branch-b').map((x) => x.id)).toEqual(['p-9']);
    expect(readShopPaid('branch-a')).toEqual([]);
  });
});

describe('the list that the desk holds', () => {
  it('an older answer never hides a payment, and never brings "given back" back', () => {
    setShopPaid('k', [paid({ settled: true })]);
    addShopPaid('k', [paid({ id: 'p-2' })]);
    addShopPaid('k', [paid()]);
    expect(readShopPaid('k').map((x) => [x.id, x.settled])).toEqual([['p-1', true], ['p-2', false]]);
    addShopPaid('k', []);
    addShopPaid(null, [paid({ id: 'p-3' })]);
    expect(readShopPaid('k')).toHaveLength(2);
  });

  it('only real money counts', () => {
    const r = { id: 'r-1', status: 'paid', paidP: 90_000, amountP: 90_000, provider: 'razorpay', providerName: 'Razorpay', testMode: false, paidAt: 'x' } as PayRequest;
    expect(shopPaidOf('o-1', r)).toEqual({ orderId: 'o-1', paidP: 90_000, id: 'r-1', by: 'Razorpay', settled: false, paidAt: 'x' });
    expect(shopPaidOf('o-1', { ...r, testMode: true })).toBeNull();
    expect(shopPaidOf('o-1', { ...r, status: 'open' })).toBeNull();
    expect(shopPaidOf('o-1', null)).toBeNull();
  });

  it('the server is asked about the open and the cancelled orders, in a message that is never too big', () => {
    const many = Array.from({ length: 400 }, (_, i) => ({ orderId: `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`, status: ['ordered', 'cancelled', 'collected', 'ready'][i % 4] }));
    const a = askedOrders(many);
    expect([a.orders.length, a.cancelled.length, a.orders[0], a.cancelled[0]]).toEqual([70, 100, many[0].orderId, many[1].orderId]);
    expect(JSON.stringify({ key: 'k'.repeat(80), ...a }).length).toBeLessThan(8_192);
    // A small shop: every order, so one that was paid two times says so also after 45 days.
    expect(askedOrders(many.slice(0, 8))).toEqual({ orders: [0, 3, 4, 7, 2, 6].map((i) => many[i].orderId), cancelled: [many[1].orderId, many[5].orderId] });
    // Many open and cancelled ones: still never more than 170.
    const full = askedOrders([...many, ...many].map((o, i) => ({ ...o, orderId: `${o.orderId}${i % 2}` })));
    expect([full.orders.length, full.cancelled.length]).toEqual([60, 110]);
  });

  it('says what to take now', () => {
    const o = { ...order('ready'), memberName: 'Meena Joshi' };
    expect(newlyPaidLine(o, [paid()], [paid()])).toBe('Meena Joshi has just paid ₹900 online for this order, so do not take money for it. Tap "Collected (paid)" again to hand it over.');
    expect(newlyPaidLine(o, [paid({ paidP: 30_000 })], [paid({ paidP: 30_000 })])).toBe('Meena Joshi paid ₹300 online for this order. Take only ₹600. Then tap "Collected (paid)" again.');
  });

  it('the line on Today', () => {
    expect(moneyBackLine(0)).toBeNull();
    expect(moneyBackLine(1)).toMatchObject({ kind: 'shop-money', text: '1 shop order has online money to give back', to: '/shop' });
    expect(moneyBackLine(2)!.text).toBe('2 shop orders have online money to give back');
  });
});

describe('before the desk hands over or cancels a shop order', () => {
  const on = { on: true } as DeskPay;
  beforeEach(() => void vi.stubGlobal('window', { setTimeout, clearTimeout }));
  afterEach(() => void vi.unstubAllGlobals());
  const answer = (body: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));

  it('a payment that this desk did not know comes back one time, then it is known', async () => {
    answer({ paidOnline: null, shopPaid: [paid({ orderId: 'o-7', id: 'p-7' })] });
    expect((await closeShopLinks({ key: 'desk-a', state: on }, 'o-7')).fresh.map((x) => x.id)).toEqual(['p-7']);
    expect(await closeShopLinks({ key: 'desk-a', state: on }, 'o-7')).toEqual({ fresh: [], failed: false });
    expect(readShopPaid('desk-a').map((x) => x.id)).toEqual(['p-7']);
  });

  it('the check of the whole panel brings the same payment while the server answers: the desk is still told', async () => {
    const p = paid({ orderId: 'o-8', id: 'p-8' });
    vi.stubGlobal('fetch', vi.fn(async () => {
      addShopPaid('desk-b', [p]);
      return new Response(JSON.stringify({ paidOnline: null, shopPaid: [p] }), { status: 200 });
    }));
    expect((await closeShopLinks({ key: 'desk-b', state: on }, 'o-8')).fresh.map((x) => x.id)).toEqual(['p-8']);
    // The second tap: the page says it now, so the desk goes on.
    expect((await closeShopLinks({ key: 'desk-b', state: on }, 'o-8')).fresh).toEqual([]);
  });

  it('not known yet if online payments are on: the server is asked; no answer to that does not stop the desk', async () => {
    for (const state of [null, { on: false, why: 'FAILED' } as DeskPay]) {
      const id = `p-${state ? 'failed' : 'first'}`;
      answer({ paidOnline: null, shopPaid: [paid({ orderId: 'o-9', id })] });
      expect((await closeShopLinks({ key: 'desk-c', state }, 'o-9')).fresh.map((x) => x.id)).toEqual([id]);
      answer({ error: 'FAILED' }, 500);
      expect(await closeShopLinks({ key: 'desk-c', state }, 'o-9')).toEqual({ fresh: [], failed: false });
    }
  });

  it('no answer: said, so a cancel can stop; payments off: nothing is asked', async () => {
    answer({ error: 'FAILED' }, 500);
    expect(await closeShopLinks({ key: 'desk-a', state: on }, 'o-7')).toEqual({ fresh: [], failed: true });
    answer({ on: false, why: 'NOT_READY' });
    expect(await closeShopLinks({ key: 'desk-a', state: on }, 'o-7')).toEqual({ fresh: [], failed: false });
    const silent = vi.fn();
    vi.stubGlobal('fetch', silent);
    expect(await closeShopLinks({ key: 'desk-a', state: { on: false, why: 'NOT_READY' } as DeskPay }, 'o-7')).toEqual({ fresh: [], failed: false });
    expect(silent).not.toHaveBeenCalled();
  });
});

describe('"Cancel this receipt?" for money that was paid online', () => {
  it('names the company, or says to send it back', () => {
    expect(onlineReceiptLine({ requestId: 'pay-pr_1', note: 'Paid online', reference: 'Razorpay pay_1' })).toBe(
      'This money was paid online. Cancelling the receipt does not send it back. To send it back, make a refund in your Razorpay account.',
    );
    expect(onlineReceiptLine({ requestId: null, note: 'Paid online', reference: null })).toContain('Send it back to the member yourself.');
  });
  it('says nothing for cash and for UPI at the desk', () => {
    expect(onlineReceiptLine({ requestId: 'sale-1', note: null, reference: '4412' })).toBeNull();
    expect(onlineReceiptLine({ requestId: null, note: 'Imported from Excel', reference: null })).toBeNull();
  });
});

describe('a changed UPI ID is told to the server at once', () => {
  beforeEach(() => void vi.stubGlobal('window', { setTimeout, clearTimeout }));
  afterEach(() => void vi.unstubAllGlobals());

  it('the owner’s panel asks again when the UPI ID changed, and not when it is the same; staff never tell one', async () => {
    const sent: (string | undefined)[] = [];
    vi.stubGlobal('fetch', vi.fn((_url: string, init: { body: string }) => {
      sent.push((JSON.parse(init.body) as { upiId?: string }).upiId);
      return Promise.resolve(new Response(JSON.stringify({ connectOn: false, providers: [] }), { status: 200 }));
    }));
    const gym = (upiId: string | null, owner = true) => ({ upiId, name: 'Shakti Gym', owner });
    await load('upi-key', gym('old@okhdfc'), false);
    await load('upi-key', gym('old@okhdfc'), false);
    expect(sent).toEqual(['old@okhdfc']);
    await load('upi-key', gym('new@okhdfc'), false);
    expect(sent).toEqual(['old@okhdfc', 'new@okhdfc']);
    await load('upi-key', gym(null), false);
    expect(sent).toEqual(['old@okhdfc', 'new@okhdfc', '']);
    // Staff on the same page: nothing new to tell.
    await load('upi-key', gym('mine@okhdfc', false), false);
    expect(sent).toHaveLength(3);
  });

  it('the server did not take it: tried again after a minute, also when another page read the state meanwhile', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-27T06:00:00Z'), toFake: ['Date'] });
    try {
      const sent: (string | undefined)[] = [];
      let status = 200;
      vi.stubGlobal('fetch', vi.fn((_url: string, init: { body: string }) => {
        sent.push((JSON.parse(init.body) as { upiId?: string }).upiId);
        return Promise.resolve(new Response(JSON.stringify(status === 200 ? { connectOn: false, providers: [] } : { error: 'FAILED' }), { status }));
      }));
      const gym = (upiId: string) => ({ upiId, name: 'Shakti Gym', owner: true });
      await load('upi-2', gym('old@okhdfc'), false);
      status = 500;
      await load('upi-2', gym('new@okhdfc'), false);
      await load('upi-2', gym('new@okhdfc'), false);
      expect(sent).toEqual(['old@okhdfc', 'new@okhdfc']);
      vi.setSystemTime(new Date('2026-12-27T06:01:05Z'));
      status = 200;
      setDeskPay('upi-2', { on: true, connectOn: false, providers: [] } as unknown as DeskPay);
      await load('upi-2', gym('new@okhdfc'), false);
      await load('upi-2', gym('new@okhdfc'), false);
      expect(sent).toEqual(['old@okhdfc', 'new@okhdfc', 'new@okhdfc']);
    } finally {
      vi.useRealTimers();
    }
  });
});
