// Backlog (21 Oct 2026): quick action buttons on Today; the owner changes and reorders them.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { open, openApp, startDemo } from './support.mjs';

test('J33 quick buttons: the default four work, the owner swaps one in and reorders, it stays', async ({ page }) => {
  await openApp(page);
  await startDemo(page);
  const quick = page.getByRole('navigation', { name: 'Quick actions' });
  await expect(quick.getByRole('link')).toHaveText(['New member', 'Collect dues', 'Check in', 'Shop orders']);
  await quick.getByRole('link', { name: 'New member' }).tap();
  await expect(page.getByRole('dialog')).toBeVisible(); // the add-member form, open at once
  await page.keyboard.press('Escape');
  await open(page, 'Today');
  await page.getByRole('button', { name: 'Change buttons' }).tap();
  await page.getByLabel('Add expense').check();
  await page.getByRole('button', { name: 'Move Add expense earlier' }).tap();
  await page.getByRole('dialog', { name: 'Quick buttons' }).getByRole('button', { name: 'Done', exact: true }).tap();
  await expect(quick.getByRole('link')).toHaveText(['New member', 'Collect dues', 'Check in', 'Add expense', 'Shop orders']);
  await expect(page.getByRole('dialog', { name: 'Quick buttons' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Quick actions' }).getByRole('link')).toHaveCount(5);
});

// R-846 (C-84): the sheet lists the chosen buttons first, in Today's order, so an arrow press visibly moves the row.
// Pictures go to e2e/.results/uat (CI uploads them as "dashboard-uat-pictures").
test('R-846 quick buttons sheet: chosen first in order, moves are seen, double tap and keyboard are safe', async ({ page }) => {
  mkdirSync('e2e/.results/uat', { recursive: true });
  const shot = async (name) => {
    await page.waitForTimeout(300);
    await page.screenshot({ path: `e2e/.results/uat/${name}.png` });
  };
  await openApp(page);
  await startDemo(page);
  const quick = page.getByRole('navigation', { name: 'Quick actions' });
  await page.getByRole('button', { name: 'Change buttons' }).tap();
  const dlg = page.getByRole('dialog', { name: 'Quick buttons' });
  const rows = dlg.locator('li label');
  const REST = ['New enquiry', 'Add expense', 'Invite poster', 'Workout plans'];
  await expect(rows).toHaveText(['New member', 'Collect dues', 'Check in', 'Shop orders', ...REST]);
  await shot('phone-quick-r846-1-before');

  // S2: the up arrow on Shop orders moves it above Check in at once; N8: a screen reader hears the new place.
  await dlg.getByTestId('quick-earlier').and(dlg.getByRole('button', { name: 'Move Shop orders earlier' })).tap();
  await expect(rows).toHaveText(['New member', 'Collect dues', 'Shop orders', 'Check in', ...REST]);
  await expect(dlg.getByRole('status')).toHaveText('Shop orders, place 3 of 4');
  await shot('phone-quick-r846-2-moved-up');

  // S3: ticking Add expense puts it under the last chosen row; N5: a second tap at once lands on the row that slid
  // under the finger (New enquiry) and is ignored.
  await dlg.getByRole('checkbox', { name: 'Add expense', exact: true }).check();
  await expect(rows).toHaveText(['New member', 'Collect dues', 'Shop orders', 'Check in', 'Add expense', 'New enquiry', 'Invite poster', 'Workout plans']);
  await dlg.getByRole('checkbox', { name: 'New enquiry', exact: true }).click();
  await expect(dlg.getByRole('checkbox', { name: 'New enquiry', exact: true })).not.toBeChecked();
  await shot('phone-quick-r846-3-ticked');
  await page.waitForTimeout(600);
  // Unticking sends it back to its catalogue place. N2: arrows only on the 4 chosen rows.
  await dlg.getByRole('checkbox', { name: 'Add expense', exact: true }).uncheck();
  await expect(rows).toHaveText(['New member', 'Collect dues', 'Shop orders', 'Check in', ...REST]);
  await expect(dlg.getByRole('button', { name: /^Move / })).toHaveCount(8);

  // N4: by keyboard, focus stays with the moved row, also when its up arrow switches off at the top.
  await dlg.getByRole('button', { name: 'Move Shop orders earlier' }).focus();
  await page.keyboard.press('Enter');
  await expect(rows).toHaveText(['New member', 'Shop orders', 'Collect dues', 'Check in', ...REST]);
  await expect(dlg.getByRole('button', { name: 'Move Shop orders earlier' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(rows).toHaveText(['Shop orders', 'New member', 'Collect dues', 'Check in', ...REST]);
  await expect(dlg.getByRole('button', { name: 'Move Shop orders later' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(rows).toHaveText(['New member', 'Shop orders', 'Collect dues', 'Check in', ...REST]);
  await expect(dlg.getByRole('button', { name: 'Move Shop orders later' })).toBeFocused();

  // S4: after Done, Today shows the sheet's order.
  await dlg.getByRole('button', { name: 'Done', exact: true }).tap();
  await expect(quick.getByRole('link')).toHaveText(['New member', 'Shop orders', 'Collect dues', 'Check in']);
  // S1: reopened, a saved order that is not the catalogue order is drawn as saved. R-921: this reopen is the one
  // that used to carry the last arrow press over into the double tap below; it opens through openSheet.
  await page.getByTestId('quick-change-buttons').tap();
  await expect(rows).toHaveText(['New member', 'Shop orders', 'Collect dues', 'Check in', ...REST]);
  await shot('phone-quick-r846-4-reopened');

  // R-846 G5 (code review): two quick taps on the same spot of New member's down arrow move it two places down.
  // The second tap lands on the arrow of the row that slid up (Shop orders) and moves New member on, not back.
  const box = await dlg.getByTestId('quick-later').and(dlg.getByRole('button', { name: 'Move New member later' })).boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(rows).toHaveText(['Shop orders', 'Collect dues', 'New member', 'Check in', ...REST]);
  await shot('phone-quick-r846-5-double-tap');

  // R-846 G6 life events: turned sideways and back with the sheet open (same order), then Done and the page
  // reloaded (the panel killed and opened again): Today keeps the order.
  const size = page.viewportSize();
  await page.setViewportSize({ width: size.height, height: size.width });
  await expect(rows).toHaveText(['Shop orders', 'Collect dues', 'New member', 'Check in', ...REST]);
  await shot('phone-quick-r846-6-sideways');
  await page.setViewportSize(size);
  await expect(rows).toHaveText(['Shop orders', 'Collect dues', 'New member', 'Check in', ...REST]);
  await dlg.getByRole('button', { name: 'Done', exact: true }).tap();
  await expect(dlg).toHaveCount(0);
  await page.reload();
  await expect(quick.getByRole('link')).toHaveText(['Shop orders', 'Collect dues', 'New member', 'Check in']);
  await shot('phone-quick-r846-7-after-reload');
});
