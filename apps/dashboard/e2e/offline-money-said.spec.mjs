// R-1183 (openspec offline-money-said): money taken with no internet and then refused by the server is said where the
// desk asks for money. Every tap is on the real screen, against the fake gym server (support.mjs) with a refusal added:
//  1. The front desk takes Rs 2,000 with no internet, dated 31 days back; a day later the server refuses it as too old.
//     The line stands on the member's page, in Dues, in "Collect payment" and in the sell sheet; the short line (no
//     amount) in Today, the member list, "Plans ending", the fee messages and the bell. Sign out works; the owner signs
//     in on the same device, the payment is accepted, and every line goes (phone and computer, light and dark).
//  1b. The owner's own payment whose receipt number is taken already: the owner's words, also in "Money owed".
//  2. A plan the front desk sold with no internet and nothing paid, refused: "Renew" says it.
//  3. A refused new member with a plan and Rs 2,000: in no total, sign out works, "Keep it" keeps, "Yes, remove it"
//     takes all of it, and nothing of it is ever sent.
//     The same mobile typed in "Add member" again: a warning.
//  4. "Clear offline copy" names the money that was never saved.
//  5. A renewal request on Today, and the assistant's payment and renewal cards: the line for her, none for another member.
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
  clockTo,
  expectFitsPhone,
  installAlertInbox,
  openApp,
  openRequests,
  openTodayRow,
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

const DAY = 86_400_000;
const daysBefore = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) - n * DAY).toISOString().slice(0, 10);

/**
 * The refusals of the real server, by its own rules (crm_push and _staff_write_ok; _receipt_ok in
 * supabase/migrations/0041_offline_desk_receipts.sql). `today`: the server's day; a test moves it with the clock.
 *  - TOO_OLD: the front desk only, a payment dated more than 31 days back;
 *  - OWNER_ONLY: the front desk only, a plan that starts more than 31 days back;
 *  - DUP_RECEIPT: anybody, a receipt number that another receipt has.
 * `why` adds one more for what the panel cannot make by hand (a new member's record over 20,000 bytes: INVALID).
 */
function refusals(server) {
  const state = { why: () => null, today: TODAY };
  const rule = (staff, r) => {
    if (r.x || server.records.has(`${r.k}:${r.id}`)) return null;
    const old = daysBefore(state.today, 31);
    if (r.k === 'membership' && staff && r.d.startsOn < old) return 'OWNER_ONLY';
    if (r.k === 'payment' && staff && r.d.paidOn < old) return 'TOO_OLD';
    if (r.k === 'payment' && server.rows('payment').some((p) => p.id !== r.d.id && p.receiptNo === r.d.receiptNo)) return 'DUP_RECEIPT';
    return null;
  };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'crm_push') {
      const staff = server.personById(server.sessions.get(args.p_key))?.role === 'staff';
      const code = state.why(args.p_records) ?? args.p_records.map((r) => rule(staff, r)).find(Boolean);
      if (code) throw new Refusal(code);
    }
    return base(fn, args);
  };
  return state;
}

/** 31 days before TODAY: the front desk may still date a payment or a plan so far back; one day later it is too old. */
const OLDEST = daysBefore(TODAY, 31);
const NEXT_DAY = '2026-10-18';

/** A change made on another device. */
function saveElsewhere(server, k, d) {
  server.version += 1;
  server.records.set(`${k}:${d.id}`, { k, id: d.id, d, x: false, ver: server.version });
}

/** Another (cancelled) receipt has the number that this device gives its first payment with no internet. */
function takeReceiptNumber(server) {
  const [first] = server.rows('payment');
  saveElsewhere(server, 'payment', { ...first, id: 'other-receipt', receiptNo: '2026-27/D1-0001', requestId: null, voided: true, voidReason: 'Typed twice' });
}

/** Her pay-by day is `day`, so the bell lists her, and her plan ends 2 days later, so "Talk to these members" does too. */
function planEndsSoon(server, box, day) {
  const [plan] = server.rows('membership');
  saveElsewhere(server, 'membership', { ...plan, dueOn: day, endsOn: daysBefore(day, -2) });
  box.list.push({ id: 'fd1', kind: 'fee_due', line: '1 member has a fee due today.', route: '/money/dues', at: Date.parse(`${day}T09:30:00+05:30`), urgent: true });
}

/** Renewal requests from the app (0044): the rows stand on Today. A test only reads them, it never answers one. */
function renewalRequests(server) {
  const rows = [];
  const base = server.answer.bind(server);
  server.answer = (fn, args) => (fn === 'owner_plan_requests' ? rows.map((r) => ({ ...r })) : base(fn, args));
  return {
    add(id, memberName) {
      const m = server.rows('member').find((x) => x.fullName === memberName);
      const [plan] = server.rows('plan');
      rows.push({
        id, kind: 'renew', from: null, to: null, planId: plan.id, planName: plan.name, status: 'pending', createdAt: NOW.getTime() - 3_600_000,
        decidedAt: null, rosterId: m.id, memberName, decidedBy: null, membershipId: null, startsOn: null, endsOn: null,
      });
    },
  };
}

/**
 * The AI Assistant on the pretend server (0071), and its answers: "<first name> paid 500" makes a payment card,
 * "Renew <first name>" a renewal card. Nothing reaches a real AI. `spent`: each time a card was confirmed.
 */
async function installAssistant(page, server) {
  const spent = [];
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_ai_wallet') {
      return {
        ok: true, balance: 84, free_left: 34, monthly_free: 100, plan: 'pro', billing: 'yearly', trial: false, month: '2026-10', low_at: 5,
        packs: [{ credits: 50, inr: 149 }], recent: [],
      };
    }
    if (fn === 'owner_ai_task_save') return { ok: true, id: args.p_id, status: 'drafted' };
    if (fn === 'owner_ai_tasks') return { ok: true, tasks: [] };
    if (fn === 'owner_ai_spend') {
      spent.push(args);
      throw new Refusal('NO_CREDITS');
    }
    return base(fn, args);
  };
  await page.route('**/api/assist', async (route) => {
    const text = String(route.request().postDataJSON().text ?? '');
    const pay = /^(\w+) paid 500/.exec(text);
    const renew = /^Renew (\w+)/.exec(text);
    const actions = pay
      ? [{ tool: 'record_payment', input: { member: pay[1], amount: 500, method: 'cash', note: '' } }]
      : renew
        ? [{ tool: 'renew', input: { member: renew[1], plan: '', months: 0, amount_paid: 0, method: 'none' } }]
        : [{ tool: 'cannot_do', input: { reason: 'I did not understand that.' } }];
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ actions, note: '', left: 40, masked: 0 }) });
  });
  return { spent };
}

/** Another screen size. The colour switch sits in a menu on a phone and in the top bar on a computer: wait for the right one. */
async function sizeTo(page, box) {
  await page.setViewportSize(box);
  await expect(page.getByRole('button', { name: 'Screen and language' })).toHaveCount(box === PHONE ? 1 : 0);
}

/** The front desk signs in on its own device and opens her page. */
async function deskAt(browser, server, asha) {
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone, SIGN_IN_CODE);
  const pin = sheet(desk, 'Set your own PIN');
  await see(pin, { timeout: 15_000 });
  await pin.getByRole('button', { name: 'Not now' }).tap();
  await expect(pin).toBeHidden();
  await go(desk, `/members/${asha}`);
  return desk;
}

/** Rs 2,000 in cash on her open page, with no internet. */
async function collect2000(page, receivedOn) {
  await page.getByRole('button', { name: 'Collect payment' }).tap();
  const collect = sheet(page, 'Collect payment');
  await collect.getByLabel('Amount received').fill('2000');
  if (receivedOn) await collect.getByLabel('Received on').fill(receivedOn);
  await collect.getByRole('button', { name: 'Save payment' }).tap();
  await expect(collect).toBeHidden({ timeout: 15_000 });
}

const line = (scope) => scope.getByTestId('held-money-line');
const mark = (scope) => scope.getByTestId('held-money-mark');
const bar = (page) => page.getByRole('status').filter({ hasText: 'Not sent:' });

/** No line and no mark is left on any page that had one. */
async function goneEverywhere(page, asha) {
  for (const path of [`/members/${asha}`, '/money/dues', '/', '/members', '/numbers/renewals']) {
    await go(page, path);
    await see(page.getByRole('main').getByText('Asha Verma').first(), { timeout: 15_000 });
    await expect(line(page)).toHaveCount(0);
    await expect(mark(page)).toHaveCount(0);
  }
  await expect(bar(page)).toHaveCount(0);
}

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
  // What they owe is not sure, so the full amount is never taken by a blank box, and nothing says "clears all dues".
  await expect(collect).toContainText('Type only the money that you take now.');
  await expect(collect).not.toContainText('This clears all dues');
  await collect.getByRole('button', { name: 'Save payment' }).click();
  await expect(collect).toContainText('Type the amount that you take now.');
  await shot(page, `${name}-collect`, false);
  await collect.getByRole('button', { name: 'Cancel' }).click();
  await expect(collect).toBeHidden();

  // Today: her lines "came in today" and "fees due today", and her place in the rows "Plans to renew" and "Fees to collect".
  await go(page, '/');
  await expect(mark(page.getByTestId('needs-you-came-in'))).toHaveText(SHORT, { timeout: 15_000 });
  await expect(mark(page.getByTestId('fees-due-today'))).toHaveText(SHORT);
  await openTodayRow(page, 'renew');
  await openTodayRow(page, 'dues');
  await expect(mark(page.getByRole('main'))).toHaveText([SHORT, SHORT, SHORT, SHORT], { timeout: 15_000 });
  await shot(page, `${name}-today`);
  await go(page, '/numbers/renewals');
  await expect(mark(page.getByRole('main'))).toHaveText([SHORT], { timeout: 15_000 });
  await shot(page, `${name}-plans-ending`);

  // The member list, and the fee messages one by one (the sheet covers the list).
  await go(page, '/members');
  await expect(mark(page.getByRole('main'))).toHaveText([SHORT], { timeout: 15_000 });
  await page.getByRole('main').getByRole('button', { name: /^Has dues/ }).click();
  await shot(page, `${name}-members`);
  await page.getByRole('button', { name: 'WhatsApp all 1, one by one' }).click();
  const queue = page.getByRole('dialog').filter({ hasText: '1 of 1' });
  await see(queue.getByText('Asha Verma', { exact: true }));
  await expect(mark(queue)).toHaveText(SHORT);
  // No fee message for money that they may have paid: only the way to their page.
  await expect(queue.getByTestId('held-open-page')).toHaveText('Open their page');
  await expect(queue.getByRole('link')).toHaveCount(0);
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
    test(`R-1183 ${size.name} ${theme}: a payment the front desk may not send is said everywhere; the owner opens the panel and it is saved`, async ({ page, browser }) => {
      test.setTimeout(300_000);
      const { server, box, no, asha } = await gym(page);
      await addDeskPerson(page);
      planEndsSoon(server, box, NEXT_DAY);
      const desk = await deskAt(browser, server, asha);
      const collect = sheet(desk, 'Collect payment');
      await desk.getByRole('button', { name: 'Collect payment' }).tap();
      await expect(collect).toContainText('due in total');
      await expect(line(collect)).toHaveCount(0); // nothing was refused yet
      await hasSeries(server, 2);
      await collect.getByRole('button', { name: 'Cancel' }).tap();

      await goOffline(desk, server);
      await collect2000(desk, OLDEST);
      await see(desk.getByText('Waiting to send').first());
      await expect(line(desk)).toHaveCount(0); // it waits, it is not refused: as before

      // The internet comes back the next day: now it is more than 31 days old. The open page follows with no reload.
      await clockTo(desk, `${NEXT_DAY}T10:00:00+05:30`);
      no.today = NEXT_DAY;
      await goOnline(desk, server);
      await expect(bar(desk)).toContainText('Not sent: the payment is more than 31 days old', { timeout: 15_000 });
      await expect(line(desk.getByRole('main'))).toHaveText(LINE + STAFF_END, { timeout: 5_000 });
      await expect(desk.getByText('Waiting to send')).toHaveCount(0);
      await expectFitsPhone(desk, 'on a member with refused money');
      await desk.getByRole('button', { name: 'Check in', exact: true }).tap();
      await expect(desk.getByRole('button', { name: 'Checked in today' })).toBeVisible({ timeout: 15_000 }); // in-view

      await sizeTo(desk, size.box);
      await themeByEvents(desk, theme);
      await lookEverywhere(desk, asha, STAFF_END, `${size.name}-${theme}-staff`);
      expect(server.rows('payment').filter((p) => p.amountP === 200_000)).toEqual([]);

      // Sign out works. The owner opens the panel on the same device: the server takes it from him, and every line goes.
      await sizeTo(desk, PHONE);
      await (await signOutHere(desk)).getByRole('button', { name: 'Sign out' }).click();
      await typeSignIn(desk, OWNER.phone, OWNER.pin);
      await expect.poll(() => server.rows('payment').filter((p) => p.amountP === 200_000).map((p) => p.paidOn), { timeout: 20_000 }).toEqual([OLDEST]);
      await sizeTo(desk, size.box);
      await themeByEvents(desk, theme);
      await goneEverywhere(desk, asha);
      await go(desk, `/members/${asha}`);
      await expect(desk.getByRole('main')).toContainText('₹2,000');
      await shot(desk, `${size.name}-${theme}-owner-saved`);
    });

    test(`R-1183 ${size.name} ${theme}: the owner's own payment that cannot be saved is said everywhere, until it is removed`, async ({ page }) => {
      test.setTimeout(300_000);
      const { server, box, asha } = await gym(page);
      await page.getByRole('button', { name: 'Check in', exact: true }).tap();
      await expect(page.getByRole('button', { name: 'Checked in today' })).toBeVisible({ timeout: 15_000 }); // in-view
      planEndsSoon(server, box, TODAY);
      await goOffline(page, server);
      await collect2000(page);
      takeReceiptNumber(server);
      await goOnline(page, server);
      await expect(bar(page)).toContainText('Another receipt already has the number 2026-27/D1-0001.', { timeout: 15_000 });
      await sizeTo(page, size.box);
      await themeByEvents(page, theme);
      await lookEverywhere(page, asha, OWNER_END, `${size.name}-${theme}-owner`);
      await go(page, '/numbers/owed');
      await expect(mark(page.getByRole('main'))).toHaveText([SHORT], { timeout: 15_000 });
      await shot(page, `${size.name}-${theme}-owner-money-owed`);

      await bar(page).getByRole('button', { name: 'Remove from this device' }).click();
      await bar(page).getByRole('button', { name: 'Yes, remove it' }).click();
      await expect(bar(page)).toHaveCount(0, { timeout: 15_000 });
      await goneEverywhere(page, asha);
      expect(server.rows('payment').filter((p) => p.amountP === 200_000)).toEqual([]);
    });
  }
}

test('R-1183 a plan the front desk may not send: "Renew" says that it is not saved', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const { server, no, asha } = await gym(page, { sold: '5000' });
  // Her plan ended the day before OLDEST, so a new plan may start on that day.
  const [ended] = server.rows('membership');
  saveElsewhere(server, 'membership', { ...ended, startsOn: daysBefore(OLDEST, 31), endsOn: daysBefore(OLDEST, 1) });
  await addDeskPerson(page);
  const desk = await deskAt(browser, server, asha);
  await see(desk.getByRole('button', { name: /^(Sell membership|Renew)$/ }).first(), { timeout: 15_000 });
  await goOffline(desk, server);
  await desk.getByRole('button', { name: /^(Sell membership|Renew)$/ }).first().tap();
  const sale = desk.getByRole('dialog', { name: /^(Sell|Renew) membership$/ });
  await expect(line(sale)).toHaveCount(0);
  await see(sale.locator('[data-testid^="r978-step-body-"]').first());
  await sale.getByLabel('Starts on').fill(OLDEST);
  await sellTo(sale, 'payment');
  await sale.getByLabel('Received now').fill('0');
  // A start day so far back is asked about once more ("Yes, save").
  for (let i = 0; i < 3 && (await sale.isVisible()); i += 1) {
    await sellSave(sale);
    await sale.waitFor({ state: 'hidden', timeout: 3_000 }).catch(() => {});
  }
  await expect(sale).toBeHidden({ timeout: 15_000 });

  await clockTo(desk, `${NEXT_DAY}T10:00:00+05:30`);
  no.today = NEXT_DAY;
  await goOnline(desk, server);
  await expect(bar(desk)).toContainText('Only an owner can do this.', { timeout: 15_000 });
  await expect(line(desk.getByRole('main'))).toHaveText(PLAN_LINE + STAFF_END, { timeout: 15_000 });
  await expect(desk.getByRole('main')).toContainText('Fully paid'); // nothing is due, and the line still stands
  await shot(desk, 'phone-plan-refused-member-page');
  await desk.getByRole('button', { name: /^(Sell membership|Renew)$/ }).first().tap();
  await expect(line(sale)).toHaveText(PLAN_LINE + STAFF_END);
  await shot(desk, 'phone-plan-refused-renew', false);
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

  // The same mobile typed again: a warning, and the form goes on.
  await go(page, '/members');
  await page.getByRole('button', { name: '+ Add member' }).first().tap();
  const add = sheet(page, 'Add member');
  await add.getByLabel('Mobile number').fill('98290 11009');
  await expect(add.getByTestId('refused-member-note')).toHaveCount(0);
  await add.getByLabel('Mobile number').fill('98290 22222');
  await expect(add.getByTestId('refused-member-note')).toHaveText(
    'Ravi Kumar with this mobile number is already on this device, but not saved. ₹2,000 was taken. Look at the bar at the top before you add them again.',
  );
  await shot(page, 'phone-add-the-same-person', false);
  await add.getByTestId('r978-next').tap();
  await see(add.getByTestId('r978-step-body-name')); // not stopped
  await add.getByTestId('r978-back').tap();
  await add.getByTestId('member-form-close').tap();
  await add.getByTestId('form-close-yes').tap(); // R-1314: words were typed
  await expect(add).toBeHidden();

  // Nothing holds up "Sign out".
  await (await signOutHere(page)).getByRole('button', { name: 'Cancel' }).tap();

  await b.getByRole('button', { name: 'Remove from this device' }).tap();
  await expect(page.getByTestId('held-remove-question')).toHaveText(
    'Remove Ravi Kumar from this device for good? Their plan and ₹2,000 taken on 17 Oct 2026 will be gone too. They were never saved. The member may have a receipt for this money. Tell them first.',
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
  const { server } = await gym(page);
  await goOffline(page, server);
  await collect2000(page);
  takeReceiptNumber(server);
  await goOnline(page, server);
  await expect(bar(page)).toContainText('Asha Verma:', { timeout: 15_000 });

  await openSettings(page, 'Sign-in & data');
  await page.getByRole('button', { name: 'Clear offline copy' }).tap();
  const ask = page.getByRole('group', { name: 'Clear offline copy?' });
  await expect(ask).toContainText('₹2,000 in 1 payment was never saved. It will be gone too.');
  await expect(ask).not.toContainText('waiting to send');
  await see(ask);
  await shot(page, 'phone-clear-offline-copy', false);
  await ask.getByRole('button', { name: 'Keep it' }).tap();
  await expect(bar(page)).toContainText('Asha Verma:'); // still here
  await page.getByRole('button', { name: 'Clear offline copy' }).tap();
  await ask.getByRole('button', { name: 'Delete it and clear' }).tap();
  await expect(bar(page)).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByText('All sent.')).toHaveCount(0); // it was deleted, not sent
});

test('R-1183 phone: a renewal request on Today and the payment and renewal cards of the assistant say the refused money of that member only', async ({ page }) => {
  test.setTimeout(240_000);
  const { server, box, asha } = await gym(page);
  await addMember(page, { name: 'Ravi Kumar', phone: '98290 22222' });
  await sell(page, { received: '1000' });
  planEndsSoon(server, box, TODAY);
  const requests = renewalRequests(server);
  requests.add('1a2b3c4d-0000-4000-8000-000000000001', 'Asha Verma');
  requests.add('2b3c4d5e-0000-4000-8000-000000000002', 'Ravi Kumar');
  const { spent } = await installAssistant(page, server);
  // The panel remembers for the life of the page that this server had no requests, so it is opened again.
  await go(page, '/');
  await page.reload();
  const row = (id) => page.locator(`[data-request-row^="${id}"]`);
  await openRequests(page, 'plan-request');
  await see(row('1a2b3c4d'), { timeout: 15_000 });
  await expect(row('1a2b3c4d')).toContainText('Asha Verma');
  await expect(line(page)).toHaveCount(0); // nothing was refused yet

  await go(page, `/members/${asha}`);
  await goOffline(page, server);
  await collect2000(page);
  takeReceiptNumber(server);
  await goOnline(page, server);
  await expect(bar(page)).toContainText('Another receipt already has the number 2026-27/D1-0001.', { timeout: 15_000 });

  // Today: the line on her request, beside Approve; none on his.
  await go(page, '/');
  await openRequests(page, 'plan-request');
  await see(row('1a2b3c4d').getByTestId('plan-request-approve'), { timeout: 15_000 });
  await expect(line(row('1a2b3c4d'))).toHaveText(LINE + OWNER_END);
  await see(row('2b3c4d5e').getByTestId('plan-request-approve'));
  await expect(row('2b3c4d5e')).toContainText('Ravi Kumar');
  await expect(line(row('2b3c4d5e'))).toHaveCount(0);
  await expectFitsPhone(page, 'on Today with the line on a renewal request');
  await shot(page, 'phone-renewal-requests');

  // The assistant: a payment card and a renewal card of each. No card is confirmed.
  await go(page, '/assistant');
  await see(page.getByRole('heading', { level: 1, name: 'AI Assistant' }), { timeout: 15_000 });
  const paid = server.rows('payment').length;
  for (const card of [
    { title: 'Record a payment', button: /^Save payment/, words: (name) => `${name} paid 500 in cash`, picture: 'payment' },
    { title: 'Renew a plan', button: /^Save renewal/, words: (name) => `Renew ${name}`, picture: 'renewal' },
  ]) {
    for (const who of [{ first: 'Asha', full: 'Asha Verma', held: true }, { first: 'Ravi', full: 'Ravi Kumar', held: false }]) {
      await page.getByLabel('Ask or give a task', { exact: true }).last().fill(card.words(who.first));
      await page.getByRole('button', { name: 'Ask the AI Assistant' }).last().click();
      const shown = page.getByRole('main').getByRole('article', { name: card.title }).filter({ hasText: who.full });
      await see(shown.getByRole('button', { name: card.button }), { timeout: 15_000 });
      if (who.held) await expect(line(shown)).toHaveText(LINE + OWNER_END);
      else await expect(line(shown)).toHaveCount(0);
      await expectFitsPhone(page, `on the ${card.picture} card of ${who.full}`);
      await shot(page, `phone-assistant-${card.picture}-${who.first.toLowerCase()}`);
    }
  }
  expect(spent).toEqual([]);
  expect(server.rows('payment')).toHaveLength(paid);
});

// R-1261 (openspec import-never-sends-itself-later): a panel of before 26 Dec kept an import that got no answer on the device.
test('R-1261 an import that an older panel kept here is not sent: one line says what to do, and OK takes it away', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await sell(page, { received: '1500' });
  const of = (k) => [...server.records.values()].find((x) => x.k === k && !x.x);
  const [plan, money] = [of('membership'), of('payment')];
  const at = NOW.getTime() - 3_600_000;
  const more = { importId: 'imp-old', createdAt: at, updatedAt: at };
  const records = [
    { k: 'membership', id: 'ms-old-import', d: { ...plan.d, ...more, id: 'ms-old-import' } },
    { k: 'payment', id: 'pay-old-import', d: { ...money.d, ...more, id: 'pay-old-import', membershipId: 'ms-old-import', receiptNo: 'OLD-1' } },
  ];
  const kept = { id: 'old-import', kind: 'push', at, memberId: plan.d.memberId, records, base: server.version - 1 };
  await page.evaluate(
    ([gymId, item]) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('forgeai-outbox', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('gyms');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const t = req.result.transaction('gyms', 'readwrite');
          const store = t.objectStore('gyms');
          const now = store.get(gymId);
          now.onsuccess = () => {
            const doc = now.result ?? { v: 1, gymId, items: [], desk: null, notes: [], seq: {} };
            store.put({ ...doc, items: [...doc.items, item] }, gymId);
          };
          t.oncomplete = () => resolve(true);
          t.onerror = () => reject(t.error);
        };
      }),
    [server.gym.gymId, kept],
  );
  await page.reload();
  const words = 'An import from this device did not finish. Open “Import members” and tap “Undo this import”. Then import the same file again. If you did this already, you are done.';
  const line = page.getByText(words, { exact: true });
  await see(line, { timeout: 15_000 });
  await expectFitsPhone(page, 'with the line of an old import');
  await page.screenshot({ path: `${DIR}/r1261-phone-old-import.png`, animations: 'disabled' });
  // Nothing of it reached the gym.
  expect([...server.records.keys()].filter((k) => k.includes('old-import'))).toEqual([]);
  await page.getByRole('button', { name: `OK, hide: ${words}` }).tap();
  await expect(line).toHaveCount(0);
  await page.reload();
  await see(page.getByRole('main').getByText('Asha Verma').first(), { timeout: 15_000 });
  await expect(line).toHaveCount(0);
});

// R-1415 (openspec calm-today): the same refused payment, and the plan of this member ends today.
test('R-1415: "plan ends today": the line says that a payment of this member is not saved', async ({ page }) => {
  test.setTimeout(300_000);
  const { server } = await gym(page);
  const [plan] = server.rows('membership');
  saveElsewhere(server, 'membership', { ...plan, endsOn: TODAY });
  await goOffline(page, server);
  await collect2000(page);
  takeReceiptNumber(server);
  await goOnline(page, server);
  await expect(bar(page)).toContainText('Another receipt already has the number 2026-27/D1-0001.', { timeout: 15_000 });
  await go(page, '/');
  const more = page.getByTestId('needs-show-more');
  // The line can stand behind "Show more", which comes when the records are read.
  await expect(async () => {
    if ((await more.count()) && (await more.getAttribute('aria-expanded')) === 'false') await more.click();
    await expect(page.getByTestId('needs-you-ends-today')).toContainText('plan ends today', { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await expect(mark(page.getByTestId('needs-you-ends-today'))).toHaveText(SHORT);
  await page.screenshot({ path: `${DIR}/calm-part-ends-today-not-saved.png`, animations: 'disabled' });
});
