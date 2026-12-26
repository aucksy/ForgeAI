// R-658 (F292) G6 life events: the online join page (public/join-online.html) while it checks the WhatsApp number.
// The page is a phone (390 x 844, touch, the config's isMobile), served the way the Worker serves it, the WhatsApp
// check answered here, the page's clock faked (page.clock). Life events (No gaps v3, G6):
//   L1 the browser reloads the page while the person is in WhatsApp (a phone browser often does this to save
//      memory): back on the page "Checking your number…" at once, never the send look; 20 s later "not got it yet";
//   L2 offline while checking (the status asks fail): no red error, the 20-second look as normal; back online the
//      next ask finds the message and the number is checked;
//   L3 the phone turned sideways and back while checking: still checking, nothing sideways, the QR code never shows;
//   L4 left open 10 minutes: about one ask every 2.5 seconds (24 a minute, never a flood), then "Time ran out".
// (Background and back, and screen off and on, are the same browser event as leaving for WhatsApp: r658-uat.spec.mjs.)
// Pictures in e2e/.results/uat/r658-life-*.png (CI uploads them as "dashboard-uat-pictures").
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { fixClock, runClock } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const PUB = new URL('../public/', import.meta.url);
const PROOF = `v1.join.9000065801.1999999999.${'a'.repeat(32)}.${'b'.repeat(64)}`;
const GYM = {
  gymName: 'Shakti Gym',
  joinCode: 'QA0002',
  brand: { accent: '#0E7C66' },
  closed: false,
  today: '2026-11-29',
  lastDay: '2026-12-29',
  plans: [{ id: 'plan-month', name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000, joiningFeeP: 50000, totalP: 200000 }],
};
const EN = {
  open: 'Open WhatsApp',
  openAgain: 'Open WhatsApp again',
  checking: 'Verifying your number… This takes a few seconds.',
  slowTitle: 'We have not got your message yet',
  stillChecking: 'Still waiting for your WhatsApp message…',
  expired: 'Time ran out. Tap "Verify with WhatsApp" again.',
};

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r658-life-${name}.png`, fullPage: true });
}

async function noSideways(page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
}

async function leaveAndComeBack(page) {
  await page.evaluate(() => {
    const set = (hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    set(true);
    set(false);
  });
}

/** app.mettleup.fit/m/QA0002 as the Worker serves it. `net.offline` makes every status ask fail; `net.answer` is
 *  the status answer; `net.asks` counts the status asks. The code lasts 10 minutes of the PAGE's clock. */
async function servePage(page, net) {
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.context().route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp</p>' }));
  await page.route(/^https:\/\/app\.mettleup\.fit\//, async (route) => {
    const url = new URL(route.request().url());
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/api/phone-code/inbound/start') {
      const pageNow = await page.evaluate(() => Date.now());
      return json(200, { ok: true, id: '0b7c6f0e-1111-4222-8333-944455556658', code: '123456', waNumber: '919000000000', waText: 'MettleUp code 123456 for a new PIN for your gym panel. Send this only if you asked for it. Then go back to the MettleUp page.', expiresAt: pageNow + 600000 });
    }
    if (url.pathname === '/api/phone-code/inbound/status') {
      net.asks += 1;
      if (net.offline) return route.abort('internetdisconnected');
      if (net.answer === 'verified') return json(200, { ok: true, state: 'verified', proof: PROOF, expiresAt: Date.now() + 15 * 60000 });
      return json(200, { ok: true, state: 'waiting', expiresAt: Date.now() + 600000 });
    }
    if (/^\/m\/[A-Za-z0-9]{6}$/.test(url.pathname)) {
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: readFileSync(new URL('join-online.html', PUB)) });
    }
    if (url.pathname === '/vendor/qrcode-generator-2.0.4.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: readFileSync(new URL('vendor/qrcode-generator-2.0.4.js', PUB)) });
    return route.fulfill({ status: 404, body: 'Not found' });
  });
  await page.addInitScript((g) => {
    window.__GYM__ = g;
  }, GYM);
}

async function startCheck(page) {
  const net = { offline: false, answer: 'waiting', asks: 0, errors: [] };
  page.on('pageerror', (e) => net.errors.push(e.message));
  // The join page and its pretend server both use the real time (the code's expiry is the server's Date.now()).
  await fixClock(page, null, { track: false });
  await servePage(page, net);
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await expect(page.locator('#title')).toHaveText('Shakti Gym');
  await page.locator('#first').fill('Ravi');
  await page.locator('#last').fill('Kumar');
  await page.locator('#phone').fill('90000 65801');
  await page.locator('#verify').click();
  await expect(page.locator('#wa')).toBeVisible();
  await expect(page.locator('#wa-open')).toHaveText(EN.open);
  return net;
}

async function expectChecking(page) {
  await expect(page.locator('#wa-wait-line')).toHaveText(EN.checking);
  await expect(page.locator('#wa-open')).toBeHidden();
  await expect(page.locator('#wa-how')).toBeHidden();
  await expect(page.locator('#wa-manual')).toBeHidden();
  await expect(page.locator('#verify')).toBeHidden();
  await expect(page.getByText(EN.slowTitle)).toHaveCount(0);
}

test('L1 the page reloads while the person is in WhatsApp: "Checking your number…" at once, never the send look', async ({ page }) => {
  const net = await startCheck(page);
  await page.reload();
  await expect(page.locator('#title')).toHaveText('Shakti Gym');
  await expect(page.locator('#wa')).toBeVisible();
  await expectChecking(page);
  // The boxes keep what was typed.
  await expect(page.locator('#phone')).toHaveValue(/90000\s?65801/);
  await noSideways(page);
  await shot(page, 'phone-1-after-reload-checking');
  // Negative: still checking at 15 s.
  await runClock(page, 15_000);
  await expectChecking(page);
  // 21 s after the reload: "not got it yet" and "Open WhatsApp again".
  await runClock(page, 6_000);
  await expect(page.locator('#wa-how strong')).toHaveText(EN.slowTitle);
  await expect(page.locator('#wa-open')).toHaveText(EN.openAgain);
  await expect(page.locator('#wa-wait-line')).toHaveText(EN.stillChecking);
  await shot(page, 'phone-2-after-reload-slow');
  expect(net.errors).toEqual([]);
});

test('L1b negative: a reload after the number is checked never says "Checking" and shows no WhatsApp box', async ({ page }) => {
  const net = await startCheck(page);
  net.answer = 'verified';
  await runClock(page, 3_000);
  await expect(page.locator('#wa')).toBeHidden();
  await page.reload();
  await expect(page.locator('#title')).toHaveText('Shakti Gym');
  await expect(page.getByText(EN.checking)).toHaveCount(0);
  await expect(page.locator('#wa')).toBeHidden();
  expect(net.errors).toEqual([]);
});

test('L2 offline while checking: no red error, after 20 seconds "no internet" (R-1328); back online the number is checked', async ({ page }) => {
  const net = await startCheck(page);
  net.offline = true;
  await leaveAndComeBack(page);
  await expectChecking(page);
  await runClock(page, 10_000);
  await expectChecking(page);
  await expect(page.locator('#phone-err')).toBeHidden();
  await shot(page, 'phone-3-offline-checking');
  await page.context().setOffline(true); // what the browser itself says about the internet
  await runClock(page, 11_000);
  await expect(page.locator('#wa-how strong')).toHaveText('Your phone has no internet right now');
  await expect(page.locator('#wa-how')).toContainText('When the internet is back, this page looks for your message by itself. If you sent the message, you do not need to send it again.');
  // Nothing below these words asks to send again.
  for (const id of ['#wa-open', '#wa-manual', '#verify', '#wa-wait']) await expect(page.locator(id), id).toBeHidden();
  await expect(page.locator('#phone-err')).toBeHidden();
  await shot(page, 'phone-4-offline-slow');
  // The internet is back: the page asks at once, and gives a message that leaves the phone only now 20 quiet seconds.
  const before = net.asks;
  await page.context().setOffline(false);
  await expect.poll(() => net.asks).toBeGreaterThan(before);
  await expectChecking(page);
  await runClock(page, 21_000);
  await expect(page.locator('#wa-how strong')).toHaveText(EN.slowTitle);
  await expect(page.locator('#wa-open')).toBeVisible();
  // Back online and the message has arrived: the next ask (every 2.5 s) checks the number.
  net.offline = false;
  net.answer = 'verified';
  await runClock(page, 3_000);
  await expect(page.locator('#wa')).toBeHidden();
  await expect(page.locator('#checked')).toBeVisible();
  // The slow line stays only inside the hidden box (the box redraws it before it shows again): nobody sees it.
  await expect(page.getByText(EN.slowTitle)).toBeHidden();
  await shot(page, 'phone-5-back-online-checked');
  expect(net.errors).toEqual([]);
});

test('L2b (R-1328) the 10 minutes end with no internet: back online the page asks one more time and takes a message that came in time', async ({ page }) => {
  const net = await startCheck(page);
  await leaveAndComeBack(page);
  net.offline = true;
  await page.context().setOffline(true);
  await runClock(page, 10 * 60_000 + 8_000);
  await expect(page.locator('#phone-err')).toHaveText(EN.expired);
  net.offline = false;
  net.answer = 'verified';
  await page.context().setOffline(false);
  await expect(page.locator('#checked')).toBeVisible();
  await expect(page.locator('#phone-err')).toBeHidden();
  expect(net.errors).toEqual([]);
});

test('L3 the phone turned sideways and back while checking: still checking, nothing sideways, no QR code', async ({ page }) => {
  const net = await startCheck(page);
  await leaveAndComeBack(page);
  await expectChecking(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await expectChecking(page);
  // A phone (touch, no mouse) is never a computer, however wide: the QR code stays hidden.
  await expect(page.locator('#wa-qr-box')).toBeHidden();
  await noSideways(page);
  await shot(page, 'phone-6-sideways-checking');
  await page.setViewportSize({ width: 390, height: 844 });
  await expectChecking(page);
  await noSideways(page);
  await runClock(page, 21_000);
  await expect(page.locator('#wa-how strong')).toHaveText(EN.slowTitle);
  await shot(page, 'phone-7-turned-back-slow');
  expect(net.errors).toEqual([]);
});

test('L4 left open 10 minutes: one ask every 2.5 seconds, then "Time ran out"', async ({ page }) => {
  const net = await startCheck(page);
  await leaveAndComeBack(page);
  const before = net.asks;
  await runClock(page, 60_000);
  await expect.poll(() => net.asks - before).toBeGreaterThanOrEqual(23);
  // About 24 a minute; never a flood (each redraw asking again would show here).
  expect(net.asks - before).toBeLessThanOrEqual(26);
  await expect(page.locator('#wa-wait-line')).toHaveText(EN.stillChecking);
  await runClock(page, 9 * 60_000 + 5_000);
  await expect(page.locator('#phone-err')).toHaveText(EN.expired);
  await expect(page.locator('#wa')).toBeHidden();
  await expect(page.locator('#verify')).toBeVisible();
  // No asks after the code ran out.
  const atEnd = net.asks;
  await runClock(page, 30_000);
  expect(net.asks).toBe(atEnd);
  await shot(page, 'phone-8-ten-minutes-time-ran-out');
  expect(net.errors).toEqual([]);
});
