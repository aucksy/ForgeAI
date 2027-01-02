// The parts of openspec offline-money-said (R-1183) and request-done-by-hand (R-1182) that verify.md calls PARTLY and
// that only a screen proves. Real taps on the real screens, against the fake gym server (support.mjs):
//  1. R-1183: "Try sending again", "Save as cancelled receipt" and "Remove from this device": the line comes within 2
//     seconds of the refusal, with the totals, and goes within 2 seconds of the button. The member beside her has no
//     line, before and after. With nothing due any more the line still stands.
//  2. R-1183: a plan that ends and a plan that ended: Today, the numbers page, and the messages one by one.
//  3. R-1182: Decline with a plan from before the request; two desks in the same second (the question on the screen);
//     two desks approve one pause and both see it; "said paid by UPI" on a plan that was sold by hand.
//  4. R-1203: old money offline, at the front desk and for a trainer, in the renew form with two old plans, and beside more
//     money than the plan costs. R-1201: the WhatsApp box on a freeze. The import when its preview fails.
// Pictures go to e2e/.results/uat/desk-parts-*.png (CI keeps them as "dashboard-uat-pictures").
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
  installQuestions,
  openApp,
  openMember,
  openRequests,
  secondPhone,
  see,
  sell,
  sellTo,
  sheet,
  signIn,
  startOnlineGym,
  wait,
} from './support.mjs';
import { openTodayRow } from './support.mjs';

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
      const talk = await openTodayRow(page, 'renew');
      await see(talk.getByText('Ravi Kumar'), { timeout: 15_000 });
      // Run 51554285121: the look at 16 seconds was lost on a slow machine. The panel looks again 15 seconds later.
      const words = plan.name === 'ended' ? 'Monthly · expired' : 'Monthly · ends';
      await expect(async () => {
        if (!(await talk.textContent()).includes(words)) await wait(page, 16_000);
        await expect(talk).toContainText(words, { timeout: 2_000 });
      }).toPass({ timeout: 40_000 });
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
        const head = queue.getByText(`${n} of 2`, { exact: true });
        await see(head);
        const hers = (await queue.getByText('Asha Verma', { exact: true }).count()) === 1; // the name has its own line (F687)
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
async function requestGym(page, { pin = true } = {}) {
  await page.setViewportSize(SETUP);
  const server = await openApp(page);
  server.pinServer = pin; // the owner signs in on a second device with the PIN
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
  await openRequests(page, 'plan-request');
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
  expect(plan.freezes.map((f) => [f.from, f.to, f.app])).toEqual([['2026-10-20', '2026-10-26', true]]); // R-1201: the days that she asked for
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
    await openRequests(page, 'plan-request');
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
    await openRequests(page, 'plan-request');
    await expect(oldDue(page, MEENA)).toHaveText('They still owe ₹1,800 on 2 other plans.', { timeout: 15_000 });
    await see(oldDue(page, MEENA));
    await shot(page, `${size.name}-old-due-two-plans`);
  });
}

/** Asha owes ₹1,000 on Starter, which ended 2 days ago, and asks in the app to renew Monthly. */
async function oldDueGym(page) {
  const g = await requestGym(page, { pin: false });
  await sell(page, { received: '500' });
  const at = NOW.getTime() - 30 * 24 * HOUR;
  const old = { ...plansOf(g.server, g.asha)[0], planName: 'Starter', startsOn: plusDays(TODAY, -31), endsOn: plusDays(TODAY, -2), createdAt: at, updatedAt: at };
  saveElsewhere(g.server, 'membership', old);
  g.asks();
  return { ...g, old };
}

test('R-1203 part: phone: the internet goes while the card is open: the old money still stands, from the records of this device', async ({ page }) => {
  test.setTimeout(180_000);
  const { server } = await oldDueGym(page);
  // This device's own receipt series must be on the server before the internet goes.
  await expect.poll(() => server.records.has('enquiry:deskseries-1'), { timeout: 20_000 }).toBe(true);
  await freshToday(page);
  await expect(oldDue(page, REQ)).toHaveText('They still owe ₹1,000 on Starter.', { timeout: 15_000 });

  server.disconnect();
  await wait(page, 16_000); // the panel's own look every 15 seconds finds no internet
  await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 15_000 });
  await wait(page, 61_000); // and the look for new requests fails
  await expect(oldDue(page, REQ)).toHaveText('They still owe ₹1,000 on Starter.');
  await see(oldDue(page, REQ));
  await shot(page, 'phone-old-due-offline');

  // ₹400 taken on this device with no internet: the line counts it at once.
  await openMember(page, 'Asha Verma');
  await page.getByRole('button', { name: 'Collect payment' }).tap();
  const collect = sheet(page, 'Collect payment');
  await collect.getByLabel('Amount received').fill('400');
  await collect.getByRole('button', { name: 'Save payment' }).tap();
  await expect(collect).toBeHidden({ timeout: 15_000 });
  await go(page, '/');
  await expect(oldDue(page, REQ)).toHaveText('They still owe ₹600 on Starter.', { timeout: 15_000 });
});

test('R-1203 part: phone: the front desk and a trainer read the same line, and no gym total', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const { server } = await oldDueGym(page);
  const TRAINER = { name: 'Tara Singh', phone: '98290 77777' };
  const qs = installQuestions(server);
  qs.on = true;
  qs.trainers.add(TRAINER.name);
  await addDeskPerson(page);
  await addDeskPerson(page, TRAINER);
  for (const [who, person] of [['desk', DESK], ['trainer', TRAINER]]) {
    const other = await secondPhone(browser, server);
    await other.setViewportSize(PHONE);
    await signIn(other, person.phone, SIGN_IN_CODE);
    await openRequests(other, 'plan-request');
    await see(row(other), { timeout: 15_000 });
    await expect(oldDue(other, REQ)).toHaveText('They still owe ₹1,000 on Starter.', { timeout: 15_000 });
    // The only amount in the row is hers.
    expect((await row(other).innerText()).match(/₹[\d,.]*\d/g)).toEqual(['₹1,000']);
    await expectFitsPhone(other, `on Today as ${who} with old money in a request`);
    await shot(other, `phone-old-due-${who}`);
  }
});

test('R-1203 part: phone: an old plan with the name of the new one, and two old plans in the renew form', async ({ page }) => {
  test.setTimeout(180_000);
  const { server, asha, old } = await oldDueGym(page);
  saveElsewhere(server, 'membership', { ...old, planName: 'Monthly' });
  await freshToday(page);
  await expect(oldDue(page, REQ)).toHaveText('They still owe ₹1,000 on Monthly (from 16 Sep 2026).', { timeout: 15_000 });

  saveElsewhere(server, 'membership', { ...old, id: 'older-plan', requestId: null, planName: 'Morning', priceP: 80000, listPriceP: 80000, startsOn: plusDays(TODAY, -62), endsOn: plusDays(TODAY, -33) });
  await go(page, `/members/${asha}`);
  await page.reload();
  await see(page.getByRole('heading', { name: 'Asha Verma', exact: true }), { timeout: 15_000 });
  await page.getByRole('button', { name: /^(Sell membership|Renew)$/ }).first().tap();
  const sale = page.getByRole('dialog', { name: /^(Sell|Renew) membership$/ });
  await sellTo(sale, 'payment');
  await sale.getByLabel('Received now').fill('1500');
  await expect(sale.getByTestId('sale-other-due')).toHaveText('Still due on their other plans₹1,800');
  await see(sale.getByTestId('sale-other-due'));
  await shot(page, 'phone-renew-two-old-plans', false);
  await sellTo(sale, 'check');
  await expect(sale.getByTestId('r978-check-other-due')).toContainText('Still due on their other plans');
  await expect(sale.getByTestId('r978-check-other-due')).toContainText('₹1,800');
  await see(sale.getByTestId('r978-check-other-due'));
  await shot(page, 'phone-renew-two-old-plans-check', false);
});

test('R-1203 part: phone: more money online than the plan costs is not given back while another plan has money due', async ({ page }) => {
  test.setTimeout(180_000);
  const { server, asha, old } = await oldDueGym(page);
  await paidOnline(page, [{
    id: 'pr_overpaid0000000001', kind: 'renew', memberId: asha, ref: REQ, amountP: 200000, label: 'Monthly', note: 'Renew Monthly', upiId: null, payee: 'Shakti Gym',
    provider: 'razorpay', providerName: 'Razorpay', testMode: false, url: 'https://rzp.io/i/renewtest', status: 'paid', failed: false, paidP: 200000, method: 'upi',
    paymentId: 'pay_OVERPAID01', paidAt: '2026-10-17T04:20:00.000Z', late: false, receiptNo: null, recorded: false, createdAt: '2026-10-17T04:00:00.000Z', expiresAt: null, said: false,
  }]);
  const stuck = card(page, 'Paid online, receipt not made');
  const words = (due, extra) => `Only ${due} is due on this plan, so ${extra} is extra`;
  const KEEP = '. They also owe money on another plan, so do not give it back yet.';
  /** The top bar's Refresh looks for online payments again, once the records are on the page (r950-renewpay-uat). */
  const lookAgain = async () => {
    await expect(row(page)).toContainText('Renewed by Ramesh Sharma', { timeout: 15_000 });
    const refresh = page.getByTestId('panel-refresh').getByRole('button').first();
    if (await refresh.count()) await refresh.click();
    await see(stuck, { timeout: 20_000 });
  };
  /** Her other plan was changed on another device. */
  const change = async (o) => {
    saveElsewhere(server, 'membership', { ...old, ...o });
    await freshToday(page);
    await lookAgain();
  };
  await freshToday(page);
  await expect(row(page)).toContainText('Paid ₹2,000 online', { timeout: 15_000 });
  await row(page).getByTestId('plan-request-approve').tap();
  await lookAgain();
  await expect(stuck).toContainText(words('₹1,500', '₹500') + KEEP, { timeout: 20_000 });
  await expect(stuck).not.toContainText('give it back to them');
  await expectFitsPhone(page, 'on Today with more money than the plan costs');
  await shot(page, 'phone-extra-money-old-plan');

  // The other plan is booked and has not started: she still has to pay it.
  const monthly = plansOf(server, asha).find((m) => m.requestId === REQ);
  await change({ planName: 'Quarterly', startsOn: plusDays(TODAY, 60), endsOn: plusDays(TODAY, 150) });
  await stuck.getByLabel('Save it to').selectOption(monthly.id);
  await expect(stuck).toContainText(words('₹1,500', '₹500') + KEEP);

  // No other plan with money due: the extra goes back to her.
  await change({ cancelled: true });
  await expect(stuck).toContainText(`${words('₹1,500', '₹500')}: give it back to them.`, { timeout: 15_000 });
  await expect(stuck).not.toContainText('They also owe');
  expect(paidBy(server, asha).map((p) => p.amountP)).toEqual([50000]); // looked at, nothing saved
});

// ---------------------------------------------------------------- R-1201: the WhatsApp box of a member on a freeze

test('R-1201 part: phone: the WhatsApp box offers "Haven’t seen you" before a freeze, and not on it', async ({ page }) => {
  test.setTimeout(120_000);
  const { server, asha } = await requestGym(page);
  await sell(page, { received: '1500' });
  // Asha last came 15 days ago, on a plan that runs for months. Meera comes each day, so the register is in use.
  saveElsewhere(server, 'membership', { ...plansOf(server, asha)[0], startsOn: plusDays(TODAY, -120), endsOn: plusDays(TODAY, 200) });
  const member = { ...server.rows('member').find((m) => m.id === asha), joinedOn: plusDays(TODAY, -120) };
  saveElsewhere(server, 'member', member);
  saveElsewhere(server, 'member', { ...member, id: 'mem-meera', fullName: 'Meera Iyer', phone: '+919829011002' });
  const came = (id, days) => days.forEach((n) => {
    const day = plusDays(TODAY, -n);
    saveElsewhere(server, 'visit', { id: `visit-${id}-${n}`, gymId: server.gym.gymId, memberId: id, visitedOn: day, checkedInAt: Date.parse(`${day}T07:00:00+05:30`), source: 'desk' });
  });
  came(asha, [15, 17, 19, 21, 23, 25]);
  came('mem-meera', Array.from({ length: 27 }, (_, n) => n)); // each day: a gym where nobody came for days was closed (R-1364)
  await page.setViewportSize(PHONE);
  await page.reload();
  await see(page.getByRole('heading', { name: 'Asha Verma', exact: true }), { timeout: 15_000 });

  const box = sheet(page, 'Message Asha Verma');
  const kind = (name) => box.getByRole('button', { name, exact: true });
  const openBox = async () => {
    await page.getByRole('main').getByRole('button', { name: 'Message', exact: true }).first().tap();
    await see(box.getByTestId('notice-whatsapp-one'));
  };
  await openBox();
  await see(kind('Welcome'));
  await see(kind('Haven’t seen you'));
  await shot(page, 'phone-whatsapp-before-freeze', false);
  await box.getByRole('button', { name: 'Close' }).first().tap();
  await expect(box).toBeHidden();

  await page.getByRole('button', { name: 'Freeze / extra days' }).first().tap();
  const f = sheet(page, 'Freeze / extra days');
  await f.getByRole('button', { name: 'Add 7 days' }).tap();
  await expect(f).toBeHidden();
  await openBox();
  // Only "Welcome" is left: with one kind there is nothing to choose, so the page shows the message and no row of kinds.
  await expect(box.getByTestId('notice-bubble').getByRole('textbox')).toHaveValue(/welcome to /i);
  await expect(kind('Haven’t seen you')).toHaveCount(0);
  await shot(page, 'phone-whatsapp-on-freeze', false);
});

// ---------------------------------------------------------------- desk-day-fixes: the import preview

test('import part: phone: a member stands in the file more than once; a preview that fails does not stop the import', async ({ page }) => {
  test.setTimeout(120_000);
  const { server } = await requestGym(page);
  await page.setViewportSize(PHONE);
  await go(page, '/members/import');
  const lines = ['Name,Mobile,Plan,Plan start,Valid till', 'Ravi Kumar,9876543201,Silver 1 Month,01/08/2026,31/08/2026', 'Ravi Kumar,9876543201,Gold 3 Months,01/09/2026,30/11/2026'];
  const choose = async (button, name) => {
    await see(page.getByRole('button', { name: button, exact: true }));
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: button, exact: true }).tap();
    await (await chooser).setFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(`${lines.join('\n')}\n`) });
    await see(page.getByText('Check the list', { exact: true }));
  };
  await choose('Choose file', 'first.csv');
  // Both plans of the one member, in the card of the plans.
  const plans = card(page, 'Plans and payments');
  await expect(plans.getByTestId('import-new-plan')).toHaveText(['Silver 1 Month: 1 month', 'Gold 3 Months: 3 months'], { timeout: 15_000 });

  // The trial run (its rows carry the id "import-preview") now fails each time; the import itself has another id.
  await page.evaluate(() => {
    const real = JSON.stringify;
    JSON.stringify = (...a) => {
      const text = real(...a);
      if (typeof text === 'string' && text.includes('"importId":"import-preview"')) throw new Error('the trial run fails');
      return text;
    };
  });
  await choose('Choose another file', 'second.csv');
  await expect(plans.getByTestId('import-new-plans-failed')).toHaveText('We could not read the length of the new plans. After the import, open the Plans page and correct any length that is wrong.', { timeout: 15_000 });
  await expect(page.getByTestId('import-new-plan')).toHaveCount(0);
  await shot(page, 'phone-import-preview-failed');
  await page.getByTestId('import-run').tap();
  await expect.poll(() => server.rows('membership').map((m) => [m.planName, m.startsOn, m.endsOn]).sort(), { timeout: 15_000 }).toEqual([
    ['Gold 3 Months', '2026-09-01', '2026-11-30'],
    ['Silver 1 Month', '2026-08-01', '2026-08-31'],
  ]);
  expect(server.rows('member').filter((m) => m.fullName === 'Ravi Kumar')).toHaveLength(1);
});
