// R-1003 (12 Dec 2026): "Fees due today" leaves the bell number once seen; "PIN changed" still counts until dealt with.
// The fake server answers by 0098's rules (support.mjs installAlertInbox). BEFORE pictures swap in 0098's news list
// (fee_due a job); AFTER pictures use 0156's (fee_due news). Pictures go to e2e/.results/uat (CI:
// "dashboard-uat-pictures"), named r1003-*. Owner on a 390 px phone, then the desk at 360.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { installAlertInbox, openApp, see, startOnlineGym, openTodayRow } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const MIN = 60_000;
const BEFORE_0156 = ['paid_online', 'report_sent', 'member_joined', 'ai_credits_low', 'ai_members_limit', 'test_alert'];

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r1003-${name}.png` });
}

const bellOf = (page) => page.getByRole('button', { name: /^Notifications/ });
const panelOf = (page) => page.getByRole('dialog', { name: 'Notifications' });

/** Opens the bell (which reads what it shows), takes a picture, closes it. */
async function openAndClose(page, name) {
  const bell = bellOf(page);
  await bell.tap();
  await see(panelOf(page));
  await shot(page, name);
  await bell.tap();
  await expect(panelOf(page)).toBeHidden();
}

test('R-1003 pictures: fees due leaves the bell number once seen; PIN changed still counts', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  const box = installAlertInbox(server);
  box.on = true;
  const after = [...box.info];
  await startOnlineGym(page);
  const t = await page.evaluate(() => Date.now());
  const items = () => [
    { id: 'fd1', kind: 'fee_due', line: '3 members have a fee due today.', route: '/money/dues', at: t - 30 * MIN, urgent: true },
    { id: 'pr1', kind: 'pin_reset', line: 'Desk Sunita’s staff PIN was reset with a WhatsApp code. Was it her?', route: '/staff', at: t - 45 * MIN, urgent: true },
  ];
  const bell = bellOf(page);

  // BEFORE (0098's list): both count; after the owner has seen them, both still count.
  box.info = BEFORE_0156;
  box.list.push(...items());
  await page.reload();
  await expect(bell).toHaveAttribute('aria-label', 'Notifications, 2 waiting for you', { timeout: 15_000 });
  await shot(page, '01-before-phone-bell-2');
  await openAndClose(page, '02-before-phone-open');
  await expect(bell).toHaveAttribute('aria-label', 'Notifications, 2 waiting for you', { timeout: 15_000 });
  await shot(page, '03-before-phone-seen-still-2');

  // AFTER (0156's list): the same two, unseen again: both count; once seen, only "PIN changed" still counts.
  box.info = after;
  box.list.length = 0;
  box.marks.clear();
  box.list.push(...items());
  await page.reload();
  await expect(bell).toHaveAttribute('aria-label', 'Notifications, 2 waiting for you', { timeout: 15_000 });
  await shot(page, '04-after-phone-bell-2');
  await openAndClose(page, '05-after-phone-open');
  await expect(bell).toHaveAttribute('aria-label', 'Notifications, 1 waiting for you', { timeout: 15_000 });
  await shot(page, '06-after-phone-seen-1');
  // Still in the list, nothing marked done: fees due stays there as seen news.
  await bell.tap();
  await see(panelOf(page));
  expect(box.list.filter((a) => a.handledAt).map((a) => a.id)).toEqual([]);
  // G5 feel review: the panel shows WHICH card is the "1". R-1007: the PIN card sits under Do now (the groups replaced
  // R-1003's "Waiting for you" tag).
  await expect(page.locator('[data-waiting-tag]')).toHaveCount(0);
  await expect(page.locator('[data-band="now"] [data-alert-card="pr1"]')).toHaveCount(1);
  await shot(page, '07-after-phone-open-again');
  await bell.tap();
  await expect(panelOf(page)).toBeHidden();

  // A narrow phone (360): the same end state fits.
  await page.setViewportSize({ width: 360, height: 780 });
  await expect(bell).toHaveAttribute('aria-label', 'Notifications, 1 waiting for you', { timeout: 15_000 });
  await shot(page, '08-after-phone360-seen-1');
});

// R-1224 (F552, supabase 0179): MettleUp opened the gym's records in an emergency. The owner's bell names it under Do now;
// "See why" opens Help and feedback; from then on it is in History as Seen, also after a reload. Today's card names MettleUp in its title while it lists it.
// Pictures r1224-*.
test('R-1224 pictures: "MettleUp opened the records" in the bell, then Seen in History', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const server = await openApp(page);
  const box = installAlertInbox(server);
  box.on = true;
  await startOnlineGym(page);
  const t = await page.evaluate(() => Date.now());
  const line = 'MettleUp opened the records of Iron Box for 30 minutes in an emergency, only to read them. See why under MettleUp access.';
  box.list.push(
    { id: 'so1', kind: 'support_open', line, route: '/feedback', at: t - 2 * MIN, urgent: true },
    { id: 'pr1', kind: 'pin_reset', line: 'Desk Sunita’s staff PIN was reset with a WhatsApp code. Was it her?', route: '/staff', at: t - 45 * MIN, urgent: true },
  );
  await page.reload();
  const bell = bellOf(page);
  await expect(bell).toHaveAttribute('aria-label', 'Notifications, 2 waiting for you', { timeout: 15_000 });
  await openTodayRow(page, 'latest');
  await expect(page.getByTestId('today-fold-latest-button')).toContainText('Latest from your members and MettleUp');
  await expect(page.getByRole('main').getByTestId('latest-alerts')).toContainText(line);
  await bell.tap();
  await see(panelOf(page));
  const card = page.locator('[data-band="now"] [data-alert-card="so1"]');
  await expect(card).toContainText(line);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r1224-01-bell-records-opened.png` });

  await card.getByTestId('bell-verb').tap();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#/feedback');
  await see(page.getByRole('heading', { name: 'MettleUp access' }));
  await expect(bell).toHaveAttribute('aria-label', 'Notifications, 1 waiting for you', { timeout: 15_000 });

  // After a reload the server's own answer decides: still in History, still Seen, still out of the number.
  await page.reload();
  await expect(bell).toHaveAttribute('aria-label', 'Notifications, 1 waiting for you', { timeout: 15_000 });
  await bell.tap();
  await see(panelOf(page));
  await expect(page.locator('[data-alert-card="so1"]')).toHaveCount(0);
  await panelOf(page).getByRole('button', { name: /^History/ }).tap();
  const past = page.locator('[data-history-card="so1"]');
  await expect(past.locator('[data-history-tag]')).toHaveText('Seen');
  await expect(past.locator('[data-history-time]')).toHaveText(/^Seen (just now|\d+ min ago)$/);
  await expect(past.locator('[data-history-line]')).toHaveText(line);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r1224-02-history-seen.png` });
});
