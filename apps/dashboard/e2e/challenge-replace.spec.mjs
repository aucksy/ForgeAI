// F673 (openspec challenge-days-right): the owner types the numbers of a challenge freely, starts it in the past, and replaces the
// running one in one step, also when a later one is in the way. The pretend server: challenge.seed.mjs.
// Pictures: e2e/.results/uat/f673-replace-*.png. Saturday 17 Oct 2026.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { DESK, addDeskPerson, expectFitsPhone, expectNothingPastScreen, secondPhone, see, setClock, signIn } from './support.mjs';
import { appPeople, challenge, challengeServer, wait, winner } from './challenge.seed.mjs';
import { calmGym, day, show } from './today-calm.seed.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 240_000 });
test.use({ serviceWorkers: 'block' });

const PHONE = { width: 360, height: 800, theme: 'dark', path: '/challenges' };
const COMPUTER = { width: 1280, height: 900, theme: 'light', path: '/challenges' };

const main = (page) => page.getByRole('main');
const button = (at, name) => at.getByRole('button', { name, exact: true });
const said = (page, words) => page.getByRole('status').filter({ hasText: words });
const FREE = 'Free days for each member who reaches the goal';

async function shot(page, name, at = null) {
  if (at) await at.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(500);
  await expectFitsPhone(page, `(${name})`);
  // A box over the page cuts what is too wide, so the page itself looks fine: look at each thing in the box.
  if (await page.getByRole('dialog').count()) await expectNothingPastScreen(page, `(${name})`, { scope: '[role="dialog"]' });
  await page.screenshot({ path: `${DIR}/f673-replace-${name}.png`, animations: 'disabled' });
}

/** The questions of the browser, answered in order; every one that came is kept. */
function answers(page, ...yes) {
  const asked = [];
  page.on('dialog', (d) => {
    asked.push(d.message());
    void (yes[asked.length - 1] ? d.accept() : d.dismiss());
  });
  return asked;
}

const running = (more = {}) =>
  challenge('c-run', 'October challenge', -12, 12, { prizeDays: 3, entrants: 9, hitters: [winner('reg-1', 'Aditi Rao', wait, { value: 14, reward: null }), winner('reg-2', 'Karan Malhotra', wait, { reward: null })], ...more });
const later = () => challenge('c-later', 'November challenge', 13, 26, { prizeDays: 5 });

async function openReplace(page, look = PHONE) {
  await show(page, look);
  await see(button(main(page), 'Replace this challenge'), { timeout: 15_000 });
  await main(page).getByTestId('challenge-replace').click();
  const form = page.getByRole('dialog', { name: 'Replace the running challenge' });
  await see(form);
  return form;
}

test('the promise of the gym: 7 free days, replaced in one step, and the later challenge moves', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  server.appMembers = appPeople(9);
  const st = challengeServer(server, { list: [running(), later()] });
  const form = await openReplace(page);
  // It opens with the numbers of the running one.
  await expect(form.getByLabel('Name')).toHaveValue('October challenge');
  await expect(form.getByLabel(FREE)).toHaveValue('3');
  const box = form.getByTestId('replace-box');
  await expect(box).toContainText('“October challenge” ends when you save. 9 members take part in it.');
  await expect(box).toContainText('2 members already reached the goal of “October challenge”. They will not get its 3 free days. 2 of these members have already reached the new goal too.');
  await expect(box).toContainText('In the new challenge, workouts since 5 Oct count.');
  await expect(form).toContainText('Workouts since 5 Oct count, also those from before you made this challenge.');
  await expect(form).toContainText('Pass members (Fitpass, Cult) take part, but get no free days.');

  await form.getByLabel('Name').fill('12 workouts, 7 free days');
  await form.getByLabel('How many days').fill('31');
  await expect(form).toContainText('From 7 to 31 days. The last day is 4 Nov 2026.');
  await form.getByLabel(FREE).fill('7');
  await expect(box).toContainText('“November challenge” (30 Oct to 12 Nov) is on some of the same days.');
  const move = box.getByTestId('chip-move');
  await expect(move).toHaveText('Move the later challenge: 12 to 25 Nov');
  await expect(move).toHaveAttribute('aria-pressed', 'true');
  expect((await move.boundingBox()).height, 'the words stand on one line').toBeLessThan(50);
  await expect(box).toContainText('Members see the result of a challenge in the app for 7 days. So the next one starts after that.');
  await expect(form).toContainText('It runs from 5 Oct to 4 Nov 2026. Members log 12 workouts in the MettleUp app within 31 days. Every member with a gym membership who reaches the goal wins 7 free days. You check each winner before the days are added.');
  await shot(page, 'form-top-phone-dark', form.getByLabel('Goal (number of workouts)'));
  await shot(page, 'form-phone-dark', box);

  await expect(form.getByTestId('challenge-save')).toHaveText('Replace challenge');
  await form.getByTestId('challenge-save').click();
  await see(said(page, '“12 workouts, 7 free days” is on. “October challenge” has ended. “November challenge” now runs 12 Nov to 25 Nov.'), { timeout: 15_000 });
  await expect(form).toHaveCount(0);
  expect(st.replaced).toHaveLength(1);
  expect(st.replaced[0]).toMatchObject({
    p_old: 'c-run',
    p_challenge: { title: '12 workouts, 7 free days', measure: 'workouts', goal: 12, startsOn: day(-12), endsOn: day(18), prizeDays: 7 },
    p_later: { do: 'move', seen: [{ id: 'c-later', startsOn: day(13), endsOn: day(26) }] },
  });
  expect(st.replaced[0].p_challenge.id).toBeUndefined();
  await see(main(page).getByRole('heading', { name: '12 workouts, 7 free days' }));
  // The new challenge knows the workouts since its first day at once.
  await expect(main(page)).toContainText('2 of 9 members reached the goal.');
  await expect(main(page)).not.toContainText('No member has logged a workout in these days yet.');
  await expect(main(page)).toContainText('12 Nov to 25 Nov 2026');
  await expect(button(main(page), 'Replace this challenge')).toHaveCount(1);
  await shot(page, 'done-phone-dark', main(page).getByRole('heading', { name: '12 workouts, 7 free days' }));
});

test('"Cancel the later challenge" cancels only the later one; a refusal changes nothing and says why', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const st = challengeServer(server, { list: [running(), later()] });
  const form = await openReplace(page, COMPUTER);
  await form.getByLabel('How many days').fill('31');
  await button(form, 'Cancel the later challenge').click();
  await expect(button(form, 'Cancel the later challenge')).toHaveAttribute('aria-pressed', 'true');
  await expect(form).not.toContainText('So the next one starts after that.');
  await shot(page, 'form-computer', form.getByTestId('replace-box'));

  st.refuse = 'CHANGED';
  await button(form, 'Replace challenge').click();
  await see(form.getByText('Your challenges changed on another device. Look again and save.'), { timeout: 15_000 });
  expect(st.list.filter((c) => c.cancelledAt)).toEqual([]);
  st.refuse = null;
  await expect(button(form, 'Cancel the later challenge')).toHaveAttribute('aria-pressed', 'true');
  await button(form, 'Replace challenge').click();
  await see(said(page, '“November challenge” is cancelled.'), { timeout: 15_000 });
  expect(st.replaced[0].p_later).toEqual({ do: 'cancel', seen: [{ id: 'c-later', startsOn: day(13), endsOn: day(26) }] });
  expect(st.list.filter((c) => c.cancelledAt).map((c) => c.id).sort()).toEqual(['c-later', 'c-run']);
});

test('the answer is lost after the server did it: the page shows the new one, and there is only one', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const st = challengeServer(server, { list: [running()] });
  const form = await openReplace(page);
  await form.getByLabel(FREE).fill('7');
  await page.route(/\/rpc\/owner_replace_challenge/, async (route) => {
    server.answer('owner_replace_challenge', route.request().postDataJSON());
    await route.abort();
  }, { times: 1 });
  await button(form, 'Replace challenge').click();
  await see(said(page, '“October challenge” is on. “October challenge” has ended.'), { timeout: 60_000 });
  await expect(form).toHaveCount(0);
  expect(st.replaced).toHaveLength(1);
  expect(st.list.filter((c) => !c.cancelledAt)).toHaveLength(1);
});

test('"New challenge" while one runs offers to replace it; tomorrow is too late for that', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const st = challengeServer(server, { list: [running()] });
  await show(page, PHONE);
  await see(button(main(page), 'New challenge'), { timeout: 15_000 });
  await button(main(page), 'New challenge').click();
  const form = page.getByRole('dialog', { name: 'New challenge' });
  await form.getByLabel('Name').fill('Diwali');
  await expect(form.getByTestId('replace-box')).toContainText('“October challenge” ends when you save.');
  await expect(form.getByTestId('replace-box')).toContainText('Workouts before 17 Oct do not count in the new challenge.');
  await see(button(form, 'Replace “October challenge” instead'));
  await expect(button(form, 'Start challenge')).toHaveCount(0);
  await shot(page, 'new-phone-dark', form.getByTestId('replace-box'));
  await button(form, 'Replace “October challenge” instead').click();
  await see(said(page, '“Diwali” is on. “October challenge” has ended.'), { timeout: 15_000 });
  expect(st.saved).toEqual([]);
});

test('the promise of the gym with its real dates: 12 workouts from 30 December give 7 free days', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const st = challengeServer(server);
  await setClock(page, '2026-12-31T18:00:00+05:30');
  await show(page, PHONE);
  await see(button(main(page), 'New challenge'), { timeout: 15_000 });
  await button(main(page), 'New challenge').click();
  const form = page.getByRole('dialog', { name: 'New challenge' });
  await form.getByLabel('Name').fill('12 workouts = 7 free days');
  await form.getByLabel('Goal (number of workouts)').fill('12');
  await form.getByLabel('First day').fill('2026-12-30');
  await form.getByLabel('How many days').fill('31');
  await form.getByLabel(FREE).fill('7');
  await expect(form).toContainText('Workouts since 30 Dec count, also those from before you made this challenge.');
  await expect(form).toContainText(/It runs from 30 Dec( 2026)? to 29 Jan 2027\. Members log 12 workouts in the MettleUp app within 31 days\./);
  await shot(page, 'real-numbers-phone-dark', form.getByLabel('Goal (number of workouts)'));
  // The same form on a taller screen: every field in one picture.
  await page.setViewportSize({ width: 360, height: 1240 });
  await shot(page, 'real-numbers-whole-dark', form.getByLabel('Goal (number of workouts)'));
  await button(form, 'Start challenge').click();
  await expect.poll(() => st.saved.length, { timeout: 15_000 }).toBe(1);
  expect(st.saved[0]).toMatchObject({ title: '12 workouts = 7 free days', measure: 'workouts', goal: 12, startsOn: '2026-12-30', endsOn: '2027-01-29', prizeDays: 7 });
  await expect(form).toHaveCount(0);
});

test('the numbers: 45 is asked in words and "Cancel" saves nothing; 366 days and 22 workouts in 7 days are refused', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const st = challengeServer(server, { list: [] });
  const asked = answers(page, false, true, true);
  await show(page, PHONE);
  await see(button(main(page), 'New challenge'), { timeout: 15_000 });
  await button(main(page), 'New challenge').click();
  const form = page.getByRole('dialog', { name: 'New challenge' });
  await expect(form).toContainText('From 0 to 365. You check each winner before the days are added.');
  await form.getByLabel('Name').fill('Big one');

  await form.getByLabel(FREE).fill('366');
  await button(form, 'Start challenge').click();
  await see(form.getByText('Free days must be a whole number from 0 to 365.'));
  await form.getByLabel('How many days').fill('7');
  await form.getByLabel('Goal (number of workouts)').fill('22');
  await button(form, 'Start challenge').click();
  await see(form.getByText('Nobody can reach this goal: 7 days with 3 workouts a day make 21. Type a smaller goal or more days.'));
  await shot(page, 'goal-too-high-phone-dark');

  await form.getByLabel('Goal (number of workouts)').fill('12');
  await form.getByLabel(FREE).fill('45');
  await expect(form).toContainText('The app counts up to 3 workouts a day for each member, so 7 days can reach 21 at most.');
  await button(form, 'Start challenge').click();
  await expect.poll(() => asked).toEqual(['Each member with a gym membership who reaches the goal gets 45 (forty-five) free days. Is that right?']);
  expect(st.saved).toEqual([]);
  await form.getByLabel(FREE).fill('365');
  await button(form, 'Start challenge').click();
  await expect.poll(() => st.saved.length, { timeout: 15_000 }).toBe(1);
  expect(st.saved[0]).toMatchObject({ goal: 12, prizeDays: 365, startsOn: day(0), endsOn: day(6) });
  expect(asked[1]).toContain('365 (three hundred and sixty-five)');
});

test('a workout offer runs too: one question at the challenge, and one at the offer', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const st = challengeServer(server, { list: [], offerRuns: true, offerPrize: 'October challenge' });
  const asked = answers(page, false, false, false);
  await show(page, PHONE);
  await see(button(main(page), 'Turn on: Workout habit'), { timeout: 15_000 });
  await button(main(page), 'Turn on: Workout habit').click();
  await expect.poll(() => asked).toEqual(['Your workout offer gives free days too. One member could win both and get free days two times. Start the challenge too?']);
  expect(st.saved).toEqual([]);
  // The same question in the form.
  await button(main(page), 'New challenge').click();
  const form = page.getByRole('dialog', { name: 'New challenge' });
  await form.getByLabel('Name').fill('Diwali');
  await button(form, 'Start challenge').click();
  await expect.poll(() => asked.length).toBe(2);
  expect(asked[1]).toBe(asked[0]);
  expect(st.saved).toEqual([]);
  await show(page, { ...PHONE, path: '/messages/offer' });
  await see(button(main(page), 'Start offer'), { timeout: 15_000 });
  await button(main(page), 'Start offer').click();
  await expect.poll(() => asked[2]).toBe('The challenge “October challenge” gives free days too. One member could win both and get free days two times. Start the offer too?');
  expect(server.offers).toHaveLength(0);
});

test('a finished challenge used the days: the form names the day, and nothing is sent', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const st = challengeServer(server, { list: [running({ startsOn: day(-4) }), challenge('c-old', 'Spring', -20, -5)] });
  const form = await openReplace(page);
  await see(form.getByTestId('replace-box'));
  await form.getByLabel('First day').fill(day(-5));
  await see(form.getByText('“Spring” ran until 12 Oct. Pick a first day after that.'));
  await expect(form.getByTestId('replace-box')).toHaveCount(0);
  await button(form, 'Replace challenge').click();
  await expect(form.getByText('“Spring” ran until 12 Oct. Pick a first day after that.')).toHaveCount(2);
  expect(st.replaced).toEqual([]);
});

test('the desk has no Replace, and Hinglish says it all', async ({ page, browser }) => {
  const server = await calmGym(page, 'busy');
  challengeServer(server, { list: [running(), later()] });
  await show(page, { ...PHONE, theme: 'light', lang: 'hinglish' });
  await see(button(main(page), 'Yeh challenge replace karo'), { timeout: 15_000 });
  await button(main(page), 'Yeh challenge replace karo').click();
  const form = page.getByRole('dialog', { name: 'Chalu challenge ko replace karo' });
  await form.getByLabel('Kitne din').fill('31');
  await expect(form.getByTestId('replace-box')).toContainText('Save karte hi “October challenge” khatam ho jayega. 9 members ismein hissa le rahe hain.');
  await shot(page, 'form-phone-hinglish', form.getByTestId('replace-box'));

  await show(page, { ...PHONE, path: '/' });
  await addDeskPerson(page);
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone);
  await show(desk, PHONE);
  await see(main(desk).getByRole('heading', { name: 'October challenge' }), { timeout: 15_000 });
  await expect(button(main(desk), 'Replace this challenge')).toHaveCount(0);
  await expect(button(main(desk), 'New challenge')).toHaveCount(0);
});
