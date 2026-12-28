// R-658 (F292, owner 29 Nov 2026) UAT: the online join page (public/join-online.html, app.mettleup.fit/m/<code>) after
// the person comes back from WhatsApp. Design: docs/designs/R-658.md sections 4 and 4b.
//   - before leaving: the send look ("Open WhatsApp", the how-to line, the code line);
//   - back on the page (it was hidden, then shown), for 20 seconds: "Checking your number… This takes a few seconds."
//     in the waiting line; no how-to line, no "Open WhatsApp", no code line;
//   - 20 seconds after coming back, still no message: "We have not got your message yet", what to check, and
//     "Open WhatsApp again";
//   - a problem from the server (a message from another number) always shows the send look with its line;
//   - Hindi: the same, in the page's own Hindi words, also when the language is switched while checking;
//   - a computer (1280 x 800, a mouse): the QR code box never hides;
//   - negative: once the number is checked, coming back to the page never says "Checking your number…".
// Served the way the Worker serves it (the gym written in as window.__GYM__), the WhatsApp check answered here, the
// page's clock faked (page.clock) so the 20 seconds run at once. Leaving and coming back = document.hidden true,
// then false, with visibilitychange events (as r448-uat.spec.mjs). Pictures in e2e/.results/uat/r658-*.png (CI
// uploads them as "dashboard-uat-pictures").
// UAT types: happy path, negative, interruption (leave and come back, twice), setting change (language mid-check),
// edge (computer width with the QR code), time (the 20-second clock).
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { fixClock, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r658-${name}.png`, fullPage });
}

async function noSideways(page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
}

/** The person went to WhatsApp (the page was hidden) and came back (shown again). */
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
  how: 'Tap the button below. WhatsApp opens with the message ready. Tap Send, then come back to this page.',
  open: 'Open WhatsApp',
  openAgain: 'Open WhatsApp again',
  waiting: 'Waiting for your WhatsApp message…',
  checking: 'Verifying your number… This takes a few seconds.',
  slowTitle: 'We have not got your message yet',
  slowBody: 'In WhatsApp, make sure the message to MettleUp was sent. If it was not, tap “Open WhatsApp again” and tap Send.',
  slowBodyComputer: 'On your phone, make sure the message to MettleUp was sent in WhatsApp. If it was not, scan the code again and tap Send.',
  stillChecking: 'Still waiting for your WhatsApp message…',
  wrong: 'Your message came from another WhatsApp number. Send it from the WhatsApp on +91 90000 65801, or change the number above and verify again.',
};
const HI = {
  open: 'WhatsApp खोलें',
  openAgain: 'WhatsApp फिर से खोलें',
  checking: 'आपका नंबर वेरिफ़ाई हो रहा है… इसमें बस कुछ सेकंड लगते हैं।',
  slowTitle: 'आपका मैसेज अभी तक नहीं मिला',
  slowBody: 'WhatsApp में देखें कि MettleUp को मैसेज गया या नहीं। अगर नहीं गया, तो “WhatsApp फिर से खोलें” दबाएँ और Send दबाएँ।',
  stillChecking: 'हम अभी भी आपके मैसेज का इंतज़ार कर रहे हैं…',
  wrong: 'यह मैसेज किसी दूसरे WhatsApp नंबर से आया। इसे +91 90000 65801 वाले WhatsApp से भेजें, या ऊपर नंबर बदलकर फिर से वेरिफ़ाई करें।',
};

/** app.mettleup.fit/m/QA0002 as the Worker serves it. `checks`: the status answers in order (the last repeats). */
async function servePage(page, { checks = ['waiting'] } = {}) {
  let polls = 0;
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.context().route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp</p>' }));
  await page.route(/^https:\/\/app\.mettleup\.fit\//, async (route) => {
    const url = new URL(route.request().url());
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/api/phone-code/inbound/start') {
      polls = 0;
      return json(200, { ok: true, id: '0b7c6f0e-1111-4222-8333-944455556658', code: '123456', waNumber: '919000000000', waText: 'MettleUp code 123456 for a new PIN for your gym panel. Send this only if you asked for it. Then go back to the MettleUp page.', expiresAt: Date.now() + 600000 });
    }
    if (url.pathname === '/api/phone-code/inbound/status') {
      const state = checks[Math.min(polls, checks.length - 1)];
      polls += 1;
      if (state === 'verified') return json(200, { ok: true, state, proof: PROOF, expiresAt: Date.now() + 15 * 60000 });
      return json(200, { ok: true, state, expiresAt: Date.now() + 600000 });
    }
    if (/^\/m\/[A-Za-z0-9]{6}$/.test(url.pathname)) {
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: readFileSync(new URL('join-online.html', PUB)) });
    }
    if (url.pathname === '/vendor/qrcode-generator-2.0.4.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: readFileSync(new URL('vendor/qrcode-generator-2.0.4.js', PUB)) });
    if (url.pathname === '/privacy') return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Privacy</p>' });
    return route.fulfill({ status: 404, body: 'Not found' });
  });
  await page.addInitScript((g) => {
    window.__GYM__ = g;
  }, GYM);
}

/** The page open, the clock faked, name and number typed, "Verify with WhatsApp" tapped: the send look. */
async function startCheck(page, { checks, hindi = false } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // The join page and its pretend server both use the real time (the code's expiry is the server's Date.now()).
  await fixClock(page, null, { track: false });
  await servePage(page, { checks });
  await page.goto('https://app.mettleup.fit/m/QA0002');
  await expect(page.locator('#title')).toHaveText('Shakti Gym');
  if (hindi) {
    await page.locator('#lang').click();
    await expect(page.locator('#lang')).toHaveText('English');
  }
  await page.locator('#first').fill('Ravi');
  await page.locator('#last').fill('Kumar');
  await page.locator('#phone').fill('90000 65801');
  await page.locator('#verify').click();
  await expect(page.locator('#wa')).toBeVisible();
  return errors;
}

test.describe('R658 join page, phone (390 px): back from WhatsApp', () => {
  test('R658-1 send look, then "Checking your number…" at once, then "not got it yet" at 20 s', async ({ page }) => {
    const errors = await startCheck(page);
    // Before leaving: the send look, as before.
    await expect(page.locator('#wa-open')).toBeVisible();
    await expect(page.locator('#wa-open')).toHaveText(EN.open);
    await expect(page.locator('#wa-open')).toHaveAttribute('href', /^https:\/\/wa\.me\/919000000000\?text=MettleUp%20code%20123456/);
    await expect(page.locator('#wa-how')).toBeVisible();
    await expect(page.locator('#wa-how')).toHaveText(EN.how);
    await expect(page.locator('#wa-manual')).toContainText('MettleUp code 123456');
    await expect(page.locator('#wa-wait-line')).toHaveText(EN.waiting);
    await expect(page.locator('#wa-qr-box')).toBeHidden();
    await noSideways(page);
    await shot(page, 'phone-1-send-look');

    // Back from WhatsApp: "Checking your number…" at once; nothing says "send".
    await leaveAndComeBack(page);
    await expect(page.locator('#wa-wait-line')).toHaveText(EN.checking);
    await expect(page.locator('#wa-open')).toBeHidden();
    await expect(page.locator('#wa-how')).toBeHidden();
    await expect(page.locator('#wa-manual')).toBeHidden();
    // "Verify with WhatsApp" would start a new code and the message just sent would no longer count.
    await expect(page.locator('#verify')).toBeHidden();
    await expect(page.getByText(EN.slowTitle)).toHaveCount(0);
    await noSideways(page);
    await shot(page, 'phone-2-checking');

    // Negative: still checking at 15 s (no "not got it yet" early).
    await wait(page, 15_000);
    await expect(page.locator('#wa-wait-line')).toHaveText(EN.checking);
    await expect(page.locator('#wa-open')).toBeHidden();
    await expect(page.getByText(EN.slowTitle)).toHaveCount(0);

    // 21 s after coming back, still no message: what to check, and "Open WhatsApp again".
    await wait(page, 6_000);
    await expect(page.locator('#wa-how')).toBeVisible();
    await expect(page.locator('#wa-how strong')).toHaveText(EN.slowTitle);
    await expect(page.locator('#wa-how')).toContainText(EN.slowBody);
    await expect(page.locator('#wa-open')).toBeVisible();
    await expect(page.locator('#wa-open')).toHaveText(EN.openAgain);
    await expect(page.locator('#wa-manual')).toBeVisible();
    // Feel review (G5): never "Waiting…" next to "We have not got your message yet".
    await expect(page.locator('#wa-wait-line')).toHaveText(EN.stillChecking);
    await expect(page.locator('#verify')).toBeVisible();
    // A message that is only slow is never a red error.
    await expect(page.locator('#phone-err')).toBeHidden();
    await noSideways(page);
    await shot(page, 'phone-3-slow');

    // Interruption again: each return starts the 20 seconds again.
    await leaveAndComeBack(page);
    await expect(page.locator('#wa-wait-line')).toHaveText(EN.checking);
    await expect(page.locator('#wa-open')).toBeHidden();
    await expect(page.locator('#wa-how')).toBeHidden();
    await shot(page, 'phone-4-checking-again');
    expect(errors).toEqual([]);
  });

  test('R658-2 a message from another number: the send look with its line, also after coming back', async ({ page }) => {
    const errors = await startCheck(page, { checks: ['waiting', 'wrong_number'] });
    // The next poll says the message came from another number.
    await wait(page, 3_000);
    await expect(page.locator('#phone-err')).toHaveText(EN.wrong);
    await expect(page.locator('#wa-open')).toBeVisible();
    await expect(page.locator('#wa-open')).toHaveText(EN.openAgain);
    // The red line says what went wrong: no "Waiting…" line inside the box at the same time.
    await expect(page.locator('#wa-wait')).toBeHidden();
    await shot(page, 'phone-5-wrong-number');

    // Back on the page: the problem wins; no "Checking your number…".
    await leaveAndComeBack(page);
    await expect(page.locator('#phone-err')).toHaveText(EN.wrong);
    await expect(page.locator('#wa-open')).toBeVisible();
    await expect(page.locator('#wa-open')).toHaveText(EN.openAgain);
    await expect(page.locator('#wa-how')).toBeVisible();
    await expect(page.locator('#wa-how')).toHaveText(EN.how);
    await expect(page.locator('#wa-wait-line')).not.toContainText('Verifying your number');
    await expect(page.locator('#wa-wait')).toBeHidden();
    await shot(page, 'phone-6-wrong-number-after-return');

    // Negative: 21 s later, still the problem's look, never "not got it yet".
    await wait(page, 21_000);
    await expect(page.locator('#phone-err')).toHaveText(EN.wrong);
    await expect(page.getByText(EN.slowTitle)).toHaveCount(0);
    await expect(page.locator('#wa-open')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('F590 Hindi: a message from another number says so, with both ways out', async ({ page }) => {
    const errors = await startCheck(page, { hindi: true, checks: ['waiting', 'wrong_number'] });
    await wait(page, 3_000);
    await expect(page.locator('#phone-err')).toHaveText(HI.wrong);
    await expect(page.locator('#wa-open')).toHaveText(HI.openAgain);
    expect(errors).toEqual([]);
  });

  test('R658-3 Hindi: checking and slow in Hindi; switching language while checking keeps the checking look', async ({ page }) => {
    const errors = await startCheck(page, { hindi: true });
    await expect(page.locator('#wa-open')).toHaveText(HI.open);
    await leaveAndComeBack(page);
    await expect(page.locator('#wa-wait-line')).toHaveText(HI.checking);
    await expect(page.locator('#wa-open')).toBeHidden();
    await expect(page.locator('#wa-how')).toBeHidden();
    await noSideways(page);
    await shot(page, 'phone-7-checking-hi');

    // Setting change mid-check: English, then Hindi again; still checking, no English left on the Hindi page.
    await page.locator('#lang').click();
    await expect(page.locator('#wa-wait-line')).toHaveText(EN.checking);
    await expect(page.locator('#wa-open')).toBeHidden();
    await page.locator('#lang').click();
    await expect(page.locator('#wa-wait-line')).toHaveText(HI.checking);
    await expect(page.locator('#wa-open')).toBeHidden();
    await expect(page.locator('#wa')).not.toContainText('Verifying your number');

    await wait(page, 21_000);
    await expect(page.locator('#wa-how strong')).toHaveText(HI.slowTitle);
    await expect(page.locator('#wa-how')).toContainText(HI.slowBody);
    await expect(page.locator('#wa-wait-line')).toHaveText(HI.stillChecking);
    await expect(page.locator('#wa-open')).toBeVisible();
    await expect(page.locator('#wa-open')).toHaveText(HI.openAgain);
    await expect(page.locator('#wa')).not.toContainText(EN.slowTitle);
    await noSideways(page);
    await shot(page, 'phone-8-slow-hi');
    expect(errors).toEqual([]);
  });

  test('R658-4 negative: once the number is checked, coming back never says "Checking your number…"', async ({ page }) => {
    const errors = await startCheck(page, { checks: ['waiting', 'verified'] });
    await wait(page, 3_000);
    await expect(page.locator('#checked')).toBeVisible();
    await expect(page.locator('#wa')).toBeHidden();
    // Back from another app (a UPI app later, or WhatsApp again): the check is over, nothing comes back.
    await leaveAndComeBack(page);
    await wait(page, 21_000);
    await expect(page.getByText('Verifying your number', { exact: false })).toHaveCount(0);
    await expect(page.getByText(EN.slowTitle)).toHaveCount(0);
    await expect(page.locator('#wa')).toBeHidden();
    await expect(page.locator('#checked')).toBeVisible();
    await shot(page, 'phone-9-checked-then-return');
    expect(errors).toEqual([]);
  });
});

test.describe('R658 join page, computer (1280 x 800): the QR code stays', () => {
  // A computer: a mouse, no touch screen (the project's default is a phone with a finger), as journey-uat.spec.mjs.
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test('R658-5 the QR code box is never hidden: send look, checking, slow', async ({ page }) => {
    const errors = await startCheck(page);
    const qr = page.locator('#wa-qr-box');
    await expect(qr).toBeVisible();
    await expect(page.locator('#wa-qr svg path')).toHaveCount(1);
    const href = await page.locator('#wa-open').evaluate((a) => a.href);
    await expect(page.locator('#wa-qr')).toHaveAttribute('data-link', href);
    await shot(page, 'computer-1-send-look');

    await leaveAndComeBack(page);
    await expect(page.locator('#wa-wait-line')).toHaveText(EN.checking);
    // A computer hides nothing: the member scans and sends from their own phone.
    await expect(page.locator('#wa-open')).toBeVisible();
    await expect(page.locator('#wa-how')).toBeVisible();
    await expect(page.locator('#verify')).toBeVisible();
    await expect(qr).toBeVisible();
    await expect(page.locator('#wa-qr svg path')).toHaveCount(1);
    await expect(page.locator('#wa-qr')).toHaveAttribute('data-link', href);
    await shot(page, 'computer-2-checking');

    await wait(page, 21_000);
    await expect(page.locator('#wa-how strong')).toHaveText(EN.slowTitle);
    // On a computer the note says to scan the code again with the phone, not to open WhatsApp here.
    await expect(page.locator('#wa-how')).toContainText(EN.slowBodyComputer);
    await expect(page.locator('#wa-wait-line')).toHaveText(EN.stillChecking);
    await expect(page.locator('#wa-open')).toHaveText(EN.openAgain);
    await expect(qr).toBeVisible();
    await expect(page.locator('#wa-qr')).toHaveAttribute('data-link', href);
    await shot(page, 'computer-3-slow');
    expect(errors).toEqual([]);
  });
});
