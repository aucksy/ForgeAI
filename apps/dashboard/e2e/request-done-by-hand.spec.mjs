// R-1182 (openspec request-done-by-hand): a member asks in the app to renew or to pause, and the desk does it by hand on
// her page. Approve must not do it a second time. Every tap is on the real screen, against the fake gym server:
//  1. Renewed by hand, a server WITHOUT 0182 (phone and computer, light and dark): Approve asks and saves nothing; "Yes"
//     is refused in plain words; with 0182 live "Yes" closes the request, and no second plan is ever sent.
//  2. The same with 0182: the request is answered by itself, seconds after the sale.
//  3. "No, sell one more plan"; Decline asks too; "No, decline it"; another desk answered; the list cannot be read.
//  4. A plan from before the request: no question, Approve sells as before. A day pass: the request for a month stays
//     open and Approve asks. "Yes" refused with 0182 live: true words, and the normal buttons again.
//  5. Another desk answers it: this desk's row follows at the next look, no reload.
//  6. A pause given by hand, the owner: Yes (no day added), No (the days are added), Decline.
//  7. A pause at the front desk: the 3 states.
//  8. Joined online, then sold a plan by hand: the question at Approve and at Make member.
// Pictures go to e2e/.results/uat/r1182-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import {
  DESK,
  NOW,
  Refusal,
  SIGN_IN_CODE,
  TODAY,
  addDeskPerson,
  addMember,
  addPlan,
  expectFitsPhone,
  formNext,
  installAlertInbox,
  open,
  openApp,
  openMember,
  openPageAfterSave,
  openRequests,
  secondPhone,
  see,
  sell,
  sellSave,
  sellTo,
  sheet,
  signIn,
  startOnlineGym,
  toCheck,
  wait,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const HOUR = 3_600_000;
const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1280, height: 900 };
const REQ = '1a2b3c4d-0000-4000-8000-000000000001';
const REQ2 = '2b3c4d5e-0000-4000-8000-000000000002';
const REQ3 = '3c4d5e6f-0000-4000-8000-000000000003';
const RENEW_ASK = 'Asha Verma already has a newer plan: Monthly, until 16 Nov 2026. Did this answer the request?';
const NOT_CLOSED = 'The request is still open. If the newer plan is the answer, do not press "Approve": it sells one more plan.';

async function shot(page, name) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/r1182-${name}.png`, fullPage: true, animations: 'disabled' });
}

const live = (server, kind) => [...server.records.values()].filter((r) => r.k === kind && !r.x);
const plansOf = (server, memberId) => live(server, 'membership').filter((r) => r.d.memberId === memberId);
function idOf(server, kind, field, value) {
  const r = live(server, kind).find((x) => x.d[field] === value);
  if (!r) throw new Error(`no ${kind} ${value}`);
  return r.id;
}

/** Another device's save: a record changed or added on the server (the page reads it at its next load). */
function put(server, k, id, d) {
  server.version += 1;
  server.records.set(`${k}:${id}`, { k, id, x: false, ver: server.version, d: { ...d, id } });
}

/** What was saved since `from`, without the computer's own receipt series claim (kept as an enquiry record). */
const savedSince = (server, from) => server.pushes.slice(from).flat().filter((r) => !String(r.id).startsWith('deskseries-'));

/** `n` days after the day `iso`. */
const plusDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 24 * HOUR).toISOString().slice(0, 10);

/** 0182 _plan_answers_request (the wide rule): a gym plan, on, not imported, from 7 days before the request, that still runs. */
function answers(d, r) {
  const askedOn = new Date(r.createdAt + 5.5 * HOUR).toISOString().slice(0, 10);
  return !d.cancelled && !d.importId && !d.ptSessions && d.startsOn >= plusDays(askedOn, -7) && d.endsOn >= TODAY;
}
/** 0182 _plan_closes_request (the narrow rule): it answers, and it is the plan asked for or runs 15 days or more. */
const closes = (d, r) => answers(d, r) && (d.planId === r.planId || plusDays(d.startsOn, 14) <= d.endsOn);

/** The plan requests of the gym server. `with0182`: a plan sold by hand answers a renewal request (supabase 0182). */
function planRequests(server, { with0182 }) {
  const state = { rows: [], decided: [], with0182 };
  const close = (r, sold, by) =>
    Object.assign(r, { status: 'approved', decidedAt: NOW.getTime() + 60_000, decidedBy: by, membershipId: sold.id, startsOn: sold.d.startsOn, endsOn: sold.d.endsOn, ...(r.kind === 'renew' ? { planId: sold.d.planId, planName: sold.d.planName } : {}) });
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_plan_requests') {
      server.calls.push(fn);
      return state.rows.map((r) => ({ ...r }));
    }
    if (fn === 'owner_decide_plan_request') {
      server.calls.push(fn);
      state.decided.push({ id: args.p_request, decision: args.p_decision, plan: args.p_membership });
      const r = state.rows.find((x) => x.id === args.p_request);
      if (!r) throw new Refusal('GONE');
      if (r.status !== 'pending') {
        if (r.status !== args.p_decision) throw new Refusal('ALREADY_DECIDED');
        return { ...r };
      }
      const by = server.who(args.p_key).name;
      if (args.p_decision === 'declined') return { ...Object.assign(r, { status: 'declined', decidedAt: NOW.getTime() + 60_000, decidedBy: by }) };
      const sold = server.records.get(`membership:${args.p_membership}`);
      const mine = sold && !sold.d.cancelled && sold.d.memberId === r.rosterId;
      // 0182: a plan sold by hand must have been saved after the request (updatedAt stands for the server's own clock here).
      const byHand = () => state.with0182 && sold.d.updatedAt > r.createdAt && answers(sold.d, r);
      const done = mine && (r.kind === 'freeze' ? (sold.d.notes ?? '').includes(`app #${r.id.slice(0, 8)}`) : sold.d.requestId === r.id || byHand());
      if (!done) throw new Refusal('NOT_DONE');
      return { ...close(r, sold, by) };
    }
    if (fn !== 'crm_push') return base(fn, args);
    const before = new Set(live(server, 'membership').map((r) => r.id));
    const out = base(fn, args);
    if (state.with0182) {
      for (const sold of live(server, 'membership').filter((r) => !before.has(r.id))) {
        const r = state.rows.find((x) => x.kind === 'renew' && x.status === 'pending' && x.rosterId === sold.d.memberId);
        // Another gym plan of hers that ends on the same day or later: this one is not her renewal.
        const later = plansOf(server, sold.d.memberId).some((x) => x.id !== sold.id && !x.d.cancelled && !x.d.ptSessions && x.d.endsOn >= sold.d.endsOn);
        if (r && !later && closes(sold.d, r)) close(r, sold, server.who(args.p_key).name);
      }
    }
    return out;
  };
  return state;
}

const request = (server, id, name, o = {}) => ({
  id, kind: 'renew', from: null, to: null, planId: idOf(server, 'plan', 'name', 'Monthly'), planName: 'Monthly', status: 'pending', createdAt: NOW.getTime() - HOUR,
  decidedAt: null, rosterId: idOf(server, 'member', 'fullName', name), memberName: name, decidedBy: null, membershipId: null, startsOn: null, endsOn: null, ...o,
});
/** A pause of 7 days, 20 to 26 October. */
const pause = (server, id, name) => request(server, id, name, { kind: 'freeze', from: '2026-10-20', to: '2026-10-26', planId: null, planName: null });

const row = (page, id) => page.locator(`[data-request-row="${id}"]`);
const ask = (page, id) => row(page, id).getByTestId('plan-request-ask');

/** Today, read fresh from the server. */
async function freshToday(page, kind = 'plan-request') {
  await page.evaluate(() => {
    window.location.hash = '/';
  });
  await page.reload();
  await openRequests(page, kind);
}

/** An online gym with one plan (Monthly, Rs 1,500) and one member. */
async function gym(page, options) {
  await page.setViewportSize(PHONE);
  const server = await openApp(page);
  const reqs = planRequests(server, options);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11001' });
  return { server, reqs, asha: idOf(server, 'member', 'fullName', 'Asha Verma') };
}

/** The desk renews her by hand, on her own page. */
async function sellByHand(page, name) {
  await openMember(page, name);
  await sell(page, { received: '1500' });
}

for (const size of [{ name: 'phone', box: PHONE }, { name: 'computer', box: COMPUTER }]) {
  for (const theme of ['light', 'dark']) {
    test(`R-1182 ${size.name} ${theme}: renewed on her page, then Approve asks; Yes never sells a second plan`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.addInitScript((t) => localStorage.setItem('forgeai.theme.v1', t), theme);
      const { server, reqs, asha } = await gym(page, { with0182: false });
      reqs.rows.push(request(server, REQ, 'Asha Verma'));
      await sellByHand(page, 'Asha Verma');
      await page.setViewportSize(size.box);
      await freshToday(page);
      const r = row(page, REQ);
      await see(r.getByTestId('plan-request-approve'), { timeout: 15_000 });
      await expect(r).toContainText('Renew: Monthly');
      const from = server.pushes.length;

      await r.getByTestId('plan-request-approve').click();
      await expect(ask(page, REQ)).toContainText(RENEW_ASK, { timeout: 15_000 });
      await expect(ask(page, REQ).getByTestId('plan-request-close')).toHaveText('Yes, close the request');
      await expect(ask(page, REQ).getByTestId('plan-request-again')).toHaveText('No, sell one more plan');
      await expect(ask(page, REQ).getByTestId('plan-request-close')).toBeFocused();
      await expect(r.getByTestId('plan-request-approve')).toHaveCount(0);
      await expect(r.getByTestId('plan-request-decline')).toHaveCount(0);
      expect(reqs.decided).toEqual([]);
      if (size.name === 'phone') await expectFitsPhone(page, 'on Today with the renewal question');
      await shot(page, `${size.name}-${theme}-1-renewal-question`);

      // The server has no 0182 yet: it does not know this plan. The request stays open, and the words say what to do.
      await ask(page, REQ).getByTestId('plan-request-close').click();
      await expect(r).toContainText(NOT_CLOSED, { timeout: 15_000 });
      await expect(ask(page, REQ)).toHaveCount(0);
      await expect(r.getByTestId('plan-request-approve')).toBeEnabled();
      await expect(r.getByTestId('plan-request-decline')).toBeEnabled();
      await shot(page, `${size.name}-${theme}-2-server-without-0182`);

      // 0182 is live: the same answer closes it with the plan that was sold by hand.
      reqs.with0182 = true;
      await r.getByTestId('plan-request-approve').click();
      await expect(ask(page, REQ)).toContainText(RENEW_ASK, { timeout: 15_000 });
      await ask(page, REQ).getByTestId('plan-request-close').click();
      await expect(r).toContainText('Renewed by Ramesh Sharma: 17 Oct 2026 - 16 Nov 2026.', { timeout: 15_000 });
      await expect(ask(page, REQ)).toHaveCount(0);
      const plans = plansOf(server, asha);
      expect(plans).toHaveLength(1);
      expect(reqs.decided.at(-1)).toEqual({ id: REQ, decision: 'approved', plan: plans[0].id });
      expect(savedSince(server, from)).toEqual([]);
      await shot(page, `${size.name}-${theme}-3-closed`);
    });
  }

  test(`R-1182 ${size.name}: with 0182 the sale by hand answers the request by itself`, async ({ page }) => {
    test.setTimeout(180_000);
    const { server, reqs, asha } = await gym(page, { with0182: true });
    reqs.rows.push(request(server, REQ, 'Asha Verma'));
    await freshToday(page);
    await see(row(page, REQ).getByTestId('plan-request-approve'), { timeout: 15_000 });
    // No reload from here: the desk that sold reads the list again at once.
    await sellByHand(page, 'Asha Verma');
    await open(page, 'Today');
    await page.setViewportSize(size.box);
    await openRequests(page, 'plan-request');
    const r = row(page, REQ);
    await expect(r).toContainText('Renewed by Ramesh Sharma: 17 Oct 2026 - 16 Nov 2026.', { timeout: 15_000 });
    await expect(r).toContainText('This plan is fully paid, so there is nothing to collect.');
    await expect(r.getByTestId('plan-request-approve')).toHaveCount(0);
    expect(reqs.decided).toEqual([]);
    expect(plansOf(server, asha)).toHaveLength(1);
    await shot(page, `${size.name}-4-closed-by-itself`);
  });
}

test('R-1182 phone: "No, sell one more plan"; Decline asks too; another desk answered; the list cannot be read', async ({ page }) => {
  test.setTimeout(180_000);
  const { server, reqs, asha } = await gym(page, { with0182: false });
  reqs.rows.push(request(server, REQ, 'Asha Verma'));
  await sellByHand(page, 'Asha Verma');
  await freshToday(page);
  await see(row(page, REQ).getByTestId('plan-request-approve'), { timeout: 15_000 });
  await row(page, REQ).getByTestId('plan-request-approve').tap();
  await expect(ask(page, REQ)).toContainText(RENEW_ASK, { timeout: 15_000 });
  await ask(page, REQ).getByTestId('plan-request-again').tap();
  await expect(row(page, REQ)).toContainText('Renewed by Ramesh Sharma: 17 Nov 2026 - 16 Dec 2026.', { timeout: 15_000 });
  const plans = plansOf(server, asha).map((p) => p.d);
  expect(plans.map((p) => p.startsOn).sort()).toEqual(['2026-10-17', '2026-11-17']);
  const second = plans.find((p) => p.startsOn === '2026-11-17');
  expect(second.requestId).toBe(REQ);
  // The question's own notes never reach the saved plan.
  expect(second).not.toHaveProperty('sellAnyway');
  expect(second).not.toHaveProperty('forRequest');

  // Decline: nothing is sent before the question; "No, decline it" declines.
  const from = server.pushes.length;
  reqs.rows.push(request(server, REQ2, 'Asha Verma'));
  await freshToday(page);
  await see(row(page, REQ2).getByTestId('plan-request-decline'), { timeout: 15_000 });
  await row(page, REQ2).getByTestId('plan-request-decline').tap();
  await expect(ask(page, REQ2)).toContainText('Asha Verma already has a newer plan: Monthly, until 16 Dec 2026. Did this answer the request?', { timeout: 15_000 });
  await expect(ask(page, REQ2).getByTestId('plan-request-close')).toHaveText('Yes, close the request');
  await expect(ask(page, REQ2).getByTestId('plan-request-again')).toHaveText('No, decline it');
  expect(reqs.decided.filter((d) => d.id === REQ2)).toEqual([]);
  await expectFitsPhone(page, 'on Today with the question at Decline');
  await shot(page, 'phone-5-decline-question');
  await ask(page, REQ2).getByTestId('plan-request-again').tap();
  await expect(row(page, REQ2)).toContainText('Declined by Ramesh Sharma.', { timeout: 15_000 });
  expect(reqs.decided.filter((d) => d.id === REQ2)).toEqual([{ id: REQ2, decision: 'declined', plan: null }]);

  // The list cannot be read: nothing is sold on an old list.
  reqs.rows.push(request(server, REQ3, 'Asha Verma'));
  await freshToday(page);
  const third = row(page, REQ3);
  await see(third.getByTestId('plan-request-approve'), { timeout: 15_000 });
  server.offline.add('owner_plan_requests');
  await third.getByTestId('plan-request-approve').tap();
  await expect(third).toContainText('Could not save. Check the internet and try again.', { timeout: 15_000 });
  server.reconnect();
  // Another desk answered while this list was old.
  Object.assign(reqs.rows.find((x) => x.id === REQ3), { status: 'declined', decidedAt: NOW.getTime() + 60_000, decidedBy: 'Sunita Verma' });
  await third.getByTestId('plan-request-approve').tap();
  await expect(third).toContainText('Someone already answered this request. The list is up to date now.', { timeout: 15_000 });
  await expect(third).toContainText('Declined by Sunita Verma.');
  await shot(page, 'phone-6-another-desk-answered');
  expect(reqs.decided.filter((d) => d.id === REQ3)).toEqual([]);
  expect(savedSince(server, from)).toEqual([]);
});

test('R-1182 phone: a plan from before the request brings no question, and Approve sells as before', async ({ page }) => {
  test.setTimeout(180_000);
  const { server, reqs, asha } = await gym(page, { with0182: true });
  await sellByHand(page, 'Asha Verma');
  const old = plansOf(server, asha)[0];
  const at = NOW.getTime() - 72 * HOUR;
  put(server, 'membership', old.id, { ...old.d, startsOn: '2026-10-14', endsOn: '2026-11-13', createdAt: at, updatedAt: at });
  reqs.rows.push(request(server, REQ, 'Asha Verma'));
  await freshToday(page);
  await see(row(page, REQ).getByTestId('plan-request-approve'), { timeout: 15_000 });
  await row(page, REQ).getByTestId('plan-request-approve').tap();
  await expect(row(page, REQ)).toContainText('Renewed by Ramesh Sharma: 14 Nov 2026 - 13 Dec 2026.', { timeout: 15_000 });
  await expect(ask(page, REQ)).toHaveCount(0);
  expect(plansOf(server, asha)).toHaveLength(2);
});

test('R-1182 phone: a day pass sold while a request for a month waits: it stays open, and Approve asks', async ({ page }) => {
  test.setTimeout(180_000);
  const { server, reqs, asha } = await gym(page, { with0182: true });
  const monthly = live(server, 'plan').find((p) => p.d.name === 'Monthly').d;
  put(server, 'plan', 'plan-day', { ...monthly, name: 'Day pass', durationUnit: 'day', durationCount: 1, priceP: 20_000, sortOrder: 99 });
  reqs.rows.push(request(server, REQ, 'Asha Verma'));
  await freshToday(page);
  await see(row(page, REQ).getByTestId('plan-request-approve'), { timeout: 15_000 });

  await openMember(page, 'Asha Verma');
  await page.getByRole('button', { name: /^(Sell membership|Renew)$/ }).first().tap();
  const s = sheet(page, 'Sell membership');
  await see(s.getByTestId('tile-sale-plan-plan-day'));
  await s.getByTestId('tile-sale-plan-plan-day').tap();
  await sellTo(s, 'payment');
  await s.getByLabel('Received now').fill('200');
  await sellSave(s);
  await expect(s).toBeHidden();
  expect(plansOf(server, asha).map((p) => [p.d.planName, p.d.endsOn])).toEqual([['Day pass', TODAY]]);
  // The server closed nothing, so nobody told her "Approved ... till today".
  expect(reqs.rows[0]).toMatchObject({ status: 'pending', membershipId: null, planName: 'Monthly' });

  await freshToday(page);
  const r = row(page, REQ);
  await see(r.getByTestId('plan-request-approve'), { timeout: 15_000 });
  await r.getByTestId('plan-request-approve').tap();
  await expect(ask(page, REQ)).toContainText('Asha Verma already has a newer plan: Day pass, until 17 Oct 2026. Did this answer the request?', { timeout: 15_000 });
  expect(plansOf(server, asha)).toHaveLength(1);
  await expectFitsPhone(page, 'on Today with the question after a day pass');
  await shot(page, 'phone-11-day-pass-question');
  await ask(page, REQ).getByTestId('plan-request-again').tap();
  await expect(r).toContainText('Renewed by Ramesh Sharma: 18 Oct 2026 - 17 Nov 2026.', { timeout: 15_000 });
  expect(plansOf(server, asha).map((p) => p.d.planName).sort()).toEqual(['Day pass', 'Monthly']);
});

test('R-1182 phone: the server refuses "Yes" with 0182 live: true words, then the normal buttons again', async ({ page }) => {
  test.setTimeout(180_000);
  const { server, reqs, asha } = await gym(page, { with0182: true });
  await sellByHand(page, 'Asha Verma');
  // Saved 10 minutes before the request: the panel allows a slow clock and asks, the server knows better.
  const sold = plansOf(server, asha)[0];
  const at = NOW.getTime() - HOUR - 600_000;
  put(server, 'membership', sold.id, { ...sold.d, createdAt: at, updatedAt: at });
  reqs.rows.push(request(server, REQ, 'Asha Verma'));
  await freshToday(page);
  const r = row(page, REQ);
  await see(r.getByTestId('plan-request-approve'), { timeout: 15_000 });
  await r.getByTestId('plan-request-approve').tap();
  await expect(ask(page, REQ)).toContainText(RENEW_ASK, { timeout: 15_000 });
  await ask(page, REQ).getByTestId('plan-request-close').tap();
  await expect(r).toContainText(NOT_CLOSED, { timeout: 15_000 });
  await expect(ask(page, REQ)).toHaveCount(0);
  await expect(r.getByTestId('plan-request-approve')).toBeEnabled();
  await expect(r.getByTestId('plan-request-decline')).toBeEnabled();
  expect(reqs.rows[0].status).toBe('pending');
  await expectFitsPhone(page, 'on Today after a refused Yes');
  await shot(page, 'phone-12-not-closed');
  // Approve still asks before it sells, then sells one more plan.
  await r.getByTestId('plan-request-approve').tap();
  await ask(page, REQ).getByTestId('plan-request-again').tap();
  await expect(r).toContainText('Renewed by Ramesh Sharma: 17 Nov 2026 - 16 Dec 2026.', { timeout: 15_000 });
  expect(plansOf(server, asha)).toHaveLength(2);
});

test('R-1182 phone: another desk answers it, and the row here follows at the next look', async ({ page }) => {
  test.setTimeout(180_000);
  const { server, reqs } = await gym(page, { with0182: true });
  const box = installAlertInbox(server);
  box.on = true;
  reqs.rows.push(request(server, REQ, 'Asha Verma'));
  const alert = { id: '0b8c1c1e-5790-4222-8333-000000000001', kind: 'plan_request', ref: REQ, line: 'Asha asked to renew their plan (Monthly).', route: '/', urgent: true, at: NOW.getTime() - HOUR };
  box.list.push(alert);
  await freshToday(page);
  await see(row(page, REQ).getByTestId('plan-request-approve'), { timeout: 15_000 });

  Object.assign(reqs.rows[0], { status: 'approved', decidedAt: NOW.getTime() + 60_000, decidedBy: 'Sunita Verma', membershipId: 'sold-there', startsOn: '2026-10-17', endsOn: '2026-11-16' });
  Object.assign(alert, { handledAt: NOW.getTime() + 60_000, handledHow: 'approved', handledBy: 'Sunita Verma' });
  await wait(page, 61_000);
  await expect(row(page, REQ)).toContainText('Renewed by Sunita Verma: 17 Oct 2026 - 16 Nov 2026.', { timeout: 15_000 });
  await expect(row(page, REQ).getByTestId('plan-request-approve')).toHaveCount(0);
});

for (const theme of ['light', 'dark']) {
  test(`R-1182 phone ${theme}: a pause that the owner gave by hand is not given twice without a question`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.addInitScript((t) => localStorage.setItem('forgeai.theme.v1', t), theme);
    const { server, reqs, asha } = await gym(page, { with0182: true });
    await sellByHand(page, 'Asha Verma');
    reqs.rows.push(pause(server, REQ, 'Asha Verma'));
    await openPlanDays(page);
    const lastDay = () => plansOf(server, asha)[0].d.endsOn;
    // R-1201: the freezes that are saved: first day, last day, asked in the app or not.
    const freezes = () => plansOf(server, asha)[0].d.freezes.map((f) => [f.from, f.to, f.app]);
    const ASKED = ['2026-10-20', '2026-10-26', true];
    await expect.poll(lastDay).toBe('2026-11-23');
    expect(freezes()).toEqual([[TODAY, plusDays(TODAY, 7), false]]);

    await freshToday(page);
    const r = row(page, REQ);
    await see(r.getByTestId('plan-request-approve'), { timeout: 15_000 });
    await r.getByTestId('plan-request-approve').tap();
    await expect(ask(page, REQ)).toContainText("Asha Verma's plan already got 7 extra days after this request. Was that this pause?", { timeout: 15_000 });
    await expect(ask(page, REQ).getByTestId('plan-request-close')).toHaveText('Yes, close the request');
    await expect(ask(page, REQ).getByTestId('plan-request-again')).toHaveText('No, add 7 more days');
    await expect(ask(page, REQ).getByTestId('plan-request-close')).toBeFocused();
    expect(lastDay()).toBe('2026-11-23');
    await expectFitsPhone(page, 'on Today with the pause question');
    await shot(page, `phone-${theme}-7-pause-question`);

    await ask(page, REQ).getByTestId('plan-request-close').tap();
    await expect(r).toContainText('Paused by Ramesh Sharma. Plan now ends 23 Nov 2026.', { timeout: 15_000 });
    expect(lastDay()).toBe('2026-11-23');
    expect(plansOf(server, asha)[0].d.notes).toContain('Pause given by hand (app #1a2b3c4d)');
    expect(freezes(), 'the days of the request take the place of the days given by hand').toEqual([ASKED]);

    // A second pause. Decline asks too; after that "No, add 7 more days" adds them.
    reqs.rows.push(pause(server, REQ2, 'Asha Verma'));
    await freshToday(page);
    const r2 = row(page, REQ2);
    await see(r2.getByTestId('plan-request-decline'), { timeout: 15_000 });
    await r2.getByTestId('plan-request-decline').tap();
    await expect(ask(page, REQ2).getByTestId('plan-request-again')).toHaveText('No, decline it', { timeout: 15_000 });
    expect(reqs.decided.filter((d) => d.id === REQ2)).toEqual([]);
    await freshToday(page);
    await see(r2.getByTestId('plan-request-approve'), { timeout: 15_000 });
    await r2.getByTestId('plan-request-approve').tap();
    await expect(ask(page, REQ2).getByTestId('plan-request-again')).toHaveText('No, add 7 more days', { timeout: 15_000 });
    await ask(page, REQ2).getByTestId('plan-request-again').tap();
    await expect(r2).toContainText('Paused by Ramesh Sharma. Plan now ends 30 Nov 2026.', { timeout: 15_000 });
    expect(lastDay()).toBe('2026-11-30');
    expect(freezes(), 'Approve saves the days of the request, not the day of the tap').toEqual([ASKED, ASKED]);
  });
}

/** On her page: Freeze / extra days, 7 days. */
async function openPlanDays(page) {
  await page.getByRole('button', { name: 'Freeze / extra days' }).first().tap();
  const f = sheet(page, 'Freeze / extra days');
  await f.getByRole('button', { name: 'Add 7 days' }).tap();
  await expect(f).toBeHidden();
}

test('R-1182 phone: a pause at the front desk, 3 states', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const { server, reqs, asha } = await gym(page, { with0182: true });
  await sellByHand(page, 'Asha Verma');
  await addDeskPerson(page);
  const member = server.records.get(`member:${asha}`).d;
  const plan = plansOf(server, asha)[0].d;
  const at = NOW.getTime();
  // Kabir: the owner gave him 7 days by hand. Meera: an Approve of the owner added the days, but its answer was lost.
  const other = (n, name, over) => {
    put(server, 'member', `mem-${n}`, { ...member, fullName: name, phone: `+91982901100${n}` });
    put(server, 'membership', `plan-${n}`, { ...plan, memberId: `mem-${n}`, requestId: null, endsOn: '2026-11-23', extraDaysAt: at, extraDays: 7, updatedAt: at, ...over });
  };
  other(2, 'Kabir Shah', { notes: '+7 days (Travel): 2026-11-16 -> 2026-11-23' });
  other(3, 'Meera Iyer', { notes: '+7 days (Freeze - asked in the app (app #3c4d5e6f)): 2026-11-16 -> 2026-11-23' });
  reqs.rows.push(pause(server, REQ, 'Asha Verma'), pause(server, REQ2, 'Kabir Shah'), pause(server, REQ3, 'Meera Iyer'));

  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone, SIGN_IN_CODE);
  await openRequests(desk, 'plan-request');
  await see(row(desk, REQ), { timeout: 15_000 });
  await expect(row(desk, REQ)).toContainText('Only the owner can approve a pause.');
  await expect(row(desk, REQ).getByTestId('plan-request-approve')).toHaveCount(0);
  await expect(row(desk, REQ2)).toContainText('The owner gave extra days for this. Only the owner can close it.');
  await expect(row(desk, REQ2).getByRole('button')).toHaveCount(0);
  await expect(row(desk, REQ3).getByTestId('plan-request-approve')).toHaveCount(1);
  await expect(row(desk, REQ3)).not.toContainText('Only the owner');
  await expectFitsPhone(desk, 'on Today at the front desk with 3 pauses');
  await shot(desk, 'phone-8-front-desk-pauses');

  const from = server.pushes.length;
  await row(desk, REQ3).getByTestId('plan-request-approve').tap();
  await expect(row(desk, REQ3)).toContainText(`Paused by ${DESK.name}. Plan now ends 23 Nov 2026.`, { timeout: 15_000 });
  await row(desk, REQ).getByTestId('plan-request-decline').tap();
  await expect(row(desk, REQ)).toContainText(`Declined by ${DESK.name}.`, { timeout: 15_000 });
  expect(savedSince(server, from)).toEqual([]);
});

// ---------------------------------------------------------------- joined online, then sold a plan by hand (D8)

/** What 0077/0081 self_join_send writes: she filled the "Become a member" page an hour ago, to start on 20 November. */
function joinsOnline(server, id, name, phone) {
  const at = NOW.getTime() - HOUR;
  const selfJoin = {
    v: 1, name, gender: 'female', planId: idOf(server, 'plan', 'name', 'Monthly'), planName: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000, joiningFeeP: 0, totalP: 150000,
    startsOn: '2026-11-20', pay: 'desk', paid: false, phoneChecked: true, lang: 'en', consents: { adultAt: at, healthAt: at, wording: '2026-11-14' }, at,
  };
  put(server, 'enquiry', id, { gymId: server.gym.gymId, name, phone, interest: 'Joined online: Monthly, starts 20 Nov.', followUpOn: TODAY, status: 'open', memberId: null, source: null, selfJoin, createdAt: at, updatedAt: at });
}

/** The pretend /api/pay with one join payment, paid with real money. */
async function payServer(page, join) {
  await page.context().route('**/api/switches', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: false, joinPay: true, aiCharge: false }) }));
  await page.route('**/api/pay/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
    const body = route.request().postDataJSON() ?? {};
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (path === 'desk') {
      return json({
        connectOn: true, testMode: false, canManage: true, switches: { ready: true, app: true, web: true },
        providers: [{ id: 'razorpay', name: 'Razorpay', fields: [], oauth: false, connection: { provider: 'razorpay', mode: 'live', testMode: false, via: 'keys', hint: '3456', on: true, offReason: '', connectedAt: '2026-10-01T04:00:00.000Z' } }],
      });
    }
    if (path === 'joins') return json({ joins: [join] });
    if (path === 'renews') return json({ renews: [] });
    if (path === 'paid') return json({ paid: [], shopPaid: [] });
    if (path === 'check') return json({ request: join, refunded: false });
    if (path === 'claim') return json({ token: 'lease-join', request: join });
    if (path === 'recorded') return json({ request: Object.assign(join, { recorded: true, receiptNo: body.receiptNo }) });
    return json({ request: null });
  });
}

/** In the request's form: the number is on the list already, and it is the same person. */
async function samePerson(form) {
  await see(form.getByTestId('r978-step-body-number'), { timeout: 15_000 });
  await formNext(form);
  await form.getByTestId('r978-same-yes').tap();
  await form.getByTestId('r995-same-confirm-yes').tap();
}

test('R-1182 phone: joined online, then sold a plan by hand: Approve and Make member ask first, Cancel saves nothing', async ({ page }) => {
  test.setTimeout(240_000);
  const { server } = await gym(page, { with0182: true });
  await sellByHand(page, 'Asha Verma');
  await addMember(page, { name: 'Neha Singh', phone: '90000 77005' });
  await sellByHand(page, 'Neha Singh');
  const asha = idOf(server, 'member', 'fullName', 'Asha Verma');
  const neha = idOf(server, 'member', 'fullName', 'Neha Singh');
  joinsOnline(server, 'join-asha', 'Asha Verma', '+919829011001');
  joinsOnline(server, 'join-neha', 'Neha Singh', '+919000077005');
  await payServer(page, {
    id: 'pr_aaaaaaaaaaaaaaaaaaaa', ref: 'join-neha', kind: 'join', memberId: null, amountP: 150000, label: 'Joining: Monthly', note: '', upiId: null, payee: 'Shakti Gym', provider: 'razorpay', providerName: 'Razorpay',
    testMode: false, url: null, status: 'paid', failed: false, paidP: 150000, method: 'upi', paymentId: 'pay_JOIN1', paidAt: '2026-10-17T03:40:00.000Z', late: false, receiptNo: null, recorded: false, createdAt: '2026-10-17T03:30:00.000Z', expiresAt: null, said: false,
  });
  await freshToday(page, 'online-join');
  const card = page.locator('#needs-online-joins');
  await expect(card.getByRole('button', { name: 'Approve Neha Singh' })).toHaveCount(1, { timeout: 20_000 });
  const words = (name) => `${name} already has a plan that was sold at the desk: Monthly, until 16 Nov 2026. If you approve, they get one more plan. Do you want one more plan?`;
  const asked = [];
  const reply = (yes) => page.once('dialog', (d) => {
    asked.push(d.message());
    void (yes ? d.accept() : d.dismiss());
  });
  const saved = (from) => savedSince(server, from).filter((r) => r.k === 'membership' || r.k === 'payment' || r.k === 'member');

  // Make member (she pays at the desk): Cancel saves nothing.
  let from = server.pushes.length;
  await see(card.getByRole('button', { name: 'Make Asha Verma a member' }));
  await card.getByRole('button', { name: 'Make Asha Verma a member' }).tap();
  const form = sheet(page, 'Membership request');
  await samePerson(form);
  for (let i = 0; i < 4; i += 1) {
    const payment = form.getByTestId('r978-step-body-payment');
    await see(payment.or(form.getByTestId('r978-next')).first());
    if (await payment.isVisible()) break;
    await formNext(form);
  }
  await form.getByLabel('Received now').fill('1500');
  await form.getByTestId('tile-sale-paid-by-cash').tap();
  await toCheck(form);
  reply(false);
  await form.getByTestId('member-form-save').tap();
  await expect(form).toContainText('Nothing was saved.', { timeout: 15_000 });
  expect(asked).toEqual([words('Asha Verma')]);
  expect(saved(from)).toEqual([]);
  expect(plansOf(server, asha)).toHaveLength(1);
  await shot(page, 'phone-9-make-member-nothing-saved');
  await form.getByRole('button', { name: 'Close' }).tap();
  await form.getByTestId('form-close-yes').tap(); // R-1314: words were typed
  await expect(form).toBeHidden();

  // Approve (paid online): Cancel saves nothing; then yes, one more plan, once.
  from = server.pushes.length;
  await see(card.getByRole('button', { name: 'Approve Neha Singh' }));
  await card.getByRole('button', { name: 'Approve Neha Singh' }).tap();
  await samePerson(form);
  await toCheck(form);
  reply(false);
  await form.getByTestId('member-form-save').tap();
  await expect(form).toContainText('Nothing was saved.', { timeout: 15_000 });
  expect(asked.at(-1)).toBe(words('Neha Singh'));
  expect(saved(from)).toEqual([]);
  await shot(page, 'phone-10-approve-nothing-saved');
  reply(true);
  await form.getByTestId('member-form-save').tap();
  await openPageAfterSave(page, 'Neha Singh');
  expect(asked).toHaveLength(3);
  expect(plansOf(server, neha).map((p) => p.d.startsOn).sort()).toEqual(['2026-10-17', '2026-11-20']);
});
