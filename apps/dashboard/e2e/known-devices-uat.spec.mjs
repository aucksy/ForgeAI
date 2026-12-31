// R-1188 (supabase 0193): known devices, driven like a person in two or three browsers at the same time. The gym server
// is support.mjs FakeServer (its knownDevices answers the five calls; `server.browser` says known or unknown, and
// `server.clockOn` moves the server's clock); the MettleUp Worker (/api/phone-code/*) and wa.me are pretend, as in
// whatsapp-verify-uat.spec.mjs. HQ is the real page (apps/hq/public) with a pretend Worker, as in hq-webpage-uat.spec.mjs.
// Fake numbers only.
//
// Pictures: e2e/.results/uat/r1188-*.png, each state at 390 x 844 and 1280 x 900 in light and dark, and at 360 x 800 dark
// (the owner's phone); "-hi" is Hinglish. The thing that the picture is about is always in view.
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { expect, test } from '@playwright/test';

import { DESK, NOW, OWNER, PHONE, SIGN_IN_CODE, fixClock, installAlertInbox, open, openApp, see, settle, sheet, signIn, typeSignIn, wait } from './support.mjs';
import { openTodayRow } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const ten = (phone) => phone.replace(/\D/g, '');
const OWNER_TEN = ten(OWNER.phone);
const DESK_TEN = ten(DESK.phone);
const SECOND = { name: 'Asha Mehta', phone: '98290 77777', pin: '505172' };
const DESK_PIN = '424261';
const NEW_PIN = '314159';
const HOUR = 3_600_000;
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
const SIGNED_OUT_WORDS = 'You were signed out of this gym.';

// Asked at the shared NOW (10:00 in India): it starts 24 hours later and can be used for 48 hours.
const ASKED = '17 Oct, 10:00 am';
const STARTS = '18 Oct, 10:00 am';
const ENDS = '20 Oct, 10:00 am';

// ---------------------------------------------------------------- pictures

const LOOKS = [
  { id: '360-dark', width: 360, height: 800, theme: 'dark' },
  { id: '390-dark', width: 390, height: 844, theme: 'dark' },
  { id: '390-light', width: 390, height: 844, theme: 'light' },
  { id: '1280-dark', width: 1280, height: 900, theme: 'dark' },
  { id: '1280-light', width: 1280, height: 900, theme: 'light' },
];

const themeOf = (page) => page.evaluate(() => document.documentElement.dataset.theme ?? 'dark');

/** Dark or light by the panel's own switch: the colours are values on the page, so a changed name alone shows dark. */
async function colours(page, mode) {
  if ((await themeOf(page)) === mode) return;
  await choose(page, mode === 'light' ? 'Light' : 'Dark');
  expect(await themeOf(page)).toBe(mode);
}

/** One picture with `thing` in view; a thing taller than the screen gets a picture of the whole page. */
async function picture(page, name, thing, look) {
  await page.setViewportSize({ width: look.width, height: look.height });
  await colours(page, look.theme);
  await see(thing);
  const box = await thing.first().boundingBox();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(wide, `${name}: nothing wider than the screen`).toBeLessThanOrEqual(look.width + 1);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${DIR}/r1188-${name}.png`, fullPage: (box?.height ?? 0) > look.height - 160 });
}

/** A choice in "Screen and language": English, Hinglish, Dark or Light, by events, so it also works under an open sheet. The page is drawn again; nothing is lost. */
async function choose(page, name) {
  await page.waitForTimeout(250); // after a new size the page changes between its phone and computer form: the menu comes or goes
  const menu = page.getByRole('button', { name: 'Screen and language' });
  const radio = page.getByRole('radio', { name, exact: true }).first();
  const fast = { timeout: 1_000 };
  await expect(async () => {
    if ((await radio.count()) === 0) await menu.dispatchEvent('click', {}, fast);
    await radio.dispatchEvent('click', {}, fast);
  }).toPass({ timeout: 15_000 });
  if ((await menu.count()) > 0 && (await radio.count()) > 0) await menu.dispatchEvent('click', {}, fast);
}

/** Every look of one state, and two of them in Hinglish; then the page is as it was. */
async function pictures(page, name, thing, { hinglish = true, light = true } = {}) {
  const size = page.viewportSize();
  const theme = await themeOf(page);
  for (const look of LOOKS) if (light || look.theme === theme) await picture(page, `${name}-${look.id}`, thing, look);
  if (hinglish) {
    for (const look of [LOOKS[0], LOOKS[3]]) {
      await page.setViewportSize({ width: look.width, height: look.height });
      await page.waitForTimeout(200); // the page changes between its phone and computer form
      await choose(page, 'Hinglish');
      await picture(page, `${name}-${look.id}-hi`, thing, look);
      await choose(page, 'English');
    }
  }
  await page.setViewportSize(size);
  await colours(page, theme);
}

// ---------------------------------------------------------------- browsers and people

// Several browsers and many pictures in one journey.
test.beforeEach(() => test.setTimeout(180_000));

const opened = [];
test.afterEach(async () => {
  for (const context of opened.splice(0)) await context.close().catch(() => {});
});

/** "Verify with WhatsApp" is on and every message arrives at once: the number that was typed is verified. */
async function fakeWhatsApp(page) {
  let phone = '';
  await page.route('**/api/phone-code/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (path.endsWith('/phone-code/status')) return json({ available: true, mode: 'inbound' });
    if (path.endsWith('/inbound/start')) {
      phone = (route.request().postDataJSON() ?? {}).phone;
      const now = await page.evaluate(() => Date.now());
      return json({ ok: true, id: '0b8c1c1e-1111-4222-8333-000000001188', code: '482913', waNumber: '919000099999', waText: 'MettleUp code 482913', expiresAt: now + 10 * 60_000 });
    }
    if (path.endsWith('/inbound/status')) {
      return json({ ok: true, state: 'verified', proof: `v1.pin.${phone}.1793000000.${'a'.repeat(32)}.${'f'.repeat(64)}`, expiresAt: 1793000000000 });
    }
    return route.fulfill({ status: 404, body: '{}' });
  });
  await page.context().route('https://wa.me/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp</p>' }));
}

/** Another browser with its own storage, on Welcome. */
async function otherBrowser(browser, server) {
  const context = await browser.newContext({ ...PHONE, userAgent: ANDROID, baseURL: test.info().project.use.baseURL });
  opened.push(context);
  const page = await context.newPage();
  await fakeWhatsApp(page);
  await openApp(page, { server });
  return page;
}

/** The gym: its owner signed in on `page`; a second owner and a front desk person with PINs, signed in nowhere. */
async function gym(page, { ownerPin = OWNER.pin } = {}) {
  await fakeWhatsApp(page);
  const server = await openApp(page);
  server.pinServer = true;
  server.gym.name = OWNER.gym;
  server.addPerson({ name: OWNER.name, phone: OWNER_TEN, role: 'owner', code: null, pin: OWNER.pin });
  server.addPerson({ name: SECOND.name, phone: ten(SECOND.phone), role: 'owner', code: null, pin: SECOND.pin });
  server.addPerson({ name: DESK.name, phone: DESK_TEN, role: 'staff', code: null, pin: DESK_PIN });
  await signIn(page, OWNER.phone, OWNER.pin);
  await expect.poll(() => server.marks.size, { message: 'the panel tells the gym server about this browser' }).toBe(1);
  server.people.get(OWNER_TEN).pin = ownerPin;
  return server;
}

/** Forgot your PIN? -> the number is verified -> a new PIN -> Save new PIN. */
async function askNewPin(page, phone, pin = NEW_PIN) {
  await page.getByRole('button', { name: 'Forgot your PIN?', exact: true }).click();
  const forgot = page.getByRole('form', { name: 'Forgot your PIN?' });
  await forgot.getByLabel('Your mobile number').fill(phone);
  const popup = page.waitForEvent('popup');
  await forgot.getByRole('button', { name: 'Verify with WhatsApp' }).click();
  await (await popup).close();
  await expect(forgot.getByRole('status')).toContainText('Number verified', { timeout: 10_000 });
  await forgot.getByLabel('Choose a new 6-digit PIN').fill(pin);
  await forgot.getByLabel('Type the PIN again').fill(pin);
  await forgot.getByRole('button', { name: 'Save new PIN' }).click();
}

const waitingPage = (page) => page.getByTestId('new-pin-waiting');

/** Under a waiting PIN there is no other door: a locked-out owner made a second gym by mistake. "Need help?" stays. */
async function otherDoors(page, shown) {
  for (const name of ['Set up a new gym', 'Start demo']) await expect(page.getByRole('button', { name, exact: true }), name).toHaveCount(shown ? 1 : 0);
  for (const id of ['other-door', 'demo-start']) await expect(page.getByTestId(id), id).toHaveCount(shown ? 1 : 0);
  await expect(page.getByTestId('demo-without-shop'), 'only after a demo that did not start').toHaveCount(0);
}
const cards = (page) => page.getByTestId('new-pin-asks');
const card = (page, words) => cards(page).getByRole('alert').filter({ hasText: words });
const today = (page) => page.getByRole('heading', { name: 'Today', exact: true });
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const ASK_ME = 'Someone asks for a new PIN for your login. Was it you?';
const askOther = (name) => `Someone asks for a new PIN for ${name}. Is it ${name}?`;
const SURE = 'Let this phone or computer in?';
const STOPPED = 'Stopped. The new PIN will not work. If that was a mistake, ask again with “Forgot your PIN?”.';
const YOURS_WORKS = 'Your new PIN works now.';

/** The next look of the waiting page (every 5 seconds) and of the card (every 30 seconds). */
const nextLook = (page) => wait(page, 6_000);
const nextCard = (page) => wait(page, 31_000);

async function signOutHere(page) {
  await open(page, 'Staff & sign-in');
  await page.getByRole('button', { name: 'Sign out of this device' }).click();
  await sheet(page, 'Sign out of this device?').getByRole('button', { name: 'Sign out' }).click();
  await see(page.getByText('You are signed out of this device.'));
}

/** The page goes away and comes back to the front. */
async function leaveAndComeBack(page) {
  await page.evaluate(() => {
    const set = (hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event(hidden ? 'blur' : 'focus'));
    };
    set(true);
    set(false);
  });
}

// ---------------------------------------------------------------- the person who asks

test('R-1188 a phone where you signed in before: the new PIN works at once', async ({ page }) => {
  const server = await gym(page);
  await signOutHere(page);
  await askNewPin(page, OWNER.phone);
  await see(today(page), { timeout: 15_000 });
  expect(server.newPinCalls).toHaveLength(1);
  expect(server.newPinCalls[0].p_mark, 'the mark stays after signing out').toMatch(/^[0-9a-f]{64}$/);
  expect(server.newPins, 'nothing waits').toEqual([]);
  expect(server.people.get(OWNER_TEN).pin).toBe(NEW_PIN);
  await expect(cards(page)).toHaveCount(0);
});

test('R-1188 a new phone: the page says when the new PIN starts, and the faster ways', async ({ page, browser }) => {
  const server = await gym(page);
  const fresh = await otherBrowser(browser, server);
  await askNewPin(fresh, OWNER.phone);
  const w = waitingPage(fresh);
  await see(w.getByRole('heading', { name: 'Your new PIN is waiting' }));
  await expect(w).toContainText(`This phone or computer is new for your login. To keep your gym safe, your new PIN starts on ${STARTS}.`);
  await expect(w).toContainText('Your old PIN still works until then.');
  await expect(w).toContainText('1. Open MettleUp on a phone or computer where you are signed in. Tap “Yes, let it in”.');
  await expect(w).toContainText('2. Another owner of your gym can tap it too, or make you a sign-in code.');
  await expect(w).toContainText('3. Not signed in anywhere? Ask us to call you.');
  await expect(w.getByRole('link', { name: 'contact@mettleup.fit' })).toHaveAttribute('href', 'mailto:contact@mettleup.fit');
  await expect(w).toContainText(`You can close this page. Sign in with your new PIN between ${STARTS} and ${ENDS}.`);
  expect(server.people.get(OWNER_TEN).pin, 'the old PIN is still the PIN').toBe(OWNER.pin);
  const kept = await fresh.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  expect(kept, 'the new PIN is not kept in the browser').not.toContain(NEW_PIN);
  expect(kept, 'the key of the request is not kept in the browser').not.toContain(server.newPins[0].waitKey);
  await pictures(fresh, 'wait-owner', w);

  // R-1194: the call can be asked for here too, with the number already filled in (the form itself: r1194-call-me-uat.spec.mjs).
  await w.getByTestId('call-me-open').click();
  expect((await w.getByLabel('Mobile number you sign in with').inputValue()).replace(/\D/g, '')).toBe(OWNER_TEN);
  await pictures(fresh, 'wait-owner-call', w);
  await w.getByTestId('call-me-cancel').click();
  await see(w.getByTestId('call-me-open'));

  // No internet: it says so, keeps the words, and is right again by itself.
  server.offline.add('staff_new_pin_state');
  await nextLook(fresh);
  await expect(w.getByRole('status')).toHaveText('We cannot reach MettleUp. This page tries again by itself.');
  await expect(w).toContainText(STARTS);
  await pictures(fresh, 'wait-offline', w);
  server.offline.delete('staff_new_pin_state');
  await nextLook(fresh);
  await expect(w.getByRole('status')).toHaveCount(0);

  // The page is closed. The new PIN before its time: the words say when, and it is not a wrong try.
  await fresh.reload();
  await expect(w).toHaveCount(0);
  await typeSignIn(fresh, OWNER.phone, NEW_PIN);
  const alert = fresh.getByRole('alert');
  await expect(alert).toHaveText(
    `Your new PIN starts on ${STARTS}. Your old PIN works until then. Do you need it now? Tap “Yes, let it in” where you are signed in, ask another owner for a sign-in code, or tap “Forgot your PIN?” and ask us to call you.`,
  );
  expect(server.misses.size, 'not a wrong try').toBe(0);
  await pictures(fresh, 'signin-waits-owner', alert, { hinglish: false });
  await signIn(fresh, OWNER.phone, OWNER.pin);
});

test('R-1188 no old PIN: a sign-in code comes first', async ({ page, browser }) => {
  const server = await gym(page, { ownerPin: null });
  const fresh = await otherBrowser(browser, server);
  await askNewPin(fresh, OWNER.phone);
  const w = waitingPage(fresh);
  await see(w);
  await expect(w).toContainText('You have no PIN until then. The fastest way in is a sign-in code from an owner of your gym.');
  await expect(w).toContainText('1. Another owner of your gym can make you a sign-in code.');
  await expect(w).toContainText('2. Open MettleUp on a phone or computer where you are signed in.');
  await expect(w).not.toContainText('Your old PIN');
  await pictures(fresh, 'wait-owner-no-old-pin', w);
  await button(w, 'Back to sign in').click();
  await typeSignIn(fresh, OWNER.phone, NEW_PIN);
  await expect(fresh.getByRole('alert')).toHaveText(`Your new PIN starts on ${STARTS}. Do you need it now? Ask another owner for a sign-in code, or tap “Forgot your PIN?” and ask us to call you.`);

  // Stopped: no word about an old PIN that is not there.
  await askNewPin(fresh, OWNER.phone);
  await see(w);
  await nextCard(page);
  await button(card(page, ASK_ME), 'No, stop it').click();
  await expect(cards(page)).toContainText(STOPPED);
  await nextLook(fresh);
  await expect(w).toContainText('Your new PIN was stoppedIt was stopped on a phone or computer that is signed in. If you asked for the new PIN, get a sign-in code from an owner, or ask us to call you.');
  await see(w.getByTestId('call-me-open'));
});

test('R-1188 the front desk reads only about the gym owner', async ({ page, browser }) => {
  const server = await gym(page);
  const fresh = await otherBrowser(browser, server);
  await askNewPin(fresh, DESK.phone);
  const w = waitingPage(fresh);
  await see(w);
  await expect(w).toContainText('2. Your gym owner can tap it too, or make you a sign-in code.');
  await expect(w).not.toContainText('contact@mettleup.fit');
  await expect(w).not.toContainText('nother owner');
  await pictures(fresh, 'wait-desk', w);

  // Sign-in while it waits.
  await button(w, 'Back to sign in').click();
  await typeSignIn(fresh, DESK.phone, NEW_PIN);
  await expect(fresh.getByRole('alert')).toHaveText(
    `Your new PIN starts on ${STARTS}. Your old PIN works until then. Do you need it now? Tap “Yes, let it in” where you are signed in, or ask your gym owner for a sign-in code.`,
  );

  // The owner says No.
  await askNewPin(fresh, DESK.phone);
  await see(w);
  await nextCard(page);
  await button(card(page, askOther(DESK.name)), 'No, stop it').click();
  await nextLook(fresh);
  await expect(w).toHaveAttribute('data-state', 'stopped');
  await expect(w).toContainText('Your old PIN still works. If you asked for the new PIN, ask your gym owner for a sign-in code.');
  await expect(w).not.toContainText('contact@mettleup.fit');
  await otherDoors(fresh, false);
  await pictures(fresh, 'stopped-desk', w);

  // Not used in time.
  await button(w, 'Back to sign in').click();
  await otherDoors(fresh, true);
  await askNewPin(fresh, DESK.phone);
  await see(w);
  server.clockOn(73 * HOUR);
  await nextLook(fresh);
  await expect(w).toHaveAttribute('data-state', 'over');
  await otherDoors(fresh, false);
  await button(w, 'Back to sign in').click();
  await typeSignIn(fresh, DESK.phone, NEW_PIN);
  await expect(fresh.getByRole('alert')).toHaveText('This new PIN has ended, because it was not used in time. Tap “Forgot your PIN?” to set a new one, or ask your gym owner for a sign-in code.');
});

test('R-1188 the time comes while the page is open; the question then says that nobody used it; at the end it is over', async ({ page, browser }) => {
  const server = await gym(page);
  const fresh = await otherBrowser(browser, server);
  await askNewPin(fresh, OWNER.phone);
  const w = waitingPage(fresh);
  await see(w);
  server.clockOn(24 * HOUR - 60_000);
  await nextLook(fresh);
  await expect(w, 'one minute before').toHaveAttribute('data-state', 'waiting');
  await otherDoors(fresh, false);
  server.clockOn(60_000);
  await nextLook(fresh);
  await see(w.getByRole('heading', { name: 'Your new PIN is ready' }));
  await otherDoors(fresh, false);
  await expect(w).toContainText(`Tap “Sign in” to open your gym. Do it before ${ENDS}: after that, this new PIN stops working.`);
  expect(server.people.get(OWNER_TEN).pin, 'the page does not start it by itself').toBe(OWNER.pin);
  await pictures(fresh, 'ready', w);

  await nextCard(page);
  const mine = card(page, 'The new PIN for your login works now. Did you ask for it?');
  await expect(mine).toContainText(`Asked on: Android phone, ${ASKED}.`);
  await expect(mine).toContainText(`Nobody has used the new PIN yet. It can be used until ${ENDS}.`);
  await expect(mine).not.toContainText('If nobody answers');
  await expect(button(mine, 'Yes, let it in')).toHaveCount(1);
  await expect(button(mine, 'No, stop it')).toHaveCount(1);
  await expect(mine.getByTestId('new-pin-yes')).toHaveText('Yes, let it in');
  await expect(mine.getByTestId('new-pin-no')).toHaveText('No, stop it');
  await pictures(page, 'card-ready', cards(page));

  // Nobody uses it for 48 hours.
  server.clockOn(48 * HOUR);
  await nextLook(fresh);
  await expect(w).toContainText('This request has endedIf you still need a new PIN, go back and tap “Forgot your PIN?” again.');
  await pictures(fresh, 'over', w);
  await nextCard(page);
  await expect(cards(page), 'the question goes with it').toHaveCount(0);
  await button(w, 'Back to sign in').click();
  await typeSignIn(fresh, OWNER.phone, NEW_PIN);
  const alert = fresh.getByRole('alert');
  await expect(alert).toHaveText('This new PIN has ended, because it was not used in time. Tap “Forgot your PIN?” to set a new one, or to ask us to call you.');
  await pictures(fresh, 'signin-over-owner', alert, { hinglish: false });

  // Asked again; at its time the tap on "Sign in" opens the gym, and the other device is signed out.
  await askNewPin(fresh, OWNER.phone);
  await see(w);
  server.clockAt(new Date(server.newPins.at(-1).startsAt).toISOString());
  await nextLook(fresh);
  await expect(w.getByTestId('new-pin-back')).toHaveText('Back to sign in');
  await w.getByTestId('new-pin-sign-in').click();
  await see(today(fresh), { timeout: 15_000 });
  expect(server.people.get(OWNER_TEN).pin).toBe(NEW_PIN);
  await nextCard(page);
  await expect(page.getByRole('status').filter({ hasText: SIGNED_OUT_WORDS })).toHaveCount(1, { timeout: 15_000 });
});

test('R-1188 too many tries: the sign-in page says until when', async ({ page, browser }) => {
  const server = await gym(page);
  const fresh = await otherBrowser(browser, server);
  server.misses.set(OWNER_TEN, 5);
  server.tooManyUntil = NOW.getTime() + 15 * 60_000;
  await typeSignIn(fresh, OWNER.phone, '777123');
  const alert = fresh.getByRole('alert');
  await expect(alert).toHaveText('Too many tries for this number. Wait until 17 Oct, 10:15 am, or ask an owner of your gym for a sign-in code.');
  await pictures(fresh, 'too-many-tries', alert, { hinglish: false });
  await choose(fresh, 'Hinglish');
  await button(fresh, 'Sign in karo').click();
  await expect(alert).toHaveText('Is number par bahut baar galat PIN daala gaya. 17 Oct, 10:15 am tak ruko, ya apne gym ke kisi owner se sign-in code lo.');
  await picture(fresh, 'too-many-tries-360-dark-hi', alert, LOOKS[0]);
});

// ---------------------------------------------------------------- the question on the panel

test('R-1188 the question: one person, two people, the bell, and a Yes that opens the asking phone', async ({ page, browser }) => {
  const server = await gym(page);
  const box = installAlertInbox(server);
  box.on = true;
  const second = await otherBrowser(browser, server);
  await signIn(second, SECOND.phone, SECOND.pin);
  const desk = await otherBrowser(browser, server);
  await signIn(desk, DESK.phone, DESK_PIN);
  const fresh = await otherBrowser(browser, server);
  await askNewPin(fresh, OWNER.phone);
  await see(waitingPage(fresh));
  box.list.push({ id: 'al-1188', kind: 'new_pin_ask', line: `Someone asks for a new PIN for ${OWNER.name}. Is it really ${OWNER.name}? Open MettleUp and tap Yes or No. If you see no question, close MettleUp and open it again.`, route: '/', at: NOW.getTime(), urgent: true });

  // His own login on his signed-in device, on every page.
  await nextCard(page);
  const mine = card(page, ASK_ME);
  await see(mine);
  await expect(mine).toContainText(`Asked on: Android phone, ${ASKED}.`);
  await expect(mine.getByText(`If nobody answers, the new PIN starts on ${STARTS}.`, { exact: true }), 'a line of its own').toHaveCSS('font-weight', '600');
  await expect(mine).toContainText('Did someone tell you to send a WhatsApp message or to tap Yes? Tap “No, stop it”.');
  await expect(mine).not.toContainText('new mobile number');
  for (const name of ['Yes, let it in', 'No, stop it']) {
    expect((await button(mine, name).boundingBox()).height, `${name}: easy to tap`).toBeGreaterThanOrEqual(48);
  }
  await pictures(page, 'card-one', cards(page));
  await open(page, 'Members');
  await see(mine);

  // The other owner reads his name and is asked to call him; the front desk sees nothing.
  await nextCard(second);
  const other = card(second, askOther(OWNER.name));
  await see(other);
  await expect(other).toContainText(`Call ${OWNER.name} first. If ${OWNER.name} did not ask for it, tap “No, stop it”.`);
  await pictures(second, 'card-other-owner', cards(second));
  await nextCard(desk);
  await expect(cards(desk)).toHaveCount(0);

  // The bell has the same question, with its own verb.
  await wait(second, 61_000);
  // The bell keeps the list that it had when it opened: the alert must be on the page first.
  await openTodayRow(second, 'latest');
  await see(second.getByText(`Someone asks for a new PIN for ${OWNER.name}. Is it really`, { exact: false }));
  await second.getByTestId('bell-button').and(second.getByRole('button', { name: /^Notifications/ })).click();
  await see(second.getByText(`Someone asks for a new PIN for ${OWNER.name}. Is it really`, { exact: false }));
  await expect(second.getByTestId('bell-verb').filter({ hasText: 'Answer' })).toHaveCount(1);
  await picture(second, 'bell-360-dark', second.getByTestId('bell-verb').first(), LOOKS[0]);

  // A second person asks: two cards, the newest first. The desk person sees only her own.
  const fresh2 = await otherBrowser(browser, server);
  server.clockOn(5 * 60_000);
  await askNewPin(fresh2, DESK.phone, '271845');
  await see(waitingPage(fresh2));
  await nextCard(page);
  await expect(cards(page).getByRole('alert')).toHaveCount(2);
  await expect(cards(page).getByRole('alert').first()).toContainText(askOther(DESK.name));
  await pictures(page, 'card-two', cards(page));
  await nextCard(desk);
  await expect(cards(desk).getByRole('alert')).toHaveCount(1);
  await see(card(desk, ASK_ME));

  // Yes asks once more, and says what it opens.
  await button(card(page, askOther(DESK.name)), 'Yes, let it in').click();
  const sure = sheet(page, SURE);
  await expect(sure).toContainText(`This is a new PIN for ${DESK.name}.`);
  await expect(sure).toContainText('Asked on: Android phone, ');
  await expect(sure).toContainText('The new PIN will open your gym’s front desk, with members and payments.');
  await expect(sure).toContainText(`Tap Yes only if ${DESK.name} told you on a call that they asked for it.`);
  await pictures(page, 'card-sure-other', page.getByRole('dialog'));
  await expect(sure.getByTestId('new-pin-sure-yes')).toHaveText('Yes, let it in');
  await sure.getByTestId('new-pin-sure-back').click();
  await expect(sure).toHaveCount(0);
  expect(server.calls, 'Back answers nothing').not.toContain('staff_answer_new_pin');
  await button(mine, 'Yes, let it in').click();
  await expect(sure).toContainText('This is a new PIN for your login.');
  await expect(sure).toContainText(`Asked on: Android phone, ${ASKED}.`);
  await expect(sure).toContainText('The new PIN will open your gym, with members, payments and settings.');
  await expect(sure).toContainText('Tap Yes only if you asked for it yourself.');
  const filled = (name) => button(sure, name).evaluate((b) => getComputedStyle(b).backgroundImage !== 'none' || getComputedStyle(b).backgroundColor !== 'rgba(0, 0, 0, 0)');
  expect([await filled('Back'), await filled('Yes, let it in')], 'the strong button is the safe one').toEqual([true, false]);
  await pictures(page, 'card-sure', page.getByRole('dialog'));
  await button(sure, 'Yes, let it in').click();
  await expect(cards(page).getByRole('status')).toHaveText(YOURS_WORKS);
  await pictures(page, 'answered-yes', cards(page).getByRole('status'), { hinglish: false });

  // The asking phone opens the gym by itself; this device stays signed in; the card of the other owner goes.
  await nextLook(fresh);
  await see(today(fresh), { timeout: 15_000 });
  await nextCard(page);
  await expect(card(page, ASK_ME)).toHaveCount(0);
  await expect(cards(page).getByRole('status'), 'the words after an answer go by themselves').toHaveCount(0);
  await expect(page.getByText(SIGNED_OUT_WORDS, { exact: false })).toHaveCount(0);
  await nextCard(second);
  await expect(card(second, askOther(OWNER.name))).toHaveCount(0);
});

test('R-1188 No stops it, and the asking phone says so', async ({ page, browser }) => {
  const server = await gym(page);
  const fresh = await otherBrowser(browser, server);
  await askNewPin(fresh, OWNER.phone);
  await see(waitingPage(fresh));
  await nextCard(page);
  await button(card(page, ASK_ME), 'No, stop it').click();
  await expect(cards(page).getByRole('status')).toHaveText(STOPPED);
  await pictures(page, 'answered-no', cards(page).getByRole('status'), { hinglish: false });
  await nextLook(fresh);
  const w = waitingPage(fresh);
  await expect(w).toContainText('Your new PIN was stoppedIt was stopped on a phone or computer that is signed in. Your old PIN still works. If you asked for the new PIN, get a sign-in code from an owner, or ask us to call you.');
  await see(w.getByTestId('call-me-open'));
  await pictures(fresh, 'stopped-owner', w);
  await button(w, 'Back to sign in').click();
  await typeSignIn(fresh, OWNER.phone, NEW_PIN);
  await expect(fresh.getByRole('alert')).toContainText('That PIN or code is wrong');
  await signIn(fresh, OWNER.phone, OWNER.pin);
});

test('R-1188 two answers to one question: one counts, the other person reads what happened', async ({ page, browser }) => {
  const server = await gym(page);
  const second = await otherBrowser(browser, server);
  await signIn(second, SECOND.phone, SECOND.pin);
  const fresh = await otherBrowser(browser, server);
  await askNewPin(fresh, DESK.phone);
  await see(waitingPage(fresh));
  await nextCard(page);
  await nextCard(second);
  await see(card(page, askOther(DESK.name)));
  await see(card(second, askOther(DESK.name)));
  await button(card(page, askOther(DESK.name)), 'No, stop it').click();
  await expect(cards(page).getByRole('status')).toHaveText(STOPPED);
  await button(card(second, askOther(DESK.name)), 'Yes, let it in').click();
  await button(sheet(second, SURE), 'Yes, let it in').click();
  await expect(cards(second).getByRole('status')).toHaveText('This was already answered. Stopped. The new PIN will not work.');
  await pictures(second, 'answered-second', cards(second).getByRole('status'), { hinglish: false });
  expect(server.people.get(DESK_TEN).pin, 'the first answer counts').toBe(DESK_PIN);

  // Both tap in the same moment: exactly one answer counts.
  await button(waitingPage(fresh), 'Back to sign in').click({ timeout: 15_000 });
  await askNewPin(fresh, DESK.phone);
  await see(waitingPage(fresh));
  await nextCard(page);
  await nextCard(second);
  await button(card(second, askOther(DESK.name)), 'Yes, let it in').click();
  await Promise.all([button(card(page, askOther(DESK.name)), 'No, stop it').click(), button(sheet(second, SURE), 'Yes, let it in').click()]);
  await expect(cards(page).getByRole('status')).toHaveCount(1);
  await expect(cards(second).getByRole('status')).toHaveCount(1);
  const said = [await cards(page).getByRole('status').textContent(), await cards(second).getByRole('status').textContent()];
  expect(said.filter((s) => s.startsWith('This was already answered.')), said.join(' | ')).toHaveLength(1);
});

test('R-1188 an answer without internet: the card stays, says so, and the next tap works', async ({ page, browser }) => {
  const server = await gym(page);
  const fresh = await otherBrowser(browser, server);
  await askNewPin(fresh, OWNER.phone);
  await see(waitingPage(fresh));
  await nextCard(page);
  const mine = card(page, ASK_ME);
  const NOT_SENT = `Your answer was not sent. Connect to the internet and tap again. If nobody answers, the new PIN starts on ${STARTS}.`;
  server.offline.add('staff_answer_new_pin');
  await button(mine, 'No, stop it').click();
  await expect(mine).toContainText(NOT_SENT);
  await pictures(page, 'card-not-sent', cards(page), { hinglish: false });
  await button(mine, 'Yes, let it in').click();
  const sure = sheet(page, SURE);
  await button(sure, 'Yes, let it in').click();
  await expect(sure.getByRole('alert')).toHaveText(NOT_SENT);
  await pictures(page, 'card-sure-not-sent', page.getByRole('dialog'), { hinglish: false });
  expect(server.newPins[0].state).toBe('waiting');
  server.offline.delete('staff_answer_new_pin');
  await button(sure, 'Yes, let it in').click();
  await expect(cards(page).getByRole('status')).toHaveText(YOURS_WORKS);
  expect(server.newPins[0].state).toBe('started');
});

test('R-1188 a new mobile number waits too: the card says so, and No cancels it', async ({ page, browser }) => {
  const server = await gym(page);
  server.people.get(OWNER_TEN).phoneWaiting = '9829044442';
  const fresh = await otherBrowser(browser, server);
  await askNewPin(fresh, '98290 44442');
  await see(waitingPage(fresh));
  expect(server.people.get(OWNER_TEN).phone, 'the number does not move yet').toBe(OWNER_TEN);
  await nextCard(page);
  const mine = card(page, 'Someone asks for a new PIN and a new mobile number for your login. Was it you?');
  await expect(mine).toContainText('This also moves the login to a new mobile number that ends in 42.');
  await expect(mine).not.toContainText('44442');
  await pictures(page, 'card-new-number', cards(page));
  await button(mine, 'No, stop it').click();
  await expect(cards(page).getByRole('status')).toHaveText('Stopped. The new PIN will not work, and the new number is cancelled. If that was a mistake, ask again with “Forgot your PIN?”.');
  expect(server.people.get(OWNER_TEN).phoneWaiting).toBeNull();

  // A Yes moves the number, and the asking phone opens the gym with it.
  server.people.get(OWNER_TEN).phoneWaiting = '9829044442';
  await nextLook(fresh);
  await button(waitingPage(fresh), 'Back to sign in').click();
  await askNewPin(fresh, '98290 44442');
  await see(waitingPage(fresh));
  await nextCard(page);
  await button(mine, 'Yes, let it in').click();
  await button(sheet(page, SURE), 'Yes, let it in').click();
  await nextLook(fresh);
  await see(today(fresh), { timeout: 15_000 });
  expect(server.people.has('9829044442')).toBe(true);
  expect(server.people.has(OWNER_TEN)).toBe(false);
});

test('R-1188 the question stands above the terms, and can be answered before they are accepted', async ({ page, browser }) => {
  const server = await gym(page);
  const fresh = await otherBrowser(browser, server);
  await askNewPin(fresh, OWNER.phone);
  await see(waitingPage(fresh));
  server.termsServer = true;
  await page.reload();
  const terms = page.getByRole('heading', { name: 'Before you go on' });
  await see(terms, { timeout: 15_000 });
  const mine = card(page, ASK_ME);
  await see(mine);
  expect((await mine.boundingBox()).y, 'above the terms').toBeLessThan((await terms.boundingBox()).y);
  await pictures(page, 'card-terms', cards(page), { hinglish: false, light: false }); // the terms page has no colour switch
  await button(mine, 'No, stop it').click();
  await expect(cards(page).getByRole('status')).toHaveText(STOPPED);
  await expect(terms, 'the terms are still open').toHaveCount(1);
});

// ---------------------------------------------------------------- other ways in, and browsers that differ

test('R-1188 one number on two gyms: the picked gym is asked, and the other gym sees nothing', async ({ page, browser }) => {
  const server = await gym(page);
  server.gym.gymId = 'gym-a';
  server.pickGyms.set(OWNER_TEN, [
    { gymId: 'gym-a', gymName: OWNER.gym, role: 'owner', madeAt: '2026-10-01T04:30:00Z' },
    { gymId: 'gym-b', gymName: 'Body Shop Gym', role: 'staff', madeAt: '2026-03-01T04:30:00Z' },
  ]);
  // Gym B has its own server data: the same person is signed in there.
  const gymB = await browser.newContext({ ...PHONE, baseURL: test.info().project.use.baseURL });
  opened.push(gymB);
  const pageB = await gymB.newPage();
  const serverB = await openApp(pageB);
  serverB.pinServer = true;
  Object.assign(serverB.gym, { gymId: 'gym-b', name: 'Body Shop Gym' });
  serverB.addPerson({ name: OWNER.name, phone: OWNER_TEN, role: 'staff', code: null, pin: OWNER.pin });
  await signIn(pageB, OWNER.phone, OWNER.pin);

  const fresh = await otherBrowser(browser, server);
  await askNewPin(fresh, OWNER.phone);
  await see(fresh.getByRole('heading', { name: 'Which gym?' }));
  await fresh.getByRole('button', { name: new RegExp(`^${OWNER.gym} `) }).click();
  await see(waitingPage(fresh));
  expect(server.newPinCalls.map((c) => c.p_gym)).toEqual([null, 'gym-a']);
  await nextCard(page);
  await see(card(page, ASK_ME));
  await nextCard(pageB);
  await expect(cards(pageB)).toHaveCount(0);

  // Yes in gym A: the asking phone opens gym A, with no second "Which gym?".
  await button(card(page, ASK_ME), 'Yes, let it in').click();
  await button(sheet(page, SURE), 'Yes, let it in').click();
  await nextLook(fresh);
  await see(today(fresh), { timeout: 15_000 });
  expect(server.picked).toEqual(['gym-a']);
});

test('R-1188 a browser that blocks storage: sign-in works as before, and a new PIN waits', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem(k, v) {
      if (String(k).startsWith('mettleup.browserMark')) throw new DOMException('blocked', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const server = await gym(page);
  await signOutHere(page);
  await askNewPin(page, OWNER.phone);
  await see(waitingPage(page).getByRole('heading', { name: 'Your new PIN is waiting' }));
  expect(server.newPinCalls[0].p_mark).toBeNull();
  expect(errors).toEqual([]);
});

test('R-1188 the browser is told again when the first try failed, at most once a minute', async ({ page }) => {
  await fakeWhatsApp(page);
  const server = await openApp(page, { offline: ['staff_remember_browser'] });
  server.pinServer = true;
  server.gym.name = OWNER.gym;
  server.addPerson({ name: OWNER.name, phone: OWNER_TEN, role: 'owner', code: null, pin: OWNER.pin });
  await signIn(page, OWNER.phone, OWNER.pin);
  const tries = () => server.calls.filter((c) => c.startsWith('staff_remember_browser')).length;
  await expect.poll(tries).toBe(1);
  await expect(today(page), 'the panel is open as always').toHaveCount(1);
  server.offline.delete('staff_remember_browser');
  await leaveAndComeBack(page);
  await settle(page);
  expect(tries(), 'not again within the minute').toBe(1);
  await wait(page, 61_000);
  await leaveAndComeBack(page);
  await expect.poll(tries).toBe(2);
  await expect.poll(() => server.marks.size).toBe(1);
  await wait(page, 61_000);
  await leaveAndComeBack(page);
  await settle(page);
  expect(tries(), 'it worked: not again today').toBe(2);
});

test('R-1188 MettleUp helped after a call: every device of the login is signed out, and only the new code opens the gym', async ({ page, browser }) => {
  const server = await gym(page);
  const fresh = await otherBrowser(browser, server);
  await askNewPin(fresh, OWNER.phone);
  await see(waitingPage(fresh));
  const code = server.helpOwner(server.people.get(OWNER_TEN).staffId);
  await nextCard(page);
  await expect(page.getByRole('status').filter({ hasText: SIGNED_OUT_WORDS })).toHaveCount(1, { timeout: 15_000 });
  await picture(page, 'signed-out-360-dark', page.getByRole('status').filter({ hasText: SIGNED_OUT_WORDS }), LOOKS[0]);
  await nextLook(fresh);
  await expect(waitingPage(fresh)).toHaveAttribute('data-state', 'stopped');
  await button(waitingPage(fresh), 'Back to sign in').click();
  await typeSignIn(fresh, OWNER.phone, OWNER.pin);
  await expect(fresh.getByRole('alert')).toContainText('That PIN or code is wrong');
  expect(code).toBe(SIGN_IN_CODE);
  await typeSignIn(fresh, OWNER.phone, code);
  await expect(fresh.getByRole('button', { name: 'Sign in', exact: true })).toHaveCount(0, { timeout: 15_000 });
  expect(server.devices(server.people.get(OWNER_TEN).staffId)).toBe(1);
});

// ---------------------------------------------------------------- HQ

const HQ = 'http://hq.test';
const PUBLIC = new URL('../../hq/public/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const GYM_ID = '11111111-2222-4333-8444-555555555555';
const ASHA = { staffId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeee1', name: 'Asha', phone: '9000000001' };
const RAVI = { staffId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeee2', name: 'Ravi', phone: '9000000002' };
const CALLED = 'I called the number that was saved before, and the owner confirmed';
const VIDEO = 'The number is gone: the owner showed the gym and an ID on a video call, and knew 2 things about it';
const MOVED = 'This also moved the login to a new number. Do not trust the number shown here. Use the video call.';

const at = (hours) => new Date(NOW.getTime() + hours * HOUR).toISOString();
/** One row of hq_gym's newPins, asked `hours` ago. */
const pinRow = (extra = {}) => ({ name: 'Asha', device: 'Android phone', state: 'waiting', askedAt: at(-2), startsAt: at(22), endsAt: at(70), startedAt: null, how: null, newNumber: false, ...extra });

/** HQ's Worker, answering as deploy/hq/api.js does for one gym. `newPins` undefined = a database before 0193. */
class FakeHq {
  constructor({ newPins, removedOwners } = {}) {
    this.posts = [];
    this.gym = {
      gymId: GYM_ID, name: 'Test Fitness', joinCode: 'TEST01', status: 'active', createdAt: at(-900), trialStartsAt: at(-900), trialEndsAt: at(900),
      plan: null, billing: null, paidUntil: null, membersRegister: 40, membersApp: 12, checkins7: 30, checkins30: 90, moneyThisMonthP: 4500000, moneyLastMonthP: 0,
      receiptsCancelledThisMonth: 0, orders30: 0, staff: 2, liveDevices: 2, failedSignins24h: 0, lastDeskActivity: at(-1),
      owners: [{ ...ASHA }], deleteRequest: null, supportUntil: null, supportOpenedBy: null, recentHq: [], ...(newPins ? { newPins } : {}), ...(removedOwners ? { removedOwners } : {}),
    };
  }

  answer(method, path, body) {
    const g = this.gym;
    if (path === '/api/me') return [200, { email: 'hq@test.example' }];
    if (path === '/api/needs') return [200, { leadsNew: 0, feedbackNew: 0, helpNeedsReply: 0, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null }];
    if (path === '/api/gyms') return [200, { gyms: [{ ...g }], groups: [] }];
    if (path === '/api/gym') return [200, { gym: structuredClone(g), aiLimit: null, aiDays: [], normalAiLimit: 50, plansReady: true, webPage: null, pagesLive: false }];
    if (method === 'POST') this.posts.push({ path, body });
    if (path === '/api/gym/reset-signin') {
      const o = g.owners.find((x) => x.staffId === body.staffId) ?? g.owners[0];
      for (const p of g.newPins ?? []) if (p.name === o.name && ['waiting', 'ready'].includes(p.state)) p.state = 'stopped';
      return [200, { staffId: o.staffId, name: o.name, phone: o.phone, code: SIGN_IN_CODE, expiresAt: at(0.5) }];
    }
    if (path === '/api/gym/restore-owner') {
      const o = (g.removedOwners ?? []).find((x) => x.staffId === body.staffId);
      if (!o) return [200, { error: 'ALREADY' }];
      g.removedOwners = g.removedOwners.filter((x) => x !== o);
      g.owners.push({ staffId: o.staffId, name: o.name, phone: o.phone });
      g.recentHq.unshift({ at: at(0), action: 'restore_owner', reason: null });
      return [200, { name: o.name, phone: o.phone, branches: 1, othersOut: 1 }];
    }
    return [404, { error: 'NOT_FOUND' }];
  }

  async attach(page) {
    await page.route(`${HQ}/**`, async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/api/')) {
        let body = {};
        try {
          body = route.request().postDataJSON() ?? {};
        } catch {
          body = {};
        }
        const [status, json] = this.answer(route.request().method(), url.pathname, body);
        return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(json) });
      }
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      if (!/^[a-z0-9./_-]+$/i.test(file) || file.includes('..')) return route.fulfill({ status: 404, body: '' });
      try {
        return await route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(new URL(file, PUBLIC)) });
      } catch {
        return route.fulfill({ status: 404, body: '' });
      }
    });
  }
}

/** The card, or `thing` in it, in every look. A card taller than the screen is taken as one picture of the card. */
async function hqPictures(page, name, thing) {
  for (const look of LOOKS) {
    await page.setViewportSize({ width: look.width, height: look.height });
    await page.emulateMedia({ colorScheme: look.theme });
    await see(thing);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide, `${name} ${look.id}: nothing wider than the screen`).toBeLessThanOrEqual(look.width + 1);
    await page.waitForTimeout(150);
    const box = await thing.first().boundingBox();
    const path = `${DIR}/r1188-hq-${name}-${look.id}.png`;
    if ((box?.height ?? 0) > look.height - 160) await thing.first().screenshot({ path });
    else await page.screenshot({ path });
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

async function openHq(page, hq) {
  await hq.attach(page);
  await fixClock(page, NOW);
  await page.goto(`${HQ}/#gym/${GYM_ID}`);
  const c = page.locator('#owner-signin-card');
  await see(c.getByRole('heading', { name: 'Owner lost their sign-in' }));
  return c;
}

test.describe('HQ', () => {
  test.use({ serviceWorkers: 'block' });

  test('R-1188 HQ sees the waiting PIN, chooses how it made sure, and makes a code', async ({ page }) => {
    const hq = new FakeHq({ newPins: [pinRow()], removedOwners: [] });
    const c = await openHq(page, hq);
    await expect(c).toContainText('New PIN waiting for Asha: asked on 17 Oct, 8:00 am on Android phone. It starts on 18 Oct, 8:00 am if nobody answers.');
    await expect(c).toContainText('Call the number that was saved before, never a number from the email.');
    await expect(c).not.toContainText('Removed owners');
    await hqPictures(page, 'waiting', c);

    // No choice made: nothing is sent.
    const make = c.getByRole('button', { name: 'Make a new sign-in code' });
    await make.click();
    await expect(c).toContainText('Choose how you made sure first.');
    expect(hq.posts).toEqual([]);
    await hqPictures(page, 'choose-first', make);

    // The two questions always stand there: a stranger can hold the saved number (a stolen or copied SIM).
    const how = c.getByLabel('How did you make sure?');
    const hint = c.getByText('Ask 2 things that you can compare on this page', { exact: false });
    await see(hint);
    await how.selectOption({ label: VIDEO });
    await see(hint);
    await expect(c, 'a choice is made: the red line goes').not.toContainText('Choose how you made sure first.');
    await hqPictures(page, 'proof-video', how);
    await how.selectOption({ label: CALLED });
    await see(hint);
    await hqPictures(page, 'proof-call', how);

    await make.click();
    await expect(c).toContainText('For Asha, 9000000001.');
    await expect(c.locator('.code')).toHaveText(SIGN_IN_CODE);
    expect(hq.posts).toEqual([{ path: '/api/gym/reset-signin', body: { gymId: GYM_ID, staffId: null, called: true, how: 'call' } }]);
    await expect(c, 'the lines are read again, and the code stays').toContainText('New PIN for Asha, asked on 17 Oct, 8:00 am: stopped. It will not work.');
    await expect(c, 'read out on the call; the message can go to the number that was called').toContainText('Read this code out on the same call. It is not kept anywhere.');
    await expect(c.locator('textarea')).toHaveCount(1);
    await hqPictures(page, 'code', c.locator('.code'));
  });

  test('R-1188 HQ: the number is gone: the code is only read out, and no message can be copied for the lost phone', async ({ page }) => {
    const c = await openHq(page, new FakeHq());
    await c.getByLabel('How did you make sure?').selectOption({ label: VIDEO });
    await expect(c, 'the whole choice stands under the box').toContainText(`You say: ${VIDEO}.`);
    await c.getByRole('button', { name: 'Make a new sign-in code' }).click();
    await expect(c.locator('.code')).toHaveText(SIGN_IN_CODE);
    await expect(c).toContainText('Read this code out on the same call. It is not kept anywhere.');
    await expect(c).toContainText('Do not send it to 9000000001.');
    await expect(c, 'the number that the code belongs to').toContainText('The owner taps “Sign in”, types the number 9000000001 and this code.');
    await expect(c, 'nothing was moved').not.toContainText('Change number');
    await expect(c.locator('textarea')).toHaveCount(0);
    await expect(c.getByRole('button', { name: 'Copy the message' })).toHaveCount(0);
    await hqPictures(page, 'code-video', c.locator('.code'));
  });

  test('R-1188 HQ: a stranger moved the number: the card says which number opens the login, and what to do then', async ({ page }) => {
    const hq = new FakeHq({ newPins: [pinRow({ state: 'started', askedAt: at(-50), startedAt: at(-20), how: 'time', newNumber: true })] });
    const c = await openHq(page, hq);
    await c.getByLabel('How did you make sure?').selectOption({ label: VIDEO });
    await c.getByRole('button', { name: 'Make a new sign-in code' }).click();
    await expect(c).toContainText('types the number 9000000001 and this code. That is not their own number now: then they tap “Change number” in Staff & sign-in at once.');
    await hqPictures(page, 'code-video-moved', c.locator('.code'));
  });

  test('R-1188 HQ: every state of a new PIN has its words, and a moved number is a warning', async ({ page }) => {
    const rows = [
      pinRow({ state: 'ready', askedAt: at(-30), startsAt: at(-6), endsAt: at(42) }),
      pinRow({ state: 'started', askedAt: at(-50), startedAt: at(-20), how: 'time', newNumber: true }),
      pinRow({ state: 'started', askedAt: at(-80), startedAt: at(-79), how: 'yes' }),
      pinRow({ state: 'stopped', askedAt: at(-100) }),
    ];
    const c = await openHq(page, new FakeHq({ newPins: rows }));
    await expect(c).toContainText('New PIN ready for Asha: asked on 16 Oct, 4:00 am on Android phone. It can be used until 19 Oct, 4:00 am. Nobody has used it yet.');
    await expect(c).toContainText('New PIN for Asha started on 16 Oct, 2:00 pm on Android phone, because nobody answered.');
    await expect(c.getByText(MOVED)).toHaveCount(1);
    await expect(c).toContainText('somebody said Yes on a signed-in device.');
    await expect(c).toContainText('stopped. It will not work.');
    await hqPictures(page, 'states', c);
  });

  test('R-1188 HQ: no request says so, and a database without the lists shows the card as before', async ({ page }) => {
    const c = await openHq(page, new FakeHq({ newPins: [] }));
    await expect(c).toContainText('No request for a new PIN in the last 14 days.');
    await page.unroute(`${HQ}/**`);
    await new FakeHq().attach(page);
    await page.reload();
    await see(c.getByRole('button', { name: 'Make a new sign-in code' }));
    await expect(c).not.toContainText('No request for a new PIN');
    await expect(c).not.toContainText('Removed owners');
  });

  test('R-1188 HQ brings a removed owner back, then makes the code for him', async ({ page }) => {
    const hq = new FakeHq({ newPins: [], removedOwners: [{ ...RAVI, removedAt: at(-48) }] });
    const asked = [];
    page.on('dialog', (d) => {
      asked.push(d.message());
      void d.accept();
    });
    const c = await openHq(page, hq);
    await see(c.getByText('Ravi (9000000002), removed on 15 Oct 2026.'));
    await expect(c).toContainText('Owner now: Asha (9000000001). Call a present owner too. If they disagree, stop.');
    const back = c.getByRole('button', { name: 'Bring this owner back' });
    await hqPictures(page, 'removed-owner', back);

    await back.click();
    await expect(c).toContainText('Choose how you made sure first.');
    expect(asked, 'no question before the choice').toEqual([]);
    expect(hq.posts).toEqual([]);

    await c.getByLabel('How did you make sure?').selectOption({ label: VIDEO });
    await back.click();
    await expect(c).toContainText('Ravi is an owner again. Now make a sign-in code for Ravi. Ask the owner to check every front desk login.');
    expect(asked).toEqual(['Bring Ravi back? Every other owner of this gym is signed out and needs a new sign-in code.']);
    expect(hq.posts).toEqual([{ path: '/api/gym/restore-owner', body: { gymId: GYM_ID, staffId: RAVI.staffId, how: 'video' } }]);
    await expect(c.getByRole('heading', { name: 'Owner lost their sign-in' })).toBeInViewport(); // in-view
    await expect(c.getByLabel('Which owner'), 'he is picked for the code').toHaveValue(RAVI.staffId);
    await expect(c.getByLabel('How did you make sure?'), 'asked again for the code').toHaveValue('');
    await expect(c).not.toContainText('Removed owners');
    await expect(page.locator('#main')).toContainText('Brought a removed owner back');
    await hqPictures(page, 'owner-back', c);

    await c.getByLabel('How did you make sure?').selectOption({ label: VIDEO });
    await c.getByRole('button', { name: 'Make a new sign-in code' }).click();
    await expect(c).toContainText('For Ravi, 9000000002.');
    expect(hq.posts.at(-1).body).toEqual({ gymId: GYM_ID, staffId: RAVI.staffId, called: true, how: 'video' });
  });
});
