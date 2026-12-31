// R-1381 (openspec online-money-told-right): a Shop order that is paid online says so, and money that must go back is
// said and marked. Every tap is on the real screen, against the fake gym server and a pretend payment server.
// Pictures go to e2e/.results/uat/r1381-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { DESK, SIGN_IN_CODE, addDeskPerson, addMember, addPlan, expectFitsPhone, openApp, openTodayRow, secondPhone, see, sell, sheet, signIn, startOnlineGym, tile } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const NOW = new Date('2026-12-23T10:00:00+05:30');
const SETUP = { width: 390, height: 844 };
const SIZES = [
  { name: 'phone', box: { width: 360, height: 800 }, theme: 'dark' },
  { name: 'computer', box: { width: 1280, height: 900 }, theme: 'light' },
];
const main = (page) => page.getByRole('main');
const go = (page, path) => page.evaluate((p) => void (window.location.hash = p), path);
const tab = (page, name) => main(page).getByRole('group', { name: 'Show orders' }).getByRole('button', { name });
/** The card of one order: the smallest box that holds its title and its total. */
const card = (page, no) => main(page).locator('div').filter({ has: page.getByText(`Order ${no}`, { exact: true }) }).filter({ hasText: 'Total' }).last();

async function shot(page, name, fullPage = true) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/r1381-${name}.png`, fullPage, animations: 'disabled' });
}

/** The payment server: `shopPaid` is what it knows; `justPaid` = the member paid this order a moment ago. */
async function payServer(page, pay) {
  await page.route('**/api/pay/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
    const body = route.request().postDataJSON() ?? {};
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    pay.sent.push({ path, body });
    if (path === 'desk') {
      const connection = { provider: 'razorpay', mode: 'live', testMode: false, via: 'keys', hint: '3456', on: true, offReason: '', connectedAt: NOW.toISOString() };
      return json({ on: true, connectOn: true, testMode: false, canManage: true, providers: [{ id: 'razorpay', name: 'Razorpay', fields: [], oauth: false, connection }] });
    }
    if (path === 'paid') return json({ paid: [], shopPaid: pay.shopPaid });
    if (path === 'settle') {
      if (pay.settleDown) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'OFFLINE' }) });
      if (pay.justPaid?.orderId === body.ref) {
        pay.shopPaid.push(pay.justPaid);
        pay.justPaid = null;
      }
      return json({ paidOnline: null, closed: 0, shopPaid: pay.shopPaid.filter((x) => x.orderId === body.ref && !x.settled) });
    }
    if (path === 'request') {
      // The server knows a payment that this desk does not: no new link, only the payment (R-1381).
      if (pay.justPaid?.orderId === body.ref) {
        pay.shopPaid.push(pay.justPaid);
        pay.justPaid = null;
      }
      return json({ request: null, shopPaid: pay.shopPaid.filter((x) => x.orderId === body.ref && !x.settled) });
    }
    if (path === 'given-back') {
      if (pay.backDown) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'OFFLINE' }) });
      for (const x of pay.shopPaid) if (x.id === body.id) x.settled = true;
      return json({ request: { id: body.id, recorded: true } });
    }
    return json({ on: false, why: 'NOT_READY' });
  });
}

for (const size of SIZES) {
  test(`R-1381 ${size.name}: "Paid online" on an order, cancel a paid order, and give the money back`, async ({ page, browser }) => {
    test.setTimeout(240_000);
    const at = NOW.toISOString();
    const lines = [{ productId: 'shaker', optionId: null, name: 'Shaker bottle', qty: 2, unitPriceP: 45_000 }];
    const order = (no, member, status, by = null) => ({ order_id: `order-${no}`, order_no: no, member_name: member, lines, total_p: 90_000, status, cancelled_by: by, created_at: at, updated_at: at });
    const orders = [order(10, 'Kabir Rao', 'ready'), order(11, 'Ravi Nair', 'ready'), order(7, 'Meena Joshi', 'ordered'), order(8, 'Dev Patel', 'cancelled', 'member'), order(9, 'Asha Verma', 'ordered')];
    const pay = {
      sent: [],
      justPaid: null,
      settleDown: false,
      shopPaid: [
        { orderId: 'order-7', paidP: 90_000, id: 'pr-7', by: 'Razorpay', settled: false },
        { orderId: 'order-8', paidP: 90_000, id: 'pr-8', by: 'Razorpay', settled: false },
        { orderId: 'order-10', paidP: 90_000, id: 'pr-10', by: 'Razorpay', settled: false },
        { orderId: 'order-10', paidP: 90_000, id: 'pr-10b', by: 'Razorpay', settled: false },
        { orderId: 'order-11', paidP: 30_000, id: 'pr-11', by: 'Razorpay', settled: false },
      ],
    };
    await page.addInitScript((t) => localStorage.setItem('forgeai.theme.v1', t), size.theme);
    await page.setViewportSize(SETUP);
    await payServer(page, pay);
    const server = await openApp(page, { time: NOW });
    await startOnlineGym(page);
    await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
    await addMember(page, { name: 'Meena Joshi', phone: '98290 11001' });
    await sell(page, { received: '500' });
    await expect.poll(() => server.rows('payment').length, { timeout: 20_000 }).toBe(1);
    await addDeskPerson(page);
    const base = server.answer;
    server.answer = (fn, args) => {
      if (fn === 'owner_orders') return orders.map((o) => ({ ...o }));
      if (fn !== 'owner_set_order_status') return base.call(server, fn, args);
      const o = orders.find((x) => x.order_id === args.p_order);
      o.status = args.p_status;
      return { ...o };
    };
    await page.setViewportSize(size.box);

    // The desk sees which order is paid; that card asks for no money. A fresh page reads the orders.
    await go(page, '/');
    await page.reload();
    await expect(page.getByTestId('needs-you-shop-money')).toContainText('2 shop orders have online money to give back', { timeout: 20_000 });
    await page.getByTestId('needs-you-shop-money').scrollIntoViewIfNeeded();
    await shot(page, `${size.name}-0-today`, false);
    await page.getByTestId('needs-you-shop-money').click();
    await tab(page, /^All/).click({ timeout: 20_000 });
    await see(card(page, 7).getByText('Paid online', { exact: true }), { timeout: 20_000 });
    await expect(card(page, 7).getByText('Pay online', { exact: true })).toHaveCount(0);
    await expect(card(page, 9).getByText('Paid online', { exact: true })).toHaveCount(0);
    await expect(card(page, 11).getByTestId('shop-paid-part')).toHaveText('₹300 is paid online. Take the other ₹600.');
    await see(card(page, 9).getByRole('button', { name: 'Make a payment link' }));
    await expect(main(page)).toContainText('2 orders have online money that must go back.');
    await expectFitsPhone(page, 'on Shop with a paid order');
    await shot(page, `${size.name}-1-paid-online`);

    // Cancel a paid order: the page says that the money does not go back by itself.
    await card(page, 7).getByRole('button', { name: 'Cancel order, order 7' }).click();
    let ask = sheet(page, 'Cancel order 7?');
    await see(ask.getByTestId('shop-cancel-paid'));
    await expect(ask).toContainText('Meena Joshi paid ₹900 online for this order. Cancelling the order does not send the money back. You must send it back. After you cancel, “Money back” in Shop shows how.');
    await shot(page, `${size.name}-2-cancel-a-paid-order`, false);
    await ask.getByRole('button', { name: 'Keep it' }).click();
    await expect(ask).toBeHidden();

    // Handed over: no "₹900 taken".
    await card(page, 7).getByRole('button', { name: 'Collected (paid), order 7' }).click();
    await see(page.getByText('Order 7 collected. It was paid online.'));
    expect(orders.find((o) => o.order_no === 7).status).toBe('collected');

    // The server gives no answer: a link can still be open, so nothing is cancelled and the page says it.
    const nine = orders.find((o) => o.order_no === 9);
    pay.settleDown = true;
    await card(page, 9).getByRole('button', { name: 'Cancel order, order 9' }).click();
    ask = sheet(page, 'Cancel order 9?');
    await expect(ask.getByTestId('shop-cancel-paid')).toHaveCount(0);
    await ask.getByTestId('shop-cancel-yes').click();
    await expect(ask).toContainText('The payment link of this order could not be closed, so the order is not cancelled. Check the internet and try again.');
    expect(nine.status).toBe('ordered');
    await shot(page, `${size.name}-6-not-cancelled`, false);

    // The member paid some minutes ago and this desk does not know it yet: the first tap says it, the second one cancels.
    pay.settleDown = false;
    pay.justPaid = { orderId: 'order-9', paidP: 90_000, id: 'pr-9', by: 'Razorpay', settled: false };
    await ask.getByTestId('shop-cancel-yes').click();
    await expect(ask.getByTestId('shop-cancel-paid')).toContainText('Asha Verma paid ₹900 online for this order.');
    expect(nine.status).toBe('ordered');
    await ask.getByTestId('shop-cancel-yes').click();
    await expect(ask).toBeHidden();
    expect(nine.status).toBe('cancelled');

    // The two cancelled orders and the one that was paid two times say what to do; the owner marks one.
    await expect(main(page)).toContainText('3 orders have online money that must go back.');
    await page.getByTestId('shop-give-back-open').click();
    await expect(tab(page, /^Money back/)).toBeInViewport({ ratio: 0.9 }); // in-view
    await expect(card(page, 10).getByTestId('shop-give-back')).toContainText('Kabir Rao paid ₹1,800 online for this order of ₹900. ₹900 must go back.');
    const back = card(page, 8).getByTestId('shop-give-back');
    await expect(back).toContainText('₹900 was paid online. This money must go back to Dev Patel.');
    await expect(back).toContainText('Make a refund of ₹900 in your Razorpay account. Then tap the button here.');
    await expectFitsPhone(page, 'on orders with money to give back');
    await shot(page, `${size.name}-3-money-must-go-back`);

    // Staff see it too, and are told to tell the owner.
    const desk = await secondPhone(browser, server, NOW);
    await payServer(desk, pay);
    await signIn(desk, DESK.phone, SIGN_IN_CODE);
    await desk.setViewportSize(size.box);
    await openTodayRow(desk, 'numbers');
    await see(tile(desk, 'Active members'), { timeout: 15_000 });
    await go(desk, '/shop');
    await desk.getByTestId('shop-give-back-open').click({ timeout: 20_000 });
    await expect(card(desk, 8)).toContainText('Tell the owner. Only the owner can send it back.');
    await expect(desk.getByTestId('shop-given-back')).toHaveCount(0);
    await shot(desk, `${size.name}-4-staff`);
    // The desk reads that the owner sends the money back, not "you".
    await card(desk, 10).getByRole('button', { name: 'Cancel order, order 10' }).click();
    await expect(sheet(desk, 'Cancel order 10?').getByTestId('shop-cancel-paid')).toContainText('The owner must send it back.');
    await sheet(desk, 'Cancel order 10?').getByRole('button', { name: 'Keep it' }).click();

    await back.getByTestId('shop-given-back').click();
    await expect(card(page, 8)).toHaveCount(0);
    expect(pay.sent.filter((x) => x.path === 'given-back').map((x) => x.body)).toMatchObject([{ id: 'pr-8' }]);
    await expect(card(page, 9).getByTestId('shop-given-back')).toHaveCount(1);
    await tab(page, /^Cancelled/).click();
    await see(card(page, 8).getByText('₹900 was paid online and is given back.'));
    await expect(main(page)).toContainText('2 orders have online money that must go back.');
    // The next look sends the orders on this page, so an old payment is never forgotten.
    expect(pay.sent.filter((x) => x.path === 'paid').some((x) => x.body.cancelled?.includes('order-8') && x.body.orders?.includes('order-9'))).toBe(true);

    // "Cancel this receipt?" for a payment that came in online.
    const receipt = server.rows('payment')[0];
    server.version += 1;
    server.records.set(`payment:${receipt.id}`, { k: 'payment', id: receipt.id, x: false, ver: server.version, d: { ...receipt, method: 'upi', note: 'Paid online', reference: 'Razorpay pay_TEST123' } });
    await go(page, `/members/${receipt.memberId}`);
    await page.reload();
    await main(page).getByRole('button', { name: 'Cancel receipt' }).first().click({ timeout: 20_000 });
    const voids = sheet(page, 'Cancel this receipt?');
    await expect(voids.getByTestId('void-paid-online')).toContainText('To send it back, make a refund in your Razorpay account.');
    await expectFitsPhone(page, 'in Cancel this receipt? for an online payment');
    await shot(page, `${size.name}-5-cancel-an-online-receipt`, false);
  });
}

test('R-1381 phone: a payment that this desk did not know, at "Collected (paid)" and at the link; and "Mark as given back" with no internet', async ({ page }) => {
  test.setTimeout(180_000);
  const at = NOW.toISOString();
  const lines = [{ productId: 'shaker', optionId: null, name: 'Shaker bottle', qty: 2, unitPriceP: 45_000 }];
  const order = (no, member, status) => ({ order_id: `order-${no}`, order_no: no, member_name: member, lines, total_p: 90_000, status, cancelled_by: null, created_at: at, updated_at: at });
  const orders = [order(21, 'Kabir Rao', 'ready'), order(22, 'Ravi Nair', 'ready'), order(23, 'Meena Joshi', 'ready'), order(24, 'Dev Patel', 'cancelled')];
  const paid = (no, paidP = 90_000) => ({ orderId: `order-${no}`, paidP, id: `pr-${no}`, by: 'Razorpay', settled: false });
  const pay = { sent: [], justPaid: null, settleDown: false, backDown: false, shopPaid: [paid(24)] };
  const statusOf = (no) => orders.find((o) => o.order_no === no).status;
  await page.setViewportSize(SETUP);
  await payServer(page, pay);
  const server = await openApp(page, { time: NOW });
  await startOnlineGym(page);
  const base = server.answer;
  server.answer = (fn, args) => {
    if (fn === 'owner_orders') return orders.map((o) => ({ ...o }));
    if (fn !== 'owner_set_order_status') return base.call(server, fn, args);
    const o = orders.find((x) => x.order_id === args.p_order);
    o.status = args.p_status;
    return { ...o };
  };
  await page.setViewportSize(SIZES[0].box);
  await go(page, '/shop');
  await page.reload();
  await see(page.getByTestId('shop-give-back-open'), { timeout: 20_000 });
  await tab(page, /^All/).click();

  // The whole order was paid a minute ago: the first tap says it and hands nothing over, the second one does.
  pay.justPaid = paid(21);
  const collect = (no) => card(page, no).getByRole('button', { name: `Collected (paid), order ${no}` });
  await collect(21).click();
  await see(card(page, 21).getByText('Kabir Rao has just paid ₹900 online for this order, so do not take money for it. Tap "Collected (paid)" again to hand it over.'));
  await see(card(page, 21).getByText('Paid online', { exact: true }));
  expect(statusOf(21)).toBe('ready');
  await collect(21).click();
  await see(page.getByText('Order 21 collected. It was paid online.'));
  expect(statusOf(21)).toBe('collected');

  // A part was paid: the desk reads what is left to take.
  pay.justPaid = paid(22, 30_000);
  await collect(22).click();
  await see(card(page, 22).getByText('Ravi Nair paid ₹300 online for this order. Take only ₹600. Then tap "Collected (paid)" again.'));
  expect(statusOf(22)).toBe('ready');
  await collect(22).click();
  await see(page.getByText('Order 22 collected. ₹600 taken.'));

  // "Make a payment link" for an order that is paid: no second link, the card says "Paid online".
  pay.justPaid = paid(23);
  await card(page, 23).getByRole('button', { name: 'Make a payment link' }).click();
  await see(card(page, 23).getByText('Paid online', { exact: true }));
  await expect(card(page, 23).getByRole('button', { name: 'Make a payment link' })).toHaveCount(0);
  expect(statusOf(23)).toBe('ready');

  // No answer to "Mark as given back": the page says it was not saved, and the button stays for the next try.
  await page.getByTestId('shop-give-back-open').click();
  pay.backDown = true;
  const back = card(page, 24).getByTestId('shop-give-back');
  await back.getByTestId('shop-given-back').click();
  await see(back.getByText('This was not saved. Check the internet and try again.'));
  await expect(back.getByTestId('shop-given-back')).toBeEnabled();
  expect(pay.shopPaid.find((x) => x.id === 'pr-24').settled).toBe(false);
  pay.backDown = false;
  await back.getByTestId('shop-given-back').click();
  // It was the only one, so the page shows all the orders again, and this one says that the money is back.
  await see(card(page, 24).getByText('₹900 was paid online and is given back.'));
  await expect(page.getByTestId('shop-give-back')).toHaveCount(0);
  expect(pay.shopPaid.find((x) => x.id === 'pr-24').settled).toBe(true);
});
