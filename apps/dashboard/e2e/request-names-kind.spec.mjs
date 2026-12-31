// F402 (openspec pause-request-told, part A): Today says what a request from the app is and who asks, and it says so when
// the member took the request back while the desk answered. On a phone and on a computer, against the fake gym server:
//  1. One pause, one renewal, then both: the line under "Needs you" and the first line of each row.
//  2. Taken back before the answer (nothing is saved), after the days of a pause were added, and at Decline.
//  3. Taken back after the sale of a renewal, and at "Yes, close the request" (no second plan, only the first sentence).
//     Then a pause whose days were saved but whose answer got lost: gone at the next try, and the card says the days are saved.
// Pictures go to e2e/.results/uat/f402-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { DESK, NOW, Refusal, SIGN_IN_CODE, addDeskPerson, addMember, addPlan, expectFitsPhone, openApp, openMember, secondPhone, see, sell, signIn, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const HOUR = 3_600_000;
const PHONE = { width: 360, height: 800 };
const SIZES = [{ name: 'phone', box: PHONE }, { name: 'computer', box: { width: 1280, height: 900 } }];
const REQ = '1a2b3c4d-0000-4000-8000-000000000001';
const REQ2 = '2b3c4d5e-0000-4000-8000-000000000002';
const REQ3 = '3c4d5e6f-0000-4000-8000-000000000003';
const RAVI = 'Ravi Kumar';
const ASHA = 'Asha Rao';

const goneWords = (name, kind = 'renewal') => `The ${kind} request from ${name} is no longer there. They may have taken it back.`;
const openButton = (page) => page.getByTestId('plan-request-gone-open');
const DAYS_SAVED = 'Their plan is changed already. Open their page and look at the last day.';
const PLAN_SAVED = 'A new plan is already saved for them, and its fee is due. If they do not want it, open their page and cancel that plan.';
const PLAN_SAVED_DESK = 'A new plan is already saved for them, and its fee is due. If they do not want it, ask the owner to cancel that plan.';

async function shot(page, name) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/f402-${name}.png`, fullPage: true, animations: 'disabled' });
}

const live = (server, kind) => [...server.records.values()].filter((r) => r.k === kind && !r.x);
const plansOf = (server, memberId) => live(server, 'membership').filter((r) => r.d.memberId === memberId).map((r) => r.d);
function idOf(server, kind, field, value) {
  const r = live(server, kind).find((x) => x.d[field] === value);
  if (!r) throw new Error(`no ${kind} ${value}`);
  return r.id;
}

/** What was saved since `from`, without the computer's own receipt series claim (kept as an enquiry record). */
const savedSince = (server, from) => server.pushes.slice(from).flat().filter((r) => !String(r.id).startsWith('deskseries-'));

/** The plan requests of the gym server. A request in `takenBack` is still in the list, and is deleted as the answer comes. */
function planRequests(server) {
  const state = { rows: [], decided: [], takenBack: new Set(), lost: new Set() };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_plan_requests') return state.rows.map((r) => ({ ...r }));
    if (fn !== 'owner_decide_plan_request') return base(fn, args);
    if (state.lost.has(args.p_request)) throw new Refusal('LOST');
    state.decided.push({ id: args.p_request, decision: args.p_decision });
    if (state.takenBack.has(args.p_request)) state.rows = state.rows.filter((r) => r.id !== args.p_request);
    const r = state.rows.find((x) => x.id === args.p_request);
    if (!r) throw new Refusal('GONE');
    throw new Error(`this test answers no request that is still there: ${r.id}`);
  };
  return state;
}

const renewal = (server, id, name, o = {}) => ({
  id, kind: 'renew', from: null, to: null, planId: idOf(server, 'plan', 'name', 'Monthly'), planName: 'Monthly', status: 'pending', createdAt: NOW.getTime() - HOUR,
  decidedAt: null, rosterId: idOf(server, 'member', 'fullName', name), memberName: name, decidedBy: null, membershipId: null, startsOn: null, endsOn: null, ...o,
});
/** A pause of 7 days, 20 to 26 October. */
const pause = (server, id, name) => renewal(server, id, name, { kind: 'freeze', from: '2026-10-20', to: '2026-10-26', planId: null, planName: null });

const row = (page, id) => page.locator(`[data-request-row="${id}"]`);
const needsLine = (page) => page.getByTestId('needs-you-plan-request');
const notice = (page) => page.getByTestId('plan-request-gone');

/** Today, read fresh from the server, at one screen size. */
async function freshToday(page, box) {
  await page.setViewportSize(box);
  await page.evaluate(() => {
    window.location.hash = '/';
  });
  await page.reload();
  await openPlanRequests(page);
}

/** F658: the requests stand under their line; the line opens them. */
async function openPlanRequests(page) {
  await see(needsLine(page), { timeout: 15_000 });
  if ((await needsLine(page).getAttribute('aria-expanded')) !== 'true') await needsLine(page).click();
  await expect(needsLine(page)).toHaveAttribute('aria-expanded', 'true');
}

/** An online gym with one plan (Monthly, Rs 1,500) and two members. */
async function gym(page) {
  await page.setViewportSize(PHONE);
  const server = await openApp(page);
  const reqs = planRequests(server);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: RAVI, phone: '98290 11001' });
  await addMember(page, { name: ASHA, phone: '98290 11002' });
  return { server, reqs, ravi: idOf(server, 'member', 'fullName', RAVI), asha: idOf(server, 'member', 'fullName', ASHA) };
}

for (const { name: size, box } of SIZES) {
  test(`F402 ${size}: a request says what it is and who asks`, async ({ page }) => {
    test.setTimeout(180_000);
    const { server, reqs } = await gym(page);

    reqs.rows = [pause(server, REQ, RAVI)];
    await freshToday(page, box);
    await see(row(page, REQ), { timeout: 15_000 });
    await expect(needsLine(page)).toContainText('Ravi Kumar asks to pause their plan');
    await expect(needsLine(page)).toContainText('20 Oct 2026 to 26 Oct 2026');
    await expect(row(page, REQ)).toContainText('Pause request from Ravi Kumar');
    await expect(row(page, REQ).getByTestId('plan-request-name')).toHaveText(RAVI);
    await expect(row(page, REQ)).toContainText('Pause 20 Oct 2026 - 26 Oct 2026 (7 days)');
    await shot(page, `${size}-1-one-pause`);

    reqs.rows = [renewal(server, REQ2, ASHA)];
    await freshToday(page, box);
    await see(row(page, REQ2), { timeout: 15_000 });
    await expect(needsLine(page)).toContainText('Asha Rao asks for a plan'); // F658: she never had one
    await expect(needsLine(page)).toContainText('Monthly');
    await expect(row(page, REQ2)).toContainText('Renewal request from Asha Rao');
    await expect(row(page, REQ2)).toContainText('Renew: Monthly');
    await shot(page, `${size}-2-one-renewal`);

    reqs.rows = [pause(server, REQ, RAVI), renewal(server, REQ2, ASHA), pause(server, REQ3, ASHA)];
    await freshToday(page, box);
    await see(row(page, REQ3), { timeout: 15_000 });
    await expect(needsLine(page)).toContainText('3 requests to answer');
    await expect(notice(page)).toHaveCount(0);
    if (size === 'phone') await expectFitsPhone(page, 'on Today with 3 requests');
    await shot(page, `${size}-3-several`);
  });

  test(`F402 ${size}: taken back before the answer, after the days of a pause, and at Decline`, async ({ page }) => {
    test.setTimeout(180_000);
    const { server, reqs, ravi } = await gym(page);
    await openMember(page, RAVI);
    await sell(page, { received: '1500' });
    reqs.rows = [renewal(server, REQ, ASHA), pause(server, REQ2, RAVI), pause(server, REQ3, RAVI)];
    await freshToday(page, box);
    await see(row(page, REQ).getByTestId('plan-request-approve'), { timeout: 15_000 });
    const lastDay = () => plansOf(server, ravi)[0].endsOn;
    expect(lastDay()).toBe('2026-11-16');

    // Asha took hers back a moment ago: the list is read before anything is saved.
    const from = server.pushes.length;
    reqs.rows = reqs.rows.filter((r) => r.id !== REQ);
    await row(page, REQ).getByTestId('plan-request-approve').click();
    await expect(notice(page)).toHaveText(goneWords(ASHA), { timeout: 15_000 });
    await expect(row(page, REQ)).toHaveCount(0);
    expect(reqs.decided).toEqual([]);
    expect(savedSince(server, from)).toEqual([]);
    await see(notice(page));
    await shot(page, `${size}-4-gone-before`);

    // Ravi takes a pause back in the same second as Approve: the 7 days are on his plan already.
    reqs.takenBack.add(REQ2);
    await row(page, REQ2).getByTestId('plan-request-approve').click();
    await expect(notice(page)).toHaveText(`${goneWords(RAVI, 'pause')} ${DAYS_SAVED}`, { timeout: 15_000 });
    await expect(row(page, REQ2)).toHaveCount(0);
    expect(reqs.decided).toEqual([{ id: REQ2, decision: 'approved' }]);
    expect(lastDay()).toBe('2026-11-23');
    await see(notice(page));
    await see(openButton(page));
    if (size === 'phone') await expectFitsPhone(page, 'on Today with a pause that was taken back');
    await shot(page, `${size}-5-gone-after-days`);

    // At Decline nothing was given, so only the first sentence. It was the last request, and the card stays for it.
    reqs.takenBack.add(REQ3);
    await row(page, REQ3).getByTestId('plan-request-decline').click();
    await expect(row(page, REQ3)).toHaveCount(0, { timeout: 15_000 });
    await expect(notice(page)).toHaveText(goneWords(RAVI, 'pause'), { timeout: 15_000 });
    expect(reqs.decided.at(-1)).toEqual({ id: REQ3, decision: 'declined' });
    expect(lastDay()).toBe('2026-11-23');
    await see(notice(page));
    await expect(openButton(page)).toHaveCount(0);
    await shot(page, `${size}-6-gone-at-decline`);
  });

  test(`F402 ${size}: taken back after the sale of a renewal, and at "Yes, close the request"`, async ({ page }) => {
    test.setTimeout(180_000);
    const { server, reqs, asha } = await gym(page);
    reqs.rows = [renewal(server, REQ, ASHA), renewal(server, REQ2, ASHA)];
    await freshToday(page, box);
    await see(row(page, REQ).getByTestId('plan-request-approve'), { timeout: 15_000 });

    reqs.takenBack.add(REQ);
    await row(page, REQ).getByTestId('plan-request-approve').click();
    await expect(notice(page)).toHaveText(`${goneWords(ASHA)} ${PLAN_SAVED}`, { timeout: 15_000 });
    await expect(row(page, REQ)).toHaveCount(0);
    expect(plansOf(server, asha).map((p) => [p.planName, p.requestId])).toEqual([['Monthly', REQ]]);
    await see(notice(page));
    if (size === 'phone') await expectFitsPhone(page, 'on Today with a renewal that was taken back');
    await see(openButton(page));
    await shot(page, `${size}-7-gone-after-sale`);

    // The next answer clears the notice. She has a newer plan now, so the desk is asked first (R-1182), and says yes.
    await row(page, REQ2).getByTestId('plan-request-approve').click();
    const ask = row(page, REQ2).getByTestId('plan-request-ask');
    await expect(ask).toContainText('Asha Rao already has a newer plan: Monthly, until 16 Nov 2026. Did this answer the request?', { timeout: 15_000 });
    await expect(notice(page)).toHaveCount(0);
    const from = server.pushes.length;
    reqs.takenBack.add(REQ2);
    await ask.getByTestId('plan-request-close').click();
    await expect(notice(page)).toHaveText(goneWords(ASHA), { timeout: 15_000 });
    await expect(row(page, REQ2)).toHaveCount(0);
    expect(savedSince(server, from)).toEqual([]);
    expect(plansOf(server, asha)).toHaveLength(1);
    await see(notice(page));
    await shot(page, `${size}-8-gone-at-close`);

    // The 7 days are saved, the answer gets lost, and she takes the pause back: the next try says that her plan is changed.
    reqs.rows = [pause(server, REQ3, ASHA)];
    reqs.lost.add(REQ3);
    await freshToday(page, box);
    const approve = row(page, REQ3).getByTestId('plan-request-approve');
    await see(approve, { timeout: 15_000 });
    const lastDay = () => plansOf(server, asha)[0].endsOn;
    expect(lastDay()).toBe('2026-11-16');
    await approve.click();
    await expect.poll(lastDay).toBe('2026-11-23');
    await expect(approve).toBeEnabled({ timeout: 15_000 });
    await expect(notice(page)).toHaveCount(0);
    reqs.rows = [];
    await approve.click();
    await expect(notice(page)).toHaveText(`${goneWords(ASHA, 'pause')} ${DAYS_SAVED}`, { timeout: 15_000 });
    expect(lastDay()).toBe('2026-11-23');
    await openButton(page).click();
    await expect(page).toHaveURL(new RegExp(`#/members/${asha}`));
  });
}

test('F402 phone: the front desk sells a renewal that was taken back, and reads "ask the owner"', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const { server, reqs, asha } = await gym(page);
  await addDeskPerson(page);
  reqs.rows = [renewal(server, REQ, ASHA)];
  reqs.takenBack.add(REQ);
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone, SIGN_IN_CODE);
  await openPlanRequests(desk);
  await see(row(desk, REQ).getByTestId('plan-request-approve'), { timeout: 15_000 });
  await row(desk, REQ).getByTestId('plan-request-approve').tap();
  await expect(notice(desk)).toHaveText(`${goneWords(ASHA)} ${PLAN_SAVED_DESK}`, { timeout: 15_000 });
  expect(plansOf(server, asha)).toHaveLength(1);
  await see(openButton(desk));
  await expectFitsPhone(desk, 'on Today at the front desk with a renewal that was taken back');
  await shot(desk, 'phone-9-front-desk-gone-after-sale');
});
