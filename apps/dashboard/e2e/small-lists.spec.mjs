// R-1395 (openspec small-lists-and-words): small audit finds of 28 Dec 2026. "+ New batch" stands inside a phone's screen;
// Shop and HQ say when a list holds the newest ones only; the right to use a logo or a photo is said where it is picked;
// HQ's gym list on a phone keeps its label inside the card. The gym's server and HQ's Worker are pretend.
// Pictures go to e2e/.results/uat/r1395-*.png.
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { expect, test } from '@playwright/test';

import { NOW, addMember, expectFitsPhone, fixClock, openApp, openMember, see, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 120_000 });

async function shot(page, name) {
  await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/r1395-${name}.png`, animations: 'disabled' });
}

const BATCHES = ['Morning 6-8', 'Ladies 11-12', 'Evening 5-7', 'Evening 7-9', 'Weekend only'];

test('R-1395 phone: "+ New batch" is on the screen in a gym with many batches, and still opens its box', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const server = await openApp(page);
  await startOnlineGym(page);
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await expect.poll(() => [...server.records.values()].some((r) => r.k === 'member'), { timeout: 15_000 }).toBe(true);
  const asha = [...server.records.values()].find((r) => r.k === 'member');
  asha.d = { ...asha.d, batch: BATCHES[0] };
  asha.ver = server.version += 1;
  for (const [i, batch] of BATCHES.slice(1).entries()) {
    server.version += 1;
    const id = `batch-${i}`;
    server.records.set(`member:${id}`, { k: 'member', id, x: false, ver: server.version, d: { ...asha.d, id, fullName: `Person ${i + 1}`, phone: `+91982902222${i}`, batch } });
  }
  await page.reload();
  await openMember(page, 'Asha Verma');
  await page.getByRole('button', { name: 'Edit', exact: true }).tap();
  const edit = sheet(page, 'Edit member');
  await see(edit);
  const chips = edit.getByRole('group', { name: 'Batch', exact: true });
  await chips.scrollIntoViewIfNeeded();
  await expect(chips.getByRole('button')).toHaveCount(BATCHES.length + 2);
  await expect(chips.getByRole('button', { name: /^Morning 6-8/ })).toHaveAttribute('aria-pressed', 'true');
  const add = chips.getByRole('button', { name: '+ New batch' });
  await see(add);
  const box = await add.boundingBox();
  expect(box.x, 'inside the left edge').toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, 'inside the right edge').toBeLessThanOrEqual(360);
  await shot(page, 'phone-batches');
  await add.tap();
  await see(edit.getByLabel('New batch name'));
  await expect(add).toHaveAttribute('aria-pressed', 'true');
});

for (const look of [{ size: 'phone', width: 360, height: 800 }, { size: 'computer', width: 1280, height: 900 }]) {
  test(`R-1395 ${look.size}: Shop says that the list holds the newest 300, and only then; the photo words`, async ({ page }) => {
    await page.setViewportSize({ width: look.width, height: look.height });
    const server = await openApp(page);
    await startOnlineGym(page);
    const at = NOW.toISOString();
    let n = 299;
    const base = server.answer.bind(server);
    server.answer = (fn, args) => (fn === 'owner_orders'
      ? Array.from({ length: n }, (_, i) => ({
        order_id: `order-${i + 1}`, order_no: i + 1, member_name: 'Asha Verma', lines: [{ productId: 'shaker', optionId: null, name: 'Shaker bottle', qty: 1, unitPriceP: 45_000 }],
        total_p: 45_000, status: i === 0 ? 'ordered' : 'collected', cancelled_by: null, created_at: at, updated_at: at,
      }))
      : base(fn, args));
    const main = page.getByRole('main');
    const line = page.getByTestId('orders-newest');
    await page.goto('./#/shop');
    await page.reload();
    await see(main.getByText('Shaker bottle').first(), { timeout: 15_000 });
    await expect(line).toHaveCount(0);
    n = 300;
    await page.reload();
    await see(main.getByText('Shaker bottle').first(), { timeout: 15_000 });
    await expect(line).toHaveText('This page shows all open orders and your newest 300 orders.');
    await line.scrollIntoViewIfNeeded();
    await see(line);
    await shot(page, `${look.size}-shop`);

    await main.getByRole('button', { name: 'Products' }).click();
    await main.getByRole('button', { name: '+ Add product' }).first().click();
    const form = sheet(page, 'Add product');
    await see(form);
    await expect(form).toContainText('Use your own photo, or one that you have the right to use.');
    await form.getByText('Use your own photo').scrollIntoViewIfNeeded();
    await shot(page, `${look.size}-product`);
    await form.getByRole('button', { name: 'Close' }).first().click();

    await page.goto('./#/settings/branding');
    const logo = main.getByText('Use only a logo that your gym has the right to use.');
    await see(logo, { timeout: 15_000 });
    await logo.scrollIntoViewIfNeeded();
    await shot(page, `${look.size}-logo`);
  });
}

// ------------------------------------------------------------------ HQ (the real page, a pretend Worker)
const HQ = 'http://hq.test';
const PUBLIC = new URL('../../hq/public/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const HQ_NOW = new Date('2026-12-28T06:00:00Z');
const gym = (n) => ({
  gymId: `11111111-2222-4333-8444-55555555555${n}`, name: `Test Fitness ${n}`, joinCode: `TEST0${n}`, status: 'active', createdAt: '2026-09-10T05:00:00Z',
  trialStartsAt: '2026-09-10T05:00:00Z', trialEndsAt: n === 1 ? '2026-12-20T18:29:59Z' : '2027-03-10T18:29:59Z', plan: null, billing: null, paidUntil: null, ownerName: 'Test Owner', ownerPhone: '9000000000',
  membersRegister: 40, membersApp: 12, checkins7: 31, checkins30: 92, orders30: 5, staff: 2, liveDevices: 2, failedSignins24h: 0, lastDeskActivity: '2026-12-28T05:00:00Z',
  owners: [], deleteRequest: null, supportUntil: null, supportOpenedBy: null, recentHq: [],
});
const feedback = (n) => Array.from({ length: n }, (_, i) => ({ id: `f${i}`, at: '2026-12-20T05:00:00Z', source: 'member', app: '0.87.0', gym: '', screen: 'home', text: `Message ${i + 1}`, status: 'new', note: '' }));
const leads = (n) => Array.from({ length: n }, (_, i) => ({ id: `l${i}`, at: '2026-12-20T05:00:00Z', phone: '9000000000', gym: `Lead ${i + 1}`, city: 'Jaipur', size: '', today: '', lang: 'en', status: 'new', note: '', source: '' }));

test.describe('HQ', () => {
  test.use({ serviceWorkers: 'block' });

  for (const look of [{ size: 'phone', scheme: 'dark', width: 360, height: 800 }, { size: 'computer', scheme: 'light', width: 1280, height: 900 }]) {
    test(`R-1395 HQ on a ${look.size}: the label stays in its card; a full list says so, a short one does not`, async ({ page }) => {
      await page.setViewportSize({ width: look.width, height: look.height });
      await page.emulateMedia({ colorScheme: look.scheme });
      const rows = { feedback: 199, leads: 299 };
      const answer = (path) => ({
        '/api/me': { email: 'hq@test.example' },
        '/api/needs': { leadsNew: 0, feedbackNew: 0, helpNeedsReply: 0, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null },
        '/api/gyms': { gyms: [gym(1), gym(2)], groups: [], plansReady: true, today: '2026-12-28', webOk: true },
        '/api/feedback': { rows: feedback(rows.feedback) },
        '/api/leads': { rows: leads(rows.leads) },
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
      await page.goto(`${HQ}/#gyms`);
      const main = page.locator('#main');
      const cards = main.locator('.gym-table tbody tr');
      await expect(cards).toHaveCount(2);
      await see(cards.first());
      for (const label of await main.locator('.gym-table .flag').all()) {
        const [flag, card] = await Promise.all([label.boundingBox(), label.locator('xpath=ancestor::tr').boundingBox()]);
        expect(flag.x + flag.width, 'the label ends inside its card').toBeLessThanOrEqual(card.x + card.width - 8);
      }
      const button = await main.getByRole('button', { name: 'Export these gyms (CSV)' }).boundingBox();
      const list = await main.locator('.gym-table').boundingBox();
      expect(list.y - (button.y + button.height), 'a gap under the button').toBeGreaterThanOrEqual(8);
      await main.getByRole('button', { name: 'Export these gyms (CSV)' }).scrollIntoViewIfNeeded();
      await shot(page, `hq-${look.size}-gyms`);

      for (const [hash, key, full, words, more] of [
        ['#feedback', 'feedback', 200, 'Showing the newest 200.', 'Pick one kind under “Show” to see older ones.'],
        ['#leads', 'leads', 300, 'Showing the newest 300 leads.', ''],
      ]) {
        await page.goto(`${HQ}/${hash}`);
        await expect(main.locator('.stack > .card')).toHaveCount(full - 1, { timeout: 20_000 });
        await expect(main).not.toContainText(words);
        rows[key] = full;
        await page.reload();
        await expect(main.locator('.stack > .card')).toHaveCount(full, { timeout: 20_000 });
        await expect(main).toContainText(`${words}${more ? ` ${more}` : ''}`);
        await shot(page, `hq-${look.size}-${key}`);
      }
    });
  }
});
