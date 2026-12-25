// R-1207 (openspec desk-small-2, part B), lines 18 and 20, on the real screens of the gym panel, against the pretend gym
// server. Each test runs on a phone (360 x 800, dark) and on a computer (1280 x 800, dark).
//  - free days for a friend: days given by hand are asked about, two desks give them one time, and the mark is never shown;
//  - Diet plans and Workout plans say how many members have joined in the app.
// Made-up people only. Pictures go to e2e/.results/uat/small-2c-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';
import * as XLSX from 'xlsx';

import { NOW, OWNER, TODAY, addMember, addPlan, expectFitsPhone, openApp, openMember, openSettings, secondPhone, see, sell, sheet, signIn, startOnlineGym, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
test.use({ serviceWorkers: 'block' });

const LOOKS = [
  { size: 'phone', theme: 'dark', width: 360, height: 800 },
  { size: 'computer', theme: 'dark', width: 1280, height: 800 },
];
const main = (page) => page.getByRole('main');
const reach = (page) => page.getByTestId('app-reach');

async function shot(page, look, name, at) {
  if (at) await see(at);
  await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/small-2c-${look.size}-${name}.png`, animations: 'disabled' });
}

/** The page at `path`, loaded new, in this size and these colours. The gym was made on the phone size. */
async function fresh(page, look, path, { lang = 'en' } = {}) {
  await page.setViewportSize({ width: look.width, height: look.height });
  await page.evaluate(
    ([mode, words, hash]) => {
      localStorage.setItem('forgeai.theme.v1', mode);
      localStorage.setItem('forgeai.lang.v1', words);
      window.location.hash = hash;
    },
    [look.theme, lang, path],
  );
  await page.reload();
  await see(page.getByRole('heading', { level: 1 }).first(), { timeout: 15_000 });
}

function recordOf(server, k, is = () => true) {
  const r = [...server.records.values()].find((x) => x.k === k && !x.x && is(x.d));
  if (!r) throw new Error(`no ${k}`);
  return r;
}
const ashaId = (server) => recordOf(server, 'member', (d) => d.fullName === 'Asha Verma').id;
const planOf = (server) => recordOf(server, 'membership', (d) => d.memberId === ashaId(server)).d;

/** A friend Asha invited, who joined: the enquiry as the gym's server has it. */
function friendJoined(server, name, id) {
  server.version += 1;
  server.records.set(`enquiry:${id}`, {
    k: 'enquiry',
    id,
    x: false,
    ver: server.version,
    d: {
      id,
      gymId: server.gym.gymId,
      name,
      phone: id === RAVI ? '+919829044444' : '+919829055555',
      interest: 'Best time to train: Evening',
      followUpOn: TODAY,
      status: 'joined',
      memberId: null,
      source: 'friend',
      referral: { by: 'Asha Verma', memberId: ashaId(server), time: 'evening' },
      createdAt: NOW.getTime(),
      updatedAt: NOW.getTime(),
    },
  });
}
const RAVI = 'friend-0a1b2c3d4e5f60718293a4b5c6a1b2c3';
const SITA = 'friend-0a1b2c3d4e5f60718293a4b5c6d4e5f6';

const later = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Days given by hand one minute after the friend joined, as "Freeze / extra days" saves them. */
function daysByHand(server, days) {
  const r = recordOf(server, 'membership', (d) => d.memberId === ashaId(server));
  const to = later(r.d.endsOn, days);
  server.version += 1;
  r.ver = server.version;
  r.d = { ...r.d, endsOn: to, notes: `+${days} days (Gift - extra days): ${r.d.endsOn} -> ${to}`, extraDaysAt: NOW.getTime() + 60_000, extraDays: days };
}

/** An online gym with 7 free days for each friend; Asha's Monthly plan ends on 16 Nov 2026. */
async function friendGym(page) {
  const server = await openApp(page);
  server.pinServer = true; // the owner signs in on a second device with the PIN
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await sell(page, { received: '1500' });
  server.friendServer = true;
  await page.reload();
  await openSettings(page, 'Member app');
  const box = page.getByLabel('Free days for each friend who joins');
  await see(box, { timeout: 15_000 });
  await box.fill('7');
  await page.getByRole('button', { name: 'Save free days' }).tap();
  await expect.poll(() => server.records.get('gym:gym')?.d?.friendRewardDays, { timeout: 15_000 }).toBe(7);
  expect(planOf(server).endsOn).toBe('2026-11-16');
  return server;
}

const offer = (page, friend) => page.getByRole('button', { name: `Give Asha Verma free days for bringing ${friend}` });
const thankSheet = (page) => sheet(page, 'Thank Asha Verma');
const question = (page) => page.getByTestId('friend-by-hand');

async function toJoined(page, look, options) {
  await fresh(page, look, '/enquiries', options);
  await page.getByRole('group', { name: 'Show enquiries' }).getByRole('button', { name: /^Joined/ }).tap();
}
async function openThank(page, look, friend = 'Ravi Kumar') {
  await toJoined(page, look);
  await offer(page, friend).tap();
  await see(thankSheet(page));
}

for (const look of LOOKS) {
  test.describe(`R-1207 free days, ${look.size}`, () => {
    test.use({ viewport: { width: 360, height: 800 } });

    test('days given by hand after the friend joined: the question; "Yes, it is done" adds no day', async ({ page }) => {
      const server = await friendGym(page);
      friendJoined(server, 'Ravi Kumar', RAVI);
      await page.reload();
      await openMember(page, 'Asha Verma');
      await page.getByRole('button', { name: 'Freeze / extra days' }).tap();
      const extra = sheet(page, 'Freeze / extra days');
      await extra.getByRole('button', { name: 'Freeze – Other' }).tap();
      await extra.getByLabel('What happened (optional)').fill('brought Ravi');
      await extra.getByLabel('Or type the days (1–365)').fill('3');
      await extra.getByRole('button', { name: 'Add 3 days' }).tap();
      await expect.poll(() => planOf(server).endsOn, { timeout: 15_000 }).toBe('2026-11-19');

      await openThank(page, look);
      await expect(question(page)).toHaveText('Asha Verma got 3 extra days on 17 Oct 2026, after Ravi Kumar joined. Was that the thank-you for Ravi Kumar?');
      for (const name of ['Not now', 'Yes, it is done', 'No, give 7 free days']) await expect(thankSheet(page).getByRole('button', { name, exact: true })).toHaveCount(1);
      await shot(page, look, 'question-with-day', question(page));
      await thankSheet(page).getByRole('button', { name: 'Yes, it is done' }).tap();
      const done = sheet(page, 'Marked as given');
      await expect(done).toContainText('Asha Verma already got the days for Ravi Kumar. No more days were added.', { timeout: 15_000 });
      await shot(page, look, 'marked-as-given', done);
      expect(planOf(server).endsOn).toBe('2026-11-19');
      expect(server.records.get(`enquiry:${RAVI}`).d.referral.rewardGiven).toMatchObject({ days: 3, on: TODAY });

      await toJoined(page, look);
      await see(main(page).getByText('Asha Verma got 3 free days for this friend.'));
      await expect(offer(page, 'Ravi Kumar')).toHaveCount(0);
    });

    test('no internet: both answers wait, "Not now" works, and no day is added', async ({ page }) => {
      const server = await friendGym(page);
      friendJoined(server, 'Ravi Kumar', RAVI);
      daysByHand(server, 3);
      await openThank(page, look);
      const button = (name) => thankSheet(page).getByRole('button', { name, exact: true });
      await expect(button('Yes, it is done')).toBeEnabled();
      const before = planOf(server).endsOn;
      await page.context().setOffline(true);
      server.disconnect();
      await wait(page, 16_000);
      await expect(button('Yes, it is done')).toBeDisabled();
      await expect(button('No, give 7 free days')).toBeDisabled();
      await button('Not now').tap();
      await expect(thankSheet(page)).toHaveCount(0);
      expect(planOf(server).endsOn).toBe(before);
    });

    test('"No, give 7 free days" adds them one time; the mark is not on the page, the receipt or in the Excel file', async ({ page }) => {
      const server = await friendGym(page);
      friendJoined(server, 'Ravi Kumar', RAVI);
      daysByHand(server, 3);
      await openThank(page, look);
      await thankSheet(page).getByRole('button', { name: 'No, give 7 free days' }).tap();
      await expect(sheet(page, 'Free days added')).toContainText('Asha Verma got 7 free days. Their plan now ends on 26 Nov 2026.', { timeout: 15_000 });
      expect(planOf(server).endsOn).toBe('2026-11-26');
      expect(planOf(server).notes).toContain('(Reward - Bring a friend: Ravi Kumar #a1b2c3)');
      await toJoined(page, look);
      await expect(main(page)).toContainText('Asha Verma got 7 free days for this friend.');
      await expect(offer(page, 'Ravi Kumar')).toHaveCount(0);

      await fresh(page, look, `/members/${ashaId(server)}`);
      await expect(main(page)).toContainText('Extended free by 7 days (reward)');
      await expect(main(page)).not.toContainText('#a1b2c3');
      await fresh(page, look, `/receipts/${recordOf(server, 'payment').id}`);
      await expect(page.getByTestId('r995-staff-note')).toContainText('Bring a friend: Ravi Kumar)');
      await expect(main(page)).not.toContainText('#a1b2c3');
      await shot(page, look, 'receipt-staff-box', page.getByTestId('r995-staff-note'));

      await fresh(page, look, '/settings/data');
      const files = [];
      page.on('download', (d) => files.push(d));
      await page.getByRole('button', { name: 'Download all your gym’s data' }).tap();
      await expect.poll(() => files.length, { timeout: 15_000 }).toBe(2);
      const book = XLSX.read(readFileSync(await files.find((d) => d.suggestedFilename().endsWith('.xlsx')).path()));
      const notes = XLSX.utils.sheet_to_csv(book.Sheets.Memberships);
      expect(notes).toContain('Bring a friend: Ravi Kumar)');
      expect(notes).not.toContain('#a1b2c3');
    });

    test('two friends: after "No" for the first, the second still gets the question, without a day', async ({ page }) => {
      const server = await friendGym(page);
      friendJoined(server, 'Ravi Kumar', RAVI);
      friendJoined(server, 'Sita Rao', SITA);
      daysByHand(server, 5);
      await openThank(page, look);
      await expect(question(page)).toContainText('got 5 extra days on 17 Oct 2026');
      await thankSheet(page).getByRole('button', { name: 'No, give 7 free days' }).tap();
      await see(sheet(page, 'Free days added'), { timeout: 15_000 });
      await openThank(page, look, 'Sita Rao');
      await expect(question(page)).toHaveText('Asha Verma also got 5 extra days by hand. Was that the thank-you for Sita Rao?');
      await shot(page, look, 'question-without-day', question(page));
    });

    test('two desks tap "Give 7 free days" at once: 7 days in all, and both say the same day', async ({ page, browser }) => {
      const server = await friendGym(page);
      friendJoined(server, 'Ravi Kumar', RAVI);
      const other = await secondPhone(browser, server);
      await signIn(other, OWNER.phone, OWNER.pin);
      await openThank(page, look);
      await openThank(other, look);
      await expect(question(other)).toHaveCount(0);
      const give = (p) => thankSheet(p).getByRole('button', { name: 'Give 7 free days', exact: true }).tap();
      await Promise.all([give(page), give(other)]);
      for (const p of [page, other]) await expect(sheet(p, 'Free days added')).toContainText('Their plan now ends on 23 Nov 2026.', { timeout: 20_000 });
      expect(planOf(server).endsOn).toBe('2026-11-23');
      expect(planOf(server).notes.split('\n').filter((l) => l.includes('Bring a friend'))).toHaveLength(1);
    });

    test('one desk says "Yes, it is done", then the other "No, give 7 free days": no day is added', async ({ page, browser }) => {
      const server = await friendGym(page);
      friendJoined(server, 'Ravi Kumar', RAVI);
      daysByHand(server, 3);
      const other = await secondPhone(browser, server);
      await signIn(other, OWNER.phone, OWNER.pin);
      await openThank(page, look);
      // Opened just now: its next look at the records is 15 seconds away, so it still asks.
      await openThank(other, look);
      await page.getByTestId('thank-by-hand').tap();
      await expect.poll(() => server.records.get(`enquiry:${RAVI}`).d.referral.rewardGiven?.days, { timeout: 10_000 }).toBe(3);
      await other.getByTestId('thank-give').tap();
      await see(sheet(other, 'Marked as given'), { timeout: 15_000 });
      await other.getByTestId('thank-done-close').tap();
      await expect(sheet(other, 'Marked as given')).toHaveCount(0);
      expect(planOf(server).endsOn).toBe('2026-11-19');
      expect(server.records.get(`enquiry:${RAVI}`).d.referral.rewardGiven.days).toBe(3);
    });

    test('no internet: no free day can be given and no answer saved; "Not now" still works', async ({ page }) => {
      const server = await friendGym(page);
      friendJoined(server, 'Ravi Kumar', RAVI);
      daysByHand(server, 3);
      await openThank(page, look);
      await expect(page.getByTestId('thank-give')).toBeEnabled();
      await page.context().setOffline(true);
      server.disconnect();
      // The panel's own look every 15 seconds finds no internet.
      await wait(page, 16_000);
      await expect(page.getByTestId('thank-give')).toBeDisabled({ timeout: 15_000 });
      await expect(page.getByTestId('thank-by-hand')).toBeDisabled();
      await thankSheet(page).getByRole('button', { name: 'Not now' }).tap();
      await expect(thankSheet(page)).toHaveCount(0);
      await page.context().setOffline(false);
      expect(planOf(server).endsOn).toBe('2026-11-19');
    });

    test('the whole sheet in Hinglish', async ({ page }) => {
      const server = await friendGym(page);
      friendJoined(server, 'Ravi Kumar', RAVI);
      daysByHand(server, 3);
      await toJoined(page, look, { lang: 'hinglish' });
      await offer(page, 'Ravi Kumar').tap();
      const thank = sheet(page, 'Asha Verma ko thank-you');
      await expect(question(page)).toHaveText('Ravi Kumar ke judne ke baad, 17 Oct 2026 ko Asha Verma ko 3 extra din mil chuke hain. Kya woh Ravi Kumar ko laane ka thank-you tha?');
      await expect(thank).toContainText('Ravi Kumar jud gaye hain. Asha Verma ne unhe MettleUp app se bulaya tha.');
      await expect(thank).toContainText('Asha Verma ka plan 19 Nov 2026 ko khatam hoga. 7 free din ke saath yeh 26 Nov 2026 ko khatam hoga.');
      await expect(thank).toContainText('Yeh free din aapne Settings → Member app mein set kiye hain.');
      for (const name of ['Abhi nahi', 'Haan, ho gaya hai', 'Nahi, 7 free din do']) await expect(thank.getByRole('button', { name, exact: true })).toHaveCount(1);
      await shot(page, look, 'question-hinglish', question(page));
    });
  });

  test.describe(`R-1207 how many are in the app, ${look.size}`, () => {
    test.use({ viewport: { width: 360, height: 800 } });

    test('Diet plans and Workout plans say how many members have joined in the app', async ({ page }) => {
      const server = await openApp(page);
      server.bodyServer = true;
      await startOnlineGym(page);
      await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
      await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
      await expect.poll(() => [...server.records.values()].some((x) => x.k === 'member'), { timeout: 15_000 }).toBe(true);
      const people = (n) =>
        Array.from({ length: n }, (_, i) => ({ member_id: `app-${i}`, name: `Sample Person ${i}`, phone: `+9198292${10_000 + i}`, joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 }));
      const NOBODY = 'Nobody has joined your gym in the MettleUp app yet, so nobody sees this now. To bring members in, open “Invite members” (on a phone, it is under More).';
      for (const [name, path] of [['diet', '/diet'], ['workouts', '/workouts']]) {
        for (const n of [0, 5]) {
          server.appMembers = people(n);
          await fresh(page, look, path);
          await expect(reach(page), `${name}, ${n}`).toHaveCount(1, { timeout: 15_000 });
          await expect(reach(page)).toHaveText(n === 0 ? NOBODY : '5 members have joined your gym in the MettleUp app.');
          await shot(page, look, `reach-${name}-${n}`, reach(page));
        }
        await fresh(page, look, path, { lang: 'hinglish' });
        await expect(reach(page)).toHaveText('5 members MettleUp app mein aapke gym se jude hain.', { timeout: 15_000 });
      }
      // One member's body numbers are for that member only: no such line there.
      await fresh(page, look, `/members/${ashaId(server)}`);
      await see(main(page).getByText('Body measurements', { exact: true }), { timeout: 15_000 });
      await expect(reach(page)).toHaveCount(0);
    });
  });
}
