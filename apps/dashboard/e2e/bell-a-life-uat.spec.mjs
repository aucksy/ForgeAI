// R-1007 G6 life events (No gaps v3): the bell in groups (Design A) on a phone, through what a desk phone lives through.
//   L1 turned sideways with the panel open, and back: the panel stays open, the same groups, the same number, nothing
//      wider than the screen;
//   L2 in the background for 2 minutes (another app, screen off) while a new job arrives: nothing is asked while
//      hidden; back on screen the bell asks at once and the number goes up by one;
//   L3 offline for 3 minutes: the bell keeps its last number, no error on screen; back online the next look (60 s)
//      brings the new job;
//   L4 left open 10 minutes: about one ask a minute (never a flood) and the open panel is not redrawn.
// The fake server answers by 0098/0156's rules (support.mjs installAlertInbox). Pictures: e2e/.results/uat/
// bell-a-life-*.png (CI uploads them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { expectFitsPhone, installAlertInbox, openApp, runClock, see, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const MIN = 60_000;

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/bell-a-life-${name}.png` });
}

// The bell is mounted twice (desktop bar and phone bar); the role query keeps only the one on screen.
const bellOf = (page) => page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications/ }));
const panelOf = (page) => page.getByRole('dialog', { name: 'Notifications' });
const bandHeadings = (page) =>
  panelOf(page).getByRole('heading', { level: 3 }).filter({ hasText: /^(Do now|Do today|For your info)/ });

async function setHidden(page, hidden) {
  await page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

/** A desk phone at 390 with one job in each group and one unread news line: the bell says 3. */
async function deskPhone(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  const box = installAlertInbox(server);
  box.on = true;
  await startOnlineGym(page);
  const t = await page.evaluate(() => Date.now());
  box.list.push(
    { id: 'pl1', kind: 'phone_link', line: 'Ravi typed his number at the check-in poster. Confirm it on Today.', route: '/', at: t - 5 * MIN, urgent: true },
    { id: 'pr1', kind: 'plan_request', line: 'Sunil asked to pause his plan for 10 days. Approve it on Today.', route: '/', at: t - 50 * MIN },
    { id: 'mj1', kind: 'member_joined', line: 'Priyanka joined your gym in the MettleUp app.', route: '/members', at: t - 90 * MIN },
  );
  const asks = { n: 0 };
  page.on('request', (r) => {
    if (r.url().includes('/rpc/owner_alert_list')) asks.n += 1;
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.reload();
  await expect(bellOf(page)).toHaveAttribute('aria-label', 'Notifications, 3 waiting for you', { timeout: 15_000 });
  return { server, box, asks, errors, t };
}

test('L1 turned sideways with the panel open, and back: same groups, same number, nothing wider than the screen', async ({ page }) => {
  const { errors } = await deskPhone(page);
  await bellOf(page).tap();
  await see(panelOf(page));
  await expect(bandHeadings(page)).toHaveText([/^Do now/, /^Do today/, /^For your info/]);
  await page.setViewportSize({ width: 844, height: 390 });
  await shot(page, '1-sideways-open');
  await see(panelOf(page));
  await expect(bandHeadings(page)).toHaveText([/^Do now/, /^Do today/, /^For your info/]);
  await expect(page.getByTestId('bell-verb')).toHaveCount(2);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, '2-turned-back-open');
  await see(panelOf(page));
  await expect(bandHeadings(page)).toHaveText([/^Do now/, /^Do today/, /^For your info/]);
  await expectFitsPhone(page, 'bell panel after turning back');
  // The news line was read when the panel opened: 2 jobs wait, whichever way the phone is held.
  await expect(bellOf(page)).toHaveAttribute('aria-label', 'Notifications, 2 waiting for you', { timeout: 15_000 });
  expect(errors).toEqual([]);
});

test('L2 two minutes in the background while a job arrives: no asks while hidden; back on screen the number goes up', async ({ page }) => {
  const { box, asks, errors, t } = await deskPhone(page);
  await setHidden(page, true);
  const hiddenFrom = asks.n;
  box.list.push({ id: 'so1', kind: 'shop_order', line: 'Kiran ordered a protein shake. See it in Orders.', route: '/orders', at: t + MIN, urgent: true });
  await runClock(page, 2 * MIN);
  expect(asks.n - hiddenFrom).toBe(0);
  await setHidden(page, false);
  await expect(bellOf(page)).toHaveAttribute('aria-label', 'Notifications, 4 waiting for you', { timeout: 15_000 });
  await shot(page, '3-back-from-background');
  await bellOf(page).tap();
  await see(page.locator('[data-band="now"] [data-alert-card="so1"]'));
  expect(errors).toEqual([]);
});

test('L3 offline for 3 minutes: the last number stays, no error; back online the new job arrives within a minute', async ({ page }) => {
  const { server, box, errors, t } = await deskPhone(page);
  server.offline.add('owner_alert_list');
  await runClock(page, 3 * MIN);
  await expect(bellOf(page)).toHaveAttribute('aria-label', 'Notifications, 3 waiting for you');
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
  await bellOf(page).tap();
  await see(panelOf(page));
  await expect(bandHeadings(page)).toHaveText([/^Do now/, /^Do today/, /^For your info/]);
  await shot(page, '4-offline-open');
  await bellOf(page).tap();
  await expect(panelOf(page)).toBeHidden();
  server.offline.delete('owner_alert_list');
  box.list.push({ id: 'so2', kind: 'shop_order', line: 'Kiran ordered a protein shake. See it in Orders.', route: '/orders', at: t + 4 * MIN, urgent: true });
  await runClock(page, 61_000);
  // 3 jobs now, plus the news line if its "read" could not reach the server while offline (4); never fewer.
  await expect(bellOf(page)).toHaveAttribute('aria-label', /Notifications, [34] waiting for you/, { timeout: 15_000 });
  await bellOf(page).tap();
  await see(page.locator('[data-band="now"] [data-alert-card="so2"]'));
  await shot(page, '5-back-online');
  expect(errors).toEqual([]);
});

test('L4 left open 10 minutes: about one ask a minute, and the open panel is never redrawn', async ({ page }) => {
  const { asks, errors } = await deskPhone(page);
  await bellOf(page).tap();
  await see(panelOf(page));
  // Mark the first card's element: a full redraw would replace it and lose the mark.
  await page.locator('[data-alert-card="pl1"]').evaluate((el) => {
    el.dataset.lifeMark = 'kept';
  });
  const from = asks.n;
  await runClock(page, 10 * MIN);
  const perTen = asks.n - from;
  expect(perTen).toBeGreaterThanOrEqual(8);
  expect(perTen).toBeLessThanOrEqual(14);
  await expect(page.locator('[data-alert-card="pl1"]')).toHaveAttribute('data-life-mark', 'kept');
  await expect(bandHeadings(page)).toHaveText([/^Do now/, /^Do today/, /^For your info/]);
  await shot(page, '6-open-ten-minutes');
  expect(errors).toEqual([]);
});
