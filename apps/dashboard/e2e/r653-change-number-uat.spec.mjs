// R-653 (A-02 part 2, supabase 0122): "Change number" on Staff & sign-in. A desk person's number changes at once
// (they are signed out); the owner's own new number waits until he confirms it with "Forgot your PIN?", and he can
// cancel it. Another owner's row has no button. Fake numbers only.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { expectFitsPhone, open, openApp, sheet, startOnlineGym, toast } from './support.mjs';

// The kept UAT pictures (ci.yml uploads e2e/.results/uat as dashboard-uat-pictures).
const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const SURESH = '9829011111';
const PRIYA = '9829022222';
const PARTNER = '9829055555';

test('R-653 Change number: a desk number changes now; my own new number waits and can be cancelled', async ({ page }) => {
  // "Forgot your PIN?" by WhatsApp is on (the own row needs it to confirm the new number). Off while the gym is made
  // ("Set up a new gym" would ask for the WhatsApp check first).
  const wa = { on: false };
  await page.route('**/api/phone-code/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(wa.on ? { available: true, mode: 'inbound' } : { available: false }) }),
  );
  const server = await openApp(page);
  server.pinServer = true;
  await startOnlineGym(page);
  wa.on = true;
  server.addPerson({ name: 'Suresh', phone: SURESH, role: 'staff', code: null });
  server.addPerson({ name: 'Priya', phone: PRIYA, role: 'staff', code: null });
  server.addPerson({ name: 'Partner', phone: PARTNER, role: 'owner', code: null });
  await open(page, 'Staff & sign-in');
  await expect(page.getByText('Suresh', { exact: true })).toBeVisible();

  // Me, Suresh, Priya, Partner (the fake server's order): no button on the other owner's row.
  const buttons = page.getByRole('button', { name: 'Change number', exact: true });
  await expect(buttons).toHaveCount(3);

  // A desk row: the panel names who already has a number, and refuses the same number.
  await buttons.nth(1).tap();
  const box = sheet(page, 'Change Suresh’s number');
  await expect(box).toBeVisible();
  await expect(box.getByText('When you save, Suresh is signed out on every phone and computer')).toBeVisible();
  await box.getByLabel('New mobile number').fill(PRIYA);
  await box.getByRole('button', { name: 'Next', exact: true }).tap();
  await expect(box.getByText('Priya already uses this number.')).toBeVisible();
  await box.getByLabel('New mobile number').fill(SURESH);
  await box.getByRole('button', { name: 'Next', exact: true }).tap();
  await expect(box.getByText('This is already Suresh’s number.')).toBeVisible();
  expect(server.phoneChanges).toEqual([]);

  // The confirm step repeats the number; Back keeps the box; "Yes, save it" changes it.
  await box.getByLabel('New mobile number').fill('9829033333');
  await box.getByRole('button', { name: 'Next', exact: true }).tap();
  const sure = sheet(page, 'Is this Suresh’s new number?');
  await expect(sure.getByText('+91 98290 33333')).toBeVisible();
  await expect(sure.getByText('When you save, Suresh is signed out on every phone and computer.')).toBeVisible();
  await expectFitsPhone(page, 'on Is this Suresh’s new number?');
  await page.screenshot({ path: `${DIR}/r653-change-number-confirm.png`, fullPage: true });
  await sure.getByRole('button', { name: 'Back', exact: true }).tap();
  await expect(sheet(page, 'Change Suresh’s number').getByLabel('New mobile number')).toBeVisible();
  await sheet(page, 'Change Suresh’s number').getByRole('button', { name: 'Next', exact: true }).tap();
  await sheet(page, 'Is this Suresh’s new number?').getByRole('button', { name: 'Yes, save it', exact: true }).tap();
  await expect(toast(page)).toContainText('Suresh’s number is changed. Suresh is now signed out. Tap “Make sign-in code” to let them in again.');
  await expect(page.getByText(/\+91 98290 33333/)).toBeVisible();
  expect(server.phoneChanges).toEqual([{ staffId: `s-staff-${SURESH}`, phone: '9829033333' }]);

  // My own row: the new number waits, the row says so, and I can cancel it.
  await buttons.nth(0).tap();
  const mine = sheet(page, 'Change your number');
  await expect(mine.getByText('Keep using your current number until you confirm the new one.')).toBeVisible();
  await expect(mine).toContainText('To confirm it, sign out on this same phone or computer, tap “Forgot your PIN?”');
  await mine.getByLabel('New mobile number').fill('9829044444');
  await mine.getByRole('button', { name: 'Next', exact: true }).tap();
  const mineSure = sheet(page, 'Is this your new number?');
  await expect(mineSure.getByText('Saving does not switch it yet. Your current number keeps working until you verify the new one on WhatsApp.')).toBeVisible();
  await mineSure.getByRole('button', { name: 'Yes, save it', exact: true }).tap();
  // The toast names the same day as the row's line.
  await expect(toast(page)).toContainText(/Saved, but not active yet\. To make it active, sign out on this same phone or computer, tap “Forgot your PIN\?” on the sign-in page and type the new number by \d{1,2} [A-Z][a-z]{2}\./);
  const day = (await toast(page).textContent()).match(/by (\d{1,2} [A-Z][a-z]{2})\./)[1];
  await expect(page.getByText('Your new number +91 98290 44444 is not active yet.')).toBeVisible();
  await expect(page.getByText(`sign out on this same phone or computer, tap “Forgot your PIN?” on the sign-in page and type the new number by ${day}. Until then`, { exact: false })).toBeVisible();
  // While it waits, my row offers only "Cancel new number" (Suresh and Priya keep theirs).
  await expect(buttons).toHaveCount(2);
  await expectFitsPhone(page, 'on Staff & sign-in with a waiting number');
  await page.screenshot({ path: `${DIR}/r653-change-number-waiting.png`, fullPage: true });
  await page.getByRole('button', { name: 'Cancel new number', exact: true }).tap();
  await expect(toast(page)).toContainText('The new number is cancelled. You keep your current number.');
  await expect(page.getByText('Your new number +91 98290 44444 is not active yet.')).toHaveCount(0);
  await expect(buttons).toHaveCount(3);
});

test('R-653 Change number: my own row has no button while "Forgot your PIN?" by WhatsApp is off', async ({ page }) => {
  const server = await openApp(page);
  server.pinServer = true;
  await startOnlineGym(page);
  server.addPerson({ name: 'Suresh', phone: SURESH, role: 'staff', code: null });
  await open(page, 'Staff & sign-in');
  await expect(page.getByText('Suresh', { exact: true })).toBeVisible();
  // Only Suresh's row: my new number could never be confirmed here.
  await expect(page.getByRole('button', { name: 'Change number', exact: true })).toHaveCount(1);
});
