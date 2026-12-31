// R-950 slice 3 (owner approved the design 9 Dec 2026): "Renew my plan" in the member app gains "Pay now". This is the
// GYM's side, driven on the real screen: Today -> "Requests from the app" with the renewal payments that
// deploy/panel/pay.js /api/pay/renews lists (answered here the way pay.js answers; the real one is tested in
// deploy/panel/renewPay.test.mjs). Pictures go to e2e/.results/uat/r950-renew-*.png (CI: "dashboard-uat-pictures").
//
//  1. Paid online before Approve: "Paid ₹1,500 online" and what Approve does; one tap Approve sells the plan with the
//     request's id, and the receipts sweep makes the payment its receipt (one receipt, the company's payment id).
//  2. Paid online AFTER Approve (the member paid the link later): the next sweep makes the receipt by itself.
//  3. Said paid by UPI, before and after Approve: "check it"; the approved line says to check the bank and save it.
//     G6 finding (10 Dec 2026): before the fix the approved line said "Collect the fee at the desk" next to money the
//     member had already paid, so the desk would ask for it twice.
//  4. Money for a request the member took back: listed with Done; Done tells the server it is sorted.
//  5. Code review B1 (10 Dec 2026): said paid by UPI after Approve is saved with ONE tap (Save payment), with the
//     payment's own once-only id. The server's answer is lost the first time: the receipt is there once, the line says
//     so, and Done only tells the server; there is never a second receipt.
//  7. B1 family: money for a renewal taken back is saved to the member's plan with one tap (Save ₹1,500), with the
//     payment's own once-only id; the reply is lost once: still one receipt, then Done. A renewal paid MORE than the
//     plan now costs lands on "Paid online, receipt not made" with Save ₹1,500 and the extra to give back; one receipt.
//  6. Code review B4: "nothing to collect" checks the price. A renewal paid online on a plan whose joining fee Approve
//     adds (a first plan): before Approve the note says what is still due, after Approve the line says to collect it.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, Refusal, addMember, addPlan, expectFitsPhone, open, openApp, see, settle, startOnlineGym, wait, openRequests } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);

const REQ_PAID = '1a2b3c4d-0000-4000-8000-000000000001';
const REQ_LATER = '1a2b3c4d-0000-4000-8000-000000000002';
const REQ_UPI = '1a2b3c4d-0000-4000-8000-000000000003';
const REQ_GONE = '1a2b3c4d-0000-4000-8000-000000000004';
const REQ_FEE = '1a2b3c4d-0000-4000-8000-000000000005';
const REQ_DESK = '1a2b3c4d-0000-4000-8000-000000000006';
const REQ_GONE2 = '1a2b3c4d-0000-4000-8000-000000000007';
const REQ_MORE = '1a2b3c4d-0000-4000-8000-000000000008';

function idOf(server, kind, field, value) {
  const r = [...server.records.values()].find((x) => x.k === kind && !x.x && x.d[field] === value);
  if (!r) throw new Error(`no ${kind} ${value}`);
  return r.id;
}

/** owner_plan_requests / owner_decide_plan_request (0044) on the pretend server. */
function installPlanRequests(server) {
  const reqs = [];
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_plan_requests') {
      server.calls.push(fn);
      // The plan Approve sold (crm_push may land just after the decision): its dates, read now.
      return reqs.map((r) => {
        const sold = r.membershipId ? server.records.get(`membership:${r.membershipId}`) : null;
        return { ...r, startsOn: sold ? sold.d.startsOn : null, endsOn: sold ? sold.d.endsOn : null };
      });
    }
    if (fn === 'owner_decide_plan_request') {
      server.calls.push(fn);
      const r = reqs.find((x) => x.id === args.p_request);
      if (!r) throw new Refusal('GONE');
      if (r.status !== 'pending') throw new Refusal('ALREADY_DECIDED');
      if (args.p_decision === 'approved' && !args.p_membership) throw new Refusal('NOT_DONE');
      Object.assign(r, { status: args.p_decision, decidedAt: NOW.getTime() + 60_000, decidedBy: 'Ramesh Sharma', membershipId: args.p_membership });
      return { ...r };
    }
    return base(fn, args);
  };
  return reqs;
}

function renewReq(id, rosterId, memberName, planId, o = {}) {
  return {
    id, kind: 'renew', from: null, to: null, planId, planName: 'Monthly', status: 'pending', createdAt: NOW.getTime() - 3_600_000,
    decidedAt: null, rosterId, memberName, decidedBy: null, membershipId: null, startsOn: null, endsOn: null, ...o,
  };
}

function renewPay(o) {
  return {
    kind: 'renew', amountP: 150000, label: 'Monthly', note: 'Renew Monthly', upiId: null, payee: 'Shakti Gym',
    provider: 'razorpay', providerName: 'Razorpay', testMode: false, url: 'https://rzp.io/i/renewtest', status: 'open',
    failed: false, paidP: 0, method: null, paymentId: null, paidAt: null, late: false, receiptNo: null, recorded: false,
    createdAt: '2026-10-17T04:00:00.000Z', expiresAt: null, said: false, ...o,
  };
}

/** A pretend /api/pay (pay.js, a LIVE company connected) with the renewal payments. */
async function payServer(page, renews, { on = true } = {}) {
  // loseNextRecorded: the id whose next "recorded" answer is lost on the way (B1: a retry must not save twice).
  const state = { renews, recorded: [], claimed: [], sent: [], loseNextRecorded: null };
  await page.route('**/api/pay/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
    const body = route.request().postDataJSON() ?? {};
    state.sent.push(path);
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    const row = state.renews.find((r) => r.id === body.id);
    if (path === 'desk') {
      // R-1264: a gym with no company and the owner's switch off; our server still says that it has the payment part.
      if (!on) return json({ connectOn: true, testMode: false, canManage: true, providers: [], switches: { ready: true, app: false, web: false } });
      return json({
        connectOn: true, testMode: false, canManage: true,
        providers: [{ id: 'razorpay', name: 'Razorpay', fields: [], oauth: false, connection: { provider: 'razorpay', mode: 'live', testMode: false, via: 'keys', hint: '3456', on: true, offReason: '', connectedAt: '2026-10-01T04:00:00.000Z' } }],
        switches: { ready: true, app: true, web: true },
      });
    }
    if (path === 'renews') return json({ renews: state.renews });
    if (path === 'joins') return json({ joins: [] });
    if (path === 'paid') return json({ paid: state.renews.filter((r) => r.status === 'paid' && !r.recorded), shopPaid: [] });
    if (path === 'check') return json({ request: row, refunded: false });
    if (path === 'claim') {
      // As pay.js claim(): a payment already recorded is never claimed again.
      if (row && row.recorded) return json({ taken: true, recorded: true, request: row });
      state.claimed.push(body.id);
      return json({ token: `lease-${body.id}`, request: row });
    }
    if (path === 'recorded') {
      if (state.loseNextRecorded && state.loseNextRecorded === body.id) {
        state.loseNextRecorded = null;
        return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'LOST' }) });
      }
      // As pay.js recorded(): recording twice changes nothing.
      if (row && row.recorded) return json({ request: row });
      state.recorded.push(body);
      // As pay.js recorded(): a request not paid online (a UPI payment checked at the desk) becomes paid by the desk.
      if (row && row.status !== 'paid') {
        Object.assign(row, { status: 'paid', method: body.method || 'upi', paidP: Math.round(Number(body.amountP)) || row.amountP, paidAt: '2026-10-17T06:00:00.000Z' });
      }
      if (row) Object.assign(row, { recorded: true, receiptNo: body.receiptNo || null });
      return json({ request: row });
    }
    return json({ on: false, why: 'NOT_READY' });
  });
  return state;
}

// The card is the box around the title row (kit SectionTitle wraps the h2 in its own row; CI 48473132254, 48478375744).
const card = (page) => page.getByRole('main').getByRole('heading', { name: 'Requests from the app', exact: true }).locator('xpath=../..');

test.describe('R-950 renewal paid in the member app, the gym side', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().route('**/api/switches', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: false, joinPay: true, aiCharge: false }) }),
    );
  });

  for (const size of [{ name: 'phone', width: 390, height: 844 }, { name: 'computer', width: 1280, height: 860 }]) {
    test(`R-950 ${size.name}: paid online, then Approve -> plan and its receipt; paid after Approve -> receipt by itself`, async ({ page }) => {
      test.setTimeout(180_000);
      // Set up on the phone (the helpers tap the phone's bottom bar), then look at it on the chosen screen.
      await page.setViewportSize({ width: 390, height: 844 });
      const shot = async (name) => {
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${DIR}/r950-renew-${size.name}-${name}.png`, fullPage: true });
      };
      const server = await openApp(page);
      const reqs = installPlanRequests(server);
      await startOnlineGym(page);
      await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
      await addMember(page, { name: 'Meera Iyer', phone: '98290 11001' });
      await addMember(page, { name: 'Kabir Shah', phone: '98290 11002' });
      const planId = idOf(server, 'plan', 'name', 'Monthly');
      const meera = idOf(server, 'member', 'fullName', 'Meera Iyer');
      const kabir = idOf(server, 'member', 'fullName', 'Kabir Shah');
      reqs.push(renewReq(REQ_PAID, meera, 'Meera Iyer', planId), renewReq(REQ_LATER, kabir, 'Kabir Shah', planId));
      const pay = await payServer(page, [
        renewPay({ id: 'pr_renewpaid000000001', memberId: meera, ref: REQ_PAID, status: 'paid', paidP: 150000, method: 'upi', paymentId: 'pay_RENEW001', paidAt: '2026-10-17T04:20:00.000Z' }),
        renewPay({ id: 'pr_renewlater00000001', memberId: kabir, ref: REQ_LATER }),
      ]);
      await page.setViewportSize({ width: size.width, height: size.height });
      await go(page, '/');
      await page.reload();
      await openRequests(page, 'plan-request');
      const c = card(page);
      await expect(c).toContainText('Meera Iyer', { timeout: 15_000 });
      await expect(c).toContainText('Paid ₹1,500 online', { timeout: 15_000 });
      await expect(c).toContainText('Approve sets up the plan. This payment then becomes its receipt by itself.');
      await expect(c).toContainText('₹1,500 · Started paying online, did not finish · Not paid');
      await c.scrollIntoViewIfNeeded();
      if (size.name === 'phone') await expectFitsPhone(page, 'on Today with renewal payments');
      await shot('1-paid-and-started');

      // Approve Meera: the plan is sold with the request's id, the server is told, and the payment becomes its receipt.
      await c.getByRole('button', { name: 'Approve: Meera Iyer, Renew: Monthly' }).click();
      await expect(c).toContainText(/Renewed by Ramesh Sharma: .+\. Paid online, so there is nothing to collect\./, { timeout: 15_000 });
      // Kabir's request is still pending (its note is the plain desk note), so no line says "Collect the fee" yet.
      await expect(c).not.toContainText('Collect the fee at the desk');
      const sold = [...server.records.values()].filter((r) => r.k === 'membership' && !r.x && r.d.memberId === meera);
      expect(sold).toHaveLength(1);
      expect(sold[0].d.requestId).toBe(REQ_PAID);
      await expect.poll(() => pay.recorded.length, { timeout: 15_000 }).toBe(1);
      expect(pay.recorded[0]).toMatchObject({ id: 'pr_renewpaid000000001', token: 'lease-pr_renewpaid000000001' });
      const receipts = () => [...server.records.values()].filter((r) => r.k === 'payment' && !r.x && r.d.memberId === meera).map((r) => r.d);
      await expect.poll(() => receipts().length, { timeout: 15_000 }).toBe(1);
      expect(receipts()[0]).toMatchObject({ amountP: 150000, membershipId: sold[0].id, reference: 'Razorpay pay_RENEW001', requestId: 'pay-pr_renewpaid000000001' });
      await shot('2-approved-paid');

      // Kabir: Approve while his payment is unfinished -> "Collect the fee at the desk" (nothing paid yet).
      await c.getByRole('button', { name: 'Approve: Kabir Shah, Renew: Monthly' }).click();
      await expect(c).toContainText(/Renewed by Ramesh Sharma: .+\. Collect the fee at the desk\./, { timeout: 15_000 });
      // He pays the link at home after Approve: the next sweep (the page opening again) makes the receipt by itself.
      Object.assign(pay.renews[1], { status: 'paid', paidP: 150000, method: 'card', paymentId: 'pay_RENEW002', paidAt: '2026-10-17T05:00:00.000Z' });
      await page.reload();
      await openRequests(page, 'plan-request');
      await expect(card(page)).toContainText('Kabir Shah', { timeout: 15_000 });
      // The top bar's Refresh sweeps again (R-561), once the gym's books are on the page.
      const refresh = page.getByTestId('panel-refresh').getByRole('button').first();
      if (await refresh.count()) await refresh.click();
      const kabirPlan = [...server.records.values()].find((r) => r.k === 'membership' && !r.x && r.d.memberId === kabir);
      expect(kabirPlan.d.requestId).toBe(REQ_LATER);
      await expect.poll(() => pay.recorded.length, { timeout: 20_000 }).toBe(2);
      await expect
        .poll(() => [...server.records.values()].filter((r) => r.k === 'payment' && !r.x && r.d.memberId === kabir).map((r) => r.d.reference), { timeout: 15_000 })
        .toEqual(['Razorpay pay_RENEW002']);
      await expect(card(page)).toContainText('Paid ₹1,500 online', { timeout: 15_000 });
      await expect(card(page)).not.toContainText('Collect the fee at the desk');
      await card(page).scrollIntoViewIfNeeded();
      await shot('3-paid-after-approve');
    });
  }

  test('R-1264 online payments are off now: a renewal that was paid earlier still shows, and the panel asks for it one time', async ({ page }) => {
    const server = await openApp(page);
    installPlanRequests(server);
    await startOnlineGym(page);
    await addMember(page, { name: 'Vikram Rao', phone: '98290 11004' });
    const vikram = idOf(server, 'member', 'fullName', 'Vikram Rao');
    const pay = await payServer(
      page,
      [renewPay({ id: 'pr_renewgone000000001', memberId: vikram, ref: REQ_GONE, status: 'paid', paidP: 150000, method: 'upi', paymentId: 'pay_RENEW009', paidAt: '2026-10-17T03:00:00.000Z' })],
      { on: false },
    );
    await go(page, '/');
    await settle(page);
    // Each opening of Today asks one time. Only what comes after this last opening is counted.
    pay.sent.length = 0;
    await page.reload();
    await expect(card(page)).toContainText('Vikram Rao paid ₹1,500 online to renew Monthly', { timeout: 15_000 });
    // Two rounds of the 5 minutes, and the page comes back to the front: not one more question.
    await wait(page, 5 * 60_000);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await wait(page, 5 * 60_000);
    await settle(page);
    expect(pay.sent.filter((p) => p === 'renews')).toHaveLength(1);
  });

  for (const theme of ['light', 'dark']) {
    test(`R-950 phone ${theme}: said paid by UPI before and after Approve, and money for a request taken back`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.addInitScript((t) => localStorage.setItem('forgeai.theme.v1', t), theme);
      const shot = async (name) => {
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${DIR}/r950-renew-phone-${theme}-${name}.png`, fullPage: true });
      };
      const server = await openApp(page);
      const reqs = installPlanRequests(server);
      await startOnlineGym(page);
      await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
      await addMember(page, { name: 'Ananya Das', phone: '98290 11003' });
      await addMember(page, { name: 'Vikram Rao', phone: '98290 11004' });
      // B4: a plan with a joining fee; Rohan's first plan, so Approve adds the fee to the ₹1,500 he paid online.
      await addPlan(page, { name: 'Gold', price: '1500', joining: '500', months: '1' });
      await addMember(page, { name: 'Rohan Mehta', phone: '98290 11005' });
      const goldId = idOf(server, 'plan', 'name', 'Gold');
      const rohan = idOf(server, 'member', 'fullName', 'Rohan Mehta');
      const planId = idOf(server, 'plan', 'name', 'Monthly');
      const ananya = idOf(server, 'member', 'fullName', 'Ananya Das');
      const vikram = idOf(server, 'member', 'fullName', 'Vikram Rao');
      reqs.push(renewReq(REQ_UPI, ananya, 'Ananya Das', planId), renewReq(REQ_FEE, rohan, 'Rohan Mehta', goldId, { planName: 'Gold' }));
      // Vikram paid, then took his request back (the request is gone from the list; the money stays on the server).
      const upi = { provider: null, providerName: null, url: null, upiId: 'shaktigym@okhdfc' };
      const pay = await payServer(page, [
        renewPay({ id: 'pr_renewupi0000000001', memberId: ananya, ref: REQ_UPI, ...upi }),
        renewPay({ id: 'pr_renewgone000000001', memberId: vikram, ref: REQ_GONE, status: 'paid', paidP: 150000, method: 'upi', paymentId: 'pay_RENEW009', paidAt: '2026-10-17T03:00:00.000Z' }),
        renewPay({ id: 'pr_renewfee0000000001', memberId: rohan, ref: REQ_FEE, label: 'Gold', status: 'paid', paidP: 150000, method: 'upi', paymentId: 'pay_RENEW010', paidAt: '2026-10-17T03:30:00.000Z' }),
      ]);
      await go(page, '/');
      await page.reload();
      await openRequests(page, 'plan-request');
      const c = card(page);
      await expect(c).toContainText('Ananya Das', { timeout: 15_000 });
      // Started a UPI payment, not said paid yet: "Not paid"; the usual note.
      await expect(c).toContainText('₹1,500 · Started paying online, did not finish · Not paid', { timeout: 15_000 });
      await expect(c).toContainText('Vikram Rao paid ₹1,500 online to renew Monthly, but the request was taken back or declined.');
      await c.scrollIntoViewIfNeeded();
      await expectFitsPhone(page, 'on Today with a UPI renewal and money taken back');
      await shot('1-upi-started-and-taken-back');

      // The desk approves first; THEN the member taps "I have paid" (the "UPI after Approve" case).
      await c.getByRole('button', { name: 'Approve: Ananya Das, Renew: Monthly' }).click();
      await expect(c).toContainText(/Renewed by Ramesh Sharma: .+\. Collect the fee at the desk\./, { timeout: 15_000 });
      pay.renews[0].said = true;
      await page.reload();
      await openRequests(page, 'plan-request');
      await expect(card(page)).toContainText('Said paid by UPI ₹1,500, check it', { timeout: 15_000 });
      await expect(card(page)).toContainText(/Renewed by Ramesh Sharma: .+\. Check your bank or UPI app\. If the money is there, tap Save payment\./);
      await expect(card(page)).not.toContainText('Collect the fee at the desk');
      // Only their word: nothing is saved as paid by itself.
      const ananyaPaid = () => [...server.records.values()].filter((r) => r.k === 'payment' && !r.x && r.d.memberId === ananya).map((r) => r.d);
      expect(ananyaPaid()).toHaveLength(0);
      await card(page).scrollIntoViewIfNeeded();
      await expectFitsPhone(page, 'on Today with Save payment');
      await shot('2-upi-said-after-approve');

      // B1: the bank shows it; Save payment. The server's answer is lost on the way: the receipt is saved ONCE.
      pay.loseNextRecorded = 'pr_renewupi0000000001';
      await card(page).getByTestId('plan-requests-said-upi').click();
      await expect(card(page)).toContainText('Could not save. Check the internet and try again.', { timeout: 15_000 });
      await expect.poll(() => ananyaPaid().length, { timeout: 15_000 }).toBe(1);
      expect(ananyaPaid()[0]).toMatchObject({ amountP: 150000, method: 'upi', requestId: 'pay-pr_renewupi0000000001' });
      // The line knows it is saved: no second Save payment, only Done (tells the server).
      await expect(card(page)).toContainText(/Renewed by Ramesh Sharma: .+\. This payment is saved, so there is nothing to collect\./, { timeout: 15_000 });
      await expect(card(page).getByRole('button', { name: 'Save payment: Ananya Das' })).toHaveCount(0);
      await shot('2b-upi-saved-answer-lost');
      await card(page).getByRole('button', { name: 'Done: Ananya Das' }).click();
      await expect.poll(() => pay.recorded.filter((r) => r.id === 'pr_renewupi0000000001').length, { timeout: 15_000 }).toBe(1);
      expect(pay.recorded.find((r) => r.id === 'pr_renewupi0000000001')).toMatchObject({ method: 'upi', amountP: 150000 });
      await expect(card(page)).toContainText('Paid ₹1,500 online', { timeout: 15_000 });
      await expect(card(page)).toContainText(/Renewed by Ramesh Sharma: .+\. Paid online, so there is nothing to collect\./);
      await expect(card(page).getByTestId('plan-requests-said-upi')).toHaveCount(0);
      // A reload (a second desk opening Today) offers nothing to save again; still one receipt.
      await page.reload();
      await openRequests(page, 'plan-request');
      await expect(card(page)).toContainText('Ananya Das', { timeout: 15_000 });
      await expect(card(page).getByTestId('plan-requests-said-upi')).toHaveCount(0);
      expect(ananyaPaid()).toHaveLength(1);
      await shot('2c-upi-saved-once');

      // Done on the taken-back money: the server is told it is sorted, and the line goes.
      await card(page).getByRole('button', { name: 'Done: Vikram Rao' }).click();
      await expect.poll(() => pay.recorded.map((r) => r.id), { timeout: 15_000 }).toContain('pr_renewgone000000001');
      await expect(card(page)).not.toContainText('Vikram Rao paid', { timeout: 15_000 });
      await shot('3-taken-back-done');

      // B4: Rohan paid ₹1,500 online; his first plan adds a ₹500 joining fee. Never "nothing to collect".
      await expect(card(page)).toContainText('Approve sets up the plan. This payment then becomes its receipt by itself. The plan now costs ₹2,000, so ₹500 is still due after it.');
      await card(page).getByRole('button', { name: 'Approve: Rohan Mehta, Renew: Gold' }).click();
      await expect(card(page)).toContainText(/Renewed by Ramesh Sharma: .+\. Paid ₹1,500 online\. ₹500 is still due: collect it at the desk\./, { timeout: 15_000 });
      await card(page).scrollIntoViewIfNeeded();
      await shot('4-paid-plan-costs-more');
      await open(page, 'Members');
      await see(page.getByRole('heading', { name: 'Members', exact: true }));
    });
  }
  test('R-950 B1 family phone: money taken back and money paid over the price are each saved once, even after a lost reply', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 844 });
    const shot = async (name) => {
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${DIR}/r950-renew-family-${name}.png`, fullPage: true });
    };
    const server = await openApp(page);
    const reqs = installPlanRequests(server);
    await startOnlineGym(page);
    await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
    await addMember(page, { name: 'Neha Kapoor', phone: '98290 11006' });
    await addMember(page, { name: 'Arav Gupta', phone: '98290 11007' });
    const planId = idOf(server, 'plan', 'name', 'Monthly');
    const neha = idOf(server, 'member', 'fullName', 'Neha Kapoor');
    const arav = idOf(server, 'member', 'fullName', 'Arav Gupta');
    // Neha: one renewal to pay at the desk; she also paid ₹1,500 online on a second request she then took back.
    // Arav: paid ₹2,000 online for a plan that costs ₹1,500.
    reqs.push(renewReq(REQ_DESK, neha, 'Neha Kapoor', planId), renewReq(REQ_MORE, arav, 'Arav Gupta', planId));
    const pay = await payServer(page, [
      renewPay({ id: 'pr_renewgone200000001', memberId: neha, ref: REQ_GONE2, status: 'paid', paidP: 150000, method: 'upi', paymentId: 'pay_RENEW011', paidAt: '2026-10-17T03:00:00.000Z' }),
      renewPay({ id: 'pr_renewmore000000001', memberId: arav, ref: REQ_MORE, amountP: 200000, status: 'paid', paidP: 200000, method: 'card', paymentId: 'pay_RENEW012', paidAt: '2026-10-17T03:10:00.000Z' }),
    ]);
    await go(page, '/');
    await page.reload();
    await openRequests(page, 'plan-request');
    const c = card(page);
    await expect(c).toContainText('Neha Kapoor paid ₹1,500 online to renew Monthly, but the request was taken back or declined.', { timeout: 15_000 });
    // No plan with anything due yet: no Save, only Done (gave it back).
    await expect(c.getByTestId('save-online-payment')).toHaveCount(0);
    await expect(c).toContainText('They paid ₹2,000, but the plan now costs ₹1,500. After Approve, sort it under "Paid online, receipt not made".');

    // Neha's renewal approved (pay at the desk): now her plan has ₹1,500 due, so Save ₹1,500 appears under the money.
    await c.getByRole('button', { name: 'Approve: Neha Kapoor, Renew: Monthly' }).click();
    const save = c.getByRole('button', { name: 'Save ₹1,500 as a receipt' });
    await see(save, { timeout: 15_000 });
    await c.scrollIntoViewIfNeeded();
    await expectFitsPhone(page, 'on Today with Save under money taken back');
    await shot('1-taken-back-save');

    // The reply from the server is lost; a double tap; then Done. One receipt, with the payment's own id.
    const nehaPaid = () => [...server.records.values()].filter((r) => r.k === 'payment' && !r.x && r.d.memberId === neha).map((r) => r.d);
    pay.loseNextRecorded = 'pr_renewgone200000001';
    await save.dblclick();
    await expect(c).toContainText('Could not save. Check the internet and try again.', { timeout: 15_000 });
    await expect.poll(() => nehaPaid().length, { timeout: 15_000 }).toBe(1);
    expect(nehaPaid()[0]).toMatchObject({ amountP: 150000, method: 'upi', reference: 'Razorpay pay_RENEW011', requestId: 'pay-pr_renewgone200000001' });
    await expect(c).toContainText(/Saved as receipt .+\./);
    await expect(c.getByRole('button', { name: 'Done: Neha Kapoor' }), 'the plain Done goes once it is saved').toHaveCount(0);
    await shot('2-taken-back-saved-reply-lost');
    // Done tells the server (a sweep may already have told it after the lost reply: then the line is gone already).
    const doneSaved = c.getByTestId('save-online-payment');
    if (await doneSaved.count()) await doneSaved.click();
    await expect.poll(() => pay.recorded.filter((r) => r.id === 'pr_renewgone200000001').length, { timeout: 15_000 }).toBe(1);
    await expect(c).not.toContainText('Neha Kapoor paid ₹1,500 online to renew', { timeout: 15_000 });
    expect(nehaPaid()).toHaveLength(1);
    // Her approved renewal is paid by that money: never "Collect the fee at the desk" any more.
    await expect(c).toContainText(/Renewed by Ramesh Sharma: .+\. This plan is fully paid, so there is nothing to collect\./, { timeout: 15_000 });

    // Arav: Approve. The sweep cannot make a receipt (₹2,000 is more than the ₹1,500 due): "Paid online, receipt not
    // made" offers Save ₹1,500 and says ₹500 is extra; Save twice = one receipt, and the line goes.
    await c.getByRole('button', { name: 'Approve: Arav Gupta, Renew: Monthly' }).click();
    await expect(c).toContainText(/Renewed by Ramesh Sharma: .+\. Paid ₹2,000 online, ₹500 more than this plan costs now\./, { timeout: 15_000 });
    const refresh = page.getByTestId('panel-refresh').getByRole('button').first();
    if (await refresh.count()) await refresh.click();
    const stuck = page.getByRole('main').getByRole('heading', { name: 'Paid online, receipt not made', exact: true }).locator('xpath=../..');
    await expect(stuck).toContainText('Arav Gupta paid ₹2,000 online', { timeout: 20_000 });
    await expect(stuck).toContainText('Only ₹1,500 is due on this plan, so ₹500 is extra: give it back to them.');
    await expect(stuck.getByTestId('paid-online-saved-by-hand'), 'no hand save where one tap saves it').toHaveCount(0);
    await expect(stuck.getByTestId('paid-online-open-member')).toHaveCount(1);
    await stuck.scrollIntoViewIfNeeded();
    await shot('3-paid-over-price-stuck');
    await stuck.getByRole('button', { name: 'Save ₹1,500 as a receipt' }).dblclick();
    const aravPaid = () => [...server.records.values()].filter((r) => r.k === 'payment' && !r.x && r.d.memberId === arav).map((r) => r.d);
    await expect.poll(() => aravPaid().length, { timeout: 15_000 }).toBe(1);
    expect(aravPaid()[0]).toMatchObject({ amountP: 150000, method: 'card', requestId: 'pay-pr_renewmore000000001' });
    await expect.poll(() => pay.recorded.filter((r) => r.id === 'pr_renewmore000000001').length, { timeout: 15_000 }).toBe(1);
    await expect(page.getByRole('main')).not.toContainText('Arav Gupta paid ₹2,000 online', { timeout: 15_000 });
    // A reload (a second desk opening Today): nothing to save again; still one receipt each.
    await page.reload();
    await openRequests(page, 'plan-request');
    await expect(card(page)).toContainText('Arav Gupta', { timeout: 15_000 });
    if (await refresh.count()) await refresh.click();
    await page.waitForTimeout(1500);
    await expect(page.getByRole('main')).not.toContainText('Paid online, receipt not made');
    expect(aravPaid()).toHaveLength(1);
    expect(nehaPaid()).toHaveLength(1);
    await shot('4-saved-once');
  });
});
