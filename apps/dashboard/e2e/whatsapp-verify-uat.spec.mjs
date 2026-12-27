// "Verify with WhatsApp" (8 Nov 2026), UAT on a phone (375 x 812) and a computer (1280 x 900). The person sends
// ONE WhatsApp message "MettleUp code 482913" TO the MettleUp number; the Worker sees it and answers "verified"
// with a proof. Every step taps the real screen; pictures go to e2e/.results/uat (CI: "dashboard-uat-pictures").
// The MettleUp Worker's /api/phone-code/* is FAKED here (nothing reaches WhatsApp; deploy/panel/
// phoneInbound.test.mjs tests the real one), and so is wa.me (the page WhatsApp would open). The gym server is
// support.mjs FakeServer + 0193's staff_ask_new_pin. Fake numbers only (+91 90000 0000x, +91 90000 99999).
//
// 1. Phone, Forgot PIN: a bad number; the green button opens WhatsApp with the message; waiting + countdown;
//    no internet; sent from a different number; the message was changed; verified -> new PIN -> signed in.
// 2. Phone: the code runs out (10 minutes on the clock) -> "Verify with WhatsApp" again; too many tries;
//    "Use a different number".
// 3. Computer, Forgot PIN: a QR code instead of opening WhatsApp, then verified.
// 4. Phone and computer, Set up a new gym: verify first, then "Create my gym" carries the proof.
// 5. R-1329: back after the 10 minutes, lost and hanging answers, a new code meanwhile (the tests "R-1329 panel").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { clockTo, closeGymReady, expectFitsPhone, fillNewPin, open, openApp, see, sheet, startOnlineGym, wait } from './support.mjs';

// R-658: opening the WhatsApp tab must not count as "leaving the page" here (only the test's own leave-and-come-back
// does): back from WhatsApp the phone layout now hides the send look for 20 s. A stray window blur is stopped first.
const noStrayBlur = async ({ page }) => {
  await page.addInitScript(() =>
    window.addEventListener('blur', (e) => { if (e.target === window) e.stopImmediatePropagation(); }, true),
  );
};
test.beforeEach(noStrayBlur);

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const OWNER_PHONE = '90000 00001';
const OWNER_TEN = '9000000001';
const CODE = '482913';
const WA_NUMBER = '919000099999';
const WA_LINK = `https://wa.me/${WA_NUMBER}?text=MettleUp%20code%20${CODE}`;

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage: true });
}

/**
 * A pretend MettleUp Worker in "inbound" mode. `w.state` / `w.hint` is what the next status answer says (the
 * test plays Meta's webhook by changing it); `w.offline` makes status calls fail; `w.startError` refuses the
 * next start once. `on: false` = the WhatsApp way is off (to make a gym before it is switched on).
 * R-1329: `w.answer(q)` says each status answer instead of `w.state`: a state, 'lost' (the answer never reaches the page),
 * 'given' (verified, but the proof was given more than 2 minutes ago), or a promise of one (the answer is held). q: `n` = which start it asks about (1, 2, ...), `at` = the page's clock,
 * `left` = ms until the end of that code (0 or less: a late question). `w.asked` keeps them. `w.startAnswer(n)` does the
 * same for start number n: 'ok', 'lost', or a promise. `w.ends[n]` = the end of code n.
 */
async function fakeWorker(page, { on = true } = {}) {
  const w = { on, starts: [], polls: 0, state: 'waiting', hint: null, offline: false, startError: null, answer: null, startAnswer: null, asked: [], ends: {} };
  await page.route('**/api/phone-code/**', async (route) => {
    const url = new URL(route.request().url());
    // quiet: a question that the page ended itself (15 seconds, a return) takes no answer any more.
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }).catch(() => {});
    const lose = () => route.abort('internetdisconnected').catch(() => {});
    if (url.pathname.endsWith('/phone-code/status')) return json(200, w.on ? { available: true, mode: 'inbound' } : { available: false });
    if (!w.on) return json(503, { error: 'NOT_AVAILABLE' });
    if (url.pathname.endsWith('/inbound/start')) {
      const body = route.request().postDataJSON() ?? {};
      w.starts.push(body);
      const n = w.starts.length;
      if (w.startError) {
        const e = w.startError;
        w.startError = null;
        return json(e.status, e.body);
      }
      if (w.startAnswer && (await w.startAnswer(n)) === 'lost') return lose();
      w.state = 'waiting';
      w.hint = null;
      // The page's own clock (openApp fixes it), so the countdown and the expiry line up.
      const now = await page.evaluate(() => Date.now());
      w.ends[n] = now + 10 * 60_000;
      return json(200, { ok: true, id: `0b8c1c1e-1111-4222-8333-${String(n).padStart(12, '0')}`, code: CODE, waNumber: WA_NUMBER, waText: `MettleUp code ${CODE}`, expiresAt: w.ends[n] });
    }
    if (url.pathname.endsWith('/inbound/status')) {
      w.polls++;
      if (w.offline) return lose();
      const n = Number(String(url.searchParams.get('id')).slice(-12));
      const asks = w.starts[n - 1] ?? {};
      let state = w.state;
      if (w.answer) {
        // quiet: the page can close (the end of the test) while a question is on its way.
        const at = await page.evaluate(() => Date.now()).catch(() => 0);
        const q = { n, at, left: w.ends[n] - at };
        w.asked.push(q);
        state = await w.answer(q);
        if (state === 'lost') return lose();
      }
      if (state === 'given') return json(200, { ok: true, state: 'verified' });
      if (state === 'verified') {
        return json(200, { ok: true, state: 'verified', proof: `v1.${asks.purpose}.${asks.phone}.1793000000.${'a'.repeat(32)}.${'f'.repeat(64)}`, expiresAt: 1793000000000 });
      }
      return json(200, { ok: true, state, ...(w.hint ? { hint: w.hint } : {}) });
    }
    return json(404, { error: 'NOT_FOUND' });
  });
  // What WhatsApp's link would open: a stand-in page, so nothing leaves the test.
  await page.context().route('https://wa.me/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp</p>' }));
  return w;
}

/** 0193 staff_ask_new_pin on the pretend gym server, on a device this login used before: the new PIN works at once. */
async function fakeResetPin(page, server) {
  const calls = [];
  await page.route('**/rest/v1/rpc/staff_ask_new_pin', async (route) => {
    const args = route.request().postDataJSON() ?? {};
    calls.push(args);
    const phone = String(args.p_proof ?? '').split('.')[2];
    const p = server.people.get(phone);
    const bad = server.pinProblem(args.p_pin, phone);
    // R-1366: the PIN is saved and the check is used up, but the answer never reaches the page.
    if (calls.loseAnswer) {
      calls.loseAnswer = false;
      calls.used = args.p_proof;
      Object.assign(p, { pin: args.p_pin, pinTries: 0, pinLocked: false });
      return route.abort('internetdisconnected');
    }
    const body = calls.used === args.p_proof ? { error: 'BAD_PROOF' } : !p ? { error: 'NO_PERSON' } : bad ? { error: bad } : (Object.assign(p, { pin: args.p_pin, pinTries: 0, pinLocked: false }), { ok: true, now: true, people: 1 });
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return calls;
}

async function signOutHere(page) {
  await open(page, 'Staff & sign-in');
  await page.getByRole('button', { name: 'Sign out of this device' }).click();
  await sheet(page, 'Sign out of this device?').getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByText('You are signed out of this device.')).toBeVisible();
}

/** A gym made while the WhatsApp way was off; then signed out, with "Verify with WhatsApp" switched on. */
async function signedOutOwner(page) {
  const w = await fakeWorker(page, { on: false });
  const server = await openApp(page);
  server.pinServer = true;
  const resets = await fakeResetPin(page, server);
  await startOnlineGym(page, { phone: OWNER_PHONE });
  w.on = true;
  await signOutHere(page);
  return { w, server, resets };
}

async function openForgot(page) {
  await page.getByRole('button', { name: 'Forgot your PIN?', exact: true }).click();
  const forgot = page.getByRole('form', { name: 'Forgot your PIN?' });
  await expect(forgot).toContainText('First we verify that this mobile number is yours. You send us one WhatsApp message. It is free.');
  return forgot;
}

test.use({ viewport: { width: 375, height: 812 } });

test('Verify with WhatsApp, phone: Forgot PIN from the message to a new PIN', async ({ page }) => {
  const { w, server, resets } = await signedOutOwner(page);
  // The old "Get a code on WhatsApp" button is not shown while inbound is on.
  await expect(page.getByRole('button', { name: /Get a code on WhatsApp/ })).toHaveCount(0);
  const forgot = await openForgot(page);
  await expect(forgot).toContainText('What happens');
  await expect(forgot).toContainText('2. Tap Send. Do not change the message.');
  await expect(forgot).toContainText('Send it from the WhatsApp on this number. A message from another number does not work.');
  await shot(page, 'verify-phone-main');
  await expectFitsPhone(page, 'on Forgot PIN, Verify with WhatsApp');
  const alert = forgot.getByRole('alert');

  // Negative: not an Indian mobile: caught here, the Worker never asked.
  await forgot.getByLabel('Your mobile number').fill('12345');
  await forgot.getByRole('button', { name: 'Verify with WhatsApp' }).click();
  await expect(alert).toHaveText('Type a 10-digit mobile number, like 98290 12345.');
  expect(w.starts).toEqual([]);

  // The green button: the code is made and WhatsApp opens with the message typed in.
  await forgot.getByLabel('Your mobile number').fill(OWNER_PHONE);
  const popup = page.waitForEvent('popup');
  await forgot.getByRole('button', { name: 'Verify with WhatsApp' }).click();
  expect((await popup).url()).toBe(WA_LINK);
  expect(w.starts).toEqual([{ phone: OWNER_TEN, purpose: 'pin', website: '' }]);
  await expect(forgot.getByRole('heading', { name: 'Send the message in WhatsApp' })).toBeVisible();
  await expect(forgot).toContainText('Send it from +91 90000 00001 to the MettleUp number. Then come back here.');
  await expect(forgot).toContainText(`MettleUp code ${CODE}`);
  await expect(forgot).toContainText('To: MettleUp, +91 90000 99999');
  await expect(forgot.getByRole('status')).toContainText('Waiting for your message');
  await expect(forgot.getByRole('status')).toContainText(/This code works for (10:00|9:\d\d) more minutes\./);
  const again = forgot.getByRole('link', { name: 'Open WhatsApp again' });
  await expect(again).toHaveAttribute('href', WA_LINK);
  await expect(forgot).toContainText(`WhatsApp did not open? Send "MettleUp code ${CODE}" to +91 90000 99999 yourself.`);
  await expect(alert).toHaveCount(0);
  await expect.poll(() => w.polls, { timeout: 10_000 }).toBeGreaterThan(0);
  await shot(page, 'verify-phone-waiting');
  await expectFitsPhone(page, 'while waiting for the WhatsApp message');

  // Interruption: no internet. It keeps asking, and says so.
  w.offline = true;
  await expect(alert).toHaveText('Can’t reach the internet. We keep trying when it is back.', { timeout: 10_000 });
  w.offline = false;
  await expect(alert).toHaveCount(0, { timeout: 10_000 });

  // Sent from another number: plain words, still waiting.
  w.state = 'wrong_number';
  await expect(alert).toHaveText('We got your message from a different number. Send it from the WhatsApp on +91 90000 00001.', { timeout: 10_000 });
  await shot(page, 'verify-phone-wrong-number');
  // The message was changed (sent from the right number, but no code in it).
  w.state = 'waiting';
  w.hint = 'no_code';
  await expect(alert).toHaveText('We could not find the code in your message. Tap "Open WhatsApp again" and send it without changes.', { timeout: 10_000 });
  await shot(page, 'verify-phone-changed-message');
  expect(resets).toEqual([]);

  // The message arrives: "Number checked", then the new PIN.
  w.hint = null;
  w.state = 'verified';
  await expect(forgot.getByRole('status')).toContainText('Number verified', { timeout: 10_000 });
  await expect(forgot.getByRole('status')).toContainText('+91 90000 00001 is yours.');
  await expect(forgot.getByRole('heading', { name: 'Send the message in WhatsApp' })).toHaveCount(0);
  const pollsAtDone = w.polls;
  await shot(page, 'verify-phone-checked');
  // Negative: an easy PIN is caught here, nothing sent.
  await forgot.getByLabel('Choose a new 6-digit PIN').fill('123456');
  await forgot.getByLabel('Type the PIN again').fill('123456');
  await forgot.getByRole('button', { name: 'Save new PIN' }).click();
  await expect(alert).toHaveText('Don’t use digits in order, like 123456 or 654321. Pick a PIN that is hard to guess.');
  expect(resets).toEqual([]);
  await forgot.getByLabel('Choose a new 6-digit PIN').fill('314159');
  await forgot.getByLabel('Type the PIN again').fill('314159');
  // R-1366 (C-55): the server saves the PIN, and then the internet goes before the answer comes. The next tap signs in with
  // the new PIN. Before, it said "This verification has run out", and the person had to begin again.
  resets.loseAnswer = true;
  await forgot.getByRole('button', { name: 'Save new PIN' }).click();
  await expect(alert).toContainText('Can’t reach the internet.');
  await forgot.getByRole('button', { name: 'Save new PIN' }).click();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15_000 });
  expect(resets).toHaveLength(1);
  expect(resets[0].p_pin).toBe('314159');
  expect(resets[0].p_proof).toMatch(/^v1\.pin\.9000000001\./);
  expect(server.people.get(OWNER_TEN).pin).toBe('314159');
  // Asking stopped once the number was checked.
  await page.waitForTimeout(3000);
  expect(w.polls).toBe(pollsAtDone);
});

test('R-1366, phone: the PIN was saved but the answer was lost; another PIN after that needs a new check', async ({ page }) => {
  const { w, server, resets } = await signedOutOwner(page);
  const forgot = await openForgot(page);
  await forgot.getByLabel('Your mobile number').fill(OWNER_PHONE);
  await forgot.getByRole('button', { name: 'Verify with WhatsApp' }).click();
  await see(forgot.getByRole('heading', { name: 'Send the message in WhatsApp' }));
  w.state = 'verified';
  await expect(forgot.getByRole('status')).toContainText('Number verified', { timeout: 10_000 });
  await forgot.getByLabel('Choose a new 6-digit PIN').fill('314159');
  await forgot.getByLabel('Type the PIN again').fill('314159');
  resets.loseAnswer = true;
  await forgot.getByRole('button', { name: 'Save new PIN' }).click();
  await expect(forgot.getByRole('alert')).toContainText('Can’t reach the internet.');
  // Now a different PIN: the check is used up, so the page says it and starts again. The first PIN stays.
  await forgot.getByLabel('Choose a new 6-digit PIN').fill('271828');
  await forgot.getByLabel('Type the PIN again').fill('271828');
  await forgot.getByRole('button', { name: 'Save new PIN' }).click();
  await expect(forgot.getByRole('alert')).toHaveText('This verification has run out. Tap "Verify with WhatsApp" to verify your number again.');
  await see(forgot.getByRole('button', { name: 'Verify with WhatsApp' }));
  expect(server.people.get(OWNER_TEN).pin).toBe('314159');
  expect(resets).toHaveLength(2);
});

test('Verify with WhatsApp, phone: the code runs out, too many tries, a different number', async ({ page }) => {
  const { w, resets } = await signedOutOwner(page);
  const forgot = await openForgot(page);
  const alert = forgot.getByRole('alert');

  // Too many tries: the Worker's limit, in plain words; nothing waits.
  w.startError = { status: 429, body: { error: 'TOO_MANY' } };
  await forgot.getByLabel('Your mobile number').fill(OWNER_PHONE);
  await forgot.getByRole('button', { name: 'Verify with WhatsApp' }).click();
  await expect(alert).toHaveText('Too many tries for this number. Wait an hour, then try again.');
  await expect(forgot.getByRole('heading', { name: 'Send the message in WhatsApp' })).toHaveCount(0);
  w.startError = { status: 429, body: { error: 'TOO_SOON', retryAfter: 42 } };
  await forgot.getByRole('button', { name: 'Verify with WhatsApp' }).click();
  await expect(alert).toHaveText('You tapped "Verify with WhatsApp" a moment ago. Wait 42 seconds, then try again.');

  // Start; then 10 minutes pass with no message: the code has run out, on the page's own clock.
  await forgot.getByRole('button', { name: 'Verify with WhatsApp' }).click();
  await expect(forgot.getByRole('heading', { name: 'Send the message in WhatsApp' })).toBeVisible();
  await wait(page, 10 * 60_000 + 3000);
  await expect(alert).toHaveText('This code has run out. Tap "Verify with WhatsApp" to get a new one.', { timeout: 10_000 });
  await expect(forgot.getByRole('link', { name: /Open WhatsApp/ })).toHaveCount(0);
  await shot(page, 'verify-phone-expired');
  const pollsAtEnd = w.polls;
  await page.waitForTimeout(3000);
  expect(w.polls, 'no asking after the code ran out').toBe(pollsAtEnd);
  // Get a new one: same number, a new start.
  const starts = w.starts.length;
  await forgot.getByRole('button', { name: 'Verify with WhatsApp' }).click();
  await expect.poll(() => w.starts.length).toBe(starts + 1);
  await expect(forgot.getByRole('heading', { name: 'Send the message in WhatsApp' })).toBeVisible();
  await expect(alert).toHaveCount(0);

  // The Worker says expired too (a replaced or cleaned-up code).
  w.state = 'expired';
  await expect(alert).toHaveText('This code has run out. Tap "Verify with WhatsApp" to get a new one.', { timeout: 10_000 });

  // Too many messages from other numbers.
  await forgot.getByRole('button', { name: 'Verify with WhatsApp' }).click();
  await expect(forgot.getByRole('heading', { name: 'Send the message in WhatsApp' })).toBeVisible();
  w.state = 'too_many';
  await expect(alert).toHaveText('Too many tries for this number. Wait an hour, then try again.', { timeout: 10_000 });
  await shot(page, 'verify-phone-too-many');

  // "Use a different number": back to the number box, the typed number kept.
  await forgot.getByRole('button', { name: 'Use a different number' }).click();
  await expect(forgot.getByLabel('Your mobile number')).toHaveValue(OWNER_PHONE.replace(/ /g, '')); // R-580: the box keeps only the 10 digits
  await expect(forgot.getByRole('button', { name: 'Verify with WhatsApp' })).toBeVisible();
  await forgot.getByRole('button', { name: 'Back to sign in' }).click();
  await expect(page.getByRole('form', { name: 'Forgot your PIN?' })).toHaveCount(0);
  expect(resets).toEqual([]);
});

test('Verify with WhatsApp, computer: a QR code to scan with the phone, then the new PIN', async ({ page }) => {
  const { w, resets } = await signedOutOwner(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  const forgot = await openForgot(page);
  let popups = 0;
  page.on('popup', () => popups++);
  await forgot.getByLabel('Your mobile number').fill(OWNER_PHONE);
  await forgot.getByRole('button', { name: 'Verify with WhatsApp' }).click();
  await expect(forgot.getByRole('img', { name: 'QR code that opens WhatsApp with the message ready' })).toBeVisible();
  await expect(forgot.getByRole('heading', { name: 'Scan with the phone that has +91 90000 00001' })).toBeVisible();
  await expect(forgot).toContainText('1. Open the camera on that phone and point it at the code.');
  await expect(forgot).toContainText('3. This page turns green by itself.');
  await expect(forgot.getByRole('status')).toContainText(/Waiting for your message\. The code works for (10:00|9:\d\d) more minutes\./);
  await expect(forgot).toContainText(`No camera? Send "MettleUp code ${CODE}" to +91 90000 99999 on WhatsApp.`);
  await shot(page, 'verify-computer-qr');
  expect(popups, 'a computer shows the QR code; it does not open WhatsApp').toBe(0);

  w.state = 'verified';
  await expect(forgot.getByRole('status')).toContainText('Number verified', { timeout: 10_000 });
  await expect(forgot.getByRole('img', { name: 'QR code that opens WhatsApp with the message ready' })).toHaveCount(0);
  await forgot.getByLabel('Choose a new 6-digit PIN').fill('314159');
  await forgot.getByLabel('Type the PIN again').fill('314159');
  await shot(page, 'verify-computer-checked');
  await forgot.getByRole('button', { name: 'Save new PIN' }).click();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15_000 });
  expect(resets[0].p_proof).toMatch(/^v1\.pin\.9000000001\./);
});

for (const size of ['phone', 'computer']) {
  test(`Verify with WhatsApp, ${size}: Set up a new gym checks the number first`, async ({ page }) => {
    if (size === 'computer') await page.setViewportSize({ width: 1280, height: 900 });
    const w = await fakeWorker(page);
    const server = await openApp(page);
    server.pinServer = true;
    await page.getByRole('button', { name: 'Set up a new gym', exact: true }).click();
    const start = page.locator('form').filter({ has: page.getByRole('checkbox') });
    await start.getByLabel('Gym name').fill('Shakti Gym');
    await start.getByLabel('Your name').fill('Ramesh Sharma');
    await start.getByLabel('Your mobile number').fill(OWNER_PHONE);
    await expect(start).toContainText('You sign in with this number. You verify it by sending us one WhatsApp message. It is free.');
    await fillNewPin(start, '271828');
    await expect(start.getByRole('button', { name: 'Create my gym' })).toHaveCount(0);
    // Negative: the terms box first; the Worker is not asked.
    await start.getByRole('button', { name: 'Verify with WhatsApp' }).click();
    await expect(start.getByRole('alert')).toHaveText('Tick the box to agree to the terms. Then tap “Verify with WhatsApp”.');
    expect(w.starts).toEqual([]);
    await start.getByRole('checkbox', { name: /I agree to the MettleUp terms and the data agreement/ }).check();

    const popup = size === 'phone' ? page.waitForEvent('popup') : null;
    await start.getByRole('button', { name: 'Verify with WhatsApp' }).click();
    if (popup) expect((await popup).url()).toBe(WA_LINK);
    expect(w.starts).toEqual([{ phone: OWNER_TEN, purpose: 'signup', website: '' }]);
    if (size === 'phone') await expect(start.getByRole('heading', { name: 'Send the message in WhatsApp' })).toBeVisible();
    else await expect(start.getByRole('img', { name: 'QR code that opens WhatsApp with the message ready' })).toBeVisible();
    expect(server.calls).not.toContain('gym_create_online');
    await shot(page, `verify-${size}-signup-waiting`);
    if (size === 'phone') await expectFitsPhone(page, 'on Set up a new gym while waiting for the message');

    w.state = 'verified';
    await expect(start.getByRole('status')).toContainText('+91 90000 00001 is yours.', { timeout: 10_000 });
    await shot(page, `verify-${size}-signup-checked`);
    expect(server.calls).not.toContain('gym_create_online');
    await start.getByRole('button', { name: 'Create my gym' }).click();
    await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15_000 });
    await closeGymReady(page);
    const made = server.log.filter((c) => c.fn === 'gym_create_online').at(-1);
    expect(made.args.p_phone).toBe(OWNER_TEN);
    expect(made.args.p_phone_proof).toMatch(/^v1\.signup\.9000000001\./);
    expect(w.starts).toHaveLength(1);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// R-1329: back at the panel after the 10 minutes of the code. The page asks again, and a message that came in time counts
// for 17 minutes (a new PIN: 10). `clockTo` moves the page's clock; the test itself says when an answer comes, so nothing
// here depends on how fast the computer is. "Old page" = the panel before 49c1c1852.

const MIN = 60_000;
const RAN_OUT = 'This code has run out. Tap "Verify with WhatsApp" to get a new one.';
const TOO_MANY = 'Too many tries for this number. Wait an hour, then try again.';
const NO_NET_WAITING = 'Can’t reach the internet. We keep trying when it is back.';
const NO_NET_START = 'Can’t reach the internet. Check the connection and try again.';

/** The two places that verify a number. `next`: the button of the card after it. `lateMin`: just too late, after the end. */
const PIN = {
  name: 'Forgot your PIN?',
  file: 'pin',
  next: 'Save new PIN',
  lateMin: 11,
  async fill(page) {
    const card = await openForgot(page);
    await card.getByLabel('Your mobile number').fill(OWNER_PHONE);
    return card;
  },
};
const NEW_GYM = {
  name: 'Set up a new gym',
  file: 'gym',
  next: 'Create my gym',
  lateMin: 18,
  async fill(page) {
    await page.getByRole('button', { name: 'Set up a new gym', exact: true }).click();
    const card = page.locator('form').filter({ has: page.getByRole('checkbox') });
    await card.getByLabel('Gym name').fill('Shakti Gym');
    await card.getByLabel('Your name').fill('Ramesh Sharma');
    await card.getByLabel('Your mobile number').fill(OWNER_PHONE);
    await fillNewPin(card, '271828');
    await card.getByRole('checkbox', { name: /I agree to the MettleUp terms and the data agreement/ }).check();
    return card;
  },
};

/** An answer that comes when the test says so: `promise` for the fake Worker, `open(answer)` for the test. */
function gate() {
  let open;
  const promise = new Promise((done) => (open = done));
  return { promise, open };
}
const NEVER = new Promise(() => {});

const pageNow = (page) => page.evaluate(() => Date.now());
const to = (page, ms) => clockTo(page, new Date(ms).toISOString());

/** The person leaves the page (WhatsApp is in front) or comes back. `also`: more window events in the same moment. */
const front = (page, hidden, ...also) =>
  page.evaluate(([h, names]) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
    for (const name of names) window.dispatchEvent(new Event(name));
  }, [hidden, also]);

/** From now on: did these words ever stand on the page, also for a moment? */
async function listenFor(page, words) {
  await page.evaluate((w) => {
    window.__said = document.body.textContent.includes(w);
    new MutationObserver(() => {
      if (document.body.textContent.includes(w)) window.__said = true;
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }, words);
  return () => page.evaluate(() => window.__said);
}

/** A new code on the card, on a computer (the QR code, no WhatsApp window) or on a phone. `end` = the end of the code. */
async function begin(page, form, { phone = false } = {}) {
  if (!phone) await page.setViewportSize({ width: 1280, height: 900 });
  const w = await fakeWorker(page);
  const server = await openApp(page);
  server.pinServer = true;
  const card = await form.fill(page);
  const ui = {
    verify: card.getByRole('button', { name: 'Verify with WhatsApp', exact: true }),
    waiting: card.getByRole('heading', { name: phone ? 'Send the message in WhatsApp' : 'Scan with the phone that has +91 90000 00001' }),
    ranOut: card.getByText(RAN_OUT),
    next: card.getByRole('button', { name: form.next, exact: true }),
  };
  await ui.verify.click();
  await see(ui.waiting);
  return { w, card, end: w.ends[1], ...ui };
}

const picture = (page, name) => page.screenshot({ path: `${DIR}/${name}.png`, fullPage: true, animations: 'disabled' });

for (const form of [PIN, NEW_GYM]) {
  // Old page: a return in minute 12 said "This code has run out" and asked nothing.
  test(`R-1329 panel, phone, ${form.name}: back in minute 12, the message came in time: the next card opens`, async ({ page }) => {
    const { w, card, end, next } = await begin(page, form, { phone: true });
    const ranOutSaid = await listenFor(page, RAN_OUT);
    await front(page, true);
    await to(page, end + 2 * MIN);
    const before = w.polls;
    w.state = 'verified'; // the message came while WhatsApp was in front
    await front(page, false);
    await see(next);
    await see(card.getByText('Number verified'));
    expect(await ranOutSaid(), '"run out" never shows').toBe(false);
    expect(w.polls, 'one question is enough').toBe(before + 1);
    await expectFitsPhone(page, 'after a late return');
    await picture(page, `r1329-${form.file}-late-verified-phone`);
  });

  // Old page: after this "waiting" it asked nothing more and said "run out".
  test(`R-1329 panel, ${form.name}: a question on the way at the end of the code says "waiting": the next one brings the proof`, async ({ page }) => {
    const { w, end, next } = await begin(page, form);
    const ranOutSaid = await listenFor(page, RAN_OUT);
    const crossing = gate();
    let atEnd = 0;
    w.answer = (q) => {
      if (q.left > 30_000) return 'waiting';
      atEnd += 1;
      return atEnd === 1 ? crossing.promise : 'verified';
    };
    await to(page, end - 2000); // the question that is due leaves in this jump, 2 seconds before the end
    await expect.poll(() => atEnd).toBe(1);
    await expect.poll(async () => (await pageNow(page)) - end, { timeout: 20_000 }).toBeGreaterThan(200);
    crossing.open('waiting');
    await see(next);
    expect(atEnd).toBe(2);
    expect(await ranOutSaid()).toBe(false);
  });

  // Old page: no question after the end; and the old red line stood on the new card until its first answer.
  test(`R-1329 panel, ${form.name}: no message: one late question, then "run out"; a new code shows at once`, async ({ page }) => {
    const { w, end, verify, waiting, ranOut } = await begin(page, form);
    w.answer = (q) => (q.n === 1 ? 'waiting' : NEVER); // the first answer about the new code never comes
    await to(page, end + 1000);
    await see(ranOut);
    const late = () => w.asked.filter((q) => q.n === 1 && q.left <= 0).length;
    expect(late(), 'one question after the end').toBe(1);
    // A real answer is final: no more questions, also not after a return.
    await front(page, true);
    await front(page, false, 'focus');
    await wait(page, 10_000);
    expect(late()).toBe(1);
    await picture(page, `r1329-${form.file}-ran-out-computer`);

    await verify.click();
    await see(waiting);
    await expect(ranOut).toHaveCount(0);
    await picture(page, `r1329-${form.file}-new-code-computer`);
  });

  // Old page: the buttons said "Please wait…" until the hanging start ended, and then WhatsApp opened with the old number's message.
  test(`R-1329 panel, phone, ${form.name}: "Use a different number" while a new start hangs: the button works at once, no WhatsApp opens`, async ({ page }) => {
    const { w, card, end, verify, waiting, ranOut } = await begin(page, form, { phone: true });
    await page.evaluate(() => {
      const real = window.open;
      window.__opens = 0;
      window.open = (...a) => {
        window.__opens += 1;
        return real.apply(window, a);
      };
    });
    const opens = () => page.evaluate(() => window.__opens);
    await to(page, end + 1000);
    await see(ranOut);
    const hanging = gate();
    w.startAnswer = (n) => (n === 2 ? hanging.promise : 'ok');
    await verify.click();
    await expect.poll(() => w.starts.length).toBe(2);
    await card.getByRole('button', { name: 'Use a different number' }).click();
    await see(verify);
    await expect(verify).toBeEnabled();
    await expect(card.getByText('Please wait…')).toHaveCount(0);
    // The hanging start gets its answer now: it changes nothing.
    hanging.open('ok');
    await wait(page, 3000);
    await expect(waiting).toHaveCount(0);
    expect(await opens(), 'the dropped start opens nothing').toBe(0);
    await see(verify);
    await verify.click();
    await expect.poll(() => w.starts.length).toBe(3);
    await see(waiting);
    expect(await opens(), 'a start that is wanted opens WhatsApp').toBe(1);
  });

  // Old page: no late question, so the good answer never came.
  test(`R-1329 panel, ${form.name}: a tap on the button while the late question runs, the old good answer comes first`, async ({ page }) => {
    const { w, card, end, verify, waiting, ranOut, next } = await begin(page, form);
    const old = gate();
    const fresh = gate();
    w.answer = (q) => (q.n === 1 && q.left <= 0 ? old.promise : 'waiting');
    w.startAnswer = (n) => (n === 2 ? fresh.promise : 'ok');
    await front(page, true);
    await to(page, end + 2 * MIN);
    await front(page, false);
    await see(ranOut, { timeout: 20_000 }); // 5 seconds with no answer
    await verify.click();
    await expect.poll(() => w.starts.length).toBe(2);
    old.open('verified');
    await see(next, { timeout: 20_000 });
    await expect(next).toBeEnabled();
    // The new code comes now: it changes nothing.
    fresh.open('ok');
    await wait(page, 3000);
    await see(next);
    await expect(waiting).toHaveCount(0);
    await expect(card.getByRole('alert')).toHaveCount(0);
  });

  // Old page: the failed start took the card away, and no late question ran.
  test(`R-1329 panel, ${form.name}: the same tap with no internet: the card and its button stay, a good old answer still counts`, async ({ page }) => {
    const { w, card, end, verify, ranOut, next } = await begin(page, form);
    const old = gate();
    w.answer = (q) => (q.n === 1 && q.left <= 0 ? old.promise : 'waiting');
    w.startAnswer = (n) => (n === 2 ? 'lost' : 'ok');
    await front(page, true);
    await to(page, end + 2 * MIN);
    await front(page, false);
    await see(ranOut, { timeout: 20_000 });
    await verify.click();
    await see(card.getByText(NO_NET_START));
    await see(ranOut);
    await see(verify);
    await expect(verify).toBeEnabled();
    await picture(page, `r1329-${form.file}-start-failed-computer`);
    old.open('verified');
    await see(next, { timeout: 20_000 });
    await expect(next).toBeEnabled();
    await expect(card.getByRole('alert')).toHaveCount(0);
  });

  // Guards an existing behaviour (green on the old page too, which never asked after the end): too late stays too late.
  test(`R-1329 panel, ${form.name}: back ${form.lateMin} minutes after the end: "run out" and no question`, async ({ page }) => {
    const { w, end, ranOut, next } = await begin(page, form);
    await front(page, true);
    await to(page, end + form.lateMin * MIN);
    const before = w.polls;
    w.state = 'verified'; // a question would open the next card
    await front(page, false);
    await see(ranOut);
    await wait(page, 10_000);
    expect(w.polls).toBe(before);
    await expect(next).toHaveCount(0);
  });
}

// Old page (all the tests below, but where a line says otherwise): it asked nothing after the end of the code.
test('R-1329 panel: the page is open, the first late answer is lost, the second one brings the proof', async ({ page }) => {
  const { w, end, next } = await begin(page, PIN);
  let late = 0;
  w.answer = (q) => {
    if (q.left > 0) return 'waiting';
    late += 1;
    return late === 1 ? 'lost' : 'verified';
  };
  await to(page, end + 1000);
  await see(next, { timeout: 20_000 });
  expect(late).toBe(2);
});

test('R-1329 panel: focus and the return come in the same moment, the first late answer is lost: one question, then the next', async ({ page }) => {
  const { w, end, next } = await begin(page, PIN);
  let late = 0;
  w.answer = (q) => {
    if (q.left > 0) return 'waiting';
    late += 1;
    return late === 1 ? 'lost' : 'verified';
  };
  await front(page, true);
  await to(page, end + 2 * MIN);
  await front(page, false, 'focus');
  await see(next, { timeout: 20_000 });
  expect(late, 'two events, one question; then the second one').toBe(2);
});

// The limit: the server gives the same proof for 2 minutes only. So this helps a question that never reached the server (here);
// when the server answered and only its answer was lost, the proof is gone after 2 minutes and the person starts again.
test('R-1329 panel: the late questions never reached the server, back again 3 minutes later: it asks at once', async ({ page }) => {
  const { w, end, ranOut, next } = await begin(page, PIN);
  let good = false;
  w.answer = () => (good ? 'verified' : 'lost');
  await front(page, true);
  await to(page, end + 2 * MIN);
  await front(page, false);
  await see(ranOut, { timeout: 20_000 });
  await front(page, true);
  await to(page, end + 5 * MIN);
  const before = w.polls;
  good = true;
  await front(page, false);
  await see(next);
  expect(w.polls).toBe(before + 1);
});

for (const [minute, what] of [[13, 'while it still asks'], [16, 'after it stopped asking']]) {
  test(`R-1329 panel: back late with no internet, the internet comes in minute ${minute}, ${what}`, async ({ page }) => {
    const { w, end, ranOut, next } = await begin(page, PIN);
    let net = false;
    w.answer = () => (net ? 'verified' : 'lost');
    await front(page, true);
    await to(page, end + 2 * MIN);
    // When the red line comes, on the page's own clock: after 5 seconds (a slow computer gets 2 more).
    await page.evaluate((words) => {
      window.__said = 0;
      new MutationObserver(() => {
        if (!window.__said && document.body.innerText.includes(words)) window.__said = Date.now();
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
      window.__back = Date.now();
    }, RAN_OUT);
    await front(page, false);
    await see(ranOut, { timeout: 20_000 });
    expect(await page.evaluate(() => window.__said - window.__back)).toBeLessThanOrEqual(7000);
    await to(page, end + (minute - 10) * MIN);
    if (minute === 16) {
      // The 2 minutes of asking are over: silence.
      await wait(page, 6000);
      const before = w.polls;
      await wait(page, 30_000);
      expect(w.polls).toBe(before);
    }
    net = true;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await see(next);
  });
}

// Guards an existing behaviour: the proof went to a page that is gone (its answer was lost), so this one starts again.
test('R-1329 panel: back late, but the proof was given more than 2 minutes ago: "run out", the button, and no more questions', async ({ page }) => {
  const { w, card, end, ranOut } = await begin(page, PIN);
  w.answer = (q) => (q.left > 0 ? 'waiting' : 'given');
  await front(page, true);
  await to(page, end + 2 * MIN);
  await front(page, false);
  await see(ranOut);
  await see(card.getByRole('button', { name: 'Verify with WhatsApp' }));
  const before = w.polls;
  await wait(page, 10_000);
  expect(w.polls).toBe(before);
});

test('R-1329 panel: "too many tries" in the late time stays, also after 5 seconds', async ({ page }) => {
  const { w, card, end, ranOut } = await begin(page, PIN);
  w.answer = (q) => (q.left > 0 ? 'waiting' : 'too_many');
  await to(page, end + 1000);
  await see(card.getByText(TOO_MANY));
  const before = w.polls;
  await wait(page, 6000);
  await see(card.getByText(TOO_MANY));
  await expect(ranOut).toHaveCount(0);
  expect(w.polls).toBe(before);
});

// Old page: the hanging question blocked every new one, for ever.
test('R-1329 panel: a question hangs, the person comes back in the middle of it: a new question leaves at once', async ({ page }) => {
  const { w, next } = await begin(page, PIN);
  w.answer = () => (w.asked.length === 1 ? NEVER : 'verified');
  await expect.poll(() => w.asked.length, { timeout: 20_000 }).toBe(1);
  // A return within 1 second of a question asks nothing new, so first let that second pass.
  await expect.poll(async () => (await pageNow(page)) - w.asked[0].at, { timeout: 20_000 }).toBeGreaterThan(1200);
  await front(page, true);
  await front(page, false);
  await see(next);
  expect(w.asked).toHaveLength(2);
  expect(w.asked[1].at - w.asked[0].at, 'before our own end of 15 seconds').toBeLessThan(15_000);
});

// Old page: the same.
test('R-1329 panel: a question with no answer for 15 seconds ends, the next one counts, and nobody reads "no internet"', async ({ page }) => {
  const { w, next } = await begin(page, PIN);
  const noNetSaid = await listenFor(page, NO_NET_WAITING);
  w.answer = () => (w.asked.length === 1 ? NEVER : 'verified');
  await expect.poll(() => w.asked.length, { timeout: 20_000 }).toBe(1);
  await wait(page, 15_000);
  await see(next, { timeout: 20_000 });
  expect(await noNetSaid()).toBe(false);
});

// Old page: red at "a question after the end"; the rest guards an existing behaviour.
test('R-1329 panel: the new code is there, then a late good answer for the old code: nothing changes', async ({ page }) => {
  const { w, end, verify, waiting, ranOut, next } = await begin(page, PIN);
  const old = gate();
  w.answer = (q) => (q.n === 1 && q.left <= 0 ? old.promise : 'waiting');
  await front(page, true);
  await to(page, end + 2 * MIN);
  await front(page, false);
  await see(ranOut, { timeout: 20_000 });
  expect(w.asked.some((q) => q.n === 1 && q.left <= 0), 'a question after the end').toBe(true);
  await verify.click();
  await see(waiting);
  old.open('verified');
  await wait(page, 3000);
  await see(waiting);
  await expect(next).toHaveCount(0);
});
