// R-1186 (openspec desk-money-true): the desk's money screens say what is due now, and what is only booked. Every tap is
// on the real screen, against the fake gym server; the people are records written on it. The day is Wed, 23 Dec 2026.
//   Meena owes ₹1,000 on her running plan. Arjun has only a booked plan (₹1,500, from 1 Jan). Riya's plan ends on 25 Dec
//   and her next one, paid, starts on 2 Jan. Dev owes ₹1,000 on a running plan and ₹1,500 on a booked one. Kabir's plan
//   ends in exactly 7 days.
//  1. Today, Dues, "Has dues", the four member pages, and Renew of Meena and Dev (phone and computer, light and dark).
//  2. Dev's receipt on WhatsApp; a payment on Dues online, then one with no internet; then only booked money is left.
//  3. The "Pay online" box for staff and owner with no UPI ID; "Send to their app": yes, no, not sure; Hinglish.
//  4. The same count of plans that end on Today, in the Monday summary and on All branches.
// Pictures go to e2e/.results/uat/r1186-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { BranchNetwork } from './branchNet.mjs';
import {
  DESK,
  SIGN_IN_CODE,
  addDeskPerson,
  addMember,
  addPlan,
  expectFitsPhone,
  fixClock,
  open,
  openApp,
  openTodayRow,
  secondPhone,
  see,
  sell,
  sellTo,
  settle,
  sheet,
  signIn,
  startOnlineGym,
  tile,
  wait,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1280, height: 900 };
const WEDNESDAY = new Date('2026-12-23T10:00:00+05:30');
const MONDAY = new Date('2026-12-21T10:00:00+05:30');
const HINT = 'To take this money, save this plan first. Then tap "Collect payment" on their page.';

async function shot(page, name, fullPage = true) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/r1186-${name}.png`, fullPage, animations: 'disabled' });
}

/** Another device's save: a record changed or added on the server (the page reads it at its next load). */
function put(server, k, id, d) {
  server.version += 1;
  server.records.set(`${k}:${id}`, { k, id, x: false, ver: server.version, d: { ...d, id } });
}

/** One more member, copied from the first one, with their plans. `paidP`: what they paid on that plan. */
function person(server, first, id, fullName, phone, plans) {
  put(server, 'member', id, { ...first.member, fullName, phone, joinedOn: plans[0].startsOn });
  plans.forEach(({ paidP, receiptNo, ...plan }, i) => {
    const planId = `${id}-plan-${i + 1}`;
    put(server, 'membership', planId, { ...first.plan, dueOn: null, requestId: null, memberId: id, ...plan });
    if (paidP) put(server, 'payment', `${planId}-paid`, { ...first.payment, requestId: null, memberId: id, membershipId: planId, amountP: paidP, paidOn: plan.startsOn, receiptNo });
  });
}

/** The first member, from the real screens: her records are the pattern for the others. */
async function firstMember(page, server) {
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: 'Meena Joshi', phone: '98290 11001' });
  await sell(page, { received: '500' });
  // The first money sheet gives this device its receipt series; it is on the server before anything else changes there.
  await expect.poll(() => server.records.has('enquiry:deskseries-1'), { timeout: 20_000 }).toBe(true);
  return { member: server.rows('member')[0], plan: server.rows('membership')[0], payment: server.rows('payment')[0] };
}

const started = { startsOn: '2026-12-01', endsOn: '2026-12-31' };

/** An online gym with the five people. Ends on Today, on a screen of this size, read fresh from the server. */
async function gym(page, box, theme) {
  await page.addInitScript((t) => localStorage.setItem('forgeai.theme.v1', t), theme);
  await page.setViewportSize(PHONE);
  const server = await openApp(page, { time: WEDNESDAY });
  await startOnlineGym(page);
  const first = await firstMember(page, server);
  put(server, 'membership', first.plan.id, { ...first.plan, ...started, dueOn: null });
  person(server, first, 'arjun', 'Arjun Mehta', '+919829011002', [{ startsOn: '2027-01-01', endsOn: '2027-01-31' }]);
  person(server, first, 'riya', 'Riya Sharma', '+919829011003', [
    { startsOn: '2026-11-26', endsOn: '2026-12-25', paidP: 150_000, receiptNo: '2026-27/0002' },
    { startsOn: '2027-01-02', endsOn: '2027-02-01', paidP: 150_000, receiptNo: '2026-27/0003' },
  ]);
  person(server, first, 'dev', 'Dev Patel', '+919829011004', [
    { startsOn: '2026-11-05', endsOn: '2027-02-04', planName: 'Quarterly', priceP: 300_000, listPriceP: 300_000, paidP: 200_000, receiptNo: '2026-27/0004' },
    { startsOn: '2027-02-05', endsOn: '2027-03-04' },
  ]);
  person(server, first, 'kabir', 'Kabir Singh', '+919829011005', [{ startsOn: '2026-12-01', endsOn: '2026-12-30', paidP: 150_000, receiptNo: '2026-27/0005' }]);
  await page.setViewportSize(box);
  await freshToday(page);
  return { server, meena: first.member.id };
}

/** Another page of the panel, with no reload. */
async function go(page, path) {
  await page.evaluate((p) => {
    window.location.hash = p;
  }, path);
}

/** Today, read fresh from the server. */
async function freshToday(page) {
  await go(page, '/');
  await page.reload();
}

const main = (page) => page.getByRole('main');
/** The card of Today with this title. */
const card = (page, title) => main(page).getByRole('heading', { name: title, exact: true }).locator('xpath=../..');
/** One person on the Dues page: a table row on a computer, the top part of a card on a phone. */
const dueRow = (page, name) => main(page).getByRole('link', { name, exact: true }).locator('xpath=ancestor::*[self::tr or (self::div and .//button)][1]');
const chip = (page, name) => main(page).getByRole('button', { name });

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

/** From "Check and save" back to the first step, and out. Nothing is saved. */
async function leaveSale(sale) {
  for (const step of ['payment', 'plan']) {
    await sale.getByTestId('r978-back').click();
    await see(sale.getByTestId(`r978-step-body-${step}`));
  }
  await sale.getByTestId('sell-cancel').click();
  await sale.getByTestId('form-close-yes').click(); // R-1314: words were typed
  await expect(sale).toBeHidden();
}

async function openCollect(page) {
  await page.getByRole('button', { name: 'Collect payment' }).click();
  const collect = sheet(page, 'Collect payment');
  await expect(collect).toContainText('due in total');
  return collect;
}
async function leaveCollect(collect) {
  await collect.getByRole('button', { name: 'Cancel' }).click();
  await expect(collect).toBeHidden();
}

for (const size of [{ name: 'phone', box: PHONE }, { name: 'computer', box: COMPUTER }]) {
  for (const theme of ['light', 'dark']) {
    test(`R-1186 ${size.name} ${theme}: Today, Dues, members and Renew say what is due now, and booked money apart`, async ({ page }) => {
      test.setTimeout(240_000);
      const { server, meena } = await gym(page, size.box, theme);
      const pic = (name, fullPage) => shot(page, `${size.name}-${theme}-${name}`, fullPage);

      // Today: ₹2,000 is due, ₹3,000 is booked. Riya is renewed, Kabir ends in exactly 7 days.
      await openTodayRow(page, 'numbers');
      await see(tile(page, 'Fees due'), { timeout: 15_000 });
      await expect(tile(page, 'Fees due')).toContainText('₹2,000');
      await expect(tile(page, 'Fees due')).toContainText('2 members. Booked, not started: ₹3,000');
      await expect(tile(page, 'Ending in 1-3 days')).toHaveText(/^0Ending/);
      await expect(tile(page, 'Ending in 4-7 days')).toHaveText(/^1Ending/);
      const dues = await openTodayRow(page, 'dues');
      await expect(dues).toContainText('Meena Joshi');
      await expect(dues).toContainText('Dev Patel');
      await expect(dues).not.toContainText('Arjun Mehta');
      await expect(dues).not.toContainText('₹1,500');
      const renew = await openTodayRow(page, 'renew');
      await expect(renew).toContainText('1 plan ends in the next 7 days');
      await expect(renew).toContainText('Kabir Singh');
      await expect(renew).not.toContainText('Riya Sharma');
      await expectFitsPhone(page, 'on Today with booked money');
      await pic('1-today');

      // The same number on the Dues page.
      await page.getByTestId('today-fees-due').click();
      await see(tile(page, 'Total due'), { timeout: 15_000 });
      await expect(tile(page, 'Total due')).toContainText('₹2,000');
      await expect(tile(page, 'Total due')).toContainText('2 members. Booked, not started: ₹3,000');
      await expect(dueRow(page, 'Dev Patel')).toContainText('₹1,000');
      await expect(dueRow(page, 'Dev Patel').getByTestId('dues-also-booked')).toHaveText('Booked, not started: ₹1,500');
      await expect(dueRow(page, 'Meena Joshi')).toContainText('₹1,000');
      await expect(dueRow(page, 'Meena Joshi').getByTestId('dues-also-booked')).toHaveCount(0);
      await expect(dueRow(page, 'Arjun Mehta')).toContainText('₹1,500');
      await expect(dueRow(page, 'Arjun Mehta')).toContainText(/not due yet/i);
      await expect(main(page)).toContainText('Their booked plan is also in "Booked, not started".');
      await expectFitsPhone(page, 'on Dues');
      await pic('2-dues');

      // The filter: Arjun and Dev, each with the booked amount. One tile has that name, and it is the sum of the rows.
      await chip(page, /^Booked, not started/).click();
      await expect(main(page).getByText('Total due', { exact: true })).toHaveCount(0);
      await expect(main(page).getByRole('button', { name: 'Collect', exact: true })).toHaveCount(2);
      await expect(dueRow(page, 'Arjun Mehta')).toContainText('₹1,500');
      await expect(dueRow(page, 'Dev Patel')).toContainText('₹1,500');
      await expect(dueRow(page, 'Dev Patel')).not.toContainText('₹1,000');
      await expect(main(page).getByText('Booked, not started', { exact: true }).locator('xpath=self::div')).toHaveCount(1);
      await expect(tile(page, 'Booked, not started')).toContainText('₹3,000');
      await pic('3-dues-booked');
      // "Collect" on a booked row takes that plan's money, not the money of the plan that has started.
      await dueRow(page, 'Dev Patel').getByRole('button', { name: 'Collect', exact: true }).click();
      const bookedPay = sheet(page, 'Collect payment');
      await expect(bookedPay).toContainText('₹1,000 due in total · ₹1,500 booked, not started');
      await expect(bookedPay.getByLabel('For which membership').locator('option:checked')).toContainText('₹1,500 booked, not started');
      await expect(bookedPay.getByLabel('Amount received')).toHaveAttribute('placeholder', '₹1,500');
      await pic('3b-collect-booked', false);
      await leaveCollect(bookedPay);

      // Members: Riya is renewed; "Has dues" holds the two who owe now, with the amount that is due now.
      await go(page, '/members');
      await see(main(page).getByText('Riya Sharma'), { timeout: 15_000 });
      await expect(main(page)).toContainText('Renewed, starts 2 Jan 2027');
      await pic('4-members');
      await expect(chip(page, /^Has dues/)).toContainText('2');
      await chip(page, /^Has dues/).click();
      await see(chip(page, 'WhatsApp all 2, one by one'));
      await expect(main(page)).toContainText('Dev Patel');
      await expect(main(page)).toContainText('Meena Joshi');
      await expect(main(page)).not.toContainText('Arjun Mehta');
      await expect(main(page)).toContainText('₹1,000');
      await expect(main(page)).not.toContainText('₹1,500');
      await pic('5-has-dues');

      // Their own pages.
      await memberPage(page, 'arjun', 'Arjun Mehta');
      await expect(tile(page, 'Dues')).toHaveText('₹1,500DuesBooked, not started');
      await see(page.getByRole('button', { name: 'Collect payment' })); // he may pay early
      await pic('6-arjun');
      await memberPage(page, 'riya', 'Riya Sharma');
      await expect(tile(page, 'Dues')).toContainText('Fully paid');
      await expect(main(page)).toContainText('renewed, starts 2 Jan 2027');
      await expect(tile(page, 'Days left')).toContainText('Valid till 25 Dec 2026');
      await pic('7-riya');

      // Renew of Dev: what is due on his other plan, and what is booked, each in its own row.
      await memberPage(page, 'dev', 'Dev Patel');
      await expect(tile(page, 'Dues')).toHaveText('₹1,000DuesStill to pay. Booked, not started: ₹1,500');
      await expect(main(page)).toContainText('₹1,500 booked, not started'); // the plan's own card
      await pic('8-dev');
      const sale = await openSale(page);
      await sale.getByLabel('Received now').fill('1500');
      await expect(sale.getByTestId('sale-this-plan')).toHaveText('This plan is paid in full');
      await expect(sale.getByTestId('sale-other-due')).toHaveText('Still due on Quarterly₹1,000'); // R-1203: the one old plan by its name
      await expect(sale.getByTestId('sale-other-due')).toContainText('₹1,000');
      await expect(sale.getByTestId('sale-other-booked')).toContainText('Booked, not started');
      await expect(sale.getByTestId('sale-other-booked')).toContainText('₹1,500');
      await see(sale.getByTestId('sale-other-booked'));
      await pic('9-renew-dev', false);
      await sellTo(sale, 'check');
      await expect(sale.getByTestId('r978-check-other-due')).toContainText('Still due on Quarterly');
      await expect(sale.getByTestId('r978-check-other-due')).toContainText('₹1,000');
      await expect(sale.getByTestId('r978-check-other-booked')).toContainText('₹1,500');
      await pic('10-renew-dev-check', false);
      await leaveSale(sale);

      // Renew of Meena: part paid, then paid in full. Never "Nothing due".
      await memberPage(page, meena, 'Meena Joshi');
      await expect(tile(page, 'Dues')).toHaveText('₹1,000DuesStill to pay');
      await openSale(page);
      await sale.getByLabel('Received now').fill('500');
      await expect(sale.getByTestId('sale-this-plan')).toContainText('Still due on this plan');
      await expect(sale.getByTestId('sale-this-plan')).toContainText('₹1,000');
      // R-1203: her old plan has the name of the new one, so its first day stands with it.
      await expect(sale.getByTestId('sale-other-due')).toHaveText('Still due on Monthly (from 1 Dec 2026)₹1,000');
      await see(sale.getByTestId('sale-other-due'));
      await pic('11-renew-meena-part', false);
      await sale.getByLabel('Received now').fill('1500');
      await expect(sale.getByTestId('sale-this-plan')).toHaveText('This plan is paid in full');
      await expect(sale.getByTestId('sale-other-due')).toContainText('₹1,000');
      await expect(sale).toContainText(HINT);
      await expect(sale).not.toContainText('Nothing due');
      await expect(sale.getByTestId('sale-other-booked')).toHaveCount(0);
      await see(sale.getByTestId('sale-other-due'));
      await pic('12-renew-meena-full', false);
      await sellTo(sale, 'check');
      await expect(sale.getByTestId('r978-check-other-due')).toContainText('₹1,000');
      await expect(sale.getByTestId('r978-check-other-booked')).toHaveCount(0);
      await pic('13-renew-meena-check', false);
      await leaveSale(sale);
      expect(server.rows('membership')).toHaveLength(7); // the forms were looked at, not saved
    });
  }
}

for (const size of [{ name: 'phone', box: PHONE, theme: 'light' }, { name: 'computer', box: COMPUTER, theme: 'dark' }]) {
  test(`R-1186 ${size.name}: a receipt asks for no booked money; a payment on Dues names its receipt, online and offline`, async ({ page }) => {
    test.setTimeout(240_000);
    const { server } = await gym(page, size.box, size.theme);
    await openTodayRow(page, 'numbers');
    await see(tile(page, 'Fees due'), { timeout: 15_000 });

    // Dev's receipt: ₹1,000 is left on this plan. His ₹1,500 is for a plan that has not started.
    await memberPage(page, 'dev', 'Dev Patel');
    await page.getByRole('link', { name: /2026-27\/0004/ }).first().click();
    const send = page.getByRole('link', { name: 'Send on WhatsApp' });
    await see(send, { timeout: 15_000 });
    const text = new URL(await send.getAttribute('href')).searchParams.get('text') ?? '';
    expect(text).toContain('₹1,000 is still due on this plan.');
    expect(text).not.toContain('Other dues');
    expect(text).not.toContain('1,500');
    expect(text).not.toContain('2,500');
    await shot(page, `${size.name}-14-receipt-dev`);

    // Meena pays on the Dues page.
    await go(page, '/money/dues');
    await see(tile(page, 'Total due'), { timeout: 15_000 });
    await dueRow(page, 'Meena Joshi').getByRole('button', { name: 'Collect', exact: true }).click();
    const collect = sheet(page, 'Collect payment');
    await collect.getByLabel('Amount received').fill('1000');
    await collect.getByRole('button', { name: 'Save payment' }).click();
    await expect(collect).toBeHidden({ timeout: 15_000 });
    const saved = () => server.rows('payment').filter((p) => p.amountP === 100_000);
    await expect.poll(() => saved().length, { timeout: 15_000 }).toBe(1);
    await see(page.getByText(`Payment saved. Receipt ${saved()[0].receiptNo}.`));
    await expect(tile(page, 'Total due')).toContainText('1 member. Booked, not started: ₹3,000');
    await shot(page, `${size.name}-15-dues-payment-online`);

    // Dev pays with no internet: the plan that has started comes first in the form.
    server.disconnect();
    await wait(page, 16_000); // the panel's own look every 15 seconds finds no internet
    await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 15_000 });
    await dueRow(page, 'Dev Patel').getByRole('button', { name: 'Collect', exact: true }).click();
    await collect.getByLabel('Amount received').fill('1000');
    await collect.getByRole('button', { name: 'Save payment' }).click();
    await expect(collect).toBeHidden({ timeout: 15_000 });
    await see(page.getByText('Payment saved on this device. Receipt 2026-27/D1-0001. It goes online when the internet is back.'));
    await expect(tile(page, 'Total due')).toContainText('₹0');
    await expect(tile(page, 'Total due')).toContainText('0 members. Booked, not started: ₹3,000');
    await shot(page, `${size.name}-16-dues-payment-offline`);
    server.reconnect();
    await wait(page, 16_000);
    await expect.poll(() => saved().map((p) => p.membershipId).includes('dev-plan-1'), { timeout: 20_000 }).toBe(true);

    // Only booked money is left.
    await go(page, '/');
    const dues = await openTodayRow(page, 'dues');
    await expect(dues).toContainText('Nothing to collect now', { timeout: 15_000 });
    await expect(main(page)).not.toContainText('Everyone has paid');
    await openTodayRow(page, 'numbers');
    await expect(tile(page, 'Fees due')).toContainText('0 members. Booked, not started: ₹3,000');
    await see(dues);
    await shot(page, `${size.name}-17-today-only-booked`);
  });

  test(`R-1186 ${size.name}: no empty "Pay online" box, and "Send to their app" promises only what is true`, async ({ page, browser }) => {
    test.setTimeout(240_000);
    const asked = [];
    // A pretend /api/pay: it is on, and the gym has no payment company.
    await page.route('**/api/pay/**', async (route) => {
      const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
      const body = route.request().postDataJSON() ?? {};
      const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
      const view = (b) => ({
        id: 'pr_0123456789abcdef0123', kind: 'fee', memberId: b.memberId, ref: b.ref, amountP: b.amountP, label: b.label, note: b.note, upiId: b.upiId, payee: b.payee,
        provider: null, providerName: null, testMode: false, url: null, failed: false, late: false, status: 'open', paidP: 0, method: null, paymentId: null, paidAt: null,
        recorded: false, receiptNo: null, createdAt: WEDNESDAY.toISOString(), expiresAt: null,
      });
      if (path === 'desk') return json({ connectOn: false, testMode: false, canManage: true, providers: [] });
      if (path === 'request') {
        asked.push(body);
        return json({ request: view(body) });
      }
      if (path === 'check') return json({ request: view(asked.at(-1) ?? {}) });
      if (path === 'settle') return json({ paidOnline: null });
      if (path === 'paid') return json({ paid: [], shopPaid: [] });
      return json({ on: false, why: 'NOT_READY' });
    });
    const { server, meena } = await gym(page, PHONE, size.theme);
    await addDeskPerson(page);
    await page.setViewportSize(size.box);
    await freshToday(page);
    await openTodayRow(page, 'numbers');
    await see(tile(page, 'Fees due'), { timeout: 15_000 });

    // No UPI ID: the owner reads how to add it, staff see no box at all.
    await memberPage(page, meena, 'Meena Joshi');
    let collect = await openCollect(page);
    await expect(collect).toContainText('Add your gym’s UPI ID in Settings to show a UPI QR here.');
    await expect(collect.getByRole('button', { name: 'Open payments' })).toHaveCount(1);
    await shot(page, `${size.name}-18-collect-owner-no-upi`, false);
    await leaveCollect(collect);
    const desk = await secondPhone(browser, server, WEDNESDAY);
    await signIn(desk, DESK.phone, SIGN_IN_CODE);
    await expect(main(desk).getByText('Fees due', { exact: true })).toHaveCount(0); // no totals for the front desk
    await memberPage(desk, meena, 'Meena Joshi');
    const deskCollect = await openCollect(desk);
    await expect(deskCollect.getByText('Pay online', { exact: true })).toHaveCount(0);
    await shot(desk, `${size.name}-19-collect-staff-no-upi`, false);
    await leaveCollect(deskCollect);
    const deskSale = await openSale(desk);
    await deskSale.getByLabel('Received now').fill('1500');
    await expect(deskSale.getByTestId('sale-other-due')).toContainText('₹1,000');
    await expect(deskSale.getByText('Pay online', { exact: true })).toHaveCount(0);
    await sellTo(deskSale, 'check');
    await leaveSale(deskSale);

    // The owner saves a UPI ID: staff see the box with the QR button.
    await go(page, '/settings');
    await see(page.getByLabel('Gym UPI ID (optional)'), { timeout: 15_000 });
    await page.getByLabel('Gym UPI ID (optional)').fill('shaktigym@okhdfc');
    await page.getByRole('button', { name: 'Save details' }).click();
    await see(page.getByText('Saved.'));
    await freshToday(desk);
    await memberPage(desk, meena, 'Meena Joshi');
    await see((await openCollect(desk)).getByRole('button', { name: 'Show UPI QR for ₹1,000' }), { timeout: 15_000 });

    // No: Dev is not in the app list. The button is grey, the line says what to do, and nothing goes out.
    server.appMembers = [{ member_id: 'app-meena', name: 'Meenakshi J', phone: '+919829011001', roster_id: meena, joined_at: WEDNESDAY.toISOString(), last_seen: WEDNESDAY.toISOString(), orders: 0, spent_p: 0 }];
    await memberPage(page, 'dev', 'Dev Patel');
    collect = await openCollect(page);
    await expect(collect.getByTestId('send-to-app-why')).toHaveText('This cannot reach Dev in the MettleUp app. Show the UPI QR, or take the payment here.', { timeout: 15_000 });
    await expect(collect.getByTestId('send-to-app')).toBeDisabled();
    await see(collect.getByTestId('send-to-app-why'));
    await shot(page, `${size.name}-20-send-to-app-no`, false);
    expect(asked).toEqual([]);
    await leaveCollect(collect);

    // Not sure: the app list cannot be read. The desk is not stopped, and the words say "If".
    server.offline.add('owner_app_members');
    collect = await openCollect(page);
    // R-1314: an amount that was typed and went to the app is not "lost": the form closes with no question (leaveCollect).
    await collect.getByLabel('Amount received').fill('800');
    await collect.getByTestId('send-to-app').click();
    await expect(collect.getByTestId('send-to-app-sent')).toHaveText('Sent. If Dev has the MettleUp app, they see it under My membership. Tap Save payment when the money shows.', { timeout: 15_000 });
    expect(asked.map((b) => [b.memberId, b.amountP])).toEqual([['dev', 80_000]]);
    await shot(page, `${size.name}-21-send-to-app-not-sure`, false);
    await leaveCollect(collect);
    server.offline.delete('owner_app_members');

    // Yes: her proven number is in the app, also with another first name.
    await memberPage(page, meena, 'Meena Joshi');
    await settle(page);
    const reads = server.calls.filter((c) => c === 'owner_app_members').length;
    collect = await openCollect(page);
    await expect.poll(() => server.calls.filter((c) => c === 'owner_app_members').length, { timeout: 15_000 }).toBeGreaterThan(reads);
    await settle(page); // the list that was asked for is on the screen
    await collect.getByTestId('send-to-app').click();
    await expect(collect.getByTestId('send-to-app-sent')).toHaveText('Sent. They see it under My membership in the MettleUp app. Tap Save payment when the money shows.', { timeout: 15_000 });
    expect(asked.map((b) => b.memberId)).toEqual(['dev', meena]);
    await expect(collect.getByLabel('Paid by').locator('option:checked')).toHaveText('UPI'); // not cash: they pay this by UPI
    await shot(page, `${size.name}-22-send-to-app-yes`, false);
    await leaveCollect(collect);

    // The same screens in Hinglish.
    await page.evaluate(() => localStorage.setItem('forgeai.lang.v1', 'hinglish'));
    await freshToday(page);
    await see(tile(page, 'Baaki fees'), { timeout: 15_000 });
    await expect(tile(page, 'Baaki fees')).toContainText('2 members. Book hua, shuru nahi hua: ₹3,000');
    await expect(main(page)).toContainText('Agle 7 din mein 1 plan khatam ho raha hai');
    await expectFitsPhone(page, 'on Today, Hinglish');
    await shot(page, `${size.name}-23-hinglish-today`);
    await memberPage(page, 'dev', 'Dev Patel');
    collect = await openCollect(page);
    await expect(collect.getByTestId('send-to-app-why')).toHaveText('Yeh Dev tak MettleUp app mein nahi pahunch sakta. UPI QR dikhayein, ya payment yahin lein.', { timeout: 15_000 });
    await shot(page, `${size.name}-24-hinglish-send-to-app`, false);
    await leaveCollect(collect);
    const sale = await openSale(page);
    await sale.getByTestId('sale-full').click();
    await expect(sale.getByTestId('sale-this-plan')).toHaveText('Is plan ka poora pay ho gaya');
    await expect(sale.getByTestId('sale-other-due')).toContainText('Quarterly par abhi baaki');
    await expect(sale.getByTestId('sale-other-booked')).toContainText('Book hua, shuru nahi hua');
    await see(sale.getByTestId('sale-other-booked'));
    await shot(page, `${size.name}-25-hinglish-renew`, false);
  });

  test(`R-1186 ${size.name}: a plan that ends in exactly 7 days counts on Today, in the Monday summary and on All branches`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.addInitScript((t) => localStorage.setItem('forgeai.theme.v1', t), size.theme);
    await page.setViewportSize(PHONE);
    const net = new BranchNetwork();
    await net.attach(page.context());
    await fixClock(page, MONDAY);
    await page.goto('./');
    await startOnlineGym(page);
    const first = await firstMember(page, net.first);
    await open(page, 'Settings');
    await main(page).getByRole('button', { name: 'Add a branch' }).tap();
    const add = sheet(page, 'Add a branch');
    await add.getByLabel('Branch name').fill('Shakti Gym, Vaishali');
    await add.getByRole('button', { name: 'Add branch' }).tap();
    await expect(add).toBeHidden();
    // Kabir ends on Mon, 28 Dec (7 days). Lata ends on Tue, 29 Dec (8 days). Arjun has a booked plan only.
    put(net.first, 'membership', first.plan.id, { ...first.plan, dueOn: null });
    const paid = { startsOn: '2026-11-29', paidP: 150_000 };
    person(net.first, first, 'kabir', 'Kabir Singh', '+919829011005', [{ ...paid, endsOn: '2026-12-28', receiptNo: '2026-27/0002' }]);
    person(net.first, first, 'lata', 'Lata Rao', '+919829011006', [{ ...paid, endsOn: '2026-12-29', receiptNo: '2026-27/0003' }]);
    person(net.first, first, 'arjun', 'Arjun Mehta', '+919829011002', [{ startsOn: '2027-01-01', endsOn: '2027-01-31' }]);
    await page.setViewportSize(size.box);
    await freshToday(page);

    await openTodayRow(page, 'numbers');
    await see(tile(page, 'Fees due'), { timeout: 15_000 });
    await openTodayRow(page, 'renew');
    await expect(main(page)).toContainText('1 plan ends in the next 7 days');
    await expect(tile(page, 'Fees due')).toContainText('1 member. Booked, not started: ₹1,500');
    await shot(page, `${size.name}-26-monday-today`);
    // WhatsApp is never opened from a test: window.open is caught and kept.
    await page.evaluate(() => {
      window.__opened = [];
      window.open = (u) => {
        window.__opened.push(String(u));
        return null;
      };
    });
    await openTodayRow(page, 'trends');
    await card(page, 'Last week at your gym').getByRole('button', { name: 'Share on WhatsApp' }).click();
    const [url] = await page.evaluate(() => window.__opened);
    const text = decodeURIComponent(url.split('?text=')[1]);
    expect(text).toContain('Plans ending in the next 7 days: 1');
    expect(text).toContain('Fees still due today: ₹1,000 from 1 member');

    await go(page, '/branches');
    await see(tile(page, 'Plans ending in 7 days'), { timeout: 15_000 });
    await expect(main(page)).toContainText('2 branches');
    await expect(tile(page, 'Plans ending in 7 days')).toHaveText(/^1Plans/);
    await expect(tile(page, 'Fees due')).toContainText('₹1,000');
    await expect(tile(page, 'Fees due')).toContainText('1 person owes');
    await expect(main(page)).toContainText('1 ending in 7 days');
    await expect(main(page)).toContainText('Ends in 7 days');
    await expect(main(page)).toContainText('Kabir Singh');
    await expect(main(page)).not.toContainText('Lata Rao');
    await expectFitsPhone(page, 'on All branches');
    await shot(page, `${size.name}-27-all-branches`);
  });
}
