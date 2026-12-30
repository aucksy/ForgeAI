// R-1409 (F652; owner, 29 Dec 2026: "separate pool for the first 200 users", and "A" for at most 400 gifts on each phone type).
// HQ's card "Plus for life" on the System page with both phone types. The HQ page is the real one (apps/hq/public, served as
// files); only its Worker (/api/*) is pretend. Pictures for a person to read: e2e/.results/uat/r1409-hq-*.png.
//  R1409-1 the numbers of both phone types, the paused gifts, the start question, on a phone (light, dark) and a computer.
//  R1409-2 "Change the gift limit": a number that does not fit, Cancel, a good number, and a save that fails.
//  R1409-3 a gym server without the two pools: the card of today, with no "Change the gift limit".
// The card's code with a made-up page: apps/hq/test/plusLifeLimit.test.mjs. The database: supabase/tests/0231_plus_gift_two_pools.sql.
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { expect, test } from '@playwright/test';

import { fixClock, see } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const HQ = 'http://hq.test';
const PUBLIC = new URL('../../hq/public/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const SYSTEM = { dbBytes: 19 * 1024 * 1024, dbLimitBytes: 500 * 1024 * 1024, gyms: 6, gymsNew7: 1, membersRegister: 412, membersApp: 37, liveDevices: 9 };
const pool = (phone, given, asleep, most) => ({ phone, places: 200, given, most, asleep, inUse: given - asleep, free: Math.min(200 - given + asleep, most - given) });
const pools = (s) => ({ places: 400, taken: 40, on: s.on, changedAt: null, pools: [pool('android', 49, 12, s.most), pool('iphone', 3, 0, s.most)] });

/** `s.save(body)` = [status, answer] of a tap; `s.plus()` = what /api/system says about the offer. */
async function serve(page, s) {
  await page.route(`${HQ}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    const say = ([status, body]) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (pathname === '/api/me') return say([200, { email: 'hq@test.example' }]);
    if (pathname === '/api/needs') return say([200, { leadsNew: 0, feedbackNew: 0, helpNeedsReply: 0, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null }]);
    if (pathname === '/api/system') return say([200, { system: SYSTEM, web: null, releases: [], usage: null, aiCost: {}, plusLife: s.plus() }]);
    if (pathname === '/api/plus-life') return say(s.save(route.request().postDataJSON()));
    if (pathname.startsWith('/api/')) return say([404, { error: 'NOT_FOUND' }]);
    const file = pathname === '/' ? 'index.html' : pathname.slice(1);
    try {
      return await route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(new URL(file, PUBLIC)) });
    } catch {
      return route.fulfill({ status: 404, body: '' });
    }
  });
}
async function openCard(page, s) {
  await serve(page, s);
  await fixClock(page, new Date('2026-12-30T05:00:00Z'));
  await page.goto(`${HQ}/#system`);
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Plus for life', exact: true }) });
  await see(card);
  return card;
}
const fits = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'nothing is wider than the screen').toBe(true);
const LINES = (most) => [
  'Android: 37 of 200 places in use, 163 free.',
  'iPhone: 3 of 200 places in use, 197 free.',
  '12 gifts are paused, because these members now have a gym plan. Their places are free for others.',
  `Gifts given in all: Android 49 of ${most}, iPhone 3 of ${most}.`,
];
const sees = async (card, words) => { for (const w of words) await see(card.getByText(w, { exact: true })); };
const tap = (card, name) => card.getByRole('button', { name, exact: true }).click();

test.use({ serviceWorkers: 'block' });

for (const [name, scheme, viewport] of [['phone-light', 'light', { width: 390, height: 844 }], ['phone-dark', 'dark', { width: 390, height: 844 }], ['computer', 'light', { width: 1280, height: 900 }]]) {
  test(`R1409-1 HQ, both phone types: the places, the paused gifts, the start question (${name})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ colorScheme: scheme });
    const card = await openCard(page, { plus: () => pools({ on: false, most: 400 }), save: () => [500, {}] });
    await sees(card, [...LINES(400), 'The offer is off.']);
    await card.screenshot({ path: `${DIR}/r1409-hq-card-${name}.png` });
    await tap(card, 'Start the offer');
    await sees(card, ['Start the offer? Members who finish 4 workouts get MettleUp Plus for life. People with a gym plan or pass, and gym staff, cannot get it until that ends: they have Plus from the gym. Free places now: 163 on Android, 197 on iPhone.']);
    await card.screenshot({ path: `${DIR}/r1409-hq-start-${name}.png` });
    await tap(card, 'Not now');
    await tap(card, 'Change the gift limit');
    await sees(card, ['Most gifts in all, for each phone type']);
    await card.screenshot({ path: `${DIR}/r1409-hq-limit-${name}.png` });
    await fits(page);
  });
}

test('R1409-2 HQ, the limit: a number that does not fit, Cancel, a good number, and a save that fails', async ({ page }) => {
  const s = { on: true, most: 400, asked: [], fail: false };
  s.plus = () => pools(s);
  s.save = (body) => {
    s.asked.push(body);
    if (s.fail) return [503, { error: 'DOWN' }];
    Object.assign(s, body);
    return [200, { plusLife: pools(s) }];
  };
  const card = await openCard(page, s);
  await tap(card, 'Change the gift limit');
  const box = card.getByLabel('Most gifts in all, for each phone type');
  await expect(box).toHaveValue('400');
  await box.fill('199');
  await tap(card, 'Save the limit');
  await sees(card, ['Type a whole number from 200 to 100,000.']);
  await card.screenshot({ path: `${DIR}/r1409-hq-limit-wrong.png` });
  await tap(card, 'Cancel');
  await expect(box).toHaveCount(0);
  expect(s.asked).toEqual([]);
  await tap(card, 'Change the gift limit');
  await box.fill('600');
  await tap(card, 'Save the limit');
  await sees(card, [...LINES(600), 'The offer is on.']);
  s.fail = true;
  await tap(card, 'Change the gift limit');
  await box.fill('700');
  await tap(card, 'Save the limit');
  await sees(card, ['The limit is not saved. It is still 600. Try again.', ...LINES(600)]);
  await card.screenshot({ path: `${DIR}/r1409-hq-not-saved.png` });
  expect(s.asked).toEqual([{ most: 600 }, { most: 700 }]);
  await fits(page);
});

test('R1409-3 HQ with a gym server of before the two pools: the card of today', async ({ page }) => {
  const card = await openCard(page, { plus: () => ({ places: 200, taken: 37, on: true, changedAt: null }), save: () => [500, {}] });
  await sees(card, ['37 of 200 places given. 163 left.', 'The offer is on.']);
  await expect(card.getByRole('button')).toHaveText(['Stop the offer']);
  await card.screenshot({ path: `${DIR}/r1409-hq-card-before.png` });
});
