// R-1201 (openspec desk-lists-and-amounts, parts A and B): true amounts and true requests at the desk, on the real screens of the
// gym panel, against the pretend gym server. A test has the title of its scenario in the plan. The parts:
//  - the assistant's cards: another plan brings its own joining fee; a money box reads what was typed, or says it cannot;
//  - the ready offers: a price of 1499.00 stays 1,499 rupees; a discount is a whole percent;
//  - the requests on Today: a pause that starts on a day with no plan gets no days;
//  - who stopped coming: a member on a freeze leaves each list.
// Made-up people only. Nothing reaches a real AI. Pictures go to e2e/.results/uat/desk-lists-*.png (CI keeps them as
// "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { DESK, NOW, Refusal, SIGN_IN_CODE, TODAY, addDeskPerson, addMember, addPlan, openApp, openMember, secondPhone, see, sell, sheet, signIn, startOnlineGym, openRequests } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });

const SIZE = { phone: { width: 360, height: 800 }, computer: { width: 1280, height: 900 } };
/** Each screen in both sizes and both colours. */
const LOOKS = Object.keys(SIZE).flatMap((size) => ['light', 'dark'].map((theme) => ({ size, theme })));
const UNREAD = 'This amount cannot be read. Type it like 1500 or 1499.50.';
const main = (page) => page.getByRole('main');

/** `at`: scrolled into view before the picture. On a phone nothing may be wider than the screen. */
async function shot(page, { size, theme }, name, at) {
  await see(at);
  if (size === 'phone') {
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name}: no sideways scroll`).toBeLessThanOrEqual(page.viewportSize().width);
  }
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/desk-lists-${size}-${theme}-${name}.png`, animations: 'disabled' });
}

/** The panel at `at`, loaded new, in this size and these colours. */
async function fresh(page, { size, theme }, at) {
  await page.setViewportSize(SIZE[size]);
  await page.evaluate(
    ([mode, hash]) => {
      localStorage.setItem('forgeai.theme.v1', mode);
      window.location.hash = hash;
    },
    [theme, at],
  );
  await page.reload();
}

/** The box is typed in key by key, as a person does. */
async function typeIn(box, text) {
  await box.fill('');
  await box.pressSequentially(text);
}

// ---------------------------------------------------------------- the assistant

const NEW_MEMBER = { tool: 'add_member', input: { name: 'Kiran Rao', phone: '98765 43201', gender: '', plan: 'Gold', months: 0, start: '', amount_paid: 0, method: 'upi', batch: '', notes: '' } };
const PAYMENT = { tool: 'record_payment', input: { member: 'Asha Verma', amount: 500, method: 'upi', note: '' } };
const EXPENSE = { tool: 'add_expense', input: { amount: 500, category: 'repairs', date: '', method: 'none', note: 'Treadmill belt' } };
const AI_FNS = ['owner_ai_wallet', 'owner_ai_task_save', 'owner_ai_spend', 'owner_ai_refund', 'owner_ai_tasks', 'owner_ai_status'];

/** The credits of the pretend server (0071), and a pretend AI that always answers with `action`. */
async function assistantOn(page, server, action) {
  let balance = 84;
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (!AI_FNS.includes(fn)) return base(fn, args);
    if (fn === 'owner_ai_wallet') {
      return { ok: true, balance, free_left: 34, monthly_free: 100, plan: 'pro', billing: 'yearly', trial: false, month: '2026-10', low_at: 5, packs: [], recent: [] };
    }
    if (fn === 'owner_ai_task_save') return { ok: true, id: args.p_id, status: 'drafted' };
    if (fn === 'owner_ai_spend') {
      balance -= args.p_credits;
      return { ok: true, task_id: args.p_task_id, credits: args.p_credits, balance, free_left: 33 };
    }
    if (fn === 'owner_ai_refund') throw new Refusal('NOT_FOUND');
    if (fn === 'owner_ai_tasks') return { ok: true, tasks: [] };
    return { ok: true, paid: true, trial: false };
  };
  await page.route('**/api/assist', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ actions: [action], note: '', left: 40, masked: 0 }) }),
  );
}

/** Asks the assistant (its own page on a phone, the side panel on a computer) and gives the card with this title. */
async function cardFor(page, look, title) {
  await fresh(page, look, look.size === 'phone' ? '/assistant' : '/');
  let scope = main(page);
  if (look.size === 'computer') {
    const open = page.getByRole('button', { name: 'Open the AI Assistant' });
    await see(open, { timeout: 15_000 });
    await open.click();
    scope = page.getByRole('complementary', { name: 'AI Assistant' });
  }
  const box = scope.getByLabel('Ask or give a task', { exact: true }).last();
  await see(box, { timeout: 15_000 });
  await box.fill('Please do this');
  await scope.getByRole('button', { name: 'Ask the AI Assistant' }).last().click();
  const card = scope.getByRole('article', { name: title }).last();
  await see(card, { timeout: 15_000 });
  return card;
}

/** A row of the card ("Price", "Paid now"): its words. */
const cardRow = (card, label) => card.locator('dl > div').filter({ has: card.page().getByText(label, { exact: true }) });
const change = (card) => card.getByTestId('card-change').filter({ hasText: 'Change something' });
const done = (card) => card.getByTestId('card-change').filter({ hasText: 'Done changing' });

/** Types, pastes and leaves the money box `label` of a card. Ends with the box holding 1500, still open. */
async function moneyBox(page, look, card, { label, save, name }) {
  const box = card.getByLabel(label, { exact: true });
  const button = card.getByRole('button', { name: save });
  const line = card.getByText(UNREAD, { exact: true });

  // Typed with paise, key by key.
  await typeIn(box, '1499.50');
  await expect(box).toHaveValue('1499.50');
  await expect(cardRow(card, label)).toContainText('₹1,499.50');
  await expect(button).toBeEnabled();

  // Pasted with Rs. (the reported case).
  await box.fill('Rs. 1500');
  await expect(box).toHaveValue('Rs. 1500');
  await expect(cardRow(card, label)).toContainText('₹1,500');
  await expect(button).toBeEnabled();

  // Cannot be read: blocked at once, and the line shows one time after the box is left.
  await box.fill('');
  await box.pressSequentially('1500 cash');
  await expect(button).toBeDisabled();
  await expect(line).toHaveCount(0);
  await expect(cardRow(card, label)).toContainText('—');
  await box.press('Tab');
  await expect(line).toHaveCount(1);
  await shot(page, look, `${name}-cannot-be-read`, line);
  await done(card).click();
  await expect(box).toHaveCount(0);
  await expect(line).toHaveCount(1);
  await expect(button).toBeDisabled();
  await change(card).click();
  await expect(box).toHaveValue('1500 cash');

  // "Done changing" straight from the box: one tap is enough, though the line comes in above the button.
  await typeIn(box, '1499.');
  await expect(line).toHaveCount(0);
  await done(card).click();
  await expect(box).toHaveCount(0);
  await expect(line).toHaveCount(1);
  await change(card).click();
  await expect(box).toHaveValue('1499.');

  // Still works, a normal amount.
  await typeIn(box, '1500');
  await expect(cardRow(card, label)).toContainText('₹1,500');
  await expect(line).toHaveCount(0);
  await expect(button).toBeEnabled();
}

for (const look of LOOKS) {
  test.describe(`assistant, ${look.size}, ${look.theme}`, () => {
    test('new member, another plan (the reported case)', async ({ page }) => {
      const server = await openApp(page);
      await assistantOn(page, server, NEW_MEMBER);
      await startOnlineGym(page);
      await addPlan(page, { name: 'Gold', price: '2000', joining: '500' });
      await addPlan(page, { name: 'Silver', price: '1500' });
      const card = await cardFor(page, look, 'Add a new member');
      await expect(cardRow(card, 'Price')).toContainText('₹2,500');

      await change(card).click();
      const plan = card.getByLabel('Plan', { exact: true });
      await plan.selectOption({ label: 'Silver · ₹1,500' });
      await expect(cardRow(card, 'Price')).toContainText('₹1,500');
      // New member, a plan with a fee: and back to Silver.
      await plan.selectOption({ label: 'Gold · ₹2,000' });
      await expect(cardRow(card, 'Price')).toContainText('₹2,500');
      await plan.selectOption({ label: 'Silver · ₹1,500' });
      await shot(page, look, 'new-member-silver', cardRow(card, 'Price'));

      await moneyBox(page, look, card, { label: 'Paid now', save: 'Add member · 1 credit', name: 'paid-now' });
      await card.getByRole('button', { name: 'Add member · 1 credit' }).click();
      await expect(card).toContainText('Kiran Rao is added.', { timeout: 15_000 });
      await expect.poll(() => server.rows('payment').map((p) => p.amountP), { timeout: 15_000 }).toEqual([150_000]);
      expect(server.rows('membership').map((m) => [m.planName, m.priceP, m.joiningFeeP])).toEqual([['Silver', 150_000, 0]]);
    });
  });
}

for (const look of [LOOKS[1], LOOKS[2]]) {
  test.describe(`assistant, ${look.size}, ${look.theme}`, () => {
    test('typed with paise, pasted with Rs., cannot be read, emptied: a payment', async ({ page }) => {
      const server = await openApp(page);
      await assistantOn(page, server, PAYMENT);
      await startOnlineGym(page);
      await addPlan(page, { name: 'Monthly', price: '4000' });
      await addMember(page, { name: 'Asha Verma', phone: '98290 11001' });
      await sell(page, { received: '1000' });
      await expect.poll(() => server.rows('payment').length, { timeout: 15_000 }).toBe(1);
      const card = await cardFor(page, look, 'Record a payment');
      await change(card).click();
      const box = card.getByLabel('Amount', { exact: true });
      await box.fill('');
      await expect(card.getByText('The amount must be more than ₹0.', { exact: true })).toHaveCount(1);
      await moneyBox(page, look, card, { label: 'Amount', save: 'Save payment · 1 credit', name: 'payment' });
      await card.getByRole('button', { name: 'Save payment · 1 credit' }).click();
      await expect.poll(() => server.rows('payment').map((p) => p.amountP).sort((a, b) => a - b), { timeout: 15_000 }).toEqual([100_000, 150_000]);
    });

    test('typed with paise, pasted with Rs., cannot be read, emptied: an expense', async ({ page }) => {
      const server = await openApp(page);
      await assistantOn(page, server, EXPENSE);
      await startOnlineGym(page);
      const card = await cardFor(page, look, 'Save an expense');
      await change(card).click();
      const box = card.getByLabel('Amount', { exact: true });
      await box.fill('');
      await expect(card.getByText('The amount must be more than ₹0.', { exact: true })).toHaveCount(1);
      await moneyBox(page, look, card, { label: 'Amount', save: 'Save expense · 1 credit', name: 'expense' });
      await card.getByRole('button', { name: 'Save expense · 1 credit' }).click();
      await expect(card).toContainText('Expense saved.', { timeout: 15_000 });
      await expect.poll(() => server.rows('expense').map((e) => e.amountP), { timeout: 15_000 }).toEqual([150_000]);
    });
  });
}

// ---------------------------------------------------------------- the ready offers

/** Messages & offers of an online gym with one plan and one member who has the app, on the ready offer `label`. */
async function offer(page, look, label) {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500' });
  server.appMembers = [{ member_id: 'app-1', name: 'Asha Verma', phone: '+919829011001', joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 }];
  await fresh(page, look, '/messages');
  const offers = page.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Offers', exact: true });
  await see(offers, { timeout: 15_000 });
  await offers.click();
  await page.getByRole('group', { name: 'Ready messages' }).getByRole('button', { name: label, exact: true }).click();
  await page.getByRole('group', { name: 'Language of the message' }).getByRole('button', { name: 'English' }).click();
  await page.getByLabel('Group', { exact: true }).selectOption('everyone');
  return server;
}

const field = (page, label) => page.getByLabel(label, { exact: true });
const sendButton = (page) => page.getByRole('button', { name: 'Send in the app', exact: true });

for (const look of LOOKS) {
  test.describe(`offers, ${look.size}, ${look.theme}`, () => {
    test('a price with .00 (the reported case)', async ({ page }) => {
      const server = await offer(page, look, 'Longer plan saves money');
      await field(page, 'Months').fill('12');
      await typeIn(field(page, 'Price (₹)'), '1499.00');
      await expect(field(page, 'Price (₹)')).toHaveValue('1499.00');
      await field(page, 'Saving (₹)').fill('Rs. 500');
      await field(page, 'Till').fill('2026-11-15');
      const words = 'Take the 12-month plan for ₹1,499 and save ₹500 over paying monthly. Till 15 Nov.';
      await expect(field(page, 'Message')).toHaveValue(words);
      await expect(sendButton(page)).toBeEnabled();
      await shot(page, look, 'offer-price', field(page, 'Price (₹)'));

      // A price that cannot be read, or above the limit: blocked at once, the line after the box is left.
      const unread = main(page).getByText(UNREAD, { exact: true });
      const high = main(page).getByText('This amount is too high. Type ₹10,00,000 or less.', { exact: true });
      for (const [bad, line] of [['1000001', high], ['abc', unread]]) {
        await typeIn(field(page, 'Price (₹)'), bad);
        await expect(sendButton(page)).toBeDisabled();
        await expect(line).toHaveCount(0);
        await field(page, 'Price (₹)').press('Tab');
        await expect(line).toHaveCount(1);
      }
      await shot(page, look, 'offer-price-cannot-be-read', unread);

      // Right again: the message that goes out has the price as typed.
      await typeIn(field(page, 'Price (₹)'), '1499.00');
      await expect(unread).toHaveCount(0);
      await sendButton(page).click();
      await page.getByRole('button', { name: 'Yes, send' }).click();
      await expect.poll(() => server.messages.map((m) => m.body), { timeout: 15_000 }).toEqual([words]);
    });

    test('a discount in percent', async ({ page }) => {
      await offer(page, look, 'Festival offer');
      await field(page, 'Festival').selectOption('diwali');
      await main(page).getByLabel('Plan', { exact: true }).first().selectOption('Monthly');
      await field(page, 'Join or renew by').fill('2026-11-15');
      const discount = field(page, 'Discount');
      const line = main(page).getByText('Type a whole number from 1 to 100.', { exact: true });
      for (const ok of ['10.0', '10%']) {
        await typeIn(discount, ok);
        await expect(discount).toHaveValue(ok);
        await expect(field(page, 'Title')).toHaveValue('Diwali offer: 10% off');
        await discount.press('Tab');
        await expect(line).toHaveCount(0);
        await expect(sendButton(page)).toBeEnabled();
      }
      for (const bad of ['150', '₹10', '10 rupees', '10.5']) {
        await typeIn(discount, bad);
        await expect(sendButton(page)).toBeDisabled();
        await discount.press('Tab');
        await expect(line).toHaveCount(1);
      }
      await shot(page, look, 'offer-discount-cannot-be-read', line);

      // In rupees the same box is an amount: 10.5 is ₹10.50.
      await field(page, 'In').selectOption('₹');
      await expect(line).toHaveCount(0);
      await expect(field(page, 'Title')).toHaveValue('Diwali offer: ₹10.50 off');
    });
  });
}

test('offers, phone: still works, whole rupees, and a price with paise in "Student offer"', async ({ page }) => {
  await offer(page, LOOKS[1], 'Student offer');
  await main(page).getByLabel('Plan', { exact: true }).first().selectOption('Monthly');
  await typeIn(field(page, 'Price a month (₹)'), '1500');
  await expect(field(page, 'Title')).toHaveValue('Student offer: ₹1,500 a month');
  await typeIn(field(page, 'Price a month (₹)'), '1499.50');
  await expect(field(page, 'Title')).toHaveValue('Student offer: ₹1,499.50 a month');
  await expect(sendButton(page)).toBeEnabled();
});

// ---------------------------------------------------------------- the requests on Today

const REQ = '1a2b3c4d-0000-4000-8000-000000000001';
const requestRow = (page) => page.locator(`[data-request-row="${REQ}"]`);

/** Asha has a plan from 17 Oct to 16 Nov 2026, and asked in the app for a pause from 20 to 26 Nov. */
async function pauseAfterThePlan(page) {
  const server = await openApp(page);
  const rows = [];
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_plan_requests') return rows.map((r) => ({ ...r }));
    if (fn !== 'owner_decide_plan_request') return base(fn, args);
    // The desk must never close it as given.
    if (args.p_decision !== 'declined') throw new Refusal('NOT_DONE');
    return { ...Object.assign(rows[0], { status: 'declined', decidedAt: NOW.getTime() + 60_000, decidedBy: server.who(args.p_key).name }) };
  };
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11001' });
  await openMember(page, 'Asha Verma');
  await sell(page, { received: '1500' });
  await expect.poll(() => server.rows('membership').map((m) => m.endsOn), { timeout: 15_000 }).toEqual(['2026-11-16']);
  rows.push({
    id: REQ, kind: 'freeze', from: '2026-11-20', to: '2026-11-26', planId: null, planName: null, status: 'pending', createdAt: NOW.getTime() - 3_600_000,
    decidedAt: null, rosterId: server.rows('member')[0].id, memberName: 'Asha Verma', decidedBy: null, membershipId: null, startsOn: null, endsOn: null,
  });
  return { server, rows };
}

for (const look of LOOKS) {
  test(`requests, ${look.size}, ${look.theme}: the plan ends first (the reported case)`, async ({ page }) => {
    const { server, rows } = await pauseAfterThePlan(page);
    await fresh(page, look, '/');
    await openRequests(page, 'plan-request');
    const r = requestRow(page);
    await see(r.getByTestId('plan-request-approve'), { timeout: 15_000 });
    await r.getByTestId('plan-request-approve').click();
    const line = r.getByText('No gym plan runs on 20 Nov 2026, when this pause starts. Decline it, or sell a plan first.', { exact: true });
    await see(line, { timeout: 15_000 });
    await shot(page, look, 'pause-after-the-plan', line);
    // No day is added and the request stays open.
    expect(rows[0].status).toBe('pending');
    expect(server.rows('membership').map((m) => m.endsOn)).toEqual(['2026-11-16']);

    await r.getByTestId('plan-request-decline').click();
    await expect(r).toContainText('Declined by Ramesh Sharma.', { timeout: 15_000 });
    expect(server.rows('membership').map((m) => m.endsOn)).toEqual(['2026-11-16']);
  });
}

// ---------------------------------------------------------------- who stopped coming (part B)

/** `n` days after today of the pretend gym. */
const dayAt = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Asha and Kabir trained every other day and last came 15 days ago; their plan runs for months. Meera comes each day. */
async function twoStopped(page) {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11001' });
  await openMember(page, 'Asha Verma');
  await sell(page, { received: '1500' });
  await expect.poll(() => server.rows('membership').length, { timeout: 15_000 }).toBe(1);
  const put = (k, id, d) => {
    server.version += 1;
    server.records.set(`${k}:${id}`, { k, id, x: false, ver: server.version, d: { ...d, id } });
  };
  const asha = server.rows('member')[0];
  const plan = { ...server.rows('membership')[0], startsOn: dayAt(-120), endsOn: dayAt(200) };
  const people = [['Asha Verma', asha.id, plan.id], ['Kabir Shah', 'mem-kabir', 'plan-kabir'], ['Meera Iyer', 'mem-meera', 'plan-meera']];
  people.forEach(([fullName, id, planId], i) => {
    put('member', id, { ...asha, fullName, phone: `+91982901100${i + 1}`, joinedOn: dayAt(-120) });
    put('membership', planId, { ...plan, memberId: id, requestId: null });
    const days = fullName === 'Meera Iyer' ? Array.from({ length: 27 }, (_, n) => -n) : [-15, -17, -19, -21, -23, -25];
    for (const n of days) put('visit', `visit-${i}-${-n}`, { gymId: server.gym.gymId, memberId: id, visitedOn: dayAt(n), checkedInAt: Date.parse(`${dayAt(n)}T07:00:00+05:30`), source: 'desk' });
  });
  return { server, planId: plan.id, ashaId: asha.id };
}

/** Each place that says who stopped coming: `n` members, with Asha only when `asha`. */
async function whoStopped(page, look, n, asha, name) {
  await fresh(page, look, '/');
  const rows = main(page).getByText(/^Away 15 days/);
  await expect(rows).toHaveCount(n, { timeout: 15_000 });
  // The menu number stands beside "Visits" in the side menu of a computer.
  if (look.size === 'computer') await expect(page.getByRole('link', { name: /^Visits/ }).first()).toContainText(new RegExp(`(^|\\D)${n}(\\D|$)`));
  await shot(page, look, `${name}-today`, rows.first());

  await fresh(page, look, '/attendance/risk');
  await see(main(page).getByText('Kabir Shah', { exact: true }).first(), { timeout: 15_000 });
  await expect(main(page).getByText('Asha Verma', { exact: true })).toHaveCount(asha ? 1 : 0);
  await see(main(page).getByText(`of ${n} listed`));
  await shot(page, look, `${name}-visits`, main(page).getByText('Kabir Shah', { exact: true }).first());

  await fresh(page, look, '/messages');
  const offers = page.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Offers', exact: true });
  await see(offers, { timeout: 15_000 });
  await offers.click();
  await page.getByRole('group', { name: 'Ready messages' }).getByRole('button', { name: 'Longer plan saves money', exact: true }).click();
  await expect(page.getByLabel('Group', { exact: true })).toContainText(`Stopped coming (${n})`);
}

for (const look of LOOKS) {
  test(`R-1367, freeze, ${look.size}, ${look.theme}: another desk was faster, so the days are added one time`, async ({ page }) => {
    const { server, planId, ashaId } = await twoStopped(page);
    const endsOn = () => server.rows('membership').find((m) => m.id === planId)?.endsOn;
    await fresh(page, look, `/members/${ashaId}`);
    await page.getByRole('button', { name: 'Freeze / extra days' }).first().click();
    const f = sheet(page, 'Freeze / extra days');
    await see(f.getByRole('button', { name: 'Add 7 days' }));
    // The other desk gives the same 7 days while this page is open.
    server.version += 1;
    const old = server.records.get(`membership:${planId}`);
    server.records.set(`membership:${planId}`, { ...old, ver: server.version, d: { ...old.d, endsOn: dayAt(207), notes: '+7 days (Freeze - medical)' } });

    await f.getByRole('button', { name: 'Add 7 days' }).click();
    const why = f.getByText(/^This plan was changed a moment ago\. It now ends on /);
    await see(why, { timeout: 15_000 });
    expect(endsOn(), 'no second 7 days').toBe(dayAt(207));
    await shot(page, look, 'another-desk-was-faster', why);

    // The page shows the new last day now, so the same button gives days on that day.
    await f.getByRole('button', { name: 'Add 7 days' }).click();
    await expect(f).toBeHidden({ timeout: 15_000 });
    await expect.poll(endsOn, { timeout: 15_000 }).toBe(dayAt(214));
  });
}

for (const look of LOOKS) {
  test(`who stopped coming, ${look.size}, ${look.theme}: ill with a freeze (the reported case)`, async ({ page }) => {
    const { server, planId, ashaId } = await twoStopped(page);
    await whoStopped(page, look, 2, true, 'before-the-freeze');

    await fresh(page, look, `/members/${ashaId}`);
    // 15 days, in the words of the page.
    const visit = main(page).getByText('2 weeks ago', { exact: true }).first();
    await see(visit, { timeout: 15_000 });
    const inkOf = () => visit.evaluate((el) => getComputedStyle(el).color);
    const red = await inkOf();
    await page.getByRole('button', { name: 'Freeze / extra days' }).first().click();
    const f = sheet(page, 'Freeze / extra days');
    await f.getByRole('button', { name: 'Add 7 days' }).click();
    await expect(f).toBeHidden();
    await expect
      .poll(() => server.rows('membership').find((m) => m.id === planId)?.freezes?.map((x) => [x.from, x.to, x.app]), { timeout: 15_000 })
      .toEqual([[TODAY, dayAt(7), false]]);

    const label = main(page).getByText('On a freeze', { exact: true });
    await see(label, { timeout: 15_000 });
    expect(await inkOf(), '"Last visit" is not red on a freeze').not.toBe(red);
    await shot(page, look, 'on-a-freeze', label);

    // Kabir has no freeze: he stays on each list.
    await whoStopped(page, look, 1, false, 'on-a-freeze');
  });
}

test('requests, phone: the front desk', async ({ page, browser }) => {
  const { server } = await pauseAfterThePlan(page);
  await addDeskPerson(page);
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone, SIGN_IN_CODE);
  await openRequests(desk, 'plan-request');
  await see(requestRow(desk).getByTestId('plan-request-decline'), { timeout: 15_000 });
  await expect(requestRow(desk).getByTestId('plan-request-approve')).toHaveCount(0);
  await expect(requestRow(desk)).toContainText('Only the owner can approve a pause.');
});
