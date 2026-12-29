// R-1186 (openspec desk-money-true): the parts of the scenarios that desk-money-true.spec.mjs did not try. Every tap is on
// the real screen, against the fake gym server; the people are records written on it. The day is Wed, 23 Dec 2026.
//  1. Renew with only a booked plan, with a cancelled older plan, and Add member; the page in the gap; paying early.
//  2. The Excel files of "Fees due" and of the Dues page, in a gym with no booked plan.
//  3. Front desk staff: no "Fees due" tile, and who is in "Has dues".
//  4. The owner in Renew with no UPI ID, then with one; a Shop order with the UPI QR and with a payment link.
// Pictures go to e2e/.results/uat/r1186-parts-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import {
  DESK,
  OWNER,
  SIGN_IN_CODE,
  addDeskPerson,
  addMember,
  addPlan,
  expectFitsPhone,
  openApp,
  personSteps,
  pickFirstPlan,
  secondPhone,
  see,
  sell,
  sellTo,
  sheet,
  signIn,
  startOnlineGym,
  tile,
} from './support.mjs';
import { openTodayRow } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const WEDNESDAY = new Date('2026-12-23T10:00:00+05:30');
const SETUP = { width: 390, height: 844 };
const SIZES = [
  { name: 'phone', box: { width: 360, height: 800 }, theme: 'dark' },
  { name: 'computer', box: { width: 1280, height: 900 }, theme: 'light' },
];
const HINT = 'To take this money, save this plan first. Then tap "Collect payment" on their page.';
const NO_UPI = 'Add your gym’s UPI ID in Settings to show a UPI QR here.';

async function shot(page, name, fullPage = true) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/r1186-parts-${name}.png`, fullPage, animations: 'disabled' });
}

/** Another device's save: a record changed or added on the server (the page reads it at its next load). */
function put(server, k, id, d) {
  server.version += 1;
  server.records.set(`${k}:${id}`, { k, id, x: false, ver: server.version, d: { ...d, id } });
}

/** One more member, copied from the first one, with their plans. `paidP`: what they paid on that plan. */
function person(server, first, id, fullName, phone, plans, over = {}) {
  put(server, 'member', id, { ...first.member, fullName, phone, joinedOn: plans[0].startsOn, ...over });
  plans.forEach(({ paidP, receiptNo, ...plan }, i) => {
    const planId = `${id}-plan-${i + 1}`;
    put(server, 'membership', planId, { ...first.plan, dueOn: null, requestId: null, memberId: id, ...plan });
    if (paidP) put(server, 'payment', `${planId}-paid`, { ...first.payment, requestId: null, memberId: id, membershipId: planId, amountP: paidP, paidOn: plan.startsOn, receiptNo });
  });
}

const main = (page) => page.getByRole('main');

async function go(page, path) {
  await page.evaluate((p) => {
    window.location.hash = p;
  }, path);
}

/** An online gym; Meena owes ₹1,000 on her running plan. `more` writes the other people. */
async function gym(page, size, more) {
  await page.addInitScript((t) => localStorage.setItem('forgeai.theme.v1', t), size.theme);
  await page.setViewportSize(SETUP);
  const server = await openApp(page, { time: WEDNESDAY });
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: 'Meena Joshi', phone: '98290 11001' });
  await sell(page, { received: '500' });
  await expect.poll(() => server.records.has('enquiry:deskseries-1'), { timeout: 20_000 }).toBe(true);
  const first = { member: server.rows('member')[0], plan: server.rows('membership')[0], payment: server.rows('payment')[0] };
  put(server, 'membership', first.plan.id, { ...first.plan, startsOn: '2026-12-01', endsOn: '2026-12-31', dueOn: null });
  await more?.(server, first);
  return { server, meena: first.member.id };
}

/** Today, read fresh from the server, on a screen of this size. */
async function fresh(page, size) {
  await page.setViewportSize(size.box);
  await go(page, '/');
  await page.reload();
  await openTodayRow(page, 'numbers');
  await see(tile(page, 'Active members'), { timeout: 15_000 });
}

async function memberPage(page, id, name) {
  await go(page, `/members/${id}`);
  await see(page.getByRole('heading', { name, exact: true }), { timeout: 15_000 });
}

/** The sale form on the open member's page, on the Payment step. */
async function openSale(page) {
  await page.getByRole('button', { name: /^(Sell membership|Renew)$/ }).first().click();
  const sale = page.getByRole('dialog', { name: /^(Sell|Renew) membership$/ });
  await sellTo(sale, 'payment');
  await see(sale.getByTestId('r978-step-body-payment'));
  return sale;
}

/** Back to the first step, and out. Nothing is saved. */
async function leaveSale(sale, steps, typed = false) {
  for (const step of steps) {
    await sale.getByTestId('r978-back').click();
    await see(sale.getByTestId(`r978-step-body-${step}`));
  }
  await sale.getByTestId('sell-cancel').click();
  if (typed) await sale.getByTestId('form-close-yes').click(); // R-1314: words were typed
  await expect(sale).toBeHidden();
}

/** The lines of a downloaded Excel file (CSV): the heads, and the rows in name order. */
async function excel(page) {
  const [file] = await Promise.all([page.waitForEvent('download'), main(page).getByRole('button', { name: 'Download Excel file' }).click()]);
  const [head, ...rows] = readFileSync(await file.path(), 'utf8').replace(/^\uFEFF/, '').trim().split('\r\n');
  return { name: file.suggestedFilename(), head, rows: rows.sort() };
}

const arjunBooked = (server, first) => person(server, first, 'arjun', 'Arjun Mehta', '+919829011002', [{ startsOn: '2027-01-01', endsOn: '2027-01-31' }]);

for (const size of SIZES) {
  test(`R-1186 part: ${size.name}: Renew with only booked money or a cancelled plan, Add member, the gap, and paying early`, async ({ page }) => {
    test.setTimeout(240_000);
    const { server } = await gym(page, size, (s, first) => {
      arjunBooked(s, first);
      person(s, first, 'lata', 'Lata Rao', '+919829011006', [
        { startsOn: '2026-11-01', endsOn: '2026-11-30', cancelled: true },
        { startsOn: '2026-12-01', endsOn: '2026-12-31', paidP: 150_000, receiptNo: '2026-27/0002' },
      ]);
      person(s, first, 'gita', 'Gita Nair', '+919829011007', [
        { startsOn: '2026-11-21', endsOn: '2026-12-20', paidP: 150_000, receiptNo: '2026-27/0003' },
        { startsOn: '2027-01-02', endsOn: '2027-02-01', paidP: 150_000, receiptNo: '2026-27/0004' },
      ]);
    });
    await fresh(page, size);
    const plansBefore = server.rows('membership').length;

    // Arjun owes only on a plan that has not started: one booked row, no "Still due" row, no hint line.
    await memberPage(page, 'arjun', 'Arjun Mehta');
    let sale = await openSale(page);
    await sale.getByLabel('Received now').fill('1500');
    await expect(sale.getByTestId('sale-this-plan')).toHaveText('This plan is paid in full');
    await expect(sale.getByTestId('sale-other-booked')).toHaveText('Booked, not started₹1,500');
    await expect(sale.getByTestId('sale-other-due')).toHaveCount(0);
    await expect(sale).not.toContainText('Still due on their other plans');
    await expect(sale).not.toContainText(HINT);
    await expect(sale).not.toContainText('Nothing due');
    await see(sale.getByTestId('sale-other-booked'));
    await shot(page, `${size.name}-1-renew-only-booked`, false);
    await sellTo(sale, 'check');
    await expect(sale.getByTestId('r978-check-other-booked')).toContainText('₹1,500');
    await expect(sale.getByTestId('r978-check-other-due')).toHaveCount(0);
    await leaveSale(sale, ['payment', 'plan'], true);

    // Lata's only other unpaid plan is cancelled: the form is as it was.
    await memberPage(page, 'lata', 'Lata Rao');
    sale = await openSale(page);
    await sale.getByLabel('Received now').fill('500');
    await expect(sale).toContainText('Still due₹1,000');
    await sale.getByLabel('Received now').fill('1500');
    await expect(sale).toContainText('Paid in fullNothing due');
    await expect(sale.locator('[data-testid="sale-this-plan"], [data-testid^="sale-other-"]')).toHaveCount(0);
    await see(sale.getByText('Nothing due', { exact: true }));
    await shot(page, `${size.name}-2-renew-cancelled-plan`, false);
    await sellTo(sale, 'check');
    await expect(sale.locator('[data-testid^="r978-check-other-"]')).toHaveCount(0);
    await leaveSale(sale, ['payment', 'plan'], true);

    // A new person in the member form: the same words.
    await go(page, '/members');
    await page.getByRole('button', { name: '+ Add member' }).first().click();
    const add = sheet(page, 'Add member');
    await personSteps(add, { name: 'Neha Das', phone: '98290 11008' });
    await pickFirstPlan(add);
    await add.getByTestId('r978-next').click();
    await see(add.getByTestId('r978-step-body-payment'));
    await add.getByLabel('Received now').fill('500');
    await expect(add).toContainText('Still due₹1,000');
    await add.getByTestId('sale-full').click();
    await expect(add).toContainText('Paid in fullNothing due');
    await expect(add.locator('[data-testid="sale-this-plan"], [data-testid^="sale-other-"]')).toHaveCount(0);
    await see(add.getByText('Nothing due', { exact: true }));
    await shot(page, `${size.name}-3-add-member-paid`, false);
    await page.reload(); // out of the form, nothing is saved

    // Gita is between two plans: her page says the day the next one starts.
    await memberPage(page, 'gita', 'Gita Nair');
    await expect(main(page).getByText('Starts 2 Jan', { exact: true })).toHaveCount(1);
    await expect(tile(page, 'Starts in')).toHaveText('10Starts inStarts in 10 days, on 2 Jan 2027');
    await expect(main(page)).not.toContainText('renewed, starts');
    await expectFitsPhone(page, 'on the page of a member in the gap');
    await shot(page, `${size.name}-4-gap`);
    expect(server.rows('membership')).toHaveLength(plansBefore); // the forms were looked at, not saved
    expect(server.rows('member').map((m) => m.fullName)).not.toContain('Neha Das');

    // Arjun pays before his plan starts: the money is on that plan, and nothing is booked any more.
    await memberPage(page, 'arjun', 'Arjun Mehta');
    await page.getByRole('button', { name: 'Collect payment' }).click();
    const collect = sheet(page, 'Collect payment');
    await expect(collect).toContainText('₹1,500 booked, not started');
    await expect(collect).not.toContainText('due in total');
    await collect.getByLabel('Amount received').fill('1500');
    await collect.getByRole('button', { name: 'Save payment' }).click();
    await expect(collect).toBeHidden({ timeout: 15_000 });
    const his = () => server.rows('payment').filter((p) => p.memberId === 'arjun');
    await expect.poll(() => his().length, { timeout: 15_000 }).toBe(1);
    expect(his()[0]).toMatchObject({ membershipId: 'arjun-plan-1', amountP: 150_000, paidOn: '2026-12-23' });
    await see(page.getByText(`Payment saved. Receipt ${his()[0].receiptNo}.`));
    await expect(tile(page, 'Dues')).toContainText('Fully paid');
    await shot(page, `${size.name}-5-paid-early`);
  });

  test(`R-1186 part: ${size.name}: the Excel files of "Fees due" and of the Dues page, with no booked plan`, async ({ page }) => {
    test.setTimeout(240_000);
    await gym(page, size, (s, first) => {
      person(s, first, 'lata', 'Lata Rao', '+919829011006', [{ startsOn: '2026-10-01', endsOn: '2026-12-31' }], { archived: true });
      person(s, first, 'kabir', 'Kabir Singh', '+919829011005', [{ startsOn: '2026-12-01', endsOn: '2026-12-30', paidP: 150_000, receiptNo: '2026-27/0002' }]);
    });
    await fresh(page, size);

    await go(page, '/numbers/owed/30');
    await see(page.getByRole('heading', { level: 1, name: 'Fees due' }), { timeout: 15_000 });
    await see(page.getByRole('heading', { level: 2, name: '2 members' }));
    const owed = await excel(page);
    expect(owed.name).toMatch(/^shakti-gym-fees-due-\d{4}-\d\d-\d\d-2026-12-23\.csv$/);
    expect(owed.head).toBe('Member,Mobile,Plans unpaid,Owed since,Days,Amount owed (INR),Archived');
    expect(owed.rows).toEqual(['Lata Rao,91 98290 11006,1,2026-10-01,83,1500,Yes', 'Meena Joshi,91 98290 11001,1,2026-12-01,22,1000,No']);
    await expectFitsPhone(page, 'on the Fees due list');
    await shot(page, `${size.name}-6-fees-due-list`);

    // The Dues page: one row for each unpaid plan, the same two amounts as its total.
    await go(page, '/money/dues');
    await see(tile(page, 'Total due'), { timeout: 15_000 });
    await expect(tile(page, 'Total due')).toHaveText('₹2,500Total due2 members');
    const dues = await excel(page);
    expect(dues.name).toBe('shakti-gym-dues-2026-12-23.csv');
    expect(dues.head).toBe('Member,Mobile,Batch,Membership,PT sessions used,Trainer,Started,Days due,Age,Unpaid (INR),Archived');
    expect(dues.rows).toEqual([
      'Lata Rao,91 98290 11006,,Monthly,,,2026-10-01,83,Over 60 days,1500,Yes',
      'Meena Joshi,91 98290 11001,,Monthly,,,2026-12-01,22,Up to 30 days,1000,No',
    ]);
    await see(page.getByText('Exported 2 dues.'));
    await shot(page, `${size.name}-7-dues-excel`);
  });

  test(`R-1186 part: ${size.name}: front desk staff see no "Fees due" tile, and "Has dues" leaves booked money out`, async ({ page, browser }) => {
    test.setTimeout(240_000);
    const { server } = await gym(page, size, (s, first) => {
      arjunBooked(s, first);
      person(s, first, 'dev', 'Dev Patel', '+919829011004', [
        { startsOn: '2026-12-01', endsOn: '2026-12-31', paidP: 70_000, receiptNo: '2026-27/0002' },
        { startsOn: '2027-01-01', endsOn: '2027-01-31' },
      ]);
    });
    // The owner sees the tile, so its absence at the desk means something.
    await fresh(page, size);
    await expect(tile(page, 'Fees due')).toContainText('₹1,800');
    await page.setViewportSize(SETUP);
    await addDeskPerson(page);

    const desk = await secondPhone(browser, server, WEDNESDAY);
    await signIn(desk, DESK.phone, SIGN_IN_CODE);
    await desk.setViewportSize(size.box);
    await openTodayRow(desk, 'numbers');
    await see(tile(desk, 'Active members'), { timeout: 15_000 });
    await expect(tile(desk, 'Active members')).toHaveText(/^2Active/); // the records are here
    await expect(main(desk).getByText('Fees due', { exact: true })).toHaveCount(0);
    await expect(desk.getByTestId('today-fees-due')).toHaveCount(0);
    await shot(desk, `${size.name}-8-staff-today`);

    await go(desk, '/members');
    const chip = main(desk).getByRole('button', { name: /^Has dues/ });
    await expect(chip).toContainText('2', { timeout: 15_000 });
    await chip.click();
    await see(main(desk).getByText('Dev Patel'));
    await see(main(desk).getByText('Meena Joshi'));
    await expect(main(desk)).not.toContainText('Arjun Mehta');
    await expect(main(desk)).toContainText('₹800');
    await expect(main(desk)).toContainText('₹1,000');
    await expect(main(desk)).not.toContainText('₹2,300');
    await expect(main(desk)).not.toContainText('₹1,500');
    await expectFitsPhone(desk, 'on Has dues as staff');
    await shot(desk, `${size.name}-9-staff-has-dues`);
  });

  test(`R-1186 part: ${size.name}: the owner in Renew with no UPI ID, the UPI QR in Renew, and a Shop order by QR and by link`, async ({ page }) => {
    test.setTimeout(240_000);
    // A pretend /api/pay: on, with no payment company until `connected`.
    const pay = { connected: false, asked: [] };
    await page.route('**/api/pay/**', async (route) => {
      const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
      const body = route.request().postDataJSON() ?? {};
      const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
      const connection = { provider: 'razorpay', mode: 'test', testMode: true, via: 'keys', hint: '3456', on: true, offReason: '', connectedAt: WEDNESDAY.toISOString() };
      const view = (b) => ({
        id: 'pr_0123456789abcdef0123', kind: b.kind, memberId: b.memberId, ref: b.ref, amountP: b.amountP, label: b.label, note: b.note, upiId: b.upiId, payee: b.payee,
        provider: 'razorpay', providerName: 'Razorpay', testMode: true, url: 'https://rzp.io/i/mettleuptest', failed: false, late: false, status: 'open', paidP: 0, method: null,
        paymentId: null, paidAt: null, recorded: false, receiptNo: null, createdAt: WEDNESDAY.toISOString(), expiresAt: null,
      });
      if (path === 'desk') return json({ on: true, connectOn: pay.connected, testMode: true, canManage: true, providers: pay.connected ? [{ id: 'razorpay', name: 'Razorpay', fields: [], oauth: false, connection }] : [] });
      if (path === 'request') {
        pay.asked.push(body);
        return json({ request: view(body) });
      }
      if (path === 'check') return json({ request: view(pay.asked.at(-1) ?? {}) });
      if (path === 'settle') return json({ paidOnline: null });
      if (path === 'paid') return json({ paid: [], shopPaid: [] });
      return json({ on: false, why: 'NOT_READY' });
    });
    const { meena } = await gym(page, size, (s) => {
      const base = s.answer.bind(s);
      const at = WEDNESDAY.toISOString();
      const lines = [{ productId: 'shaker', optionId: null, name: 'Shaker bottle', qty: 2, unitPriceP: 45_000 }];
      s.answer = (fn, args) =>
        fn === 'owner_orders' ? [{ order_id: 'order-7', order_no: 7, member_name: 'Meena Joshi', lines, total_p: 90_000, status: 'ordered', cancelled_by: null, created_at: at, updated_at: at }] : base(fn, args);
    });
    await fresh(page, size);

    // No UPI ID and no payment company: the owner reads how to add it, in Renew too.
    await memberPage(page, meena, 'Meena Joshi');
    let sale = await openSale(page);
    await expect(sale.getByText('Pay online', { exact: true })).toHaveCount(1);
    await expect(sale).toContainText(NO_UPI);
    await expect(sale.getByRole('button', { name: 'Open payments' })).toHaveCount(1);
    await expect(sale.getByRole('button', { name: /^Show UPI QR/ })).toHaveCount(0);
    await see(sale.getByRole('button', { name: 'Open payments' }));
    await shot(page, `${size.name}-10-renew-owner-no-upi`, false);
    await leaveSale(sale, ['plan']);

    // The owner saves a UPI ID: Renew shows the QR for the whole amount, and "Paid by" is UPI.
    await go(page, '/settings');
    await see(page.getByLabel('Gym UPI ID (optional)'), { timeout: 15_000 });
    await page.getByLabel('Gym UPI ID (optional)').fill('shaktigym@okhdfc');
    await page.getByRole('button', { name: 'Save details' }).click();
    await see(page.getByText('Saved.'));
    await memberPage(page, meena, 'Meena Joshi');
    sale = await openSale(page);
    await expect(sale).not.toContainText(NO_UPI);
    await sale.getByRole('button', { name: 'Show UPI QR for ₹1,500' }).click();
    await see(sale.getByRole('img', { name: 'UPI QR code to pay ₹1,500' }));
    await expect(sale).toContainText(`Pay ₹1,500 to ${OWNER.gym}`);
    await expect(sale.getByLabel('Received now')).toHaveValue('1500');
    await expect(sale.getByTestId('tile-sale-paid-by-upi')).toHaveAttribute('aria-checked', 'true');
    await expect(sale.getByTestId('sale-other-due')).toContainText('₹1,000');
    await shot(page, `${size.name}-11-renew-upi-qr`, false);
    await leaveSale(sale, ['plan']);

    // A Shop order: the UPI QR.
    await go(page, '/shop');
    await see(main(page).getByText('Order 7', { exact: true }), { timeout: 15_000 });
    await main(page).getByRole('button', { name: 'Show UPI QR for ₹900' }).click();
    await see(main(page).getByRole('img', { name: 'UPI QR code to pay ₹900' }));
    await expect(main(page)).toContainText(`Pay ₹900 to ${OWNER.gym}`);
    await expect(main(page).getByRole('button', { name: 'Make a payment link' })).toHaveCount(0);
    // F596: no round button stands on a payment QR; it is back when the QR is closed.
    await expect(page.getByTestId('invite-fab')).toHaveCount(0);
    await expectFitsPhone(page, 'on a Shop order with the UPI QR');
    await shot(page, `${size.name}-12-shop-upi-qr`);
    await main(page).getByRole('button', { name: 'Hide QR' }).click();
    await expect(page.getByTestId('invite-fab')).toHaveCount(1);

    // With a payment company: the link, asked for this order and this amount.
    pay.connected = true;
    await page.reload();
    await see(main(page).getByRole('button', { name: 'Make a payment link' }), { timeout: 15_000 });
    await main(page).getByRole('button', { name: 'Make a payment link' }).click();
    await see(main(page).getByRole('img', { name: 'QR code of the payment link for ₹900' }), { timeout: 15_000 });
    await expect(main(page)).toContainText('Waiting for the payment…');
    expect(pay.asked).toHaveLength(1);
    expect(pay.asked[0]).toMatchObject({ kind: 'shop', ref: 'order-7', amountP: 90_000, label: 'Order 7' });
    await expectFitsPhone(page, 'on a Shop order with a payment link');
    await shot(page, `${size.name}-13-shop-link`);
  });
}
