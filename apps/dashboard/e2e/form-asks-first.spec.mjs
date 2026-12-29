// R-1314 (openspec desk-day-fixes, D3; audit L9-forms-01): a form with typed words asks before it closes. The cross,
// Cancel and Escape, on the real screens of the gym panel, against the pretend gym server. Made-up people only.
// Pictures go to e2e/.results/uat/form-asks-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { Refusal, addMember, addPlan, formNext, open, openApp, personSteps, pickFirstPlan, see, sell, sellSave, sellTo, sheet, startOnlineGym, toCheck } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });

const SIZE = { phone: { width: 360, height: 800 }, computer: { width: 1280, height: 900 } };
const LOST = 'Close this form? What you typed and did not save will be lost.';
const MAY_LAND = 'The last save may still go through. Close this form, then look at the page before you do it again.';

const cross = (form) => form.getByRole('button', { name: 'Close', exact: true });
const question = (form) => form.getByTestId('form-close-ask');
const peopleNamed = (server, name) => server.rows('member').filter((m) => m.fullName === name);

/** What was saved since push number `from`, without the computer's own receipt series. */
const savedSince = (server, from) => server.pushes.slice(from).flat().filter((r) => !String(r.id).startsWith('deskseries-'));

/** The gym on a phone (dark) or a computer (light), at `at`. */
async function fresh(page, size, at) {
  await page.setViewportSize(SIZE[size]);
  await page.evaluate((mode) => localStorage.setItem('forgeai.theme.v1', mode), size === 'phone' ? 'dark' : 'light');
  await page.evaluate((h) => { window.location.hash = h; }, at);
  await page.reload();
}

async function shot(page, name) {
  if (name.startsWith('phone-')) expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name}: no sideways scroll`).toBeLessThanOrEqual(360);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/form-asks-${name}.png`, animations: 'disabled' });
}

/** The question stands with these words, "Keep typing" has the keyboard, and nothing in the form can be used. */
async function asks(form, words) {
  await expect(question(form)).toContainText(words);
  await see(question(form).getByTestId('form-close-yes'));
  await expect(question(form).getByTestId('form-close-keep')).toBeFocused();
  await expect(question(form).getByTestId('form-close-keep')).toHaveText(words === LOST ? 'Keep typing' : 'Stay here');
  await expect(form.locator('[inert]')).toHaveCount(1);
}
async function keep(form) {
  await form.getByTestId('form-close-keep').click();
  await expect(question(form)).toHaveCount(0);
  await expect(form.locator('[inert]')).toHaveCount(0);
}
async function closeIt(form) {
  await form.getByTestId('form-close-yes').click();
  await expect(form).toBeHidden();
}

/** While `on`, each save that holds a record of kind `k` is refused with `code`. */
function refuse(server, code, k) {
  const base = server.answer;
  server.answer = (fn, args) => {
    if (fn === 'crm_push' && args.p_records.some((r) => r.k === k)) throw new Refusal(code);
    return base.call(server, fn, args);
  };
  return () => { server.answer = base; };
}

async function gym(page) {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500' });
  return server;
}

async function addMemberForm(page) {
  await page.getByRole('button', { name: '+ Add member' }).first().click();
  const form = sheet(page, 'Add member');
  await see(form.getByTestId('r978-step-body-number'));
  return form;
}

for (const size of ['phone', 'computer']) {
  test(`R-1314 ${size}: Add member with a typed number and name: the cross, Escape and Cancel ask first`, async ({ page }) => {
    const server = await gym(page);
    const from = server.pushes.length;
    await fresh(page, size, '/members');

    // Nothing typed: it closes at once.
    let form = await addMemberForm(page);
    await cross(form).click();
    await expect(form).toBeHidden();

    form = await addMemberForm(page);
    await form.getByLabel('Mobile number').fill('98290 11111');
    await formNext(form);
    const name = form.getByLabel('Full name');
    await name.fill('Asha Verma');
    await cross(form).click();
    await asks(form, LOST);
    await shot(page, `${size}-add-member`);

    // "Keep typing": the same step, the same words, and the keyboard is back in the box.
    await keep(form);
    await expect(name).toHaveValue('Asha Verma');
    await expect(name).toBeFocused();

    // Escape asks; a second Escape keeps the form.
    await page.keyboard.press('Escape');
    await asks(form, LOST);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.closest('[inert]') === null && document.activeElement?.closest('[role="dialog"]') !== null), 'Tab stays on the question').toBe(true);
    await page.keyboard.press('Escape');
    await expect(question(form)).toHaveCount(0);
    await expect(name).toHaveValue('Asha Verma');

    // Cancel stands on the first step.
    await form.getByTestId('r978-back').click();
    await form.getByTestId('member-form-close').click();
    await asks(form, LOST);
    await closeIt(form);
    expect(savedSince(server, from), 'nothing is saved').toEqual([]);
  });
}

test('R-1314 phone: a payment, a renewal and an enquiry ask once each; taps alone do not ask', async ({ page }) => {
  const server = await gym(page);
  await addMember(page, { name: 'Rahul Jain', phone: '98765 43206' });
  await sell(page, { received: '500' });
  await expect.poll(() => server.rows('payment').length, { timeout: 15_000 }).toBe(1);
  const from = server.pushes.length;
  await fresh(page, 'phone', `/members/${peopleNamed(server, 'Rahul Jain')[0].id}`);
  await see(page.getByRole('heading', { name: 'Rahul Jain', exact: true }), { timeout: 15_000 });

  await page.getByRole('button', { name: 'Collect payment' }).click();
  const pay = sheet(page, 'Collect payment');
  await pay.getByLabel('Amount received').fill('700');
  await pay.getByRole('button', { name: 'Cancel', exact: true }).click();
  await asks(pay, LOST);
  await shot(page, 'phone-collect-payment');
  // At the question the cross keeps the form too.
  await cross(pay).click();
  await expect(question(pay)).toHaveCount(0);
  await expect(pay.getByLabel('Amount received')).toHaveValue('700');
  await cross(pay).click();
  await asks(pay, LOST);
  await keep(pay);
  await expect(pay.getByLabel('Amount received')).toHaveValue('700');
  await expect(pay.getByLabel('Amount received')).toBeFocused();
  await pay.getByLabel('Amount received').fill('');
  await cross(pay).click();
  await expect(pay).toBeHidden();

  // A plan, "Full" and a way to pay are taps: nothing typed is lost.
  await page.getByRole('button', { name: 'Renew', exact: true }).first().click();
  const sale = sheet(page, /^(Renew|Sell) membership$/);
  await sellTo(sale, 'payment');
  await sale.getByTestId('sale-full').click();
  await sale.getByTestId('tile-sale-paid-by-upi').click();
  // R-1397: the arrow keys move this choice, there and back.
  await page.keyboard.press('ArrowRight');
  await expect(sale.getByTestId('tile-sale-paid-by-upi')).toHaveAttribute('aria-checked', 'false');
  await page.keyboard.press('ArrowLeft');
  await expect(sale.getByTestId('tile-sale-paid-by-upi')).toHaveAttribute('aria-checked', 'true');
  await cross(sale).click();
  await expect(sale).toBeHidden();

  await page.getByRole('button', { name: 'Renew', exact: true }).first().click();
  await sellTo(sale, 'payment');
  await sale.getByLabel('Received now').fill('300');
  await cross(sale).click();
  await asks(sale, LOST);
  await shot(page, 'phone-renew');
  await closeIt(sale);

  await open(page, 'Enquiries');
  await page.getByRole('button', { name: '+ Add enquiry' }).first().click();
  const ask = sheet(page, 'Add enquiry');
  await see(ask);
  await cross(ask).click();
  await expect(ask).toBeHidden();
  await page.getByRole('button', { name: '+ Add enquiry' }).first().click();
  await ask.getByLabel('Name').fill('Kiran Rao');
  await page.keyboard.press('Escape');
  await asks(ask, LOST);
  await closeIt(ask);
  expect(savedSince(server, from), 'nothing is saved').toEqual([]);
});

test('R-1314 phone: the member is saved and the plan is refused: the question names what is missing', async ({ page }) => {
  const server = await gym(page);
  await fresh(page, 'phone', '/members');
  const form = await addMemberForm(page);
  await personSteps(form, { name: 'Dev Mehta', phone: '98290 22222' });
  await pickFirstPlan(form);
  await toCheck(form);
  refuse(server, 'INVALID', 'membership');
  await form.getByTestId('member-form-save').click();
  await expect(form).toContainText('Dev Mehta is saved, but the plan was not.', { timeout: 15_000 });
  await cross(form).click();
  await asks(form, 'Dev Mehta is saved. The plan is not. Close this form?');
  await shot(page, 'phone-plan-missing');
  await closeIt(form);
  expect(peopleNamed(server, 'Dev Mehta')).toHaveLength(1);
  expect(server.rows('membership')).toHaveLength(0);
});

test('R-1314 phone: no answer: a sale with nothing received and a new enquiry may still land; a refused sale asks as always', async ({ page }) => {
  const server = await gym(page);
  await addMember(page, { name: 'Rahul Jain', phone: '98765 43206' });
  await expect.poll(() => peopleNamed(server, 'Rahul Jain').length, { timeout: 15_000 }).toBe(1);
  await fresh(page, 'phone', `/members/${peopleNamed(server, 'Rahul Jain')[0].id}`);
  await see(page.getByRole('heading', { name: 'Rahul Jain', exact: true }), { timeout: 15_000 });

  // Refused: final, nothing waits.
  const sale = sheet(page, 'Sell membership');
  const sellButton = page.getByRole('button', { name: 'Sell membership' }).first();
  let end = refuse(server, 'INVALID', 'membership');
  await sellButton.click();
  await sellTo(sale, 'payment');
  await sale.getByLabel('Received now').fill('300');
  await sellSave(sale);
  await see(sale.getByRole('alert'), { timeout: 15_000 });
  await cross(sale).click();
  await asks(sale, LOST);
  await closeIt(sale);
  end();

  // No answer, nothing typed: the words may not say "lost", and the plan is there once after the next read.
  end = refuse(server, 'TRY_AGAIN', 'membership');
  await sellButton.click();
  await sellSave(sale);
  await see(sale.getByRole('alert'), { timeout: 20_000 });
  await cross(sale).click();
  await asks(sale, MAY_LAND);
  await shot(page, 'phone-may-still-land');
  await closeIt(sale);
  end();
  await expect.poll(() => server.rows('membership').length, { timeout: 40_000 }).toBe(1);

  await open(page, 'Enquiries');
  end = refuse(server, 'TRY_AGAIN', 'enquiry');
  await page.getByRole('button', { name: '+ Add enquiry' }).first().click();
  const ask = sheet(page, 'Add enquiry');
  await ask.getByLabel('Name').fill('Kiran Rao');
  await ask.getByLabel('Mobile number').fill('98290 44444');
  await ask.getByRole('button', { name: 'Save enquiry' }).click();
  await see(ask.getByRole('alert'), { timeout: 20_000 });
  await cross(ask).click();
  await asks(ask, MAY_LAND);
  await closeIt(ask);
  end();
  await expect.poll(() => server.rows('enquiry').length, { timeout: 40_000 }).toBe(1);
});
