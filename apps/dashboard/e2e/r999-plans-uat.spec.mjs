// R-999 (F332, 11 Dec 2026) UAT: no list of a gym's plans is cut silently. Pictures for a person to read:
// e2e/.results/uat/r999-*.png (CI keeps them as dashboard-uat-pictures). Each picture is taken BEFORE its checks, so a
// run on the old code (the page stopped at 12 plans) still leaves the "before" pictures.
//
//  R997-1 visitor, gym page (deploy/panel/gymPage.js renderGymPage, the real page): 15 plans -> all 15 in Fees, no
//         note; 101 plans from the server -> 100 and "This list shows 100 of the gym's plans. Ask at the desk to see
//         the rest." Phone light and dark, computer.
//  R997-2 visitor, join form (public/join-online.html) step 2: 15 plans -> 15 choices, no note; 101 -> 100 choices and
//         the note, English and Hindi.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { see } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const PUB = new URL('../public/', import.meta.url);
const SIZES = { phone: { width: 390, height: 844 }, computer: { width: 1280, height: 900 } };
const MORE_PAGE = "This list shows 100 of the gym's plans. Ask at the desk to see the rest.";
const MORE_JOIN = 'This list shows 100 plans you can pick online. Ask at the gym desk to see the rest.';
const MORE_JOIN_HI = 'इस सूची में वे 100 प्लान हैं जिन्हें आप ऑनलाइन चुन सकते हैं। बाकी प्लान देखने के लिए जिम के काउंटर पर पूछें।';

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r999-${name}.png`, fullPage });
}

/** n plans in the gym's order; names a real gym uses, so the rows look real. */
const NAMES = ['Monthly', 'Quarterly', 'Half yearly', 'Yearly', 'Couple monthly', 'Student monthly', 'Ladies morning', 'Senior citizen', 'Weekend only', 'Cardio only', 'Zumba 12 classes', 'Yoga monthly', 'Day pass', 'Week pass', 'Corporate yearly'];
const plans = (n) =>
  [...Array(n)].map((_, i) => ({
    id: `p${String(i + 1).padStart(3, '0')}`,
    name: i < NAMES.length ? NAMES[i] : `Plan ${i + 1}`,
    durationUnit: i === 12 ? 'day' : 'month',
    durationCount: [1, 3, 6, 12][i % 4],
    priceP: 100000 + i * 5000,
    joiningFeeP: i === 0 ? 50000 : 0,
  }));

// ------------------------------------------------------------------ R997-1 the gym page

const SLUG = 'shakti-gym-sector-12';
const raw = (n) => ({
  v: 1, slug: SLUG, gymName: 'Shakti Gym', area: 'Sector 12', city: 'Jaipur', joinCode: 'QA0002', brand: { accent: '#e8590c' },
  about: 'A friendly gym near the market.', highlights: ['ac', 'parking'], photos: [], plans: plans(n),
  hours: { week: { mon: { kind: 'hours', ranges: [{ open: '05:30', close: '22:00' }] } }, special: [], note: '' },
  address: '12 Example Road, Sector 12', mapsUrl: null, contact: { phone: null, whatsapp: false }, joinOnline: true, indexable: false, aiHelper: false,
});

/** The real page, drawn by plain node (as pagechat-uat does). */
function gymPageHtml(n) {
  const mod = new URL('../../../deploy/panel/gymPage.js', import.meta.url).href;
  const code = `const m = await import(${JSON.stringify(mod)}); process.stdout.write(m.renderGymPage(m.pageFrom(${JSON.stringify(raw(n))}), { nowMs: ${Date.parse('2026-12-11T18:00:00+05:30')} }));`;
  return execFileSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
}

async function servePage(page, n) {
  const html = gymPageHtml(n);
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('https://fonts.gstatic.com/**', (r) => r.fulfill({ status: 404, body: '' }));
  await page.route(/^https:\/\/join\.mettleup\.fit\//, (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === `/${SLUG}`) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    if (url.pathname === '/gym-page/page.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: readFileSync(new URL('gym-page/page.js', PUB)) });
    return route.fulfill({ status: 404, body: 'Not found' });
  });
}

for (const [size, scheme] of [['phone', 'light'], ['phone', 'dark'], ['computer', 'light']]) {
  test(`R997-1 gym page (${size} ${scheme}): 15 plans all shown; 101 -> 100 and the note`, async ({ page }) => {
    await page.setViewportSize(SIZES[size]);
    await page.emulateMedia({ colorScheme: scheme });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await servePage(page, 15);
    await page.goto(`https://join.mettleup.fit/${SLUG}`);
    const fees = page.locator('section.fees');
    await fees.scrollIntoViewIfNeeded();
    await shot(page, `1-page-15-plans-${size}-${scheme}`);
    await fees.screenshot({ path: `${DIR}/r999-1-fees-15-plans-${size}-${scheme}.png` });
    await expect(fees.locator('li.plan')).toHaveCount(15);
    await expect(fees).toContainText('Corporate yearly');
    await expect(fees).not.toContainText(MORE_PAGE);

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await servePage(page, 101);
    await page.goto(`https://join.mettleup.fit/${SLUG}`);
    await fees.locator('li.plan').last().scrollIntoViewIfNeeded();
    await shot(page, `1-page-101-plans-end-${size}-${scheme}`, false);
    await expect(fees.locator('li.plan')).toHaveCount(100);
    await expect(fees).toContainText('Plan 100');
    await expect(fees).not.toContainText('Plan 101');
    await see(fees.getByText(MORE_PAGE));
    expect(errors).toEqual([]);
  });
}

// ------------------------------------------------------------------ R997-2 the join form

const PROOF = `v1.join.9000099701.1999999999.${'a'.repeat(32)}.${'b'.repeat(64)}`;
const gym = (n) => ({
  gymName: 'Shakti Gym', joinCode: 'QA0002', brand: { accent: '#0E7C66' }, closed: false, today: '2026-12-11', lastDay: '2027-01-10',
  plans: plans(n).map((p) => ({ ...p, totalP: p.priceP + p.joiningFeeP })),
});

/** app.mettleup.fit/m/<code> the way the Worker serves it (the gym written in as window.__GYM__), the WhatsApp check verified. */
async function serveJoin(page, g) {
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route(/^https:\/\/app\.mettleup\.fit\//, (route) => {
    const url = new URL(route.request().url());
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/api/phone-code/inbound/start')
      return json(200, { ok: true, id: '0b7c6f0e-1111-4222-8333-944455556666', code: '123456', waNumber: '919000000000', waText: 'MettleUp code 123456.', expiresAt: Date.now() + 600000 });
    if (url.pathname === '/api/phone-code/inbound/status') return json(200, { ok: true, state: 'verified', proof: PROOF, expiresAt: Date.now() + 15 * 60000 });
    if (/^\/m\/[A-Za-z0-9]{6}$/.test(url.pathname)) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: readFileSync(new URL('join-online.html', PUB)) });
    if (url.pathname === '/vendor/qrcode-generator-2.0.4.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: readFileSync(new URL('vendor/qrcode-generator-2.0.4.js', PUB)) });
    return route.fulfill({ status: 404, body: 'Not found' });
  });
  await page.addInitScript((x) => {
    window.__GYM__ = x;
  }, g);
}

for (const [n, lang] of [[15, 'en'], [101, 'en'], [101, 'hi']]) {
  test(`R997-2 join form (phone, ${lang}): ${n} plans`, async ({ page }) => {
    await page.setViewportSize(SIZES.phone);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await serveJoin(page, gym(n));
    await page.goto('https://app.mettleup.fit/m/QA0002');
    await expect(page.locator('#title')).toHaveText('Shakti Gym');
    if (lang === 'hi') await page.locator('#lang').click();
    await page.locator('#first').fill('Ravi');
    await page.locator('#last').fill('Kumar');
    await page.locator('#phone').fill('90000 99701');
    await page.locator('#verify').click();
    await see(page.locator('#checked'), { timeout: 15_000 });
    await page.locator('input[name=gender][value=male]').check();
    await page.locator('#next1').click();
    await see(page.locator('#step2'));
    await page.locator('#plans label').last().scrollIntoViewIfNeeded();
    await shot(page, `2-join-${n}-plans-end-${lang}`, false);
    await page.locator('#step2').screenshot({ path: `${DIR}/r999-2-join-${n}-plans-step-${lang}.png` });
    if (n === 15) {
      await expect(page.locator('#plans label')).toHaveCount(15);
      await expect(page.locator('#plans-more')).toBeHidden();
    } else {
      await expect(page.locator('#plans label')).toHaveCount(100);
      await expect(page.locator('#plans')).not.toContainText('Plan 101');
      await see(page.locator('#plans-more'));
      await expect(page.locator('#plans-more')).toHaveText(lang === 'hi' ? MORE_JOIN_HI : MORE_JOIN);
    }
    expect(errors).toEqual([]);
  });
}
