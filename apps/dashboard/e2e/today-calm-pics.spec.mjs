// F658 (R-1415): pictures of the Today page for the owner: a busy day, a quiet day, a new gym and a gym that writes down
// no visits, on a phone (360 wide) and on a computer (1280), dark and light. They go to e2e/.results/uat/calm-*.png.
import { mkdirSync } from 'node:fs';

import { test } from '@playwright/test';

import { expectFitsPhone } from './support.mjs';
import { calmGym, show } from './today-calm.seed.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 240_000 });
test.use({ serviceWorkers: 'block' });

const PHONE = { width: 360, height: 800 };
const COMPUTER = { width: 1280, height: 900 };

async function shots(page, name) {
  await page.waitForTimeout(1_500);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await expectFitsPhone(page, `(${name})`);
  const tall = await page.evaluate(() => document.documentElement.scrollHeight);
  console.log(`TALL ${name} ${tall}px`);
  await page.screenshot({ path: `${DIR}/calm-${name}-top.png`, animations: 'disabled' });
  await page.screenshot({ path: `${DIR}/calm-${name}-whole.png`, animations: 'disabled', fullPage: true });
}

for (const kind of ['busy', 'quiet', 'new', 'no-visits']) {
  test(`pictures of Today: ${kind}`, async ({ page }) => {
    // A phone's window says it is a phone (the install row names the device).
    await page.addInitScript(() => {
      const real = navigator.userAgent;
      Object.defineProperty(navigator, 'userAgent', { get: () => (window.innerWidth < 600 ? real.replace(/\(.*?\)/, '(Linux; Android 16; Pixel 9)') : real) });
    });
    // No gym had a number to confirm in the last 30 days (29 Dec 2026), so no picture shows that line.
    await calmGym(page, kind, { number: false });
    await show(page, { ...PHONE, theme: 'dark' });
    await shots(page, `${kind}-phone-dark`);
    if (kind === 'busy' && (await page.getByTestId('needs-show-more').count()) > 0) {
      // Opened: every line, one request card in its place, and two closed rows.
      await page.getByTestId('needs-show-more').click();
      await page.getByTestId('needs-you-plan-request').click();
      await page.getByTestId('today-fold-renew-button').click();
      await page.getByTestId('today-fold-numbers-button').click();
      await shots(page, `${kind}-opened-phone-dark`);
      await page.getByTestId('today-fold-renew-button').click();
      await page.getByTestId('today-fold-numbers-button').click();
      await page.getByTestId('stopped-row').first().getByTestId('today-ready-message').click();
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${DIR}/calm-${kind}-message-phone-dark-top.png`, animations: 'disabled' });
      await page.keyboard.press('Escape');
    }
    await show(page, { ...COMPUTER, theme: kind === 'busy' ? 'dark' : 'light' });
    await shots(page, `${kind}-computer-${kind === 'busy' ? 'dark' : 'light'}`);
    if (kind !== 'busy') return;
    await show(page, { ...PHONE, theme: 'light' });
    await shots(page, `${kind}-phone-light`);
    await show(page, { ...COMPUTER, theme: 'light' });
    await shots(page, `${kind}-computer-light`);
    await show(page, { ...PHONE, theme: 'dark', lang: 'hinglish' });
    await shots(page, `${kind}-phone-hinglish`);
  });
}
