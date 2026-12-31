// F673 (openspec challenge-days-right): the winners of a challenge, as the gym sees them: final at 12 noon on the day after the
// end, an alert and a line on Today for the owner, "Check the winners" first on the page, and Give, which asks first when the
// member got days by hand. The pretend server: challenge.seed.mjs. Pictures: e2e/.results/uat/f673-winners-*.png.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { DESK, NOW, addDeskPerson, expectFitsPhone, expectNothingPastScreen, installAlertInbox, secondPhone, see, signIn } from './support.mjs';
import { challenge, challengeServer, wait, winner } from './challenge.seed.mjs';
import { calmGym, show } from './today-calm.seed.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 240_000 });
test.use({ serviceWorkers: 'block' });

const PHONE = { width: 360, height: 800, theme: 'dark', path: '/challenges' };
const COMPUTER = { width: 1280, height: 900, theme: 'light', path: '/challenges' };
const HOUR = 3_600_000;
const OLD_MAX_DAYS = 60; // the most free days on a server of before 0237
/** The server's own words (0236). */
const LINE = '3 winners of “September challenge” wait for their free days. Open Challenges, check each one and tap Give.';

const main = (page) => page.getByRole('main');
const check = (page) => main(page).getByTestId('check-winners');
const line = (page, name) => main(page).getByRole('listitem').filter({ hasText: name }).first();
const give = (page, name) => main(page).getByTestId('prize-give').and(page.getByRole('button', { name: `Give 7 free days: ${name}`, exact: true }));
const said = (page, words) => page.getByRole('status').filter({ hasText: words });

async function shot(page, name, at = null) {
  if (at) await at.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(500);
  await expectFitsPhone(page, `(${name})`);
  // A box over the page cuts what is too wide, so the page itself looks fine: look at each thing in the box.
  if (await page.getByRole('dialog').count()) await expectNothingPastScreen(page, `(${name})`, { scope: '[role="dialog"]' });
  await page.screenshot({ path: `${DIR}/f673-winners-${name}.png`, animations: 'disabled' });
}

/** Another device: extra days by hand, as "Freeze / extra days" saves them ("medical" is what the form opens with). */
function byHand(server, id, n = 7, reason = 'Freeze - medical') {
  const r = server.records.get(`membership:ms-${id}`);
  server.version += 1;
  r.ver = server.version;
  r.d = { ...r.d, notes: `+${n} days (${reason}): 2027-01-01 -> 2027-01-08`, extraDays: n, extraDaysAt: NOW.getTime() - 24 * HOUR };
}
const pulls = (server) => server.calls.filter((c) => c === 'crm_pull').length;

const pass = { ...wait, can: 'pass', waits: false };
const september = (hitters) => challenge('c-sept', 'September challenge', -32, -2, { entrants: 9, hitters });

test('the owner: the alert, the line on Today, and Give one by one until nobody waits', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const st = challengeServer(server, {
    list: [
      september([
        winner('reg-1', 'Aditi Rao', wait, { days: 4 }),
        winner('reg-2', 'Karan Malhotra'),
        winner('reg-3', 'Sneha Kulkarni'),
        winner('reg-4', 'Vikram Shah', pass),
        winner('reg-5', 'Priya Menon', { state: 'none', reason: 'same_person', days: 7, newEnd: null }),
      ]),
    ],
  });
  byHand(server, 'reg-2');
  const box = installAlertInbox(server);
  box.on = true;
  box.list.push({ id: 'cw1', kind: 'challenge_winners', line: LINE, route: '/challenges', at: NOW.getTime() - HOUR, urgent: true });

  await show(page, { ...PHONE, path: '/' });
  const job = main(page).getByTestId('needs-you-winners');
  await main(page).getByTestId('needs-show-more').click({ timeout: 15_000 }); // Today shows 3 lines, the rest a tap later
  await see(job, { timeout: 15_000 });
  await expect(job).toContainText('3 challenge winners to check');
  await shot(page, 'today-phone-dark', job);

  await page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications/ })).click();
  const alert = page.getByRole('dialog', { name: 'Notifications' }).locator('[data-band="today"] [data-alert-card="cw1"]');
  await see(alert, { timeout: 15_000 });
  await expect(alert).toContainText(LINE);
  await expect(alert.getByTestId('bell-verb')).toHaveText('See who');
  await shot(page, 'bell-phone-dark');
  await alert.getByTestId('bell-verb').click();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#/challenges');

  // They stand first, and open. A pass member and a second phone have no button.
  await see(check(page), { timeout: 15_000 });
  await expect(main(page).getByRole('heading', { level: 2 }).first()).toHaveText('Check the winners');
  await expect(check(page)).toContainText('5 reached the goal, 3 waiting for you');
  await expect(line(page, 'Aditi Rao')).toContainText('12 workouts on 4 days');
  await expect(line(page, 'Vikram Shah')).toContainText('This member comes with a pass, so there are no free days to give. If they buy a membership, you can give the free days here.');
  await expect(line(page, 'Priya Menon')).toContainText('This is the same person as another winner, on a second phone. That person got the free days already.');
  for (const name of ['Vikram Shah', 'Priya Menon']) await expect(line(page, name).getByRole('button')).toHaveCount(0);
  await shot(page, 'list-phone-dark', line(page, 'Aditi Rao'));
  // MAIN, 31 Dec 2026: "AI Assistant" stood on "Copy this list" in a picture. At the end of the page both round buttons are free
  // of the page: the last thing on it ends above them.
  await see(page.getByTestId('assistant-fab'));
  await see(page.getByTestId('invite-fab'));
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(500);
  const ends = await page.evaluate(() => {
    const at = (id) => document.querySelector(`[data-testid="${id}"]`).getBoundingClientRect();
    const page_ = document.querySelector('main');
    const copy = [...page_.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Copy this list');
    return {
      corner: Math.min(at('assistant-fab').top, at('invite-fab').top),
      last: page_.getBoundingClientRect().bottom - parseFloat(getComputedStyle(page_).paddingBottom),
      copy: copy.getBoundingClientRect().bottom,
    };
  });
  expect(ends.last, JSON.stringify(ends)).toBeLessThanOrEqual(ends.corner);
  expect(ends.copy, JSON.stringify(ends)).toBeLessThanOrEqual(ends.corner);
  await shot(page, 'list-end-phone-dark');

  await give(page, 'Aditi Rao').click();
  await expect(line(page, 'Aditi Rao')).toContainText('7 free days added. Plan now ends 12 May.', { timeout: 15_000 });

  // Karan got 7 days by hand after the challenge was made, with the word "medical" that the form opens with.
  await give(page, 'Karan Malhotra').click();
  const ask = page.getByRole('dialog', { name: 'Was this the reward?' });
  await expect(ask.getByTestId('challenge-by-hand')).toHaveText('Karan Malhotra got 7 extra days by hand on 16 Oct 2026 (Freeze - medical).');
  await expect(ask).toContainText('If this was the reward for “September challenge”, no more days are needed. If it was for something else, tap “No”.');
  await expect(ask.getByTestId('challenge-by-hand-no')).toHaveText('No, give 7 more days');
  await shot(page, 'question-phone-dark');
  await ask.getByTestId('challenge-by-hand-yes').click();
  await expect(line(page, 'Karan Malhotra')).toContainText('7 free days given by hand.', { timeout: 15_000 });
  expect(st.marked).toEqual([['app-reg-2', false]]);

  // A skip is final, so it asks first; "Cancel" changes nothing.
  const skipped = [];
  const answer = (d) => {
    skipped.push(d.message());
    void (skipped.length === 1 ? d.dismiss() : d.accept());
  };
  page.on('dialog', answer);
  const skip = main(page).getByTestId('prize-skip').and(page.getByRole('button', { name: 'Skip: Sneha Kulkarni', exact: true }));
  await skip.click();
  await expect.poll(() => skipped).toEqual(['Skip Sneha Kulkarni? This member gets no free days for this challenge, and you cannot change it here later.']);
  expect(st.confirmed).toEqual([['app-reg-1', true]]);
  await skip.click();
  // Nobody waits: the card is gone, and the challenge is under "Past challenges".
  await expect(check(page)).toHaveCount(0, { timeout: 15_000 });
  expect(st.confirmed).toEqual([['app-reg-1', true], ['app-reg-3', false]]);
  const past = main(page).locator('details').filter({ hasText: 'September challenge' });
  await see(past);
  await past.locator('summary').click();
  await expect(past).toContainText('Skipped');
  await expect(past).not.toContainText('Check a surprising number'); // nothing left to give
  await expect(past).toContainText('They got a message in the app. Members whose days were given by hand got no message.');
  await shot(page, 'past-phone-dark', past);

  await show(page, { ...PHONE, path: '/' });
  await see(main(page).getByTestId('needs-you-rewards').or(main(page).getByRole('heading', { level: 1 })).first(), { timeout: 15_000 });
  await expect(job).toHaveCount(0);
});

test('Give all leaves out who got days by hand; "No" gives them; without the records nothing is given', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const st = challengeServer(server, { list: [september([winner('reg-1', 'Aditi Rao', wait, { phone: '+919829022201' }), winner('reg-2', 'Karan Malhotra'), winner('reg-3', 'Sneha Kulkarni')])] });
  byHand(server, 'reg-2');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await show(page, COMPUTER);
  await see(check(page), { timeout: 15_000 });
  const all = check(page).getByTestId('prize-give-all').and(page.getByRole('button', { name: 'Give all 3 their free days', exact: true }));
  await see(all);
  await shot(page, 'list-computer', all);

  // The copied list can go to the members' group: names and results only. The number stays on the page for the desk.
  await expect(line(page, 'Aditi Rao')).toContainText('9829022201');
  await check(page).getByRole('button', { name: 'Copy this list', exact: true }).click();
  await see(said(page, 'List copied. You can paste it into WhatsApp.'));
  const copied = (await page.evaluate(() => navigator.clipboard.readText())).split(/\r?\n/);
  expect(copied.slice(-3)).toEqual(['1. Aditi Rao, 12 workouts', '2. Karan Malhotra, 12 workouts', '3. Sneha Kulkarni, 12 workouts']);
  expect(copied.join(' ')).not.toContain('9829022201');

  // It asks first; "Cancel" gives nothing.
  const asked = [];
  page.on('dialog', (d) => {
    asked.push(d.message());
    void (asked.length === 1 ? d.dismiss() : d.accept());
  });
  await all.click();
  await expect.poll(() => asked).toEqual(['Give 7 free days to all 3 winners? You cannot undo this here.']);
  await expect(all).toBeEnabled();
  expect(st.confirmed).toEqual([]);

  // The records can not be read: the owner is told, and nobody gets a day.
  await page.route(/\/rpc\/crm_pull/, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' }));
  await all.click();
  await see(page.locator('[data-floating="toast"]').filter({ hasText: /try again/i }), { timeout: 60_000 });
  expect(st.confirmed).toEqual([]);
  await page.unroute(/\/rpc\/crm_pull/);
  await expect(all).toBeEnabled({ timeout: 30_000 });

  await all.click();
  await see(said(page, '2 winners are done. 1 more got free days by hand before, so nothing was added for that member. Tap Give on that line to decide.'), { timeout: 30_000 });
  expect(st.confirmed).toEqual([['app-reg-1', true], ['app-reg-3', true]]);
  await expect(check(page)).toContainText('1 waiting for you');

  await give(page, 'Karan Malhotra').click();
  await page.getByRole('dialog', { name: 'Was this the reward?' }).getByTestId('challenge-by-hand-no').click();
  await expect(check(page)).toHaveCount(0, { timeout: 15_000 });
  expect(st.confirmed.at(-1)).toEqual(['app-reg-2', true]);
  expect(st.marked).toEqual([]);
  expect(pulls(server)).toBeGreaterThan(1);
});

test('a winner who renewed after the end can get the days now; one who did not stays "by hand"', async ({ page }) => {
  const noPlan = { state: 'by_hand', reason: 'no_plan', days: 7, newEnd: null };
  const server = await calmGym(page, 'busy');
  const st = challengeServer(server, {
    list: [september([winner('reg-1', 'Aditi Rao', { ...noPlan, can: 'ok', waits: true }), winner('sunita', 'Sunita Patil', { ...noPlan, can: 'no_plan', waits: false })])],
  });
  await show(page, PHONE);
  await see(check(page), { timeout: 15_000 });
  await expect(line(page, 'Aditi Rao')).toContainText('This member can get the 7 free days now. Tap Give.');
  await expect(line(page, 'Sunita Patil')).toContainText('Give by hand: 7 free days. No active membership.');
  await expect(line(page, 'Sunita Patil')).toContainText('Or wait until this member renews. Then you can give 7 free days here with one tap.');
  await expect(line(page, 'Aditi Rao')).not.toContainText('Or wait until this member renews');
  await expect(give(page, 'Sunita Patil')).toHaveCount(0);
  await see(line(page, 'Sunita Patil').getByTestId('prize-mark-given'));
  await shot(page, 'renewed-phone-dark', line(page, 'Aditi Rao'));
  await give(page, 'Aditi Rao').click();
  await expect.poll(() => st.confirmed, { timeout: 15_000 }).toEqual([['app-reg-1', true]]);
  await expect(check(page)).toHaveCount(0, { timeout: 15_000 });
});

test('between the end and noon: "Ended", when it is final, no button; the next challenge has its own card', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  challengeServer(server, {
    list: [
      challenge('c-now', 'Next challenge', 0, 29, { entrants: 1 }),
      challenge('c-over', 'First challenge', -30, -1, { settling: true, entrants: 9, hitters: [winner('reg-1', 'Aditi Rao', wait, { reward: null })] }),
    ],
  });
  await show(page, PHONE);
  const words = main(page).getByText('This challenge has ended. The final list of winners is ready at 12 noon today. Workouts that reach MettleUp before then still count.');
  await see(words, { timeout: 15_000 });
  await expect(main(page).getByRole('heading', { name: 'Next challenge' })).toHaveCount(1);
  await expect(main(page)).toContainText('Finished 16 Oct');
  await see(main(page).getByText('Ended', { exact: true }));
  await expect(main(page).getByRole('button', { name: /^Give/ })).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: 'Cancel challenge' })).toHaveCount(1);
  await expect(check(page)).toHaveCount(0);
  await shot(page, 'before-noon-phone-dark', words);
});

test('the desk sees the winners, without a button, a line on Today or an alert', async ({ page, browser }) => {
  const server = await calmGym(page, 'busy');
  challengeServer(server, { list: [challenge('c-run', 'October challenge', -5, 20), september([winner('reg-1', 'Aditi Rao'), winner('reg-4', 'Vikram Shah', pass)])] });
  const box = installAlertInbox(server);
  box.on = true;
  box.list.push({ id: 'cw1', kind: 'challenge_winners', line: LINE, route: '/challenges', at: NOW.getTime() - HOUR });
  await show(page, { ...PHONE, path: '/' });
  await addDeskPerson(page);
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone);
  await show(desk, { ...PHONE, path: '/' });
  await expect(main(desk).getByTestId('needs-you-winners')).toHaveCount(0);
  await show(desk, PHONE);
  const past = main(desk).locator('details').filter({ hasText: 'September challenge' });
  await see(past, { timeout: 15_000 });
  await past.locator('summary').click();
  await expect(line(desk, 'Aditi Rao')).toContainText('Won 7 free days. Waiting for the owner.');
  await expect(line(desk, 'Vikram Shah')).toContainText('This member comes with a pass, so there are no free days to give.');
  await expect(line(desk, 'Vikram Shah')).not.toContainText('If they buy');
  await expect(main(desk).getByRole('button', { name: /^(Give|Skip|Replace|Cancel challenge)/ })).toHaveCount(0);
  await shot(desk, 'desk-phone-dark', past);
  await desk.getByTestId('bell-button').and(desk.getByRole('button', { name: /^Notifications/ })).click();
  await see(desk.getByRole('dialog', { name: 'Notifications' }));
  await expect(desk.locator('[data-alert-card="cw1"]')).toHaveCount(0);
});

test('a server of before: Give and Skip as they were, no Replace, and the old numbers in the form', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const st = challengeServer(server, { known: false, list: [challenge('c-run', 'October challenge', -5, 20), september([winner('reg-1', 'Aditi Rao'), winner('reg-2', 'Karan Malhotra')])] });
  byHand(server, 'reg-2');
  await show(page, { ...PHONE, path: '/' });
  await expect(main(page).getByTestId('needs-you-winners')).toHaveCount(0);
  await show(page, PHONE);
  await see(check(page), { timeout: 15_000 });
  await give(page, 'Karan Malhotra').click(); // this server does not say which member of the list it is: no question
  await expect.poll(() => st.confirmed, { timeout: 15_000 }).toEqual([['app-reg-2', true]]);
  await expect(main(page).getByRole('button', { name: 'Replace this challenge' })).toHaveCount(0);
  await main(page).getByRole('button', { name: 'New challenge', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'New challenge' });
  await expect(form).toContainText(`From 0 to ${OLD_MAX_DAYS}. You check each winner before the days are added.`);
  await expect(form).toContainText('Today or a later day, up to 60 days from today.');
  await expect(form.getByTestId('replace-box')).toHaveCount(0);
});

test('the minutes between the two files of the live day: Give works by the new rules, the form has the old numbers, no Replace', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const st = challengeServer(server, { numbers: false, list: [challenge('c-run', 'October challenge', -5, 20), september([winner('reg-1', 'Aditi Rao'), winner('reg-4', 'Vikram Shah', pass)])] });
  await show(page, PHONE);
  await see(check(page), { timeout: 15_000 });
  await expect(give(page, 'Vikram Shah')).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: 'Replace this challenge' })).toHaveCount(0);
  await main(page).getByRole('button', { name: 'New challenge', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'New challenge' });
  await expect(form).toContainText(`From 0 to ${OLD_MAX_DAYS}. You check each winner before the days are added.`);
  await expect(form).toContainText('Today or a later day, up to 60 days from today.');
  await form.getByRole('button', { name: 'Not now', exact: true }).click();
  await give(page, 'Aditi Rao').click();
  await expect.poll(() => st.confirmed, { timeout: 15_000 }).toEqual([['app-reg-1', true]]);
  await expect(check(page)).toHaveCount(0, { timeout: 15_000 });
});

test('Hinglish, light, on a phone', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  challengeServer(server, { list: [september([winner('reg-1', 'Aditi Rao', wait, { days: 4 }), winner('reg-2', 'Karan Malhotra'), winner('reg-4', 'Vikram Shah', pass)])] });
  byHand(server, 'reg-2');
  const look = { ...PHONE, theme: 'light', lang: 'hinglish' };
  await show(page, { ...look, path: '/' });
  const job = main(page).getByTestId('needs-you-winners');
  await main(page).getByTestId('needs-show-more').click({ timeout: 15_000 }); // Today shows 3 lines, the rest a tap later
  await see(job, { timeout: 15_000 });
  await expect(job).toContainText('2 challenge winners ko check karna hai');
  await show(page, look);
  await see(check(page), { timeout: 15_000 });
  await expect(main(page).getByRole('heading', { level: 2 }).first()).toHaveText('Winners ko check karo');
  await expect(line(page, 'Aditi Rao')).toContainText('4 alag din mein 12 workouts');
  await shot(page, 'list-phone-hinglish', line(page, 'Vikram Shah'));
  await line(page, 'Karan Malhotra').getByRole('button').first().click();
  await expect(page.getByRole('dialog', { name: 'Kya yahi reward tha?' })).toContainText('Agar yahi “September challenge” ka reward tha');
  await expect(page.getByRole('dialog', { name: 'Kya yahi reward tha?' })).toContainText('Karan Malhotra ko 16 Oct 2026 ko haath se 7 extra din mile (Freeze - medical).');
  await expect(page.getByRole('dialog', { name: 'Kya yahi reward tha?' }).getByTestId('challenge-by-hand-no')).toHaveText('Nahi, 7 din aur do');
  await shot(page, 'question-phone-hinglish');
});
