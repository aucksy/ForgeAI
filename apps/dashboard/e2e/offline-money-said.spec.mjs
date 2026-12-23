// R-1183 (openspec offline-money-said): money taken with no internet and then refused by the server is said where the
// desk asks for money. Every tap is on the real screen, against the fake gym server (support.mjs) with a refusal added:
//  1. The front desk takes Rs 2,000 with no internet; the server refuses it as too old. The line stands on the member's
//     page, in Dues, in "Collect payment" and in the sell sheet; the short line (no amount) in Today, the member list,
//     the fee messages and the bell. Sign out works; the owner signs in on the same device and reads the owner's words,
//     also in "Money owed"; "Try sending again" works and every line goes (phone and computer, light and dark).
//  2. A renewal sold with no internet and nothing paid, refused: "Renew" says it.
//  3. A refused new member with a plan and Rs 2,000: in no total, sign out works, "Keep it" keeps, "Yes, remove it"
//     takes all of it, and nothing of it is ever sent.
//  4. "Clear offline copy" names the money that was never saved.
// Pictures go to e2e/.results/uat/r1183-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import {
  DESK,
  NOW,
  OWNER,
  Refusal,
  SIGN_IN_CODE,
  TODAY,
  addDeskPerson,
  addMember,
  addPlan,
  expectFitsPhone,
  installAlertInbox,
  openApp,
  openSettings,
  secondPhone,
  see,
  sell,
  sellSave,
  sellTo,
  sheet,
  signIn,
  startOnlineGym,
  themeByEvents,
  typeSignIn,
  wait,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1280, height: 900 };
const LINE = '₹2,000 was taken on 17 Oct 2026 on this device, but it is not saved. Do not take it or type it in again.';
const PLAN_LINE = 'A plan was sold on 17 Oct 2026 on this device, but it is not saved. Do not sell it again.';
const STAFF_END = ' Ask the owner.';
const OWNER_END = ' The bar at the top of the page shows why.';
const SHORT = 'A payment or plan of this member is not saved. Open their page first.';

async function shot(page, name, fullPage = true) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/r1183-${name}.png`, fullPage, animations: 'disabled' });
}

/** The server refuses what `why` names (a code), as crm_push does; `null` takes it. Returns every refused record. */
function refusals(server) {
  const state = { why: () => null, refused: [] };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'crm_push') {
      const code = state.why(args.p_records);
      if (code) {
        state.refused.push(...args.p_records);
        throw new Refusal(code);
      }
    }
    return base(fn, args);
  };
  return state;
}
const offlinePayment = (records) => records.some((r) => r.k === 'payment' && r.d?.offline === true && !r.d?.voided);

const line = (scope) => scope.getByTestId('held-money-line');
const mark = (scope) => scope.getByTestId('held-money-mark');
const bar = (page) => page.getByRole('status').filter({ hasText: 'Not sent:' });

/** Another page of the panel, with no reload (what waits on the device stays as it is). */
async function go(page, path) {
  await page.evaluate((p) => {
    window.location.hash = p;
  }, path);
}

async function goOffline(page, server) {
  server.disconnect();
  await wait(page, 16_000); // the panel's own look every 15 seconds finds no internet
  await expect(page.getByRole('status').filter({ hasText: 'Offline: ' })).toBeVisible({ timeout: 15_000 }); // in-view
}
async function goOnline(page, server) {
  server.reconnect();
  await wait(page, 16_000);
}

/** The first look at a money sheet gives this device its receipt series; it must be on the server before the internet goes. */
const hasSeries = (server, no) => expect.poll(() => server.records.has(`enquiry:deskseries-${no}`), { timeout: 20_000 }).toBe(true);

/** An online gym with one plan (Monthly, Rs 5,000) and Asha, who paid Rs 1,000 and came in today. Ends on her page. */
async function gym(page, { sold = '1000' } = {}) {
  await page.setViewportSize(PHONE);
  const server = await openApp(page);
  const box = installAlertInbox(server);
  box.on = true;
  server.pinServer = true;
  const no = refusals(server);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '5000', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11001' });
  await sell(page, { received: sold });
  await hasSeries(server, 1);
  return { server, box, no, asha: server.rows('member').find((m) => m.fullName === 'Asha Verma').id };
}

async function signOutHere(page) {
  await go(page, '/settings/people');
  await page.getByRole('button', { name: 'Sign out of this device' }).click();
  const s = sheet(page, 'Sign out of this device?');
  await expect(s).toContainText('could not be sent (see the top of the page).');
  await expect(s.getByRole('button', { name: 'Sign out' })).toBeEnabled(); // still-open: a sheet opened just now
  return s;
}

/** Each place that asks for money, for one role. `end`: the last sentence of the full line. */
async function lookEverywhere(page, asha, end, name) {
  await go(page, `/members/${asha}`);
  await see(line(page.getByRole('main')), { timeout: 15_000 });
  await expect(line(page.getByRole('main'))).toHaveText(LINE + end);
  await expect(page.getByRole('main')).toContainText('₹4,000'); // still owed: the refused money is in no total
  await shot(page, `${name}-member-page`);

  await page.getByRole('button', { name: /^(Sell membership|Renew)$/ }).first().click();
  const sale = page.getByRole('dialog', { name: /^(Sell|Renew) membership$/ });
  await expect(line(sale)).toHaveText(LINE + end);
  await shot(page, `${name}-sell-sheet`, false);
  await sale.getByTestId('sell-cancel').click();
  await expect(sale).toBeHidden();

  await go(page, '/money/dues');
  await see(line(page.getByRole('main')), { timeout: 15_000 });
  await expect(line(page.getByRole('main'))).toHaveText(LINE + end);
  await shot(page, `${name}-dues`);
  await page.getByRole('main').getByRole('button', { name: 'Collect', exact: true }).click();
  const collect = sheet(page, 'Collect payment');
  await expect(line(collect)).toHaveText(LINE + end);
  await shot(page, `${name}-collect`, false);
  await collect.getByRole('button', { name: 'Cancel' }).click();
  await expect(collect).toBeHidden();

  // Today: the fee rows, and "Came in today with an ended plan or fees due".
  await go(page, '/');
  await expect(mark(page.getByRole('main'))).toHaveText([SHORT, SHORT], { timeout: 15_000 });
  await shot(page, `${name}-today`);

  // The member list, and the fee messages one by one (the sheet covers the list).
  await go(page, '/members');
  await expect(mark(page.getByRole('main'))).toHaveText([SHORT], { timeout: 15_000 });
  await page.getByRole('main').getByRole('button', { name: /^Has dues/ }).click();
  await shot(page, `${name}-members`);
  await page.getByRole('button', { name: 'WhatsApp all 1, one by one' }).click();
  const queue = page.getByRole('dialog').filter({ hasText: '1 of 1: Asha Verma' });
  await expect(mark(queue)).toHaveText(SHORT);
  await shot(page, `${name}-fee-messages`, false);
  await queue.getByRole('button', { name: 'Done' }).click();
  await expect(queue).toBeHidden();

  // The bell: never an amount.
  await page.getByRole('button', { name: /^Notifications/ }).click();
  const card = page.getByTestId('fee-due-card');
  await see(card, { timeout: 15_000 });
  await expect(mark(card)).toHaveText(SHORT);
  await expect(card).not.toContainText('₹');
  await shot(page, `${name}-bell`, false);
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
}

for (const size of [{ name: 'phone', box: PHONE }, { name: 'computer', box: COMPUTER }]) {
  for (const theme of ['light', 'dark']) {
    test(`R-1183 ${size.name} ${theme}: a refused payment is said wherever the desk asks for money, for staff and owner`, async ({ page, browser }) => {
      test.setTimeout(300_000);
      const { server, box, no, asha } = await gym(page);
      await page.getByRole('button', { name: 'Check in', exact: true }).tap();
      await expect(page.getByRole('button', { name: 'Checked in today' })).toBeVisible({ timeout: 15_000 }); // in-view
      await addDeskPerson(page);
      // Her pay-by day is today, so the bell lists her.
      const plan = [...server.records.values()].find((r) => r.k === 'membership');
      server.version += 1;
      server.records.set(`membership:${plan.id}`, { ...plan, ver: server.version, d: { ...plan.d, dueOn: TODAY } });
      box.list.push({ id: 'fd1', kind: 'fee_due', line: '1 member has a fee due today.', route: '/money/dues', at: NOW.getTime() - 30 * 60_000, urgent: true });

      // The front desk, on its own device.
      const desk = await secondPhone(browser, server);
      await signIn(desk, DESK.phone, SIGN_IN_CODE);
      const pin = sheet(desk, 'Set your own PIN');
      await see(pin, { timeout: 15_000 });
      await pin.getByRole('button', { name: 'Not now' }).tap();
      await expect(pin).toBeHidden();
      await go(desk, `/members/${asha}`);
      const collect = sheet(desk, 'Collect payment');
      await desk.getByRole('button', { name: 'Collect payment' }).tap();
      await expect(collect).toContainText('due in total');
      await expect(line(collect)).toHaveCount(0); // nothing was refused yet
      await hasSeries(server, 2);
      await collect.getByRole('button', { name: 'Cancel' }).tap();

      await goOffline(desk, server);
      await desk.getByRole('button', { name: 'Collect payment' }).tap();
      await collect.getByLabel('Amount received').fill('2000');
      await collect.getByRole('button', { name: 'Save payment' }).tap();
      await expect(collect).toBeHidden({ timeout: 15_000 });
      await see(desk.getByText('Waiting to send').first());
      await expect(line(desk)).toHaveCount(0); // it waits, it is not refused: as before
      await expect(desk.getByRole('main')).toContainText('₹2,000');

      // The internet is back; the server refuses it. The open page follows with no reload.
      no.why = (records) => (offlinePayment(records) ? 'TOO_OLD' : null);
      await goOnline(desk, server);
      await expect(bar(desk)).toContainText('Not sent: the payment is more than 31 days old', { timeout: 15_000 });
      await expect(line(desk.getByRole('main'))).toHaveText(LINE + STAFF_END, { timeout: 5_000 });
      await expect(desk.getByText('Waiting to send')).toHaveCount(0);
      await expectFitsPhone(desk, 'on a member with refused money');

      await desk.setViewportSize(size.box);
      await themeByEvents(desk, theme);
      await lookEverywhere(desk, asha, STAFF_END, `${size.name}-${theme}-staff`);

      // Sign out works, and the owner signs in on the same device: his words.
      await desk.setViewportSize(PHONE);
      await (await signOutHere(desk)).getByRole('button', { name: 'Sign out' }).click();
      await typeSignIn(desk, OWNER.phone, OWNER.pin);
      await expect(bar(desk)).toBeVisible({ timeout: 20_000 }); // in-view
      await desk.setViewportSize(size.box);
      await themeByEvents(desk, theme);
      await lookEverywhere(desk, asha, OWNER_END, `${size.name}-${theme}-owner`);
      await go(desk, '/numbers/owed');
      await expect(mark(desk.getByRole('main'))).toHaveText([SHORT], { timeout: 15_000 });
      await shot(desk, `${size.name}-${theme}-owner-money-owed`);
      expect(server.rows('payment').filter((p) => p.amountP === 200_000)).toEqual([]);

      // The server takes it now: saved once, and every line goes.
      no.why = () => null;
      await go(desk, `/members/${asha}`);
      await see(line(desk.getByRole('main')), { timeout: 15_000 });
      await desk.getByRole('button', { name: 'Try sending again' }).click();
      await expect(line(desk)).toHaveCount(0, { timeout: 15_000 });
      await expect(desk.getByRole('main')).toContainText('₹2,000');
      expect(server.rows('payment').filter((p) => p.amountP === 200_000)).toHaveLength(1);
      await go(desk, '/members');
      await see(desk.getByRole('main').getByText('Asha Verma'));
      await expect(mark(desk)).toHaveCount(0);
    });
  }
}

test('R-1183 a renewal sold with no internet and refused: "Renew" says that it is not saved', async ({ page }) => {
  test.setTimeout(180_000);
  const { server, no } = await gym(page, { sold: '5000' });
  await goOffline(page, server);
  await page.getByRole('button', { name: /^(Sell membership|Renew)$/ }).first().tap();
  const sale = page.getByRole('dialog', { name: /^(Sell|Renew) membership$/ });
  await expect(line(sale)).toHaveCount(0);
  await sellTo(sale, 'payment');
  await sale.getByLabel('Received now').fill('0');
  await sellSave(sale);
  await expect(sale).toBeHidden({ timeout: 15_000 });

  no.why = (records) => (records.some((r) => r.k === 'membership') ? 'INVALID' : null);
  await goOnline(page, server);
  await expect(line(page.getByRole('main'))).toHaveText(PLAN_LINE + OWNER_END, { timeout: 15_000 });
  await expect(page.getByRole('main')).toContainText('Fully paid'); // nothing is due, and the line still stands
  await shot(page, 'phone-plan-refused-member-page');
  await page.getByRole('button', { name: /^(Sell membership|Renew)$/ }).first().tap();
  await expect(line(sale)).toHaveText(PLAN_LINE + OWNER_END);
  await shot(page, 'phone-plan-refused-renew', false);
  expect(server.rows('membership')).toHaveLength(1);
});

test('R-1183 a refused new member with money: in no total, sign out works, and a removal takes all of it', async ({ page }) => {
  test.setTimeout(240_000);
  const { server, no } = await gym(page, { sold: '5000' });
  await goOffline(page, server);
  await addMember(page, { name: 'Ravi Kumar', phone: '98290 22222' });
  await page.getByRole('button', { name: /^(Sell membership|Renew)$/ }).first().tap();
  const sale = page.getByRole('dialog', { name: /^(Sell|Renew) membership$/ });
  await sellTo(sale, 'payment');
  await sale.getByLabel('Received now').fill('2000');
  await sellSave(sale);
  await expect(sale).toBeHidden({ timeout: 15_000 });
  await go(page, '/');
  await see(page.getByText('₹2,000 in 1 payment taken on this device is waiting to send.'));

  no.why = (records) => (records.some((r) => r.k === 'member') ? 'INVALID' : null);
  await goOnline(page, server);
  const b = bar(page);
  await expect(b).toContainText('Ravi Kumar:', { timeout: 15_000 });
  await expect(b).toContainText('₹2,000 taken on 17 Oct 2026 waits with this member and is not saved.');
  await expect(b).not.toContainText('Sending');
  await expect(page.getByText('is waiting to send.')).toHaveCount(0);
  await shot(page, 'phone-new-member-refused-today');

  // Nothing holds up "Sign out".
  await (await signOutHere(page)).getByRole('button', { name: 'Cancel' }).tap();

  await b.getByRole('button', { name: 'Remove from this device' }).tap();
  await expect(page.getByTestId('held-remove-question')).toHaveText(
    'Remove Ravi Kumar from this device for good? Their plan and ₹2,000 taken on 17 Oct 2026 will be gone too. They were never saved.',
  );
  await shot(page, 'phone-new-member-remove-question', false);
  await b.getByRole('button', { name: 'Keep it' }).tap();
  await b.getByRole('button', { name: 'See what is waiting' }).tap();
  await expect(b.getByRole('listitem')).toHaveCount(2); // nothing was removed
  await expect(b.getByRole('listitem').filter({ hasText: 'Not sent: ask the owner' })).toHaveCount(2);
  await b.getByRole('button', { name: 'Remove from this device' }).tap();
  await b.getByRole('button', { name: 'Yes, remove it' }).tap();
  await expect(b).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByText('All sent.')).toHaveCount(0); // it was removed, not sent

  // The server would take everything now: nothing of Ravi is ever sent.
  no.why = () => null;
  const from = server.pushes.length;
  await wait(page, 16_000);
  await wait(page, 16_000);
  expect(server.pushes.slice(from).flat().filter((r) => !String(r.id).startsWith('deskseries-'))).toEqual([]);
  expect(server.rows('member').map((m) => m.fullName)).toEqual(['Asha Verma']);
  expect(server.rows('membership')).toHaveLength(1);
});

test('R-1183 "Clear offline copy" names the money that was never saved', async ({ page }) => {
  test.setTimeout(180_000);
  const { server, no } = await gym(page);
  await goOffline(page, server);
  await page.getByRole('button', { name: 'Collect payment' }).tap();
  const collect = sheet(page, 'Collect payment');
  await collect.getByLabel('Amount received').fill('2000');
  await collect.getByRole('button', { name: 'Save payment' }).tap();
  await expect(collect).toBeHidden({ timeout: 15_000 });
  no.why = (records) => (offlinePayment(records) ? 'TOO_OLD' : null);
  await goOnline(page, server);
  await expect(bar(page)).toContainText('Asha Verma:', { timeout: 15_000 });

  await openSettings(page, 'Sign-in & data');
  await page.getByRole('button', { name: 'Clear offline copy' }).tap();
  const ask = page.getByRole('group', { name: 'Clear offline copy?' });
  await expect(ask).toContainText('₹2,000 in 1 payment was never saved. It will be gone too.');
  await see(ask);
  await shot(page, 'phone-clear-offline-copy', false);
  await ask.getByRole('button', { name: 'Keep it' }).tap();
  await expect(bar(page)).toContainText('Asha Verma:'); // still here
});
