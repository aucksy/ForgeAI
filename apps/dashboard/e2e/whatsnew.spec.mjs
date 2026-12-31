// R-148 (28 Oct 2026): "What's new" in the admin app. R-245 (31 Oct 2026): not on Today any more ("I do
// not want what's new ... right on the landing page"); it is the first part of the bell, and More /
// the sidebar -> What's new keeps every update.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { ADMIN_NEWS, newsDay } from '../src/crm/logic/whatsNew.ts';
import { expectFitsPhone, freshGym, open } from './support.mjs';

const CARD = "What's new in the admin app";

test('J148 What is new: never a card on Today, every update on the What is new page', async ({ page }) => {
  await freshGym(page);
  await page.evaluate(() => localStorage.setItem('forgeai.adminNews.seen.v1', '2026-10-01'));
  await page.reload();
  await open(page, 'Today');
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  // R-245: an update shows on the bell, not as a card on Today. R-1393: a dot, never a number.
  await expect(page.getByRole('button', { name: 'Notifications, news from MettleUp', exact: true })).toBeVisible();
  await expect(page.locator('[data-bell-news-dot]')).toHaveCount(1);
  await expect(page.getByRole('region', { name: CARD })).toHaveCount(0);

  // Every update, newest first, from More.
  await open(page, "What's new");
  await expect(page.getByRole('heading', { name: "What's new", level: 1 })).toBeVisible();
  await expect(page.getByText('28 Oct 2026', { exact: true })).toBeVisible();
  await expect(page.getByText('24 Oct 2026', { exact: true })).toBeVisible();
  // R-555: two updates now open Gym timings (31 Oct's new page, 14 Nov's new setup step); tap the 31 Oct one.
  await page.getByRole('listitem').filter({ hasText: 'New "Gym timings" page' }).getByRole('button', { name: 'Open Gym timings ›' }).tap();
  await expect(page).toHaveURL(/#\/settings\/timings$/);

  // R-239: not under Settings any more.
  await open(page, 'Settings');
  await expect(page.getByRole('button', { name: 'See all updates ›' })).toHaveCount(0);
});

// R-239 (31 Oct 2026): the bell, top right. R-245: a short summary of the newest update, tinted and tagged New, with
// "See what's new" to the full page. R-1393 (28 Dec 2026): it is behind one closed line with a dot (folded-news.spec.mjs).
test('J149 Notifications bell: a dot for a new update, the What is new line opens its short summary and marks it seen', async ({ page }) => {
  await freshGym(page);
  await open(page, 'Today');
  // A first visit: nothing new.
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();

  await page.evaluate(() => localStorage.setItem('forgeai.adminNews.seen.v1', '2026-10-01'));
  await page.reload();
  const bell = page.getByRole('button', { name: 'Notifications, news from MettleUp', exact: true });
  await expect(bell).toBeVisible();
  await bell.tap();
  const list = page.getByRole('dialog', { name: 'Notifications' });
  // The newest update comes from the list itself, so a new entry never needs a change here.
  const newest = ADMIN_NEWS[0];
  await expect(list).toContainText(`Version ${newsDay(newest.id)}`);
  const news = list.getByRole('region', { name: CARD });
  await expect(news).not.toContainText('Update of');
  await list.getByTestId('bell-news-fold').tap();
  await expect(news).toContainText(`Update of ${newsDay(newest.id)}`);
  await expect(news).toContainText(newest.lines[0].text);
  await expect(news).toContainText(/\d+ updates since you last looked/);
  await expect(news.getByText('New', { exact: true })).toBeVisible();
  await expectFitsPhone(page, 'with the notifications list open');
  await news.getByRole('button', { name: "See what's new ›" }).tap();
  await expect(page).toHaveURL(/#\/news$/);
  await expect(page.getByRole('heading', { name: "What's new", level: 1 })).toBeVisible();
  // Opening it marked them seen.
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Notifications', exact: true }).tap();
  await expect(page.getByRole('dialog', { name: 'Notifications' }).getByText('New', { exact: true })).toHaveCount(0);
});

// R-243 (31 Oct 2026): messages from MettleUp HQ are in the bell and count in its number.
test('J150 HQ messages: a new one counts in the bell, shows under From MettleUp with its button, then is seen', async ({ page }) => {
  let messages = [{ id: 1, at: '2026-10-16T05:00:00Z', title: 'Welcome to MettleUp', body: 'Older message.', link: '', label: '' }];
  await page.route('**/api/hq-news', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ messages }) }));
  await freshGym(page);
  await open(page, 'Today');
  // R-245: a desk that never opened the bell counts the last 14 days (the owner's first message had no number).
  const first = page.getByRole('button', { name: 'Notifications, 1 new' });
  await expect(first).toBeVisible();
  await first.tap();
  // Open, it counts nothing; a second tap closes it.
  await page.getByRole('button', { name: 'Notifications', exact: true }).tap();
  await expect(page.getByRole('dialog', { name: 'Notifications' })).toHaveCount(0);

  messages = [
    { id: 2, at: '2026-10-31T05:00:00Z', title: 'New: gym timings', body: 'Set your opening hours. ' + String.fromCharCode(10) + 'Members see them in the app.', link: '/settings/timings', label: 'Open Gym timings' },
    ...messages,
  ];
  await page.reload();
  const bell = page.getByRole('button', { name: 'Notifications, 1 new' });
  await expect(bell).toBeVisible();
  await bell.tap();
  const hq = page.getByRole('dialog', { name: 'Notifications' }).getByRole('region', { name: 'From MettleUp' });
  await expect(hq).toContainText('New: gym timings');
  await expect(hq).toContainText('31 Oct 2026');
  await expect(hq).toContainText('Welcome to MettleUp');
  await expect(hq.getByText('New', { exact: true })).toHaveCount(1);
  await expectFitsPhone(page, 'with an HQ message in the bell');
  await hq.getByRole('button', { name: 'Open Gym timings ›' }).tap();
  await expect(page).toHaveURL(/#\/settings\/timings$/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
});

// Fresh eyes (14 Nov 2026): a picture of the 14 Nov entry itself, on a phone and on a computer, to read every line.
test('J149b the 14 Nov 2026 entry on What is new: every line, logo first, pictured', async ({ page }) => {
  mkdirSync('e2e/.results/uat', { recursive: true });
  await freshGym(page);
  await open(page, "What's new");
  await expect(page.getByRole('heading', { name: "What's new", level: 1 })).toBeVisible();
  const entry = page
    .getByRole('main')
    .locator('li', { hasText: 'Your gym’s logo now shows at the top of the admin app' })
    .locator('xpath=../..');
  await expect(entry).toContainText('14 Nov 2026');
  // The logo line first, the alerts lines after it.
  await expect(entry.locator('li').first()).toContainText('Your gym’s logo now shows at the top of the admin app');
  await expect(entry).toContainText('Latest from your members');
  await expect(entry).toContainText('Member questions');
  await expectFitsPhone(page, 'on What is new');
  await entry.screenshot({ path: 'e2e/.results/uat/whatsnew-2026-11-14-phone.png' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await entry.screenshot({ path: 'e2e/.results/uat/whatsnew-2026-11-14-computer.png' });
});
