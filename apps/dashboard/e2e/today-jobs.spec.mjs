// F658 (R-1415, openspec calm-today; owner, 29 Dec 2026: "I'm hoping that the actual actions will be" the ones a gym really
// gets): each job of "Needs you" from its line to the end. Tap the button of the line, do the job, and the line is gone.
// What the member does first is proven at the server: today-calm/JOBS.md names the test of each job.
import { expect, test } from '@playwright/test';

import { TODAY, installAlertInbox, installQuestions, installTalk, formStep, see, sheet, toCheck } from './support.mjs';
import { calmGym, show } from './today-calm.seed.mjs';

test.describe.configure({ timeout: 180_000 });
test.use({ serviceWorkers: 'block' });

const PHONE = { width: 360, height: 800, theme: 'dark' };
const line = (page, kind) => page.getByTestId(`needs-you-${kind}`);
const kept = (server, k, id) => server.records.get(`${k}:${id}`)?.d;
const at = Date.parse(`${TODAY}T09:00:00+05:30`);

test('a new person: "Review" opens the join request, "Add" opens the Add member form; saved, both lines go', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  await show(page, PHONE);

  const join = line(page, 'online-join');
  await expect(join).toContainText('Neha Singh wants to join');
  await expect(join).toContainText('3 Months · ₹6,000');
  await expect(join).toContainText('Review');
  await join.click();
  const request = sheet(page, 'Membership request');
  await see(request, { timeout: 15_000 });
  await toCheck(request);
  await request.getByRole('button', { name: 'Approve, ₹6,000 still due' }).click();
  await expect(request).toBeHidden({ timeout: 15_000 });
  await expect.poll(() => kept(server, 'enquiry', 'join-neha')?.status, { timeout: 15_000 }).toBe('joined');
  await show(page, PHONE);

  const ask = line(page, 'desk-ask');
  await expect(ask).toContainText('Om Prakash asks to be added');
  await expect(ask).toContainText('Their number is not on your list');
  await expect(ask).toContainText('Add');
  await expect(line(page, 'online-join')).toHaveCount(0);
  await ask.click();
  const add = sheet(page, 'Add member');
  await see(add, { timeout: 15_000 });
  await formStep(add, 'name');
  await expect(add.getByLabel('Full name')).toHaveValue('Om Prakash');
  await formStep(add, 'plan');
  await add.getByTestId('r978-no-plan').click();
  await toCheck(add);
  await add.getByRole('button', { name: 'Add member' }).click();
  await expect(add).toBeHidden({ timeout: 15_000 });
  await expect.poll(() => kept(server, 'enquiry', 'ask-om')?.status, { timeout: 15_000 }).toBe('joined');
  await show(page, PHONE);
  await see(line(page, 'plan-request'));
  await expect(line(page, 'desk-ask')).toHaveCount(0);
});

test('somebody on the list has the same name: the line says "Review", and no form opens by itself', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const om = kept(server, 'enquiry', 'ask-om');
  server.version += 1;
  server.records.set('enquiry:ask-om', { k: 'enquiry', id: 'ask-om', x: false, ver: server.version, d: { ...om, name: 'Tara Pillai', deskAsk: { ...om.deskAsk, name: 'Tara Pillai' } } });
  await show(page, PHONE);
  const ask = line(page, 'desk-ask');
  await expect(ask).toContainText('Tara Pillai asks to be added');
  await expect(ask).toContainText('Review');
  await ask.click();
  await see(page.getByTestId('desk-ask-same-name'));
  await expect(page.locator('[aria-modal="true"]')).toHaveCount(0);
});

test('a half-filled form stays when an alert of another job is tapped; closed, the line of the alert opens', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const box = installAlertInbox(server);
  box.on = true;
  const id = '0b8c1c1e-5790-4222-8478-000000000001';
  box.list.push({ id, kind: 'plan_request', ref: 'req-1', line: 'Priya asked to pause their plan. Answer it on Today.', route: '/', urgent: true, at: at - 3_600_000 });
  await show(page, PHONE);
  await line(page, 'desk-ask').click();
  const add = sheet(page, 'Add member');
  await see(add, { timeout: 15_000 });
  await formStep(add, 'name');
  await add.getByLabel('Full name').fill('Om Prakash Rao');
  await page.evaluate((h) => {
    window.location.hash = h;
  }, `/request/${id}`);
  await expect(line(page, 'desk-ask')).toHaveAttribute('aria-expanded', 'true');
  await page.waitForTimeout(3000); // the lander looks again every moment
  await expect(add.getByLabel('Full name')).toHaveValue('Om Prakash Rao');
  await add.getByRole('button', { name: 'Close', exact: true }).click();
  await add.getByRole('button', { name: 'Close form' }).click(); // "What you typed and did not save will be lost."
  await expect(add).toBeHidden();
  await expect(line(page, 'plan-request')).toHaveAttribute('aria-expanded', 'true', { timeout: 15_000 });
  await see(page.locator('[data-request-row="req-1"]'));
});

test('the person of a join request is on the list with a plan already: "Review" shows the row, no second plan', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const neha = kept(server, 'enquiry', 'join-neha');
  const tara = kept(server, 'member', 'reg-11');
  server.version += 1;
  server.records.set('enquiry:join-neha', { k: 'enquiry', id: 'join-neha', x: false, ver: server.version, d: { ...neha, name: tara.fullName, phone: tara.phone, selfJoin: { ...neha.selfJoin, name: tara.fullName } } });
  await show(page, PHONE);
  await expect(line(page, 'online-join')).toContainText('Tara Pillai wants to join');
  await line(page, 'online-join').click();
  await see(page.locator('[data-request-row="join-neha"]'));
  await page.waitForTimeout(3000); // a form would open by now
  await expect(page.locator('[aria-modal="true"]')).toHaveCount(0);
});

test('two plan requests: "Answer" opens both; one answered, the line names the other one; then it is gone', async ({ page }) => {
  await calmGym(page, 'busy');
  await show(page, PHONE);
  const plans = line(page, 'plan-request');
  await expect(plans).toContainText('2 requests to answer');
  await plans.click();
  const row = (id) => page.locator(`[data-request-row="${id}"]`);
  await row('req-1').getByTestId('plan-request-approve').click();
  await expect(plans).toContainText('Asha Verma asks to renew their plan', { timeout: 15_000 });
  await expect(plans).toContainText('3 Months');
  await row('req-2').getByTestId('plan-request-approve').click();
  await expect(plans).toHaveCount(0, { timeout: 15_000 });
  await expect(row('req-2')).toContainText('Renewed by');
});

test('a number typed at the poster is the last line; "Yes" confirms it and the line goes', async ({ page }) => {
  await calmGym(page, 'busy');
  await show(page, PHONE);
  await page.getByTestId('needs-show-more').click();
  const lines = page.getByTestId('needs-lines').locator('li:visible');
  await expect(lines.last()).toContainText('Ritika Jain needs their number confirmed');
  await line(page, 'phone-link').click();
  await page.getByRole('region', { name: 'Numbers to confirm' }).getByRole('button', { name: /^Yes, it’s theirs: Ritika Jain/ }).click();
  await expect(line(page, 'phone-link')).toHaveCount(0, { timeout: 15_000 });
});

test('a message, a question and a shop order: the button opens the page of the job; answered, nobody waits', async ({ page }) => {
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
  const texts = page.getByTestId('needs-lines').locator('li:visible > button');
  await expect(texts).toHaveText([/1 member message to reply to.*Reply/, /1 member question to answer.*Reply/, /Meena Joshi ordered from your shop.*Open/], { timeout: 20_000 });

  await line(page, 'member-message').click();
  const card = page.getByTestId('member-message').filter({ hasText: 'Is the gym open on Diwali?' });
  await card.getByLabel('Your reply').fill('Yes, 6 am to 12 noon.');
  await card.getByRole('button', { name: 'Send reply' }).click();
  await expect(card).toContainText('Reply sent.');

  await show(page, PHONE);
  await expect(line(page, 'member-message')).toHaveCount(0);
  await line(page, 'shop-order').click();
  await page.getByRole('main').getByRole('button', { name: /Mark ready/ }).first().click();
  await expect.poll(() => order.status, { timeout: 15_000 }).toBe('ready');

  await show(page, PHONE);
  await expect(line(page, 'shop-order')).toHaveCount(0);
  await line(page, 'trainer-question').click();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('/questions');
  await see(page.getByText('How many sets of squats?'));
});
