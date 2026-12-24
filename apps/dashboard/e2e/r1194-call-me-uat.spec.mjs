// R-1194 (24 Dec 2026) UAT: "Ask MettleUp to call me". An owner who cannot sign in, and cannot use WhatsApp, asks for a call
// on the sign-in page; HQ shows it first. Plan: openspec/changes/call-me-to-sign-in. Pictures: e2e/.results/uat/r1194-*.png.
//
//  1. The sign-in page (360 px phone, computer; English, Hinglish; WhatsApp on and off). Our server's /api/call-me is faked.
//  2. HQ (390 px phone, computer): the red line, the card with the saved number, no gym with that number, another number, Done.
// Fake numbers only.
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { expect, test } from '@playwright/test';

import { OWNER, expectFitsPhone, fixClock, open, openApp, see, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const shot = async (page, name, fullPage = true) => {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r1194-${name}.png`, fullPage });
};
const PHONE = { width: 360, height: 800 };
const COMPUTER = { width: 1366, height: 768 };
const OWNER_TEN = OWNER.phone.replace(/\D/g, '').slice(-10);

/** Signed out on this device; WhatsApp on or off; what the call request gets as an answer. */
async function signedOut(page, { whatsApp = true } = {}) {
  const w = { asks: [], starts: 0, on: false, answer: 201 };
  await page.route('**/api/phone-code/**', (route) => {
    if (route.request().url().includes('/inbound/start')) w.starts += 1;
    const status = route.request().url().includes('/phone-code/status');
    return route.fulfill({ status: status ? 200 : 503, contentType: 'application/json', body: JSON.stringify(status ? (w.on ? { available: true, mode: 'inbound' } : { available: false }) : { error: 'NOT_AVAILABLE' }) });
  });
  await page.route('**/api/call-me', async (route) => {
    w.asks.push(route.request().postDataJSON());
    if (w.answer === 0) return route.abort();
    return route.fulfill({ status: w.answer, contentType: 'application/json', body: JSON.stringify(w.answer === 201 ? { ok: true } : { error: 'x' }) });
  });
  const server = await openApp(page);
  server.pinServer = true;
  await startOnlineGym(page);
  w.on = whatsApp;
  await open(page, 'Staff & sign-in');
  await page.getByRole('button', { name: 'Sign out of this device' }).click();
  await sheet(page, 'Sign out of this device?').getByRole('button', { name: 'Sign out' }).click();
  await see(page.getByText('You are signed out of this device.'));
  return w;
}
const ways = (page) => page.getByRole('region', { name: 'Other ways back in' });
const box = (page) => page.getByTestId('call-me');

test.describe('R1194 the sign-in page', () => {
  test.use({ viewport: PHONE });

  test('phone, WhatsApp on: a call is asked for; Enter never starts WhatsApp; wrong boxes; no internet; one request', async ({ page }) => {
    const w = await signedOut(page);
    await page.getByLabel('Your mobile number').fill(OWNER_TEN);
    await page.getByRole('button', { name: 'Forgot your PIN?', exact: true }).click();
    await page.getByRole('button', { name: 'Can’t use WhatsApp? Other ways back in' }).click();
    await see(ways(page));
    await expect(ways(page)).toContainText('3. Not signed in anywhere? Ask us to call you.');
    await expect(ways(page).getByRole('link', { name: 'contact@mettleup.fit' })).toHaveAttribute('href', 'mailto:contact@mettleup.fit');
    await expectFitsPhone(page, 'with the button "Ask MettleUp to call me"');
    await shot(page, 'phone-1-button');

    await expect(ways(page).getByTestId('call-me-open')).toHaveText('Ask MettleUp to call me');
    await ways(page).getByTestId('call-me-open').click();
    // The page is long: the boxes come on the screen by themselves, up to "Send".
    await expect(box(page).getByLabel('Your gym’s name')).toBeInViewport(); // in-view: it scrolls there by itself
    await expect(box(page).getByTestId('call-me-send')).toBeInViewport(); // in-view: it scrolls there by itself
    // The number typed before is there; the gym's name is empty, so nothing is sent.
    const typed = await box(page).getByLabel('Mobile number you sign in with').inputValue();
    expect(typed.replace(/\D/g, '')).toBe(OWNER_TEN);
    await expect(box(page).getByTestId('call-me-send')).toHaveText('Send');
    await box(page).getByTestId('call-me-send').click();
    await see(box(page).getByText('Type your gym’s name.'));
    expect(w.asks).toHaveLength(0);
    await expectFitsPhone(page, 'with the boxes open');
    await shot(page, 'phone-2-empty-box');

    await box(page).getByLabel('Your gym’s name').fill('Iron House');
    await box(page).getByLabel('Another number, if you lost that one (optional)').fill('98765');
    await box(page).getByTestId('call-me-send').click();
    await see(box(page).getByText('Type a 10-digit mobile number, like 98290 12345.'));
    expect(w.asks).toHaveLength(0);
    await box(page).getByLabel('Another number, if you lost that one (optional)').fill('');
    await box(page).getByLabel('When can we call you?').selectOption({ label: 'Morning, 8 am to 12 noon' });

    // No internet: the words, and what was typed stays.
    w.answer = 0;
    await box(page).getByTestId('call-me-send').click();
    await expect(box(page).getByRole('alert')).toContainText('We could not confirm that we got your request.');
    await expect(box(page).getByLabel('Your gym’s name')).toHaveValue('Iron House');
    await shot(page, 'phone-3-no-internet');

    // Enter in a box sends this request, never the WhatsApp form around it.
    w.answer = 201;
    await box(page).getByLabel('Your gym’s name').press('Enter');
    await expect(page.getByTestId('call-me-sent')).toContainText('We got your request. We will call you.');
    await expect(page.getByTestId('call-me-sent')).toContainText('You chose: Morning, 8 am to 12 noon.');
    await expect(page.getByTestId('call-me-sent')).toContainText('We first call the mobile number that is saved for your gym.');
    await expect(page.getByTestId('call-me-sent')).toBeInViewport({ ratio: 1 }); // in-view: it scrolls there by itself
    await expect(box(page)).toHaveCount(0);
    expect(w.starts).toBe(0);
    expect(w.asks).toHaveLength(2);
    expect(w.asks[1]).toMatchObject({ gym: 'Iron House', other: '', when: 'morning' });
    await expectFitsPhone(page, 'after the request');
    await shot(page, 'phone-4-sent');
  });

  test('phone, WhatsApp off, Hinglish: the button is there at once; too many', async ({ page }) => {
    const w = await signedOut(page, { whatsApp: false });
    await page.getByRole('button', { name: 'Forgot your PIN?', exact: true }).click();
    await see(ways(page).getByRole('button', { name: 'Ask MettleUp to call me' }));
    await page.getByRole('button', { name: 'Back to sign in' }).click();
    await page.getByRole('radio', { name: 'Hinglish' }).click();
    await page.getByRole('button', { name: 'PIN bhool gaye?', exact: true }).click();
    const hi = page.getByRole('region', { name: 'Wapas aane ke aur tareeke' });
    await hi.getByRole('button', { name: 'MettleUp se call maango' }).click();
    await box(page).getByLabel('Aapke gym ka naam').fill('Iron House');
    await box(page).getByLabel('Jis mobile number se aap sign in karte hain').fill(OWNER_TEN);
    await expectFitsPhone(page, 'with the boxes open, Hinglish');
    await shot(page, 'phone-5-hinglish');
    w.answer = 429;
    await box(page).getByRole('button', { name: 'Bhejo', exact: true }).click();
    await expect(box(page).getByRole('alert')).toContainText('Aapki request nahi gayi');
    w.answer = 201;
    await box(page).getByRole('button', { name: 'Bhejo', exact: true }).click();
    await expect(page.getByTestId('call-me-sent')).toContainText('Aapki request mil gayi.');
    await shot(page, 'phone-6-hinglish-sent');
  });

  test('computer: the boxes, and Cancel closes them', async ({ page }) => {
    await signedOut(page);
    await page.setViewportSize(COMPUTER);
    await page.getByRole('button', { name: 'Forgot your PIN?', exact: true }).click();
    await page.getByRole('button', { name: 'Can’t use WhatsApp? Other ways back in' }).click();
    await ways(page).getByRole('button', { name: 'Ask MettleUp to call me' }).click();
    await see(box(page));
    await shot(page, 'computer-1-boxes');
    await box(page).getByTestId('call-me-cancel').click();
    await expect(box(page)).toHaveCount(0);
    await see(ways(page).getByRole('button', { name: 'Ask MettleUp to call me' }));
  });
});

// ------------------------------------------------------------------ 2. HQ
const HQ = 'http://hq.test';
const PUBLIC = new URL('../../hq/public/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const NOW = new Date('2026-12-24T05:00:00Z');
const ASKS = () => [
  { id: 3, at: '2026-12-24T04:50:00Z', source: 'admin', app: 'admin', screen: 'sign-in/call-me', status: 'new', text: 'Gym: Iron House\nNumber: 9829012345\nBest time: Morning, 8 am to 12 noon' },
  { id: 2, at: '2026-12-24T04:40:00Z', source: 'admin', app: 'admin', screen: 'sign-in/call-me', status: 'new', text: 'Gym: Power Zone, Andheri\nNumber: 9000000001\nOther number: 9000000002\nBest time: Any time, 8 am to 10 pm' },
];
const GYMS = [{ gymId: '11111111-1111-4111-8111-111111111111', name: 'Iron House', joinCode: 'IRON01', status: 'active', ownerName: 'Asha', ownerPhone: '9829012345', createdAt: '2026-10-01T00:00:00Z' }];

async function hq(page, { gymsDown = false } = {}) {
  const s = { rows: ASKS(), closed: [] };
  await page.route(`${HQ}/**`, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/')) {
      const waiting = s.rows.filter((r) => r.status === 'new').length;
      let answer = [404, { error: 'NOT_FOUND' }];
      if (url.pathname === '/api/me') answer = [200, { email: 'hq@test.example' }];
      else if (url.pathname === '/api/needs') answer = [200, { callsWaiting: waiting, leadsNew: 1, feedbackNew: 0, helpNeedsReply: 1, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null }];
      else if (url.pathname === '/api/feedback') answer = [200, { rows: s.rows }];
      else if (url.pathname === '/api/gyms') answer = gymsDown ? [503, { error: 'DOWN' }] : [200, { gyms: GYMS, groups: [] }];
      else if (url.pathname === '/api/feedback/status') {
        const b = route.request().postDataJSON();
        s.closed.push([b.id, b.status]);
        s.rows = s.rows.map((r) => (r.id === b.id ? { ...r, status: b.status } : r));
        answer = [200, { ok: true }];
      }
      return route.fulfill({ status: answer[0], contentType: 'application/json', body: JSON.stringify(answer[1]) });
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    try {
      return await route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(new URL(file, PUBLIC)) });
    } catch {
      return route.fulfill({ status: 404, body: '' });
    }
  });
  await fixClock(page, NOW);
  return s;
}

test.describe('R1194 HQ', () => {
  test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

  test('phone and computer: the first line of Needs you, the saved number, another number, Done', async ({ page }) => {
    const s = await hq(page);
    await page.goto(`${HQ}/#needs`);
    const first = page.locator('.needs-line').first();
    await expect(first).toContainText('Call 2 people who cannot sign in');
    // The number on the menu: 2 calls, 1 help question, 1 lead. It follows each tap below.
    const menu = page.locator('[data-needs-badge]').first();
    await expect(menu).toHaveText('4');
    await shot(page, 'hq-1-needs-you');
    await first.click();
    const cards = page.locator('.card.call-me');
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0)).toContainText('This is the saved number of Asha, the first owner of Iron House.');
    await expect(cards.nth(0).getByRole('link', { name: 'Call 98290 12345' })).toHaveAttribute('href', 'tel:+919829012345');
    await expect(cards.nth(0).getByRole('link', { name: 'Open this gym' })).toHaveAttribute('href', `#gym/${GYMS[0].gymId}`);
    await expect(cards.nth(1)).toContainText('No gym has this number as its first owner’s number. Do not call it.');
    await expect(cards.nth(1)).toContainText('They also gave another number: 90000 00002. Anybody can type a number here.');
    await expect(cards.nth(1).locator('a[href^="tel:"]')).toHaveCount(0);
    await expect(cards.nth(1)).toContainText('If an answer is wrong, give no code.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth), 'nothing wider than the phone').toBeLessThanOrEqual(390);
    await shot(page, 'hq-2-cards');
    await page.setViewportSize({ width: 1280, height: 900 });
    await shot(page, 'hq-3-cards-computer');
    await cards.nth(0).getByRole('button', { name: 'Done' }).click();
    await expect(cards.filter({ hasText: 'Waiting' })).toHaveCount(1);
    await expect(menu).toHaveText('3');
    await cards.nth(1).getByRole('button', { name: 'Not real' }).click();
    await expect(cards.filter({ hasText: 'Waiting' })).toHaveCount(0);
    // A wrong tap can be put back.
    await cards.nth(1).getByRole('button', { name: 'Put it back' }).click();
    await expect(cards.filter({ hasText: 'Waiting' })).toHaveCount(1);
    await expect(menu).toHaveText('3');
    await page.goto(`${HQ}/#needs`);
    await expect(page.locator('.needs-line').first()).toContainText('Call 1 person who cannot sign in');
    await page.goto(`${HQ}/#feedback/call-me`);
    await cards.nth(1).getByRole('button', { name: 'Not real' }).click();
    await expect(cards.filter({ hasText: 'Waiting' })).toHaveCount(0);
    expect(s.closed).toEqual([[3, 'done'], [2, 'spam'], [2, 'new'], [2, 'spam']]);
    await page.goto(`${HQ}/#needs`);
    await expect(page.locator('.needs-line').first()).toContainText('help question');
  });

  test('the list of gyms cannot be read: the card says so and gives no number to call', async ({ page }) => {
    await hq(page, { gymsDown: true });
    await page.goto(`${HQ}/#feedback/call-me`);
    await expect(page.locator('.card.call-me').first()).toContainText('The saved numbers could not be read. Open the gym before you call.');
    await expect(page.locator('.card.call-me a[href^="tel:"]')).toHaveCount(0);
  });
});
