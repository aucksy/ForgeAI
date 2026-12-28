// R-1400 (F646), part 0B: the practice gym, the sample gym that a new owner opens with "Start demo" or "Load demo gym".
//   A: WhatsApp opens with the text only and a call link opens nothing; the own gym after it has its links as before,
//      with no page load between the two.
//   B: a "Put gym online" that stopped half-way, then "Load demo gym": the practice gym is never offered to go online.
//   C: the practice gym opened in another tab while "Put gym online" was on the screen: nothing goes up.
// Pictures go to e2e/.results/uat.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { OWNER, addMember, browserOnlyGym, chooseFile, eraseAndStartFresh, expectFitsPhone, membersFile, open, openApp, openSettings, see, sheet, startDemo, toast } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const HELD_WORDS = 'This is the demo gym, so this does nothing here. It works in your own gym.';
const opened = (page) => page.evaluate(() => window.__opened);

/** Settings -> "Put your gym online": the owner's name and mobile typed in. */
async function fillPutOnline(page) {
  await openSettings(page, 'Sign-in & data');
  const main = page.getByRole('main');
  await main.getByLabel('Your name').fill(OWNER.name);
  await main.getByLabel('Your mobile number').fill(OWNER.phone);
  return main;
}

test('the practice gym opens WhatsApp with the text only, the own gym after it opens the chat', async ({ page }) => {
  // What the page opens by itself is written down here; the step of the practice gym sits on top of it.
  await page.addInitScript(() => {
    window.__opened = [];
    window.open = (u) => {
      window.__opened.push(String(u));
      return null;
    };
  });
  await openApp(page);
  await startDemo(page);
  await page.evaluate(() => {
    window.__sameLoad = true;
  });
  const main = page.getByRole('main');
  await open(page, 'Members');
  await main.locator('a[href^="#/members/"]').first().tap();
  const share = main.getByRole('button', { name: 'Share app link' });
  await see(share);

  // The number of a made-up person opens no call, and the page says so.
  const number = main.locator('a[href^="tel:"]').first();
  await expect(number).toHaveAttribute('href', 'tel:');
  await expect(number).toHaveText(/\d{5}/);
  await number.tap();
  await see(toast(page).filter({ hasText: HELD_WORDS }));
  await expectFitsPhone(page, 'with the message of the practice gym');
  await page.screenshot({ path: `${DIR}/r1400-practice-call.png` });

  await share.tap();
  await expect.poll(async () => (await opened(page)).length).toBe(1);
  expect((await opened(page))[0]).toMatch(/^https:\/\/wa\.me\/\?text=./);
  // A number that is not of this gym's people (the chat with MettleUp in the sign-in form) stays as it is.
  const verify = 'https://wa.me/919000000000?text=Hi';
  await page.evaluate((u) => window.open(u, '_blank'), verify);
  expect((await opened(page)).at(-1)).toBe(verify);

  // The own gym: the chat and the call of the person, in the same page.
  await eraseAndStartFresh(page);
  await addMember(page, { name: 'Kiran Rao', phone: '98290 11111' });
  await expect(main.locator('a[href^="tel:"]').first()).toHaveAttribute('href', 'tel:+919829011111');
  await share.tap();
  await expect.poll(async () => (await opened(page)).length).toBe(3);
  expect((await opened(page)).at(-1)).toMatch(/^https:\/\/wa\.me\/919829011111\?text=./);
  await expect(page.locator('head meta[name="format-detection"]')).toHaveCount(0);
  await expect(toast(page).filter({ hasText: HELD_WORDS })).toHaveCount(0);
  expect(await page.evaluate(() => window.__sameLoad), 'no page load on the way').toBe(true);
});

test('the practice gym stays in this browser', async ({ page }, testInfo) => {
  const server = await browserOnlyGym(page);
  // 420 members: more than one copy step (400 records a step), so the copy can stop in the middle.
  await chooseFile(page, await membersFile(testInfo, 'members-420.csv', 420));
  await page.getByRole('button', { name: 'Add 420 members' }).tap();
  await see(page.getByText('420 added, 0 skipped'));
  const main = await fillPutOnline(page);
  server.dropAfterCalls('crm_push', 1);
  await main.getByRole('button', { name: 'Put gym online' }).tap();
  await expect(main.getByRole('alert').filter({ hasText: 'internet' })).toHaveText(
    'Can’t reach the internet. Check the connection and try again. Nothing in this browser was lost. Tap the button again to continue.',
    { timeout: 15_000 },
  );
  server.reconnect();
  const up = server.rows('member').length;
  expect(up).toBeGreaterThan(0);
  expect(up).toBeLessThan(420);

  // The practice gym over it: no way to put it online, and nothing more goes up.
  await page.getByRole('button', { name: 'Load demo gym' }).tap();
  await sheet(page, 'Load the demo gym?').getByRole('button', { name: 'Load demo gym' }).tap();
  await see(main.getByRole('heading', { name: 'This is the demo gym', exact: true }));
  await expect(page.getByRole('button', { name: /^(Finish going online|Put gym online)$/ })).toHaveCount(0);
  await expectFitsPhone(page, 'on Settings of the practice gym after a stop');
  await main.getByRole('heading', { name: 'This is the demo gym', exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${DIR}/r1400-practice-stays.png` });
  expect(server.rows('member')).toHaveLength(up);

  // The own gym again: the same move can be finished.
  await eraseAndStartFresh(page);
  await see(main.getByRole('button', { name: 'Finish going online' }));
});

test('the practice gym opened in another tab: "Put gym online" sends nothing', async ({ page }) => {
  const server = await browserOnlyGym(page);
  const main = await fillPutOnline(page);
  // Another tab loaded the practice gym: this browser's saved gym is that one now, and this page still shows its own.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('forgeai-crm-v1'));
    saved.snapshot.gym.gymId = 'gym_demo';
    localStorage.setItem('forgeai-crm-v1', JSON.stringify(saved));
  });
  await main.getByRole('button', { name: 'Put gym online' }).tap();
  const said = main.getByRole('alert').filter({ hasText: 'demo gym' });
  await expect(said).toHaveText(
    'This is the demo gym. Its members are made up, so they can’t be put online. First tap “Erase and start fresh” at the bottom of this page.',
  );
  await said.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${DIR}/r1400-practice-other-tab.png` });
  expect(server.calls.filter((c) => ['gym_create_online', 'owner_go_online', 'crm_push'].includes(c))).toEqual([]);
});
