// Try-out only (R-1409), never landed: pictures of the member website with the new app picture.
import { mkdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
const DIR = 'e2e/.results/uat'; mkdirSync(DIR, { recursive: true });
const PUB = new URL('../public/', import.meta.url);
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', woff2: 'font/woff2' };
for (const [name, viewport, phone] of [['phone', { width: 412, height: 785 }, true], ['computer', { width: 1280, height: 900 }, false]]) {
  test(`GIFT-SITE ${name}: the new app picture loads on the member website`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1, locale: 'en-IN' });
    await context.route('**/*', (r) => {
      const u = new URL(r.request().url());
      if (!/(^|\.)mettleup\.fit$/.test(u.hostname)) return r.fulfill({ status: 200, contentType: 'text/css', body: '' });
      const p = u.pathname.slice(1) || 'member-site/index.html';
      try { return r.fulfill({ status: 200, contentType: TYPES[p.split('.').pop()] || 'application/octet-stream', body: readFileSync(new URL(p, PUB)) }); } catch { return r.fulfill({ status: 404, body: '' }); }
    });
    const page = await context.newPage();
    await page.goto('https://mettleup.fit/');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${DIR}/gift-site-${name}-first.png` });
    const img = page.locator('img[src*="shot-workout"]').first();
    await expect(img).toHaveCount(1);
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth)).toBe(540);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${DIR}/gift-site-${name}-picture.png` });
    await context.close();
  });
}
