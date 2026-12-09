// Launch I5 (21 Oct 2026): a new gym's "Get started" list. R-526 (14 Nov 2026): on its own page, Set up your gym (More
// on a phone), with a ring on More while steps are left; Today no longer shows it.
import { expect, test } from '@playwright/test';

import { addPlan, bottomBar, freshGym, open } from './support.mjs';

const doneLine = (page, done) => page.getByRole('main').getByText(new RegExp(`^${done} of \\d+ done$`));

test('J32 Set up your gym: ticks itself, takes a hand tick, moves down the menu and back', async ({ page }) => {
  await freshGym(page);
  await open(page, 'Today');
  // Today keeps today's numbers and to-dos only.
  await expect(page.getByRole('main').getByText(/^\d+ of \d+ done$/)).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('button', { name: 'Add your plans. Open' })).toHaveCount(0);
  // The ring on More says steps are left.
  await expect(bottomBar(page).getByRole('link', { name: /^More/ }).locator('[data-setup-mark]')).toBeVisible();

  await open(page, 'Set up your gym');
  await expect(page.getByRole('heading', { name: 'Set up your gym', level: 1 })).toBeVisible();
  await expect(page.getByText('Finish these steps and your gym is ready for members.')).toBeVisible();
  await expect(doneLine(page, 0)).toBeVisible();
  await addPlan(page, { name: 'Monthly', price: '1500' });
  await open(page, 'Set up your gym');
  await expect(doneLine(page, 1)).toBeVisible();
  // R-523: the staff step is "Add your staff and trainers".
  await page.getByRole('button', { name: 'Mark “Add your staff and trainers” as done' }).tap();
  await expect(doneLine(page, 2)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add your plans (done). Open' })).toBeVisible();
  await page.getByRole('button', { name: 'Bring in your members. Open' }).tap();
  // UAT 1 Nov 2026: Members (Add member and Import side by side), not the import screen alone.
  await expect(page).toHaveURL(/#\/members$/);
  // "Back to the list" goes to Set up your gym, not Today.
  await page.getByRole('navigation', { name: 'Set up your gym' }).getByRole('button', { name: 'Back to the list' }).tap();
  await expect(page).toHaveURL(/#\/setup$/);

  // The old "Hide this list": the page stays and the row moves down to Your gym. R-561 (owner, 15 Nov 2026): the
  // ring and "3/7" stay on it there ("that progress tracker ... goes away. That should not happen").
  await page.getByRole('button', { name: 'Move this page to the bottom of the menu' }).tap();
  await expect(bottomBar(page).locator('[data-setup-mark]')).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Set up your gym', level: 1 })).toBeVisible();
  await expect(bottomBar(page).locator('[data-setup-mark]')).toHaveCount(1);
  await open(page, 'More');
  const yourGym = page.getByRole('main').getByRole('region', { name: 'Your gym' });
  await expect(yourGym.getByRole('link', { name: /^Set up your gym/ })).toBeVisible();
  await yourGym.getByRole('link', { name: /^Set up your gym/ }).tap();
  await page.getByRole('button', { name: 'Show this page at the top of the menu again' }).tap();
  await expect(bottomBar(page).locator('[data-setup-mark]')).toHaveCount(1);

  // An old "get-started" address lands on the page.
  await page.goto('./#/get-started');
  await expect(page).toHaveURL(/#\/setup$/);
  await expect(page.getByRole('heading', { name: 'Set up your gym', level: 1 })).toBeVisible();
});

// R-950 (owner's yes, 9 Dec 2026): "Add your gym’s phone number", after the logo and before staff, on its own screen
// (/setup/phone): the phone box says when the member app cannot dial a number, the WhatsApp switch warns on a
// landline, and Save ticks the step once the number can be dialled. The same number shows in Settings -> Gym details.
test('J33 Set up your gym: the phone step saves the number and the WhatsApp switch, and ticks itself', async ({ page }) => {
  await freshGym(page);
  await open(page, 'Set up your gym');
  await expect(doneLine(page, 0)).toBeVisible();
  await page.getByRole('button', { name: 'Add your gym’s phone number. Open' }).tap();
  await expect(page).toHaveURL(/#\/setup\/phone$/);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Add your gym’s phone number', level: 1 })).toBeVisible();
  await expect(main.getByText('People who are not on your member list use it to reach you.')).toBeVisible();
  // The next step after it is staff (the board's order).
  await expect(page.getByRole('navigation', { name: 'Set up your gym' }).getByRole('button', { name: /^Next step: Add your staff and trainers/ })).toBeVisible();

  // Save with nothing typed says what to do.
  await main.getByRole('button', { name: 'Save', exact: true }).tap();
  await expect(page.getByText('Type your gym’s phone number before you tap “Save”.')).toBeVisible();

  // A number the app cannot dial is said on the box.
  const phone = main.getByLabel('Phone', { exact: true });
  await phone.fill('0141 1234');
  await expect(main.getByText(/^The MettleUp app cannot dial this number\./)).toBeVisible();

  // A landline with the switch on: WhatsApp needs a mobile.
  await phone.fill('022 2345 6789');
  await expect(main.getByText(/^The MettleUp app cannot dial this number\./)).toHaveCount(0);
  const wa = main.getByRole('checkbox', { name: 'This number is on WhatsApp (recommended)' });
  await expect(wa).not.toBeChecked();
  await wa.check();
  await expect(main.getByTestId('desk-phone-landline')).toHaveText(
    'WhatsApp only works with a mobile number. Because this is a landline, people get a Call button in the MettleUp app instead of WhatsApp.',
  );

  // A mobile: no warning; Save ticks the step.
  await phone.fill('98290 11111');
  await expect(main.getByTestId('desk-phone-landline')).toHaveCount(0);
  await main.getByRole('button', { name: 'Save', exact: true }).tap();
  await expect(page.getByText('Saved.')).toBeVisible();
  await page.getByRole('navigation', { name: 'Set up your gym' }).getByRole('button', { name: 'Back to the list' }).tap();
  await expect(page.getByRole('button', { name: 'Add your gym’s phone number (done). Open' })).toBeVisible();
  await expect(doneLine(page, 1)).toBeVisible();

  // Settings -> Gym details shows the same number and the switch, ticked (without "(recommended)").
  await page.goto('./#/settings');
  await expect(page.getByRole('main').getByLabel('Phone', { exact: true })).toHaveValue('9829011111');
  await expect(page.getByRole('main').getByRole('checkbox', { name: 'This number is on WhatsApp', exact: true })).toBeChecked();
});
