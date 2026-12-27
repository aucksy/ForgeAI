// R-1390 (openspec small-true-numbers): the owner puts an order back that was marked "Collected" by mistake, the front desk
// cannot, and a cancelled plan with money owed says "written off" under Fees due. Every tap is on the real screen, against
// the fake gym server and a pretend payment server.
// Pictures go to e2e/.results/uat/r1390-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { DESK, Refusal, SIGN_IN_CODE, addDeskPerson, addMember, addPlan, expectFitsPhone, openApp, openMember, secondPhone, see, sell, setClock, sheet, signIn, startOnlineGym, tile } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const DAY_1 = new Date('2026-12-22T10:00:00+05:30');
const DAY_2 = new Date('2026-12-23T10:00:00+05:30');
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
const back = (page, no) => main(page).getByRole('button', { name: `Not collected, order ${no}` });

async function shot(page, name, fullPage = true) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/r1390-${name}.png`, fullPage, animations: 'disabled' });
}

/** The payment server knows two payments: order 12 was paid before the hand-over, order 13 after it (money must go back). */
async function payServer(page) {
  const shopPaid = [
    { orderId: 'order-12', paidP: 90_000, id: 'pr-12', by: 'Razorpay', paidAt: '2026-12-22T04:00:00.000Z', settled: false },
    { orderId: 'order-13', paidP: 90_000, id: 'pr-13', by: 'Razorpay', paidAt: '2026-12-22T06:00:00.000Z', settled: false },
  ];
  await page.route('**/api/pay/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (path === 'desk') {
      const connection = { provider: 'razorpay', mode: 'live', testMode: false, via: 'keys', hint: '3456', on: true, offReason: '', connectedAt: DAY_1.toISOString() };
      return json({ on: true, connectOn: true, testMode: false, canManage: true, providers: [{ id: 'razorpay', name: 'Razorpay', fields: [], oauth: false, connection }] });
    }
    if (path === 'paid') return json({ paid: [], shopPaid });
    return json({ on: false, why: 'NOT_READY' });
  });
}

/** The gym server's orders, with the rule of 0224: collected -> ready for the owner only. `asked` is each step that came. */
function shopServer(server) {
  const collectedAt = '2026-12-22T05:00:00.000Z';
  const lines = [{ productId: 'shaker', optionId: null, name: 'Shaker bottle', qty: 2, unitPriceP: 45_000 }];
  const order = (no, member, status, at = collectedAt) => ({ order_id: `order-${no}`, order_no: no, member_name: member, lines, total_p: 90_000, status, cancelled_by: null, created_at: '2026-12-10T05:00:00.000Z', updated_at: at });
  const orders = [order(10, 'Kabir Rao', 'collected'), order(11, 'Ravi Nair', 'collected', '2026-12-14T05:00:00.000Z'), order(12, 'Meena Joshi', 'collected'), order(13, 'Dev Patel', 'collected')];
  const state = { orders, asked: [], refuse: false };
  const base = server.answer;
  server.answer = (fn, args) => {
    if (fn === 'owner_orders') return orders.map((o) => ({ ...o }));
    if (fn !== 'owner_set_order_status') return base.call(server, fn, args);
    state.asked.push(args.p_status);
    if (state.refuse) throw new Refusal('BAD_STEP');
    const o = orders.find((x) => x.order_id === args.p_order);
    o.status = args.p_status;
    o.updated_at = DAY_2.toISOString();
    return { ...o };
  };
  return state;
}

for (const size of SIZES) {
  test(`R-1390 ${size.name}: the owner puts a collected order back; the front desk cannot`, async ({ page, browser }) => {
    test.setTimeout(240_000);
    await page.addInitScript((t) => localStorage.setItem('forgeai.theme.v1', t), size.theme);
    await page.setViewportSize(SETUP);
    await payServer(page);
    const server = await openApp(page, { time: DAY_2 });
    await startOnlineGym(page);
    await addDeskPerson(page);
    const shop = shopServer(server);
    const statusOf = (no) => shop.orders.find((o) => o.order_no === no).status;
    await page.setViewportSize(size.box);
    await go(page, '/shop');
    await page.reload();
    await tab(page, /^Collected/).click({ timeout: 20_000 });

    // Inside 7 days: the button. 9 days ago, or with online money that must go back: no button.
    await see(back(page, 10), { timeout: 20_000 });
    await see(back(page, 12));
    await see(card(page, 11).getByText('Ravi Nair', { exact: true }));
    await expect(back(page, 11)).toHaveCount(0);
    await see(card(page, 13).getByTestId('shop-give-back'));
    await expect(back(page, 13)).toHaveCount(0);
    await expectFitsPhone(page, 'on Collected orders');
    await shot(page, `${size.name}-1-collected`);

    // It asks first. "Keep it collected" changes nothing.
    await back(page, 10).click();
    const ask = sheet(page, 'Put order 10 back to Ready?');
    await see(ask.getByText('Do this only if Kabir Rao did not take the order. ₹900 will no longer count as shop money. When you tap “Collected (paid)” later, it counts on that day.', { exact: true }));
    await expectFitsPhone(page, 'in Put order back');
    await shot(page, `${size.name}-2-ask`, false);
    await ask.getByRole('button', { name: 'Keep it collected' }).click();
    await expect(ask).toHaveCount(0);
    expect(shop.asked).toEqual([]);

    // The server refuses: its own words, and the sheet stays.
    shop.refuse = true;
    await back(page, 10).click();
    await ask.getByTestId('shop-not-collected-yes').click();
    await see(ask.getByText('This order cannot go back to Ready now. We updated the list.', { exact: true }));
    expect(statusOf(10)).toBe('collected');
    shop.refuse = false;
    await ask.getByTestId('shop-not-collected-yes').click();
    await see(page.getByText('Order 10 is back to Ready. ₹900 no longer counts as shop money.', { exact: true }));
    expect(statusOf(10)).toBe('ready');
    await expect(back(page, 10)).toHaveCount(0);
    await tab(page, /^Ready/).click();
    await see(card(page, 10).getByRole('button', { name: 'Collected (paid), order 10' }));
    await shot(page, `${size.name}-3-ready-again`);

    // Paid online: the payment stays on the order.
    await tab(page, /^Collected/).click();
    await back(page, 12).click();
    const paid = sheet(page, 'Put order 12 back to Ready?');
    await see(paid.getByText('₹900 was paid online. That payment stays on the order.', { exact: true }));
    await shot(page, `${size.name}-4-ask-paid-online`, false);
    await paid.getByTestId('shop-not-collected-yes').click();
    await expect(paid).toHaveCount(0);
    await tab(page, /^Ready/).click();
    await see(card(page, 12).getByText('Paid online', { exact: true }));

    // The front desk sees the collected orders and no such button.
    if (size.name === 'phone') {
      const desk = await secondPhone(browser, server, DAY_2);
      await payServer(desk);
      await signIn(desk, DESK.phone, SIGN_IN_CODE);
      await see(tile(desk, 'Active members'), { timeout: 15_000 });
      shop.orders[0].status = 'collected';
      await go(desk, '/shop');
      await tab(desk, /^Collected/).click({ timeout: 20_000 });
      await see(card(desk, 10).getByText('Kabir Rao', { exact: true }), { timeout: 20_000 });
      await expect(desk.getByTestId('shop-not-collected')).toHaveCount(0);
      await shot(desk, 'desk-1-collected');
    }
  });

  test(`R-1390 ${size.name}: a cancelled plan with money owed says "written off"`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.addInitScript((t) => localStorage.setItem('forgeai.theme.v1', t), size.theme);
    await page.setViewportSize(SETUP);
    const server = await openApp(page, { time: DAY_1 });
    await startOnlineGym(page);
    await addPlan(page, { name: 'Monthly', price: '2500', months: '1' });
    await addMember(page, { name: 'Meena Joshi', phone: '98290 11001' });
    await sell(page, { received: '500' });
    await expect.poll(() => server.rows('payment').length, { timeout: 20_000 }).toBe(1);

    // The next day the owner cancels the plan. ₹2,000 was owed.
    await setClock(page, DAY_2);
    await page.reload();
    await openMember(page, 'Meena Joshi');
    await main(page).getByRole('button', { name: 'Cancel', exact: true }).click();
    const c = sheet(page, 'Cancel this membership?');
    await c.getByLabel('Reason').fill('Moved city');
    await c.getByRole('button', { name: 'Cancel membership' }).click();
    await see(page.getByText('Membership cancelled.', { exact: true }));

    await page.setViewportSize(size.box);
    await go(page, '/');
    const due = page.getByRole('region', { name: 'Your numbers' }).getByRole('button', { name: /^Fees due/ });
    await due.scrollIntoViewIfNeeded();
    await see(due.getByText(/₹2,000 written off \(plan cancelled\)/));
    await expect(due).toContainText('₹0');
    await shot(page, `${size.name}-5-fees-due-tile`, false);
    await due.click();
    await expect(page.getByTestId('owed-written-off')).toHaveText('₹2,000 written off (plan cancelled)');
    await expectFitsPhone(page, 'on Fees due');
    await shot(page, `${size.name}-6-fees-due-page`);
  });
}
