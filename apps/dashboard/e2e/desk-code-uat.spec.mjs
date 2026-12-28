// R-1403 (F647, plan desk-types-the-code), UAT. While WhatsApp is down.
// Part 1: the public "Become a member" page (public/join-online.html), served as the Worker serves it, with made-up answers of
// /api/phone-code/inbound/...: `down` in an answer = what deploy/panel/phoneInbound.js says (deskCode.test.mjs proves that side).
// Made-up people only. Pictures: e2e/.results/uat/desk-code-*.png.
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { see } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const PUB = new URL('../public/', import.meta.url);

// ---------------------------------------------------------------- 1. the Become a member page
const PROOF = `v1.join.9000077001.1999999999.${'a'.repeat(32)}.${'b'.repeat(64)}`;
const GYM = {
  gymName: 'Shakti Gym', joinCode: 'QA0002', brand: { accent: '#0E7C66' }, closed: false, today: '2026-11-14', lastDay: '2026-12-14',
  plans: [{ id: 'plan-month', name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000, joiningFeeP: 50000, totalP: 200000 }],
};
const DOWN = {
  en: 'WhatsApp is not working right now. Please ask the front desk to add you.',
  hi: 'WhatsApp अभी काम नहीं कर रहा है। कृपया जिम के काउंटर पर कहें कि वे आपको मेंबर के तौर पर जोड़ दें।',
};

/** `said`: what the server says now; a test changes it while the page waits. */
async function serveJoinPage(page, said) {
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route(/^https:\/\/app\.mettleup\.fit\//, async (route) => {
    const { pathname } = new URL(route.request().url());
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...body, ...(said.down ? { down: said.down } : {}) }) });
    const expiresAt = Date.now() + 600_000;
    if (pathname === '/api/phone-code/inbound/start') return json({ id: '0b7c6f0e-1111-4222-8333-944455556666', code: '123456', waNumber: '919000000000', waText: 'MettleUp code 123456.', expiresAt });
    if (pathname === '/api/phone-code/inbound/status') return json(said.verified ? { state: 'verified', proof: PROOF, expiresAt } : { state: 'waiting', expiresAt });
    if (pathname === '/m/QA0002') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: readFileSync(new URL('join-online.html', PUB)) });
    if (pathname === '/vendor/qrcode-generator-2.0.4.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: readFileSync(new URL('vendor/qrcode-generator-2.0.4.js', PUB)) });
    return route.fulfill({ status: 404, body: 'Not found' });
  });
  await page.addInitScript((g) => {
    window.__GYM__ = g;
  }, GYM);
}

for (const look of [
  { size: 'phone', width: 360, height: 800, scheme: 'light', lang: 'en' },
  { size: 'phone', width: 360, height: 800, scheme: 'dark', lang: 'hi' },
  { size: 'computer', width: 1280, height: 900, scheme: 'dark', lang: 'en' },
]) {
  const tag = `${look.size}-${look.scheme}-${look.lang}`;
  test(`R-1403 Become a member page while WhatsApp is down, ${tag}: not connected, back again, silent, verified`, async ({ page }) => {
    await page.setViewportSize({ width: look.width, height: look.height });
    await page.emulateMedia({ colorScheme: look.scheme });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const said = { down: 'number', verified: false };
    await serveJoinPage(page, said);
    const shot = async (name) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `${DIR}/desk-code-join-${tag}-${name}.png`, fullPage: true, animations: 'disabled' });
    };
    await page.goto('https://app.mettleup.fit/m/QA0002');
    if (look.lang === 'hi') await page.locator('#lang').click();
    const line = page.locator('#wa-down');
    const usual = ['#verify', '#wa-open', '#wa-manual', '#wa-wait'];
    await expect(line).toBeHidden();
    await page.locator('#first').fill('Ravi');
    await page.locator('#last').fill('Kumar');
    await page.locator('#phone').fill('90000 77001');

    // Our number is not connected: no message can arrive, so only the line stands there.
    await page.locator('#verify').click();
    await see(line);
    await expect(line).toHaveText(DOWN[look.lang]);
    await expect(line).toBeFocused();
    for (const id of [...usual, '#wa-how', '#wa-qr-box']) await expect(page.locator(id), id).toBeHidden();
    await shot('1-not-connected');

    // The page asks by itself: WhatsApp is back, and the usual way stands there again with the same code.
    said.down = '';
    await expect(line).toBeHidden({ timeout: 10_000 });
    for (const id of usual) await see(page.locator(id));
    await expect(page.locator('#wa-manual')).toContainText('123456');

    // Silent: a message may still arrive, so the usual way stays under the line. Also after a new load of the page.
    said.down = 'silent';
    await see(line, { timeout: 10_000 });
    await expect(line).toHaveText(DOWN[look.lang]);
    await see(page.locator('#wa-open'));
    await shot('2-silent');
    said.down = 'number';
    await expect(page.locator('#wa-open')).toBeHidden({ timeout: 10_000 });
    await page.reload();
    await see(line);
    await expect(page.locator('#wa-open')).toBeHidden();

    said.verified = true;
    await see(page.locator('#checked'), { timeout: 10_000 });
    await expect(page.locator('#wa')).toBeHidden();
    expect(errors).toEqual([]);
  });
}
