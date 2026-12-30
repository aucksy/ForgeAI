// F221 (openspec checkin-by-location, tasks 2.4, 2.6 and 2.12): the owner saves the gym's one spot in Settings, the Visits
// page shows how a visit came in and the desk can still check that member in (also with no internet), and the workout offer
// says how many days are by location only beside "Give". On a phone (360 x 800) and a computer (1280 x 900), both dark.
// Made-up people only. Pictures go to e2e/.results/uat/f221-<size>-<n>-<name>.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import {
  DESK, NOW, TODAY, addDeskPerson, addMember, addPlan, expectFitsPhone, openApp, secondPhone, see, sell, settle, sheet, signIn, startOnlineGym, wait,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
// The gym is made on the phone size; each part then looks at its own size.
test.use({ serviceWorkers: 'block', viewport: { width: 360, height: 800 } });

const PHONE_LOOK = { size: 'phone', width: 360, height: 800 };
const LOOKS = [PHONE_LOOK, { size: 'computer', width: 1280, height: 900 }];
const GYM = 'Shakti Gym';
const SPOT = { latitude: 19.076, longitude: 72.8777 };
const NEAR = { source: 'app', how: 'near' };

// F664 (R-1424): the reason, one line about the button and one about the app stand open; the two long texts are under "How it works".
const NO_SPOT = 'When a member works out at your gym and saves the workout in the MettleUp app, MettleUp marks their attendance. They allow location once.';
const NO_BUTTON = 'When this is on, the newest member app has no check-in button. Members can still scan your QR poster or check in at the desk.';
const IN_THE_APP = 'When this is on, the Gym tab of the newest member app has no check-in button. If a member does not allow location, or the app cannot find them at your gym, the app offers to scan the QR poster after the workout. A member who does not save a workout can scan the QR poster with the phone’s camera, or check in at the front desk.';
const ALWAYS = 'Members need the newest MettleUp app. A new or changed spot reaches their phones within 12 hours. These visits also count for a workout offer, and you see how many came by location.';
const BLOCKED = 'Your browser does not share its location with this page. Allow location for this page, then tap again. Or paste the spot from Google Maps.';
const NOT_EXACT = 'This device cannot find the exact spot. Open this page on your phone, inside your gym, and tap again. Or paste the spot from Google Maps.';
const BRANCHES = 'Check-in by location is for gyms with one branch for now. Members of your branches use the QR poster or the desk.';

const main = (page) => page.getByRole('main');
const card = (page) => page.getByTestId('checkin-spot-card');
const search = (page) => page.getByLabel('Type a name or the last 4 digits of a mobile');
const pill = (page) => main(page).getByText('In by location', { exact: true });
const dayBefore = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

/** `at` in the middle of the screen, then the picture. */
async function shot(page, look, name, at) {
  await see(at);
  await at.first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/f221-${look.size}-${name}.png`, animations: 'disabled' });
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

/** A record on the pretend server, as the gym's server writes it. */
function put(server, k, id, d) {
  server.version += 1;
  server.records.set(`${k}:${id}`, { k, id, x: false, ver: server.version, d: { id, gymId: server.gym.gymId, ...d } });
}
const visitId = (memberId, day) => `${memberId}:near:${day}`;
function putVisit(server, memberId, day, more = NEAR) {
  const id = more.how === 'near' ? visitId(memberId, day) : `${memberId}:desk:${day}`;
  put(server, 'visit', id, { memberId, visitedOn: day, checkedInAt: Date.parse(`${day}T07:10:00+05:30`), ...more });
}
function putMember(server, id, fullName, phone) {
  put(server, 'member', id, {
    fullName, phone, email: null, gender: null, dateOfBirth: null, address: null, emergencyName: null, emergencyPhone: null,
    joinedOn: '2026-09-01', photoUri: null, notes: null, archived: false, createdAt: 1, updatedAt: 1,
  });
}
const visit = (server, memberId) => server.records.get(`visit:${visitId(memberId, TODAY)}`)?.d;
/** What a visit by location is after the desk took it over: the same record and time, now the desk's. */
const takenOver = (server, memberId) => ({
  id: visitId(memberId, TODAY), gymId: server.gym.gymId, memberId, visitedOn: TODAY, checkedInAt: Date.parse(`${TODAY}T07:10:00+05:30`), source: 'desk',
});

/** An online gym whose server knows the spot, with Asha and Kabir on its list. */
async function gymWithTwo(page, before = () => {}) {
  const server = await openApp(page);
  server.spotServer = true;
  before(server);
  await startOnlineGym(page);
  putMember(server, 'asha', 'Asha Verma', '+919829011111');
  putMember(server, 'kabir', 'Kabir Shah', '+919829022222');
  return server;
}

/** The running offer, 10 workouts in 30 days for 3 days, as owner_save_offer leaves it. */
function putOffer(server, autoGive) {
  server.offers.unshift({
    id: 'offer-1', kind: 'workout', title: 'Train 10 times in 30 days, get 3 extra days', workouts: 10, windowDays: 30, rewardDays: 3, minMinutes: 20,
    minSets: 6, startsOn: TODAY, joinUntil: '2026-11-16', countAppCheckins: true, autoGive, createdAt: NOW.toISOString(), createdByName: 'Ramesh Sharma', stoppedAt: null,
  });
}
const joins = (server, id, counted, byLocation) => Object.assign(server.joinOffer(id, counted), { deskDays: counted - byLocation, appDays: byLocation, byLocation });
const offerRow = (page, name, state = 'Ready for reward') => page.getByRole('group', { name: `${name}: ${state}` });
const nearLine = (row) => row.getByTestId('offer-by-location');

for (const look of LOOKS) {
  test.describe(`F221 ${look.size}`, () => {
    test('Settings: no spot, paste two numbers, use this spot, set, turn off and on', async ({ page }) => {
      const server = await gymWithTwo(page);
      // Three of these four visits by location are in the 7 days that the card counts.
      for (const n of [0, 2, 6, 7]) putVisit(server, 'asha', dayBefore(n));
      await page.context().grantPermissions(['geolocation']);
      await page.context().setGeolocation({ ...SPOT, accuracy: 12 });

      await fresh(page, look, '/settings', card(page));
      await expect(card(page)).toContainText(NO_SPOT);
      await expect(card(page)).toContainText(NO_BUTTON);
      const how = card(page).getByTestId('checkin-spot-how');
      await expect(card(page).getByText(IN_THE_APP)).toBeHidden();
      await how.getByText('How it works', { exact: true }).tap();
      await see(card(page).getByText(IN_THE_APP));
      await see(card(page).getByText(ALWAYS));
      await how.getByText('How it works', { exact: true }).tap();
      await expect(card(page).getByText(ALWAYS)).toBeHidden();
      await expect(card(page)).toContainText('Stand inside your gym with your phone, then tap “Use this spot”.');
      await expect(page.getByTestId('checkin-spot-here')).toHaveText('Use this spot');
      await shot(page, look, '1-no-spot', card(page));

      // Paste: a link, a spot outside India and other text save nothing, and each says what to do.
      await page.getByTestId('checkin-spot-paste').tap();
      const paste = sheet(page, 'Paste it from Google Maps');
      const box = paste.getByLabel('Spot from Google Maps');
      await expect(paste).toContainText('In Google Maps, hold your finger on your gym. Copy the two numbers and paste them here.');
      for (const [typed, words] of [
        ['https://maps.app.goo.gl/AbC123', 'Please paste the two numbers, not a link. In Google Maps, hold your finger on your gym to see them.'],
        ['51.5072, -0.1276', 'This spot is not in India. Please copy the two numbers again.'],
        ['Shakti Gym, Andheri West', 'We cannot read a spot in this text. Paste two numbers, for example 19.0760, 72.8777.'],
      ]) {
        await box.fill(typed);
        await page.getByTestId('checkin-spot-next').tap();
        await expect(paste).toContainText(words);
      }
      await shot(page, look, '2-bad-paste', box);

      await box.fill('(19.0760, 72.8777)');
      await page.getByTestId('checkin-spot-next').tap();
      const ask = sheet(page, `Is this ${GYM}?`);
      const map = ask.getByTestId('checkin-spot-map');
      await expect(ask).toContainText('Open the map. If the pin is on your gym, tap “Yes, save”.');
      await expect(map).toHaveText('See the spot on Google Maps');
      await expect(map).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=19.076000,72.877700');
      await expect(page.getByTestId('checkin-spot-yes')).toHaveText('Yes, save');
      await expect(page.getByTestId('checkin-spot-back')).toHaveText('No, go back');
      await shot(page, look, '3-is-this-your-gym', map);

      // "No, go back" saves nothing and keeps the typed text; then this device's own spot is saved.
      await page.getByTestId('checkin-spot-back').tap();
      await expect(box).toHaveValue('(19.0760, 72.8777)');
      await paste.getByRole('button', { name: 'Close' }).tap();
      await expect(paste).toHaveCount(0);
      expect(server.spot).toBeNull();
      await page.getByTestId('checkin-spot-here').tap();
      await see(ask);
      await page.getByTestId('checkin-spot-yes').tap();
      await expect(card(page)).toContainText(`Members check in by location at ${GYM}. Saved on 17 Oct 2026. Visits by location in 7 days: 3.`, { timeout: 15_000 });
      expect(server.spot).toEqual({ lat: 19.076, lng: 72.8777, on: true, savedAt: NOW.toISOString() });
      await expect(ask).toHaveCount(0);
      await expect(page.getByTestId('checkin-spot-here')).toHaveCount(0);
      await expect(page.getByTestId('checkin-spot-again')).toHaveText('Set the spot again');
      await shot(page, look, '4-set', card(page));

      // Turn off asks first. "Keep it on" changes nothing.
      await page.getByTestId('checkin-spot-off').tap();
      const off = sheet(page, 'Turn off check-in by location?');
      await shot(page, look, '5-turn-off-question', off.getByText('Members then check in at the desk or with the QR poster.'));
      await page.getByTestId('checkin-spot-keep').tap();
      await expect(off).toHaveCount(0);
      expect(server.spot.on).toBe(true);
      await page.getByTestId('checkin-spot-off').tap();
      await page.getByTestId('checkin-spot-off-yes').tap();
      await expect(card(page)).toContainText('Check-in by location is off. Your spot is saved.', { timeout: 15_000 });
      expect(server.spot.on).toBe(false);
      await shot(page, look, '6-off', card(page));
      await page.getByTestId('checkin-spot-on').tap();
      await expect(card(page)).toContainText('Visits by location in 7 days: 3.', { timeout: 15_000 });
      expect(server.spot.on).toBe(true);

      if (look.size === 'phone') {
        await fresh(page, look, '/settings', card(page), 'hinglish');
        await expect(card(page)).toContainText(`${GYM} mein members ka check-in location se hota hai. 17 Oct 2026 ko save hua. 7 din mein location se visits: 3.`);
        await shot(page, look, '7-set-hinglish', card(page));
      }
    });

    test('Settings: the browser blocks location, a device that knows only the area, no internet, more than one branch', async ({ page }) => {
      // The first read ever fails on this device: no card, and no half card. The next opening of Settings reads again.
      // (The panel asks for the spot at its first opening too, for "Set up your gym", so the internet is off from the start.)
      const server = await gymWithTwo(page, (s) => s.offline.add('owner_checkin_spot'));
      const other = main(page).getByRole('heading', { name: 'Gym timings', exact: true });
      let asked = 0;
      page.on('request', (r) => { if (r.url().includes('/rpc/owner_checkin_spot')) asked += 1; });
      await fresh(page, look, '/settings', other);
      await expect.poll(() => asked, { timeout: 15_000 }).toBeGreaterThan(0);
      await wait(page, 3000);
      await expect(card(page)).toHaveCount(0);
      server.offline.delete('owner_checkin_spot');
      // Another permission is given, so the browser says no to location at once and asks nothing.
      await page.context().grantPermissions(['clipboard-read']);
      await fresh(page, look, '/settings', card(page));
      await page.getByTestId('checkin-spot-here').tap();
      await see(card(page).getByText(BLOCKED), { timeout: 25_000 });
      await shot(page, look, '8-browser-blocks', card(page).getByText(BLOCKED));

      // Paste still works. The first save gets no internet: it says so, and the second tap saves.
      await page.getByTestId('checkin-spot-paste').tap();
      await sheet(page, 'Paste it from Google Maps').getByLabel('Spot from Google Maps').fill('19.0760 72.8777');
      await page.getByTestId('checkin-spot-next').tap();
      const ask = sheet(page, `Is this ${GYM}?`);
      server.offline.add('owner_save_checkin_spot');
      await page.getByTestId('checkin-spot-yes').tap();
      await expect(ask).toContainText('Could not save. Check your internet, then tap again.', { timeout: 20_000 });
      expect(server.spot).toBeNull();
      server.offline.delete('owner_save_checkin_spot');
      await page.getByTestId('checkin-spot-yes').tap();
      await expect(card(page)).toContainText('Visits by location in 7 days: 0.', { timeout: 15_000 });
      expect(server.spot).toMatchObject({ lat: 19.076, lng: 72.8777, on: true });

      server.spot = null;
      await page.context().grantPermissions(['geolocation']);
      await page.context().setGeolocation({ ...SPOT, accuracy: 500 });
      await fresh(page, look, '/settings', card(page));
      await page.getByTestId('checkin-spot-here').tap();
      await see(card(page).getByText(NOT_EXACT), { timeout: 25_000 });
      expect(server.spot).toBeNull();
      await shot(page, look, '9-not-exact', card(page).getByText(NOT_EXACT));

      server.offline.add('owner_checkin_spot');
      await fresh(page, look, '/settings', card(page));
      await expect(card(page)).toContainText('We could not load this. Check your internet.', { timeout: 15_000 });
      await shot(page, look, '10-not-loaded', card(page));
      server.offline.delete('owner_checkin_spot');
      await page.getByTestId('checkin-spot-retry').tap();
      await see(page.getByTestId('checkin-spot-here'), { timeout: 15_000 });

      server.spotBranches = true;
      await fresh(page, look, '/settings', card(page));
      await expect(card(page)).toContainText(BRANCHES);
      await expect(card(page).getByRole('button')).toHaveCount(0);
      await shot(page, look, '11-branches', card(page));
    });

    test('Visits: the tag "Location", the pill "In by location", and the desk checks that member in', async ({ page }) => {
      const server = await gymWithTwo(page);
      putVisit(server, 'asha', TODAY);
      putVisit(server, 'kabir', TODAY, { source: 'desk' });
      await fresh(page, look, '/attendance', search(page));
      const tag = main(page).getByText('Location', { exact: true });
      await see(tag, { timeout: 15_000 });
      await expect(tag).toHaveCount(1);
      await expect(tag).toHaveAttribute('title', 'Checked in by location with the MettleUp app');
      await expect(main(page).getByText('App', { exact: true })).toHaveCount(0);
      await shot(page, look, '12-visits-tag', tag);

      // A member the desk checked in reads as before.
      await search(page).fill('Kabir');
      await see(main(page).getByText('✓ Already in'));
      await expect(pill(page)).toHaveCount(0);

      await search(page).fill('Asha');
      await see(pill(page));
      await expect(main(page).getByText('✓ Already in')).toHaveCount(0);
      // The row is as wide as the search box: nothing stands outside it, and the button does not touch the pill.
      const button = main(page).getByTestId('visits-check-in');
      const [box, tap, plan] = await Promise.all([search(page).boundingBox(), button.boundingBox(), button.locator('xpath=..').getByText('No membership', { exact: true }).boundingBox()]);
      if (look.size === 'phone') expect(tap.x + tap.width, 'inside the row').toBeLessThanOrEqual(box.x + box.width);
      expect(plan.x + plan.width, 'beside the button').toBeLessThanOrEqual(tap.x);
      await shot(page, look, '13-visits-pill', pill(page));

      // The desk's tap: one visit still, now the desk's, with its first time.
      await main(page).getByRole('button', { name: 'Check in', exact: true }).tap();
      await see(page.getByText('Asha Verma checked in.'));
      await expect.poll(() => visit(server, 'asha'), { timeout: 15_000 }).toEqual(takenOver(server, 'asha'));
      expect(server.rows('visit')).toHaveLength(2);
      await expect(tag).toHaveCount(0);
      await search(page).fill('Asha');
      const already = main(page).getByText('✓ Already in');
      await see(already);
      await expect(pill(page)).toHaveCount(0);
      await shot(page, look, '14-visits-after-the-desk', already);

      // "Undo" on a visit by location: it is gone, and the desk can still check that member in. One visit, the desk's.
      putMember(server, 'meera', 'Meera Nair', '+919829033333');
      putVisit(server, 'meera', TODAY);
      await fresh(page, look, '/attendance', search(page));
      await see(tag, { timeout: 15_000 });
      await main(page).getByRole('button', { name: 'Undo check-in for Meera Nair' }).tap();
      await see(page.getByText('Check-in removed for Meera Nair.'));
      await expect(tag).toHaveCount(0);
      const mine = () => server.rows('visit').filter((v) => v.memberId === 'meera');
      await expect.poll(() => mine().length, { timeout: 15_000 }).toBe(0);
      await search(page).fill('Meera');
      await expect(pill(page)).toHaveCount(0);
      await main(page).getByRole('button', { name: 'Check in', exact: true }).tap();
      await see(page.getByText('Meera Nair checked in.'));
      await expect.poll(() => mine().map((v) => [v.source, v.how ?? null]), { timeout: 15_000 }).toEqual([['desk', null]]);

      // The same from the member's own page.
      server.records.delete(`visit:kabir:desk:${TODAY}`);
      putVisit(server, 'kabir', TODAY);
      await fresh(page, look, '/members/kabir', page.getByRole('heading', { name: 'Kabir Shah', exact: true }));
      await main(page).getByRole('button', { name: 'Check in', exact: true }).tap();
      await see(main(page).getByRole('button', { name: 'Checked in today' }), { timeout: 15_000 });
      await expect.poll(() => visit(server, 'kabir'), { timeout: 15_000 }).toEqual(takenOver(server, 'kabir'));
    });

    test('Workout offer: how many days are by location only, beside "Give", and when the offer gives by itself', async ({ page }) => {
      const server = await openApp(page);
      server.offerServer = true;
      await startOnlineGym(page);
      await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
      await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
      await sell(page, { received: '1500' });
      const asha = server.rows('member').find((m) => m.fullName === 'Asha Verma').id;

      // No spot and no visit by location: the form and a running offer say nothing about location.
      const auto = page.getByRole('button', { name: 'MettleUp gives them when a member qualifies' });
      const waits = main(page).getByText('When a workout was checked in by location only, the member waits under “Ready for reward” for your tap.');
      server.spotServer = true;
      let before = server.calls.length;
      // Two parts of the panel read the spot at an opening: "Set up your gym" and this form.
      const spotRead = () => server.calls.slice(before).filter((c) => c === 'owner_checkin_spot').length > 1;
      await fresh(page, look, '/messages/offer', auto);
      await expect.poll(spotRead, { timeout: 15_000 }).toBe(true);
      await settle(page);
      await see(main(page).getByRole('button', { name: 'Desk and QR poster', exact: true }));
      await auto.tap();
      await expect(auto).toHaveAttribute('aria-pressed', 'true');
      await expect(waits).toHaveCount(0);
      await expect(main(page).getByRole('button', { name: 'Desk, QR poster and location', exact: true })).toHaveCount(0);
      await shot(page, look, '21-offer-form-no-spot', auto);
      putOffer(server, true);
      const oldWords = main(page).getByText('MettleUp gives the days when a member qualifies. Desk and QR poster check-ins count.', { exact: true });
      before = server.calls.length;
      await fresh(page, look, '/messages/offer', oldWords);
      await expect.poll(spotRead, { timeout: 15_000 }).toBe(true);
      await settle(page);
      await see(oldWords);
      server.offers.shift();

      // The spot is on: the form says what counts and when the owner has to tap.
      server.spot = { lat: 19.076, lng: 72.8777, on: true, savedAt: NOW.toISOString() };
      await fresh(page, look, '/messages/offer', auto);
      await see(main(page).getByRole('button', { name: 'Desk, QR poster and location', exact: true }), { timeout: 15_000 });
      await expect(waits).toHaveCount(0);
      await auto.tap();
      await shot(page, look, '15-offer-form', waits);

      // 5 of 12, 1 of 10, none, and two days of a member who has not earned it yet.
      putMember(server, 'kabir', 'Kabir Shah', '+919829022222');
      putMember(server, 'meera', 'Meera Nair', '+919829033333');
      putMember(server, 'dev', 'Dev Rao', '+919829044444');
      putOffer(server, false);
      joins(server, asha, 12, 5);
      joins(server, 'kabir', 10, 1);
      joins(server, 'meera', 10, 0);
      joins(server, 'dev', 6, 2);
      const row = offerRow(page, 'Asha Verma');
      await fresh(page, look, '/messages/offer', row);
      await expect(main(page)).toContainText('The desk gives the days with one tap. Desk, QR poster and location check-ins count.');
      await expect(row).toContainText('12 workouts, 10 needed · desk 7 · app 5 · until ');
      await expect(offerRow(page, 'Kabir Shah')).toContainText('10 of 10 workouts · desk 9 · app 1 · until ');
      await expect(nearLine(row)).toHaveText('5 of the 12 workouts were checked in by location only.');
      await expect(nearLine(offerRow(page, 'Kabir Shah'))).toHaveText('1 of the 10 workouts was checked in by location only.');
      await see(offerRow(page, 'Meera Nair').getByRole('button', { name: 'Give 3 days to Meera Nair' }));
      await expect(nearLine(offerRow(page, 'Meera Nair'))).toHaveCount(0);
      await see(offerRow(page, 'Dev Rao', 'In the offer'));
      await expect(page.getByTestId('offer-by-location')).toHaveCount(2);
      await shot(page, look, '16-offer-5-days', row);
      await shot(page, look, '17-offer-1-day', offerRow(page, 'Kabir Shah'));

      // The offer gives by itself: these members wait for a tap, and the days are then given as always.
      server.offers[0].autoGive = true;
      await fresh(page, look, '/messages/offer', row);
      await expect(main(page)).toContainText('MettleUp gives the days when a member qualifies. When a workout was checked in by location only, you give the days with one tap.');
      await expect(row).toContainText('5 of the 12 workouts were checked in by location only.');
      await expect(row).toContainText('Please look, then tap Give.');
      await expect(page.getByText('Please look, then tap Give.')).toHaveCount(2);
      await shot(page, look, '18-offer-gives-by-itself', row);
      await row.getByRole('button', { name: 'Give 3 days to Asha Verma' }).tap();
      const given = offerRow(page, 'Asha Verma', 'Rewarded');
      await see(given, { timeout: 15_000 });
      await expect(given).toContainText('Extended free by 3 days (reward) · by Ramesh Sharma · new last day 19 Nov 2026');
      await expect(nearLine(given)).toHaveCount(0);
    });
  });
}

test('F221 the answer to a save is lost: the card reads the spot again and shows it as saved', async ({ page }) => {
  const server = await gymWithTwo(page);
  await fresh(page, PHONE_LOOK, '/settings', card(page));
  // The server saves the spot, and its answer never reaches the page (a page's own route wins over the pretend server's).
  let lost = 0;
  await page.route(/\/rest\/v1\/rpc\/owner_save_checkin_spot$/, async (route) => {
    server.answer('owner_save_checkin_spot', route.request().postDataJSON());
    lost += 1;
    await route.abort('internetdisconnected');
  });
  await page.getByTestId('checkin-spot-paste').tap();
  await sheet(page, 'Paste it from Google Maps').getByLabel('Spot from Google Maps').fill('19.0760, 72.8777');
  await page.getByTestId('checkin-spot-next').tap();
  await page.getByTestId('checkin-spot-yes').tap();
  await expect(card(page)).toContainText(`Members check in by location at ${GYM}. Saved on 17 Oct 2026.`, { timeout: 20_000 });
  await expect(sheet(page, `Is this ${GYM}?`)).toHaveCount(0);
  await expect(page.getByText('Could not save. Check your internet, then tap again.')).toHaveCount(0);
  expect(lost).toBe(1);
  expect(server.spot).toMatchObject({ lat: 19.076, lng: 72.8777, on: true });
  await shot(page, PHONE_LOOK, '22-lost-answer', card(page));
});

test('F221 no internet: the desk checks in a member before and after the visit by location; one visit each, the desk’s', async ({ page }) => {
  const server = await gymWithTwo(page);
  putVisit(server, 'asha', TODAY);
  await fresh(page, PHONE_LOOK, '/attendance', search(page));
  await search(page).fill('Asha');
  await see(pill(page), { timeout: 15_000 });

  server.disconnect();
  await wait(page, 16_000); // the panel's own look every 15 seconds finds no internet
  const bar = page.getByRole('status').filter({ hasText: 'Offline: ' });
  await see(bar, { timeout: 15_000 });

  // Asha's visit was there before the tap.
  await main(page).getByRole('button', { name: 'Check in', exact: true }).tap();
  await see(page.getByText('Asha Verma checked in.'), { timeout: 15_000 });
  await expect(bar).toContainText('1 waiting to send.');
  await search(page).fill('Asha');
  await see(main(page).getByText('✓ Already in'));
  await expect(pill(page)).toHaveCount(0);
  await shot(page, PHONE_LOOK, '19-no-internet', main(page).getByText('✓ Already in'));

  // Kabir's lands on the server after the desk's tap.
  await search(page).fill('Kabir');
  await main(page).getByRole('button', { name: 'Check in', exact: true }).tap();
  await expect(bar).toContainText('2 waiting to send.', { timeout: 15_000 });
  putVisit(server, 'kabir', TODAY);
  expect(visit(server, 'asha').how).toBe('near');

  server.reconnect();
  await wait(page, 16_000);
  await expect.poll(() => [visit(server, 'asha'), visit(server, 'kabir')], { timeout: 30_000 }).toEqual([takenOver(server, 'asha'), takenOver(server, 'kabir')]);
  expect(server.rows('visit')).toHaveLength(2);
  await expect(bar).toHaveCount(0, { timeout: 20_000 });
  await expect(main(page).getByText('Location', { exact: true })).toHaveCount(0);
});

test('F221 front desk: no card in Settings; the desk reads the days by location beside "Give"', async ({ page, browser }) => {
  const server = await gymWithTwo(page);
  server.offerServer = true;
  server.spot = { lat: 19.076, lng: 72.8777, on: true, savedAt: NOW.toISOString() };
  await addDeskPerson(page);
  putOffer(server, true);
  joins(server, 'asha', 12, 5);
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone);

  const before = server.calls.length;
  await desk.setViewportSize({ width: PHONE_LOOK.width, height: PHONE_LOOK.height });
  await desk.evaluate(() => { window.location.hash = '/settings'; });
  await settle(desk);
  await expect(main(desk)).not.toBeEmpty();
  await expect(card(desk)).toHaveCount(0);
  expect(server.calls.slice(before).filter((fn) => fn.includes('checkin_spot'))).toEqual([]);

  const row = offerRow(desk, 'Asha Verma');
  await fresh(desk, PHONE_LOOK, '/messages/offer', row);
  await expect(nearLine(row)).toContainText('5 of the 12 workouts were checked in by location only.');
  await expect(nearLine(row)).toContainText('Please look, then tap Give.');
  await shot(desk, PHONE_LOOK, '20-front-desk-offer', row);
});
