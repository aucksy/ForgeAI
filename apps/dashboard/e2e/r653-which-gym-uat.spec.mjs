// R-653 (A-02, supabase 0121): a mobile number and PIN on the logins of two gym businesses no longer opens the one
// "seen last". The panel asks "Which gym?" and opens only the picked one (staff_sign_in_gym). Fake numbers only.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { OWNER, expectFitsPhone, open, openApp, sheet, startOnlineGym, typeSignIn } from './support.mjs';

// The kept UAT pictures (ci.yml uploads e2e/.results/uat as dashboard-uat-pictures).
const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const OWNER_TEN = '9829012345';
const TWO_GYMS = [
  { gymId: 'gym-a', gymName: OWNER.gym, role: 'owner', madeAt: '2026-10-01T04:30:00Z' },
  { gymId: 'gym-b', gymName: 'Body Shop Gym', role: 'staff', madeAt: '2026-03-01T04:30:00Z' },
];

async function signOutHere(page) {
  await open(page, 'Staff & sign-in');
  await page.getByRole('button', { name: 'Sign out of this device' }).tap();
  await sheet(page, 'Sign out of this device?').getByRole('button', { name: 'Sign out' }).tap();
  await expect(page.getByText('You are signed out of this device.')).toBeVisible();
}

test('R-653 Which gym?: a number on two gyms picks one, and only that one opens', async ({ page }) => {
  const server = await openApp(page);
  server.pinServer = true;
  await startOnlineGym(page);
  await signOutHere(page);
  server.pickGyms.set(OWNER_TEN, TWO_GYMS);

  // The right PIN: the list, not a gym.
  await typeSignIn(page, OWNER.phone, OWNER.pin);
  await expect(page.getByRole('heading', { name: 'Which gym?' })).toBeVisible();
  await expect(page.getByText('Your mobile number is added to more than one gym. Pick the gym you want to open now.')).toBeVisible();
  await expect(page.getByRole('button', { name: `${OWNER.gym} · Owner` })).toBeVisible();
  await expect(page.getByText('Your new PIN is saved.')).toHaveCount(0);
  await expectFitsPhone(page, 'on Which gym?');
  await page.screenshot({ path: `${DIR}/r653-which-gym.png`, fullPage: true });
  expect(server.calls.filter((c) => c === 'staff_sign_in_gym')).toHaveLength(0);

  // Back: the sign-in form again, nothing opened.
  await page.getByRole('button', { name: 'Back to sign in', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Which gym?' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toHaveCount(0);

  // Pick the other gym: only that one is asked for.
  await typeSignIn(page, OWNER.phone, OWNER.pin);
  await page.getByRole('button', { name: 'Body Shop Gym · Staff' }).tap();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15_000 });
  expect(server.picked).toEqual(['gym-b']);
});

// Code review 29 Nov: the new PIN is saved for one gym, and the same PIN also opens another gym. Signing in then asks
// "Which gym?" for SIGNING IN; before the fix the Forgot PIN list showed ("gets this new PIN") and every tap re-sent
// the used WhatsApp check, so the person was stuck.
test('R-653 Forgot PIN: after the new PIN is saved, "Which gym?" is for signing in', async ({ page }) => {
  // WhatsApp is off while the gym is made ("Set up a new gym" would ask for the check first), then on.
  const wa = { on: false };
  await page.route('**/api/phone-code/**', async (route) => {
    const url = new URL(route.request().url());
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname.endsWith('/phone-code/status')) return json(wa.on ? { available: true, mode: 'inbound' } : { available: false });
    if (url.pathname.endsWith('/inbound/start')) {
      const now = await page.evaluate(() => Date.now());
      return json({ ok: true, id: '0b8c1c1e-1111-4222-8333-000000000001', code: '482913', waNumber: '919000099999', waText: 'MettleUp code 482913', expiresAt: now + 10 * 60_000 });
    }
    if (url.pathname.endsWith('/inbound/status')) {
      return json({ ok: true, state: 'verified', proof: `v1.pin.${OWNER_TEN}.1793000000.${'a'.repeat(32)}.${'f'.repeat(64)}`, expiresAt: 1793000000000 });
    }
    return route.fulfill({ status: 404, body: '{}' });
  });
  await page.context().route('https://wa.me/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp</p>' }));
  const server = await openApp(page);
  server.pinServer = true;
  await startOnlineGym(page);
  wa.on = true;
  await signOutHere(page);
  // The reset matches one gym (no list); the new PIN is then also the PIN of a login at another gym.
  const resets = [];
  await page.route('**/rest/v1/rpc/staff_reset_pin_with_proof', async (route) => {
    resets.push(route.request().postDataJSON() ?? {});
    Object.assign(server.people.get(OWNER_TEN), { pin: '314159', pinTries: 0, pinLocked: false });
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, people: 1 }) });
  });
  server.pickGyms.set(OWNER_TEN, TWO_GYMS);

  await page.getByRole('button', { name: 'Forgot your PIN?', exact: true }).tap();
  const forgot = page.getByRole('form', { name: 'Forgot your PIN?' });
  await forgot.getByLabel('Your mobile number').fill(OWNER.phone);
  const popup = page.waitForEvent('popup');
  await forgot.getByRole('button', { name: 'Verify with WhatsApp' }).tap();
  await (await popup).close();
  await expect(forgot.getByRole('status')).toContainText('Number verified', { timeout: 10_000 });
  await forgot.getByLabel('Choose a new 6-digit PIN').fill('314159');
  await forgot.getByLabel('Type the PIN again').fill('314159');
  await forgot.getByRole('button', { name: 'Save new PIN' }).tap();

  await expect(page.getByRole('heading', { name: 'Which gym?' })).toBeVisible();
  await expect(page.getByText('Pick the gym you want to open now.', { exact: false })).toBeVisible();
  await expect(page.getByText('Your new PIN is saved.', { exact: true })).toBeVisible();
  await expect(page.getByText('gets this new PIN', { exact: false })).toHaveCount(0);
  await page.screenshot({ path: `${DIR}/r653-forgot-pin-then-which-gym.png`, fullPage: true });
  await page.getByRole('button', { name: 'Body Shop Gym · Staff' }).tap();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15_000 });
  expect(resets).toHaveLength(1);
  expect(server.calls).not.toContain('staff_reset_pin_with_proof_gym');
  expect(server.picked).toEqual(['gym-b']);
});

// 0123 (Q1 = A): Forgot PIN on a login nobody used for 90+ days. The WhatsApp check alone does not set the PIN; the
// panel says the PIN was not saved and who can help, and the check is not used up.
test('R-653 Forgot PIN: a login unused for 90 days is not reset by WhatsApp alone', async ({ page }) => {
  const wa = { on: false };
  await page.route('**/api/phone-code/**', async (route) => {
    const url = new URL(route.request().url());
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname.endsWith('/phone-code/status')) return json(wa.on ? { available: true, mode: 'inbound' } : { available: false });
    if (url.pathname.endsWith('/inbound/start')) {
      const now = await page.evaluate(() => Date.now());
      return json({ ok: true, id: '0b8c1c1e-1111-4222-8333-000000000002', code: '482914', waNumber: '919000099999', waText: 'MettleUp code 482914', expiresAt: now + 10 * 60_000 });
    }
    if (url.pathname.endsWith('/inbound/status')) {
      return json({ ok: true, state: 'verified', proof: `v1.pin.${OWNER_TEN}.1793000000.${'b'.repeat(32)}.${'f'.repeat(64)}`, expiresAt: 1793000000000 });
    }
    return route.fulfill({ status: 404, body: '{}' });
  });
  await page.context().route('https://wa.me/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp</p>' }));
  const server = await openApp(page);
  server.pinServer = true;
  await startOnlineGym(page);
  wa.on = true;
  await signOutHere(page);
  const resets = [];
  await page.route('**/rest/v1/rpc/staff_reset_pin_with_proof', async (route) => {
    resets.push(route.request().postDataJSON() ?? {});
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ error: 'IDLE_LOGIN' }) });
  });

  await page.getByRole('button', { name: 'Forgot your PIN?', exact: true }).tap();
  const forgot = page.getByRole('form', { name: 'Forgot your PIN?' });
  await forgot.getByLabel('Your mobile number').fill(OWNER.phone);
  const popup = page.waitForEvent('popup');
  await forgot.getByRole('button', { name: 'Verify with WhatsApp' }).tap();
  await (await popup).close();
  await expect(forgot.getByRole('status')).toContainText('Number verified', { timeout: 10_000 });
  await forgot.getByLabel('Choose a new 6-digit PIN').fill('161803');
  await forgot.getByLabel('Type the PIN again').fill('161803');
  await forgot.getByRole('button', { name: 'Save new PIN' }).tap();

  await expect(page.getByText('Your new PIN was not saved.', { exact: false })).toBeVisible();
  await expect(page.getByText('Staff: ask your gym owner to make you a sign-in code in “Staff & sign-in”.', { exact: false })).toBeVisible();
  await expect(page.getByText('Owner: email contact@mettleup.fit with your gym name and this number.', { exact: false })).toBeVisible();
  // Only the reason and the way back: no PIN boxes, no Save, no "Number checked" to retry with.
  await expect(page.getByRole('button', { name: 'Save new PIN' })).toHaveCount(0);
  await expect(page.getByText('Number verified', { exact: false })).toHaveCount(0);
  await expect(page.getByLabel('Choose a new 6-digit PIN')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Back to sign in', exact: true })).toBeVisible();
  // R-1194: no "call me" here. HQ calls the saved number, and this number can belong to another person after 90 days.
  await expect(page.getByText('Ask MettleUp to call me')).toHaveCount(0);
  // Nothing opened, and the old PIN still works.
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toHaveCount(0);
  expect(resets).toHaveLength(1);
  expect(server.people.get(OWNER_TEN).pin).toBe(OWNER.pin);
  await expectFitsPhone(page, 'on Forgot your PIN with an unused login');
  await page.screenshot({ path: `${DIR}/r653-forgot-pin-idle-login.png`, fullPage: true });
});
