// F689 (R-1435, owner, 1 Jan 2027: "just for me and my profile ... put my stats on the metal-up.fit website"): the public
// stats page of one person. Pictures for a person to read: e2e/.results/uat/f689-*.png.
//  F689-1 the page on a small phone, on his phone (412 wide, text 1.3) and on a computer: every number next to its label,
//         nothing past the screen, the button goes to the app page.
//  F689-2 "not here" and "did not open": what happened, and a next step.
// EXAMPLES ONLY, not his: the days and kinds of `recent` and the reps of `best` (this repository is public). The other
// numbers are the ones he agreed to show on 1 Jan 2027.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { checkStats, didNotOpen, notHere, renderStatsPage } from '../../../deploy/panel/ownerStats.js';
import { expectFitsPhone, expectNothingPastScreen, see } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const DIST = new URL('../dist/', import.meta.url);
const TYPES = { css: 'text/css', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2' };
const NOW = new Date('2027-01-01T15:00:00+05:30');
const STATS = {
  state: 'ok', v: 1, kg: 2691645, workouts: 535, hours: 665, weeks: 58, since: '2022-05',
  years: [[2022, 111], [2023, 121], [2024, 109], [2025, 93], [2026, 101]],
  best: [['leg_press', 125, 10], ['machine_lat_pulldown', 105, 10], ['straight_bar_cable_row', 100, 10], ['standing_calf_raise', 95, 10], ['sumo_deadlift', 95, 10], ['barbell_bench_press', 70, 10]],
  recent: [['2026-01-09', 'legs'], ['2026-01-07', 'pull'], ['2026-01-05', 'push'], ['2026-01-02', 'legs'], ['2026-01-01', 'other']],
  updated: '2027-01-01',
};
const SCREENS = {
  phone360: { viewport: { width: 360, height: 800 }, text: 1, mobile: true },
  hisPhone: { viewport: { width: 412, height: 915 }, text: 1.3, mobile: true },
  computer: { viewport: { width: 1280, height: 800 }, text: 1, mobile: false },
};

async function open(browser, screen, html) {
  const { viewport, text, mobile } = SCREENS[screen];
  const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2, locale: 'en-IN' });
  const faults = [];
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/@aucksy') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    const file = new URL(`.${url.pathname}`, DIST);
    if (url.hostname !== 'mettleup.fit' || !existsSync(file)) {
      faults.push(url.href);
      return route.fulfill({ status: 404, body: '' });
    }
    return route.fulfill({ status: 200, contentType: TYPES[url.pathname.split('.').pop()] || 'application/octet-stream', body: readFileSync(file) });
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => faults.push(e.message));
  await page.goto('https://mettleup.fit/@aucksy');
  if (text !== 1) await page.evaluate((t) => { document.documentElement.style.fontSize = `${16 * t}px`; }, text);
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, ''))), 'our own letters are loaded').toEqual(expect.arrayContaining(['Sora', 'Manrope']));
  return { context, page, faults };
}

for (const screen of Object.keys(SCREENS)) {
  test(`F689-1 the stats page, ${screen}: numbers with their labels, nothing past the screen`, async ({ browser }) => {
    const { context, page, faults } = await open(browser, screen, renderStatsPage(checkStats(STATS), NOW));
    // The picture comes first, so a fault further down still leaves it to look at.
    await page.screenshot({ path: `${DIR}/f689-stats-${screen}.png`, fullPage: true });
    const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    for (const want of ['@aucksy Aakash Pahuja Lifting since May 2022. He logs every workout in MettleUp, a free workout app.', '2,691,645 kg lifted in total', "more than NASA's SLS Moon rocket", '2023 121', '2026 101', 'Leg press 125 kg x 10 reps', 'This total does not count body weight or warm-up sets.', 'Legs 9 Jan 2026', 'Updated 1 Jan 2027']) expect(text).toContain(want);
    for (const [n, label] of [['535', 'workouts'], ['665', 'hours of training'], ['58', 'weeks in a row, his best streak']]) {
      await expect(page.locator('.facts div', { has: page.getByText(label, { exact: true }) }).locator('dd')).toHaveText(n);
    }
    // The longest bar is the year with the most workouts, and the bars keep their proportion.
    const bars = await page.locator('.years i').evaluateAll((all) => all.map((i) => i.getBoundingClientRect().width));
    expect(bars.indexOf(Math.max(...bars))).toBe(1);
    expect(bars[3] / bars[1]).toBeCloseTo(93 / 121, 1);
    expect(text).not.toMatch(/\b(last|today|volume|session)\b/i);
    await expectFitsPhone(page, screen);
    // The words of the big button stand on one line, also with his bigger letters.
    expect(await page.locator('.get .btn').evaluate((b) => { const r = document.createRange(); r.selectNodeContents(b); return r.getClientRects().length; })).toBe(1);
    await expectNothingPastScreen(page, screen);
    const get = page.getByRole('link', { name: 'Get the app, free' });
    await see(get);
    await expect(get).toHaveAttribute('href', 'https://app.mettleup.fit/get-app?utm_source=aucksy&utm_medium=profile');
    expect(faults).toEqual([]);
    await context.close();
  });
}

test('F689-2 "not here" and "did not open": what happened, and a next step', async ({ browser }) => {
  for (const [name, html, button, href] of [['not-here', notHere(), 'See the MettleUp app', 'https://mettleup.fit/'], ['did-not-open', didNotOpen(), 'Try again', 'https://mettleup.fit/@aucksy']]) {
    for (const screen of ['phone360', 'computer']) {
      const { context, page, faults } = await open(browser, screen, html);
      await page.screenshot({ path: `${DIR}/f689-${name}-${screen}.png` });
      await expect(page.getByRole('link', { name: button })).toHaveAttribute('href', href);
      expect(await page.locator('main').innerText()).not.toMatch(/aucksy|aakash/i);
      await expectFitsPhone(page, `${name} ${screen}`);
      expect(faults).toEqual([]);
      await context.close();
    }
  }
});
