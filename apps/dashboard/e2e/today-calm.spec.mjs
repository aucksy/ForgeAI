// F658 (R-1415, openspec calm-today): the calm Today page. One short list of who needs somebody now, "Stopped coming" with
// a ready message, and closed rows for the rest. The made-up gyms are in today-calm.seed.mjs.
import { expect, test } from '@playwright/test';

import { COUNT_FNS, DESK, FakeServer, NOW, NoSuchFunction, Refusal, SIGN_IN_CODE, TODAY, addDeskPerson, installAlertInbox, openTodayRow, secondPhone, see, signIn } from './support.mjs';
import { calmGym, every, person, put, show } from './today-calm.seed.mjs';

test.describe.configure({ timeout: 180_000 });
test.use({ serviceWorkers: 'block' });

const PHONE = { width: 360, height: 800, theme: 'dark' };
const hash = (page) => page.evaluate(() => window.location.hash);

const TILES = [
  'today-tile-collection', 'today-tile-active', 'today-tile-ends-today', 'today-tile-ends-1-3', 'today-tile-ends-4-7', 'today-tile-ends-8-15',
  'today-tile-expired', 'today-fees-due', 'today-tile-birthdays', 'today-tile-came-in', 'today-tile-enquiries',
];

// TF-622: the pretend gym server of every browser test gave no answer to these two counts, so "Refresh" rightly said that
// it could not refresh, in tests with nothing wrong. It now says what a real server without these parts says.
test('the pretend gym server says that it does not have the two counts, never nothing', () => {
  const server = new FakeServer();
  for (const fn of COUNT_FNS) expect(() => server.answer(fn, {}), fn).toThrow(NoSuchFunction);
});

test('a busy day: 3 lines first, who stopped coming on the first screen, the rest in closed rows', async ({ page }) => {
  await calmGym(page, 'busy');
  await show(page, PHONE);
  const lines = page.getByTestId('needs-lines').locator('li:visible');
  await expect(lines).toHaveCount(3);
  // Owner, 29 Dec 2026: the jobs a gym gets most stand first. One request starts with the name.
  await expect(page.getByTestId('needs-lines').locator('li:visible > button')).toHaveText([/^Om Prakash asks to be added.*Add$/, /^Neha Singh wants to join.*3 Months · ₹6,000.*Review$/, /^2 requests to answer.*Answer$/]);
  await see(page.getByTestId('needs-show-more'));
  // What stands behind it has names: a job must not hide behind a number.
  await expect(page.getByTestId('needs-behind')).toContainText('3 members came in with an ended plan or fees due');

  // Three people, each with days away and habit; the first is on the first screen of a phone.
  const rows = page.getByTestId('stopped-row');
  await expect(rows).toHaveCount(3);
  await page.evaluate(() => window.scrollTo(0, 0));
  const first = await rows.first().boundingBox();
  const bar = await page.getByRole('navigation', { name: 'Main' }).last().boundingBox();
  expect(first.y + first.height, 'the first member and "Message" stand above the bottom bar, with no scroll').toBeLessThanOrEqual(bar.y);
  // On a phone no corner button covers the list: Today has a row for each. Members keeps both.
  await expect(page.getByTestId('invite-fab')).toHaveCount(0);
  await expect(page.getByTestId('assistant-fab')).toHaveCount(0);
  await see(page.getByTestId('today-fold-ai-button'));
  await see(page.getByTestId('today-fold-code-button'));
  // The number on the menu counts only what waits for an answer: 1 number, 2 plan requests, 1 join, 1 "add me".
  await expect(page).toHaveTitle(/^\(5\) /);
  // The quick buttons are all as high as each other.
  const highs = await page.getByRole('navigation', { name: 'Quick actions' }).getByRole('link').evaluateAll((all) => all.map((a) => Math.round(a.firstElementChild.getBoundingClientRect().height)));
  expect(new Set(highs).size, `heights ${highs}`).toBe(1);
  await expect(page.getByTestId('stopped-coming')).toContainText('Meera Nair');
  await expect(page.getByTestId('stopped-coming')).toContainText('8 days away. Usually comes 4 times a week.');
  // A member who comes once a week and was here 5 days ago is not on the list.
  await expect(page.getByTestId('stopped-coming')).not.toContainText('Varun Sethi');

  // "Message" opens the ready words: training only, no plan day and no fee.
  await rows.filter({ hasText: 'Meera Nair' }).getByTestId('today-ready-message').click();
  const box = page.getByRole('dialog');
  await expect(box).toContainText('we haven’t seen you in 8 days');
  await expect(box).not.toContainText('runs till');
  await page.keyboard.press('Escape');

  // All lines, and back.
  await page.getByTestId('needs-show-more').click();
  expect(await lines.count()).toBeGreaterThan(5);
  const order = await page.getByTestId('needs-lines').locator('li:visible > button').evaluateAll((all) => all.map((b) => b.dataset.testid));
  expect(order).toEqual(['needs-you-desk-ask', 'needs-you-online-join', 'needs-you-plan-request', 'needs-you-came-in', 'fees-due-today', 'needs-you-call-today', 'needs-you-birthdays', 'needs-you-ends-today', 'needs-you-phone-link']);

  // Members came in with a problem: the line itself says why ("10 came in" is another number of this page), and it opens
  // their names in place.
  await expect(page.getByTestId('needs-you-came-in')).toContainText('3 members came in with an ended plan or fees due');
  await expect(page.getByTestId('needs-you-came-in')).not.toContainText('came in today');
  await page.getByTestId('needs-you-came-in').click();
  await expect(page.getByTestId('came-in-rows')).toContainText('Sunita Patil');
  await expect(page.getByTestId('came-in-rows')).toContainText('Rahul Nanda');
  await page.getByTestId('needs-you-came-in').click();
  await expect(page.getByTestId('came-in-rows')).toHaveCount(0);

  // Two plan requests: who asks for what; the card opens under its line, "Close" shuts it.
  const plans = page.getByTestId('needs-you-plan-request');
  await expect(plans).toContainText('2 requests to answer');
  await expect(plans).toContainText('Priya: pause. Asha: renewal.');
  await plans.click();
  await expect(plans).toHaveAttribute('aria-expanded', 'true');
  await see(page.locator('#needs-plan-requests').getByText('Priya Menon').first());
  await plans.click();
  await expect(page.locator('#needs-plan-requests')).toBeHidden();

  // The tiles are all there, one tap away; the row stays open after the page is left.
  await expect(page.getByTestId('today-fold-numbers-closed')).toContainText('₹');
  await page.getByTestId('today-fold-numbers-button').click();
  for (const id of TILES) await see(page.getByTestId(id));
  const tiles = await Promise.all(TILES.slice(1, 3).map((id) => page.getByTestId(id).boundingBox()));
  expect(Math.round(tiles[0].width), 'two tiles in a row on a phone').toBeLessThan(170);
  await page.getByTestId('stopped-see-all').click();
  await expect.poll(() => hash(page)).toContain('/attendance/risk');
  for (const name of ['Meera Nair', 'Arjun Reddy', 'Kavita Singh', 'Nisha Gill']) await see(page.getByText(name).first());
  await show(page, PHONE);
  await expect(page.getByTestId('today-fold-numbers-button')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('today-fold-dues-button')).toHaveAttribute('aria-expanded', 'false');
});

test('a quiet day says so; no internet and no answer never say it', async ({ page, context }) => {
  const server = await calmGym(page, 'quiet');
  await show(page, PHONE);
  await see(page.getByTestId('needs-nobody-waits'));
  await expect(page.getByTestId('needs-nobody-waits')).toContainText('Nobody is waiting for you');
  await expect(page.getByTestId('stopped-coming')).toContainText('Nobody stopped coming.');
  // No plan ends soon, so the row "Plans to renew" is not on the page and no words send anybody to it.
  await expect(page.getByTestId('today-fold-renew-button')).toHaveCount(0);
  await expect(page.getByTestId('stopped-coming')).not.toContainText('Plans to renew');
  await expect(page.getByTestId('stopped-see-all')).toHaveCount(0);

  server.disconnect();
  await context.setOffline(true);
  await see(page.getByTestId('needs-offline'), { timeout: 30_000 });
  await expect(page.getByTestId('needs-nobody-waits')).toHaveCount(0);
  await context.setOffline(false);
  server.reconnect();
  await see(page.getByTestId('needs-nobody-waits'), { timeout: 30_000 });

  // The server answers, but not with the lists: looking, then a way to try again.
  const answer = server.answer;
  const LISTS = ['owner_plan_requests', 'owner_phone_links', 'owner_alert_list', 'owner_alerts'];
  server.answer = (fn, args) => {
    if (LISTS.includes(fn)) throw new Refusal('TRY_LATER');
    return answer.call(server, fn, args);
  };
  await show(page, PHONE);
  await see(page.getByTestId('needs-looking'));
  await expect(page.getByTestId('needs-nobody-waits')).toHaveCount(0);
  await see(page.getByTestId('needs-look-again'), { timeout: 25_000 });
  await expect(page.getByTestId('needs-nobody-waits')).toHaveCount(0);
  server.answer = answer;
  await page.getByTestId('needs-look-again').click();
  await see(page.getByTestId('needs-nobody-waits'), { timeout: 15_000 });

  // Only ONE list is not answered: somebody may wait in it, so nobody says "nobody waits". Each of them, one by one.
  for (const list of ['owner_plan_requests', 'owner_phone_links', 'owner_question_count', 'owner_talk_count', 'owner_orders']) {
    server.answer = (fn, args) => {
      if (fn === list) throw new Refusal('TRY_LATER');
      return answer.call(server, fn, args);
    };
    await show(page, PHONE);
    await expect(page.getByTestId('needs-look-again'), list).toHaveCount(1, { timeout: 25_000 });
    await expect(page.getByTestId('needs-nobody-waits'), list).toHaveCount(0);
    server.answer = answer;
    await page.getByTestId('needs-look-again').click();
    await expect(page.getByTestId('needs-nobody-waits'), list).toHaveCount(1, { timeout: 15_000 });
    await see(page.getByTestId('needs-nobody-waits'));
  }
});

test('the records of the gym are not answered: nobody says "Nobody is waiting", and "Try again" reads them too', async ({ page }) => {
  // A request to join or to be added comes with the records and not with the lists (R-1415, found by the fresh reader).
  const server = await calmGym(page, 'quiet');
  await show(page, PHONE);
  await see(page.getByTestId('needs-nobody-waits'), { timeout: 20_000 });
  const RECORDS = /\/rest\/v1\/rpc\/crm_pull/;
  await page.route(RECORDS, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"try later"}' }));
  put(server, 'enquiry', 'ask-om', {
    name: 'Om Prakash', phone: '+919829020084', interest: 'Says they are a member. Their number is not on your list.', followUpOn: TODAY, status: 'open', memberId: null, source: null,
    createdAt: NOW.getTime(), updatedAt: NOW.getTime(), deskAsk: { at: NOW.getTime(), appMember: 'app-om', name: 'Om Prakash', oldRecord: null },
  });
  const again = page.getByTestId('needs-look-again');
  await see(again, { timeout: 30_000 }); // the panel looks every 15 seconds
  await expect(page.getByRole('main')).toContainText('Could not look for new requests.');
  await expect(page.getByTestId('needs-nobody-waits')).toHaveCount(0);
  // Still no answer: it still does not say it.
  await again.click();
  await page.waitForTimeout(2_000);
  await expect(page.getByTestId('needs-nobody-waits')).toHaveCount(0);
  await see(again);
  await page.unroute(RECORDS);
  await again.click();
  await expect(page.getByTestId('needs-you-desk-ask')).toContainText('Om Prakash asks to be added', { timeout: 12_000 });
  await expect(again).toHaveCount(0);
});

test('one member came in with an ended plan: the line says who and why, and "Open" opens their page', async ({ page }) => {
  const server = await calmGym(page, 'quiet');
  person(server, 64, { id: 'sunita', name: 'Sunita Patil', starts: -93, ends: -3, came: every(-60, 0, 3) });
  await show(page, PHONE);
  const line = page.getByTestId('needs-you-came-in');
  await expect(line).toContainText('Sunita Patil came in today');
  await expect(line).toContainText('Plan ended 14 Oct');
  await expect(line).toContainText('Open');
  await line.click();
  await expect.poll(() => hash(page)).toContain('/members/sunita');
});

test('an empty list of who stopped coming says what the gym knows: too few check-ins, or check-ins since 6 days', async ({ page }) => {
  await calmGym(page, 'few');
  await show(page, PHONE);
  await expect(page.getByTestId('stopped-coming')).toContainText('Fewer than half of your members are checked in. So this list can show only members who come often.');
  await expect(page.getByTestId('stopped-coming')).not.toContainText('Nobody stopped coming');
});

test('check-ins since 6 days: nobody is told that nobody stopped', async ({ page }) => {
  await calmGym(page, 'began');
  await show(page, PHONE);
  await expect(page.getByTestId('stopped-coming')).toContainText('You began check-ins less than 2 weeks ago. After 2 weeks you see here who stops coming.');
  await expect(page.getByTestId('stopped-coming')).not.toContainText('Nobody stopped coming');
});

test('somebody wrote to a member of the list: the next one takes the place, and the number stays', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const written = [];
  const answer = server.answer;
  server.answer = (fn, args) => (fn === 'desk_message_marks' ? written : answer.call(server, fn, args));
  await show(page, PHONE);
  const rows = page.getByTestId('stopped-row');
  await expect(rows).toHaveCount(3);
  const ids = () => rows.getByRole('link').evaluateAll((all) => all.map((a) => a.getAttribute('href').split('/members/')[1]));
  const before = await ids();
  const title = await page.getByTestId('stopped-coming').getByRole('heading').textContent();
  expect(title).toMatch(/^Stopped coming · \d+$/);
  written.push({ memberId: before[0], kind: 'away', at: NOW.getTime() - 24 * 3_600_000, byName: 'Ramesh Sharma' });
  await show(page, PHONE);
  await expect.poll(ids, { timeout: 15_000 }).toEqual([before[1], before[2], expect.any(String)]);
  expect((await ids())[2]).not.toBe(before[0]);
  await expect(page.getByTestId('stopped-coming').getByRole('heading')).toHaveText(title);
});

test('the front desk: no sum of money, a pause it can only look at, and its own open rows', async ({ page, browser }) => {
  const server = await calmGym(page, 'busy');
  await addDeskPerson(page);
  await show(page, PHONE);
  await openTodayRow(page, 'numbers');
  await expect(page.getByTestId('today-tile-collection')).toContainText('₹');
  const ownerRows = await page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('forgeai.todayFolds.v1.')));
  expect(ownerRows).toHaveLength(1);
  expect(ownerRows[0][0]).toMatch(/\.owner$/);

  // Only Priya's pause waits.
  const answer = server.answer;
  server.answer = (fn, args) => {
    const r = answer.call(server, fn, args);
    return fn === 'owner_plan_requests' ? r.filter((x) => x.kind === 'freeze') : r;
  };
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone, SIGN_IN_CODE);
  // The owner used this computer before: the rows that stay open for the owner stay closed for the desk.
  await desk.evaluate(([[k, v]]) => localStorage.setItem(k, v), ownerRows);
  await show(desk, PHONE);
  const pause = desk.getByTestId('needs-you-plan-request');
  await expect(pause).toContainText('Priya Menon asks to pause their plan', { timeout: 15_000 });
  await expect(pause).toContainText('Only the owner can approve a pause.');
  await expect(pause).toContainText('Open');
  await expect(desk.getByTestId('today-fold-numbers-button')).toHaveAttribute('aria-expanded', 'false');
  const closed = await desk.locator('[data-testid^="today-fold-"][data-testid$="-closed"]').allTextContents();
  expect(closed.length).toBeGreaterThan(3);
  expect(closed.join(' | ')).not.toContain('₹');
  await openTodayRow(desk, 'numbers');
  await see(desk.getByTestId('today-tile-active'));
  await expect(desk.getByTestId('today-fold-numbers')).not.toContainText('₹');
  await expect(desk.getByTestId('today-tile-collection')).toHaveCount(0);
  await expect(desk.getByTestId('today-fees-due')).toHaveCount(0);
});

test('news stays new while its row is closed; it is seen when the row was open', async ({ page }) => {
  const server = await calmGym(page, 'quiet');
  const alerts = installAlertInbox(server);
  alerts.on = true;
  alerts.list.push({ id: 'n1', kind: 'member_joined', line: 'Vikram joined your gym in the MettleUp app. See them in Members using the app.', route: '/members/app', urgent: false, at: NOW.getTime() - 20 * 60_000 });
  for (const visit of ['first', 'second']) {
    await show(page, PHONE);
    await expect(page.getByTestId('today-fold-latest-closed'), visit).toHaveText('1 new', { timeout: 15_000 });
  }
  await openTodayRow(page, 'latest');
  await expect(page.getByTestId('latest-alert-line')).toContainText('Vikram joined your gym');
  await show(page, PHONE);
  await expect(page.getByTestId('today-fold-latest')).toContainText('Nothing new in the last 24 hours.', { timeout: 15_000 });
});

test('Hinglish: the line about alerts that are blocked is in Hinglish too', async ({ page }) => {
  await page.addInitScript(() => {
    window.Notification = class FakeNotification {
      static permission = 'denied';

      static requestPermission() {
        return Promise.resolve('denied');
      }
    };
  });
  await calmGym(page, 'quiet');
  await show(page, { ...PHONE, lang: 'hinglish' });
  await expect(page.getByTestId('needs-alerts-row')).toContainText('Is browser mein alerts block hain.');
  await openTodayRow(page, 'numbers');
  await expect(page.getByTestId('today-fold-numbers')).toContainText('Aaj ki shop');
});

test('a quiet day with a plan that ends soon: the words name the row, and the row is there', async ({ page }) => {
  await calmGym(page, 'ending');
  await show(page, PHONE);
  await expect(page.getByTestId('stopped-coming')).toContainText('Nobody stopped coming. If a plan ends in the next 7 days, look in “Plans to renew”.');
  await see(page.getByTestId('today-fold-renew-button'));
});

test('a computer: the 4 quick buttons stand on one line, fill it, and each name is on one line', async ({ page }) => {
  await calmGym(page, 'quiet');
  await show(page, { width: 1440, height: 900, theme: 'dark' });
  const grid = page.getByTestId('quick-buttons');
  await expect(grid.getByRole('link')).toHaveCount(4);
  const boxes = await grid.getByRole('link').evaluateAll((all) => all.map((a) => a.getBoundingClientRect()).map((r) => ({ y: Math.round(r.top), right: Math.round(r.right), high: Math.round(r.height) })));
  expect(new Set(boxes.map((b) => b.y)).size, 'one line').toBe(1);
  // 36 for the picture and 8 above and below: a name on two lines is higher.
  for (const b of boxes) expect(b.high).toBeLessThanOrEqual(58);
  const all = await page.getByRole('navigation', { name: 'Quick actions' }).boundingBox();
  expect(Math.abs(all.x + all.width - boxes[3].right), 'no empty place after the last button').toBeLessThanOrEqual(2);
});

test('a join request for a later day waits for nobody: a quiet line, and it opens Enquiries, where the person is', async ({ page }) => {
  await calmGym(page, 'later');
  await show(page, PHONE);
  const later = page.getByTestId('needs-you-join-later');
  await expect(later).toContainText('1 join request for a later day');
  await see(page.getByTestId('needs-nobody-waits'));
  await later.click();
  await expect.poll(() => hash(page)).toContain('/enquiries');
  await see(page.getByText('Neha Singh').first());
});

test('a new gym: the first step and the gym code, no zeros', async ({ page }) => {
  await calmGym(page, 'new');
  await show(page, PHONE);
  await see(page.getByTestId('first-setup'));
  await expect(page.getByTestId('today-fold-code-button')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('today-fold-numbers')).toHaveCount(0);
  await expect(page.getByText('Shop today')).toHaveCount(0);
  await expect(page.getByTestId('stopped-coming')).toHaveCount(0);
  await page.getByTestId('first-member').click();
  await expect.poll(() => hash(page)).toContain('/members/new');
});

test('a gym that writes down no visits is never told that everybody comes; alerts that are off are one row', async ({ page }) => {
  await page.addInitScript(() => {
    window.Notification = class FakeNotification {
      static permission = 'default';

      static requestPermission() {
        FakeNotification.permission = 'granted';
        return Promise.resolve('granted');
      }
    };
  });
  await calmGym(page, 'no-visits');
  await show(page, PHONE);
  await expect(page.getByTestId('stopped-coming')).toContainText('Check members in for a few days. Then you see here who stops coming.');
  await expect(page.getByTestId('stopped-coming')).not.toContainText('as usual');
  await expect(page.getByTestId('needs-alerts-row')).toContainText('Alerts are off on this device.');
  await page.getByTestId('needs-alerts-turn-on').click();
  await expect(page.getByTestId('needs-alerts-row')).toHaveCount(0);
  await page.getByTestId('stopped-check-in').click();
  await expect.poll(() => hash(page)).toContain('/attendance');
});
