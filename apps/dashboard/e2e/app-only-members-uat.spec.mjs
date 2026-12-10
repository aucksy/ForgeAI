// R-779 (owner, 1 Dec 2026): UAT of the Members list for people who joined the gym in the MettleUp app but are not on
// the owner's list. Every step taps the real screen, on a phone (390 x 844) and on a computer (1280 x 900). Pictures go
// to e2e/.results/uat (CI uploads them as "dashboard-uat-pictures"). The server is the pretend one (support.mjs).
//
// The gym has 2 members on its list: Asha (has the app) and Ravi (no app). 2 more people joined in the app only:
// Neha (number confirmed) and Vikram (number not confirmed).
//  1. All members: Neha and Vikram at the top, tagged "Only in the app"; the member count stays 2 (never 4).
//  2. The App line: Asha "In the app · seen ...", Ravi "Not in the app".
//  3. Tap Neha: the add form opens with her name filled in.
//  4. Tap Vikram (number not confirmed): R-916: the add form with his name; the desk types his number.
//  5. A computer: the "App" column heading is in the table.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import {
  addMember,
  open,
  openApp,
  startOnlineGym,
  see,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage: true });
}

const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);

const APP_PEOPLE = [
  { member_id: 'app-asha', name: 'Asha Verma', phone: '+919829011111', joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 },
  { member_id: 'app-neha', name: 'Neha Sharma', phone: '+919829033333', joined_at: '2026-10-15T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 },
  { member_id: 'app-vikram', name: 'Vikram Rao', phone: null, joined_at: '2026-10-14T10:00:00Z', last_seen: '2026-10-16T09:00:00Z', orders: 0, spent_p: 0 },
];

async function gymWithAppPeople(page) {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await addMember(page, { name: 'Ravi Kumar', phone: '98290 22222' });
  server.appMembers = APP_PEOPLE;
  return server;
}

test('R-779 on a phone: app-only people at the top, the App line, tap to add, number not confirmed', async ({ page }) => {
  test.setTimeout(120_000);
  await gymWithAppPeople(page);
  await go(page, '/');
  await open(page, 'Members');
  const main = page.getByRole('main');

  // 1. Neha and Vikram show, tagged; they are never counted as members.
  const neha = main.getByRole('button', { name: /^Neha Sharma: Not on your list yet\. Tap to add them\./ });
  const vikram = main.getByRole('button', { name: /^Vikram Rao: / });
  await expect(neha).toBeVisible();
  await expect(vikram).toBeVisible();
  await expect(main.getByText('Only in the app', { exact: true }).first()).toBeVisible();
  await expect(main.getByText('Number not confirmed', { exact: true }).first()).toBeVisible();
  await expect(main.getByText(/\b4 members\b/)).toHaveCount(0);
  // G5: the "All" chip counts everyone it lists (2 members + 2 app-only), never "All 2" over four rows.
  const chips = main.getByRole('group', { name: 'Filter members' });
  await expect(chips.getByRole('button', { name: /^All\s*4$/ })).toBeVisible();
  // Newest joiner first: Neha (15 Oct) above Vikram (14 Oct).
  const [ny, vy] = [(await neha.boundingBox()).y, (await vikram.boundingBox()).y];
  expect(ny).toBeLessThan(vy);

  // 2. The App line under each list member.
  await expect(main.getByText(/^In the app · seen /).first()).toBeVisible();
  await expect(main.getByText('Not in the app', { exact: true }).first()).toBeVisible();
  await shot(page, 'r779-phone-members-all');

  // 3. Tap Neha: the add form (R-978 redesign: Number first, then Name), her name already filled in.
  await neha.tap();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('/members/new');
  const box = page.getByLabel('Mobile number', { exact: true });
  await see(box);
  if ((await box.inputValue()) === '') await box.fill('90000 99171');
  await page.getByTestId('r978-next').tap();
  await expect
    .poll(() => page.evaluate(() => [...document.querySelectorAll('input')].some((i) => i.value === 'Neha Sharma')))
    .toBe(true);
  await shot(page, 'r779-phone-add-form-filled');

  // 4. R-916 (was: a loop to the Joined in the app tab): Vikram's number is not confirmed, so the add form opens with
  //    his name and an EMPTY number; the desk types the number he gives them.
  await go(page, '/members');
  await expect(vikram).toBeVisible();
  await vikram.tap();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('/members/new');
  await expect(page.getByLabel('Mobile number', { exact: true })).toHaveValue('');
  await expect(page.getByText(/^Vikram Rao joined in the MettleUp app but has not confirmed their mobile number\./)).toHaveCount(1);
  await page.getByLabel('Mobile number', { exact: true }).fill('90000 99172');
  await page.getByTestId('r978-next').tap();
  await expect
    .poll(() => page.evaluate(() => [...document.querySelectorAll('input')].some((i) => i.value === 'Vikram Rao')))
    .toBe(true);
  await shot(page, 'r779-phone-vikram-add-form');
});

test.describe('on a computer', () => {
  // hasTouch stays on: the shared gym set-up in support.mjs taps. The screen is still computer-sized (no phone layout).
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: true });

  test('R-779 on a computer: the App column and the app-only rows', async ({ page }) => {
    test.setTimeout(120_000);
    await gymWithAppPeople(page);
    await go(page, '/members');
    const main = page.getByRole('main');
    await expect(main.getByRole('columnheader', { name: 'App', exact: true })).toBeVisible();
    await expect(main.getByRole('button', { name: /^Neha Sharma: / })).toBeVisible();
    await expect(main.getByText(/^In the app · seen /).first()).toBeVisible();
    await expect(main.getByText('Not in the app', { exact: true }).first()).toBeVisible();
    await expect(main.getByText(/\b4 members\b/)).toHaveCount(0);
    await shot(page, 'r779-computer-members-all');
  });
});
