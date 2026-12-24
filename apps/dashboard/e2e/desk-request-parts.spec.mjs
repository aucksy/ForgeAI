// The parts of openspec offline-money-said (R-1183) and request-done-by-hand (R-1182) that verify.md calls PARTLY and
// that only a screen proves. Real taps on the real screens, against the fake gym server (support.mjs):
//  1. R-1183: "Try sending again", "Save as cancelled receipt" and "Remove from this device": the line comes within 2
//     seconds of the refusal, with the totals, and goes within 2 seconds of the button. The member beside her has no
//     line, before and after. With nothing due any more the line still stands.
//  2. R-1183: a plan that ends and a plan that ended: Today, the numbers page, and the messages one by one.
//  3. R-1182: Decline with a plan from before the request; two desks in the same second (the question on the screen);
//     two desks approve one pause and both see it; "said paid by UPI" on a plan that was sold by hand.
// Pictures go to e2e/.results/uat/desk-parts-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import {
  NOW,
  OWNER,
  Refusal,
  TODAY,
  addMember,
  addPlan,
  expectFitsPhone,
  openApp,
  openMember,
  secondPhone,
  see,
  sell,
  sheet,
  signIn,
  startOnlineGym,
  wait,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const HOUR = 3_600_000;
const SETUP = { width: 390, height: 844 };
const PHONE = { width: 360, height: 800 };
const COMPUTER = { width: 1280, height: 900 };
const LINE = '₹2,000 was taken on 17 Oct 2026 on this device, but it is not saved. Do not take it or type it in again. The bar at the top of the page shows why.';
const SHORT = 'A payment or plan of this member is not saved. Open their page first.';
const REQ = '1a2b3c4d-0000-4000-8000-000000000001';

async function shot(page, name, fullPage = true) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/desk-parts-${name}.png`, fullPage, animations: 'disabled' });
}

/** Another page of the panel, with no reload. */
async function go(page, path) {
  await page.evaluate((p) => {
    window.location.hash = p;
  }, path);
}

const plusDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 24 * HOUR).toISOString().slice(0, 10);
const memberId = (server, name) => server.rows('member').find((m) => m.fullName === name).id;
const plansOf = (server, id) => server.rows('membership').filter((m) => m.memberId === id);
const paidBy = (server, id) => server.rows('payment').filter((p) => p.memberId === id);
/** The card with this title (kit SectionTitle wraps the h2 in its own row). */
const card = (page, title) => page.getByRole('main').getByRole('heading', { name: title, exact: true }).locator('xpath=../..');

/** A change made on another device. */
function saveElsewhere(server, k, d) {
  server.version += 1;
  server.records.set(`${k}:${d.id}`, { k, id: d.id, d, x: false, ver: server.version });
}

// ---------------------------------------------------------------- R-1183

const line = (scope) => scope.getByTestId('held-money-line');
const mark = (scope) => scope.getByTestId('held-money-mark');
const bar = (page) => page.getByRole('status').filter({ hasText: 'Not sent:' });

/** While `on`, the server refuses a payment of Rs 2,000 that counts (a cancelled receipt is taken). `n`: how often it did. */
function refuse2000(server) {
  const state = { on: true, n: 0 };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (state.on && fn === 'crm_push' && args.p_records.some((r) => r.k === 'payment' && r.d.amountP === 200_000 && !r.d.voided)) {
      state.n += 1;
      throw new Refusal('TOO_OLD');
    }
    return base(fn, args);
  };
  return state;
}

/** Asha owes Rs 4,000 and Ravi Rs 4,500. Rs 2,000 of Asha was taken with no internet and waits. Ends on her page. */
async function waitingMoney(page) {
  await page.setViewportSize(SETUP);
  const server = await openApp(page);
  const no = refuse2000(server);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '5000', months: '1' });
  await addMember(page, { name: 'Ravi Kumar', phone: '98290 22222' });
  await sell(page, { received: '500' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11001' });
  await sell(page, { received: '1000' });
  // This device's own receipt series must be on the server before the internet goes.
  await expect.poll(() => server.records.has('enquiry:deskseries-1'), { timeout: 20_000 }).toBe(true);
  server.disconnect();
  await wait(page, 16_000); // the panel's own look every 15 seconds finds no internet
  await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 15_000 });
  await page.getByRole('button', { name: 'Collect payment' }).tap();
  const collect = sheet(page, 'Collect payment');
  await collect.getByLabel('Amount received').fill('2000');
  await collect.getByRole('button', { name: 'Save payment' }).tap();
  await expect(collect).toBeHidden({ timeout: 15_000 });
  return { server, no, asha: memberId(server, 'Asha Verma'), ravi: memberId(server, 'Ravi Kumar') };
}

/** The internet comes back and the server refuses the payment. Returns at the moment of the refusal. */
async function refusedNow(page, server, no) {
  server.reconnect();
  await wait(page, 16_000);
  await expect.poll(() => no.n, { timeout: 15_000, intervals: [50] }).toBeGreaterThan(0);
}

for (const way of ['Try sending again', 'Save as cancelled receipt', 'Remove from this device']) {
  test(`R-1183 part: phone: the line and the totals follow a refusal within 2 seconds, and "${way}" takes the line away within 2 seconds`, async ({ page }) => {
    test.setTimeout(180_000);
    const { server, no, asha, ravi } = await waitingMoney(page);
    await page.setViewportSize(PHONE);
    await go(page, '/money/dues');
    const main = page.getByRole('main');
    await see(main.getByText('Ravi Kumar'), { timeout: 15_000 });
    // It waits: it counts as paid (she owes 2,000 and he 4,500), and nobody has a line.
    await expect(main).toContainText('₹6,500', { timeout: 15_000 });
    await expect(line(page)).toHaveCount(0);
    await expect(bar(page)).toHaveCount(0);

    await refusedNow(page, server, no);
    await expect(line(main)).toHaveText([LINE], { timeout: 2_000 }); // one line for two members
    await expect(main).toContainText('₹8,500', { timeout: 2_000 }); // the total due: 4,000 + 4,500, with no reload
    await expectFitsPhone(page, 'on Dues with a line on one of two members');
    await shot(page, `phone-dues-${way.split(' ')[0].toLowerCase()}`);
    await go(page, `/members/${ravi}`);
    await see(page.getByRole('heading', { name: 'Ravi Kumar', exact: true }), { timeout: 15_000 });
    await expect(line(page)).toHaveCount(0);
    await go(page, `/members/${asha}`);
    await expect(line(main)).toHaveText(LINE, { timeout: 15_000 });

    if (way === 'Remove from this device') {
      // The Rs 4,000 that she owed is paid at another desk: nothing is due, and the line still stands.
      const [first] = paidBy(server, asha);
      saveElsewhere(server, 'payment', { ...first, id: 'paid-elsewhere', receiptNo: '2026-27/0099', amountP: 400_000, requestId: null });
      await wait(page, 16_000);
      await expect(main).toContainText('Fully paid', { timeout: 15_000 });
      await expect(line(main)).toHaveText(LINE);
      await shot(page, 'phone-nothing-due-and-the-line');
    }
    if (way === 'Try sending again') no.on = false;

    const button = bar(page).getByRole('button', { name: way });
    await see(button);
    await shot(page, `phone-bar-${way.split(' ')[0].toLowerCase()}`, false);
    await button.tap();
    if (way === 'Remove from this device') await bar(page).getByRole('button', { name: 'Yes, remove it' }).tap();
    await expect(line(page)).toHaveCount(0, { timeout: 2_000 });
    await expect(bar(page)).toHaveCount(0);

    const two = paidBy(server, asha).filter((p) => p.amountP === 200_000).map((p) => p.voided);
    expect(two).toEqual({ 'Try sending again': [false], 'Save as cancelled receipt': [true], 'Remove from this device': [] }[way]);
    await expect(main).toContainText({ 'Try sending again': '₹2,000', 'Save as cancelled receipt': '₹4,000', 'Remove from this device': 'Fully paid' }[way]);
  });
}

test('R-1183 part: phone and computer: a plan that ends and a plan that ended: Today, the numbers page and the messages one by one mark her, not him', async ({ page }) => {
  test.setTimeout(240_000);
  const { server, no, asha, ravi } = await waitingMoney(page);
  await refusedNow(page, server, no);
  await expect(line(page.getByRole('main'))).toHaveText(LINE, { timeout: 15_000 });
  const main = page.getByRole('main');
  for (const plan of [
    { name: 'ending', chip: /^Expiring/, title: /^Plan ending/, startsOn: plusDays(TODAY, -28), endsOn: plusDays(TODAY, 2) },
    { name: 'ended', chip: /^Expired/, title: /^Plan ended/, startsOn: plusDays(TODAY, -33), endsOn: plusDays(TODAY, -3) },
  ]) {
    for (const id of [asha, ravi]) saveElsewhere(server, 'membership', { ...plansOf(server, id)[0], startsOn: plan.startsOn, endsOn: plan.endsOn });
    await wait(page, 16_000);
    for (const size of [{ name: 'phone', box: PHONE }, { name: 'computer', box: COMPUTER }]) {
      await page.setViewportSize(size.box);
      await go(page, '/');
      const talk = card(page, 'Talk to these members');
      await see(talk.getByText('Ravi Kumar'), { timeout: 15_000 });
      await expect(talk).toContainText(plan.name === 'ended' ? 'Monthly · expired' : 'Monthly · ends');
      await expect(talk.getByText('Asha Verma')).toHaveCount(1);
      await expect(mark(talk)).toHaveText([SHORT]);
      await shot(page, `${size.name}-${plan.name}-today`);

      // 1 to 31 October holds both days.
      await go(page, '/numbers/renewals/2026-10-01_2026-10-31');
      await see(main.getByText('Ravi Kumar'), { timeout: 15_000 });
      await expect(main).toContainText(plan.name === 'ended' ? 'Monthly · ended' : 'Monthly · ends');
      await expect(main.getByText('Asha Verma')).toHaveCount(1);
      await expect(mark(main)).toHaveText([SHORT]);
      if (size.name === 'phone') await expectFitsPhone(page, `on the numbers page, ${plan.name}`);
      await shot(page, `${size.name}-${plan.name}-numbers`);

      await go(page, '/members');
      await main.getByRole('button', { name: plan.chip }).click();
      await page.getByRole('button', { name: 'WhatsApp all 2, one by one' }).click();
      const queue = page.getByRole('dialog', { name: plan.title });
      const seen = [];
      for (const n of [1, 2]) {
        const head = queue.getByText(new RegExp(`^${n} of 2: `));
        await see(head);
        const hers = (await head.textContent()).includes('Asha Verma');
        seen.push(hers);
        // Hers: the mark, and only the way to her page. His: no mark, and the message as always.
        await expect(mark(queue)).toHaveCount(hers ? 1 : 0);
        await expect(queue.getByTestId('held-open-page')).toHaveCount(hers ? 1 : 0);
        await expect(queue.getByRole('link', { name: 'Send on WhatsApp' })).toHaveCount(hers ? 0 : 1);
        if (hers) {
          await expect(mark(queue)).toHaveText(SHORT);
          await shot(page, `${size.name}-${plan.name}-message`, false);
        }
        await queue.getByRole('button', { name: n === 1 ? 'Skip' : 'Done', exact: true }).click();
      }
      expect(seen.sort()).toEqual([false, true]);
      await expect(queue).toBeHidden();
    }
  }
});

// ---------------------------------------------------------------- R-1182

const RENEW_ASK = 'Asha Verma already has a newer plan: Monthly, until 16 Nov 2026. Did this answer the request?';
const row = (page) => page.locator(`[data-request-row="${REQ}"]`);
const ask = (page) => row(page).getByTestId('plan-request-ask');

/** The plan requests of the gym server with 0182, for one member with one request. */
function planRequests(server) {
  const state = { rows: [], decided: [] };
  const close = (r, sold, by) =>
    Object.assign(r, { status: 'approved', decidedAt: NOW.getTime() + 60_000, decidedBy: by, membershipId: sold.id, startsOn: sold.startsOn, endsOn: sold.endsOn });
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_plan_requests') return state.rows.map((r) => ({ ...r }));
    if (fn === 'owner_decide_plan_request') {
      state.decided.push({ decision: args.p_decision, plan: args.p_membership });
      const r = state.rows.find((x) => x.id === args.p_request);
      if (!r) throw new Refusal('GONE');
      if (r.status !== 'pending') {
        if (r.status !== args.p_decision) throw new Refusal('ALREADY_DECIDED');
        return { ...r };
      }
      const by = server.who(args.p_key).name;
      if (args.p_decision === 'declined') return { ...Object.assign(r, { status: 'declined', decidedAt: NOW.getTime() + 60_000, decidedBy: by }) };
      const sold = plansOf(server, r.rosterId).find((m) => m.id === args.p_membership && !m.cancelled);
      const done = sold && (r.kind === 'freeze' ? (sold.notes ?? '').includes(`app #${r.id.slice(0, 8)}`) : sold.requestId === r.id || sold.createdAt > r.createdAt);
      if (!done) throw new Refusal('NOT_DONE');
      return { ...close(r, sold, by) };
    }
    if (fn !== 'crm_push') return base(fn, args);
    const before = new Set(server.rows('membership').map((m) => m.id));
    const out = base(fn, args);
    // 0182: a new plan of hers closes her open renewal.
    for (const sold of server.rows('membership').filter((m) => !before.has(m.id))) {
      const r = state.rows.find((x) => x.kind === 'renew' && x.status === 'pending' && x.rosterId === sold.memberId);
      if (r) close(r, sold, server.who(args.p_key).name);
    }
    return out;
  };
  return state;
}

/** An online gym with one plan (Monthly, Rs 1,500) and Asha. Ends on her page. */
async function requestGym(page) {
  await page.setViewportSize(SETUP);
  const server = await openApp(page);
  server.pinServer = true; // the owner signs in on a second device with the PIN
  const reqs = planRequests(server);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11001' });
  const asha = memberId(server, 'Asha Verma');
  const asks = (o = {}) =>
    reqs.rows.push({
      id: REQ, kind: 'renew', from: null, to: null, planId: server.rows('plan')[0].id, planName: 'Monthly', status: 'pending', createdAt: NOW.getTime() - HOUR,
      decidedAt: null, rosterId: asha, memberName: 'Asha Verma', decidedBy: null, membershipId: null, startsOn: null, endsOn: null, ...o,
    });
  return { server, reqs, asha, asks };
}

/** Today, read fresh from the server, on a phone of 360. */
async function freshToday(page) {
  await page.setViewportSize(PHONE);
  await go(page, '/');
  await page.reload();
  await see(row(page), { timeout: 15_000 });
}

test('R-1182 part: phone: Decline with a plan from before the request brings no question', async ({ page }) => {
  test.setTimeout(120_000);
  const { server, reqs, asha, asks } = await requestGym(page);
  await sell(page, { received: '1500' });
  const at = NOW.getTime() - 72 * HOUR;
  saveElsewhere(server, 'membership', { ...plansOf(server, asha)[0], startsOn: '2026-10-14', endsOn: '2026-11-13', createdAt: at, updatedAt: at });
  asks();
  await freshToday(page);
  await row(page).getByTestId('plan-request-decline').tap();
  // One tap is enough: a question would keep the request open.
  await expect(row(page)).toContainText('Declined by Ramesh Sharma.', { timeout: 15_000 });
  await expect(ask(page)).toHaveCount(0);
  expect(reqs.decided).toEqual([{ decision: 'declined', plan: null }]);
  expect(plansOf(server, asha)).toHaveLength(1);
  await shot(page, 'phone-declined-old-plan');
});

test('R-1182 part: phone: another desk sells in the same second as Approve: the question stands on the screen, and one plan exists', async ({ page }) => {
  test.setTimeout(120_000);
  const { server, asha, asks } = await requestGym(page);
  asks();
  await freshToday(page);
  // The sale of the other desk reaches the server just before the sale of this Approve, which is then refused as old.
  let raced = 0;
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    const mine = fn === 'crm_push' ? args.p_records.find((r) => r.k === 'membership' && r.d.requestId === REQ) : null;
    if (mine) {
      raced += 1;
      if (raced === 1) saveElsewhere(server, 'membership', { ...mine.d, id: 'sold-there', requestId: 'press-there', createdAt: NOW.getTime(), updatedAt: NOW.getTime() });
    }
    return base(fn, args);
  };
  await row(page).getByTestId('plan-request-approve').tap();
  await expect(ask(page)).toContainText(RENEW_ASK, { timeout: 15_000 });
  await expect(ask(page).getByTestId('plan-request-close')).toHaveText('Yes, close the request');
  await expect(ask(page).getByTestId('plan-request-again')).toHaveText('No, sell one more plan');
  expect(raced).toBe(1); // it was tried once, refused, and not sent again
  expect(plansOf(server, asha).map((m) => m.id)).toEqual(['sold-there']);
  await expectFitsPhone(page, 'on Today with the question after a race');
  await shot(page, 'phone-two-desks-question');
  await ask(page).getByTestId('plan-request-close').tap();
  await expect(row(page)).toContainText('Renewed by Ramesh Sharma: 17 Oct 2026 - 16 Nov 2026.', { timeout: 15_000 });
  expect(plansOf(server, asha)).toHaveLength(1);
});

test('R-1182 part: phone: two desks approve one pause at the same second: 7 days, and both see it as approved', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const { server, asha, asks } = await requestGym(page);
  await sell(page, { received: '1500' });
  asks({ kind: 'freeze', from: '2026-10-20', to: '2026-10-26', planId: null, planName: null });
  const other = await secondPhone(browser, server);
  await signIn(other, OWNER.phone, OWNER.pin);
  await freshToday(other);
  await freshToday(page);

  // The other desk has read the plan and sends its 7 days; the save is held until this desk has finished.
  let release;
  const go2 = new Promise((r) => {
    release = r;
  });
  let held = 0;
  await other.route('**/rest/v1/rpc/crm_push', async (route) => {
    if (held === 0 && (route.request().postData() ?? '').includes(`app #${REQ.slice(0, 8)}`)) {
      held += 1;
      await go2;
    }
    await route.fallback();
  });
  await row(other).getByTestId('plan-request-approve').tap();
  await expect.poll(() => held, { timeout: 15_000 }).toBe(1);
  await row(page).getByTestId('plan-request-approve').tap();
  const words = 'Paused by Ramesh Sharma. Plan now ends 23 Nov 2026.';
  await expect(row(page)).toContainText(words, { timeout: 15_000 });
  release();
  await expect(row(other)).toContainText(words, { timeout: 15_000 });
  for (const p of [page, other]) {
    await expect(row(p).getByRole('button')).toHaveCount(0);
    await expect(row(p).getByRole('alert')).toHaveCount(0);
  }
  const [plan] = plansOf(server, asha);
  expect(plan.endsOn).toBe('2026-11-23');
  expect(plan.notes.split(`app #${REQ.slice(0, 8)}`)).toHaveLength(2); // one time
  await shot(page, 'phone-pause-this-desk');
  await shot(other, 'phone-pause-other-desk');
});

test('R-1182 part: phone: said paid by UPI on a plan that was sold by hand: Save payment, then Done, one receipt', async ({ page }) => {
  test.setTimeout(180_000);
  const { server, reqs, asha, asks } = await requestGym(page);
  asks();
  await openMember(page, 'Asha Verma');
  await sell(page, {}); // by hand, nothing collected
  const [plan] = plansOf(server, asha);
  expect(reqs.rows[0]).toMatchObject({ status: 'approved', membershipId: plan.id });
  expect(plan.requestId).not.toBe(REQ);

  const money = {
    id: 'pr_partsupi0000000001', kind: 'renew', memberId: asha, ref: REQ, amountP: 150000, label: 'Monthly', note: 'Renew Monthly', upiId: 'shaktigym@okhdfc', payee: 'Shakti Gym',
    provider: null, providerName: null, testMode: false, url: null, status: 'open', failed: false, paidP: 0, method: null, paymentId: null, paidAt: null, late: false,
    receiptNo: null, recorded: false, createdAt: '2026-10-17T04:00:00.000Z', expiresAt: null, said: true,
  };
  const told = [];
  let lose = true;
  await page.context().route('**/api/switches', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: false, joinPay: true, aiCharge: false }) }),
  );
  await page.route('**/api/pay/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
    const json = (o, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
    if (path === 'desk') return json({ connectOn: true, testMode: false, canManage: true, providers: [], switches: { ready: true, app: true, web: true } });
    if (path === 'renews') return json({ renews: [money] });
    if (path === 'joins') return json({ joins: [] });
    if (path === 'paid') return json({ paid: [], shopPaid: [] });
    if (path === 'recorded') {
      if (lose) {
        lose = false;
        return json({ error: 'LOST' }, 503); // the answer after "Save payment" is lost, so Done has work to do
      }
      const body = route.request().postDataJSON();
      told.push(body);
      Object.assign(money, { status: 'paid', method: 'upi', paidP: body.amountP, paidAt: '2026-10-17T06:00:00.000Z', recorded: true, receiptNo: body.receiptNo || null });
      return json({ request: money });
    }
    return json({ on: false, why: 'NOT_READY' });
  });

  await freshToday(page);
  const r = row(page);
  await expect(r).toContainText('Said paid by UPI ₹1,500, check it', { timeout: 15_000 });
  await expect(r).toContainText('Renewed by Ramesh Sharma: 17 Oct 2026 - 16 Nov 2026. Check your bank or UPI app. If the money is there, tap Save payment.');
  expect(paidBy(server, asha)).toEqual([]);
  await expectFitsPhone(page, 'on Today with Save payment on a hand-sold plan');
  await shot(page, 'phone-upi-hand-sold');
  await r.getByRole('button', { name: 'Save payment: Asha Verma' }).tap();
  await expect(r).toContainText('This payment is saved, so there is nothing to collect.', { timeout: 15_000 });
  await expect(r.getByRole('button', { name: 'Save payment: Asha Verma' })).toHaveCount(0);
  await r.getByRole('button', { name: 'Done: Asha Verma' }).tap();
  await expect(r).toContainText('Paid online, so there is nothing to collect.', { timeout: 15_000 });
  await expect(r.getByRole('button')).toHaveCount(0);
  const receipts = paidBy(server, asha);
  expect(receipts).toHaveLength(1);
  expect(receipts[0]).toMatchObject({ amountP: 150000, method: 'upi', membershipId: plan.id, requestId: `pay-${money.id}` });
  expect(told).toHaveLength(1);
  expect(told[0]).toMatchObject({ id: money.id, method: 'upi', amountP: 150000, receiptNo: receipts[0].receiptNo });
  expect(plansOf(server, asha)).toHaveLength(1);
  await shot(page, 'phone-upi-hand-sold-done');
});

// ---------------------------------------------------------------- R-1203 (F384)

const rowOf = (page, id) => page.locator(`[data-request-row="${id}"]`);
const oldDue = (page, id) => rowOf(page, id).getByTestId('plan-request-old-due');

/** A payment company that is connected, with these renewal payments; the receipts job claims and records them. */
async function paidOnline(page, renews) {
  await page.context().route('**/api/switches', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: false, joinPay: true, aiCharge: false }) }),
  );
  await page.route('**/api/pay/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
    const body = route.request().postDataJSON() ?? {};
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    const pay = renews.find((r) => r.id === body.id);
    if (path === 'desk') {
      return json({
        connectOn: true, testMode: false, canManage: true,
        providers: [{ id: 'razorpay', name: 'Razorpay', fields: [], oauth: false, connection: { provider: 'razorpay', mode: 'live', testMode: false, via: 'keys', hint: '3456', on: true, offReason: '', connectedAt: '2026-10-01T04:00:00.000Z' } }],
        switches: { ready: true, app: true, web: true },
      });
    }
    if (path === 'renews') return json({ renews });
    if (path === 'joins') return json({ joins: [] });
    if (path === 'paid') return json({ paid: renews.filter((r) => !r.recorded), shopPaid: [] });
    if (path === 'check') return json({ request: pay, refunded: false });
    if (path === 'claim') return json(pay.recorded ? { taken: true, recorded: true, request: pay } : { token: `lease-${pay.id}`, request: pay });
    if (path === 'recorded') return json({ request: Object.assign(pay, { recorded: true, receiptNo: body.receiptNo || null }) });
    return json({ on: false, why: 'NOT_READY' });
  });
}

for (const size of [{ name: 'phone', box: PHONE }, { name: 'computer', box: { width: 1280, height: 800 } }]) {
  test(`R-1203 ${size.name}: a renewal request says what is owed on an old plan, and never "nothing to collect"`, async ({ page }) => {
    test.setTimeout(180_000);
    const MEENA = '1a2b3c4d-0000-4000-8000-000000000011';
    const ASHA = '1a2b3c4d-0000-4000-8000-000000000012';
    const DECLINED = '1a2b3c4d-0000-4000-8000-000000000013';
    await page.addInitScript(() => localStorage.setItem('forgeai.theme.v1', 'dark'));
    await page.setViewportSize(SETUP);
    const server = await openApp(page);
    const reqs = planRequests(server);
    await startOnlineGym(page);
    await addPlan(page, { name: 'Starter', price: '2000', months: '1' });
    await addMember(page, { name: 'Meena Joshi', phone: '98290 11001' });
    await sell(page, { received: '1000' });
    await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
    await addMember(page, { name: 'Asha Verma', phone: '98290 11002' });
    const meena = memberId(server, 'Meena Joshi');
    // Her Starter was sold a month ago and has ended: it does not answer the request of today.
    const MONTH_AGO = NOW.getTime() - 30 * 24 * HOUR;
    const [starter] = plansOf(server, meena);
    saveElsewhere(server, 'membership', { ...starter, startsOn: plusDays(TODAY, -31), endsOn: plusDays(TODAY, -2), createdAt: MONTH_AGO, updatedAt: MONTH_AGO });
    const monthly = server.rows('plan').find((p) => p.name === 'Monthly');
    const asks = (id, name, o = {}) =>
      reqs.rows.push({
        id, kind: 'renew', from: null, to: null, planId: monthly.id, planName: 'Monthly', status: 'pending', createdAt: NOW.getTime() - HOUR,
        decidedAt: null, rosterId: memberId(server, name), memberName: name, decidedBy: null, membershipId: null, startsOn: null, endsOn: null, ...o,
      });
    asks(MEENA, 'Meena Joshi');
    asks(ASHA, 'Asha Verma');
    asks(DECLINED, 'Meena Joshi', { status: 'declined', decidedAt: NOW.getTime() - HOUR / 2, decidedBy: 'Ramesh Sharma' });
    const money = {
      id: 'pr_olddue00000000001', kind: 'renew', memberId: meena, ref: MEENA, amountP: 150000, label: 'Monthly', note: 'Renew Monthly', upiId: null, payee: 'Shakti Gym',
      provider: 'razorpay', providerName: 'Razorpay', testMode: false, url: 'https://rzp.io/i/renewtest', status: 'paid', failed: false, paidP: 150000, method: 'upi',
      paymentId: 'pay_OLDDUE01', paidAt: '2026-10-17T04:20:00.000Z', late: false, receiptNo: null, recorded: false, createdAt: '2026-10-17T04:00:00.000Z', expiresAt: null, said: false,
    };
    await paidOnline(page, [money]);
    await page.setViewportSize(size.box);
    await go(page, '/');
    await page.reload();

    // Waiting: her line, and no line for Asha, who owes nothing, or for the declined request.
    const r = rowOf(page, MEENA);
    await see(r, { timeout: 15_000 });
    await expect(r).toContainText('Paid ₹1,500 online', { timeout: 15_000 });
    await expect(oldDue(page, MEENA)).toHaveText('They still owe ₹1,000 on Starter.');
    await see(oldDue(page, MEENA));
    await expect(oldDue(page, ASHA)).toHaveCount(0);
    await expect(rowOf(page, DECLINED)).toContainText('Declined by Ramesh Sharma.');
    await expect(oldDue(page, DECLINED)).toHaveCount(0);
    if (size.name === 'phone') await expectFitsPhone(page, 'on Today with old money in a request');
    await shot(page, `${size.name}-old-due-waiting`);

    // Approved, and her online payment is the receipt of the new plan: the old money is still asked for.
    await r.getByTestId('plan-request-approve').click();
    await expect(r).toContainText('Paid online. This plan is paid in full.', { timeout: 15_000 });
    await expect(oldDue(page, MEENA)).toHaveText('They still owe ₹1,000 on Starter.');
    await expect.poll(() => paidBy(server, meena).map((p) => p.amountP).sort(), { timeout: 15_000 }).toEqual([100000, 150000]);
    await expect(r).not.toContainText('nothing to collect');
    await expect(oldDue(page, MEENA)).toHaveText('They still owe ₹1,000 on Starter.');
    expect(plansOf(server, meena)).toHaveLength(2);
    // Asha's new plan is not paid, and it is no old plan of hers.
    await rowOf(page, ASHA).getByTestId('plan-request-approve').click();
    await expect(rowOf(page, ASHA)).toContainText('Collect the fee at the desk.', { timeout: 15_000 });
    await expect(oldDue(page, ASHA)).toHaveCount(0);
    await see(oldDue(page, MEENA));
    if (size.name === 'phone') await expectFitsPhone(page, 'on Today with an approved request and old money');
    await shot(page, `${size.name}-old-due-approved`);

    // One more old plan: the sum, and how many plans.
    saveElsewhere(server, 'membership', {
      ...starter, id: 'older-plan', requestId: null, planName: 'Morning', priceP: 80000, listPriceP: 80000, startsOn: plusDays(TODAY, -62), endsOn: plusDays(TODAY, -33), createdAt: MONTH_AGO, updatedAt: MONTH_AGO,
    });
    await page.reload();
    await expect(oldDue(page, MEENA)).toHaveText('They still owe ₹1,800 on 2 other plans.', { timeout: 15_000 });
    await see(oldDue(page, MEENA));
    await shot(page, `${size.name}-old-due-two-plans`);
  });
}
