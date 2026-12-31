// #49 step 2 (23 Oct 2026; R-82): the workout offer and group / timed messages, on a server that has
// 0025 (the pretend server's `offerServer`). The owner starts "Train 10 times in 30 days, get 3
// extra days" with the desk giving the days; a member who joined in the app reaches 10 (seeded on
// the pretend server, the way member_offer_days leaves it); the list shows "Ready for reward"; one
// tap gives the days; the member's page shows the new last day and the reward in the plan's history.
// On a 360px phone.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { Refusal, addMember, addPlan, expectFitsPhone, open, openApp, openMember, see, sell, startOnlineGym } from './support.mjs';
import { calmGym, person, show } from './today-calm.seed.mjs';

test.use({ viewport: { width: 360, height: 780 } });

/** The roster id (the gym's own record id) of a member, read off the pretend server. */
function rosterIdOf(server, fullName) {
  const r = [...server.records.values()].find((x) => x.k === 'member' && !x.x && x.d.fullName === fullName);
  if (!r) throw new Error(`no member ${fullName}`);
  return r.id;
}

/** An online gym with one plan and one member on it (sold today, ends 16 Nov 2026). */
async function onlineGymWithMember(page) {
  const server = await openApp(page);
  server.offerServer = true;
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await sell(page, { received: '1500' });
  return server;
}

test('J37 workout offer: the owner starts it, a member reaches 10, the desk gives 3 days with one tap', async ({ page }) => {
  const server = await onlineGymWithMember(page);

  // ---- Messages & offers → Workout offer: the form starts on the approved numbers.
  await open(page, 'Messages & offers');
  await page.getByRole('group', { name: 'Section' }).getByRole('button', { name: 'Workout offer' }).tap();
  await expect(page.getByText('Start a workout offer', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Workouts', { exact: true })).toHaveValue('10');
  await expect(page.getByLabel('Within (days of joining)', { exact: true })).toHaveValue('30');
  await expect(page.getByLabel('Reward (extra days)', { exact: true })).toHaveValue('3');
  await expect(page.getByRole('button', { name: 'I give them (the desk gives with one tap)', pressed: true })).toBeVisible();
  await expect(page.getByRole('main')).toContainText('Train 10 times in 30 days, get 3 extra days');
  await expect(page.getByRole('main')).toContainText('Check in at the gym and log a workout of 20+ minutes with 6+ sets.');
  await expectFitsPhone(page, 'on Start a workout offer');

  // A number out of range is said plainly and blocks the start.
  await page.getByLabel('Workouts', { exact: true }).fill('1');
  await expect(page.getByText('Workouts: a whole number from 2 to 60.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start offer' })).toBeDisabled();
  await page.getByLabel('Workouts', { exact: true }).fill('10');

  await page.getByRole('button', { name: 'Start offer' }).tap();
  await expect(page.getByText('Offer started. Members see it in the MettleUp app now.')).toBeVisible();
  const saved = server.log.find((c) => c.fn === 'owner_save_offer');
  expect(saved.args.p_offer).toMatchObject({ workouts: 10, windowDays: 30, rewardDays: 3, autoGive: false, countAppCheckins: true, joinUntil: '2026-11-16' });
  await expect(page.getByRole('main')).toContainText('Joined 0 · Ready 0 · Rewarded 0');
  await expect(page.getByRole('main')).toContainText('The desk gives the days with one tap.');

  // ---- Asha joins in the app and the register matches 10 of her workout days.
  server.joinOffer(rosterIdOf(server, 'Asha Verma'), 10);
  await page.reload();
  const row = page.getByRole('group', { name: 'Asha Verma: Ready for reward' });
  await expect(row).toBeVisible({ timeout: 15_000 });
  await expect(row).toContainText('10 of 10 workouts · desk 10 · app 0 · until 15 Nov 2026');
  await expect(page.getByRole('main')).toContainText('Joined 1 · Ready 1 · Rewarded 0');
  await expectFitsPhone(page, 'with a reward to give');

  // ---- Today says it too, and its button opens this page.
  await page.goto('./#/');
  const job = page.getByTestId('needs-you-rewards');
  const more = page.getByTestId('needs-show-more');
  await see(job.or(more).first(), { timeout: 15_000 });
  if (!(await job.isVisible())) await more.click();
  await expect(job).toContainText('1 reward to give', { timeout: 15_000 });
  await expect(job).toContainText('Give');
  await job.click(); // the whole line is one button
  await see(row, { timeout: 15_000 });

  // ---- One tap gives the days.
  await row.getByRole('button', { name: 'Give 3 days to Asha Verma' }).tap();
  await expect(page.getByText('3 days added for Asha Verma. New last day: 19 Nov 2026.')).toBeVisible();
  const given = page.getByRole('group', { name: 'Asha Verma: Rewarded' });
  await expect(given).toContainText('Extended free by 3 days (reward) · by Ramesh Sharma · new last day 19 Nov 2026');
  await expect(page.getByRole('main')).toContainText('Joined 1 · Ready 0 · Rewarded 1');
  // A second tap is impossible: the button is gone.
  await expect(given.getByRole('button', { name: /^Give/ })).toHaveCount(0);
  expect(server.log.filter((c) => c.fn === 'staff_give_reward')).toHaveLength(1);

  // ---- The member's page: the new last day, and the reward in the plan's history (no receipt).
  await openMember(page, 'Asha Verma');
  const main = page.getByRole('main');
  await expect(main).toContainText('19 Nov 2026');
  await expect(main).toContainText('Extended free by 3 days (reward): 16 Nov 2026 → 19 Nov 2026');
  await expectFitsPhone(page, 'on the member page after the reward');

  // ---- The owner can take it back (a mistake): the plan's last day goes back, and it says so.
  page.once('dialog', (d) => void d.accept());
  await page.goto('./#/messages/offer');
  await page.getByRole('group', { name: 'Asha Verma: Rewarded' }).getByRole('button', { name: 'Take back the reward from Asha Verma' }).tap();
  await expect(page.getByText('Reward taken back. Last day: 16 Nov 2026.')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Asha Verma: Reward taken back' })).toBeVisible();
  await openMember(page, 'Asha Verma');
  await expect(page.getByRole('main')).toContainText('Reward taken back: 19 Nov 2026 → 16 Nov 2026');
});

// F662 (30 Dec 2026, R-1422): the owner sets the offer as the gym wants, for example 20 workouts in 60 days for 10 extra
// days. Pictures: e2e/.results/uat/r1422-*.png.
const DIR = 'e2e/.results/uat';
const PHONE = { width: 360, height: 800, theme: 'dark', path: '/messages/offer' };
const COMPUTER = { width: 1280, height: 900, theme: 'light', path: '/messages/offer' };

async function shot(page, name, at) {
  mkdirSync(DIR, { recursive: true });
  await at.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(700);
  await expectFitsPhone(page, `(${name})`);
  await page.screenshot({ path: `${DIR}/r1422-${name}.png`, animations: 'disabled' });
}

test('F662 the owner types the numbers of the gym: a slip is seen, 20 / 60 / 10 starts, and the desk gives 10 days', async ({ page }) => {
  test.setTimeout(240_000);
  const server = await calmGym(page, 'busy');
  server.offerServer = true;
  person(server, 90, { id: 'rhea', name: 'Rhea Anand', starts: -30, ends: 30 });
  await show(page, PHONE);
  const sum = page.getByTestId('offer-sum');
  const start = page.getByTestId('offer-start');
  await expect(start).toHaveText('Start offer');
  const type = async (workouts, within, reward) => {
    await page.getByLabel('Workouts', { exact: true }).fill(workouts);
    await page.getByLabel('Within (days of joining)', { exact: true }).fill(within);
    await page.getByLabel('Reward (extra days)', { exact: true }).fill(reward);
  };
  await see(sum, { timeout: 15_000 });
  await expect(sum).toHaveText('10 workouts within 30 days = 3 extra days');

  // A slip: 100 in place of 10. The number stays as typed, the line goes away, the words say the range, nothing starts.
  await type('20', '60', '100');
  await expect(page.getByLabel('Reward (extra days)', { exact: true })).toHaveValue('100');
  await expect(sum).toHaveText('');
  await see(page.getByText('Reward: a whole number of days from 1 to 30.'));
  await expect(start).toBeDisabled();
  await expect(page.getByRole('main')).not.toContainText('get 100 extra days');
  await see(page.getByText('The offer shows here when the numbers are right.'));
  await shot(page, 'slip-phone-dark', start);
  await type('20', '14', '10');
  await see(page.getByText('One workout a day counts. Give at least as many days as workouts.'));
  await expect(start).toBeDisabled();

  // A lost zero: 2 in place of 20. One question, and "Cancel" starts nothing.
  await type('2', '60', '10');
  const asked = [];
  page.once('dialog', (d) => { asked.push(d.message()); void d.dismiss(); });
  await start.click();
  await expect.poll(() => asked).toEqual(['Give 10 extra days to each member who does 2 workouts?']);
  expect(server.offers).toHaveLength(0);

  // The biggest numbers fit on the phone.
  await type('60', '90', '30');
  await expect(sum).toHaveText('60 workouts within 90 days = 30 extra days');
  await expect(start).toBeEnabled();
  await shot(page, 'biggest-phone-dark', sum);

  for (const [name, look, words] of [
    ['computer', COMPUTER, '20 workouts within 60 days = 10 extra days'],
    ['phone-hinglish', { ...PHONE, theme: 'light', lang: 'hinglish' }, '60 din mein 20 workouts = 10 din extra'],
  ]) {
    await show(page, look);
    await see(sum, { timeout: 15_000 });
    const boxes = page.locator('main input[inputmode="numeric"]');
    for (const [i, v] of ['20', '60', '10'].entries()) await boxes.nth(i).fill(v);
    await expect(sum).toHaveText(words);
    await shot(page, `form-${name}`, sum);
  }

  await show(page, { ...PHONE, lang: 'en' });
  await see(sum, { timeout: 15_000 });
  await type('20', '60', '10');
  await expect(page.getByRole('main')).toContainText('Train 20 times in 60 days, get 10 extra days');
  await shot(page, 'form-phone-dark', sum);
  await start.click();
  await see(page.getByText('Offer started. Members see it in the MettleUp app now.'));
  const saved = server.log.filter((c) => c.fn === 'owner_save_offer');
  expect(saved).toHaveLength(1);
  expect(saved[0].args.p_offer).toMatchObject({ title: 'Train 20 times in 60 days, get 10 extra days', workouts: 20, windowDays: 60, rewardDays: 10 });

  // A member reaches 20: the desk gives the 10 days with one tap, and the plan's history says so.
  server.joinOffer('rhea', 20);
  await show(page, PHONE);
  const row = page.getByRole('group', { name: 'Rhea Anand: Ready for reward' });
  await see(row, { timeout: 15_000 });
  await expect(row).toContainText('20 of 20 workouts');
  await shot(page, 'ready-phone-dark', row);
  await row.getByRole('button', { name: 'Give 10 days to Rhea Anand' }).click();
  await see(page.getByText(/^10 days added for Rhea Anand\. New last day: /));
  await expect(page.getByRole('group', { name: 'Rhea Anand: Rewarded' })).toContainText('Extended free by 10 days (reward)');
  await openMember(page, 'Rhea Anand');
  await expect(page.getByRole('main')).toContainText('Extended free by 10 days (reward)');
});

test('F662 the days given by themselves: 20 workouts in 60 days, 10 extra days, and nobody taps', async ({ page }) => {
  test.setTimeout(120_000);
  const server = await onlineGymWithMember(page);
  await page.goto('./#/messages/offer');
  await see(page.getByTestId('offer-sum'), { timeout: 15_000 });
  await page.getByLabel('Workouts', { exact: true }).fill('20');
  await page.getByLabel('Within (days of joining)', { exact: true }).fill('60');
  await page.getByLabel('Reward (extra days)', { exact: true }).fill('10');
  const byItself = page.getByRole('button', { name: 'MettleUp gives them when a member qualifies' });
  await byItself.click();
  await expect(byItself).toHaveAttribute('aria-pressed', 'true');
  await see(page.getByText(/^When a member reaches the target, the days are added to their plan at once\./));
  await shot(page, 'by-itself-phone', byItself);
  await page.getByRole('button', { name: 'Start offer' }).click();
  await see(page.getByText('Offer started. Members see it in the MettleUp app now.'));
  expect(server.log.find((c) => c.fn === 'owner_save_offer').args.p_offer).toMatchObject({ workouts: 20, windowDays: 60, rewardDays: 10, autoGive: true });

  // The 20th workout came: the server gave the days (supabase/tests/0234, part 5); the owner reads it, with no button to give.
  const m = server.joinOffer(rosterIdOf(server, 'Asha Verma'), 20);
  Object.assign(m, { givenAt: m.earnedAt, givenAuto: true, givenDays: 10, oldEnd: '2026-11-16', newEnd: '2026-11-26' });
  await page.reload();
  const row = page.getByRole('group', { name: 'Asha Verma: Rewarded' });
  await see(row, { timeout: 15_000 });
  await expect(row).toContainText('Extended free by 10 days (reward) · automatic · new last day 26 Nov 2026');
  await expect(row.getByRole('button', { name: /^Give/ })).toHaveCount(0);
  await shot(page, 'by-itself-given-phone', row);
});

test('F662 a server without 0234 refuses the bigger numbers in plain words, and nothing starts', async ({ page }) => {
  const server = await onlineGymWithMember(page);
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_save_offer' && !args.p_offer.id && args.p_offer.rewardDays > 7) throw new Refusal('INVALID');
    return base(fn, args);
  };
  await page.goto('./#/messages/offer');
  await see(page.getByTestId('offer-sum'), { timeout: 15_000 });
  await page.getByLabel('Reward (extra days)', { exact: true }).fill('10');
  await page.getByRole('button', { name: 'Start offer' }).click();
  await see(page.getByText('The server did not accept these numbers. Check them and try again.'));
  await expect(page.getByRole('button', { name: 'Start offer' })).toBeEnabled();
  expect(server.offers).toHaveLength(0);
});

test('J37b on a server with 0025: a group message goes only to the group, at a chosen time', async ({ page }) => {
  const server = await onlineGymWithMember(page);
  await addMember(page, { name: 'Bharat Singh', phone: '98290 22222' });
  // Asha has the app; so does someone not in the group (no plan) — Bharat's number.
  server.appMembers = [
    { member_id: 'app-asha', name: 'Asha', phone: '+919829011111', joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 },
    { member_id: 'app-bharat', name: 'Bharat', phone: '+919829022222', joined_at: '2026-10-02T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 },
  ];

  await open(page, 'Messages & offers');
  await page.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Write my own' }).tap();
  await page.getByLabel('Title', { exact: true }).fill('Steam room closed on Sunday');
  await page.getByLabel('Message', { exact: true }).fill('The steam room is closed on Sunday for cleaning.');
  await page.getByLabel('Group', { exact: true }).selectOption('active');
  await expect(page.getByRole('main')).toContainText('In this group: 1 member. In the app: 1 member of this group.');
  await expect(page.getByText('In the app this goes to everyone; for just this group, use WhatsApp.')).toHaveCount(0);

  // Tomorrow, 9 am.
  await page.getByRole('group', { name: 'When' }).getByRole('button', { name: 'Pick a day and time' }).tap();
  await page.getByLabel('Day and time', { exact: true }).fill('2026-10-18T09:00');
  await page.getByRole('button', { name: 'Send in the app' }).tap();
  await expect(page.getByText('Goes to 1 member of this group in the app on 18 Oct 2026, 9:00 am. Send then?')).toBeVisible();
  await expectFitsPhone(page, 'confirming a timed group message');
  await page.getByRole('button', { name: 'Yes, send' }).tap();
  await expect(page.getByText('Goes out 18 Oct 2026, 9:00 am to 1 member in the app.')).toBeVisible();

  const sent = server.log.find((c) => c.fn === 'owner_send_message');
  expect(sent.args.p_to).toEqual(['app-asha']);
  expect(sent.args.p_send_at).toBe('2026-10-18T09:00:00+05:30');
  // The Sent list: who gets it, and when it goes out; it can still be cancelled. R-1253: a group of one person says "To one member".
  await expect(page.getByRole('main')).toContainText('Goes out 18 Oct 2026, 9:00 am · 1 member');
  await expect(page.getByRole('main')).toContainText('To one member');
  await expect(page.getByRole('button', { name: 'Cancel Steam room closed on Sunday' })).toBeVisible();
  await expectFitsPhone(page, 'with a timed message in the Sent list');
});

test('J37c a server before 0025: the Workout offer page says it is not switched on', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await open(page, 'Messages & offers');
  await page.getByRole('group', { name: 'Section' }).getByRole('button', { name: 'Workout offer' }).tap();
  await expect(page.getByText('Workout offers in the app are not switched on for your gym yet.')).toBeVisible();
  // R-1321: the way by hand has no workout code any more.
  await see(page.getByText('Until then, you can give a member free days by hand: open the member, then Freeze / extra days.'));
  await expectFitsPhone(page, 'on an old server');
  expect(server.log.some((c) => c.fn === 'owner_save_offer')).toBe(false);
});
