// R-1415 (openspec calm-today): the parts of its scenarios that no other test looks at. The fresh reader of 31 Dec 2026 found
// them. The other parts are in today-calm, today-jobs, today-rows-end, desk-side-parts and offline-money-said.
import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

import { NOW, TODAY, formStep, installAlertInbox, installQuestions, installTalk, see, sheet, toCheck } from './support.mjs';
import { calmGym, every, person, put, show } from './today-calm.seed.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 240_000 });
test.use({ serviceWorkers: 'block' });

const PHONE = { width: 360, height: 800, theme: 'dark' };
const line = (page, kind) => page.getByTestId(`needs-you-${kind}`);
const kept = (server, k, id) => server.records.get(`${k}:${id}`)?.d;
const at = Date.parse(`${TODAY}T09:00:00+05:30`);
const shot = (page, name) => page.screenshot({ path: `${DIR}/calm-part-${name}.png`, animations: 'disabled' });
/** To another page the way a tap goes there: no reload. */
const goTo = (page, path) => page.evaluate((p) => { window.location.hash = p; }, path);
/** True while the page was not loaded again. */
const mark = (page) => page.evaluate(() => { window.__same = true; });
const same = (page) => page.evaluate(() => window.__same === true);

test('the job is done: a join request and an "add me" request go at once, with no reload', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  await show(page, PHONE);
  await mark(page);
  await line(page, 'online-join').click();
  const request = sheet(page, 'Membership request');
  await see(request, { timeout: 15_000 });
  await toCheck(request);
  await request.getByRole('button', { name: 'Approve, ₹6,000 still due' }).click();
  // The panel goes to its "Saved" page. Back on Today, Om still waits and Neha does not.
  const saved = page.getByTestId('r995-saved');
  await see(saved, { timeout: 15_000 });
  await goTo(page, '/');
  await see(line(page, 'desk-ask'), { timeout: 20_000 });
  await expect(line(page, 'online-join')).toHaveCount(0);
  await line(page, 'desk-ask').click();
  const add = sheet(page, 'Add member');
  await see(add, { timeout: 15_000 });
  await formStep(add, 'plan');
  await add.getByTestId('r978-no-plan').click();
  await toCheck(add);
  await add.getByRole('button', { name: 'Add member' }).click();
  await expect(add).toBeHidden({ timeout: 15_000 });
  await expect.poll(() => kept(server, 'enquiry', 'ask-om').status, { timeout: 15_000 }).toBe('joined');
  await goTo(page, '/');
  await see(line(page, 'plan-request'), { timeout: 20_000 });
  await expect(line(page, 'desk-ask')).toHaveCount(0);
  await expect(line(page, 'online-join')).toHaveCount(0);
  expect(await same(page)).toBe(true);
  await shot(page, '4-requests-gone');
});

test('the job is done: a message, a question and a shop order, answered; back on Today nobody waits, with no reload', async ({ page }) => {
  const server = await calmGym(page, 'quiet');
  const talk = installTalk(server);
  talk.on = true;
  talk.threads.push({ id: 'q1', kind: 'question', anonymous: false, memberId: 'reg-1', name: 'Aditi Rao', phone: '98290 20001', lines: [{ id: 'q1-0', fromGym: false, who: null, text: 'Is the gym open on Diwali?', at }] });
  const ask = installQuestions(server);
  ask.on = true;
  ask.list.push({ id: 'w1', name: 'Karan Malhotra', question: 'How many sets of squats?', askedAt: at });
  const order = {
    order_id: 'order-7', order_no: 7, member_name: 'Meena Joshi', total_p: 90_000, status: 'ordered', cancelled_by: null, created_at: new Date(at).toISOString(), updated_at: new Date(at).toISOString(),
    lines: [{ productId: 'shaker', optionId: null, name: 'Shaker bottle', qty: 2, unitPriceP: 45_000 }],
  };
  const base = server.answer;
  server.answer = (fn, args) => {
    if (fn === 'owner_orders') return [{ ...order }];
    if (fn !== 'owner_set_order_status') return base.call(server, fn, args);
    order.status = args.p_status;
    return { ...order };
  };
  await show(page, PHONE);
  await expect(page.getByTestId('needs-lines').locator('li:visible')).toHaveCount(3, { timeout: 20_000 });
  await mark(page);

  await line(page, 'member-message').click();
  const card = page.getByTestId('member-message').filter({ hasText: 'Is the gym open on Diwali?' });
  await card.getByLabel('Your reply').fill('Yes, 6 am to 12 noon.');
  await card.getByRole('button', { name: 'Send reply' }).click();
  await expect(card).toContainText('Reply sent.');
  await goTo(page, '/');
  await expect(line(page, 'member-message')).toHaveCount(0, { timeout: 20_000 });

  await line(page, 'shop-order').click();
  await page.getByRole('main').getByRole('button', { name: /Mark ready/ }).first().click();
  await expect.poll(() => order.status, { timeout: 15_000 }).toBe('ready');
  await goTo(page, '/');
  await expect(line(page, 'shop-order')).toHaveCount(0, { timeout: 20_000 });

  await line(page, 'trainer-question').click();
  await see(page.getByText('How many sets of squats?'), { timeout: 15_000 });
  await page.getByRole('main').getByRole('textbox').last().fill('Do 4 sets of 8.');
  await page.getByRole('main').getByRole('button', { name: /^Send/ }).first().click();
  await expect.poll(() => ask.list[0].answer, { timeout: 15_000 }).toBe('Do 4 sets of 8.');
  await goTo(page, '/');
  await expect(line(page, 'trainer-question')).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByRole('main')).toContainText('Nobody is waiting for you', { timeout: 20_000 });
  expect(await same(page)).toBe(true);
  await shot(page, '4-nobody-waits');
});

test('the person of a join request has a plan that starts later: the row with "Close the request", no form', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  person(server, 71, { id: 'lata', name: 'Lata Rane', starts: 10, ends: 100 });
  const neha = kept(server, 'enquiry', 'join-neha');
  put(server, 'enquiry', 'join-neha', { ...neha, name: 'Lata Rane', phone: kept(server, 'member', 'lata').phone, selfJoin: { ...neha.selfJoin, name: 'Lata Rane' } });
  await show(page, PHONE);
  await expect(line(page, 'online-join')).toContainText('Lata Rane wants to join');
  await line(page, 'online-join').click();
  await see(page.locator('[data-request-row="join-neha"]'));
  await page.waitForTimeout(3000); // a form would open by now
  await expect(page.locator('[aria-modal="true"]')).toHaveCount(0);
  await see(page.getByRole('button', { name: 'Close the request of Lata Rane' }));
  await shot(page, '5-plan-later');
});

test('one member came in with only fees due: the line says who and how much, and opens the page', async ({ page }) => {
  const server = await calmGym(page, 'quiet');
  person(server, 68, { id: 'rahul', name: 'Rahul Nanda', due: 3000, came: every(-60, 0, 2) });
  await show(page, PHONE);
  await expect(line(page, 'came-in')).toContainText('Rahul Nanda came in today');
  await expect(line(page, 'came-in')).toContainText('₹3,000 due');
  await expect(line(page, 'came-in')).not.toContainText('Plan ended');
  await shot(page, '13-fees-due');
  await line(page, 'came-in').click();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('/members/rahul');
});

test('the desk taps "Message" and opens WhatsApp: this member leaves the 3 places, the number stays', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const marks = [];
  const base = server.answer;
  server.answer = (fn, args) => {
    if (fn === 'desk_message_marks') return marks.map((m) => ({ ...m }));
    if (fn !== 'desk_mark_message') return base.call(server, fn, args);
    marks.push({ memberId: args.p_member, kind: args.p_kind, at: NOW.getTime() - args.p_ago_s * 1000, byName: 'Ramesh Sharma' });
    return { ok: true };
  };
  await page.context().route(/^https:\/\/wa\.me\//, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp</p>' }));
  await show(page, PHONE);
  await mark(page);
  const rows = page.getByTestId('stopped-row');
  await expect(rows).toHaveCount(3);
  const ids = () => rows.getByRole('link').evaluateAll((all) => all.map((a) => a.getAttribute('href').split('/members/')[1]));
  const before = await ids();
  const title = await page.getByTestId('stopped-coming').getByRole('heading').textContent();
  await rows.first().getByTestId('today-ready-message').click();
  const opened = page.context().waitForEvent('page');
  await page.getByRole('dialog').getByRole('link', { name: 'Send on WhatsApp' }).click();
  await (await opened).close();
  await page.keyboard.press('Escape');
  await expect.poll(() => marks.map((m) => [m.memberId, m.kind]), { timeout: 15_000 }).toEqual([[before[0], 'away']]);
  await expect.poll(async () => (await ids()).includes(before[0]), { timeout: 20_000 }).toBe(false);
  await expect(rows).toHaveCount(3);
  await expect(page.getByTestId('stopped-coming').getByRole('heading')).toHaveText(title);
  expect(await same(page)).toBe(true);
  await shot(page, '23-next-one');
});

test('a row that was left open for another gym is closed here, and open again for its own gym', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  await show(page, PHONE);
  const button = page.getByTestId('today-fold-numbers-button');
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  const own = await page.evaluate(() => Object.keys(localStorage).find((k) => k.startsWith('forgeai.todayFolds.')));
  await page.evaluate((k) => {
    const [a, b, c, , role] = k.split('.');
    localStorage.setItem([a, b, c, 'another-gym', role].join('.'), localStorage.getItem(k));
    localStorage.removeItem(k);
  }, own);
  expect(own.split('.')[3]).toBe(server.gym.gymId); // the choice is kept with the gym's own id
  await show(page, PHONE);
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await page.evaluate((k) => localStorage.setItem(k, localStorage.getItem(Object.keys(localStorage).find((x) => x.includes('another-gym')))), own);
  await show(page, PHONE);
  await expect(button).toHaveAttribute('aria-expanded', 'true');
});

test('an alert about a request that stands behind "Show more": its line opens and the row has the ring', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const box = installAlertInbox(server);
  box.on = true;
  const id = '00000000-0000-4000-8000-000000000001';
  box.list.push({ id, kind: 'phone_link', ref: 'link-1', line: 'Ritika typed their number at the check-in poster. Confirm it on Today.', route: '/', urgent: true, at });
  await show(page, PHONE);
  await expect(line(page, 'phone-link')).toBeHidden();
  await page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications/ })).click();
  await page.locator(`[data-alert-card="${id}"]`).getByTestId('bell-verb').click();
  const row = page.locator('[data-request-row="link-1"]');
  await expect(row).toHaveAttribute('data-found-ring', '', { timeout: 15_000 });
  await expect(row).toBeInViewport(); // in-view: the alert lands here
  await see(line(page, 'phone-link'));
  await shot(page, '33-behind-show-more');
});

test('"Haven’t seen you" in Messages shows the same new words', async ({ page }) => {
  await calmGym(page, 'busy');
  await show(page, { ...PHONE, path: '/messages' });
  await page.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Personal' }).click();
  await page.getByRole('button', { name: 'Haven’t seen you', exact: true }).click();
  await page.waitForTimeout(800);
  await shot(page, '42-messages');
  await page.getByRole('button', { name: /^WhatsApp one by one \(\d+\)$/ }).click();
  const list = sheet(page, 'WhatsApp one by one');
  await see(list);
  const texts = [];
  for (let i = 0; i < 8; i += 1) {
    const link = list.getByRole('link', { name: /^Open WhatsApp for/ });
    if ((await link.count()) === 0) break;
    texts.push(decodeURIComponent((await link.getAttribute('href')) ?? ''));
    const next = list.getByRole('button', { name: /^(Skip|Next)/ });
    if ((await next.count()) === 0) break;
    await next.first().click();
    await page.waitForTimeout(200);
  }
  await shot(page, '42-one-by-one');
  const all = texts.join('\n');
  expect(all).toContain('we haven’t seen you in 19 days. All well? See you soon.');
  expect(all).not.toMatch(/runs till|₹/);
});
