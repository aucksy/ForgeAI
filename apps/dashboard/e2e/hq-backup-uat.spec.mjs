// R-844 (G5, 10 Dec 2026): HQ's "Needs you" with the nightly backup's one line, as the owner reads it once or twice a
// day on his laptop or phone. The HQ page is the real one (apps/hq/public, served as files); only its Worker (/api/*)
// is pretend, answering /api/needs with the backupAlert that deploy/hq/backupWatch.js judgeBackup returns.
// Pictures: e2e/.results/uat/hq-backup-*.png (phone 390 x 844 light and dark, computer 1280 x 900).
//
//  0. All is well: no backup line ("All clear"), the same as before R-844.
//  1. A night failed (the website copy).   2. No night has run for over 30 hours (G5 review finding A1).
//  3. 80% of the time limit.               4. 60% full.
//  5. The restore check never ran.         6. The restore check is late.     7. The restore check failed.
//  8. Old copies kept too long.            9. The backup line next to other work (a lead to call).
// 13. F551 (R-1223): WhatsApp's red line on top of the page and on Needs you, above the read log's; 14. switched off.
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
const NONE = { leadsNew: 0, feedbackNew: 0, helpNeedsReply: 0, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null };

async function serve(page, needs) {
  await page.route(`${HQ}/**`, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/')) {
      const answer = url.pathname === '/api/me' ? [200, { email: 'hq@test.example' }]
        : url.pathname === '/api/needs' ? [200, needs]
          : url.pathname === '/api/gyms' ? [200, { gyms: [], groups: [] }]
            : [404, { error: 'NOT_FOUND' }];
      await route.fulfill({ status: answer[0], contentType: 'application/json', body: JSON.stringify(answer[1]) });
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
  await page.screenshot({ path: `${DIR}/hq-backup-${name}.png`, fullPage: true });
}

test.use({ serviceWorkers: 'block' });

const CASES = [
  ['0-all-clear', null, null],
  ['1-night-failed', { kind: 'night-failed', failed: ['web'], day: '2026-12-10' },
    'Last night’s backup failed (10 Dec 2026): the website copy (online payments, leads, help questions) was not saved. The gym copy was saved. Ask Claude now.'],
  ['2-night-late', { kind: 'night-late', day: '2026-12-08' },
    'The nightly backup has not run since 8 Dec 2026, so no newer copy is saved. Ask Claude now.'],
  ['3-time-80', { kind: 'full', level: 80, pct: 88, limit: 'time' },
    'The nightly backup now takes 80% of its time limit. Nothing is lost yet, but a night’s copy will soon fail. Ask Claude for the next step now.'],
  ['4-full-60', { kind: 'full', level: 60, pct: 63, limit: 'room' },
    'Nightly backup is 60% full. Nothing is lost yet. Ask Claude to plan more room before it reaches 80%.'],
  ['5-drill-never', { kind: 'drill-never' }, 'The nightly backup has never been restored for real. Ask Claude to run the restore check.'],
  ['6-drill-late', { kind: 'drill-late', daysLate: 5, lastDay: '2026-11-01' },
    'The monthly restore check is 5 days late. Last proven: 1 Nov 2026. Ask Claude to run it.'],
  ['7-drill-failed', { kind: 'drill-failed', day: '2026-12-09' },
    'The last restore check failed on 9 Dec 2026. The backup may not bring the data back. Ask Claude now.'],
  ['8-keeping-long', { kind: 'keeping-long', since: '2026-12-01' },
    'Old backup copies are not being deleted. They may be kept longer than the 7 days the privacy notice promises. Ask Claude now.'],
];

for (const scheme of ['light', 'dark']) {
  for (const [name, alert, words] of CASES) {
    if (scheme === 'dark' && !['0-all-clear', '2-night-late', '5-drill-never'].includes(name)) continue;
    test(`R-844 HQ Needs you backup line (${scheme}): ${name}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await serve(page, { ...NONE, backupAlert: alert });
      await fixClock(page, NOW);
      await page.goto(`${HQ}/#needs`);
      await see(page.getByRole('heading', { name: 'Needs you' }));
      if (!alert) {
        await expect(page.locator('#main')).toContainText('All clear');
        await expect(page.locator('.needs-line.backup')).toHaveCount(0);
      } else {
        const line = page.locator('.needs-line.backup');
        await expect(line).toHaveCount(1);
        await expect(line).toHaveText(words);
        await expect(line).toHaveAttribute('href', '#system');
        await expect(page.locator('#main')).toContainText('1 thing to do. Tap one to open it.');
        // No sizes, store names or member data in the line.
        expect(await line.textContent()).not.toMatch(/\b(R2|KV|MB|GB|bytes)\b/);
      }
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(width, 'nothing wider than the phone').toBeLessThanOrEqual(390);
      await shot(page, `${name}-${scheme}`);
      if (scheme === 'light' && ['0-all-clear', '1-night-failed', '2-night-late', '5-drill-never'].includes(name)) {
        await page.setViewportSize({ width: 1280, height: 900 });
        await shot(page, `${name}-computer`);
      }
    });
  }
}

test('R-844 HQ Needs you: the backup line sits under other work and counts once', async ({ page }) => {
  await serve(page, { ...NONE, leadsNew: 1, backupAlert: { kind: 'drill-never' } });
  await fixClock(page, NOW);
  await page.goto(`${HQ}/#needs`);
  await expect(page.locator('#main')).toContainText('2 things to do. Tap one to open it.');
  const lines = page.locator('.needs-line');
  await expect(lines).toHaveCount(2);
  await expect(lines.nth(0)).toContainText('1 new lead to call');
  await expect(lines.nth(1)).toContainText('The nightly backup has never been restored for real.');
  await shot(page, '9-with-a-lead-light');
});

// F551: the answers are what deploy/hq/whatsappAlarm.js whatsappState and readLogAlert.js readLogState return.
test('F551 HQ: WhatsApp stopped shows red on top and on Needs you, above the read log line', async ({ page }) => {
  await serve(page, {
    ...NONE,
    whatsapp: { on: true, down: 'silent', replies: null, since: '2026-12-10T03:05:00.000Z' },
    readLog: { on: true, failing: true, failingSince: '2026-12-10T02:33:00.000Z', why: 'key', keyEnds: '2027-11-14', renewNow: false },
  });
  await fixClock(page, NOW);
  await page.goto(`${HQ}/#needs`);
  // R-1243: both lines have no page of their own, so they are no links and nothing says "Tap one to open it".
  await expect(page.locator('#main .lead')).toHaveText('2 things to do.');
  await expect(page.locator('.needs-line')).toHaveCount(2);
  await expect(page.locator('a.needs-line, .needs-go')).toHaveCount(0);
  const red = page.locator('.banner .note.bad');
  await expect(red).toHaveCount(2);
  await expect(red.nth(0)).toHaveText('WhatsApp is not working since 10 Dec 2026, 08:35: people tried to verify, but no message has reached MettleUp. '
    + 'New members cannot join, and owners cannot reset their PIN. Tell Claude: whatsapp alarm, silent.');
  await expect(red.nth(1)).toContainText('Read log is not working since 10 Dec 2026, 08:03');
  await expect(page.locator('.needs-line.whatsapp')).toHaveCount(1);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, 'nothing wider than the phone').toBeLessThanOrEqual(390);
  await shot(page, '13-whatsapp-stopped-light');
});

test('F551 HQ: WhatsApp switched off on purpose is a grey line, not a job', async ({ page }) => {
  await serve(page, { ...NONE, whatsapp: { on: false } });
  await fixClock(page, NOW);
  await page.goto(`${HQ}/#needs`);
  await expect(page.locator('.banner .muted')).toHaveText('WhatsApp verifying is switched off.');
  await expect(page.locator('#main')).toContainText('All clear');
  await shot(page, '14-whatsapp-off-light');
});

// The privacy notice lines he approved on 9 Dec 2026 (W1-W3, commit 1702194c5), English and Hindi, and the
// delete-account page, as a member reads them on a phone (the built admin app's public pages, vite preview).
test('R-844 privacy notice and delete-account page: the backup lines, English and Hindi', async ({ page }) => {
  await page.goto('/privacy.html');
  for (const [name, text] of [
    ['10-privacy-restore-check-en', 'Once a month we test that the backup restores, on our own private test database in Mumbai.'],
    ['11-privacy-cloudflare-row-en', "gyms' online payment requests"],
    ['12-privacy-restore-check-hi', 'महीने में एक बार हम जाँच'],
  ]) {
    const at = page.getByText(text, { exact: false }).first();
    await see(at);
    await at.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${DIR}/hq-backup-${name}.png` });
  }
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, 'nothing wider than the phone').toBeLessThanOrEqual(390);
  await page.goto('/delete-account.html');
  const line = page.getByText('the last backup copy of your data is gone within 14 days after you delete your account', { exact: false }).first();
  await see(line);
  await line.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${DIR}/hq-backup-13-delete-account-14-days.png` });
});
