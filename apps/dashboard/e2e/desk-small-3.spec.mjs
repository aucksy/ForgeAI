// R-1210 (desk-small-3), on the real screens of the gym panel, against the pretend gym server. Each test runs on a phone
// (360 x 800, dark) and on a computer (1280 x 800, dark); the Hinglish checks run on the phone.
//  - a chart of zeros is a line on the floor; a cancelled plan is said as cancelled; Pay MettleUp promises what works;
//  - a card of the assistant opens the member's page; the form names the detail that was not saved;
//  - the import opens the list of members, not the enquiries.
// Made-up people only. Pictures go to e2e/.results/uat/small-3-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';
import * as XLSX from 'xlsx';

import { NOW, Refusal, TODAY, addPlan, expectFitsPhone, formNext, keepPhotos, noPlanNow, openApp, requestOpensAt, see, sheet, startOnlineGym, tile, toCheck, wait, openRequests, openTodayRow } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 240_000 });
test.use({ serviceWorkers: 'block' });

const LOOKS = [
  { size: 'phone', theme: 'dark', width: 360, height: 800 },
  { size: 'computer', theme: 'dark', width: 1280, height: 800 },
];
const HOUR = 3_600_000;
const main = (page) => page.getByRole('main');

async function shot(page, look, name, at) {
  if (at) await see(at);
  await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/small-3-${look.size}-${name}.png`, animations: 'disabled' });
}

/** The page at `path`, loaded new, in this size, these colours and this language. */
async function fresh(page, look, path, { lang = 'en' } = {}) {
  await page.setViewportSize({ width: look.width, height: look.height });
  await page.evaluate(
    ([mode, words, hash]) => {
      localStorage.setItem('forgeai.theme.v1', mode);
      localStorage.setItem('forgeai.lang.v1', words);
      window.location.hash = hash;
    },
    [look.theme, lang, path],
  );
  await page.reload();
  await see(page.getByRole('heading', { level: 1 }).first(), { timeout: 15_000 });
}

/** A record that is on the gym server already (the page reads it at its next load). */
function put(server, k, id, d) {
  server.version += 1;
  server.records.set(`${k}:${id}`, { k, id, x: false, ver: server.version, d: { gymId: server.gym.gymId, ...d, id } });
}

function putMember(server, id, name, phone, over = {}) {
  const at = NOW.getTime() - HOUR;
  put(server, 'member', id, {
    fullName: name, phone, email: null, gender: null, dateOfBirth: null, address: null, emergencyName: null, emergencyPhone: null, joinedOn: '2026-01-05',
    photoUri: null, notes: null, batch: null, archived: false, appUserId: null, createdAt: at, updatedAt: at, ...over,
  });
}

function putPlan(server, memberId, id, over = {}) {
  const plan = server.rows('plan')[0];
  const startsOn = over.startsOn ?? '2026-10-01';
  const at = Date.parse(`${startsOn}T10:00:00+05:30`);
  const priceP = over.priceP ?? 100_000;
  put(server, 'membership', id, {
    memberId, planId: plan.id, planName: plan.name, priceP, joiningFeeP: 0, listPriceP: priceP, startsOn, endsOn: '2026-10-31', cancelled: false, notes: null, soldBy: null, createdAt: at, updatedAt: at, ...over,
  });
}

const memberOf = (server, id) => server.records.get(`member:${id}`).d;
const enquiryOf = (server, id) => server.records.get(`enquiry:${id}`).d;

/** An online gym with one plan, "Gold" at ₹1,000. Made on a phone. */
async function gym(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Gold', price: '1000' });
  await expect.poll(() => server.rows('plan').length, { timeout: 15_000 }).toBe(1);
  return server;
}

// ---------------------------------------------------------------- charts of zeros

const trend = (scope, words = /^Trend: /) => scope.getByRole('img', { name: words });
const heights = async (chart) => [...new Set((await chart.locator('polyline').getAttribute('points')).split(' ').map((p) => Number(p.split(',')[1])))];

for (const look of LOOKS) {
  test(`R-1210 charts, ${look.size}: nobody owes money: a line on the floor and no block, on the page and on Today`, async ({ page }) => {
    const server = await gym(page);
    putMember(server, 'mem-none', 'Ravi Kumar', '+919829011004');
    await fresh(page, look, '/numbers/owed');
    const chart = trend(main(page));
    await see(chart, { timeout: 15_000 });
    await expect(chart).toHaveAttribute('aria-label', /^Trend: ₹0 on .*, ₹0 on .*, highest ₹0\.$/);
    await expect(chart.locator('path')).toHaveCount(0);
    expect(await heights(chart)).toEqual([117]); // of 120
    await shot(page, look, 'owed-empty', chart);

    await fresh(page, look, '/');
    await openTodayRow(page, 'trends');
    const small = trend(page.getByRole('region', { name: 'Your numbers' }), /^Trend: ₹0 on /);
    await see(small, { timeout: 15_000 });
    await expect(small.locator('path')).toHaveCount(0);
    expect(await heights(small)).toEqual([37]); // of 40
    // "Stopped coming" is not known (nobody is checked in): "–", and no line that looks like a 0.
    const stopped = page.getByRole('region', { name: 'Your numbers' }).getByRole('button').filter({ hasText: 'Stopped coming' });
    await expect(stopped).toContainText('Check members in to see this');
    await expect(stopped.locator('polyline')).toHaveCount(0);
    await shot(page, look, 'today-zeros', small);

    // ₹500 owed on each of these days: the line stands in the middle, with its fill.
    putMember(server, 'mem-owes', 'Asha Verma', '+919829011003');
    putPlan(server, 'mem-owes', 'ms-owes', { priceP: 50_000, startsOn: '2026-08-18', endsOn: '2026-10-31' });
    await fresh(page, look, '/numbers/owed');
    const owed = trend(main(page), /^Trend: ₹500 on /);
    await see(owed, { timeout: 15_000 });
    await expect(owed.locator('path')).toHaveCount(1);
    expect(await heights(owed)).toEqual([60]);
  });

  // -------------------------------------------------------------- a cancelled plan

  test(`R-1210 cancelled plan, ${look.size}: the member's page says so, and Dues shows ₹0`, async ({ page }) => {
    const GONE = 'Their plan was cancelled. They have no plan now.';
    const NEVER = 'No membership yet.';
    const server = await gym(page);
    putMember(server, 'mem-cancelled', 'Asha Verma', '+919829011003');
    putPlan(server, 'mem-cancelled', 'ms-cancelled', { cancelled: true });
    putMember(server, 'mem-none', 'Ravi Kumar', '+919829011004');
    putMember(server, 'mem-pass', 'Kavya Rao', '+919829011005', { passCompany: 'FITPASS', passSince: '2026-10-01' });
    putMember(server, 'mem-runs', 'Meena Joshi', '+919829011006');
    putPlan(server, 'mem-runs', 'ms-runs');

    await fresh(page, look, '/members/mem-cancelled');
    await see(main(page).getByText(GONE, { exact: true }), { timeout: 15_000 });
    await see(main(page).getByText('Cancelled', { exact: true }));
    await expect(main(page)).not.toContainText(NEVER);
    await expect(tile(page, 'Dues')).toHaveText('₹0DuesNothing due now');
    await shot(page, look, 'cancelled', main(page).getByText(GONE, { exact: true }));

    await fresh(page, look, '/members/mem-none');
    await see(main(page).getByText(NEVER, { exact: true }), { timeout: 15_000 });
    await expect(main(page)).not.toContainText(GONE);
    await expect(tile(page, 'Dues')).toHaveText('₹0DuesNothing due now');

    await fresh(page, look, '/members/mem-pass');
    await expect(tile(page, 'Dues')).toHaveText('—DuesNo dues on a pass', { timeout: 15_000 });

    // Another desk cancels the only plan while the page is open.
    await fresh(page, look, '/members/mem-runs');
    await expect(tile(page, 'Dues')).toHaveText('₹1,000DuesStill to pay', { timeout: 15_000 });
    putPlan(server, 'mem-runs', 'ms-runs', { cancelled: true });
    await wait(page, 16_000); // the panel looks for changes of other desks every 15 seconds
    await see(main(page).getByText(GONE, { exact: true }), { timeout: 15_000 });
    await expect(tile(page, 'Dues')).toHaveText('₹0DuesNothing due now');

    if (look.size === 'phone') {
      await fresh(page, look, '/members/mem-cancelled', { lang: 'hinglish' });
      const hi = main(page).getByText('Inka plan cancel ho gaya hai. Abhi inka koi plan nahi hai.', { exact: true });
      await shot(page, look, 'cancelled-hinglish', hi);
    }
  });

  // -------------------------------------------------------------- Pay MettleUp

  test(`R-1210 Pay MettleUp, ${look.size}: one line under the title, ready or not, and no promise of a way to pay`, async ({ page }) => {
    const LINE = 'Your MettleUp plan and your payments';
    const server = await gym(page);
    await fresh(page, look, '/settings');
    await see(main(page).getByText('See your MettleUp plan and how to pay for it.', { exact: true }), { timeout: 15_000 });
    await expect(main(page)).not.toContainText('by UPI or bank transfer');

    await fresh(page, look, '/settings/mettleup');
    await see(main(page).getByTestId('pay-not-ready'), { timeout: 15_000 });
    await see(main(page).getByText(LINE, { exact: true }));
    await expect(main(page)).not.toContainText('by UPI or bank transfer');
    await shot(page, look, 'pay-not-ready', main(page).getByText(LINE, { exact: true }));
    if (look.size === 'phone') {
      await fresh(page, look, '/settings/mettleup', { lang: 'hinglish' });
      await see(main(page).getByText('Aapka MettleUp plan aur aapke payments', { exact: true }), { timeout: 15_000 });
    }

    server.payServer = true;
    server.payTo = { upiId: 'test@upi', payeeName: 'Test Payee', accountName: 'Test Account', accountNumber: '000000000000', ifsc: 'TEST0000000', bankName: 'Test Bank' };
    await fresh(page, look, '/settings/mettleup');
    await see(main(page).getByTestId('pay-amount'), { timeout: 15_000 });
    await see(main(page).getByText(LINE, { exact: true }));
  });
}

// ---------------------------------------------------------------- the assistant

const AI_FNS = ['owner_ai_wallet', 'owner_ai_task_save', 'owner_ai_spend', 'owner_ai_refund', 'owner_ai_tasks', 'owner_ai_status'];
const COMPOSER = {
  en: { open: 'Open the AI Assistant', box: 'Ask or give a task', send: 'Ask the AI Assistant' },
  hinglish: { open: 'AI Assistant kholo', box: 'Poochho ya kaam do', send: 'AI Assistant se poochho' },
};

/** The credits of the pretend server (0071), and a pretend AI: "asha paid 800 ..." is a payment, all else asks who owes. Gives the spends. */
async function assistantOn(page, server) {
  const spends = [];
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (!AI_FNS.includes(fn)) return base(fn, args);
    if (fn === 'owner_ai_wallet') return { ok: true, balance: 84, free_left: 34, monthly_free: 100, plan: 'pro', billing: 'yearly', trial: false, month: '2026-10', low_at: 5, packs: [], recent: [] };
    if (fn === 'owner_ai_task_save') return { ok: true, id: args.p_id, status: 'drafted' };
    if (fn === 'owner_ai_spend') {
      spends.push(args);
      return { ok: true, task_id: args.p_task_id, credits: args.p_credits, balance: 83, free_left: 33 };
    }
    if (fn === 'owner_ai_refund') throw new Refusal('NOT_FOUND');
    if (fn === 'owner_ai_tasks') return { ok: true, tasks: [] };
    return { ok: true, paid: true, trial: false };
  };
  await page.route('**/api/assist', (route) => {
    const paid = /^(asha|ravi)\b.* paid (\d+)/i.exec(String(route.request().postDataJSON()?.text ?? ''));
    const action = paid
      ? { tool: 'record_payment', input: { member: /asha/i.test(paid[1]) ? 'Asha Verma' : 'Ravi Kumar', amount: Number(paid[2]), method: 'upi', note: '' } }
      : { tool: 'who_owes', input: { member: 'Asha Verma' } };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ actions: [action], note: '', left: 40, masked: 0 }) });
  });
  return spends;
}

/** The assistant, loaded new (its own page on a phone, the side panel on a computer), asked `text`. Gives its part of the page. */
async function ask(page, look, text, lang = 'en') {
  const words = COMPOSER[lang];
  await fresh(page, look, look.size === 'phone' ? '/assistant' : '/', { lang });
  let scope = main(page);
  if (look.size === 'computer') {
    const open = page.getByRole('button', { name: words.open });
    await see(open, { timeout: 15_000 });
    await open.click();
    scope = page.getByRole('complementary', { name: 'AI Assistant' });
  }
  const box = scope.getByLabel(words.box, { exact: true }).last();
  await see(box, { timeout: 15_000 });
  await box.fill(text);
  await scope.getByRole('button', { name: words.send }).last().click();
  return scope;
}

for (const look of LOOKS) {
  test(`R-1210 assistant, ${look.size}: a card that sends the owner to the member's page has a button to it`, async ({ page }) => {
    const server = await gym(page);
    const spends = await assistantOn(page, server);
    await addPlan(page, { name: 'Silver', price: '800' });
    await expect.poll(() => server.rows('plan').length, { timeout: 15_000 }).toBe(2);
    const planId = server.rows('plan').find((p) => p.name === 'Silver').id;
    putMember(server, 'mem-asha', 'Asha Verma', '+919829011001');
    putMember(server, 'mem-ravi', 'Ravi Kumar', '+919829011002');
    putPlan(server, 'mem-asha', 'ms-gold', { planName: 'Gold', startsOn: '2026-09-01', endsOn: '2026-09-30' });
    putPlan(server, 'mem-asha', 'ms-silver', { planId, planName: 'Silver', priceP: 80_000 });
    const wayOut = (scope) => scope.getByTestId('assist-open-member');
    const cards = (scope) => scope.getByRole('article', { name: 'Record a payment' });

    // The panel asked for the credits before this test gave the gym any, so its address /assistant leads to Today until a
    // new load has the credits. F658: on a phone the corner button is on every page but Today.
    await fresh(page, look, '/members');
    await see(page.getByRole('button', { name: COMPOSER.en.open }), { timeout: 15_000 });

    // Another problem: the owner repairs it on the card, so there is no such button.
    let scope = await ask(page, look, 'asha paid 900 for silver');
    await see(cards(scope).last().getByText('They owe ₹800 for this plan. Type that or less.', { exact: true }), { timeout: 15_000 });
    await expect(wayOut(scope)).toHaveCount(0);

    // Silver is paid on another desk while the card is open.
    scope = await ask(page, look, 'Please do this');
    const silver = scope.getByRole('button', { name: 'Record a payment for Silver', exact: true });
    await see(silver, { timeout: 15_000 });
    await silver.click();
    const card = cards(scope).last();
    await see(card, { timeout: 15_000 });
    await expect(card.getByRole('alert')).toHaveCount(0);
    const at = NOW.getTime();
    put(server, 'payment', 'pay-silver', { memberId: 'mem-asha', membershipId: 'ms-silver', amountP: 80_000, method: 'cash', paidOn: TODAY, reference: null, note: null, receiptNo: 'R-1', voided: false, collectedBy: null, createdAt: at, updatedAt: at });
    await wait(page, 16_000); // the panel looks for changes of other desks every 15 seconds
    await see(card.getByText('Nothing is owed for this plan now. Open the member’s page to see what they still owe.', { exact: true }), { timeout: 15_000 });
    await expect(card.getByRole('button', { name: 'Save payment · 1 credit' })).toBeDisabled();
    await expect(wayOut(card)).toHaveText('Open their page');
    await shot(page, look, 'assist-open-member', wayOut(card));

    await wayOut(card).click();
    await expect(page).toHaveURL(/#\/members\/mem-asha$/);
    await see(main(page).getByRole('heading', { name: 'Asha Verma' }), { timeout: 15_000 });
    expect(spends).toEqual([]);
    expect(server.rows('payment')).toHaveLength(1);
    await page.goBack();
    await see(wayOut(scope), { timeout: 15_000 });

    // A member who owes nothing: the same button.
    scope = await ask(page, look, 'ravi paid 500');
    await see(cards(scope).last().getByText('This member owes nothing. Sell a plan to take money.', { exact: true }), { timeout: 15_000 });
    await see(wayOut(cards(scope).last()));
    if (look.size === 'phone') {
      scope = await ask(page, look, 'ravi paid 500', 'hinglish');
      await see(wayOut(scope), { timeout: 15_000 });
      await expect(wayOut(scope).last()).toHaveText('Unka page kholo');
    }
  });
}

// ---------------------------------------------------------------- the detail that was not saved

const ARJUN = { id: 'mem-arjun', name: 'Arjun Mehta', phone: '+919829071111' };
const JOIN = 'join-arjun';
const ADDRESS = '12 MG Road';
const notSaved = (details) => `Arjun Mehta is saved, but these details are not: ${details}. Open Arjun Mehta’s page, tap Edit, and add them there.`;
const alertWith = (scope, words) => scope.getByRole('alert').filter({ hasText: words });
const last = (form) => form.getByTestId('member-form-photo-done');

/** "Become a member" from the web page, paid at the desk. `known`: he was on the list before, and is archived. */
async function requestGym(page, { known = true } = {}) {
  const server = await gym(page);
  if (known) putMember(server, ARJUN.id, ARJUN.name, ARJUN.phone, { archived: true, gender: 'male' });
  const at = NOW.getTime() - HOUR;
  put(server, 'enquiry', JOIN, {
    name: ARJUN.name, phone: ARJUN.phone, interest: 'Joined online', followUpOn: TODAY, status: 'open', memberId: null, source: null, createdAt: at, updatedAt: at,
    selfJoin: {
      v: 1, name: ARJUN.name, gender: 'male', planId: server.rows('plan')[0].id, planName: 'Gold', durationUnit: 'month', durationCount: 1, priceP: 100_000, joiningFeeP: 0, totalP: 100_000,
      startsOn: TODAY, pay: 'desk', paid: false, phoneChecked: true, lang: 'en', consents: { adultAt: at, healthAt: at, wording: '2026-11-14' }, at,
    },
  });
  return server;
}

/** Today -> the request's own button -> the form, at this step. */
async function openRequest(page, step) {
  await openRequests(page, 'online-join');
  const button = page.locator(`[data-testid="join-row"][data-request-row="${JOIN}"]`).getByRole('button').first();
  await see(button, { timeout: 20_000 });
  await button.click();
  const form = sheet(page, 'membership request');
  await requestOpensAt(form, step);
  return form;
}

/** Next on the number -> "Bring them back" -> the Name step. */
async function bringBack(form) {
  await formNext(form);
  await see(form.getByTestId('member-form-bring-back'));
  await form.getByTestId('member-form-bring-back').click();
  await see(form.getByTestId('r978-linked'), { timeout: 15_000 });
  await formNext(form);
  await see(form.getByTestId('r978-step-body-name'));
}

async function typeAddress(form) {
  await form.getByTestId('r978-more-details').click();
  const box = form.getByLabel(/^(Address|Pata) \(/);
  await see(box);
  await box.fill(ADDRESS);
}

/** The gym server refuses each save with a record of this kind. */
function refuse(server, kind, words) {
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'crm_push' && args.p_records.some((r) => r.k === kind)) throw new Refusal(words);
    return base(fn, args);
  };
}

/** The form shows one way on. */
async function onlyButton(form, words) {
  await expect(last(form)).toHaveText(words);
  for (const id of ['member-form-save', 'r978-decline', 'member-form-close', 'r978-more-details']) await expect(form.getByTestId(id)).toHaveCount(0);
  // No open box: words typed after the save would be lost.
  await expect(form.getByRole('textbox')).toHaveCount(0);
}

/** The payment step of a new person: all of it, in cash, and save. */
async function payAndSave(form) {
  await form.getByLabel('Received now').fill('1000');
  await form.getByTestId('tile-sale-paid-by-cash').click();
  await toCheck(form);
  await form.getByTestId('member-form-save').click();
}

for (const look of LOOKS) {
  test(`R-1210 form, ${look.size}: (a) the address is refused: the line names it, and the button opens the member's page`, async ({ page }) => {
    const server = await requestGym(page);
    await fresh(page, look, '/');
    const form = await openRequest(page, 'number');
    await bringBack(form);
    refuse(server, 'member', 'INVALID');
    await formNext(form);
    await see(form.getByTestId('r978-step-body-plan'));
    await noPlanNow(form);
    await typeAddress(form);
    await form.getByTestId('member-form-save').click();
    await expect(alertWith(form, notSaved('Address'))).toHaveCount(1, { timeout: 30_000 });
    await onlyButton(form, 'Open their page');
    await shot(page, look, 'detail-named', alertWith(form, notSaved('Address')));
    await last(form).click();
    await expect(form).toHaveCount(0);
    await expect.poll(() => enquiryOf(server, JOIN).status, { timeout: 15_000 }).toBe('joined');
    expect(enquiryOf(server, JOIN).memberId).toBe(ARJUN.id);
    await see(main(page).getByRole('heading', { name: ARJUN.name }), { timeout: 15_000 });
    await expect(page).toHaveURL(/#\/members\/mem-arjun$/);
  });

  test(`R-1210 form, ${look.size}: (b) another joining date and a pass: both are named, and the address is saved`, async ({ page }) => {
    const server = await requestGym(page);
    await fresh(page, look, '/');
    const form = await openRequest(page, 'number');
    await bringBack(form);
    await form.getByLabel('Joining date').fill('2026-10-01');
    await formNext(form);
    await see(form.getByTestId('r978-step-body-plan'));
    await form.getByRole('checkbox', { name: 'Comes with a pass (FITPASS, cultpass and others)' }).check();
    await form.getByRole('group', { name: 'Pass company' }).getByRole('button', { name: 'FITPASS', exact: true }).click();
    await toCheck(form);
    await typeAddress(form);
    await form.getByTestId('member-form-save').click();
    await expect(alertWith(form, notSaved('Joining date, Pass company'))).toHaveCount(1, { timeout: 30_000 });
    await onlyButton(form, 'Open their page');
    expect(memberOf(server, ARJUN.id)).toMatchObject({ archived: false, address: ADDRESS, joinedOn: '2026-01-05' });
  });

  test(`R-1210 form, ${look.size}: (c) the photo of a new member is refused: "Open their page", and one member`, async ({ page }) => {
    const server = await requestGym(page, { known: false });
    keepPhotos(server, JOIN);
    const base = server.answer;
    server.answer = (fn, args) => {
      if (fn === 'owner_save_member_photo') throw new Refusal('BAD_PHOTO');
      return base(fn, args);
    };
    await fresh(page, look, '/');
    const form = await openRequest(page, 'payment');
    await payAndSave(form);
    await expect(alertWith(form, 'Arjun Mehta is added, but the photo was not saved. Open Arjun Mehta’s page and tap Take photo to try again.')).toHaveCount(1, { timeout: 20_000 });
    await onlyButton(form, 'Open their page');
    await last(form).click();
    await see(main(page).getByRole('heading', { name: ARJUN.name }), { timeout: 15_000 });
    expect(server.rows('member').filter((m) => m.phone === ARJUN.phone)).toHaveLength(1);
    expect(server.rows('membership')).toHaveLength(1);
  });

  test(`R-1210 form, ${look.size}: (d) still works: the plan waits for the internet: the button says "Close"`, async ({ page }) => {
    const server = await requestGym(page, { known: false });
    await fresh(page, look, '/');
    const form = await openRequest(page, 'payment');
    const base = server.answer;
    refuse(server, 'membership', 'TRY_AGAIN'); // no real answer
    await payAndSave(form);
    await expect(alertWith(form, 'Arjun Mehta is saved. The internet dropped')).toHaveCount(1, { timeout: 20_000 });
    await onlyButton(form, 'Close');
    server.answer = base;
    await last(form).click();
    await expect(form).toHaveCount(0);
    await expect.poll(() => enquiryOf(server, JOIN).status, { timeout: 60_000 }).toBe('joined');
    await expect.poll(() => server.rows('membership').length, { timeout: 60_000 }).toBe(1);
  });
}

test('R-1210 form, phone, Hinglish: (e) the line names the detail as its box does', async ({ page }) => {
  const look = LOOKS[0];
  const server = await requestGym(page);
  await fresh(page, look, '/', { lang: 'hinglish' });
  const form = await openRequest(page, 'number');
  await bringBack(form);
  refuse(server, 'member', 'INVALID');
  await formNext(form);
  await see(form.getByTestId('r978-step-body-plan'));
  await noPlanNow(form);
  await typeAddress(form);
  await expect(form).toContainText('Kuch theek karna ho to Badlo dabaiye.'); // the link beside each line is "Badlo"
  await form.getByTestId('member-form-save').click();
  const words = alertWith(form, 'Arjun Mehta save ho gaya hai, lekin yeh details save nahi hui: Pata. Arjun Mehta ka page kholein, Edit dabayein aur inhe wahan add karein.');
  await expect(words).toHaveCount(1, { timeout: 30_000 });
  await onlyButton(form, 'Unka page kholo');
  await shot(page, look, 'detail-named-hinglish', words);
});

// ---------------------------------------------------------------- the import

const OTHER = 'This sheet looks like another list, not your members. Everybody you add from it becomes a member.';
const LOOKS_MOST = 'it looks most like a member list';
const otherList = (page) => page.getByTestId('import-other-list');
const nextButton = (page) => main(page).getByRole('button', { name: /^Import the next sheet/ });
/** `n` people with a mobile number each, from number `first`. */
const people = (n, first) => Array.from({ length: n }, (_, i) => [`Person ${first + i}`, `98${70000000 + first + i}`]);
const ENQUIRIES = ['Enquiries', people(6, 100)];
const MEMBERS = ['Members', people(3, 1)];

/** "Import members from Excel" -> an .xlsx with these sheets -> the review. */
async function pickFile(page, look, sheets, opts) {
  const book = XLSX.utils.book_new();
  for (const [name, rows] of sheets) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Name', 'Mobile'], ...rows]), name);
  const buffer = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
  await fresh(page, look, '/members/import', opts);
  const choose = page.getByRole('button', { name: 'Choose file' });
  await see(choose);
  const chooser = page.waitForEvent('filechooser');
  await choose.click();
  await (await chooser).setFiles({ name: 'gym.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer });
  await see(page.getByTestId('import-run'), { timeout: 15_000 });
}

async function importNow(page) {
  await page.getByTestId('import-run').click();
  await see(page.getByText('Import finished', { exact: true }), { timeout: 30_000 });
}

for (const look of LOOKS) {
  test(`R-1210 import, ${look.size}: the list of members opens, and enquiries are never offered next`, async ({ page }) => {
    const server = await gym(page);
    const file = [ENQUIRIES, MEMBERS, ['Price list', [['Gold', 'one month']]]];
    // The owner picks the enquiries himself: the page warns, and saves nothing.
    await pickFile(page, look, file);
    await expect(main(page)).toContainText(`sheet "Members" (${LOOKS_MOST})`);
    await expect(otherList(page)).toHaveCount(0);
    const pushes = server.pushes.length;
    await main(page).getByLabel('Sheet', { exact: true }).selectOption({ label: 'Enquiries (7 rows)' });
    await expect(otherList(page)).toHaveText(OTHER);
    await expect(main(page)).toContainText('sheet "Enquiries"');
    await expect(main(page)).not.toContainText(LOOKS_MOST);
    await shot(page, look, 'import-other-list', otherList(page));
    expect(server.pushes).toHaveLength(pushes);
    expect(server.rows('member')).toHaveLength(0);

    await pickFile(page, look, file);
    await importNow(page);
    await expect.poll(() => server.rows('member').length, { timeout: 15_000 }).toBe(3);
    await expect(nextButton(page)).toHaveCount(0);
    await shot(page, look, 'import-done', page.getByText('Import finished', { exact: true }));
  });

  test(`R-1210 import, ${look.size}: only enquiries have numbers: they open with the warning`, async ({ page }) => {
    await gym(page);
    const file = [ENQUIRIES, ['Notes', [['Call the painter', 'soon']]]];
    await pickFile(page, look, file);
    await expect(main(page)).toContainText('sheet "Enquiries"');
    await expect(otherList(page)).toHaveText(OTHER);
    await expect(main(page)).not.toContainText(LOOKS_MOST);
    if (look.size === 'phone') {
      await pickFile(page, look, file, { lang: 'hinglish' });
      await expect(otherList(page)).toHaveText('Yeh sheet aapke members ki nahi, kisi aur list ki lagti hai. Isse aap jise bhi add karenge, woh member ban jayega.');
      await shot(page, look, 'import-other-list-hinglish', otherList(page));
    }
  });

  test(`R-1210 import, ${look.size}: still works: a sheet with payments is offered next, with no warning`, async ({ page }) => {
    const server = await gym(page);
    await pickFile(page, look, [MEMBERS, ['Payments', people(2, 1)]]);
    await importNow(page);
    await expect.poll(() => server.rows('member').length, { timeout: 15_000 }).toBe(3);
    await expect(nextButton(page)).toHaveText('Import the next sheet: “Payments”');
    await nextButton(page).click();
    await expect(main(page)).toContainText('sheet "Payments"', { timeout: 15_000 });
    await expect(otherList(page)).toHaveCount(0);
  });
}
