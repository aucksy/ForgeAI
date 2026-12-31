// R-1187 (openspec/changes/hq-storage-line): what Aakash sees when our storage fills up. The HQ page is the real one
// (apps/hq/public, served as files); only its Worker (/api/*) is pretend. How the level is judged is proven in
// deploy/hq/room.test.mjs. Pictures: e2e/.results/uat/hq-storage-*.png.
// R-1263 (openspec/changes/ai-stop-is-told): the red line when the AI service stops, on the same pretend HQ.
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
const AT = '2026-12-10T04:05:00.000Z'; // 09:35 in India
const NEEDS = { leadsNew: 2, feedbackNew: 0, helpNeedsReply: 0, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null };
const STORE = (level, pct) => ({ kind: 'full', space: 'store', level, pct, mb: pct * 5, limitMb: 500, since: null });
const SIZES = { phone: { width: 360, height: 800 }, computer: { width: 1280, height: 900 } };

test.use({ serviceWorkers: 'block' });

async function serve(page, { room, last = null, ai }) {
  const mb = 1024 * 1024;
  const system = { dbBytes: (room?.[0]?.mb ?? 19) * mb, dbLimitBytes: 500 * mb, gyms: 6, gymsNew7: 1, membersRegister: 412, membersApp: 37, liveDevices: 9 };
  const rows = [
    { id: 3, at: AT, actor: 'storage-check@mettleup.fit', action: 'view_system' },
    { id: 2, at: AT, actor: 'hq@test.example', action: 'view_system', reason: 'Row of a person' },
  ];
  const answers = {
    '/api/me': { email: 'hq@test.example' },
    '/api/needs': { ...NEEDS, ...(room ? { room } : {}), ...(ai ? { ai } : {}) },
    '/api/system': { system, web: null, releases: [], usage: null, aiCost: {}, room: last },
    '/api/gyms': { gyms: [], groups: [] },
    '/api/audit': { rows },
  };
  await page.unroute(`${HQ}/**`);
  await page.route(`${HQ}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.startsWith('/api/')) {
      const body = answers[pathname];
      await route.fulfill({ status: body ? 200 : 404, contentType: 'application/json', body: JSON.stringify(body ?? { error: 'NOT_FOUND' }) });
      return;
    }
    const file = pathname === '/' ? 'index.html' : pathname.slice(1);
    try {
      if (!/^[a-z0-9./_-]+$/i.test(file) || file.includes('..')) throw new Error('no such file');
      await route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(new URL(file, PUBLIC)) });
    } catch {
      await route.fulfill({ status: 404, body: '' });
    }
  });
}

async function shot(page, name) {
  for (const [size, box] of Object.entries(SIZES)) {
    await page.setViewportSize(box);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name} ${size}: no sideways scroll` }).toBeLessThanOrEqual(box.width);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${DIR}/hq-storage-${name}-${size}.png` });
  }
}

test('R-1187 HQ: "Needs you" says how full our storage is at 60 and 80 percent, when the check stopped, and when HQ cannot read it', async ({ page }) => {
  await fixClock(page, NOW);
  const main = page.locator('#main');
  const cases = [
    ['60', [STORE(60, 63)], 'Our storage is 63% full (315 of 500 MB). Nothing is lost. Ask Claude to plan more space before it reaches 80%.'],
    ['80', [STORE(80, 83)], 'Our storage is 83% full (415 of 500 MB). When it is full, nothing new can be saved. Ask Claude for more space now.'],
    ['blind', [{ kind: 'blind', space: null, level: null, pct: null, mb: null, limitMb: null, since: AT }], 'HQ has not been able to check how full our storage is since'],
    ['unreadable', [{ kind: 'unreadable' }], 'HQ could not read its last storage check. Ask Claude to look at it now.'],
  ];
  for (const [name, room, words] of cases) {
    await serve(page, { room });
    await page.goto(`${HQ}/#needs`);
    await page.reload();
    await see(page.getByRole('heading', { name: 'Needs you', exact: true }));
    await expect(main).toContainText(words);
    await expect(main).toContainText('2 new leads to call'); // the line of today is there as before
    await shot(page, `needs-${name}`);
  }
  // Under 60 percent: only the line of today.
  await serve(page, { room: null });
  await page.reload();
  await expect(main).toContainText('2 new leads to call');
  await expect(main).not.toContainText(/storage/i);
});

test('R-1187 HQ: the System page says when the last good check was, and the Log page leaves the hourly check out', async ({ page }) => {
  await fixClock(page, NOW);
  await serve(page, { room: null, last: { at: AT, fileMb: 12, fileLimitMb: 1000 } });
  await page.goto(`${HQ}/#system`);
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Gym server storage' }) });
  await see(card);
  await expect(card).toContainText('of the free 500 MB');
  await expect(card).toContainText(/Checked every hour\. Last good check: 10 Dec 2026, 09:35/);
  await expect(card).toContainText('Pictures: 12 of 1000 MB.');
  await shot(page, 'system');

  await page.goto(`${HQ}/#log`);
  await expect(page.locator('#main')).toContainText('The hourly storage check is not listed.');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody')).toContainText('Row of a person');
  await shot(page, 'log');

  // No record yet (the first minute after a deploy): the page as before.
  await serve(page, { room: null });
  await page.goto(`${HQ}/#system`);
  await page.reload();
  await see(card);
  await expect(card).not.toContainText('Checked every hour');
});

test('R-1263 HQ: the AI service stopped: one red line on top of every page and under "Needs you", and none on a normal day', async ({ page }) => {
  await fixClock(page, NOW);
  const main = page.locator('#main');
  const banner = page.locator('.banner');
  const words = 'The AI does not answer in the AI Assistant and in Help since 10 Dec 2026, 09:35: its credit is used up, or a spending limit is reached. Gym owners cannot use the AI Assistant. In Help, people get no AI answer. Only you can repair the credit: add credit or raise the limit on platform.claude.com.';
  await serve(page, { room: null, ai: { why: 'assist:credit+help:credit', since: AT } });
  await page.goto(`${HQ}/#needs`);
  await see(page.getByRole('heading', { name: 'Needs you', exact: true }));
  await expect(banner).toHaveText(words);
  // On top, and again in the list of this page.
  await expect.poll(async () => (await main.innerText()).split('The AI does not answer in the AI Assistant').length - 1).toBe(2);
  await expect(main).toContainText('2 new leads to call'); // the line of today is there as before
  await shot(page, 'ai-stop-needs');
  await page.goto(`${HQ}/#system`);
  await see(page.getByRole('heading', { name: 'Gym server storage' }));
  await expect(banner).toHaveText(words);
  await shot(page, 'ai-stop-system');
  // It works again: no line.
  await serve(page, { room: null });
  await page.goto(`${HQ}/#needs`);
  await page.reload();
  await expect(main).toContainText('2 new leads to call');
  await expect(main).not.toContainText('The AI does not answer');
});
