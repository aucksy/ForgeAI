// F592 (openspec today-rows-end): a job that is done leaves Today. On the real gym panel, against the pretend gym server;
// a phone (360 x 780) and a computer (1280 x 800), dark.
//  - "Joined online": "Call later" takes the row away until that day, "Undo" brings it back, "Decline" asks as in Enquiries;
//    money that came in, a trial that still runs and an alert always show the row; payments that cannot be read hide nobody;
//  - "Needs you": how many people to call today, without the requests that have their own line, and in no count.
// "Messages to send" and the order of the lists: member-told-right.spec.mjs, "who opened WhatsApp".
// Made-up people only. Pictures go to e2e/.results/uat/rows-end-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { DESK, NOW, SIGN_IN_CODE, TODAY, addDeskPerson, addPlan, clockTo, expectFitsPhone, installAlertInbox, openApp, openRequests, secondPhone, see, settle, sheet, signIn, startOnlineGym, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
test.use({ serviceWorkers: 'block' });

const HOUR = 3_600_000;
const SIZES = [['phone', 360, 780], ['computer', 1280, 800]];
const card = (page) => page.locator('#needs-online-joins');
const row = (page, id) => page.locator(`[data-request-row="${id}"]`);
const line = (page) => page.getByTestId('needs-you-call-today');
const kept = (server, id) => server.records.get(`enquiry:${id}`)?.d;

function put(server, id, d) {
  server.version += 1;
  const at = NOW.getTime() - 48 * HOUR;
  server.records.set(`enquiry:${id}`, { k: 'enquiry', id, x: false, ver: server.version, d: { id, gymId: server.gym.gymId, interest: '3 months', followUpOn: TODAY, status: 'open', memberId: null, source: null, createdAt: at, updatedAt: at, ...d } });
}

/** "Become a member", as the gym server keeps it (0077, 0081; a free trial: 0088). */
function asksToJoin(server, id, name, phone, { followUpOn = TODAY, startsOn = TODAY, paid = false, trial = null } = {}) {
  const at = NOW.getTime() - 48 * HOUR;
  const plan = [...server.records.values()].find((x) => x.k === 'plan' && !x.x).id;
  const priceP = trial ? 0 : 150_000;
  put(server, id, {
    name, phone, interest: 'Joined online', followUpOn,
    selfJoin: {
      v: 1, name, gender: 'female', planId: trial ? '' : plan, planName: trial ? '' : 'Monthly', durationUnit: 'month', durationCount: 1,
      priceP, joiningFeeP: 0, totalP: priceP, startsOn, pay: 'desk', paid, phoneChecked: true, lang: 'en',
      consents: { adultAt: at, healthAt: at, wording: '2026-11-14' }, at, ...(trial ? { trial } : {}),
    },
  });
}

async function gym(page, width, height) {
  await page.setViewportSize({ width: 375, height: 812 });
  const server = await openApp(page);
  const box = installAlertInbox(server);
  box.on = true;
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await page.evaluate(() => localStorage.setItem('forgeai.theme.v1', 'dark'));
  await page.setViewportSize({ width, height });
  return { server, box };
}
async function today(page, lang = 'en') {
  await page.evaluate((l) => {
    localStorage.setItem('forgeai.lang.v1', l);
    window.location.hash = '/';
  }, lang);
  await page.reload();
}

/** F658: the requests stand under their line of "Needs you": Today, with that line open. */
async function todayOpen(page, lang) {
  await today(page, lang);
  await openRequests(page, 'online-join');
}

/** The same for one row. While the online payments cannot be read there is no line, and the rows stand open by themselves. */
async function todayAt(page, id) {
  await today(page);
  await expect(row(page, id)).toHaveCount(1, { timeout: 20_000 });
  await expect(async () => {
    if (!(await row(page, id).isVisible())) await openRequests(page, 'online-join');
    await expect(row(page, id)).toBeVisible({ timeout: 1_000 }); // in-view: see() follows
  }).toPass({ timeout: 45_000 });
}

for (const [size, width, height] of SIZES) {
  const shot = async (page, name, at) => {
    if (at) await see(at);
    await expectFitsPhone(page, `(${name})`);
    await page.screenshot({ path: `${DIR}/rows-end-${size}-${name}.png`, animations: 'disabled' });
  };

  test(`F592 ${size}: a join request: call later, undo, back on its day, decline`, async ({ page }) => {
    const { server } = await gym(page, width, height);
    asksToJoin(server, 'join-neha', 'Neha Singh', '+919000077005');
    asksToJoin(server, 'join-ravi', 'Ravi Kumar', '+919000077006');
    await todayOpen(page);
    const neha = row(page, 'join-neha');
    await see(neha, { timeout: 15_000 });
    await expect(page.getByTestId('needs-you-online-join')).toContainText('2 people want to join');
    await shot(page, '1-rows', neha);

    // No internet: both buttons are off, as "Make member" is.
    await page.context().setOffline(true);
    server.disconnect();
    for (const b of ['Make Neha Singh a member', 'Call Neha Singh later', 'Decline Neha Singh’s request']) await expect(neha.getByRole('button', { name: b })).toBeDisabled({ timeout: 20_000 });
    await page.context().setOffline(false);
    server.reconnect();
    await expect(neha.getByTestId('join-later')).toBeEnabled({ timeout: 20_000 }); // still-open

    await neha.getByRole('button', { name: 'Call Neha Singh later' }).click();
    const box = sheet(page, 'Call Neha Singh again');
    await expect(box).toContainText('Until that day, Neha Singh is not on Today. The request stays in Enquiries.');
    await expect(box.getByText('today', { exact: true })).toHaveCount(0); // no day is filled in: today would change nothing
    await box.getByRole('button', { name: 'Save date', exact: true }).click();
    await see(box.getByText('Pick a date.'));
    expect(kept(server, 'join-neha').followUpOn).toBe(TODAY);
    await shot(page, '2-pick-a-day', box);
    // Today, picked by hand: the box stays and says what it needs; nothing is saved.
    await box.getByLabel('Or pick a date').fill(TODAY);
    await box.getByRole('button', { name: 'Save date', exact: true }).click();
    await see(box.getByText('Pick a day after today.'));
    await box.getByRole('button', { name: 'In 3 days' }).click();
    await expect(box).toHaveCount(0);
    await expect(neha).toHaveCount(0);
    const bar = page.getByRole('status').filter({ hasText: 'Neha Singh is back on Today on 20 Oct 2026.' });
    await see(bar);
    await expect.poll(() => kept(server, 'join-neha').followUpOn).toBe('2026-10-20');
    await expect(row(page, 'join-ravi')).toHaveCount(1); // only hers
    await expect(page.getByTestId('needs-you-online-join')).toContainText('Ravi Kumar wants to join');
    await bar.getByRole('button', { name: 'Undo' }).click(); // it stays 8 seconds
    await see(neha);
    await expect.poll(() => kept(server, 'join-neha').followUpOn).toBe(TODAY);

    // Again, and now the day comes while the page is open.
    await neha.getByRole('button', { name: 'Call Neha Singh later' }).click();
    await sheet(page, 'Call Neha Singh again').getByRole('button', { name: 'Tomorrow' }).click();
    await expect(neha).toHaveCount(0);
    await shot(page, '3-moved');
    await settle(page);
    // Until then she stands in Enquiries under "Later", and "Follow-up date" there opens its own box, with no word of Today.
    await page.evaluate(() => (window.location.hash = '/enquiries/later'));
    const main = page.getByRole('main');
    await see(main.getByText('Neha Singh', { exact: true }), { timeout: 15_000 });
    await expect(main.getByText('Ravi Kumar', { exact: true })).toHaveCount(0);
    const day = async (from, to) => {
      await main.getByRole('button', { name: 'Change follow-up date for Neha Singh' }).click();
      const own = sheet(page, 'Call Neha Singh again');
      await see(own.getByText('Tap a day to save it, or pick a date and tap “Save date”.', { exact: true }));
      await expect(own.getByLabel('Or pick a date')).toHaveValue(from);
      await own.getByLabel('Or pick a date').fill(to);
      await own.getByRole('button', { name: 'Save date', exact: true }).click();
      await expect(own).toHaveCount(0);
      await expect.poll(() => kept(server, 'join-neha').followUpOn).toBe(to);
    };
    await day('2026-10-18', '2026-10-21');
    await day('2026-10-21', '2026-10-18');
    await page.evaluate(() => (window.location.hash = '/'));
    await openRequests(page, 'online-join');
    await see(row(page, 'join-ravi'), { timeout: 15_000 });
    await expect(neha).toHaveCount(0);
    await clockTo(page, '2026-10-18T09:00:00+05:30');
    await see(neha, { timeout: 15_000 });
    await expect(page.getByTestId('needs-you-online-join')).toContainText('2 people want to join', { timeout: 15_000 });

    await row(page, 'join-ravi').getByRole('button', { name: 'Decline Ravi Kumar’s request' }).click();
    const no = sheet(page, 'Decline Ravi’s request?');
    await see(no);
    await shot(page, '4-decline');
    await no.getByRole('button', { name: 'Not a real request' }).click();
    await no.getByTestId('r978-decline-confirm').click();
    await see(page.getByTestId('r978-declined-screen'));
    await page.getByTestId('r978-decline-done').click();
    await expect(row(page, 'join-ravi')).toHaveCount(0);
    expect(kept(server, 'join-ravi').status).toBe('lost');
    expect(kept(server, 'join-neha').status).toBe('open');

    // Another desk declines her while the box is open here: nothing is saved, and the box says why.
    await neha.getByRole('button', { name: 'Call Neha Singh later' }).click();
    const late = sheet(page, 'Call Neha Singh again');
    await see(late);
    put(server, 'join-neha', { ...kept(server, 'join-neha'), status: 'lost' });
    await late.getByRole('button', { name: 'In 3 days' }).click();
    await see(late.getByText('Another desk already approved or declined this request.'), { timeout: 15_000 });
    expect(kept(server, 'join-neha')).toMatchObject({ status: 'lost', followUpOn: '2026-10-18' });
    await shot(page, '11-already-answered', late);
  });

  test(`F592 ${size}: always on Today: a trial that runs, a paid request, and a request opened from its alert`, async ({ page }) => {
    const { server, box } = await gym(page, width, height);
    const later = '2026-10-25';
    asksToJoin(server, 'join-tina', 'Tina Shah', '+919000077001', { followUpOn: later, trial: { days: 3, endsOn: '2026-10-19', feeP: 0 } });
    asksToJoin(server, 'join-over', 'Omkar Rao', '+919000077002', { startsOn: '2026-10-14', trial: { days: 3, endsOn: '2026-10-16', feeP: 0 } });
    asksToJoin(server, 'join-paid', 'Pooja Nair', '+919000077003', { followUpOn: later, paid: true });
    asksToJoin(server, 'join-later', 'Leena Das', '+919000077004', { followUpOn: later });
    const alert = '0c9d1d2e-5790-4222-8333-000000000001';
    box.list.push({ id: alert, kind: 'online_join', ref: 'join-later', line: 'Leena asked to join your gym online (Monthly, from 17 Oct). Make them a member on Today.', route: '/', urgent: true, at: NOW.getTime() - 48 * HOUR });
    await todayOpen(page);
    await see(row(page, 'join-tina'), { timeout: 15_000 });
    await expect(row(page, 'join-tina').getByTestId('join-later')).toHaveCount(0);
    await expect(row(page, 'join-tina').getByTestId('join-decline')).toHaveCount(0);
    await expect(row(page, 'join-over').getByTestId('join-later')).toHaveCount(1);
    await expect(row(page, 'join-paid')).toHaveCount(1);
    await expect(row(page, 'join-later')).toHaveCount(0);
    await shot(page, '5-always', card(page));

    await page.evaluate((id) => {
      window.location.hash = `/request/${id}`;
    }, alert);
    const form = sheet(page, 'Membership request');
    await see(form, { timeout: 20_000 });
    await expect(row(page, 'join-later')).toHaveCount(1);
    expect(kept(server, 'join-later').followUpOn).toBe(later);

    // The row that the alert opened goes too, when the desk picks a later day on it.
    await form.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(form).toHaveCount(0);
    await row(page, 'join-later').getByTestId('join-later').click();
    await sheet(page, 'Call Leena Das again').getByRole('button', { name: 'In 3 days' }).click();
    await expect(row(page, 'join-later')).toHaveCount(0);
    await see(page.getByRole('status').filter({ hasText: 'Leena Das is back on Today on 20 Oct 2026.' }));
    await expect.poll(() => kept(server, 'join-later').followUpOn).toBe('2026-10-20');
  });

  test(`F592 ${size}: a request with a later day and an online payment`, async ({ page }) => {
    const { server } = await gym(page, width, height);
    const later = '2026-10-25';
    asksToJoin(server, 'join-said', 'Pooja Nair', '+919000077003', { followUpOn: later });
    asksToJoin(server, 'join-later', 'Leena Das', '+919000077004', { followUpOn: later });
    const pay = { down: true, joins: [] };
    const paid = {
      id: 'pr_aaaaaaaaaaaaaaaaaaaa', ref: 'join-said', kind: 'join', memberId: null, amountP: 150_000, label: 'Joining: Monthly', note: '', upiId: 'gym@okhdfc', payee: 'Gym', provider: null, providerName: null,
      testMode: false, url: null, status: 'open', failed: false, paidP: 0, method: null, paymentId: null, paidAt: null, late: false, receiptNo: null, recorded: false, createdAt: NOW.toISOString(), expiresAt: null, said: true,
    };
    await page.route('**/api/pay/**', (route) => {
      const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
      const json = (o, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
      if (path === 'desk') return json({ connectOn: false, testMode: false, canManage: true, providers: [], switches: { ready: true, app: true, web: true } });
      if (path === 'joins') return pay.down ? json({ error: 'FAILED' }, 500) : json({ joins: pay.joins });
      return json(path === 'paid' ? { paid: [], shopPaid: [] } : { on: false, why: 'NOT_READY' });
    });

    // The payments cannot be read: nobody knows who paid, so both rows show, and "Decline" does not go on.
    await todayAt(page, 'join-later');
    await see(row(page, 'join-later'), { timeout: 20_000 });
    await expect(row(page, 'join-said')).toHaveCount(1);
    await row(page, 'join-said').getByTestId('join-decline').click();
    await see(card(page).getByText('Could not check their online payment. Check your internet and try again.'));
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await shot(page, '8-payments-not-read', card(page));
    await todayAt(page, 'join-said');
    await see(row(page, 'join-said').getByTestId('join-later'), { timeout: 20_000 });
    await row(page, 'join-said').getByTestId('join-later').click(); // "Call later" says the same and opens nothing
    await see(card(page).getByText('Could not check their online payment. Check your internet and try again.'));
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(kept(server, 'join-said').followUpOn).toBe(later);

    // She taps "I have paid" while the box is open: "Yes, decline" says so and declines nobody.
    pay.down = false;
    pay.joins = [];
    await today(page);
    await expect(row(page, 'join-said')).toHaveCount(0); // her day is later, and no money came in
    await page.evaluate(() => (window.location.hash = '/enquiries'));
    put(server, 'join-said', { ...kept(server, 'join-said'), followUpOn: TODAY });
    await todayAt(page, 'join-said');
    await see(row(page, 'join-said').getByTestId('join-decline'), { timeout: 20_000 });
    await row(page, 'join-said').getByTestId('join-decline').click();
    const no = sheet(page, 'Decline Pooja’s request?');
    await see(no);
    pay.joins = [paid];
    await no.getByRole('button', { name: 'Not a real request' }).click();
    await no.getByTestId('r978-decline-confirm').click();
    await see(no.getByText('Pooja has just paid online. Check the payment before you decline.'));
    expect(kept(server, 'join-said').status).toBe('open');
    await shot(page, '10-paid-while-open', no);
    put(server, 'join-said', { ...kept(server, 'join-said'), followUpOn: later });

    // They are read: the person who says that they paid stays, with "Approve"; the other one waits for her day.
    await todayAt(page, 'join-said');
    await see(row(page, 'join-said').getByTestId('join-approve'), { timeout: 20_000 });
    await expect(row(page, 'join-said').getByTestId('join-later')).toHaveCount(0);
    await expect(row(page, 'join-later')).toHaveCount(0);
    await shot(page, '9-says-paid', card(page));
  });

  test(`F592 ${size}: how many people to call today, for the owner and the front desk`, async ({ page, browser }) => {
    // Alerts are on here, so the panel may ring (ui/NeedsYou.tsx notify); each start of a note is written down.
    await page.addInitScript(() => {
      window.Notification = class {
        static permission = 'granted';
        static requestPermission() {
          return Promise.resolve('granted');
        }
        close() {}
      };
      window.__sounds = [];
      window.AudioContext = class {
        currentTime = 0;
        destination = {};
        createOscillator() {
          const osc = { frequency: { value: 0 }, connect: (x) => x, start: () => window.__sounds.push(osc.frequency.value), stop: () => {} };
          return osc;
        }
        createGain() {
          return { gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }, connect: (x) => x };
        }
        close() {
          return Promise.resolve();
        }
      };
    });
    const { server, box } = await gym(page, width, height);
    await today(page);
    await see(page.getByTestId('quick-change-buttons'), { timeout: 15_000 });
    await expect(line(page)).toHaveCount(0);
    /** The number on the bell, the badge on Today, the tab title, and what rang since the page opened. */
    const told = async () => ({
      bell: await page.getByTestId('bell-button').getAttribute('aria-label'),
      today: await page.getByRole('link', { name: /^Today/ }).first().textContent(),
      title: await page.title(),
      sounds: await page.evaluate(() => window.__sounds),
    });
    const quiet = await told();
    expect(quiet.sounds).toEqual([]);
    put(server, 'enq-late', { name: 'Kiran Rao', phone: '+919876543201', followUpOn: '2026-10-14' });
    put(server, 'enq-today', { name: 'Meera Shah', phone: '+919876543202' });
    put(server, 'enq-chat', { name: 'Web page visitor', phone: '' }); // nobody can call a person with no number
    put(server, 'enq-later', { name: 'Dev Mehta', phone: '+919876543203', followUpOn: '2026-10-22' });
    await wait(page, 61_000);
    await see(line(page), { timeout: 15_000 });
    await expect(line(page)).toContainText('2 people to call today');
    await settle(page);
    expect(await told(), 'people to call are in no count and ring nobody').toEqual(quiet);
    // A new join request does ring, so this page can be heard.
    asksToJoin(server, 'join-neha', 'Neha Singh', '+919000077005');
    box.list.push({ id: '0c9d1d2e-5790-4222-8333-000000000002', kind: 'online_join', ref: 'join-neha', line: 'Neha asked to join your gym online (Monthly, from 17 Oct). Make them a member on Today.', route: '/', urgent: true, at: await page.evaluate(() => Date.now()) });
    await wait(page, 61_000);
    await expect.poll(async () => (await told()).sounds, { timeout: 15_000 }).toEqual([660, 880]);
    await see(page.getByTestId('needs-you-online-join'), { timeout: 15_000 });
    await expect(page.getByTestId('needs-you-online-join')).toContainText('Neha Singh wants to join');
    await expect(line(page)).toContainText('2 people to call today');
    await see(line(page));
    await shot(page, '6-call-today', line(page));

    await line(page).click();
    const main = page.getByRole('main');
    await see(main.getByText('Kiran Rao'));
    await expect(main.getByText('Meera Shah')).toHaveCount(1);
    await expect(main.getByText('Dev Mehta')).toHaveCount(0);

    if (size === 'phone') {
      await addDeskPerson(page);
      const desk = await secondPhone(browser, server);
      await signIn(desk, DESK.phone, SIGN_IN_CODE);
      await see(line(desk), { timeout: 20_000 });
      await expect(line(desk)).toContainText('2 people to call today');
    }
  });
}

test('F592 phone, Hinglish: the row, the day box and the bar', async ({ page }) => {
  const { server } = await gym(page, 360, 780);
  asksToJoin(server, 'join-neha', 'Neha Singh', '+919000077005');
  await todayOpen(page, 'hinglish');
  const neha = row(page, 'join-neha');
  await see(neha.getByTestId('join-later'), { timeout: 15_000 });
  await expect(neha.getByTestId('join-later')).toHaveText('Baad mein call karo');
  await expectFitsPhone(page, 'on Today, Hinglish');
  await page.screenshot({ path: `${DIR}/rows-end-phone-7-hinglish.png`, animations: 'disabled' });
  await neha.getByTestId('join-later').click();
  await expect(page.getByRole('dialog')).toContainText('Us din tak Neha Singh Today par nahi dikhenge. Request Enquiries mein rahegi.');
});
