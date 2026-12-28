// R-1394 (owner, 28 Dec 2026, openspec gym-money-out-of-hq): HQ does not show what a gym takes from its members. The HQ
// page is the real one (apps/hq/public, served as files); only its Worker (/api/*) is pretend. It still sends the two
// sums here, like an old server, so the page is proven by itself; deploy/hq/hq.test.mjs proves that the server stops them.
// Pictures go to e2e/.results/uat/r1394-*.png.
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { expect, test } from '@playwright/test';

import { fixClock, see } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const HQ = 'http://hq.test';
const PUBLIC = new URL('../../hq/public/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const NOW = new Date('2026-12-28T06:00:00Z');
const GYM_ID = '11111111-2222-4333-8444-555555555555';
const GYM = {
  gymId: GYM_ID, name: 'Test Fitness', joinCode: 'TEST01', status: 'active', createdAt: '2026-12-10T05:00:00Z',
  trialStartsAt: '2026-12-10T05:00:00Z', trialEndsAt: '2027-03-10T18:29:59Z', plan: null, billing: null, paidUntil: null,
  ownerName: 'Test Owner', ownerPhone: '9000000000',
  membersRegister: 40, membersApp: 12, checkins7: 31, checkins30: 92, moneyThisMonthP: 4567800, moneyLastMonthP: 1234500,
  receiptsCancelledThisMonth: 3, orders30: 5, staff: 2, liveDevices: 2, failedSignins24h: 0, lastDeskActivity: '2026-12-28T05:00:00Z',
  owners: [{ staffId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', name: 'Test Owner', phone: '9000000000' }],
  deleteRequest: null, supportUntil: null, supportOpenedBy: null, recentHq: [],
};
const ANSWERS = {
  '/api/me': { email: 'hq@test.example' },
  '/api/needs': { leadsNew: 0, feedbackNew: 0, helpNeedsReply: 0, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null },
  '/api/gyms': { gyms: [GYM], groups: [], plansReady: true, today: '2026-12-28', webOk: true },
  '/api/gym': { gym: GYM, aiLimit: null, aiDays: [], normalAiLimit: 50, plansReady: true, webPage: null, pagesLive: false, assistOwn: null, assistNormal: { perDay: 20, voiceMinutes: 10, paid: false } },
};
const MONEY = /takings|45,678|12,345|last month/i;

test.use({ serviceWorkers: 'block' });

for (const look of [{ size: 'phone', scheme: 'dark', width: 360, height: 800 }, { size: 'computer', scheme: 'light', width: 1280, height: 900 }]) {
  test(`R-1394 HQ on a ${look.size}: no money of the gym in the list and on its page, the rest stays`, async ({ page }) => {
    await page.setViewportSize({ width: look.width, height: look.height });
    await page.emulateMedia({ colorScheme: look.scheme });
    await page.route(`${HQ}/**`, async (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname.startsWith('/api/')) {
        const json = ANSWERS[pathname];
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
    await fixClock(page, NOW);
    await page.goto(`${HQ}/#gyms`);
    const main = page.locator('#main');
    const row = main.locator('.gym-table tbody tr');
    await expect(row).toHaveCount(1);
    await see(row);
    await expect(row).toContainText('31 / 92');
    await expect(row).toContainText('12 in app');
    await expect(main).not.toContainText(MONEY);
    // Each value stands under its own head.
    const heads = await main.locator('.gym-table thead th').evaluateAll((all) => all.map((th) => (th.textContent ?? '').trim()));
    const cells = await row.locator('td').evaluateAll((all) => all.map((td) => td.getAttribute('data-label')));
    expect(heads).toEqual(['Gym', 'Free trial or plan', 'Members', 'Check-ins 7 / 30 days', 'Last desk activity', 'Owner']);
    expect(cells).toEqual(heads);
    await page.screenshot({ path: `${DIR}/r1394-${look.size}-list.png`, animations: 'disabled' });

    // A tap on the row still opens the gym: the other boxes are there, the money is not.
    await row.locator('strong').click();
    await see(main.getByRole('heading', { name: 'Test Fitness', level: 1 }));
    const stats = main.locator('.stats');
    await see(stats);
    await expect(stats).toContainText('Receipts cancelled this month');
    await expect(stats).toContainText('Shop orders, 30 days');
    await expect(main).not.toContainText(MONEY);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide, 'nothing wider than the screen').toBeLessThanOrEqual(look.width);
    await page.screenshot({ path: `${DIR}/r1394-${look.size}-gym.png`, animations: 'disabled' });
  });
}
