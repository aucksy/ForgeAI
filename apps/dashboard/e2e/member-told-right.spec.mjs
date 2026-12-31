// R-1199 (openspec member-told-right), parts D2 and D3, on the real screens of the gym panel against the pretend gym server.
//  4.1 A "please pay" request in the member's app goes away when the desk took the money or cancelled the plan, also when
//      there was no internet or no answer; and never when the money was not saved, or when the request is a newer right one.
//  4.2 "Meena opened WhatsApp with “Plan ending” (today, 10:00 am)" shows on every device of the gym.
// The pretend /api/pay here closes requests by the rule of deploy/panel/pay.js settleForDesk (the real one has its own tests).
// Made-up people only. Pictures go to e2e/.results/uat/told-right-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import {
  DESK,
  NOW,
  NoSuchFunction,
  OWNER,
  Refusal,
  TODAY,
  addDeskPerson,
  addMember,
  addPlan,
  clockTo,
  fixClock,
  openApp,
  plusDays,
  secondPhone,
  see,
  sell,
  settle,
  sheet,
  signIn,
  startDemo,
  startOnlineGym,
  wait,
} from './support.mjs';
import { openTodayRow } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 240_000 });

const SIZE = { phone: { width: 360, height: 800 }, computer: { width: 1280, height: 900 } };
const SIZES = Object.keys(SIZE);
const MINUTE = 60_000;
const ROUND = 61_000; // the panel tries again every 60 seconds
const ASHA = 'Asha Verma';
const main = (page) => page.getByRole('main');

/** On a phone nothing may be wider than the screen. `name` starts with "phone-" or "computer-". */
async function shot(page, name) {
  if (name.startsWith('phone-')) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name}: no sideways scroll`).toBeLessThanOrEqual(page.viewportSize().width);
  }
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/told-right-${name}.png`, animations: 'disabled' });
}

async function goTo(page, hash) {
  await page.evaluate((h) => {
    window.location.hash = h;
  }, hash);
}

/** The panel at `at`, loaded new, in the size and colours of `size` (a phone is dark, a computer light). */
async function fresh(page, size, at) {
  await page.setViewportSize(SIZE[size]);
  await page.evaluate((mode) => localStorage.setItem('forgeai.theme.v1', mode), size === 'phone' ? 'dark' : 'light');
  await goTo(page, at);
  await page.reload();
}

/** Another device's save: a record on the server, which the page reads at its next load or refresh. */
function put(server, k, id, d) {
  server.version += 1;
  server.records.set(`${k}:${id}`, { k, id, x: false, ver: server.version, d: { ...d, id } });
}

const drop = (route) => route.abort('internetdisconnected');
const NET = ['**/rest/v1/rpc/**', '**/api/pay/**'];

/** No internet on this window only (another desk still has it). */
async function cutOff(page) {
  for (const url of NET) await page.route(url, drop);
}
async function goOffline(page) {
  await cutOff(page);
  await wait(page, 16_000); // the panel's own look every 15 seconds finds no internet
  await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 15_000 });
}
async function goOnline(page) {
  for (const url of NET) await page.unroute(url, drop);
}

// ---------------------------------------------------------------- 4.1 a request to pay

/**
 * A pretend /api/pay with online payments on and no payment company. `requests`: what stands in the members' apps.
 * `settles`: each try to close, in order (`ok`: it was answered). `events`: closing and saving, in order. `noAnswer`: paths that get none.
 */
function payDesk(server) {
  const pay = { requests: [], settles: [], events: [], noAnswer: new Set(), refuse: false, refused: 0, paidOnline: null };
  const base = server.answer;
  server.answer = (fn, args) => {
    if (fn !== 'crm_push' || !args.p_records.some((r) => r.k === 'payment')) return base.call(server, fn, args);
    if (pay.refuse) {
      pay.refused += 1;
      throw new Refusal('OVER_DUE');
    }
    const answer = base.call(server, fn, args);
    pay.events.push('saved');
    return answer;
  };
  const view = (r) => ({
    label: 'Monthly', note: '', upiId: null, payee: OWNER.gym, provider: null, providerName: null, testMode: false, url: null, failed: false, late: false, paidP: 0,
    method: null, paymentId: null, paidAt: null, recorded: false, receiptNo: null, expiresAt: null, ...r, createdAt: new Date(r.at).toISOString(),
  });
  pay.attach = (context) =>
    context.route('**/api/pay/**', async (route) => {
      const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
      const body = route.request().postDataJSON() ?? {};
      const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
      const ok = !pay.noAnswer.has(path);
      if (path === 'settle') pay.settles.push({ ok, body });
      if (!ok) return drop(route);
      if (path === 'desk') return json({ connectOn: false, testMode: false, canManage: true, providers: [] });
      if (path === 'paid') return json({ paid: [], shopPaid: [] });
      const now = await route.request().frame().evaluate(() => Date.now());
      if (path === 'request') {
        const r = { id: `pr_${pay.requests.length + 1}`, kind: body.kind, memberId: body.memberId ?? null, ref: body.ref, amountP: body.amountP, status: 'open', at: now };
        pay.requests.push(r);
        return json({ request: view(r) });
      }
      if (path === 'settle' && pay.paidOnline) return json({ paidOnline: view(pay.paidOnline), closed: 0, onlineP: 0 });
      if (path === 'settle') {
        const before = body.agoS ? now - body.agoS * 1000 : Infinity;
        for (const r of pay.requests) {
          if (r.ref === body.ref && r.status === 'open' && (r.at <= before || (body.leftP !== undefined && r.amountP > body.leftP))) r.status = 'cancelled';
        }
        pay.events.push('closed');
        return json({ paidOnline: null });
      }
      return json({ on: false, why: 'NOT_READY' });
    });
  /** [amount, status] of each request, oldest first. */
  pay.now = () => pay.requests.map((r) => [r.amountP, r.status]);
  pay.lateTries = () => pay.settles.filter((s) => s.ok && s.body.agoS !== undefined).map((s) => s.body);
  return pay;
}

/** The AI Assistant: "Asha paid 500" makes a payment card. Nothing reaches a real AI. */
async function assistantOn(page, server) {
  const base = server.answer;
  server.answer = (fn, args) => {
    if (fn === 'owner_ai_wallet') {
      return {
        ok: true, balance: 84, free_left: 34, monthly_free: 100, plan: 'pro', billing: 'yearly', trial: false, month: '2026-10', low_at: 5,
        packs: [{ credits: 50, inr: 149 }], recent: [],
      };
    }
    if (fn === 'owner_ai_task_save') return { ok: true, id: args.p_id, status: 'drafted' };
    if (fn === 'owner_ai_tasks') return { ok: true, tasks: [] };
    if (fn === 'owner_ai_spend') return { ok: true, task_id: args.p_task_id, credits: args.p_credits, balance: 83, free_left: 33 };
    return base.call(server, fn, args);
  };
  await page.route('**/api/assist', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ actions: [{ tool: 'record_payment', input: { member: 'Asha', amount: 500, method: 'cash', note: '' } }], note: '', left: 40, masked: 0 }),
    }),
  );
}

/** An online gym that takes UPI. Asha has the app and owes Rs 1,500 for Monthly. Ends on her page. */
async function payGym(page, size = 'phone', { assistant = false, orders = null } = {}) {
  const server = await openApp(page);
  const pay = payDesk(server);
  await pay.attach(page.context());
  if (assistant) await assistantOn(page, server);
  if (orders) orders(server);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500' });
  await addMember(page, { name: ASHA, phone: '98765 43201' });
  await sell(page, {});
  // The first money sheet gives this device its receipt series, so it can take money without internet later.
  await expect.poll(() => server.records.has('enquiry:deskseries-1'), { timeout: 20_000 }).toBe(true);
  await goTo(page, '/settings');
  await see(page.getByLabel('Gym UPI ID (optional)'), { timeout: 15_000 });
  await page.getByLabel('Gym UPI ID (optional)').fill('shaktigym@okhdfc');
  await page.getByRole('button', { name: 'Save details' }).click();
  await see(page.getByText('Saved.'));
  const asha = server.rows('member')[0];
  const [plan] = server.rows('membership');
  server.appMembers = [
    { member_id: 'app-asha', name: ASHA, phone: asha.phone, roster_id: asha.id, joined_at: NOW.toISOString(), last_seen: NOW.toISOString(), orders: 0, spent_p: 0 },
  ];
  const at = `/members/${asha.id}`;
  await fresh(page, size, at);
  await onHerPage(page);
  return { server, pay, at, plan };
}

const onHerPage = (page) => see(page.getByRole('heading', { name: ASHA, exact: true }), { timeout: 15_000 });
const paid = (server) => server.rows('payment').map((p) => p.amountP);

async function openCollect(page) {
  await page.getByRole('button', { name: 'Collect payment' }).first().click();
  const s = sheet(page, 'Collect payment');
  await see(s.getByLabel('Amount received'));
  return s;
}

/** "Send to their app" for `rupees`, then the box is closed. */
async function askInApp(page, pay, rupees) {
  const n = pay.requests.length;
  const s = await openCollect(page);
  await s.getByLabel('Amount received').fill(String(rupees));
  await see(s.getByTestId('send-to-app'), { timeout: 15_000 });
  await s.getByTestId('send-to-app').click();
  await see(s.getByTestId('send-to-app-sent'), { timeout: 15_000 });
  expect(pay.now().slice(n)).toEqual([[rupees * 100, 'open']]);
  await s.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(s).toBeHidden();
}

/** Cash on her open page. */
async function takeCash(page, rupees) {
  const s = await openCollect(page);
  await s.getByLabel('Amount received').fill(String(rupees));
  await s.getByRole('button', { name: 'Save payment' }).click();
  await expect(s).toBeHidden({ timeout: 20_000 });
}

/** The plans this device still has to close, as it keeps them. */
const notes = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('forgeai.feeAsks.')).flatMap((k) => JSON.parse(localStorage.getItem(k))).map((x) => x.ref));

/** Two full rounds went by: each time the panel read the records again, so a try to close would have been made. */
async function twoRounds(page, server) {
  for (let i = 0; i < 2; i += 1) {
    await settle(page);
    const pulls = server.calls.filter((c) => c === 'crm_pull').length;
    await wait(page, ROUND);
    await expect.poll(() => server.calls.filter((c) => c === 'crm_pull').length, { timeout: 15_000 }).toBeGreaterThan(pulls);
  }
  await settle(page);
}

for (const size of SIZES) {
  test.describe(`a request to pay, ${size}`, () => {
    test('cash without internet (the reported case)', async ({ page }) => {
      const { server, pay, plan } = await payGym(page, size);
      await askInApp(page, pay, 1500);
      await goOffline(page);
      await takeCash(page, 1500);
      await shot(page, `${size}-cash-offline`);
      expect(pay.now()).toEqual([[150000, 'open']]);
      expect(await notes(page)).toEqual([plan.id]);
      expect(paid(server)).toEqual([]);

      await goOnline(page);
      await wait(page, ROUND); // one round
      await expect.poll(() => pay.now(), { timeout: 15_000 }).toEqual([[150000, 'cancelled']]);
      expect(paid(server)).toEqual([150000]);
      expect(pay.events).toEqual(['saved', 'closed']); // never closed for money that is not on the server
      expect(pay.lateTries()).toEqual([{ key: expect.any(String), kind: 'fee', ref: plan.id, agoS: expect.any(Number), leftP: 0 }]);
      await expect.poll(() => notes(page)).toEqual([]);
      await twoRounds(page, server);
      expect(pay.settles).toHaveLength(1); // nothing is left to try
      expect(paid(server)).toEqual([150000]);
      await shot(page, `${size}-cash-online-again`);
    });
  });
}

test.describe('a request to pay', () => {
  test('cash with internet: one closing call, before the save', async ({ page }) => {
    const { server, pay, plan } = await payGym(page);
    await askInApp(page, pay, 1500);
    await takeCash(page, 1500);
    await expect.poll(() => paid(server)).toEqual([150000]);
    expect(pay.events).toEqual(['closed', 'saved']);
    expect(pay.now()).toEqual([[150000, 'cancelled']]);
    expect(pay.settles).toEqual([{ ok: true, body: { key: expect.any(String), kind: 'fee', ref: plan.id, amountP: 150000, dueP: 150000 } }]);
    await twoRounds(page, server);
    expect(pay.settles).toHaveLength(1);
    expect(await notes(page)).toEqual([]);
  });

  test('still works: she paid online a moment ago: the box says so and saves nothing', async ({ page }) => {
    const { server, pay, plan } = await payGym(page);
    await askInApp(page, pay, 1500);
    Object.assign(pay.requests[0], { status: 'paid', paidP: 150000, method: 'upi', paymentId: 'pay_1', paidAt: NOW.toISOString() });
    [pay.paidOnline] = pay.requests;
    const s = await openCollect(page);
    await s.getByLabel('Amount received').fill('1500');
    await s.getByRole('button', { name: 'Save payment' }).click();
    const said = s.getByText(`${ASHA} has just paid ₹1,500 online, so this payment was not saved. The receipt for their online payment is made by itself in a few minutes.`);
    await see(said, { timeout: 15_000 });
    await shot(page, 'phone-paid-online-a-moment-ago');
    await settle(page);
    expect(pay.settles.map((x) => x.body.ref)).toEqual([plan.id]);
    expect(paid(server)).toEqual([]);
    expect(pay.events).toEqual([]); // nothing was sent to be saved
  });

  test('the panel was opened without internet', async ({ page }) => {
    const { server, pay, plan } = await payGym(page);
    await askInApp(page, pay, 1500);
    await cutOff(page);
    await page.reload();
    await onHerPage(page);
    await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 15_000 });
    await takeCash(page, 1500);
    expect(await notes(page)).toEqual([plan.id]);
    await goOnline(page);
    await wait(page, ROUND);
    await expect.poll(() => pay.now(), { timeout: 15_000 }).toEqual([[150000, 'cancelled']]);
    expect(pay.events).toEqual(['saved', 'closed']);
    expect(paid(server)).toEqual([150000]);
  });

  test('no answer, then the panel is closed and opened again', async ({ page }) => {
    const { server, pay, at, plan } = await payGym(page);
    await askInApp(page, pay, 1500);
    pay.noAnswer.add('settle');
    await takeCash(page, 1500);
    await expect.poll(() => paid(server)).toEqual([150000]);
    expect(pay.now()).toEqual([[150000, 'open']]);
    expect(await notes(page)).toEqual([plan.id]);
    const context = page.context();
    await page.close();
    pay.noAnswer.clear();

    const again = await context.newPage();
    await fixClock(again, new Date(NOW.getTime() + 20 * MINUTE));
    await again.goto(`./#${at}`);
    await onHerPage(again);
    await expect.poll(() => pay.now(), { timeout: 15_000 }).toEqual([[150000, 'cancelled']]);
    const [late] = pay.lateTries();
    expect(late).toMatchObject({ ref: plan.id, leftP: 0 });
    expect(Number.isInteger(late.agoS) && late.agoS > 60).toBe(true); // counted from the cash, not from this opening
    await expect.poll(() => notes(again)).toEqual([]);
    expect(paid(server)).toEqual([150000]);
  });

  test('the payment was not saved: no answer to the closing, and the server refuses the money', async ({ page }) => {
    const { server, pay } = await payGym(page);
    await askInApp(page, pay, 1500);
    pay.noAnswer.add('settle');
    pay.refuse = true;
    const s = await openCollect(page);
    await s.getByRole('button', { name: 'Save payment' }).click();
    await expect.poll(() => pay.refused, { timeout: 15_000 }).toBe(1);
    await see(s.getByRole('button', { name: 'Save payment' })); // the box is still open, nothing was saved
    pay.noAnswer.clear();
    await twoRounds(page, server);
    expect(pay.settles.map((x) => x.ok)).toEqual([false]); // no later try
    expect(pay.now()).toEqual([[150000, 'open']]);
    expect(paid(server)).toEqual([]);
  });

  test('cash without internet that the server refuses later: the request stays', async ({ page }) => {
    const { server, pay } = await payGym(page);
    await askInApp(page, pay, 1500);
    await goOffline(page);
    await takeCash(page, 1500);
    pay.refuse = true;
    await goOnline(page);
    await wait(page, 16_000);
    await see(page.getByRole('status').filter({ hasText: 'Not sent:' }), { timeout: 15_000 });
    await twoRounds(page, server);
    expect(pay.settles).toEqual([]);
    expect(pay.now()).toEqual([[150000, 'open']]);
    expect(paid(server)).toEqual([]);
  });

  for (const answered of [true, false]) {
    test(`the plan is cancelled, ${answered ? 'with an answer' : 'closing got no answer'}`, async ({ page }) => {
      const { server, pay, plan } = await payGym(page);
      await askInApp(page, pay, 1500);
      if (!answered) pay.noAnswer.add('settle');
      const button = main(page).getByRole('button', { name: 'Cancel', exact: true });
      await see(button);
      await button.click();
      const s = sheet(page, 'Cancel this membership?');
      await s.getByLabel('Reason').fill('Moved city');
      await s.getByRole('button', { name: 'Cancel membership' }).click();
      await expect(s).toBeHidden({ timeout: 15_000 });
      await expect.poll(() => pay.settles.length, { timeout: 15_000 }).toBe(1);
      expect(server.rows('membership').map((m) => m.cancelled)).toEqual([true]);
      if (!answered) {
        expect(pay.now()).toEqual([[150000, 'open']]);
        expect(await notes(page)).toEqual([plan.id]);
        pay.noAnswer.clear();
        await wait(page, ROUND);
      }
      await expect.poll(() => pay.now(), { timeout: 15_000 }).toEqual([[150000, 'cancelled']]);
      await expect.poll(() => notes(page)).toEqual([]);
      if (!answered) expect(pay.lateTries()).toMatchObject([{ ref: plan.id, leftP: 0 }]);
    });
  }

  test('a new request after the cash stays', async ({ page }) => {
    const { server, pay } = await payGym(page);
    await goOffline(page);
    await takeCash(page, 500);
    pay.noAnswer.add('settle'); // the second try has not reached the server when the desk asks for the rest
    await goOnline(page);
    await wait(page, ROUND);
    await expect.poll(() => paid(server), { timeout: 15_000 }).toEqual([50000]);
    await askInApp(page, pay, 1000);
    expect(await notes(page)).toEqual([]); // the old note is forgotten
    pay.noAnswer.clear();
    await twoRounds(page, server);
    expect(pay.lateTries()).toEqual([]);
    expect(pay.now()).toEqual([[100000, 'open']]);
  });

  for (const [title, rupees, left] of [
    ['another desk asks for the rest: its request stays', 1000, 'open'],
    ['another desk asks for too much: its request is closed', 1500, 'cancelled'],
  ]) {
    test(title, async ({ page, browser }) => {
      const { server, pay, at } = await payGym(page);
      await addDeskPerson(page);
      await fresh(page, 'phone', at);
      await onHerPage(page);
      await askInApp(page, pay, 1500);
      await goOffline(page);
      await takeCash(page, 500);

      const other = await secondPhone(browser, server, new Date(NOW.getTime() + 30 * MINUTE));
      await pay.attach(other.context());
      await signIn(other, DESK.phone);
      await goTo(other, at);
      await onHerPage(other);
      await askInApp(other, pay, rupees);

      await goOnline(page);
      await wait(page, ROUND);
      await expect.poll(() => pay.lateTries().length, { timeout: 15_000 }).toBe(1);
      expect(pay.lateTries()[0].leftP).toBe(100000);
      await expect.poll(() => pay.now()).toEqual([[150000, 'cancelled'], [rupees * 100, left]]);
      expect(paid(server)).toEqual([50000]);
    });
  }

  test('Save pressed two times: one payment, and the request is closed', async ({ page }) => {
    const { server, pay, plan } = await payGym(page);
    await askInApp(page, pay, 1500);
    pay.noAnswer.add('settle');
    // The first press reaches the server, and then the internet goes: the desk gets no answer.
    let lost = false;
    await page.route(/\/rest\/v1\/rpc\/crm_push/, async (route) => {
      const args = route.request().postDataJSON() ?? {};
      if (lost || !args.p_records?.some((r) => r.k === 'payment')) return route.fallback();
      lost = true;
      server.answer('crm_push', args);
      await cutOff(page);
      return drop(route);
    });
    const s = await openCollect(page);
    await s.getByLabel('Amount received').fill('500');
    await s.getByRole('button', { name: 'Save payment' }).click();
    await expect(s).toContainText('The internet dropped while saving', { timeout: 30_000 });
    await s.getByRole('button', { name: 'Save payment' }).click();
    await expect(s).toContainText('A payment for this member is still being sent.', { timeout: 30_000 });
    expect(await notes(page)).toEqual([plan.id]);

    pay.noAnswer.clear();
    await goOnline(page);
    await wait(page, ROUND);
    await expect.poll(() => pay.now(), { timeout: 20_000 }).toEqual([[150000, 'cancelled']]);
    expect(pay.lateTries()).toMatchObject([{ ref: plan.id, leftP: 100000 }]);
    await expect.poll(() => notes(page)).toEqual([]);
    expect(paid(server)).toEqual([50000]);
  });

  for (const answered of [true, false]) {
    test(`cash through the AI assistant, ${answered ? 'with an answer' : 'closing got no answer'}`, async ({ page }) => {
      const { server, pay, plan } = await payGym(page, 'phone', { assistant: true });
      await askInApp(page, pay, 1500);
      if (!answered) pay.noAnswer.add('settle');
      await goTo(page, '/assistant');
      await see(page.getByRole('heading', { level: 1, name: 'AI Assistant' }), { timeout: 15_000 });
      await page.getByLabel('Ask or give a task', { exact: true }).last().fill('Asha paid 500 in cash');
      await page.getByRole('button', { name: 'Ask the AI Assistant' }).last().click();
      const card = main(page).getByRole('article', { name: 'Record a payment' }).last();
      await see(card.getByRole('button', { name: /^Save payment/ }), { timeout: 15_000 });
      await expect(card).toContainText(ASHA);
      expect(pay.settles).toEqual([]); // only a card so far
      await card.getByRole('button', { name: /^Save payment/ }).click();
      await expect(card).toContainText('Payment saved.', { timeout: 15_000 });
      expect(paid(server)).toEqual([50000]);
      expect(pay.settles[0].body).toMatchObject({ kind: 'fee', ref: plan.id, amountP: 50000, dueP: 150000 });
      if (answered) expect(pay.events).toEqual(['closed', 'saved']);
      else {
        expect(pay.now()).toEqual([[150000, 'open']]);
        pay.noAnswer.clear();
        await wait(page, ROUND);
      }
      await expect.poll(() => pay.now(), { timeout: 15_000 }).toEqual([[150000, 'cancelled']]);
      await expect.poll(() => notes(page)).toEqual([]);
      expect(paid(server)).toEqual([50000]);
      await shot(page, `phone-assistant-cash-${answered ? 'answer' : 'no-answer'}`);
    });
  }

  for (const answered of [true, false]) {
    test(`still works: a shop order, ${answered ? 'with an answer' : 'closing got no answer'}`, async ({ page }) => {
      const at = NOW.toISOString();
      const order = {
        order_id: 'order-7', order_no: 7, member_name: ASHA, lines: [{ productId: 'shaker', optionId: null, name: 'Shaker bottle', qty: 2, unitPriceP: 45_000 }],
        total_p: 90_000, status: 'ready', cancelled_by: null, created_at: at, updated_at: at,
      };
      const { server, pay } = await payGym(page, 'phone', {
        orders: (s) => {
          const base = s.answer;
          s.answer = (fn, args) => {
            if (fn === 'owner_orders') return [{ ...order }];
            if (fn !== 'owner_set_order_status') return base.call(s, fn, args);
            order.status = args.p_status;
            return { ...order };
          };
        },
      });
      if (!answered) pay.noAnswer.add('settle');
      await goTo(page, '/shop');
      await main(page).getByRole('group', { name: 'Show orders' }).getByRole('button', { name: /^Ready/ }).click();
      await see(main(page).getByText('Order 7', { exact: true }), { timeout: 15_000 });
      await main(page).getByRole('button', { name: 'Collected (paid)' }).click();
      await expect.poll(() => order.status, { timeout: 15_000 }).toBe('collected');
      pay.noAnswer.clear();
      await twoRounds(page, server);
      // One try, with no age and no note: only a plan is tried again.
      expect(pay.settles).toEqual([{ ok: answered, body: { key: expect.any(String), kind: 'shop', ref: 'order-7' } }]);
      expect(await notes(page)).toEqual([]);
    });
  }
});

// ---------------------------------------------------------------- "Gym closed" on the Messages page

test('"Gym closed" as the 3rd message of the day: the page says it still rings; on a day with 10 messages it says it does not', async ({ page }) => {
  const server = await openApp(page);
  server.appMembers = [{ member_id: 'app-asha', name: ASHA, phone: '+919876543201', roster_id: null, joined_at: NOW.toISOString(), last_seen: NOW.toISOString(), orders: 0, spent_p: 0 }];
  // Written yesterday and set for this morning, so today's own limit of 10 sent messages is not reached.
  const news = (n) => ({
    id: `news-${n}`, kind: 'announcement', title: `News ${n}`, body: '', createdAt: '2026-10-16T12:00:00+05:30', sendAt: '2026-10-17T08:00:00+05:30',
    recipients: 1, seen: 0, withdrawn: false, toGroup: false, quiet: n > 2,
  });
  const line = page.getByTestId('message-nudge');
  const writeOwn = async (count) => {
    server.messages = Array.from({ length: count }, (_, i) => news(i + 1));
    await fresh(page, 'phone', '/messages');
    const own = page.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Write my own' });
    await see(own, { timeout: 15_000 });
    await own.click();
    await page.getByRole('group', { name: 'Type of message' }).getByRole('button', { name: 'Gym closed', exact: true }).click();
    await see(line, { timeout: 15_000 });
  };
  await startDemo(page);
  await writeOwn(2);
  await expect(line).toHaveText('This is your 3rd message today. A “Gym closed” message still shows a phone pop-up.');
  await shot(page, 'phone-gym-closed-3rd');
  const quiet = (nth) => `This is your ${nth} message today, so members get it in the app without a phone pop-up. Members who get many messages start to ignore them.`;
  for (const kind of ['Announcement', 'Event']) {
    await page.getByRole('group', { name: 'Type of message' }).getByRole('button', { name: kind, exact: true }).click();
    await expect(line).toHaveText(quiet('3rd'));
  }
  await writeOwn(10);
  await expect(line).toHaveText(quiet('11th'));
  await shot(page, 'phone-gym-closed-full-day');
});

// ---------------------------------------------------------------- 4.2 who opened WhatsApp

const RAVI = 'Ravi Kumar';
const DEV = 'Dev Mehta';
const PHONES = { [ASHA]: '919876543201', [RAVI]: '919876543202', [DEV]: '919876543203' };
const mark = (scope) => scope.getByTestId('messaged-mark');
/** A person's row on Today or Visits: the box around their "Message" link. */
const rowOf = (page, name) => main(page).locator(`a[href="https://wa.me/${PHONES[name]}"]`).locator('xpath=..');
/** F658: a person on Today who stopped coming. Their "Message" opens the ready message, not an empty chat. */
const stoppedRow = (page, name) => main(page).getByTestId('stopped-row').filter({ hasText: name });
/** F658: a person on Visits, "Stopped coming": the same ready message. */
const riskRow = (page, name) => main(page).getByTestId('risk-row').filter({ hasText: name });
const messageLink = (page, name) => rowOf(page, name).getByRole('link', { name: 'Message', exact: true });

/**
 * desk_mark_message and desk_message_marks (0196) on the pretend server. `known` false: a server without them.
 * `lose`: the next n lines are written down, but the answer is lost. `down`: no answer, and nothing is written.
 */
function marksOn(server) {
  const st = { known: true, list: [], tries: [], reads: 0, lose: 0, down: false };
  const base = server.answer;
  server.answer = (fn, args) => {
    if (fn !== 'desk_mark_message' && fn !== 'desk_message_marks') return base.call(server, fn, args);
    if (fn === 'desk_message_marks') st.reads += 1;
    if (!st.known) throw new NoSuchFunction(`Could not find the function public.${fn}`);
    const who = server.who(args.p_key);
    if (fn === 'desk_message_marks') return st.list.map(({ memberId, kind, at, byName }) => ({ memberId, kind, at, byName }));
    if (!st.list.some((m) => m.once === args.p_once)) {
      st.list.push({ memberId: args.p_member, kind: args.p_kind, at: NOW.getTime() - args.p_ago_s * 1000, byName: who.name, once: args.p_once });
    }
    return { ok: true };
  };
  st.attach = (context) =>
    context.route(/\/rest\/v1\/rpc\/desk_mark_message/, async (route) => {
      const args = route.request().postDataJSON() ?? {};
      st.tries.push(args);
      if (st.down) return drop(route);
      if (st.lose === 0) return route.fallback();
      st.lose -= 1;
      server.answer('desk_mark_message', args);
      return drop(route);
    });
  return st;
}

/** WhatsApp itself is never opened from a test: its address answers with an empty page. */
const noWhatsApp = (context) => context.route(/^https:\/\/wa\.me\//, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp</p>' }));

/** Tap a link that opens WhatsApp; gives the address it opened. */
async function opensWhatsApp(page, link) {
  await see(link);
  const popup = page.context().waitForEvent('page');
  await link.click();
  const w = await popup;
  await w.waitForURL(/^https:\/\/wa\.me\//);
  const url = w.url();
  await w.close();
  return url;
}

/**
 * Asha and Ravi stopped coming 23 days ago, so both stand on Today and on Visits; their paid plan ends in 12 days.
 * Dev, Kabir and Meera have a plan that ends in 5 days and no visit yet.
 */
async function talkGym(page, { known = true } = {}) {
  await noWhatsApp(page.context());
  const server = await openApp(page);
  const marks = marksOn(server);
  marks.known = known;
  await marks.attach(page.context());
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500' });
  await addMember(page, { name: ASHA, phone: '98765 43201' });
  await sell(page, { received: '1500' });
  await expect.poll(() => server.records.has('enquiry:deskseries-1'), { timeout: 20_000 }).toBe(true);
  const [asha] = server.rows('member');
  const [plan] = server.rows('membership');
  const [money] = server.rows('payment');
  const put1 = (id, fullName, phone, endsOn, n) => {
    put(server, 'member', id, { ...asha, fullName, phone, joinedOn: '2026-08-01' });
    put(server, 'membership', n ? `plan-${id}` : plan.id, { ...plan, memberId: id, requestId: null, startsOn: '2026-09-15', endsOn, dueOn: null });
    put(server, 'payment', n ? `paid-${id}` : money.id, { ...money, memberId: id, membershipId: n ? `plan-${id}` : plan.id, requestId: null, ...(n ? { receiptNo: `2026-27/010${n}` } : {}) });
  };
  put1(asha.id, ASHA, '+919876543201', '2026-10-29', 0);
  put1('ravi', RAVI, '+919876543202', '2026-10-29', 1);
  put1('dev', 'Dev Mehta', '+919876543203', '2026-10-22', 2);
  put1('kabir', 'Kabir Singh', '+919876543204', '2026-10-22', 3);
  put1('meera', 'Meera Shah', '+919876543205', '2026-10-22', 4);
  // Omar comes each day, up to yesterday: a gym where nobody came for days was closed, and then nobody stopped coming (R-1364).
  put1('omar', 'Omar Khan', '+919876543206', '2027-08-31', 5);
  for (let n = 1; n <= 27; n += 1) {
    const on = plusDays(TODAY, -n);
    put(server, 'visit', `v-omar-${n}`, { gymId: asha.gymId, memberId: 'omar', visitedOn: on, checkedInAt: Date.parse(`${on}T07:00:00+05:30`), source: 'desk' });
  }
  for (const day of [20, 21, 22, 23, 24]) {
    for (const memberId of [asha.id, 'ravi']) {
      const on = `2026-09-${day}`;
      put(server, 'visit', `v-${memberId}-${day}`, { gymId: asha.gymId, memberId, visitedOn: on, checkedInAt: Date.parse(`${on}T07:00:00+05:30`), source: 'desk' });
    }
  }
  return { server, marks, asha: asha.id };
}

/** Today, with the people who stopped coming on it, the row "Plans to renew" open, and the lines read. */
async function today(page, marks, size = 'phone') {
  const n = marks.reads;
  await fresh(page, size, '/');
  await see(stoppedRow(page, ASHA), { timeout: 15_000 });
  await openTodayRow(page, 'renew');
  await expect.poll(() => marks.reads, { timeout: 15_000 }).toBeGreaterThan(n);
}

const LINE = `${DESK.name} opened WhatsApp with “Plan ending” (today, 10:00 am)`;

for (const size of SIZES) {
  test.describe(`who opened WhatsApp, ${size}`, () => {
    test('one desk opens WhatsApp, the other desk reads the line on Today, on Visits and in the box', async ({ page, browser }) => {
      const { server, marks, asha } = await talkGym(page);
      await addDeskPerson(page);
      const desk = await secondPhone(browser, server);
      await noWhatsApp(desk.context());
      await marks.attach(desk.context());
      await signIn(desk, DESK.phone);
      await fresh(desk, size, `/members/${asha}`);
      await onHerPage(desk);
      await desk.getByRole('button', { name: 'WhatsApp', exact: true }).click();
      const box = sheet(desk, `WhatsApp ${ASHA}`);
      await see(box.getByRole('button', { name: 'Plan ending', pressed: true }));
      await expect(mark(box)).toHaveCount(0);
      expect(await opensWhatsApp(desk, box.getByRole('link', { name: 'Send on WhatsApp' }))).toContain(PHONES[ASHA]);
      await expect(mark(box)).toHaveText(/^Sunita Verma opened WhatsApp with “Plan ending” \(today, 10:\d\d am\)$/);
      await expect.poll(() => marks.list.map((m) => [m.memberId, m.kind, m.byName])).toEqual([[asha, 'ending', DESK.name]]);
      marks.list[0].at = NOW.getTime(); // the server's own clock

      await today(page, marks, size);
      await see(mark(stoppedRow(page, ASHA)));
      await expect(mark(stoppedRow(page, ASHA))).toHaveText(LINE);
      await expect(mark(stoppedRow(page, RAVI))).toHaveCount(0); // only hers
      await expect(stoppedRow(page, RAVI).getByTestId('today-ready-message')).toHaveText('Message');
      await shot(page, `${size}-line-today`);

      await goTo(page, '/attendance/risk');
      await see(mark(riskRow(page, ASHA)), { timeout: 15_000 });
      await expect(mark(riskRow(page, ASHA))).toHaveText(LINE);
      await expect(mark(riskRow(page, RAVI))).toHaveCount(0);
      await shot(page, `${size}-line-visits`);

      await goTo(page, `/members/${asha}`);
      await onHerPage(page);
      await page.getByRole('button', { name: 'WhatsApp', exact: true }).click();
      const mine = sheet(page, `WhatsApp ${ASHA}`);
      await see(mark(mine));
      await expect(mark(mine)).toHaveText(LINE);
      await expect(mine.getByRole('link', { name: 'Send on WhatsApp' })).toHaveCount(1); // the line stops nobody
      await shot(page, `${size}-line-box`);
    });
  });
}

test.describe('who opened WhatsApp', () => {
  test('"Message": an empty chat for a plan that ends, the ready words on Visits', async ({ page }) => {
    const { marks } = await talkGym(page);
    await today(page, marks);
    await opensWhatsApp(page, messageLink(page, DEV));
    const plain = /^Ramesh Sharma opened WhatsApp \(today, 10:\d\d am\)$/; // an empty chat: no message is named
    await expect(mark(rowOf(page, DEV))).toHaveText(plain);
    await goTo(page, '/attendance/risk');
    await see(riskRow(page, RAVI));
    await riskRow(page, RAVI).getByTestId('risk-ready-message').click();
    const box = sheet(page, `WhatsApp ${RAVI}`);
    await expect(box).toContainText('we haven’t seen you in 23 days');
    expect(await opensWhatsApp(page, box.getByRole('link', { name: 'Send on WhatsApp' }))).toContain(PHONES[RAVI]);
    await page.keyboard.press('Escape');
    await expect(box).toHaveCount(0);
    await expect(mark(riskRow(page, RAVI))).toHaveText(/^Ramesh Sharma opened WhatsApp with “Haven’t seen you” \(today, 10:\d\d am\)$/);
    await expect(mark(riskRow(page, ASHA))).toHaveCount(0);
    await expect.poll(() => marks.list.map((m) => [m.memberId, m.kind])).toEqual([['dev', 'other'], ['ravi', 'away']]);
    await shot(page, 'phone-line-plain-message');
  });

  test('the list one by one goes on where it stopped, and skips nobody because of a line', async ({ page }) => {
    const { marks } = await talkGym(page);
    // Another desk opened WhatsApp for Kabir at 9:30 am.
    marks.list.push({ memberId: 'kabir', kind: 'ending', at: NOW.getTime() - 30 * MINUTE, byName: DESK.name, once: 'other-desk' });
    const openList = async () => {
      const personal = page.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Personal' });
      await see(personal, { timeout: 15_000 });
      await personal.click();
      await see(page.getByRole('button', { name: 'Plan ending', exact: true }));
      await page.getByRole('button', { name: 'Plan ending', exact: true }).click();
      await see(page.getByRole('button', { name: 'WhatsApp one by one (3)' }), { timeout: 15_000 });
      await page.getByRole('button', { name: 'WhatsApp one by one (3)' }).click();
      return sheet(page, 'WhatsApp one by one');
    };
    await fresh(page, 'phone', '/messages');
    let list = await openList();
    await see(list.getByText('1 of 3: Dev Mehta', { exact: true }));
    await expect(mark(list)).toHaveCount(0);
    await opensWhatsApp(page, list.getByRole('link', { name: 'Open WhatsApp for Dev Mehta' }));
    await see(list.getByText('2 of 3: Kabir Singh', { exact: true }));
    await expect(mark(list)).toHaveText(`${DESK.name} opened WhatsApp with “Plan ending” (today, 9:30 am)`);
    await expect(list.getByRole('link', { name: 'Open WhatsApp for Kabir Singh' })).toHaveCount(1);
    await shot(page, 'phone-line-one-by-one');
    await expect.poll(() => marks.list.map((m) => [m.memberId, m.kind])).toEqual([['kabir', 'ending'], ['dev', 'ending']]);

    await page.reload();
    list = await openList();
    await see(list.getByText('2 of 3: Kabir Singh', { exact: true }));
    await list.getByRole('button', { name: 'Back', exact: true }).click();
    await see(list.getByText('1 of 3: Dev Mehta · done', { exact: true }));
    await expect(mark(list)).toHaveText(/^Ramesh Sharma opened WhatsApp with “Plan ending” \(today, 10:\d\d am\)$/);
  });

  // F592 (openspec today-rows-end): the reminder counts down, and people already written to stand last.
  const PLAN_ENDS = ['919876543203', '919876543204', '919876543205']; // Dev, Kabir, Meera: "Talk to these members"
  const order = (page, phones) =>
    main(page).getByTestId('today-message').evaluateAll((all, mine) => all.map((a) => a.href.split('/').pop()).filter((p) => mine.includes(p)), phones);
  /** F658: the people who stopped coming have no direct link on Today, so their names give the order. */
  const quietOrder = (page) =>
    main(page).getByTestId('stopped-row').evaluateAll((all, names) => all.map((x) => names.find((n) => x.textContent.includes(n))).filter(Boolean), [ASHA, RAVI]);
  const ID = { 919876543203: 'dev', 919876543204: 'kabir', 919876543205: 'meera' };
  const wrote = (marks, memberId, kind, ago) => marks.list.push({ memberId, kind, at: NOW.getTime() - ago, byName: DESK.name, once: `${memberId}-${kind}-${ago}` });

  test('F592: "Messages to send" counts who is left, and the people written to stand last', async ({ page }) => {
    const { server, marks, asha } = await talkGym(page);
    await today(page, marks);
    await see(main(page).getByText('3 plans end in the next 7 days', { exact: true }));
    const first = await order(page, PLAN_ENDS);
    expect([...first].sort()).toEqual(PLAN_ENDS);
    const habit = await quietOrder(page);
    expect([...habit].sort()).toEqual([ASHA, RAVI]);
    const [quiet] = habit;

    // Yesterday: a reminder for the first one, a notice to the whole gym for the second, a chat with one who stopped coming.
    wrote(marks, ID[first[0]], 'ending', 24 * 60 * MINUTE);
    wrote(marks, ID[first[1]], 'other', 24 * 60 * MINUTE);
    wrote(marks, quiet === ASHA ? asha : 'ravi', 'other', 24 * 60 * MINUTE);
    await today(page, marks);
    await see(main(page).getByText('2 more members to remind before their plan ends', { exact: true }), { timeout: 15_000 });
    await expect.poll(() => order(page, PLAN_ENDS)).toEqual([first[2], first[0], first[1]]);
    expect(await quietOrder(page)).toEqual([habit[1], habit[0]]);
    await shot(page, 'phone-f592-left');

    // A tap moves no row under the finger; the new order comes with a later reading, when nobody touches the page.
    await opensWhatsApp(page, main(page).locator(`a[data-testid="today-message"][href="https://wa.me/${first[2]}"]`).first());
    await expect.poll(() => marks.list.length).toBe(4);
    await settle(page);
    expect(await order(page, PLAN_ENDS)).toEqual([first[2], first[0], first[1]]);
    await wait(page, 5 * MINUTE + 1_000);
    await expect.poll(() => order(page, PLAN_ENDS), { timeout: 15_000 }).toEqual(first); // all three are written to

    // All three got the plan ending message: nobody is left, so the line goes away.
    marks.list = []; // the newest note counts, and the empty chat opened above is newer than these
    for (const id of ['dev', 'kabir', 'meera']) wrote(marks, id, 'ending', 0);
    await today(page, marks);
    await expect(main(page).getByText(/before their plan ends|in the next 7 days/)).toHaveCount(0, { timeout: 15_000 });

    // One is left and has no full mobile number: WhatsApp cannot reach them, so the line stays away.
    marks.list = marks.list.filter((m) => m.kind === 'ending' && m.memberId !== 'meera');
    const meera = server.records.get('member:meera').d;
    put(server, 'member', 'meera', { ...meera, phone: '' });
    await today(page, marks);
    await expect(main(page).getByText(/before their plan ends|in the next 7 days/)).toHaveCount(0, { timeout: 15_000 });
    // After 3 days they all count again, for a plan that still ends.
    await clockTo(page, '2026-10-20T10:30:00+05:30');
    await see(main(page).getByText('3 plans end in the next 7 days', { exact: true }), { timeout: 15_000 });
  });

  test('F592: notes that come late move no row after the desk touched the page', async ({ page }) => {
    const { marks } = await talkGym(page);
    await today(page, marks);
    const first = await order(page, PLAN_ENDS);
    wrote(marks, ID[first[0]], 'other', 60 * MINUTE);
    let go = () => undefined;
    const gate = new Promise((r) => (go = r));
    await page.route(/\/rest\/v1\/rpc\/desk_message_marks/, async (route) => {
      await gate;
      return route.fallback();
    });
    await page.reload();
    await see(stoppedRow(page, ASHA), { timeout: 15_000 });
    await page.mouse.move(180, 400);
    // The scroll command ends before the page has it, so wait until the page felt it (small test 6: the answer came first).
    await page.evaluate(() => window.addEventListener('wheel', () => (window.feltWheel = true), { capture: true, once: true }));
    await page.mouse.wheel(0, 200);
    await page.waitForFunction(() => window.feltWheel === true);
    go();
    await see(main(page).getByTestId('messaged-mark').first(), { timeout: 15_000 });
    expect(await order(page, PLAN_ENDS)).toEqual(first);
  });

  test('a server without the functions: no line, no error, and WhatsApp opens', async ({ page }) => {
    const { marks } = await talkGym(page, { known: false });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await today(page, marks);
    await settle(page); // the answer "no such function" is on the page
    expect(await opensWhatsApp(page, messageLink(page, DEV))).toContain(PHONES[DEV]);
    await settle(page);
    await expect(mark(page)).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(marks.tries).toEqual([]); // nothing is sent to a server that cannot keep it
    expect(errors).toEqual([]);
  });

  test('the demo gym: no line, no error, and nothing is written down', async ({ page }) => {
    await noWhatsApp(page.context());
    const server = await openApp(page);
    const marks = marksOn(server);
    await marks.attach(page.context());
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await startDemo(page);
    await goTo(page, '/attendance/risk');
    // F658: "Message" on this list opens the ready message first.
    await main(page).getByTestId('risk-ready-message').first().click();
    await opensWhatsApp(page, page.getByRole('dialog').getByRole('link', { name: 'Send on WhatsApp' }));
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await settle(page);
    await expect(mark(page)).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect([marks.reads, marks.tries.length]).toEqual([0, 0]);

    // F592: "Messages to send" and the lists on Today are as before: a tap on "Message" changes no number and no order.
    await goTo(page, '/');
    await openTodayRow(page, 'renew');
    const send = main(page).getByText(/(plans? ends?|birthdays?) (in the next 7 days|today)$/);
    await see(send.first(), { timeout: 15_000 });
    const lines = await send.allTextContents();
    const talk = main(page).getByTestId('today-message');
    const people = () => talk.evaluateAll((all) => all.map((a) => a.href));
    const before = await people();
    expect(before.length).toBeGreaterThan(1);
    await opensWhatsApp(page, talk.first());
    await goTo(page, '/members');
    await goTo(page, '/');
    await see(send.first(), { timeout: 15_000 });
    expect(await send.allTextContents()).toEqual(lines);
    expect(await people()).toEqual(before);
    await expect(main(page).getByText(/more (members?|birthday)/)).toHaveCount(0);
    expect([marks.reads, marks.tries.length]).toEqual([0, 0]);
    expect(errors).toEqual([]);
  });

  for (const lost of [false, true]) {
    test(`no answer and then an answer gives one line, ${lost ? 'the server had written it down' : 'the server had nothing'}`, async ({ page }) => {
      const { marks } = await talkGym(page);
      await today(page, marks);
      if (lost) marks.lose = 1;
      else marks.down = true;
      await opensWhatsApp(page, messageLink(page, DEV));
      const plain = /^Ramesh Sharma opened WhatsApp \(today, (9:5\d|10:\d\d) am\)$/;
      await expect(mark(rowOf(page, DEV))).toHaveText(plain); // at once, without an answer
      await expect.poll(() => marks.tries.length).toBe(1);
      expect(marks.list).toHaveLength(lost ? 1 : 0);

      marks.down = false;
      await wait(page, 5 * MINUTE + 1_000); // the panel's next reading first sends what waits
      await expect.poll(() => marks.tries.length, { timeout: 15_000 }).toBe(2);
      expect(marks.tries[1].p_once).toBe(marks.tries[0].p_once);
      expect(Number.isInteger(marks.tries[1].p_ago_s) && marks.tries[1].p_ago_s >= 300).toBe(true);
      await expect.poll(() => marks.list.map((m) => [m.memberId, m.kind])).toEqual([['dev', 'other']]);
      await settle(page);
      await expect(mark(rowOf(page, DEV))).toHaveCount(1);
      await expect(mark(rowOf(page, DEV))).toHaveText(plain);
      // Sent for good: the next reading sends nothing.
      const reads = marks.reads;
      await wait(page, 5 * MINUTE + 1_000);
      await expect.poll(() => marks.reads, { timeout: 15_000 }).toBeGreaterThan(reads);
      expect(marks.tries).toHaveLength(2);
    });
  }
});
