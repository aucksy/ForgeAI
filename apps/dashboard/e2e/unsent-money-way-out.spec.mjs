// R-1363 (openspec unsent-money-has-a-way-out): money that waits on one device has a way to the records. Every tap is on
// the real screen, against the fake gym server (support.mjs; branches: branchNet.mjs):
//  1. The desk person takes Rs 2,000 with no internet, and the owner removes them. Their device says that 1 payment is
//     still there (no name, no sum), also after a reload. The next desk person signs in there and can sign out again,
//     and the payment stays. Then the owner signs in there, it is saved one time, and after a
//     sign-out the line is gone. Before that, the boxes "Remove" and "Sign out everywhere" say the new line.
//  2. A refused payment: "Open their page", for the owner and for the front desk. First the plan ran out: "Pay now".
//  3. Two branches, one of them paused: the bar says why, the branch switch and the sign-out work; the other branch
//     names the money that waits, and one tap opens the branch, where it is saved one time.
// Pictures go to e2e/.results/uat/r1363-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { BranchNetwork } from './branchNet.mjs';
import {
  DESK,
  NOW,
  OWNER,
  Refusal,
  SIGN_IN_CODE,
  addDeskPerson,
  addMember,
  addPlan,
  expectFitsPhone,
  fixClock,
  open,
  openApp,
  personCard,
  secondPhone,
  see,
  sell,
  sheet,
  signIn,
  startOnlineGym,
  themeByEvents,
  typeSignIn,
  wait,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const PHONE = { width: 360, height: 800 };
const COMPUTER = { width: 1280, height: 900 };
const LEFT =
  '1 payment taken on this device is not in the gym’s records yet. Ask the gym owner to sign in here once, with internet, and to sign out again after it is sent.';
const KIRAN = { name: 'Kiran Rao', phone: '98290 77777' };
const REMOVED = 'You no longer have access to this gym. Talk to the gym owner.';
const ASK_FIRST = `Did ${DESK.name} take payments or add members without internet? Then first ask ${DESK.name} to open this panel with internet. When the top of the page on their device says “All sent”, or says nothing, you can go on. What is not sent stays on that device, and your records do not show it.`;

/** One picture at phone and one at computer width; the page is back at phone width after it. */
async function shots(page, name) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await expectFitsPhone(page, name);
  await page.screenshot({ path: `${DIR}/r1363-phone-${name}.png`, animations: 'disabled' });
  await page.setViewportSize(COMPUTER);
  await page.screenshot({ path: `${DIR}/r1363-computer-${name}.png`, animations: 'disabled' });
  await page.setViewportSize(PHONE);
}

/** Another page of the panel, with no reload. */
async function go(page, path) {
  await page.evaluate((p) => {
    window.location.hash = p;
  }, path);
}

const offlineBar = (page) => page.getByRole('status').filter({ hasText: 'Offline: ' });
const leftLine = (page) => page.getByTestId('left-here-line');
const blockedLine = (page) => page.getByTestId('blocked-line');
const hasSeries = (server, no) => expect.poll(() => server.records.has(`enquiry:deskseries-${no}`), { timeout: 20_000 }).toBe(true);
const paid = (server, amountP) => server.rows('payment').filter((p) => p.amountP === amountP && !p.voided);

async function collect(page, rupees) {
  await page.getByRole('button', { name: 'Collect payment' }).tap();
  const s = sheet(page, 'Collect payment');
  await s.getByLabel('Amount received').fill(rupees);
  await s.getByRole('button', { name: 'Save payment' }).tap();
  await expect(s).toBeHidden({ timeout: 15_000 });
}

/** An online gym with one plan and Asha, who owes Rs 4,000, and Sunita at the desk. Ends on "Staff & sign-in". */
async function gym(page) {
  await page.setViewportSize(PHONE);
  const server = await openApp(page);
  server.pinServer = true; // the owner's own PIN is kept; off again, so no desk person is asked to set one
  await startOnlineGym(page);
  server.pinServer = false;
  await addPlan(page, { name: 'Monthly', price: '5000', months: '1' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11001' });
  await sell(page, { received: '1000' });
  await hasSeries(server, 1);
  await addDeskPerson(page);
  return { server, asha: server.rows('member').find((m) => m.fullName === 'Asha Verma').id };
}

/** Sunita signs in on her own phone and stands on Asha's page; that phone has its receipt series. */
async function deskAt(browser, server, asha) {
  const desk = await secondPhone(browser, server);
  await desk.setViewportSize(PHONE);
  await signIn(desk, DESK.phone, SIGN_IN_CODE);
  await themeByEvents(desk, 'dark');
  await go(desk, `/members/${asha}`);
  await desk.getByRole('button', { name: 'Collect payment' }).tap();
  const s = sheet(desk, 'Collect payment');
  await expect(s).toContainText('due in total');
  await hasSeries(server, 2);
  await s.getByRole('button', { name: 'Cancel' }).tap();
  return desk;
}

test('R-1363 the phone of a removed person says that a payment is still there, and the owner brings it in', async ({ page, browser }) => {
  test.setTimeout(240_000);
  const { server, asha } = await gym(page);
  const desk = await deskAt(browser, server, asha);

  // Both boxes ask first; the owner's own other devices do not.
  await themeByEvents(page, 'dark');
  await go(page, '/');
  await open(page, 'Settings');
  await addDeskPerson(page, KIRAN);
  await expect(personCard(page, DESK.name)).toContainText('Signed in on 1 device', { timeout: 15_000 });
  await personCard(page, DESK.name).getByRole('button', { name: 'Sign out everywhere' }).tap();
  const out = sheet(page, `Sign ${DESK.name} out everywhere?`);
  await expect(out).toContainText(ASK_FIRST);
  await out.getByRole('button', { name: 'Cancel' }).tap();
  // Kiran never signed in, so there is no device to ask about: the usual words only.
  await personCard(page, KIRAN.name).getByRole('button', { name: 'Remove' }).tap();
  const never = sheet(page, `Remove ${KIRAN.name}?`);
  await see(never.getByRole('button', { name: 'Remove' }));
  await expect(never).not.toContainText('without internet');
  await never.getByRole('button', { name: 'Cancel' }).tap();
  await personCard(page, DESK.name).getByRole('button', { name: 'Remove' }).tap();
  const remove = sheet(page, `Remove ${DESK.name}?`);
  await expect(remove).toContainText(ASK_FIRST);
  await shots(page, 'remove-box');

  // No internet at the desk: Rs 2,000 in cash.
  server.disconnect();
  await wait(desk, 16_000);
  await expect(offlineBar(desk)).toBeVisible({ timeout: 15_000 }); // in-view
  await collect(desk, '2000');
  await see(desk.getByText('Waiting to send').first());

  // The owner removes her while her phone is offline.
  const owner = [...server.sessions].find(([, id]) => server.personById(id)?.role === 'owner')[0];
  const sunita = [...server.people.values()].find((p) => p.name === DESK.name);
  server.answer('owner_remove_person', { p_key: owner, p_staff: sunita.staffId });
  server.reconnect();
  await wait(desk, 16_000);
  await expect(desk.getByRole('status').filter({ hasText: REMOVED })).toBeVisible({ timeout: 15_000 }); // in-view
  await expect(leftLine(desk)).toHaveText(LEFT);
  const words = await desk.locator('body').innerText();
  expect(words).not.toContain('2,000');
  expect(words).not.toContain('Asha');
  expect(paid(server, 200_000)).toEqual([]);
  await shots(desk, 'removed-phone');

  // Still there when the page is opened again.
  await desk.reload();
  await expect(leftLine(desk)).toHaveText(LEFT, { timeout: 15_000 });

  // The next desk person cannot send it (only the taker or an owner can), and is not held here by it.
  await typeSignIn(desk, KIRAN.phone, SIGN_IN_CODE);
  await expect(desk.getByRole('status').filter({ hasText: DESK.name })).toBeVisible({ timeout: 15_000 }); // in-view
  await go(desk, '/settings/people');
  await desk.getByRole('button', { name: 'Sign out of this device' }).tap();
  const leave = sheet(desk, 'Sign out of this device?');
  await expect(leave).toContainText(
    '1 thing saved on this device cannot be sent now. The top of the page says why. If you sign out, everything stays on this device. The owner must sign in here again.',
  );
  await shots(desk, 'colleague-sign-out');
  await leave.getByRole('button', { name: 'Sign out' }).tap();
  await expect(leftLine(desk)).toHaveText(LEFT, { timeout: 15_000 });
  expect(paid(server, 200_000)).toEqual([]);

  // The owner signs in there: saved one time, with her name on it. After the sign-out the line is gone.
  server.pinServer = true;
  await typeSignIn(desk, OWNER.phone, OWNER.pin);
  await expect.poll(() => paid(server, 200_000).length, { timeout: 20_000 }).toBe(1);
  expect(paid(server, 200_000)[0].collectedByName).toBe(DESK.name);
  await go(desk, '/settings/people');
  await desk.getByRole('button', { name: 'Sign out of this device' }).tap();
  await sheet(desk, 'Sign out of this device?').getByRole('button', { name: 'Sign out' }).tap();
  await see(desk.getByRole('button', { name: 'Sign in' }), { timeout: 15_000 });
  await expect(leftLine(desk)).toHaveCount(0);
  expect(paid(server, 200_000)).toHaveLength(1);
});

for (const role of ['owner', 'front desk']) {
  test(`R-1363 ${role}: the bar says why a payment waits, and a refused one opens the member's page`, async ({ page, browser }) => {
    test.setTimeout(240_000);
    const { server, asha } = await gym(page);
    let why = null;
    const base = server.answer.bind(server);
    server.answer = (fn, args) => {
      if (fn === 'crm_push' && why && args.p_records.some((r) => r.k === 'payment')) throw new Refusal(why);
      return base(fn, args);
    };
    let at = page;
    if (role === 'owner') {
      await themeByEvents(page, 'dark');
      await go(page, `/members/${asha}`);
    } else at = await deskAt(browser, server, asha);
    server.disconnect();
    await wait(at, 16_000);
    await expect(offlineBar(at)).toBeVisible({ timeout: 15_000 }); // in-view
    await collect(at, '2000');

    // The gym's plan ran out (this switch is off today): words, and "Pay now" for the owner only.
    why = 'PLAN_READ_ONLY';
    server.reconnect();
    await wait(at, 16_000);
    const pay = blockedLine(at).getByRole('link', { name: 'Pay now' });
    if (role === 'owner') {
      await expect(blockedLine(at)).toContainText('1 thing saved on this device waits: your MettleUp plan has run out. Everything is sent by itself after you pay.', { timeout: 15_000 });
      await expect(pay).toHaveAttribute('href', '#/settings/mettleup');
    } else {
      await expect(blockedLine(at)).toHaveText('1 thing saved on this device waits: the gym’s MettleUp plan has run out. Everything is sent by itself after the owner pays.', { timeout: 15_000 });
      await expect(pay).toHaveCount(0);
    }
    await expect(at.getByText('Internet is back.')).toHaveCount(0);

    // Now the server refuses the payment itself.
    why = 'TOO_OLD';
    await go(at, '/');
    await wait(at, 16_000);
    const bar = at.getByRole('status').filter({ hasText: 'Not sent:' });
    const openPage = bar.getByTestId('held-open-member');
    await see(openPage, { timeout: 15_000 });
    await expect(blockedLine(at)).toHaveCount(0);
    await expect(bar.getByRole('button', { name: 'Remove from this device' })).toHaveCount(role === 'owner' ? 1 : 0);
    await expect(bar.getByRole('button', { name: 'Save as cancelled receipt' })).toHaveCount(role === 'owner' ? 1 : 0);
    await expect(bar).toContainText(role === 'owner' ? 'Tap “Try sending again” to send it.' : 'Ask the owner to sign in here to send it.');
    await shots(at, `refused-${role.replace(' ', '-')}`);
    await openPage.tap();
    await expect(at).toHaveURL(new RegExp(`#/members/${asha}$`));
    await see(at.getByTestId('held-money-line').first(), { timeout: 15_000 });
    expect(paid(server, 200_000)).toEqual([]);
  });
}

test('R-1363 a paused branch: the bar says why, the owner can leave, and the other branch names the money that waits', async ({ page }) => {
  test.setTimeout(240_000);
  const VAISHALI = 'Shakti Gym, Vaishali';
  await page.setViewportSize(PHONE);
  const net = new BranchNetwork();
  await net.attach(page.context());
  await fixClock(page, NOW);
  await page.goto('./');
  await see(page.getByRole('button', { name: 'Start demo' }), { timeout: 15_000 });
  net.first.pinServer = true; // the owner signs in again with the PIN
  await startOnlineGym(page, { gym: 'Shakti Gym' });
  await themeByEvents(page, 'dark');
  await addPlan(page, { name: 'Monthly', price: '1500' });
  await open(page, 'Settings');
  await page.getByRole('button', { name: 'Add a branch' }).tap();
  const add = sheet(page, 'Add a branch');
  await add.getByLabel('Branch name').fill(VAISHALI);
  await add.getByRole('button', { name: 'Add branch' }).tap();
  await expect(add).toBeHidden({ timeout: 15_000 });
  await page.getByRole('button', { name: `Open ${VAISHALI}` }).tap();
  const pick = page.getByRole('banner').getByRole('combobox', { name: 'Branch' });
  await expect(pick).toHaveValue('g-branch-2', { timeout: 15_000 });
  const [first, second] = net.servers;
  await addMember(page, { name: 'Chand Rao', phone: '98290 22222' });
  await sell(page, { received: '500' });
  await hasSeries(second, 1);

  // No internet: Rs 700 in cash. Then the internet is back, and MettleUp has paused this branch.
  const cut = (route) => route.abort();
  await page.route(/\/rest\/v1\/rpc\//, cut);
  await wait(page, 16_000);
  await expect(offlineBar(page)).toBeVisible({ timeout: 15_000 }); // in-view
  await collect(page, '700');
  await expect(pick).toBeDisabled();
  second.hqStatus = 'suspended';
  await page.unroute(/\/rest\/v1\/rpc\//, cut);
  await wait(page, 16_000);
  await expect(blockedLine(page)).toHaveText('1 thing saved on this device waits: MettleUp has paused this gym. Everything is sent by itself when the gym is switched on again.', { timeout: 15_000 });
  await shots(page, 'paused-bar');

  // The other branch opens, and names the money. One tap goes back to the paused branch.
  await pick.selectOption({ label: 'Shakti Gym' });
  await expect(pick).toHaveValue('g-online', { timeout: 15_000 });
  const other = page.getByTestId('other-branch-line');
  await expect(other).toContainText(`1 payment taken on this device for ${VAISHALI} is not in its records yet. Open that branch here with internet to send it.`, { timeout: 15_000 });
  await shots(page, 'other-branch');
  await page.getByTestId('other-branch-open').tap();
  await expect(pick).toHaveValue('g-branch-2', { timeout: 15_000 });
  await expect(blockedLine(page)).toBeVisible({ timeout: 20_000 }); // in-view

  // "Sign out of this device?" tells the truth, and the owner can go. The sign-in page then names the payment.
  await go(page, '/settings/people');
  await page.getByRole('button', { name: 'Sign out of this device' }).tap();
  const out = sheet(page, 'Sign out of this device?');
  await expect(out).toContainText(
    '1 thing saved on this device cannot be sent now, because MettleUp has paused this gym. If you sign out, everything stays on this device. After the gym is switched on, sign in here again, or ask the owner to sign in here.',
  );
  await shots(page, 'paused-sign-out');
  await out.getByRole('button', { name: 'Sign out' }).tap();
  await expect(leftLine(page)).toHaveText(LEFT, { timeout: 15_000 });
  expect(paid(second, 70_000)).toEqual([]);

  // The branch is switched on again, and the owner signs in: the first gym opens, names the money, and leads there.
  second.hqStatus = 'active';
  await typeSignIn(page, OWNER.phone, OWNER.pin);
  await expect(pick).toHaveValue('g-online', { timeout: 20_000 });
  await page.getByTestId('other-branch-open').tap();
  await expect(pick).toHaveValue('g-branch-2', { timeout: 15_000 });
  await expect.poll(() => paid(second, 70_000).length, { timeout: 20_000 }).toBe(1);
  await expect(other).toHaveCount(0);
  await expect(blockedLine(page)).toHaveCount(0);
  expect(paid(first, 70_000)).toEqual([]);
});
