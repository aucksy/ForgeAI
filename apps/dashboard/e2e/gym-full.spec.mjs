// The gym's space on MettleUp is full (shop/gymFull.ts): what the desk did with no internet waits on this device with one
// line, money of that member is not taken a second time, and Refresh sends everything, each thing once, when there is space.
// Pictures go to e2e/.results/uat/gym-full-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { Refusal, addMember, addPlan, expectFitsPhone, open, openApp, openMember, sell, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const TWO_WAIT =
  '2 things are not sent yet, because your gym’s space on MettleUp is full. They are kept on this device and go by themselves when there is space. Do not clear this browser. Write to contact@mettleup.fit and we will add space.';
const NOT_SAVED = 'This was not saved, because your gym’s space on MettleUp is full. Everything saved before is safe. Write to contact@mettleup.fit and we will add space.';
const PAID_BEFORE =
  'An earlier payment of this member is kept on this device and goes by itself when there is space. Do not take it again. Write to contact@mettleup.fit and we will add space.';

async function shot(page, name) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/gym-full-${name}.png`, fullPage: true, animations: 'disabled' });
}

/** The service worker has kept the panel's page, this device has its copy and its receipt series. */
async function readyForOffline(page, server, { series = true } = {}) {
  await expect
    .poll(
      () =>
        page.evaluate(async (withSeries) => {
          await navigator.serviceWorker.ready;
          const shell = await (await caches.open('forgeai-panel-v1')).match('/');
          const count = (name, store) =>
            new Promise((resolve) => {
              const req = indexedDB.open(name, 1);
              req.onupgradeneeded = () => req.result.createObjectStore(store);
              req.onsuccess = () => {
                const t = req.result.transaction(store, 'readonly').objectStore(store).count();
                t.onsuccess = () => resolve(t.result);
                t.onerror = () => resolve(0);
              };
              req.onerror = () => resolve(0);
            });
          return Boolean(shell) && (await count('forgeai-offline', 'gyms')) > 0 && (!withSeries || (await count('forgeai-outbox', 'gyms')) > 0);
        }, series),
      { timeout: 20_000 },
    )
    .toBe(true);
  // The device's receipt series (D1) was given while online, when a money sheet first opened.
  if (series) await expect.poll(() => server.records.has('enquiry:deskseries-1'), { timeout: 20_000 }).toBe(true);
}

/** The real server's answer when a gym has no space left: every save of its records is refused, whole. */
function space(server) {
  const state = { full: false };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'crm_push' && state.full) throw new Refusal('GYM_FULL TOO_MANY PLAN_BASIC');
    return base(fn, args);
  };
  return state;
}

test('the space is full: one line, no second payment, and Refresh sends all of it once', async ({ page }) => {
  const server = await openApp(page);
  const room = space(server);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', joining: '0', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await sell(page, { received: '500' });
  await readyForOffline(page, server);

  await page.context().setOffline(true);
  server.disconnect();
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: 'Offline: ' })).toBeVisible({ timeout: 15_000 }); // in-view: the bar at the top
  await openMember(page, 'Asha Verma');
  await page.getByRole('button', { name: 'Collect payment' }).tap();
  const c = sheet(page, 'Collect payment');
  await c.getByLabel('Amount received').fill('600');
  await c.getByRole('button', { name: 'Save payment' }).tap();
  await expect(c).toBeHidden({ timeout: 15_000 });
  await addMember(page, { name: 'Ravi Kumar', phone: '98290 22222' });

  // The internet is back, and the gym has no space left.
  room.full = true;
  await page.context().setOffline(false);
  server.reconnect();
  const line = page.getByTestId('no-space-line');
  await expect(line).toHaveText(TWO_WAIT, { timeout: 25_000 });
  await expect(line).toHaveCount(1);
  await expect(page.getByText('Internet is back.', { exact: false })).toHaveCount(0);
  await expectFitsPhone(page, 'with the line about space');
  await open(page, 'Today');
  await shot(page, '01-line-on-today');

  // The same member online: the desk is told about the payment that waits.
  await openMember(page, 'Asha Verma');
  await page.getByRole('button', { name: 'Collect payment' }).tap();
  await c.getByLabel('Amount received').fill('400');
  await c.getByRole('button', { name: 'Save payment' }).tap();
  await expect(c).toContainText(PAID_BEFORE, { timeout: 15_000 });
  await shot(page, '02-no-second-payment');
  // R-1314: the amount is typed and not saved, so the form asks first.
  await page.keyboard.press('Escape');
  await c.getByTestId('form-close-yes').tap();
  await expect(c).toBeHidden();

  // A new plan online: not saved, with the reason.
  await expect(addPlan(page, { name: 'Yearly', price: '9000', joining: '0', months: '12' })).rejects.toThrow();
  await expect(page.getByRole('dialog')).toContainText(NOT_SAVED);
  await shot(page, '03-new-plan-not-saved');
  await page.keyboard.press('Escape');

  // HQ added space; the owner taps Refresh.
  room.full = false;
  await page.getByTestId('panel-refresh').getByRole('button').first().tap();
  await expect(line).toHaveCount(0, { timeout: 10_000 });
  const pays = server.rows('payment').map((p) => p.amountP).sort((a, b) => a - b);
  expect(pays).toEqual([50_000, 60_000]);
  expect(server.rows('member').filter((m) => m.fullName === 'Ravi Kumar')).toHaveLength(1);
  await open(page, 'Today');
  await shot(page, '04-all-sent');
});
