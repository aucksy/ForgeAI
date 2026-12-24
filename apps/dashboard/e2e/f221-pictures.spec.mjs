// F221 (openspec checkin-by-location, task 0.2): the real pictures of the panel part, against the pretend gym server, on a
// phone (360 x 800, dark) and a computer (1280 x 900, dark): the card in Settings in each state, the tag "Location" and
// the pill "In by location" on the Visits page. Each picture step also checks its words.
// Made-up people only. Pictures go to e2e/.results/uat/f221-<size>-<n>-<name>.png.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, TODAY, addMember, expectFitsPhone, openApp, see, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
test.use({ serviceWorkers: 'block' });

const LOOKS = [
  { size: 'phone', width: 360, height: 800 },
  { size: 'computer', width: 1280, height: 900 },
];
const GYM = 'Shakti Gym';
const SPOT = { latitude: 19.076, longitude: 72.8777 };
const ALWAYS = 'Members need the newest MettleUp app. These visits count for attendance. For free days, members check in at the desk or with the QR poster.';

const main = (page) => page.getByRole('main');
const card = (page) => page.getByTestId('checkin-spot-card');
const dayBefore = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

/** `at` in the middle of the screen, then the picture. */
async function shot(page, look, name, at) {
  await see(at);
  await at.first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/f221-${look.size}-${name}.png`, animations: 'disabled' });
}

/** The page at `path`, loaded new, in this size, dark. The gym was made on the phone size. */
async function fresh(page, look, path, lang = 'en') {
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
  await see(page.getByRole('heading', { level: 1 }).first(), { timeout: 15_000 });
}

function putVisit(server, memberId, day, more) {
  server.version += 1;
  const id = `${memberId}:${more.how ?? 'desk'}:${day}`;
  const d = { id, gymId: server.gym.gymId, memberId, visitedOn: day, checkedInAt: Date.parse(`${day}T07:10:00+05:30`), ...more };
  server.records.set(`visit:${id}`, { k: 'visit', id, x: false, ver: server.version, d });
}
const NEAR = { source: 'app', how: 'near' };
const memberId = (server, name) => {
  const m = server.rows('member').find((x) => x.fullName === name);
  if (!m) throw new Error(`no member ${name}`);
  return m.id;
};

async function gymWithAsha(page) {
  const server = await openApp(page);
  server.spotServer = true;
  await startOnlineGym(page);
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await expect.poll(() => server.rows('member').length, { timeout: 15_000 }).toBe(1);
  return server;
}

for (const look of LOOKS) {
  test.describe(`F221 pictures, ${look.size}`, () => {
    test.use({ viewport: { width: 360, height: 800 } });

    test('the card: no spot, a bad paste, "Is this your gym?", set, turn off, off, and on again', async ({ page }) => {
      const server = await gymWithAsha(page);
      // Three of these four visits by location are in the 7 days that the card counts.
      for (const n of [0, 2, 6, 7]) putVisit(server, memberId(server, 'Asha Verma'), dayBefore(n), NEAR);
      await page.context().grantPermissions(['geolocation']);
      await page.context().setGeolocation({ ...SPOT, accuracy: 12 });

      await fresh(page, look, '/settings');
      await see(card(page), { timeout: 15_000 });
      await expect(card(page)).toContainText(`Set the spot of ${GYM} once. After that, a member who starts a workout at your gym is checked in by itself. Members can always use the QR poster too.`);
      await expect(card(page)).toContainText(ALWAYS);
      await expect(card(page)).toContainText('Stand inside your gym with your phone, then tap.');
      await expect(page.getByTestId('checkin-spot-here')).toHaveText('Use this spot');
      await shot(page, look, '1-no-spot', card(page));

      await page.getByTestId('checkin-spot-paste').tap();
      const paste = sheet(page, 'Paste it from Google Maps');
      const box = paste.getByLabel('Spot from Google Maps');
      await expect(paste).toContainText('In Google Maps, hold your finger on your gym. Copy the two numbers and paste them here.');
      await box.fill('https://maps.app.goo.gl/AbC123');
      await page.getByTestId('checkin-spot-next').tap();
      await expect(paste).toContainText('Please paste the two numbers, not a link. In Google Maps, hold your finger on your gym to see them.');
      await box.fill('51.5072, -0.1276');
      await page.getByTestId('checkin-spot-next').tap();
      await expect(paste).toContainText('This spot is not in India. Please copy the two numbers again.');
      await box.fill('Shakti Gym, Andheri West');
      await page.getByTestId('checkin-spot-next').tap();
      const bad = paste.getByText('We cannot read a spot in this text. In Google Maps, hold your finger on your gym. Then copy the two numbers, for example 19.0760, 72.8777.');
      await shot(page, look, '2-bad-paste', bad);

      await box.fill('(19.0760, 72.8777)');
      await page.getByTestId('checkin-spot-next').tap();
      const ask = sheet(page, `Is this ${GYM}?`);
      await expect(ask.getByTestId('checkin-spot-map')).toHaveText('See the spot on Google Maps');
      await expect(ask.getByTestId('checkin-spot-map')).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=19.076000,72.877700');
      await expect(ask).toContainText('Open the map first. If the pin is on your gym, tap “Yes, save”.');
      await expect(page.getByTestId('checkin-spot-yes')).toHaveText('Yes, save');
      await expect(page.getByTestId('checkin-spot-back')).toHaveText('No, go back');
      await shot(page, look, '3-is-this-your-gym', ask.getByTestId('checkin-spot-map'));

      // Back to the paste box, close it, and save with this device's own spot.
      await page.getByTestId('checkin-spot-back').tap();
      await expect(box).toHaveValue('(19.0760, 72.8777)');
      await paste.getByRole('button', { name: 'Close' }).tap();
      expect(server.spot).toBeNull();
      await page.getByTestId('checkin-spot-here').tap();
      await see(ask);
      await page.getByTestId('checkin-spot-yes').tap();
      await expect(card(page)).toContainText(`Members check in by location at ${GYM}. Saved on 17 Oct 2026. Visits by location in 7 days: 3.`, { timeout: 15_000 });
      expect(server.spot).toEqual({ lat: 19.076, lng: 72.8777, on: true, savedAt: NOW.toISOString() });
      await expect(ask).toHaveCount(0);
      await expect(page.getByTestId('checkin-spot-here')).toHaveCount(0);
      await shot(page, look, '4-set', card(page));

      await page.getByTestId('checkin-spot-again').tap();
      await see(page.getByTestId('checkin-spot-here'));
      await page.getByTestId('checkin-spot-again').tap();
      await expect(page.getByTestId('checkin-spot-here')).toHaveCount(0);

      await page.getByTestId('checkin-spot-off').tap();
      const off = sheet(page, 'Turn off check-in by location?');
      await expect(page.getByTestId('checkin-spot-keep')).toHaveText('Keep it on');
      await expect(page.getByTestId('checkin-spot-off-yes')).toHaveText('Turn off');
      await shot(page, look, '5-turn-off-question', off.getByText('Members then check in at the desk or with the QR poster.'));
      await page.getByTestId('checkin-spot-keep').tap();
      await expect(off).toHaveCount(0);
      expect(server.spot.on).toBe(true);

      await page.getByTestId('checkin-spot-off').tap();
      await page.getByTestId('checkin-spot-off-yes').tap();
      await expect(card(page)).toContainText('Check-in by location is off. Your spot is saved.', { timeout: 15_000 });
      await expect(page.getByTestId('checkin-spot-on')).toHaveText('Turn on');
      await expect(card(page).getByTestId('checkin-spot-map')).toHaveText('See the spot on Google Maps');
      expect(server.spot.on).toBe(false);
      await shot(page, look, '6-off', card(page));

      await page.getByTestId('checkin-spot-on').tap();
      await expect(card(page)).toContainText('Visits by location in 7 days: 3.', { timeout: 15_000 });

      if (look.size === 'phone') {
        await fresh(page, look, '/settings', 'hinglish');
        await expect(card(page)).toContainText(`${GYM} mein members ka check-in location se hota hai. 17 Oct 2026 ko save hua. 7 din mein location se visits: 3.`, { timeout: 15_000 });
        await expect(card(page)).toContainText('Jagah phir se set karein');
        await shot(page, look, '12-set-hinglish', card(page));
      }
    });

    test('the card: location blocked, not exact, more than one branch, and not loaded', async ({ page }) => {
      const server = await openApp(page);
      server.spotServer = true;
      await startOnlineGym(page);
      // Another permission is given, so the browser says no to location at once and asks nothing.
      await page.context().grantPermissions(['clipboard-read']);
      await fresh(page, look, '/settings');
      await see(card(page), { timeout: 15_000 });
      await page.getByTestId('checkin-spot-here').tap();
      const blocked = card(page).getByText('Your browser does not share its location with this page. Allow location for this page, then tap again. Or paste the spot from Google Maps.');
      await see(blocked, { timeout: 25_000 });
      await shot(page, look, '7-browser-blocks', card(page));

      await page.context().grantPermissions(['geolocation']);
      await page.context().setGeolocation({ ...SPOT, accuracy: 500 });
      await fresh(page, look, '/settings');
      await see(card(page), { timeout: 15_000 });
      await page.getByTestId('checkin-spot-here').tap();
      const rough = card(page).getByText('This device cannot find the exact spot. Stand inside your gym with your phone, near a window, and tap again. Or paste the spot from Google Maps.');
      await see(rough, { timeout: 25_000 });
      expect(server.spot).toBeNull();
      await shot(page, look, '8-not-exact', card(page));

      server.spotBranches = true;
      await fresh(page, look, '/settings');
      await expect(card(page)).toContainText('Check-in by location is for gyms with one branch for now. Members of your branches use the QR poster or the desk.', { timeout: 15_000 });
      await expect(card(page).getByRole('button')).toHaveCount(0);
      await shot(page, look, '9-branches', card(page));

      server.spotBranches = false;
      server.offline.add('owner_checkin_spot');
      await fresh(page, look, '/settings');
      await expect(card(page)).toContainText('We could not load this. Check your internet.', { timeout: 15_000 });
      await shot(page, look, '13-not-loaded', card(page));
      server.offline.delete('owner_checkin_spot');
      await page.getByTestId('checkin-spot-retry').tap();
      await see(page.getByTestId('checkin-spot-here'), { timeout: 15_000 });
    });

    test('Visits: the tag "Location", and the pill "In by location" beside "Check in"', async ({ page }) => {
      const server = await gymWithAsha(page);
      await addMember(page, { name: 'Kabir Shah', phone: '98290 22222' });
      await expect.poll(() => server.rows('member').length, { timeout: 15_000 }).toBe(2);
      putVisit(server, memberId(server, 'Asha Verma'), TODAY, NEAR);
      putVisit(server, memberId(server, 'Kabir Shah'), TODAY, { source: 'desk' });

      await fresh(page, look, '/attendance');
      const tag = main(page).getByText('Location', { exact: true });
      await see(tag, { timeout: 15_000 });
      await expect(tag).toHaveCount(1);
      await expect(tag).toHaveAttribute('title', 'Checked in by location with the MettleUp app');
      await expect(main(page).getByText('App', { exact: true })).toHaveCount(0);
      await shot(page, look, '10-visits-tag', tag);

      const search = page.getByLabel('Type a name or the last 4 digits of a mobile');
      await search.fill('Kabir');
      await see(main(page).getByText('✓ Already in'));
      await expect(main(page).getByText('In by location', { exact: true })).toHaveCount(0);
      await search.fill('Asha');
      const pill = main(page).getByText('In by location', { exact: true });
      await see(pill);
      await expect(main(page).getByText('✓ Already in')).toHaveCount(0);
      await expect(main(page).getByRole('button', { name: 'Check in', exact: true })).toHaveCount(1);
      await shot(page, look, '11-visits-pill', pill);
    });
  });
}
