// R-1424 (F664, owner, 30 Dec 2026; openspec setup-step-location): "Set up your gym" has the step "Let members check in by
// location". It holds the same card as Settings, ticks itself when the spot is saved, and the owner can skip it.
// On a phone (360 x 800) and a computer (1280 x 900), both dark. Made-up people only.
// Pictures go to e2e/.results/uat/r1424-<size>-<n>-<name>.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, OWNER, expectFitsPhone, installSetupState, open, openApp, secondPhone, see, settle, sheet, signIn, startOnlineGym, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
test.use({ serviceWorkers: 'block', viewport: { width: 360, height: 800 } });

const PHONE_LOOK = { size: 'phone', width: 360, height: 800 };
const LOOKS = [PHONE_LOOK, { size: 'computer', width: 1280, height: 900 }];
const GYM = 'Shakti Gym';
const SPOT = { latitude: 19.076, longitude: 72.8777 };

const TITLE = 'Let members check in by location';
const WHY = 'When a member works out at your gym and saves the workout in the MettleUp app, MettleUp marks their attendance. They allow location once.';
const NO_BUTTON = 'When this is on, the newest member app has no check-in button. Members can still scan your QR poster or check in at the desk.';
const NEEDS_APP = 'Members need the newest MettleUp app.';
const NOT_HERE = 'Not at your gym now? Leave this step open and do it there.';
const DONE = 'This step is done. You can come back here at any time.';
const SKIPPED = 'You skipped this step. You can turn it on here at any time.';
const LIST_SKIPPED = 'You skipped this step. You can turn it on at any time.';
const IN_THE_APP = 'When this is on, the Gym tab of the newest member app has no check-in button.';
const ALWAYS = 'A new or changed spot reaches your members’ phones within 12 hours.';

const main = (page) => page.getByRole('main');
const card = (page) => page.getByTestId('checkin-spot-card');
const skip = (page) => page.getByTestId('location-step-skip');
const row = (page) => main(page).getByRole('button', { name: `${TITLE}. Open`, exact: true });
const doneRow = (page) => main(page).getByRole('button', { name: `${TITLE} (done). Open`, exact: true });
const count = (page, total, done = '\\d+') => main(page).getByText(new RegExp(`^${done} of ${total} done$`));
/** How many steps are done now: a new gym can start with one, for example its phone number. */
const doneNow = async (page, total) => Number((await count(page, total).innerText()).split(' ')[0]);
const head = (page) => main(page).getByRole('heading', { name: TITLE, level: 1 });
const reads = (server) => server.calls.filter((c) => c === 'owner_checkin_spot').length;

/** The picture, with `at` in the middle of the screen, or from the top of the page. */
async function shot(page, look, name, at = null) {
  if (at) {
    await see(at);
    await at.first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
  } else {
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/r1424-${look.size}-${name}.png`, animations: 'disabled' });
}

/** The page at `path`, loaded new, in this size, dark; ready when `ready` is there. */
async function fresh(page, look, path, ready, lang = 'en') {
  await page.setViewportSize({ width: look.width, height: look.height });
  await page.evaluate(
    ([words, hash]) => {
      localStorage.setItem('forgeai.theme.v1', 'dark');
      localStorage.setItem('forgeai.lang.v1', words);
      window.location.hash = hash;
    },
    [lang, path],
  );
  await page.reload();
  await see(ready, { timeout: 20_000 });
}

/** GET /api/switches: is the member app with check-in by location out for everyone (HQ says it)? `sw.newApp` can change. */
async function appSwitch(page, newApp) {
  const sw = { newApp, asked: 0 };
  const add = (context) =>
    context.route('**/api/switches', (route) => {
      sw.asked += 1;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: false, newApp: sw.newApp }) });
    });
  await add(page.context());
  sw.follow = (server) => {
    const attach = server.attach.bind(server);
    server.attach = async (context) => {
      await attach(context);
      await add(context);
    };
  };
  return sw;
}

/** A new online gym whose server knows check-in by location; `location` = the server also keeps "Skip this step" (0235). */
async function newGym(page, { location = true, newApp = true } = {}) {
  const sw = await appSwitch(page, newApp);
  const server = await openApp(page);
  sw.follow(server);
  server.spotServer = true;
  server.pinServer = true; // a second phone signs in with the owner's own PIN
  const setup = installSetupState(server, { location });
  await startOnlineGym(page);
  await expect.poll(() => reads(server), { timeout: 15_000 }).toBeGreaterThan(0);
  await settle(page);
  return { server, setup, sw };
}

async function saveSpotHere(page) {
  await page.getByTestId('checkin-spot-here').tap();
  await see(sheet(page, `Is this ${GYM}?`), { timeout: 15_000 });
  await page.getByTestId('checkin-spot-yes').tap();
  await expect(card(page)).toContainText(`Members check in by location at ${GYM}.`, { timeout: 15_000 });
}

for (const look of LOOKS) {
  test(`R1424 ${look.size}: the step stands before the poster, the buttons come first, and saving the spot ticks it at once`, async ({ page }) => {
    const { server } = await newGym(page);
    await page.context().grantPermissions(['geolocation']);
    await page.context().setGeolocation({ ...SPOT, accuracy: 12 });

    if (look.size === 'phone') {
      // S6b: the panel learned about the step on Today: the count on the More page does not move until the list is opened.
      await open(page, 'More');
      const line = main(page).getByRole('link', { name: /^Set up your gym/ });
      await expect(line).toContainText(/\d+ of 9/);
      await line.tap();
      await see(count(page, 10));
      await open(page, 'More');
      await expect(line).toContainText(/\d+ of 10/);
    }

    // S1: the place in the list and the reason.
    await fresh(page, look, '/setup', row(page));
    await see(count(page, 10));
    const before = await doneNow(page, 10);
    const rows = await main(page).getByRole('listitem').allInnerTexts();
    const at = rows.findIndex((r) => r.includes(TITLE));
    expect(rows[at - 1]).toContain('online');
    expect(rows[at + 1]).toContain('Print the check-in poster');
    expect(rows[at]).toContain(WHY);
    expect(rows[at]).not.toContain('Mark');
    await shot(page, look, '1-list', row(page));

    // S12: the reason, one line about the button, then the two buttons; the long texts are closed.
    await row(page).tap();
    await expect(page).toHaveURL(/#\/setup\/location$/);
    await see(head(page));
    await see(main(page).getByText(WHY));
    await expect(main(page).getByText(WHY)).toHaveCount(1);
    await see(page.getByTestId('checkin-spot-here'));
    for (const words of [NO_BUTTON, NEEDS_APP]) await see(card(page).getByText(words, { exact: true }));
    await see(card(page).getByText(NOT_HERE));
    await see(skip(page));
    await expect(card(page).getByText(IN_THE_APP)).toBeHidden();
    const how = card(page).getByTestId('checkin-spot-how');
    const [said, here, fold, skipBox] = await Promise.all([card(page).getByText(NO_BUTTON), page.getByTestId('checkin-spot-here'), how, skip(page)].map((l) => l.boundingBox()));
    expect(said.y + said.height, 'the line stands above the button').toBeLessThanOrEqual(here.y);
    expect(here.y + here.height, 'the button stands above "How it works"').toBeLessThanOrEqual(fold.y);
    expect(fold.y + fold.height, 'the way to skip stands under the card').toBeLessThanOrEqual(skipBox.y);
    // The line stands under the two buttons, and the round QR button does not touch it (MAIN read the pictures, 30 Dec).
    const [note, paste, title] = await Promise.all([card(page).getByText(NOT_HERE), page.getByTestId('checkin-spot-paste'), head(page)].map((l) => l.boundingBox()));
    expect(paste.y + paste.height, 'the line stands under the buttons').toBeLessThanOrEqual(note.y);
    expect(note.y + note.height, 'the line stands above "How it works"').toBeLessThanOrEqual(fold.y);
    const round = await page.getByTestId('invite-fab').boundingBox();
    const apart = !round || note.y + note.height <= round.y || round.y + round.height <= note.y || note.x + note.width <= round.x || round.x + round.width <= note.x;
    expect(apart, 'the round button does not cover the line').toBe(true);
    // The words of "Skip this step" start on the left line of the title.
    const skipWords = await skip(page).evaluate((b) => b.getBoundingClientRect().left + parseFloat(getComputedStyle(b).paddingLeft) + parseFloat(getComputedStyle(b).borderLeftWidth));
    expect(Math.abs(skipWords - title.x), 'one left line').toBeLessThanOrEqual(1);
    await see(page.getByRole('navigation', { name: 'Set up your gym' }).getByRole('button', { name: /^Next step: Print the check-in poster/ }));
    await shot(page, look, '2-page');
    await shot(page, look, '3-page-below', skip(page));

    // S13.
    await how.getByText('How it works', { exact: true }).tap();
    await see(card(page).getByText(IN_THE_APP));
    await see(card(page).getByText(ALWAYS));
    await shot(page, look, '4-how-it-works', card(page).getByText(IN_THE_APP));

    // S2: no reload between the save and the tick.
    await saveSpotHere(page);
    expect(server.spot).toMatchObject({ lat: 19.076, lng: 72.8777, on: true });
    await see(main(page).getByText(DONE));
    await expect(skip(page)).toHaveCount(0);
    await expect(main(page).getByText(NOT_HERE)).toHaveCount(0);
    // "How it works" is still open here: the line about the app stands once, and not again inside it.
    await expect(main(page).getByText(NEEDS_APP)).toHaveCount(1);
    await shot(page, look, '5-saved');
    await page.getByTestId('location-step-list').tap();
    await expect(page).toHaveURL(/#\/setup$/);
    await see(doneRow(page));
    await see(count(page, 10, before + 1));
    await shot(page, look, '6-list-ticked', doneRow(page));

    // S3: turned off later, the step stays ticked, and its page turns it on again.
    server.spot = { ...server.spot, on: false };
    await fresh(page, look, '/setup', doneRow(page));
    await doneRow(page).tap();
    await expect(card(page)).toContainText('Check-in by location is off. Your spot is saved.', { timeout: 15_000 });
    await page.getByTestId('checkin-spot-on').tap();
    await expect(card(page)).toContainText(`Members check in by location at ${GYM}.`, { timeout: 15_000 });
    await see(main(page).getByText(DONE));
  });

  test(`R1424 ${look.size}: "Skip this step" ticks it on every device and can be changed later`, async ({ page, browser }) => {
    const { server, setup } = await newGym(page);
    await page.context().grantPermissions(['geolocation']);
    await page.context().setGeolocation({ ...SPOT, accuracy: 12 });
    await fresh(page, look, '/setup', row(page));
    const before = await doneNow(page, 10);
    await row(page).tap();
    await see(skip(page));
    await skip(page).tap();
    await see(main(page).getByText(SKIPPED));
    await expect(skip(page)).toHaveCount(0);
    await expect.poll(() => setup.kept.ticked, { timeout: 15_000 }).toEqual(['location']);
    expect(server.spot).toBeNull();
    await shot(page, look, '7-skipped', main(page).getByText(SKIPPED));
    await page.getByTestId('location-step-list').tap();
    await see(doneRow(page));
    await see(main(page).getByText(LIST_SKIPPED));
    await see(count(page, 10, before + 1));
    await shot(page, look, '8-list-skipped', doneRow(page));

    if (look.size === 'phone') {
      const phone = await secondPhone(browser, server, new Date(NOW.getTime() + 10 * 60_000));
      await signIn(phone, OWNER.phone, OWNER.pin);
      await phone.goto('./#/setup');
      await see(doneRow(phone), { timeout: 15_000 });
      await see(main(phone).getByText(LIST_SKIPPED));
    }

    // S9: a later yes is stronger than the skip.
    await doneRow(page).tap();
    await saveSpotHere(page);
    await see(main(page).getByText(DONE));
    await expect(main(page).getByText(SKIPPED)).toHaveCount(0);
    await page.getByTestId('location-step-list').tap();
    await see(doneRow(page));
    await see(main(page).getByText(WHY));
    await expect(main(page).getByText(LIST_SKIPPED)).toHaveCount(0);
  });
}

for (const look of LOOKS) {
  test(`R1424 ${look.size}: before the new member app is out the list has no such step; after the signal it is there with no deploy`, async ({ page }) => {
    const { server, sw } = await newGym(page, { newApp: false });
    // S15: 9 steps, and no word about it in the list, on Today or in What's new.
    await fresh(page, look, '/setup', count(page, 9));
    await expect.poll(() => sw.asked, { timeout: 15_000 }).toBeGreaterThan(1);
    await settle(page);
    await see(count(page, 9));
    await expect(main(page).getByText(/by location/i)).toHaveCount(0);
    await shot(page, look, '12-before-the-app');
    await fresh(page, look, '/news', main(page).getByText('Today is shorter now.', { exact: false }));
    await expect(main(page).getByText(/check-in by location/i)).toHaveCount(0);

    // S16: the owner of MettleUp starts the offer; the gym's owner opens the panel and the list.
    sw.newApp = true;
    await fresh(page, look, '/setup', row(page));
    await see(count(page, 10));
    await shot(page, look, '13-after-the-signal', row(page));

    // S18: HQ gives no answer at the next opening: the step stays.
    sw.newApp = false;
    await fresh(page, look, '/setup', row(page));
    await settle(page);
    await see(count(page, 10));

    // S17: a browser that never knew the step, before the signal: a saved spot stands ticked, and nothing of it changes.
    server.spot = { lat: 19.076, lng: 72.8777, on: true, savedAt: NOW.toISOString() };
    const before = JSON.stringify(server.spot);
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mettleup.spotStep.')).forEach((k) => localStorage.removeItem(k)));
    await fresh(page, look, '/setup', doneRow(page));
    await see(count(page, 10));
    await doneRow(page).tap();
    await expect(card(page)).toContainText(`Members check in by location at ${GYM}.`, { timeout: 15_000 });
    expect(JSON.stringify(server.spot)).toBe(before);
  });
}

test('R1424 no internet, another device, a second branch, and a server without the calls', async ({ page }) => {
  const look = PHONE_LOOK;
  const { server } = await newGym(page);
  await fresh(page, look, '/setup', row(page));

  // S7 and S14: the read fails. The list keeps the step; the page says so, and "Try again" works.
  server.offline.add('owner_checkin_spot');
  await fresh(page, look, '/setup', row(page));
  await row(page).tap();
  await expect(card(page)).toContainText('We could not load this. Check your internet.', { timeout: 15_000 });
  await shot(page, look, '9-not-loaded');
  server.offline.delete('owner_checkin_spot');
  await page.getByTestId('checkin-spot-retry').tap();
  await see(page.getByTestId('checkin-spot-here'), { timeout: 15_000 });

  // S6d: the spot is saved on another device. This one ticks the step when the owner comes back to the tab.
  await fresh(page, look, '/setup', row(page));
  await settle(page);
  server.spot = { lat: 19.076, lng: 72.8777, on: true, savedAt: NOW.toISOString() };
  await wait(page, 61_000);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await see(doneRow(page), { timeout: 15_000 });

  // S5, S6c: a second branch takes the step away. Its address still says why.
  server.spotBranches = true;
  await fresh(page, look, '/setup', count(page, 9));
  await expect(main(page).getByText(TITLE)).toHaveCount(0);
  await fresh(page, look, '/setup/location', card(page));
  await expect(card(page)).toContainText('Check-in by location is for gyms with one branch for now.', { timeout: 15_000 });
  await expect(skip(page)).toHaveCount(0);
  await shot(page, look, '10-branches');

  // S6: a server without the calls: no step, and its address opens the list.
  server.spotBranches = false;
  server.spotServer = false;
  await fresh(page, look, '/setup/location', count(page, 9));
  await expect(page).toHaveURL(/#\/setup$/);
  await expect(main(page).getByText(TITLE)).toHaveCount(0);
});

test('R1424 a server that cannot keep the skip shows no "Skip this step"; the rest works; and the words in Hinglish', async ({ page }) => {
  const look = PHONE_LOOK;
  const { server } = await newGym(page, { location: false });
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ ...SPOT, accuracy: 12 });
  await fresh(page, look, '/setup/location', page.getByTestId('checkin-spot-here'));
  await settle(page);
  await see(main(page).getByText(NOT_HERE));
  await expect(skip(page)).toHaveCount(0);

  await fresh(page, look, '/setup/location', page.getByTestId('checkin-spot-here'), 'hinglish');
  await see(main(page).getByRole('heading', { name: 'Members ka check-in location se hone dein', level: 1 }));
  await shot(page, look, '11-page-hinglish');
  await fresh(page, look, '/setup/location', page.getByTestId('checkin-spot-here'));
  await saveSpotHere(page);
  await see(main(page).getByText(DONE));
  expect(server.spot).toMatchObject({ on: true });
});
