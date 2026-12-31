// R-1198 (openspec desk-day-fixes): the repairs of a day at the front desk, on the real screens of the gym panel, against
// the pretend gym server. A test has the title of its scenario in the plan. The parts:
//  - import: each new plan of the file shows with its length before the owner adds the list;
//  - an archived member who buys a plan is back on the Members list, or the page says what to tap;
//  - after a call to an enquiry that is due, the page asks for the next day;
//  - "Sign out of this device?" says how this person comes back;
//  - a pasted number finds the person on six pages; the fees reminder names UPI only when the gym can take it.
// Made-up people only. Pictures go to e2e/.results/uat/desk-day-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';

import { expect, test } from '@playwright/test';

import { BranchNetwork } from './branchNet.mjs';
import {
  DESK,
  NOW,
  OWNER,
  Refusal,
  TODAY,
  addDeskPerson,
  addMember,
  addPlan,
  fixClock,
  open,
  openApp,
  openRequests,
  secondPhone,
  see,
  sell,
  sellSave,
  sellTo,
  sheet,
  signIn,
  startOnlineGym,
  tile,
  typeSignIn,
  wait,
} from './support.mjs';
import { openTodayRow } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });

const HOUR = 3_600_000;
const SIZE = { phone: { width: 360, height: 800 }, computer: { width: 1280, height: 900 } };
const SIZES = Object.keys(SIZE);
const SALE = /^(Renew|Sell) membership$/;
const main = (page) => page.getByRole('main');

/** On a phone nothing may be wider than the screen. `name` starts with "phone-" or "computer-". */
async function shot(page, name) {
  if (name.startsWith('phone-')) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name}: no sideways scroll`).toBeLessThanOrEqual(page.viewportSize().width);
  }
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/desk-day-${name}.png`, animations: 'disabled' });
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

const memberOf = (server, name) => server.rows('member').find((m) => m.fullName === name);
const plansOf = (server, name) => server.rows('membership').filter((m) => m.memberId === memberOf(server, name).id);
const moneyOf = (server, name) => server.rows('payment').filter((p) => p.memberId === memberOf(server, name).id);
/** What was saved since push number `from`, without the computer's own receipt series. */
const savedSince = (server, from) => server.pushes.slice(from).flat().filter((r) => !String(r.id).startsWith('deskseries-'));

/** The server refuses, with `code`, each push for which `when` is true. Gives the tries so far, and the way back. */
function refuse(server, code, when) {
  const base = server.answer;
  const state = { tries: 0, end: () => { server.answer = base; } };
  server.answer = (fn, args) => {
    if (fn === 'crm_push' && args.p_records.some(when)) {
      state.tries += 1;
      throw new Refusal(code);
    }
    return base.call(server, fn, args);
  };
  return state;
}

// ---------------------------------------------------------------- import

const HEAD = 'Name,Mobile,Plan,Plan start,Valid till,Plan price,Amount paid,Payment date';
const PREVIEW_FILE = [
  HEAD,
  'Kiran Rao,9876543201,Gold 1500 Monthly,01/12/2026,,1500,1500,17/10/2026',
  'Meera Shah,9876543202,3 Days a Week Monthly,05/10/2026,,1000,1000,05/10/2026',
];
const CORRECT = 'If a length is wrong, correct the plan name in your file, then tap “Choose another file”.';
const newPlans = (page) => page.getByTestId('import-new-plans');
const newPlan = (page) => page.getByTestId('import-new-plan');

async function csv(testInfo, name, lines) {
  const path = testInfo.outputPath(name);
  await writeFile(path, `${lines.join('\n')}\n`);
  return path;
}

/** `button`: "Choose file" on the empty page, "Choose another file" on the review. */
async function choose(page, path, button = 'Choose file') {
  const b = page.getByRole('button', { name: button, exact: true });
  await see(b);
  const chooser = page.waitForEvent('filechooser');
  await b.click();
  await (await chooser).setFiles(path);
  await see(page.getByText('Check the list', { exact: true }));
}

async function onlineGym(page) {
  const server = await openApp(page);
  await startOnlineGym(page);
  return server;
}

for (const size of SIZES) {
  test.describe(`import, ${size}`, () => {
    test('the owner reads the preview', async ({ page }, testInfo) => {
      const server = await onlineGym(page);
      await fresh(page, size, '/members/import');
      const from = server.pushes.length;
      await choose(page, await csv(testInfo, 'two-plans.csv', PREVIEW_FILE));

      await see(newPlans(page));
      await expect(newPlans(page)).toContainText('New plans from this file:');
      await expect(newPlan(page)).toHaveText(['Gold 1500 Monthly: 1 month', '3 Days a Week Monthly: 1 month']);
      await expect(newPlans(page)).toContainText(CORRECT);
      await expect(newPlans(page)).not.toContainText('more');
      await expect(main(page)).toContainText('2 members come with their plan and its dates (2 plan names).');
      await expect(main(page)).toContainText('Paid in your file: ₹2,500.');
      await expect(page.getByTestId('import-new-plans-failed')).toHaveCount(0);
      expect(savedSince(server, from)).toEqual([]); // only a preview
      await shot(page, `${size}-import-new-plans`);
    });
  });
}

test.describe('import', () => {
  test('a price before the word (the reported case)', async ({ page }, testInfo) => {
    const server = await onlineGym(page);
    await fresh(page, 'phone', '/members/import');
    await choose(page, await csv(testInfo, 'two-plans.csv', PREVIEW_FILE));
    await page.getByRole('button', { name: 'Add 2 members' }).click();
    await expect(main(page)).toContainText('2 added, 0 skipped', { timeout: 15_000 });

    // The server has two plans of one month, and one membership and one receipt for each member.
    await expect.poll(() => server.rows('payment').length, { timeout: 15_000 }).toBe(2);
    expect(server.rows('plan').map((p) => [p.name, p.durationUnit, p.durationCount])).toEqual([
      ['Gold 1500 Monthly', 'month', 1],
      ['3 Days a Week Monthly', 'month', 1],
    ]);
    expect(plansOf(server, 'Kiran Rao').map((m) => [m.planName, m.startsOn, m.endsOn])).toEqual([['Gold 1500 Monthly', '2026-12-01', '2026-12-31']]);
    expect(plansOf(server, 'Meera Shah').map((m) => [m.planName, m.startsOn, m.endsOn])).toEqual([['3 Days a Week Monthly', '2026-10-05', '2026-11-04']]);
    expect(moneyOf(server, 'Kiran Rao').map((p) => p.amountP)).toEqual([150000]);
    expect(moneyOf(server, 'Meera Shah').map((p) => p.amountP)).toEqual([100000]);

    // His page has the right end day.
    await goTo(page, `/members/${memberOf(server, 'Kiran Rao').id}`);
    await see(page.getByRole('heading', { name: 'Kiran Rao', exact: true }));
    await expect(main(page)).toContainText('1 Dec 2026 → 31 Dec 2026');
    await shot(page, 'phone-import-member-page');
  });

  test('many new plans', async ({ page }, testInfo) => {
    await onlineGym(page);
    await fresh(page, 'phone', '/members/import');
    const n = Array.from({ length: 11 }, (_, i) => i + 1);
    const rows = n.map((i) => `Member ${i},98765432${String(i).padStart(2, '0')},Gold ${i} Months,05/10/2026,,1000,1000,05/10/2026`);
    await choose(page, await csv(testInfo, 'eleven-plans.csv', [HEAD, ...rows]));
    await see(newPlans(page));
    await expect(newPlan(page)).toHaveText(n.slice(0, 8).map((i) => `Gold ${i} Months: ${i === 1 ? '1 month' : `${i} months`}`));
    await see(newPlans(page).getByText('and 3 more', { exact: true }));
    await expect(main(page)).toContainText('(11 plan names)');
    await expect(newPlans(page)).toContainText(CORRECT);
    await shot(page, 'phone-import-many-plans');
  });

  test('a file for several branches', async ({ page }, testInfo) => {
    const net = new BranchNetwork();
    await net.attach(page.context());
    await fixClock(page, NOW);
    await page.goto('./');
    await startOnlineGym(page);
    await addSecondBranch(page);
    await goTo(page, '/members/import');
    await choose(
      page,
      await csv(testInfo, 'two-branches.csv', [
        'Name,Mobile,Branch,Plan,Plan start,Plan price,Amount paid,Payment date',
        'Kiran Rao,9876543201,Shakti Gym,Gold 3 Months,05/10/2026,3000,3000,05/10/2026',
        'Meera Shah,9876543202,Vaishali,Gold 3 Months,05/10/2026,3000,3000,05/10/2026',
      ]),
    );
    await expect(newPlan(page)).toHaveText(['Shakti Gym, Gold 3 Months: 3 months', `${BRANCH2}, Gold 3 Months: 3 months`], { timeout: 20_000 });
    await expect(newPlans(page)).toContainText(CORRECT);
    await see(newPlans(page));
    await shot(page, 'phone-import-two-branches');

    await page.getByRole('button', { name: 'Add 2 members' }).click();
    await expect(main(page)).toContainText('2 added', { timeout: 20_000 });
    for (const [i, name] of ['Kiran Rao', 'Meera Shah'].entries()) {
      await expect.poll(() => net.servers[i].rows('membership').length, { timeout: 15_000 }).toBe(1);
      expect(net.servers[i].rows('plan').map((p) => [p.name, p.durationUnit, p.durationCount])).toEqual([['Gold 3 Months', 'month', 3]]);
      expect(plansOf(net.servers[i], name).map((m) => m.endsOn)).toEqual(['2027-01-04']);
    }
  });

  test('rows with dates and no plan name', async ({ page }, testInfo) => {
    await onlineGym(page);
    await fresh(page, 'phone', '/members/import');
    await choose(page, await csv(testInfo, 'no-plan-column.csv', ['Name,Mobile,Plan start,Valid till', 'Kiran Rao,9876543201,05/10/2026,04/11/2026']));
    await expect(newPlan(page)).toHaveText(['Rows with no plan name get the plan “Imported plan”: 1 month']);
    await expect(newPlans(page)).not.toContainText('correct the plan name');
    await see(newPlans(page));
    await shot(page, 'phone-import-no-plan-name');
  });

  test('the owner corrects the file', async ({ page }, testInfo) => {
    const server = await onlineGym(page);
    await fresh(page, 'phone', '/members/import');
    const file = (plan) => [HEAD, `Kiran Rao,9876543201,${plan},05/10/2026,,3000,3000,05/10/2026`];
    await choose(page, await csv(testInfo, 'first.csv', file('Silver 2 Months')));
    await expect(newPlan(page)).toHaveText(['Silver 2 Months: 2 months']);
    await choose(page, await csv(testInfo, 'corrected.csv', file('Silver 3 Months')), 'Choose another file');
    await expect(newPlan(page)).toHaveText(['Silver 3 Months: 3 months']);
    await expect(newPlans(page)).not.toContainText('2 months');
    await see(newPlans(page));
    await shot(page, 'phone-import-corrected-file');

    // Only the plan of the second file is made.
    await page.getByRole('button', { name: /^Add 1 member$/ }).click();
    await expect.poll(() => server.rows('membership').length, { timeout: 15_000 }).toBe(1);
    expect(server.rows('plan').map((p) => [p.name, p.durationCount])).toEqual([['Silver 3 Months', 3]]);
    expect(plansOf(server, 'Kiran Rao').map((m) => m.endsOn)).toEqual(['2027-01-04']);
  });

  test('still works: the front desk sees no plans to add', async ({ page, browser }, testInfo) => {
    const server = await onlineGym(page);
    await addDeskPerson(page);
    const path = await csv(testInfo, 'two-plans.csv', PREVIEW_FILE);
    const desk = await secondPhone(browser, server);
    await signIn(desk, DESK.phone);
    await fresh(desk, 'phone', '/members/import');
    await choose(desk, path);
    await expect(main(desk)).toContainText('2 members have a plan in this file. Only the owner can add plans and payments. Members are added now. Plans are added when the owner imports the same file.');
    // The owner's page, with the same file, has the list by now; the front desk's page has none.
    await fresh(page, 'phone', '/members/import');
    await choose(page, path);
    await expect(newPlan(page)).toHaveCount(2);
    await expect(newPlans(desk)).toHaveCount(0);
    await expect(main(desk)).not.toContainText('New plans from this file:');
    await see(desk.getByText('Only the owner can add plans and payments.', { exact: false }));
    await shot(desk, 'phone-import-front-desk');
  });
});

const BRANCH2 = 'Shakti Gym, Vaishali';

/** Settings -> Branches -> Add a branch, with no plans copied. The first branch stays open. */
async function addSecondBranch(page) {
  await open(page, 'Settings');
  await page.getByRole('button', { name: 'Add a branch' }).click();
  const s = sheet(page, 'Add a branch');
  await s.getByLabel('Branch name').fill(BRANCH2);
  await s.getByRole('checkbox', { name: 'Copy this branch’s plans to the new branch' }).uncheck();
  await s.getByRole('button', { name: 'Add branch' }).click();
  await expect(s).toBeHidden();
}

// ---------------------------------------------------------------- an archived member buys a plan

const ASHA = 'Asha Verma';
const W8 = `${ASHA} is archived. When you save this plan, they come back to your Members list.`;
const W10 = `The plan is saved, but ${ASHA} is still archived. Open their page and tap “Restore member”.`;
const W10A = `${ASHA} is archived but has a plan. When the internet is on, tap “Restore member”.`;
const REQ = '1a2b3c4d-0000-4000-8000-000000000001';
const archivedLine = (page) => page.getByTestId('archived-with-plan');
const memberChip = (page, label) => page.getByRole('group', { name: 'Filter members' }).getByRole('button', { name: new RegExp(`^${label}`) });
const isArchived = (server) => memberOf(server, ASHA).archived === true;

/**
 * A gym with Monthly at Rs 1,500, Dev, and Asha: her plan runs from 21 Sep to 20 Oct and is paid (`received`: less than
 * that). `archivedAt`: when she was archived, null = she is not. `soldAt`: a second plan, sold by hand at that time.
 */
async function gymWithAsha(page, { archivedAt = NOW.getTime() - 24 * HOUR, received = '1500', soldAt = null } = {}) {
  const server = await onlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500' });
  await addMember(page, { name: ASHA, phone: '98765 43201' });
  await sell(page, { received });
  await expect.poll(() => server.rows('payment').length, { timeout: 15_000 }).toBe(1);

  const sept = Date.parse('2026-09-21T10:00:00+05:30');
  const asha = memberOf(server, ASHA);
  const [plan] = server.rows('membership');
  const [paid] = server.rows('payment');
  const old = { ...plan, startsOn: '2026-09-21', endsOn: '2026-10-20', createdAt: sept, updatedAt: sept };
  put(server, 'membership', plan.id, old);
  put(server, 'payment', paid.id, { ...paid, paidOn: '2026-09-21', createdAt: sept });
  put(server, 'member', 'member-dev', { ...asha, fullName: 'Dev Mehta', phone: '+919876543202', archived: false });
  if (soldAt !== null) put(server, 'membership', 'plan-by-hand', { ...old, startsOn: '2026-10-21', endsOn: '2026-11-20', createdAt: soldAt, updatedAt: soldAt });
  put(server, 'member', asha.id, { ...asha, joinedOn: '2026-09-21', archived: archivedAt !== null, updatedAt: archivedAt ?? sept });
  return { server, at: `/members/${asha.id}`, id: asha.id };
}

const onHerPage = (page) => see(page.getByRole('heading', { name: ASHA, exact: true }), { timeout: 15_000 });

/** Her page -> Renew. The form stands at its first step. */
async function openRenew(page) {
  await page.getByRole('button', { name: 'Renew', exact: true }).first().click();
  const s = sheet(page, SALE);
  await see(s.locator('[data-testid^="r978-step-body-"]'));
  return s;
}

/** Rs 1,500 received, then the save button. */
async function payAndSave(s) {
  await sellTo(s, 'payment');
  await s.getByLabel('Received now').fill('1500');
  await sellSave(s);
}

/** The new plan is on the server once: Monthly, 21 Oct to 20 Nov, Rs 1,500. */
function oneNewPlan(server) {
  const fresh = plansOf(server, ASHA).filter((m) => m.startsOn !== '2026-09-21');
  expect(fresh.map((m) => [m.planName, m.startsOn, m.endsOn, m.priceP])).toEqual([['Monthly', '2026-10-21', '2026-11-20', 150000]]);
}

/** The renewal requests of the member app, as the gym server answers them. `gone`: an answered request leaves the list. */
function renewRequest(server, memberId, { hoursAgo, gone = false }) {
  const row = {
    id: REQ, kind: 'renew', from: null, to: null, planId: server.rows('plan')[0].id, planName: 'Monthly', status: 'pending', createdAt: NOW.getTime() - hoursAgo * HOUR,
    decidedAt: null, rosterId: memberId, memberName: ASHA, decidedBy: null, membershipId: null, startsOn: null, endsOn: null,
  };
  const state = { row, decided: [] };
  const base = server.answer;
  server.answer = (fn, args) => {
    if (fn === 'owner_plan_requests') return gone && row.status !== 'pending' ? [] : [{ ...row }];
    if (fn !== 'owner_decide_plan_request') return base.call(server, fn, args);
    state.decided.push({ id: args.p_request, decision: args.p_decision, plan: args.p_membership });
    const sold = server.records.get(`membership:${args.p_membership}`)?.d;
    if (!sold || sold.memberId !== memberId) throw new Refusal('NOT_DONE');
    Object.assign(row, { status: 'approved', decidedAt: NOW.getTime() + 60_000, decidedBy: OWNER.name, membershipId: args.p_membership, startsOn: sold.startsOn, endsOn: sold.endsOn });
    return { ...row };
  };
  return state;
}

const requestRow = (page) => page.locator(`[data-request-row="${REQ}"]`);

for (const size of SIZES) {
  test.describe(`back on the list, ${size}`, () => {
    test('an archived member renews (the reported case)', async ({ page }) => {
      const { server, at } = await gymWithAsha(page);
      await fresh(page, size, '/members');
      await expect(memberChip(page, 'All')).toHaveText(/1/, { timeout: 15_000 });
      await expect(memberChip(page, 'Archived')).toHaveText(/1/);
      await expect(main(page).getByRole('link', { name: /Asha Verma/ })).toHaveCount(0);

      await goTo(page, at);
      await onHerPage(page);
      await expect(archivedLine(page)).toHaveCount(0); // her plan is older than the archive
      const s = await openRenew(page);
      await expect(s.getByTestId('sell-brings-back')).toHaveText(W8);
      await shot(page, `${size}-archived-renew-form`);
      await payAndSave(s);
      await expect(s).toBeHidden({ timeout: 15_000 });
      await see(page.getByText(`Membership saved. Receipt 2026-27/0002. ${ASHA} is back in your Members list.`, { exact: true }));
      await shot(page, `${size}-archived-is-back`);
      await see(page.getByRole('button', { name: 'Archive member' }));
      await expect(archivedLine(page)).toHaveCount(0);

      oneNewPlan(server);
      expect(moneyOf(server, ASHA).map((p) => p.amountP)).toEqual([150000, 150000]);
      expect(isArchived(server)).toBe(false);
      await goTo(page, '/members');
      await see(main(page).getByRole('link', { name: /Asha Verma/ }));
      await expect(memberChip(page, 'All')).toHaveText(/2/);
      await expect(memberChip(page, 'Archived')).toHaveText(/0/);
      await shot(page, `${size}-archived-in-members`);
    });
  });
}

test.describe('back on the list', () => {
  test('approve a renewal from the app', async ({ page }) => {
    const { server, id } = await gymWithAsha(page);
    const reqs = renewRequest(server, id, { hoursAgo: 1 });
    await fresh(page, 'computer', '/');
    await openRequests(page, 'plan-request');
    await see(requestRow(page).getByTestId('plan-request-approve'), { timeout: 15_000 });
    await requestRow(page).getByTestId('plan-request-approve').click();
    await expect(requestRow(page)).toContainText(`Renewed by ${OWNER.name}: 21 Oct 2026 - 20 Nov 2026.`, { timeout: 15_000 });
    await expect.poll(() => isArchived(server), { timeout: 15_000 }).toBe(false);
    oneNewPlan(server);
    expect(reqs.decided).toHaveLength(1);
    expect(moneyOf(server, ASHA)).toHaveLength(1); // approving takes no money
    await expect(page.getByTestId('request-still-archived')).toHaveCount(0);
    await goTo(page, '/members');
    await see(main(page).getByRole('link', { name: /Asha Verma/ }));
    await expect(memberChip(page, 'All')).toHaveText(/2/);
  });

  test('close a request that the desk did by hand', async ({ page }) => {
    const { server, id } = await gymWithAsha(page, { archivedAt: NOW.getTime() - 2 * HOUR, soldAt: NOW.getTime() - HOUR });
    const reqs = renewRequest(server, id, { hoursAgo: 3 });
    await fresh(page, 'phone', '/');
    await closeByHand(page);
    await expect.poll(() => isArchived(server), { timeout: 15_000 }).toBe(false);
    oneNewPlan(server);
    expect(reqs.decided).toEqual([{ id: REQ, decision: 'approved', plan: 'plan-by-hand' }]);
    await goTo(page, '/members');
    await see(main(page).getByRole('link', { name: /Asha Verma/ }));
  });

  test('archived on purpose with a running plan', async ({ page }) => {
    const { server, id, at } = await gymWithAsha(page, { archivedAt: NOW.getTime() - HOUR, soldAt: NOW.getTime() - 2 * HOUR });
    const reqs = renewRequest(server, id, { hoursAgo: 3 });
    await fresh(page, 'phone', at);
    await onHerPage(page);
    await see(page.getByRole('button', { name: 'Restore member' }));
    await expect(archivedLine(page)).toHaveCount(0);
    const from = server.pushes.length;
    await goTo(page, '/');
    await closeByHand(page);
    expect(reqs.decided).toEqual([{ id: REQ, decision: 'approved', plan: 'plan-by-hand' }]);
    await expect(page.getByTestId('request-still-archived')).toHaveCount(0);
    expect(savedSince(server, from)).toEqual([]);
    expect(isArchived(server)).toBe(true);
  });

  test('no internet', async ({ page }) => {
    const { server, at } = await gymWithAsha(page);
    await fresh(page, 'phone', at);
    await onHerPage(page);
    // With internet: the promise shows, and this device gets its own receipt series.
    let s = await openRenew(page);
    await expect(s.getByTestId('sell-brings-back')).toHaveText(W8);
    await seriesKept(page, server);
    await s.getByTestId('sell-cancel').click();
    await expect(s).toBeHidden();

    server.disconnect();
    await wait(page, 16_000);
    await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 15_000 });
    s = await openRenew(page);
    await expect(s.getByTestId('sell-brings-back')).toHaveCount(0);
    await payAndSave(s);
    await expect(s).toBeHidden({ timeout: 20_000 });
    await see(page.getByText(/^Membership saved on this device\. Receipt 2026-27\/D1-0001\. It goes online when the internet is back\.$/));
    await expect(archivedLine(page)).toHaveText(W10A);
    await see(archivedLine(page));
    await shot(page, 'phone-archived-offline-line');
    expect(plansOf(server, ASHA)).toHaveLength(1);

    // The plan goes online by itself, once. She stays archived, and the line stays, also after a reload.
    server.reconnect();
    await wait(page, 16_000);
    await expect.poll(() => plansOf(server, ASHA).length, { timeout: 60_000 }).toBe(2);
    oneNewPlan(server);
    expect(isArchived(server)).toBe(true);
    await page.reload();
    await onHerPage(page);
    await expect(archivedLine(page)).toHaveText(W10A);
    await page.getByRole('button', { name: 'Restore member' }).click();
    await expect(archivedLine(page)).toHaveCount(0, { timeout: 15_000 });
    await expect.poll(() => isArchived(server), { timeout: 15_000 }).toBe(false);
    expect(moneyOf(server, ASHA)).toHaveLength(2);
  });

  test('no answer from the server', async ({ page }) => {
    const { server, at } = await gymWithAsha(page);
    await fresh(page, 'computer', at);
    await onHerPage(page);
    const s = await openRenew(page);
    const no = refuse(server, 'TRY_AGAIN', (r) => r.k === 'membership');
    await payAndSave(s);
    await expect(s).toContainText('It is kept on this device and sent when the internet is back.', { timeout: 20_000 });
    expect(isArchived(server)).toBe(true);
    await s.getByRole('button', { name: 'Close', exact: true }).click(); // the step "Check and save" has Back, not Cancel
    await expect(s).toBeHidden();
    await expect(archivedLine(page)).toHaveText(W10A);
    await see(archivedLine(page));
    await shot(page, 'computer-archived-no-answer-line');

    no.end();
    await wait(page, 16_000);
    await expect.poll(() => plansOf(server, ASHA).length, { timeout: 60_000 }).toBe(2);
    oneNewPlan(server);
    expect(moneyOf(server, ASHA)).toHaveLength(2);
    expect(isArchived(server)).toBe(true);
    await page.reload();
    await onHerPage(page);
    await expect(archivedLine(page)).toHaveText(W10A);
  });

  test('the line goes', async ({ page, browser }) => {
    const { server, at } = await gymWithAsha(page, { archivedAt: NOW.getTime() - 2 * HOUR, soldAt: NOW.getTime() - HOUR });
    await fresh(page, 'phone', '/');
    await addDeskPerson(page);
    const desk = await secondPhone(browser, server);
    await signIn(desk, DESK.phone);
    for (const p of [page, desk]) {
      await goTo(p, at);
      await onHerPage(p);
      await expect(archivedLine(p)).toHaveText(W10A);
    }
    await page.getByRole('button', { name: 'Restore member' }).click();
    await see(page.getByText('Member restored.', { exact: true }));
    await expect(archivedLine(page)).toHaveCount(0);
    expect(isArchived(server)).toBe(false);
    await wait(desk, 16_000);
    await expect(archivedLine(desk)).toHaveCount(0, { timeout: 20_000 });
    await see(desk.getByRole('button', { name: 'Archive member' }));
  });

  test('a request is approved but he cannot be restored', async ({ page }) => {
    const { server, id } = await gymWithAsha(page);
    renewRequest(server, id, { hoursAgo: 1, gone: true });
    const no = refuse(server, 'INVALID', (r) => r.k === 'member');
    await fresh(page, 'phone', '/');
    await openRequests(page, 'plan-request');
    await see(requestRow(page).getByTestId('plan-request-approve'), { timeout: 15_000 });
    await requestRow(page).getByTestId('plan-request-approve').click();
    // No request is left, and the card stays for this line.
    await expect(page.getByTestId('request-still-archived')).toContainText(W10, { timeout: 20_000 });
    await see(page.getByTestId('request-still-archived-open'));
    await expect(requestRow(page)).toHaveCount(0, { timeout: 15_000 });
    await see(page.getByTestId('request-still-archived'));
    await shot(page, 'phone-request-still-archived');
    oneNewPlan(server);
    expect(no.tries).toBe(1);
    expect(isArchived(server)).toBe(true);
  });

  test('the sale fails', async ({ page }) => {
    const { server, at } = await gymWithAsha(page);
    await fresh(page, 'phone', at);
    await onHerPage(page);
    const from = server.pushes.length;
    const s = await openRenew(page);
    await expect(s.getByTestId('sell-brings-back')).toHaveText(W8);
    const no = refuse(server, 'INVALID', (r) => r.k === 'membership');
    await payAndSave(s);
    await see(s.getByRole('alert'), { timeout: 15_000 });
    expect(no.tries).toBe(1);
    expect(savedSince(server, from)).toEqual([]);
    expect(isArchived(server)).toBe(true);
    expect(plansOf(server, ASHA)).toHaveLength(1);
  });

  test('still works: a normal renewal', async ({ page }) => {
    const { server, at } = await gymWithAsha(page, { archivedAt: null });
    await fresh(page, 'phone', at);
    await onHerPage(page);
    const from = server.pushes.length;
    const s = await openRenew(page);
    await expect(s.getByTestId('sell-brings-back')).toHaveCount(0);
    await payAndSave(s);
    await expect(s).toBeHidden({ timeout: 15_000 });
    await see(page.getByText('Membership saved. Receipt 2026-27/0002.', { exact: true }));
    await expect(archivedLine(page)).toHaveCount(0);
    oneNewPlan(server);
    expect(savedSince(server, from).map((r) => r.k).sort()).toEqual(['membership', 'payment']); // no change of the member
  });

  test('still works: an archived member who owes', async ({ page }) => {
    const { server, at } = await gymWithAsha(page, { received: '500' });
    await fresh(page, 'phone', at);
    await onHerPage(page);
    await expect(tile(page, 'Dues')).toContainText('₹1,000');
    await page.getByRole('button', { name: 'Collect payment' }).first().click();
    const s = sheet(page, 'Collect payment');
    await s.getByLabel('Amount received').fill('1000');
    await s.getByRole('button', { name: 'Save payment' }).click();
    await expect(s).toBeHidden({ timeout: 15_000 });
    await expect(tile(page, 'Dues')).toContainText('Fully paid');
    expect(moneyOf(server, ASHA).map((p) => p.amountP).sort()).toEqual([100000, 50000]);
    expect(isArchived(server)).toBe(true);
    await see(page.getByRole('button', { name: 'Restore member' }));
    await expect(archivedLine(page)).toHaveCount(0);
  });
});

/** Today -> Approve -> the question about the plan sold by hand -> "Yes, close the request". */
async function closeByHand(page) {
  await openRequests(page, 'plan-request');
  await see(requestRow(page).getByTestId('plan-request-approve'), { timeout: 15_000 });
  await requestRow(page).getByTestId('plan-request-approve').click();
  const ask = requestRow(page).getByTestId('plan-request-ask');
  await expect(ask).toContainText(`${ASHA} already has a newer plan: Monthly, until 20 Nov 2026.`, { timeout: 15_000 });
  await ask.getByTestId('plan-request-close').click();
  await expect(requestRow(page)).toContainText(`Renewed by ${OWNER.name}: 21 Oct 2026 - 20 Nov 2026.`, { timeout: 15_000 });
}

/** This device has its own receipt series, on the server and in its own store, so it can take money with no internet. */
async function seriesKept(page, server) {
  await expect.poll(() => server.records.has('enquiry:deskseries-1'), { timeout: 20_000 }).toBe(true);
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            new Promise((resolve) => {
              const req = indexedDB.open('forgeai-outbox', 1);
              req.onupgradeneeded = () => req.result.createObjectStore('gyms');
              req.onerror = () => resolve(0);
              req.onsuccess = () => {
                const n = req.result.transaction('gyms', 'readonly').objectStore('gyms').count();
                n.onsuccess = () => resolve(n.result);
                n.onerror = () => resolve(0);
              };
            }),
        ),
      { timeout: 20_000 },
    )
    .toBeGreaterThan(0);
}

// ---------------------------------------------------------------- the next day after a call

const KIRAN = 'Kiran Rao';
const W11 = `When do you want to call ${KIRAN} again? Tap a day to save it, or pick a date and tap “Save date”. If they want to join or said no, tap “Cancel” and use the buttons under their name.`;
const LATE = 'Your last change was saved just now (the internet came back). Check the screen before doing it again.';
const enquiryChip = (page, label) => page.getByRole('group', { name: 'Show enquiries' }).getByRole('button', { name: new RegExp(`^${label}`) });
const callBox = (page, name = KIRAN) => sheet(page, `Call ${name} again`);
const kiran = (server) => server.records.get('enquiry:enq-kiran').d;
const daySaves = (server) => server.pushes.flat().filter((r) => r.id === 'enq-kiran').map((r) => r.d.followUpOn);

function enquiry(server, id, name, phone, more = {}) {
  const at = NOW.getTime() - 48 * HOUR;
  put(server, 'enquiry', id, { gymId: server.gym.gymId, name, phone, interest: '3 months', followUpOn: TODAY, status: 'open', memberId: null, source: null, createdAt: at, updatedAt: at, ...more });
}

/** A gym with Kiran and Meera, both due on this day. */
async function gymWithEnquiries(page) {
  const server = await onlineGym(page);
  enquiry(server, 'enq-kiran', KIRAN, '+919876543201');
  enquiry(server, 'enq-meera', 'Meera Shah', '+919876543202');
  return server;
}

/** Enquiries, loaded new. A tap on a phone or WhatsApp link is noted (with its address) and does not leave the page. */
async function openEnquiries(page, size) {
  await fresh(page, size, '/enquiries');
  await expect(enquiryChip(page, 'Follow up today')).toHaveText(/2/, { timeout: 15_000 });
  await page.evaluate(() => {
    window.__links = [];
    // On window, so the page's own handlers have run; `stopped`: the page itself stopped the call.
    window.addEventListener('click', (e) => {
      const a = e.target instanceof Element ? e.target.closest('a[href^="tel:"], a[target="_blank"]') : null;
      if (!a) return;
      window.__links.push({ href: a.href, stopped: e.defaultPrevented });
      e.preventDefault();
    });
  });
}

/** Tap Call or WhatsApp; the link really opened for this number. */
async function contact(page, how, name, digits) {
  const before = await page.evaluate(() => window.__links.length);
  const link = page.getByRole('link', { name: `${how} ${name}`, exact: true });
  await see(link);
  await link.click();
  await expect.poll(() => page.evaluate(() => window.__links.length)).toBe(before + 1);
  const got = await page.evaluate(() => window.__links.at(-1));
  expect(got.stopped).toBe(false);
  expect(got.href).toContain(digits);
}

for (const size of SIZES) {
  test.describe(`after a call, ${size}`, () => {
    test('call a due enquiry (the reported case)', async ({ page }) => {
      const server = await gymWithEnquiries(page);
      await openEnquiries(page, size);
      await contact(page, 'Call', KIRAN, 'tel:+919876543201');
      const box = callBox(page);
      await expect(box).toContainText(W11);
      await expect(box).not.toContainText('One tap saves it');
      await expect(box.getByLabel('Or pick a date')).toHaveValue('');
      await shot(page, `${size}-call-again-box`);
      expect(daySaves(server)).toEqual([]);

      await box.getByRole('button', { name: 'In 3 days', exact: true }).click();
      await expect(box).toBeHidden({ timeout: 15_000 });
      await expect(enquiryChip(page, 'Follow up today')).toHaveText(/1/);
      await expect(enquiryChip(page, 'Later')).toHaveText(/1/);
      // This is Enquiries. "2 people to call today" is a line of Today, so the two never stand on one page.
      await expect(page.getByRole('link', { name: `Call ${KIRAN}` })).toHaveCount(0);
      await enquiryChip(page, 'Later').click();
      await see(page.getByRole('link', { name: `Call ${KIRAN}` }));
      await expect(main(page)).toContainText('Call back 20 Oct 2026');
      await shot(page, `${size}-call-again-later`);
      expect(daySaves(server)).toEqual(['2026-10-20']);

      // WhatsApp asks in the same way.
      await enquiryChip(page, 'Follow up today').click();
      await contact(page, 'WhatsApp', 'Meera Shah', '919876543202');
      await see(callBox(page, 'Meera Shah'));
    });
  });
}

test.describe('after a call', () => {
  test('the other desks and the bell', async ({ page, browser }) => {
    const server = await onlineGym(page);
    await addDeskPerson(page);
    enquiry(server, 'enq-kiran', KIRAN, '+919876543201');
    enquiry(server, 'enq-meera', 'Meera Shah', '+919876543202');
    const desk = await secondPhone(browser, server);
    await signIn(desk, DESK.phone);
    await openTodayRow(desk, 'numbers');
    await expect(tile(desk, 'Enquiries to call')).toContainText('2', { timeout: 15_000 });
    await openEnquiries(page, 'phone');
    await contact(page, 'Call', KIRAN, 'tel:+919876543201');
    await callBox(page).getByRole('button', { name: 'Tomorrow', exact: true }).click();
    await expect(callBox(page)).toBeHidden({ timeout: 15_000 });
    await goTo(page, '/');
    await openTodayRow(page, 'numbers');
    await expect(tile(page, 'Enquiries to call')).toContainText('1');
    expect(daySaves(server)).toEqual(['2026-10-18']);
    await wait(desk, 16_000);
    await expect(tile(desk, 'Enquiries to call')).toContainText('1', { timeout: 20_000 });
  });

  test('the person said yes or no', async ({ page }) => {
    const server = await gymWithEnquiries(page);
    await openEnquiries(page, 'phone');
    const from = server.pushes.length;
    await contact(page, 'Call', KIRAN, 'tel:+919876543201');
    await see(callBox(page));
    await callBox(page).getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(callBox(page)).toBeHidden();
    await expect(enquiryChip(page, 'Follow up today')).toHaveText(/2/);
    await see(page.getByRole('button', { name: `Make ${KIRAN} a member` }));
    await see(page.getByRole('button', { name: `${KIRAN} is not interested` }));
    expect(savedSince(server, from)).toEqual([]);
  });

  /** "In 3 days" with no answer: three tries, then the box stands with an error and its buttons work again. */
  async function noAnswer(page, server) {
    await openEnquiries(page, 'phone');
    await contact(page, 'Call', KIRAN, 'tel:+919876543201');
    const box = callBox(page);
    const no = refuse(server, 'TRY_AGAIN', (r) => r.id === 'enq-kiran');
    const three = box.getByRole('button', { name: 'In 3 days', exact: true });
    await three.click();
    await expect.poll(() => no.tries, { timeout: 20_000 }).toBe(3);
    await expect(three).toBeEnabled();
    expect(daySaves(server)).toEqual([]);
    // The page's own refresh comes now, still with no answer, so it cannot send the day before the desk taps again.
    await wait(page, 16_000);
    await expect.poll(() => no.tries, { timeout: 20_000 }).toBeGreaterThan(3);
    await expect(box.getByRole('button', { name: 'In 3 days', exact: true })).toBeEnabled();
    no.end();
    return box;
  }

  test('the save gets no answer and the desk taps the same day again', async ({ page }) => {
    const server = await gymWithEnquiries(page);
    const box = await noAnswer(page, server);
    await box.getByRole('button', { name: 'In 3 days', exact: true }).click();
    await expect(box).toBeHidden({ timeout: 15_000 });
    await expect(main(page)).not.toContainText(LATE);
    await expect(enquiryChip(page, 'Follow up today')).toHaveText(/1/);
    await enquiryChip(page, 'Later').click();
    await see(page.getByRole('link', { name: `Call ${KIRAN}` }));
    expect(daySaves(server)).toEqual(['2026-10-20']);
  });

  test('the save gets no answer and the desk taps another day', async ({ page }) => {
    const server = await gymWithEnquiries(page);
    const box = await noAnswer(page, server);
    const tomorrow = box.getByRole('button', { name: 'Tomorrow', exact: true });
    await tomorrow.click();
    await expect(box.getByTestId('follow-up-earlier')).toContainText(`This day is not saved. Tap “Cancel”, look at the call-back day of ${KIRAN}`, { timeout: 15_000 });
    await expect(box).not.toContainText(LATE); // nor a red date box: the date is not the fault
    await shot(page, 'phone-call-again-late-save');
    expect(daySaves(server)).toEqual(['2026-10-20']);
    await tomorrow.click();
    await expect(box).toBeHidden({ timeout: 15_000 });
    expect(daySaves(server)).toEqual(['2026-10-20', '2026-10-18']);
    expect(kiran(server).followUpOn).toBe('2026-10-18');
  });

  test('a date of its own', async ({ page }) => {
    const server = await gymWithEnquiries(page);
    await openEnquiries(page, 'phone');
    await contact(page, 'Call', KIRAN, 'tel:+919876543201');
    const box = callBox(page);
    await expect(box.getByLabel('Or pick a date')).toHaveValue('');
    await box.getByRole('button', { name: 'Save date', exact: true }).click();
    await see(box.getByText('Pick a date.', { exact: true }));
    expect(daySaves(server)).toEqual([]);
    await shot(page, 'phone-call-again-pick-a-date');
    await box.getByLabel('Or pick a date').fill('2026-10-25');
    await box.getByRole('button', { name: 'Save date', exact: true }).click();
    await expect(box).toBeHidden({ timeout: 15_000 });
    expect(daySaves(server)).toEqual(['2026-10-25']);
  });

  test('not due, or no internet', async ({ page }) => {
    const server = await gymWithEnquiries(page);
    enquiry(server, 'enq-dev', 'Dev Mehta', '+919876543203', { followUpOn: '2026-10-22' });
    await openEnquiries(page, 'phone');
    // The box opens for Kiran, who is due, and not for Dev, who is not.
    await contact(page, 'Call', KIRAN, 'tel:+919876543201');
    await see(callBox(page));
    await callBox(page).getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(callBox(page)).toBeHidden();
    await enquiryChip(page, 'Later').click();
    await contact(page, 'Call', 'Dev Mehta', 'tel:+919876543203');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await contact(page, 'WhatsApp', 'Dev Mehta', '919876543203');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    server.disconnect();
    await wait(page, 16_000);
    await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 15_000 });
    await enquiryChip(page, 'Follow up today').click();
    await contact(page, 'Call', KIRAN, 'tel:+919876543201');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(daySaves(server)).toEqual([]);
  });

  test('still works: a request from the app or the web page', async ({ page }) => {
    const server = await onlineGym(page);
    const at = NOW.getTime() - HOUR;
    const selfJoin = {
      v: 1, name: 'Neha Singh', gender: 'female', planId: 'plan-x', planName: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000, joiningFeeP: 0, totalP: 150000,
      startsOn: TODAY, pay: 'desk', paid: false, phoneChecked: true, lang: 'en', consents: { adultAt: at, healthAt: at, wording: '2026-11-14' }, at,
    };
    enquiry(server, 'join-neha', 'Neha Singh', '+919876543204', { interest: 'Joined online', selfJoin });
    enquiry(server, 'ask-mohan', 'Mohan Das', '+919876543205', { interest: 'Says they are a member.', deskAsk: { at, appMember: 'app-mohan', name: 'Mohan Das', oldRecord: null } });
    await openEnquiries(page, 'phone');
    for (const [name, digits] of [['Neha Singh', '919876543204'], ['Mohan Das', '919876543205']]) {
      await contact(page, 'Call', name, `tel:+${digits}`);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await contact(page, 'WhatsApp', name, digits);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await see(page.getByRole('button', { name: `Make ${name} a member` }));
    }
    await see(page.getByTestId('r978-row-decline'));
    await see(page.getByRole('button', { name: 'Mohan Das is not interested' }));
  });
});

// ---------------------------------------------------------------- sign out

const ONLINE = 'Your gym stays online. To come back, sign in with your mobile number and your PIN.';
const W12 = ONLINE;
const W13 = 'You have no PIN yet. Tap Cancel and set your PIN first, so that you can come back by yourself. Without a PIN, ask an owner for a new sign-in code.';
const W13A = 'You have no PIN yet. Tap Cancel and set your PIN first. Without a PIN, tap “Forgot your PIN?” on the sign-in page and verify with WhatsApp to come back.';
const W13B = 'You have no PIN yet. Tap Cancel and set your PIN first, so that you can come back by yourself. Without a PIN, you need a sign-in code from another owner, or from another device where you are signed in. Stuck? Email MettleUp at contact@mettleup.fit.';
const W14A = `${ONLINE} If your PIN does not work, or you have no PIN, tap “Forgot your PIN?” on the sign-in page and verify with WhatsApp.`;
const W14B = `${ONLINE} If your PIN does not work, or you have no PIN, you need a sign-in code from another owner, or from another device where you are signed in. Stuck? Email MettleUp at contact@mettleup.fit.`;
const OWNER_TEN = '9829012345';
const DESK_TEN = '9829054321';

/** The "Forgot your PIN?" way with WhatsApp: `state.on` says if it works here (read when the page opens). */
async function whatsAppWay(page, on) {
  const state = { on };
  await page.route('**/api/phone-code/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ available: state.on }) }));
  return state;
}

/** A gym on a server with PINs, the owner on Staff & sign-in. */
async function pinGym(page, { whatsApp }) {
  // Off while the gym is made: with WhatsApp on, "Create my gym" asks for a code from WhatsApp first.
  const way = await whatsAppWay(page, false);
  const server = await openApp(page);
  server.pinServer = true;
  await startOnlineGym(page);
  way.on = whatsApp;
  return { server, way };
}

/** Staff & sign-in, loaded new -> "Sign out of this device": the question says exactly `words`. */
async function signOutSays(page, words) {
  await page.getByRole('button', { name: 'Sign out of this device' }).click();
  const s = sheet(page, 'Sign out of this device?');
  await see(s.getByText(words, { exact: true }));
  return s;
}

for (const size of SIZES) {
  test.describe(`sign out, ${size}`, () => {
    test('with a PIN (the reported case)', async ({ page }) => {
      await pinGym(page, { whatsApp: true });
      await fresh(page, size, '/settings/people');
      await see(page.getByText('You sign in with your mobile number and your own PIN', { exact: false }), { timeout: 15_000 });
      const s = await signOutSays(page, W12);
      await expect(s).not.toContainText(/code/i);
      await shot(page, `${size}-sign-out-with-pin`);
      // The words are true: the mobile number and the PIN bring him back.
      await s.getByRole('button', { name: 'Sign out', exact: true }).click();
      await see(page.getByLabel('PIN (6 digits)'), { timeout: 15_000 });
      await typeSignIn(page, OWNER.phone, OWNER.pin);
      await see(page.getByRole('heading', { name: 'Today', exact: true }), { timeout: 15_000 });
    });
  });
}

test.describe('sign out', () => {
  test('with no PIN', async ({ page, browser }) => {
    const { server } = await pinGym(page, { whatsApp: false });
    await addDeskPerson(page);
    // She signs in with a PIN, then the owner's "Sign out everywhere" on another day cleared it.
    server.people.get(DESK_TEN).pin = '424242';
    const desk = await secondPhone(browser, server);
    const way = await whatsAppWay(desk, true);
    await signIn(desk, DESK.phone, '424242');
    server.people.get(DESK_TEN).pin = null;
    await open(desk, 'Staff & sign-in');
    await desk.reload();
    await see(desk.getByText('You have no PIN yet. Set one,', { exact: false }), { timeout: 15_000 });
    let s = await signOutSays(desk, W13A);
    await shot(desk, 'phone-sign-out-no-pin-whatsapp');
    await s.getByRole('button', { name: 'Cancel' }).click();
    await see(desk.getByRole('button', { name: 'Set my PIN' })); // what the words tell her to do is on the page

    way.on = false;
    await desk.reload();
    await see(desk.getByText('You have no PIN yet. Set one,', { exact: false }), { timeout: 15_000 });
    s = await signOutSays(desk, W13);
    await expect(s).not.toContainText('WhatsApp');
  });

  test('an owner with no PIN, and WhatsApp is off', async ({ page }) => {
    const { server } = await pinGym(page, { whatsApp: false });
    server.people.get(OWNER_TEN).pin = null;
    await open(page, 'Staff & sign-in');
    await page.reload();
    await see(page.getByText('You have no PIN yet. Set one,', { exact: false }), { timeout: 15_000 });
    const s = await signOutSays(page, W13B);
    await expect(s).not.toContainText('from an owner');
    await shot(page, 'phone-sign-out-owner-no-pin');
  });

  test('the PIN state is not read, or the PIN is locked', async ({ page }) => {
    const { server, way } = await pinGym(page, { whatsApp: true });
    server.people.get(OWNER_TEN).pinLocked = true;
    await open(page, 'Staff & sign-in');
    await page.reload();
    await see(page.getByText('Your PIN is locked till', { exact: false }), { timeout: 15_000 });
    await signOutSays(page, W14A);
    way.on = false;
    await page.reload();
    await see(page.getByText('Your PIN is locked till', { exact: false }), { timeout: 15_000 });
    await signOutSays(page, W14B);

    // The panel cannot read the PIN state: nothing about a PIN on the page, and the same words.
    server.people.get(OWNER_TEN).pinLocked = false;
    server.offline.add('staff_pin_status');
    await page.reload();
    await expect.poll(() => server.calls.includes('staff_pin_status (offline)'), { timeout: 15_000 }).toBe(true);
    await signOutSays(page, W14B);
    await expect(page.getByText('Your PIN is locked till', { exact: false })).toHaveCount(0);
  });
});

// ---------------------------------------------------------------- search by number

test('a pasted number (the reported case)', async ({ page }) => {
  const net = new BranchNetwork();
  await net.attach(page.context());
  await fixClock(page, NOW);
  await page.goto('./');
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500' });
  await addMember(page, { name: 'Dev Mehta', phone: '98765 43299' });
  await sell(page, { received: '1500' });
  await addMember(page, { name: 'Riya Shah', phone: '98765 43210' });
  await sell(page, { received: '1500' });
  await addSecondBranch(page);
  const server = net.servers[0];
  enquiry(server, 'enq-kiran', KIRAN, '+919876543210');
  enquiry(server, 'enq-meera', 'Meera Shah', '+919876543298');

  const on = main(page);
  const searchFor = async (box, { found, other, none }) => {
    await see(box, { timeout: 15_000 });
    for (const typed of ['098765 43210', '+91 98765 43210', '0091 98765 43210']) {
      await box.fill(''); // each form is a search of its own
      await box.fill(typed);
      await expect(found, typed).not.toHaveCount(0);
      await expect(other, typed).toHaveCount(0);
      await see(found);
    }
    await page.screenshot({ path: `${DIR}/desk-day-phone-search-${await page.evaluate(() => window.location.hash.replace(/\W+/g, '') || 'x')}.png` });
    // Nobody has this number: the page finds nobody.
    await box.fill('097777 77777');
    await expect(found).toHaveCount(0);
    if (none) await see(on.getByText(none, { exact: true }));
  };

  await fresh(page, 'phone', '/members');
  await searchFor(page.getByPlaceholder('Search name or mobile number'), { found: on.getByRole('link', { name: /Riya Shah/ }), other: on.getByRole('link', { name: /Dev Mehta/ }) });

  await goTo(page, '/enquiries');
  await searchFor(page.getByPlaceholder('Search name or mobile number'), {
    found: on.getByRole('link', { name: `Call ${KIRAN}` }), other: on.getByRole('link', { name: 'Call Meera Shah' }), none: 'Nobody matches that',
  });

  await open(page, 'Visits');
  await searchFor(page.getByLabel('Type a name or the last 4 digits of a mobile'), { found: on.getByText('Riya Shah'), other: on.getByText('Dev Mehta'), none: 'Nobody matches that' });

  await goTo(page, '/money');
  await page.getByRole('group', { name: 'Money view' }).getByRole('button', { name: 'Collections' }).click();
  await searchFor(page.getByLabel('Search', { exact: true }), { found: on.getByText('Riya Shah'), other: on.getByText('Dev Mehta') });

  await goTo(page, '/branches');
  await searchFor(page.getByPlaceholder('Name or mobile number'), {
    found: on.getByRole('button', { name: 'Open Riya Shah in Shakti Gym' }), other: on.getByRole('button', { name: 'Open Dev Mehta in Shakti Gym' }), none: 'No member with that name or number.',
  });

  await goTo(page, '/workouts');
  await page.getByRole('button', { name: '+ New plan' }).first().click();
  await sheet(page, 'New workout plan').getByRole('button', { name: /^Start empty/ }).click();
  const s = sheet(page, 'New workout plan');
  await searchFor(s.getByPlaceholder('Search members by name or mobile'), { found: s.getByText('Riya Shah'), other: s.getByText('Dev Mehta') });
  await see(s.getByText('No member matches that.', { exact: true }));
});

// ---------------------------------------------------------------- the fees reminder

const DESK_ONLY = 'Hi Rahul, ₹1,500 of your fees is due. Please pay at the front desk.';

/** Rahul owes Rs 1,500; the gym has no UPI ID. Ends on his page. */
async function rahulOwes(page) {
  const server = await onlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500' });
  await addMember(page, { name: 'Rahul Jain', phone: '98765 43206' });
  await sell(page, {});
  await expect(tile(page, 'Dues')).toContainText('₹1,500');
  return `/members/${memberOf(server, 'Rahul Jain').id}`;
}

async function feesReminder(page) {
  await page.getByRole('button', { name: 'WhatsApp', exact: true }).click();
  const s = sheet(page, 'WhatsApp Rahul Jain');
  await s.getByRole('group', { name: 'Which message' }).getByRole('button', { name: 'Fees reminder' }).click();
  return { s, box: s.getByLabel('Message (you can change it)') };
}

test.describe('the fees reminder', () => {
  test('no UPI ID (the reported case)', async ({ page }) => {
    const at = await rahulOwes(page);
    await fresh(page, 'phone', at);
    await see(page.getByRole('heading', { name: 'Rahul Jain', exact: true }), { timeout: 15_000 });
    const { s, box } = await feesReminder(page);
    const langs = s.getByRole('group', { name: 'Language of the message' }).getByRole('button');
    await expect(langs).toHaveCount(3); // English, Hindi, both
    const said = [];
    for (const lang of await langs.all()) {
      await lang.click();
      await expect(lang).toHaveAttribute('aria-pressed', 'true');
      said.push(await box.inputValue());
    }
    for (const text of said) expect(text).not.toMatch(/upi/i);
    expect(said.filter((text) => text.includes(DESK_ONLY))).toHaveLength(2);
    expect(said.filter((text) => text.includes('आपकी ₹1,500 फ़ीस बाक़ी है। कृपया डेस्क पर जमा करें।'))).toHaveLength(2);
    await shot(page, 'phone-fees-no-upi');
  });

  test('the owner adds a UPI ID', async ({ page }) => {
    const at = await rahulOwes(page);
    const first = await feesReminder(page);
    await expect(first.box).toHaveValue(new RegExp(`${DESK_ONLY.replace(/\./g, '\\.')}`));
    await first.s.getByRole('button', { name: 'Close' }).first().click();
    await expect(first.s).toBeHidden();

    await goTo(page, '/settings');
    await see(page.getByLabel('Gym UPI ID (optional)'), { timeout: 15_000 });
    await page.getByLabel('Gym UPI ID (optional)').fill('shaktigym@okhdfc');
    await page.getByRole('button', { name: 'Save details' }).click();
    await see(page.getByText('Saved.'));
    await fresh(page, 'phone', at);
    await see(page.getByRole('heading', { name: 'Rahul Jain', exact: true }), { timeout: 15_000 });
    const { box } = await feesReminder(page);
    await expect(box).toHaveValue(/₹1,500 of your fees is due\. Please pay at the front desk or on UPI\./);
    await expect(box).toHaveValue(/Pay ₹1,500 on UPI to shaktigym@okhdfc/);
    await expect(box).toHaveValue(/upi:\/\/pay\?pa=shaktigym@okhdfc&pn=[^&]+&am=1500\.00&cu=INR/);
    await shot(page, 'phone-fees-with-upi');
  });
});
