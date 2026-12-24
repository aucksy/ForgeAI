// R-653 G6 life events (No gaps v3) on the three new moments: "Which gym?" at sign-in, Forgot PIN on a login nobody
// used for 90 days (0123), and "Change number" (0122). The panel is a phone (the config's 390 px, touch). Each moment:
//   turn the phone sideways and back; leave the app and come back (the browser's visibilitychange: also what screen
//   off and on does); the network drops at the moment of the tap; the page reloads (a phone browser does this to save
//   memory); left open 10 minutes (the page's clock). "Which gym?" also gets a long list (8 gyms).
// What must hold: the screen stays where it was, nothing opens or saves by itself, a dropped network shows an error
// and the next tap works, and a reload never keeps a PIN or a half-done change. Fake numbers only.
// Pictures in e2e/.results/uat/r653-life-*.png (CI uploads them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { OWNER, expectFitsPhone, open, openApp, sheet, startOnlineGym, toast, typeSignIn, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const OWNER_TEN = '9829012345';
const SURESH = '9829011111';
const TWO_GYMS = [
  { gymId: 'gym-a', gymName: OWNER.gym, role: 'owner', madeAt: '2026-10-01T04:30:00Z' },
  { gymId: 'gym-b', gymName: 'Body Shop Gym', role: 'staff', madeAt: '2026-03-01T04:30:00Z' },
];

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r653-life-${name}.png`, fullPage: true });
}

async function turnAndBack(page, where) {
  const phone = page.viewportSize();
  await page.setViewportSize({ width: phone.height, height: phone.width });
  await page.waitForTimeout(200);
  await page.setViewportSize(phone);
  await expectFitsPhone(page, `after turning the phone ${where}`);
}

async function leaveAndComeBack(page) {
  await page.evaluate(() => {
    const set = (hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event(hidden ? 'blur' : 'focus'));
    };
    set(true);
    set(false);
  });
}

/** The next call of one server function fails as if the network dropped; later calls work. */
async function dropOnce(page, fn) {
  let dropped = false;
  await page.route(`**/rest/v1/rpc/${fn}`, async (route) => {
    if (dropped) return route.fallback();
    dropped = true;
    return route.abort('internetdisconnected');
  });
}

async function signOutHere(page) {
  await open(page, 'Staff & sign-in');
  await page.getByRole('button', { name: 'Sign out of this device' }).tap();
  await sheet(page, 'Sign out of this device?').getByRole('button', { name: 'Sign out' }).tap();
  await expect(page.getByText('You are signed out of this device.')).toBeVisible();
}

/** After a reload: the sign-in form (from the welcome page, if the panel opens there). */
async function toSignInForm(page) {
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Sign in' }) });
  const any = page.getByRole('button', { name: 'Sign in', exact: true }).first();
  await expect(any).toBeVisible({ timeout: 15_000 });
  if (!(await form.isVisible())) await any.tap();
  await expect(form.getByLabel('Your mobile number')).toBeVisible();
}

const today = (page) => page.getByRole('heading', { name: 'Today', exact: true });
const whichGym = (page) => page.getByRole('heading', { name: 'Which gym?' });

test('R-653 life: "Which gym?" survives turning, leaving, a dropped network, 10 minutes and a reload', async ({ page }) => {
  const server = await openApp(page);
  server.pinServer = true;
  await startOnlineGym(page);
  await signOutHere(page);
  server.pickGyms.set(OWNER_TEN, TWO_GYMS);
  await typeSignIn(page, OWNER.phone, OWNER.pin);
  await expect(whichGym(page)).toBeVisible();

  // Turn and back, leave and back: the same list, nothing opened.
  await turnAndBack(page, 'on Which gym?');
  await leaveAndComeBack(page);
  await expect(whichGym(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Body Shop Gym · Staff' })).toBeVisible();
  await expect(today(page)).toHaveCount(0);

  // Left open 10 minutes: still the list, nothing opened by itself.
  await wait(page, '10:00');
  await expect(whichGym(page)).toBeVisible();
  await expect(today(page)).toHaveCount(0);
  expect(server.picked).toEqual([]);

  // The network drops on the tap: an error, still the list; the next tap opens the picked gym.
  await dropOnce(page, 'staff_sign_in_gym');
  await page.getByRole('button', { name: 'Body Shop Gym · Staff' }).tap();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(whichGym(page)).toBeVisible();
  await expect(today(page)).toHaveCount(0);
  await shot(page, 'which-gym-offline');
  await page.getByRole('button', { name: 'Body Shop Gym · Staff' }).tap();
  await expect(today(page)).toBeVisible({ timeout: 15_000 });
  expect(server.picked).toEqual(['gym-b']);

  // A reload on the list: back to sign-in, the PIN is not kept, nothing opened.
  await signOutHere(page);
  await typeSignIn(page, OWNER.phone, OWNER.pin);
  await expect(whichGym(page)).toBeVisible();
  await page.reload();
  await toSignInForm(page);
  await expect(page.getByLabel('PIN (6 digits)')).toHaveValue('');
  await expect(whichGym(page)).toHaveCount(0);
  await expect(today(page)).toHaveCount(0);
  expect(server.picked).toEqual(['gym-b']);
});

test('R-653 life: a long "Which gym?" list (8 gyms) fits the phone and the last gym can be picked', async ({ page }) => {
  const server = await openApp(page);
  server.pinServer = true;
  await startOnlineGym(page);
  await signOutHere(page);
  const many = [TWO_GYMS[0], ...Array.from({ length: 7 }, (_, i) => ({
    gymId: `gym-${i}`, gymName: `Fitness Point Branch Number ${i + 1} Vaishali Nagar`, role: 'staff', madeAt: `2026-0${i + 1}-01T04:30:00Z`,
  }))];
  server.pickGyms.set(OWNER_TEN, many);
  await typeSignIn(page, OWNER.phone, OWNER.pin);
  await expect(whichGym(page)).toBeVisible();
  await expect(page.getByRole('group', { name: 'Which gym?' }).getByRole('button')).toHaveCount(9);
  await expectFitsPhone(page, 'on a long Which gym? list');
  await shot(page, 'which-gym-long');
  const last = page.getByRole('button', { name: /Branch Number 7/ });
  await last.scrollIntoViewIfNeeded();
  await last.tap();
  await expect(today(page)).toBeVisible({ timeout: 15_000 });
  expect(server.picked).toEqual(['gym-6']);
});

test('R-653 life: Forgot PIN on an unused login stays refused through turning, leaving, 10 minutes and a reload', async ({ page }) => {
  const wa = { on: false };
  await page.route('**/api/phone-code/**', async (route) => {
    const url = new URL(route.request().url());
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname.endsWith('/phone-code/status')) return json(wa.on ? { available: true, mode: 'inbound' } : { available: false });
    if (url.pathname.endsWith('/inbound/start')) {
      const now = await page.evaluate(() => Date.now());
      return json({ ok: true, id: '0b8c1c1e-1111-4222-8333-000000000003', code: '482915', waNumber: '919000099999', waText: 'MettleUp code 482915', expiresAt: now + 10 * 60_000 });
    }
    if (url.pathname.endsWith('/inbound/status')) {
      return json({ ok: true, state: 'verified', proof: `v1.pin.${OWNER_TEN}.1793000000.${'c'.repeat(32)}.${'f'.repeat(64)}`, expiresAt: 1793000000000 });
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
  await page.route('**/rest/v1/rpc/staff_ask_new_pin', async (route) => {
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
  const refused = page.getByText('Your new PIN was not saved.', { exact: false });
  await expect(refused).toBeVisible();

  await turnAndBack(page, 'on the unused-login message');
  await leaveAndComeBack(page);
  await wait(page, '10:00');
  await expect(refused).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save new PIN' })).toHaveCount(0);
  await expect(page.getByLabel('Choose a new 6-digit PIN')).toHaveCount(0);
  await shot(page, 'forgot-pin-idle');

  // A reload: back to the start, nothing saved, the old PIN still the PIN.
  await page.reload();
  await toSignInForm(page);
  await expect(refused).toHaveCount(0);
  await expect(today(page)).toHaveCount(0);
  expect(resets).toHaveLength(1);
  expect(server.people.get(OWNER_TEN).pin).toBe(OWNER.pin);

  // "Back to sign in" on the message goes back to the sign-in form.
  await page.getByRole('button', { name: 'Forgot your PIN?', exact: true }).tap();
  await forgot.getByLabel('Your mobile number').fill(OWNER.phone);
  const popup2 = page.waitForEvent('popup');
  await forgot.getByRole('button', { name: 'Verify with WhatsApp' }).tap();
  await (await popup2).close();
  await expect(forgot.getByRole('status')).toContainText('Number verified', { timeout: 10_000 });
  await forgot.getByLabel('Choose a new 6-digit PIN').fill('161803');
  await forgot.getByLabel('Type the PIN again').fill('161803');
  await forgot.getByRole('button', { name: 'Save new PIN' }).tap();
  await expect(refused).toBeVisible();
  await page.getByRole('button', { name: 'Back to sign in', exact: true }).tap();
  await expect(refused).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Forgot your PIN?', exact: true })).toBeVisible();
});

test('R-653 life: "Change number" keeps the confirm step through turning and leaving; a dropped save changes nothing', async ({ page }) => {
  const server = await openApp(page);
  server.pinServer = true;
  await startOnlineGym(page);
  server.addPerson({ name: 'Suresh', phone: SURESH, role: 'staff', code: null });
  await open(page, 'Staff & sign-in');
  await expect(page.getByText('Suresh', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Change number', exact: true }).first().tap();
  const box = sheet(page, 'Change Suresh’s number');
  await box.getByLabel('New mobile number').fill('9829033333');
  await box.getByRole('button', { name: 'Next', exact: true }).tap();
  const sure = sheet(page, 'Is this Suresh’s new number?');
  await expect(sure.getByText('+91 98290 33333')).toBeVisible();

  await turnAndBack(page, 'on Is this Suresh’s new number?');
  await leaveAndComeBack(page);
  await expect(sure.getByText('+91 98290 33333')).toBeVisible();
  expect(server.phoneChanges).toEqual([]);

  // The network drops on "Yes, save it": an error in the box, nothing changed; the next tap saves.
  await dropOnce(page, 'owner_change_person_phone');
  await sure.getByRole('button', { name: 'Yes, save it', exact: true }).tap();
  await expect(sure.getByRole('alert')).toBeVisible();
  await expect(sure.getByText('+91 98290 33333')).toBeVisible();
  expect(server.phoneChanges).toEqual([]);
  await shot(page, 'change-number-offline');
  await sure.getByRole('button', { name: 'Yes, save it', exact: true }).tap();
  await expect(toast(page)).toContainText('Suresh’s number is changed. Suresh is now signed out. Tap “Make sign-in code” to let them in again.');
  expect(server.phoneChanges).toEqual([{ staffId: `s-staff-${SURESH}`, phone: '9829033333' }]);

  // A reload half way (typed, not saved): nothing kept, nothing changed.
  await page.getByRole('button', { name: 'Change number', exact: true }).first().tap();
  await sheet(page, 'Change Suresh’s number').getByLabel('New mobile number').fill('9829077777');
  await page.reload();
  await expect(page.getByText('Suresh', { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('+91 98290 77777')).toHaveCount(0);
  expect(server.phoneChanges).toHaveLength(1);
});
