// R-1321 (27 Dec 2026): the button "Check workout code" is gone from the member's page. The member app has shown no such
// code since 2 Nov 2026 (R-279), so nobody could use it. This test holds two things: the button does not come back, and an
// owner still gives free days by hand (Freeze / extra days, "Gift - Extra days"). On a 360px phone.
import { expect, test } from '@playwright/test';

import { DESK, addDeskPerson, addMember, expectFitsPhone, gymWithMonthlyPlan, openApp, openMember, secondPhone, see, sell, sheet, signIn, startOnlineGym } from './support.mjs';

test.use({ viewport: { width: 360, height: 780 } });

test('J36 no workout code button on the member page; the owner still gives free days', async ({ page }) => {
  await gymWithMonthlyPlan(page);
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await sell(page, { received: '2000' });
  await openMember(page, 'Asha Verma');

  // The card stays, the button is gone.
  await expect(page.getByText('Training pattern')).toBeVisible();
  await expect(page.getByRole('button', { name: /workout code/i })).toHaveCount(0);
  await expectFitsPhone(page, 'on the member page');
  await page.screenshot({ path: 'e2e/.results/uat/r1321-member-page.png', fullPage: true, animations: 'disabled' });

  // Free days by hand still work: a gift of 3 days.
  await page.getByRole('button', { name: 'Freeze / extra days' }).tap();
  const f = sheet(page, 'Freeze / extra days');
  await expect(f).toBeVisible();
  await f.getByRole('button', { name: 'Gift – Extra days' }).tap();
  await f.getByLabel('Or type the days (1–365)').fill('3');
  await f.getByRole('button', { name: 'Add 3 days' }).tap();
  await expect(page.getByText('Plan moved 3 days later.')).toBeVisible();
  await expect(page.getByRole('main')).toContainText('(Gift - extra days)');
});

test('J36b the front desk sees no workout code button on the member page either', async ({ page, browser }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await addDeskPerson(page);
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone);
  await openMember(desk, 'Asha Verma');
  await see(desk.getByText('Training pattern'));
  await expect(desk.getByRole('button', { name: /workout code/i })).toHaveCount(0);
  await expectFitsPhone(desk, 'on the member page of the front desk');
});
