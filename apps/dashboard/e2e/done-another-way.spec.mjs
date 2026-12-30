// R-1369 (D-10): things that wait for the desk close when the desk did them another way.
//   1. A workout reward after days given by hand: one question, then a mark and no more days (0222 staff_reward_by_hand).
//   2. A "Joined online" request of a person who is on the list with a plan: the row says so, and can be closed.
//   3. A pause request whose dates are over: one line, and Approve stays.
//   4. A challenge prize given by hand: "Mark as given" (0222 owner_challenge_prize_by_hand).
// Pictures at 360 (dark) and 1280 (light).
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { addMember, addPlan, expectFitsPhone, NOW, open, openRequests, openApp, see, sell, startOnlineGym, TODAY } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const SIZES = [
  { name: 'phone', theme: 'dark', box: { width: 360, height: 780 } },
  { name: 'computer', theme: 'light', box: { width: 1280, height: 900 } },
];

async function shot(page, name) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/r1369-${name}.png`, fullPage: true, animations: 'disabled' });
}
async function look(page, size) {
  await page.evaluate((mode) => localStorage.setItem('forgeai.theme.v1', mode), size.theme);
  await page.setViewportSize(size.box);
}
const live = (server, kind) => [...server.records.values()].filter((r) => r.k === kind && !r.x);
const recordOf = (server, kind, test_) => {
  const r = live(server, kind).find((x) => test_(x.d));
  if (!r) throw new Error(`no such ${kind}`);
  return r;
};
const ashaId = (server) => recordOf(server, 'member', (d) => d.fullName === 'Asha Verma').id;
const planOf = (server) => recordOf(server, 'membership', (d) => d.memberId === ashaId(server));
async function freshToday(page) {
  await page.evaluate(() => {
    window.location.hash = '/';
  });
  await page.reload();
}

/** An online gym with Monthly (Rs 1,500) and Asha Verma on it: the plan ends on 16 Nov 2026. */
async function gymWithAsha(page) {
  await page.setViewportSize(SIZES[0].box);
  const server = await openApp(page);
  server.offerServer = true;
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await sell(page, { received: '1500' });
  expect(planOf(server).d.endsOn).toBe('2026-11-16');
  return server;
}

/** Another device: 3 days by hand, one hour from now, as "Freeze / extra days" saves them. */
function threeDaysByHand(server) {
  const r = planOf(server);
  server.version += 1;
  r.ver = server.version;
  r.d = { ...r.d, endsOn: '2026-11-19', notes: '+3 days (Gift - extra days): 2026-11-16 -> 2026-11-19', extraDaysAt: NOW.getTime() + 3_600_000, extraDays: 3 };
}

/** The owner's running offer, and Asha with 10 of 10 workouts. */
async function offerReady(page, server) {
  await open(page, 'Messages & offers');
  await page.getByRole('group', { name: 'Section' }).getByRole('button', { name: 'Workout offer' }).click();
  await page.getByRole('button', { name: 'Start offer' }).click();
  await see(page.getByText('Offer started. Members see it in the MettleUp app now.'));
  server.joinOffer(ashaId(server), 10);
}
const giveButton = (page) => page.getByRole('button', { name: 'Give 3 days to Asha Verma' });

for (const size of SIZES) {
  test(`R-1369 ${size.name}: days given by hand: the reward asks first; Yes marks it and adds no day; the mark can go back`, async ({ page }) => {
    test.setTimeout(120_000);
    const server = await gymWithAsha(page);
    await offerReady(page, server);
    threeDaysByHand(server);
    await look(page, size);
    await page.reload();
    await see(giveButton(page), { timeout: 15_000 });
    await giveButton(page).click();

    const box = page.getByRole('dialog', { name: 'Was this the reward?' });
    await expect(box.getByTestId('offer-by-hand')).toHaveText('Asha Verma got 3 extra days by hand on 17 Oct 2026 (Gift - extra days).');
    await expect(box).toContainText('If this was the reward for the workouts, no more days are needed.');
    await expect(box.getByTestId('offer-by-hand-no')).toHaveText('No, give 3 more days');
    await expectFitsPhone(page, 'with the question about the reward');
    await shot(page, `${size.name}-1-reward-question`);
    await expect(box.getByTestId('offer-by-hand-yes')).toHaveCSS('background-image', /gradient/);
    await expect(box.getByTestId('offer-by-hand-no')).toHaveCSS('background-image', 'none');

    await box.getByTestId('offer-by-hand-yes').click();
    await expect(box).toBeHidden();
    await see(page.getByText('Marked as given. No more days were added.'));
    const given = page.getByRole('group', { name: 'Asha Verma: Rewarded' });
    await expect(given).toContainText('3 days given by hand · marked by Ramesh Sharma');
    await shot(page, `${size.name}-2-reward-marked`);
    expect(planOf(server).d.endsOn).toBe('2026-11-19');
    expect(server.log.filter((c) => c.fn === 'staff_give_reward')).toHaveLength(0);
    expect(server.log.filter((c) => c.fn === 'staff_reward_by_hand').map((c) => [c.args.p_days, c.args.p_undo])).toEqual([[3, false]]);

    // The owner takes the mark back: the plan keeps its days, and the reward waits again.
    let asked = '';
    page.once('dialog', (d) => {
      asked = d.message();
      void d.accept();
    });
    await given.getByRole('button', { name: 'Take back the reward from Asha Verma' }).click();
    await see(page.getByText('The mark is taken back. Only the owner can give this reward now.'));
    expect(asked).toBe('Take the mark back? Asha Verma keeps the days that you gave by hand.');
    // Only the owner gives it now, and the question comes again.
    await see(page.getByRole('group', { name: 'Asha Verma: Reward taken back' }));
    await giveButton(page).click();
    await expect(box.getByTestId('offer-by-hand')).toContainText('3 extra days by hand');
    await page.keyboard.press('Escape');
    expect(planOf(server).d.endsOn).toBe('2026-11-19');
    expect(server.log.filter((c) => c.fn === 'owner_undo_reward')).toHaveLength(0);
  });
}

test('R-1369: days by hand for another reason: No gives the reward as before; with no days by hand nothing is asked', async ({ page }) => {
  test.setTimeout(120_000);
  const server = await gymWithAsha(page);
  await offerReady(page, server);
  threeDaysByHand(server);
  await page.reload();
  await see(giveButton(page), { timeout: 15_000 });
  await giveButton(page).click();
  await page.getByTestId('offer-by-hand-no').click();
  await see(page.getByText('3 days added for Asha Verma. New last day: 22 Nov 2026.'));
  expect(planOf(server).d.endsOn).toBe('2026-11-22');
  expect(server.log.filter((c) => c.fn === 'staff_reward_by_hand')).toHaveLength(0);
});

/** What the join page leaves on the desk's list. */
function joinRequest(server, { id = 'join-asha', name = 'Asha Verma', phone = '+919829011111', paid = false } = {}) {
  server.version += 1;
  const planId = recordOf(server, 'plan', (d) => d.name === 'Monthly').id;
  const at = NOW.getTime();
  const selfJoin = {
    v: 1, name, gender: 'female', planId, planName: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000, joiningFeeP: 0, totalP: 150000,
    startsOn: '2026-10-20', pay: 'desk', paid, phoneChecked: true, lang: 'en', consents: { adultAt: at, healthAt: at, wording: '2026-11-14' }, at,
    ...(paid ? { pay: 'online', payment: { id: 'pay_TEST1369', amountP: 150000, at } } : {}),
  };
  const d = {
    id, gymId: server.gym.gymId, name, phone, interest: 'Joined online: Monthly, starts 20 Oct. Pays at the desk.', followUpOn: TODAY, status: 'open',
    memberId: null, source: null, selfJoin, createdAt: at, updatedAt: at,
  };
  server.records.set(`enquiry:${id}`, { k: 'enquiry', id, x: false, ver: server.version, d });
}

for (const size of SIZES) {
  test(`R-1369 ${size.name}: a join request of a person on the list with a plan says so and closes; nothing is added`, async ({ page }) => {
    test.setTimeout(120_000);
    const server = await gymWithAsha(page);
    joinRequest(server);
    joinRequest(server, { id: 'join-new', name: 'Neha Rao', phone: '+919829022222' });
    await look(page, size);
    await freshToday(page);
    await openRequests(page, 'online-join');
    const line = page.getByTestId('join-on-list');
    await expect(line).toHaveText('Already on your list: Asha Verma. Monthly until 16 Nov 2026.', { timeout: 15_000 });
    // Only her row can be closed; the new person's row is as before.
    const close = page.getByRole('button', { name: 'Close the request of Asha Verma' });
    await expect(page.getByTestId('join-close')).toHaveCount(1);
    await see(page.getByRole('button', { name: 'Decline Neha Rao’s request' }));
    await expectFitsPhone(page, 'with a request of a person on the list');
    await shot(page, `${size.name}-3-join-on-list`);
    // The step to take has the strong colour: to close it, not to add them a second time.
    await expect(page.getByTestId('join-close')).toHaveCSS('background-image', /gradient/);
    await expect(page.getByTestId('join-make-member')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Make Asha Verma a member' })).toHaveCSS('background-image', 'none');
    await expect(page.getByRole('button', { name: 'Make Neha Rao a member' })).toHaveCSS('background-image', /gradient/); // new here

    // "Cancel" at the question changes nothing.
    page.once('dialog', (d) => void d.dismiss());
    await close.click();
    await expect(close).toBeEnabled();
    expect(server.records.get('enquiry:join-asha').d.status).toBe('open');

    const count = () => ['member', 'membership', 'payment'].map((k) => live(server, k).length);
    const before = count();
    let asked = '';
    page.once('dialog', (d) => {
      asked = d.message();
      void d.accept();
    });
    await close.click();
    await expect(line).toHaveCount(0);
    expect(asked).toBe('Is Asha Verma the same person as Asha Verma on your list? Then tap OK. The request closes. No plan and no payment is added.');
    await expect.poll(() => server.records.get('enquiry:join-asha').d.status).toBe('joined');
    expect(server.records.get('enquiry:join-asha').d.memberId).toBe(ashaId(server));
    expect(server.records.get('enquiry:join-new').d.status).toBe('open');
    expect(count()).toEqual(before);
    await see(page.getByRole('button', { name: 'Decline Neha Rao’s request' }));
    await see(page.getByText('The request of Asha Verma is closed.'));
    await shot(page, `${size.name}-4-join-closed`);
    // A wrong tap: Undo brings the request back, as it was.
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(line).toHaveCount(1);
    await expect.poll(() => server.records.get('enquiry:join-asha').d.status).toBe('open');
    expect(server.records.get('enquiry:join-asha').d.memberId).toBeNull();
  });
}

test('R-1369: a request that is paid online has no "Close the request", and a family number names only the same first name', async ({ page }) => {
  test.setTimeout(120_000);
  const server = await gymWithAsha(page);
  joinRequest(server, { paid: true });
  joinRequest(server, { id: 'join-rohan', name: 'Rohan Verma' });
  // Rohan's brother has the same number as Asha, so nobody on the list is surely Rohan.
  server.version += 1;
  const asha = recordOf(server, 'member', (d) => d.fullName === 'Asha Verma');
  server.records.set('member:m-karan', { k: 'member', id: 'm-karan', x: false, ver: server.version, d: { ...asha.d, id: 'm-karan', fullName: 'Karan Verma' } });
  await freshToday(page);
  await openRequests(page, 'online-join');
  await expect(page.getByTestId('join-on-list')).toHaveText('Already on your list: Asha Verma. Monthly until 16 Nov 2026.', { timeout: 15_000 });
  await see(page.getByRole('button', { name: 'Decline Rohan Verma’s request' }));
  await expect(page.getByTestId('join-close')).toHaveCount(0);
  // The paid request keeps its own buttons, as before: let them in, or decline. It has no "Call later".
  await see(page.getByText('₹1,500 paid', { exact: true }));
  await see(page.getByRole('button', { name: 'Make Asha Verma a member' }));
  await see(page.getByRole('button', { name: 'Decline Asha Verma’s request' }));
  await expect(page.getByRole('button', { name: 'Call Asha Verma later' })).toHaveCount(0);
  await see(page.getByRole('button', { name: 'Call Rohan Verma later' }));
  await expectFitsPhone(page, 'with a paid request and a family number');
});

for (const size of SIZES) {
  test(`R-1369 ${size.name}: a pause request whose dates are over says so; one that is not over does not; Approve stays`, async ({ page }) => {
    test.setTimeout(120_000);
    const server = await gymWithAsha(page);
    const ask = (id, from, to) => ({
      id, kind: 'freeze', from, to, planId: null, planName: null, status: 'pending', createdAt: NOW.getTime() - 9 * 86_400_000, decidedAt: null, rosterId: ashaId(server),
      memberName: 'Asha Verma', decidedBy: null, membershipId: null, startsOn: null, endsOn: null,
    });
    const rows = [ask('1a2b3c4d-0000-4000-8000-000000000001', '2026-10-10', '2026-10-16'), ask('2b3c4d5e-0000-4000-8000-000000000002', '2026-10-11', TODAY)];
    const base = server.answer.bind(server);
    server.answer = (fn, args) => (fn === 'owner_plan_requests' ? rows : base(fn, args));
    await look(page, size);
    await freshToday(page);
    await openRequests(page, 'plan-request');
    const over = page.locator(`[data-request-row="${rows[0].id}"]`);
    await see(over, { timeout: 15_000 });
    await expect(over.getByTestId('plan-request-over')).toHaveText('These dates are over. Approve only if they really stayed away: it adds the days to their plan.');
    await see(over.getByRole('button', { name: /^Approve/ }));
    await expect(page.getByTestId('plan-request-over')).toHaveCount(1);
    await expectFitsPhone(page, 'with a pause request that is over');
    await shot(page, `${size.name}-5-pause-over`);
  });
}

for (const size of SIZES) {
  test(`R-1369 ${size.name}: a challenge prize that the owner gave by hand is marked, and the mark can go back`, async ({ page }) => {
    test.setTimeout(120_000);
    await gymWithAsha(page);
    const prize = { state: 'by_hand', reason: 'no_plan', days: 7, newEnd: null };
    const hitter = (memberId, name, value, reward) => ({ memberId, name, phone: null, value, reward });
    const challenge = {
      id: 'c-sept', title: 'September challenge', measure: 'workouts', goal: 12, startsOn: '2026-09-01', endsOn: '2026-09-30', prizeDays: 7, createdByName: 'Ramesh Sharma',
      createdAt: NOW.getTime(), cancelledAt: null, status: 'ended', entrants: 6,
      hitters: [hitter('u-bilal', 'Bilal Khan', 16, prize), hitter('u-asha', 'Asha Verma', 14, { state: 'added', reason: null, days: 7, newEnd: '2026-11-16' })],
    };
    const calls = [];
    const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route(/\/rest\/v1\/rpc\/owner_challenges/, (route) => json(route, { canEdit: true, autoRewards: true, challenges: [challenge] }));
    await page.route(/\/rest\/v1\/rpc\/owner_challenge_prize_by_hand/, (route) => {
      const a = route.request().postDataJSON();
      calls.push([a.p_challenge, a.p_member, a.p_undo]);
      prize.state = a.p_undo ? 'by_hand' : 'added';
      return json(route, prize);
    });
    await look(page, size);
    await page.evaluate(() => {
      window.location.hash = '/challenges';
    });
    await page.reload();
    const mark = page.getByRole('button', { name: 'Mark as given: Bilal Khan' });
    // A past challenge may be folded: its own title opens it.
    await see(page.getByText('September challenge').first(), { timeout: 15_000 });
    if (!(await mark.isVisible())) await page.getByText('September challenge').first().click();
    await see(mark);
    await expect(page.getByTestId('prize-mark-given')).toHaveCount(1);
    await expect(page.getByRole('main')).toContainText('Give by hand: 7 free days. No active membership.');
    await expect(page.getByRole('main')).toContainText('Then come back and tap “Mark as given”.');
    await expectFitsPhone(page, 'with a prize to give by hand');
    await shot(page, `${size.name}-6-prize-by-hand`);

    await mark.click();
    await see(page.getByText('Marked as given.', { exact: true }));
    await expect(page.getByRole('main')).toContainText('7 free days given by hand.');
    await expect(page.getByTestId('prize-mark-given')).toHaveCount(0);
    await shot(page, `${size.name}-7-prize-marked`);

    page.once('dialog', (d) => void d.accept());
    await page.getByRole('button', { name: 'Undo: Bilal Khan' }).click();
    await see(mark);
    expect(calls).toEqual([
      ['c-sept', 'u-bilal', false],
      ['c-sept', 'u-bilal', true],
    ]);
  });
}
