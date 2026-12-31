// R-1408 (F651; owner, 29 Dec 2026: "they should be redirected to a page which, gives them a button to go to Google Play Store,
// and for iPhone it says coming soon."). Pictures for a person to read: e2e/.results/uat/r1408-*.png.
//  R1408-1 the page on an Android phone, an iPhone and a computer, English and Hinglish: nobody is sent on, the buttons in the
//          right order, the app's picture, no word about MettleUp Plus while the offer is off; the same pages with the offer on;
//          a phone in computer mode.
//  R1408-2 from the member website with the code of a reel, over the page, to Google Play: the code arrives.
// The page's words and links on every kind of phone: deploy/panel/linkPages.test.mjs. The Worker: deploy/panel/appLink.test.mjs.
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { campaignRef } from '../../../deploy/panel/appLink.js';
import { expectFitsPhone, see } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const PUB = new URL('../public/', import.meta.url);
const PLAY = 'https://play.google.com/store/apps/details?id=com.mettleup.app';
const PAGE = 'https://app.mettleup.fit/get-app';
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', woff2: 'font/woff2' };
const DEVICES = {
  android: { ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36', viewport: { width: 360, height: 800 }, touch: true },
  ios: { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', viewport: { width: 390, height: 844 }, touch: true },
  other: { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', viewport: { width: 1280, height: 900 }, touch: false },
  // Android Chrome that asks for the computer page (as in r911-uat.spec.mjs, F480).
  computerMode: { ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36', viewport: { width: 980, height: 1742 }, touch: true, screen: { width: 412, height: 915 } },
};

/** A device with the website and the page, served the way the Worker does. `stores` = every store address it opened. */
async function open(browser, device, plus = { android: false, iphone: false, newYear: true }) {
  const { ua, viewport, touch, screen } = DEVICES[device];
  const context = await browser.newContext({ userAgent: ua, viewport, isMobile: touch && !screen, hasTouch: touch, locale: 'en-IN', deviceScaleFactor: screen ? 1 : 2, ...(screen && { screen }) });
  if (screen) await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'Linux armv81' });
    Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 });
    window.chrome = {};
  });
  const stores = [];
  const errors = [];
  await context.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await context.route(/^https:\/\/(play\.google\.com|apps\.apple\.com|testflight\.apple\.com)\//, (r) => {
    stores.push(r.request().url());
    return r.fulfill({ status: 200, contentType: 'text/html', body: '<p>Store</p>' });
  });
  await context.route(/^https:\/\/(app\.)?mettleup\.fit\//, (route) => {
    const url = new URL(route.request().url());
    let path = url.pathname.slice(1) || 'member-site/index.html';
    if (path === 'get-app') path = 'get-app.html';
    let body;
    try {
      body = readFileSync(new URL(path, PUB));
    } catch {
      return route.fulfill({ status: 404, body: 'Not found' });
    }
    if (path === 'get-app.html') {
      const app = { device: device === 'computerMode' ? 'other' : device, play: PLAY + campaignRef(url.search), appStore: '', iphone: '', inApp: false, everyone: true, plus };
      body = body.toString('utf8').replace('</head>', () => `<script>window.__APP__=${JSON.stringify(app)};</script></head>`);
    }
    return route.fulfill({ status: 200, contentType: TYPES[path.split('.').pop()] || 'application/octet-stream', body });
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  return { context, page, stores, errors };
}

/** The ids of the parts a person sees, from top to bottom. */
const order = (page, ids) =>
  page.evaluate((all) => all.map((id) => [id, document.getElementById(id).getBoundingClientRect()]).filter(([, r]) => r.height > 0).sort((a, b) => a[1].top - b[1].top || a[1].left - b[1].left).map(([id]) => id), ids);
const PARTS = ['plain', 'ios', 'ios-now', 'plus-android', 'play', 'appstore', 'appstore-soon', 'plus-iphone', 'pc-card'];
const WANT = {
  android: { off: ['plain', 'play', 'appstore-soon'], on: ['plain', 'plus-android', 'play', 'appstore-soon'] },
  ios: { off: ['ios', 'ios-now', 'appstore-soon', 'play'], on: ['ios', 'plus-iphone', 'ios-now', 'appstore-soon', 'play'] },
  other: { off: ['play', 'appstore-soon', 'pc-card'], on: ['plus-android', 'play', 'appstore-soon', 'plus-iphone', 'pc-card'] },
};

test('R1408-1 an Android phone in computer mode: one column, as big as on the phone', async ({ browser }) => {
  const { context, page, stores, errors } = await open(browser, 'computerMode');
  await page.goto(PAGE);
  await expect(page.locator('#play')).toBeVisible(); // in-view: the button must be there with no scroll
  const [peek, play] = await Promise.all(['#peek', '#play'].map((s) => page.locator(s).boundingBox()));
  expect(peek.y).toBeGreaterThan(play.y + play.height);
  expect(play.width).toBeGreaterThan(700);
  await page.screenshot({ path: `${DIR}/r1408-android-computer-mode.png` });
  expect(stores).toEqual([]);
  expect(errors).toEqual([]);
  await context.close();
});

for (const [device, want] of Object.entries(WANT)) {
  test(`R1408-1 the app page, ${device}: the buttons in order, nobody is sent on, MettleUp Plus only while the offer runs`, async ({ browser }) => {
    for (const offer of ['off', 'on']) {
      const { context, page, stores, errors } = await open(browser, device, { android: offer === 'on', iphone: offer === 'on', newYear: true });
      await page.goto(PAGE);
      for (const lang of ['en', 'hinglish']) {
        if (lang === 'hinglish') await page.locator('#lang').click();
        if (device === 'other') await see(page.locator('#qr svg'));
        expect(await order(page, PARTS), `${offer} ${lang}`).toEqual(want[offer]);
        const text = await page.locator('main').innerText();
        expect(/MettleUp Plus/.test(text), `${offer} ${lang}: ${text}`).toBe(offer === 'on');
        expect(text).not.toMatch(/TestFlight/i);
        // The app's picture: loaded, under the buttons on a phone and next to them on a computer; it never pushes the button down.
        await expect.poll(() => page.locator('#shot').evaluate((i) => i.complete && i.naturalWidth)).toBe(540);
        const [peek, play] = await Promise.all(['#peek', '#play'].map((s) => page.locator(s).boundingBox()));
        if (device === 'other') expect(peek.x).toBeGreaterThan(play.x + play.width);
        else expect(peek.y).toBeGreaterThan(play.y + play.height);
        if (device !== 'ios') expect(play.y + play.height, 'Google Play is on the first screen, also of a small phone').toBeLessThan(640);
        expect(text).toMatch(lang === 'en' ? /Coming soon/i : /Jald aa raha hai/i);
        await expectFitsPhone(page, `the app page, ${device} ${offer} ${lang}`);
        await page.screenshot({ path: `${DIR}/r1408-${device}-offer-${offer}-${lang}.png`, fullPage: true });
        // R-1409: only what stands on the first screen, on a small and on a normal Android phone (the browser's own bars are taken off).
        if (device === 'android') {
          for (const [size, viewport] of [['small', { width: 360, height: 640 }], ['normal', { width: 412, height: 785 }]]) {
            await page.setViewportSize(viewport);
            await expect(page.locator('#play'), `Google Play stands whole on the first screen of a ${size} phone, ${offer} ${lang}`).toBeInViewport({ ratio: 1 }); // in-view: it must be seen with no scroll
            await page.screenshot({ path: `${DIR}/r1409-first-screen-${size}-offer-${offer}-${lang}.png` });
          }
          await page.setViewportSize(DEVICES.android.viewport);
        }
      }
      if (device === 'other') await expect(page.locator('#qr')).toHaveAttribute('data-link', PAGE);
      expect(page.url()).toBe(PAGE);
      expect(stores, 'no jump without a tap').toEqual([]);
      expect(errors).toEqual([]);
      await context.close();
    }
  });
}

test('R1408-2 a reel, the website, the page, Google Play: the code of the reel arrives', async ({ browser }) => {
  const CODE = 'utm_source=instagram&utm_campaign=reel1';
  const REEL = `${PLAY}&referrer=${encodeURIComponent(CODE)}`;
  for (const device of Object.keys(WANT)) {
    const { context, page, stores, errors } = await open(browser, device);
    await page.goto(`https://mettleup.fit/?${CODE}&other=1`);
    await page.locator('section.hero a[data-dl]').first().click();
    await expect(page).toHaveURL(`${PAGE}?${CODE}`);
    if (device === 'android') {
      // Headless Chromium hangs on an intent:// address, so the address is read, not opened.
      const href = await page.locator('#play').getAttribute('href');
      expect(href).toContain(`details?id=com.mettleup.app&referrer=${encodeURIComponent(CODE)}#Intent;`);
      expect(decodeURIComponent(/S\.browser_fallback_url=([^;]+);end$/.exec(href)?.[1] ?? '')).toBe(REEL);
    } else {
      if (device === 'other') await expect(page.locator('#qr')).toHaveAttribute('data-link', `${PAGE}?${CODE}`);
      await page.locator('#play').click();
      await expect.poll(() => stores).toEqual([REEL]);
    }
    expect(errors).toEqual([]);
    await context.close();
  }
});
