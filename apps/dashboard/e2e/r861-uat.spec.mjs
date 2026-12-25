// R-861 (12 Dec 2026) G5 + G6 UAT: the AI privacy words a gym owner reads, BEFORE and AFTER, on a phone (390 x 844).
// BEFORE = the same public page from commit 8203a0258 (the parent of the words commit 5b6cadc43, inside CI's
// depth-200 fetch); AFTER = the page in this commit. Each served the way the Worker serves it (spec pattern from
// gyms-site-uat.spec.mjs). Pictures: e2e/.results/uat/r861-*.png (CI keeps them as dashboard-uat-pictures).
//
//  1. Privacy notice section 4 ("Help questions"), the "What changed on 12 December" list, the Hindi section 4.
//  2. Data agreement section 3 (which AI company sees what).
//  3. Gym page (gyms.mettleup.fit): the "Import members with AI" card and its tag, English and Hindi.
//  4. Admin app: the owner who accepted the 11 Dec 2026 version is asked once more (TermsGate card), and the
//     What's new entry of 12 Dec 2026. AFTER only: the app is built once per run.
// Life events on each: reload keeps the same words; double text size still shows the whole line (no sideways scroll).
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { SIGN_IN_CODE, expectFitsPhone, open, openApp, see, typeSignIn } from './support.mjs';

// The FULL commit id: `git fetch origin <id>` takes only a full id, and the commit left CI's depth-200 clone once
// main moved 200 commits on (CI 49542397679, 15 Dec 2026: the 3 BEFORE tests could not find the page).
const BEFORE_COMMIT = '8203a02584540b1efb166cae8ebf26a6d0a1457c';
const PUB = new URL('../public/', import.meta.url);
const CSP = /Content-Security-Policy: (.*)/.exec(readFileSync(new URL('_headers', PUB), 'utf8'))[1];
const TYPES = { js: 'text/javascript', html: 'text/html; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', css: 'text/css' };
const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const PHONE = { width: 390, height: 844 };

/** A public file as it was at BEFORE_COMMIT (fetched once more if the shallow clone lacks it). */
function before(path) {
  const show = () => execSync(`git show ${BEFORE_COMMIT}:apps/dashboard/public/${path}`, { maxBuffer: 20e6 });
  try {
    return show();
  } catch {
    // Two tests can fetch at the same moment, and git lets only one write: the other waits and looks again.
    for (let tries = 1; ; tries += 1) {
      try {
        execSync(`git fetch --quiet --depth=200 origin ${BEFORE_COMMIT}`);
        return show();
      } catch (e) {
        if (tries === 5) throw e;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1_000 * tries);
      }
    }
  }
}

/** gyms.mettleup.fit and mettleup.fit from public/ (now) or from BEFORE_COMMIT (then). */
async function serve(page, when) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route(/^https:\/\/(gyms\.)?mettleup\.fit\//, async (route) => {
    const url = new URL(route.request().url());
    let path = url.pathname === '/' ? 'home/index.html' : url.pathname.slice(1);
    if (/^(privacy|terms|data-agreement)$/.test(path)) path += '.html';
    let body;
    try {
      body = when === 'before' && path.endsWith('.html') ? before(path) : readFileSync(new URL(path, PUB));
    } catch {
      return route.fulfill({ status: 404, body: 'Not found' });
    }
    return route.fulfill({ status: 200, body, headers: { 'Content-Type': TYPES[path.split('.').pop()] || 'application/octet-stream', 'Content-Security-Policy': CSP } });
  });
  return errors;
}

async function noSideways(page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
}

/** A picture of `block` (R-1050: no double-text-size picture any more; owner hard rule 13 Dec 2026). */
async function shots(page, block, name) {
  await see(block);
  await page.waitForTimeout(300);
  await block.screenshot({ path: `${DIR}/r861-${name}.png` });
}

for (const when of ['before', 'after']) {
  test(`R861-1 privacy notice section 4 and what changed, ${when}`, async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors = await serve(page, when);
    await page.goto('https://mettleup.fit/privacy');
    const help = page.locator('li', { hasText: 'Help questions:' }).first();
    await shots(page, help.locator('xpath=ancestor::ul[1]'), `privacy-s4-${when}`);
    if (when === 'after') await expect(help).toContainText('Mobile numbers, emails and ID numbers you type are hidden before any AI sees them');
    else await expect(help).not.toContainText('hidden before any AI sees them');
    const changed = page.locator('p', { hasText: when === 'after' ? 'What changed on 12 December 2026' : 'What changed on 11 December 2026' }).first();
    await see(changed);
    await changed.locator('xpath=following-sibling::ul[1]').screenshot({ path: `${DIR}/r861-privacy-changed-${when}.png` });
    if (when === 'after') {
      const hi = page.locator('li', { hasText: 'मदद के सवाल' }).first();
      await shots(page, hi.locator('xpath=ancestor::ul[1]'), 'privacy-s4-hindi-after');
    }
    // Life event: reload shows the same words.
    await page.reload();
    await see(page.locator('li', { hasText: 'Help questions:' }).first());
    await noSideways(page);
    expect(errors).toEqual([]);
  });

  test(`R861-2 data agreement section 3, ${when}`, async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors = await serve(page, when);
    await page.goto('https://mettleup.fit/data-agreement');
    const ai = page.getByText('Google Gemini, then Anthropic Claude').first();
    await see(ai);
    await shots(page, ai.locator('xpath=ancestor::*[self::ul or self::ol or self::section or self::p][1]'), `agreement-s3-${when}`);
    await noSideways(page);
    expect(errors).toEqual([]);
  });

  test(`R861-3 gym page Import members card, English and Hindi, ${when}`, async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors = await serve(page, when);
    await page.goto('https://gyms.mettleup.fit/');
    const card = page.locator('.hd', { hasText: 'Import members with AI' }).first().locator('xpath=..');
    await shots(page, card, `home-import-${when}`);
    if (when === 'after') await expect(card).toContainText('AI never sees names, phone numbers or notes');
    await page.locator('#lang').click();
    const hi = page.locator('.hd', { hasText: 'AI से मेंबर्स इम्पोर्ट करें' }).first().locator('xpath=..');
    await see(hi);
    await page.waitForTimeout(300);
    await hi.screenshot({ path: `${DIR}/r861-home-import-hindi-${when}.png` });
    if (when === 'after') await expect(hi).toContainText('AI नाम, फ़ोन नंबर या नोट्स नहीं देखता');
    await noSideways(page);
    expect(errors).toEqual([]);
  });
}

// The one constant of the version (R-1252): the words and dates below follow it.
const VERSION = /TERMS_VERSION = '([^']+)'/.exec(readFileSync(new URL('../src/crm/auth/terms.ts', import.meta.url), 'utf8'))[1];
const DAY = new Date(`${VERSION}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

test('R861-4 the owner who accepted 11 Dec is asked once more; What is new says why', async ({ page }) => {
  const server = await openApp(page);
  server.termsServer = true;
  server.gym.name = 'Shakti Gym';
  server.terms = { version: '2026-12-11', at: '2026-12-11T06:30:00Z', by: 'Ramesh Sharma', how: 'sign_in' };
  server.addPerson({ name: 'Ramesh Sharma', phone: '9829012345', role: 'owner', code: SIGN_IN_CODE });
  await typeSignIn(page, '98290 12345', SIGN_IN_CODE);
  await see(page.getByRole('heading', { name: 'Before you go on' }), { timeout: 15_000 });
  await expect(page.getByRole('main')).toContainText(`We updated the MettleUp terms and the data agreement on ${DAY}.`);
  await expectFitsPhone(page, 'on the updated terms card');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r861-terms-card-after.png`, fullPage: true });
  // Life event: a reload before agreeing asks again (nothing was saved).
  await page.reload();
  await see(page.getByRole('heading', { name: 'Before you go on' }), { timeout: 15_000 });
  expect(server.terms.version).toBe('2026-12-11');
  await page.getByRole('checkbox', { name: /I agree to the MettleUp terms and the data agreement/ }).check();
  await page.getByRole('button', { name: 'Agree and continue' }).tap();
  await see(page.getByRole('heading', { name: 'Today', exact: true }));
  expect(server.terms).toMatchObject({ version: VERSION, how: 'sign_in' });
  // Reload after agreeing: never asked again.
  await page.reload();
  await see(page.getByRole('heading', { name: 'Today', exact: true }), { timeout: 15_000 });
  await expect(page.getByText('Before you go on')).toHaveCount(0);

  await open(page, "What's new");
  const entry = page.getByRole('listitem').filter({ hasText: 'Birthday wishes now skip members who already get the automatic wish.' }).first();
  await see(entry);
  // Each line is its own list item; the entry's list holds both lines of 12 Dec 2026.
  const lines = entry.locator('xpath=ancestor::ul[1]');
  await expect(lines).toContainText('We updated the data agreement for gyms');
  await page.waitForTimeout(300);
  await lines.locator('xpath=..').screenshot({ path: `${DIR}/r861-whatsnew-after.png` });
});
