// R-1396 (openspec day-limit-told): HQ's System page says how much of today's free limit is used, or that HQ cannot read it;
// "Needs you" has the line of a busy day, or of a count that cannot be read. The real page, a pretend Worker.
// Pictures go to e2e/.results/uat/r1396-*.png.
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { expect, test } from '@playwright/test';

import { expectFitsPhone, fixClock, see } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 60_000 });
test.use({ serviceWorkers: 'block' });

const HQ = 'http://hq.test';
const PUBLIC = new URL('../../hq/public/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const HQ_NOW = new Date('2026-12-28T06:45:00Z');
const TODAY = { level: 80, pct: 81, requests: 81_234, day: '2026-12-28', limit: 100_000 };
const BLIND = { blind: true, since: '2026-12-28T02:39:00.000Z' };

for (const look of [{ size: 'phone', scheme: 'dark', width: 360, height: 800 }, { size: 'computer', scheme: 'light', width: 1280, height: 900 }]) {
  test(`R-1396 HQ on a ${look.size}: today's count and the line of a busy day; a count that cannot be read says so`, async ({ page }) => {
    await page.setViewportSize({ width: look.width, height: look.height });
    await page.emulateMedia({ colorScheme: look.scheme });
    const now = { alert: TODAY, today: { requests: 81_234, pct: 81, at: '2026-12-28T06:39:00.000Z', limit: 100_000 } };
    const answer = (path) => ({
      '/api/me': { email: 'hq@test.example' },
      '/api/needs': { leadsNew: 0, feedbackNew: 0, helpNeedsReply: 0, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null, usageAlert: now.alert },
      '/api/system': {
        system: { dbBytes: 60_000_000, dbLimitBytes: 500_000_000, gyms: 4, gymsNew7: 1, membersRegister: 120, membersApp: 30, liveDevices: 6 },
        web: null, releases: null, room: null, aiCost: null, usageToday: now.today,
        usage: { week: '2026-12-28', at: '2026-12-27T21:30:00.000Z', level: null, pct: 41, requests: 41_000, day: '2026-12-24', limit: 100_000 },
      },
    })[path];
    await page.route(`${HQ}/**`, async (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname.startsWith('/api/')) {
        const json = answer(pathname);
        await route.fulfill({ status: json ? 200 : 404, contentType: 'application/json', body: JSON.stringify(json ?? { error: 'NOT_FOUND' }) });
        return;
      }
      const file = pathname === '/' ? 'index.html' : pathname.slice(1);
      try {
        await route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(new URL(file, PUBLIC)) });
      } catch {
        await route.fulfill({ status: 404, body: '' });
      }
    });
    await fixClock(page, HQ_NOW);
    const main = page.locator('#main');
    const card = main.locator('.card').filter({ has: page.getByRole('heading', { name: 'Cloudflare free limit' }) });
    const shot = async (name) => {
      await expectFitsPhone(page, `(${name})`);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.screenshot({ path: `${DIR}/r1396-${look.size}-${name}.png`, animations: 'disabled' });
    };

    await page.goto(`${HQ}/#system`);
    await see(card);
    await expect(card).toContainText(/Today until .*12:09 pm.*: 81,234 of the 1,00,000 free requests \(81%\)\./);
    await expect(card).toContainText('Busiest day of the week before 2026-12-28: 41,000');
    await card.scrollIntoViewIfNeeded();
    await shot('system');
    await page.goto(`${HQ}/#needs`);
    await expect(main).toContainText('Cloudflare free limit: on 28 Dec our apps used 81,234 of the 1,00,000 requests allowed a day (81%).');
    await shot('needs');

    now.alert = BLIND;
    now.today = BLIND;
    await page.goto(`${HQ}/#system`);
    await page.reload();
    await see(card);
    await expect(card).toContainText(/HQ cannot read today's count since 28 Dec.*8:09 am.*\. You would not hear that the limit is near\. Ask Claude to look at it now\./);
    await expect(card).not.toContainText('Today until');
    await card.scrollIntoViewIfNeeded();
    await shot('system-blind');
    await page.goto(`${HQ}/#needs`);
    await expect(main).toContainText("Cloudflare free limit: HQ cannot read today's count since 28 Dec");
    await expect(main).toContainText('1 thing to do.');
    await shot('needs-blind');
  });
}
