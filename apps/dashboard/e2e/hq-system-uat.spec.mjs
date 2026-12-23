// R-945 part 5 (G5, 10 Dec 2026): HQ's System page totals say what they count, so a smaller number the morning after
// the nightly clean-up carries its reason. The HQ page is the real one (apps/hq/public, served as files); only its
// Worker (/api/*) is pretend, answering /api/system the way deploy/hq/api.js does (hq_system + web.js webTotals).
// Pictures: e2e/.results/uat/hq-system-*.png (phone 390 x 844 light and dark, computer 1280 x 900).
//
//  1. Feedback and leads with their counting words.   2. None at all (a new install).
//  3. The website database could not be read: no totals, one warning.
//  4. R-1231 F561: "Sign out of all devices": the Google step first, a question, cancel, a failure, and then the signed-out page.
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { expect, test } from '@playwright/test';

import { fixClock, see } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const HQ = 'http://hq.test';
const PUBLIC = new URL('../../hq/public/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const NOW = new Date('2026-12-10T05:00:00Z');
const SYSTEM = { dbBytes: 19 * 1024 * 1024, dbLimitBytes: 500 * 1024 * 1024, gyms: 6, gymsNew7: 1, membersRegister: 412, membersApp: 37, liveDevices: 9 };
const WEB = { aiThisMonth: { calls: 120, failed: 2, rupees: 18.4 }, feedback: { new: 2, all: 40 }, leads: { new: 1, all: 9 } };
const NEEDS = { leadsNew: 0, feedbackNew: 0, helpNeedsReply: 0, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null };

async function serve(page, web, signOut = () => [200, { ok: true }]) {
  await page.route(`${HQ}/**`, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/')) {
      const answer = url.pathname === '/api/me' ? [200, { email: 'hq@test.example' }]
        : url.pathname === '/api/needs' ? [200, NEEDS]
          : url.pathname === '/api/system' ? [200, { system: SYSTEM, web, releases: [], usage: null }]
            : url.pathname === '/api/gyms' ? [200, { gyms: [], groups: [] }]
              : url.pathname === '/api/sign-out-all' && route.request().method() === 'POST' ? signOut()
                : [404, { error: 'NOT_FOUND' }];
      await route.fulfill({ status: answer[0], contentType: 'application/json', body: JSON.stringify(answer[1]) });
      return;
    }
    if (url.pathname === '/signed-out') {
      await route.fulfill({ status: 200, contentType: 'text/html', body: `<p>signed out ${url.search}</p>` });
      return;
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!/^[a-z0-9./_-]+$/i.test(file) || file.includes('..')) {
      await route.fulfill({ status: 404, body: '' });
      return;
    }
    try {
      await route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(new URL(file, PUBLIC)) });
    } catch {
      await route.fulfill({ status: 404, body: '' });
    }
  });
}

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/hq-system-${name}.png`, fullPage: true });
}

test.use({ serviceWorkers: 'block' });

const stat = (page, label) => page.locator('.stat').filter({ has: page.locator('.stat-label', { hasText: new RegExp(`^${label}$`) }) });

for (const scheme of ['light', 'dark']) {
  test(`R-945 HQ System totals (${scheme}): feedback and leads say what they count`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await serve(page, WEB);
    await fixClock(page, NOW);
    await page.goto(`${HQ}/#system`);
    await see(page.getByRole('heading', { name: 'System', exact: true }));
    await expect(stat(page, 'Feedback')).toContainText('2 new');
    await expect(stat(page, 'Feedback').locator('.stat-hint')).toHaveText('40 in the last 12 months');
    await expect(stat(page, 'Leads')).toContainText('1 new');
    await expect(stat(page, 'Leads').locator('.stat-hint')).toHaveText('9 in all (won leads stay; others are deleted after 12 months)');
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, 'nothing wider than the phone').toBeLessThanOrEqual(390);
    await shot(page, `1-totals-${scheme}`);
    if (scheme === 'light') {
      await page.setViewportSize({ width: 1280, height: 900 });
      await shot(page, '1-totals-computer');
    }
  });
}

test('R-945 HQ System totals: none yet, and a website database that could not be read', async ({ page }) => {
  await serve(page, { aiThisMonth: { calls: 0, failed: 0, rupees: 0 }, feedback: { new: 0, all: 0 }, leads: { new: 0, all: 0 } });
  await fixClock(page, NOW);
  await page.goto(`${HQ}/#system`);
  await expect(stat(page, 'Feedback').locator('.stat-hint')).toHaveText('0 in the last 12 months');
  await expect(stat(page, 'Leads').locator('.stat-hint')).toHaveText('0 in all (won leads stay; others are deleted after 12 months)');
  await shot(page, '2-none-light');

  await page.unroute(`${HQ}/**`);
  await serve(page, null);
  await page.reload();
  await expect(page.locator('#main')).toContainText('Feedback, leads and AI use could not be read right now.');
  await expect(stat(page, 'Feedback')).toHaveCount(0);
  await shot(page, '3-web-unread-light');
});

test('R-1231 HQ: Sign out of all devices: Google first, a question, cancel, a failure, then out', async ({ page }) => {
  let calls = 0;
  let answer = [503, { error: 'SIGN_OUT_FAILED' }];
  await serve(page, WEB, () => {
    calls += 1;
    return answer;
  });
  await fixClock(page, NOW);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`${HQ}/#system`);
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Your sign-in to HQ' }) });
  await card.scrollIntoViewIfNeeded();
  await expect(card).toContainText('First remove it from your Google account, or it can sign in to HQ again.');
  await expect(card.getByRole('link', { name: 'your Google account' })).toHaveAttribute('href', 'https://myaccount.google.com/device-activity');
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'nothing wider than the phone').toBeLessThanOrEqual(360);
  await shot(page, '4-sign-out-phone');
  const button = card.getByRole('button', { name: 'Sign out of all devices' });

  page.once('dialog', (d) => {
    expect(d.message()).toBe('Sign out of HQ on all devices, this one too?');
    void d.dismiss();
  });
  await button.click();
  await expect(button).toBeEnabled();
  expect(calls, 'Cancel does nothing').toBe(0);

  page.on('dialog', (d) => void d.accept());
  await button.click();
  await expect(card.getByRole('alert')).toHaveText('You are not signed out: HQ could not save it. Try again in a minute.');
  await shot(page, '4-sign-out-failed');

  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, '4-sign-out-computer');
  answer = [200, { ok: true }];
  await button.click();
  await page.waitForURL(`${HQ}/signed-out?all=1`);
  expect(calls).toBe(2);
});

test('R-1231 HQ: the gym server is down: the System page cannot load, and the sign-out card is still there', async ({ page }) => {
  await serve(page, WEB);
  await page.route(`${HQ}/api/system`, (route) => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"DB_DOWN"}' }));
  await fixClock(page, NOW);
  await page.goto(`${HQ}/#system`);
  await see(page.getByRole('button', { name: 'Sign out of all devices' }));
  await expect(page.locator('#main').getByRole('alert')).toBeVisible();
  await shot(page, '5-server-down');
});
