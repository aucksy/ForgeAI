// UAT WP5b journey 24 (INVENTORY O-22): the owner sells with a discount, free, and above the list
// price. Anyone may give any discount with a reason (R-893, owner 4 Dec 2026); a price ABOVE the plan's
// is asked about once before it is saved (admin audit C7-30), and any change asks again.
import { expect, test } from '@playwright/test';

import { addMember, expectFitsPhone, gymWithMonthlyPlan, open, openSaleBox, see, sheet, tile } from './support.mjs';

/** One membership row on a member's page. */
function membershipRow(page) {
  return page.getByRole('main').locator('div').filter({ hasText: '17 Oct 2026 → 16 Nov 2026' }).filter({ hasText: '₹' }).last();
}

test('J24 owner sells at a discount, free, and above the list price (asked first)', async ({ page }) => {
  await gymWithMonthlyPlan(page); // Monthly Rs 1,500 + Rs 500 joining fee

  // A discount: Rs 1,200 instead of Rs 1,500, paid in full.
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await page.getByRole('button', { name: 'Sell membership' }).first().tap();
  const s = sheet(page, 'Sell membership');
  await expect(s).toContainText('Type the discount in rupees, or tap % to type a percent.');
  await s.getByLabel('Discount (optional)').fill('300');
  await s.getByRole('button', { name: 'Festival offer' }).tap();
  await expect(s).toContainText('Total to pay₹1,700');
  await s.getByLabel('Received now').fill('1700');
  await s.getByRole('button', { name: 'Confirm' }).tap();
  await expect(page.getByText('Membership saved. Receipt 2026-27/0001.')).toBeVisible();
  await expect(membershipRow(page)).toContainText('₹300 discount');
  await expect(tile(page, 'Dues')).toContainText('Fully paid');

  // Free: no price, no joining fee (the owner may drop it), nothing to pay.
  await addMember(page, { name: 'Bharat Singh', phone: '98290 22222' });
  await page.getByRole('button', { name: 'Sell membership' }).first().tap();
  await s.getByLabel('Discount (optional)').fill('1500');
  await s.getByRole('button', { name: 'Friend or family' }).tap();
  await openSaleBox(s, 'fee');
  await s.getByLabel('Joining fee').fill('0');
  await expect(s).toContainText('Total to pay₹0');
  await s.getByRole('button', { name: 'Confirm' }).tap();
  await expect(page.getByText('Membership saved. No money taken yet.')).toBeVisible();
  await expect(membershipRow(page)).toContainText('₹1,500 discount');
  await expect(tile(page, 'Dues')).toContainText('Fully paid');
  await expect(page.getByRole('main')).toContainText('No payments yet');

  // Above the list price: asked first. Cancel saves nothing.
  await addMember(page, { name: 'Chetan Rao', phone: '98290 33333' });
  await page.getByRole('button', { name: 'Sell membership' }).first().tap();
  await s.getByRole('button', { name: 'Change price' }).tap();
  await s.getByLabel('Plan price').fill('15000');
  await s.getByRole('button', { name: 'Confirm' }).tap();
  await expect(s.getByRole('alert')).toHaveText('The price ₹15,000 is more than the plan price, ₹1,500. Tap again to save it anyway.');
  await expect(s.getByRole('button', { name: 'Yes, save' })).toBeVisible();
  await expectFitsPhone(page, 'with the above-list-price question');
  await s.getByRole('button', { name: 'Cancel' }).tap();
  await expect(s).toBeHidden();
  await expect(page.getByRole('main')).toContainText('No membership yet.');

  // Again, mistyped then fixed: any change asks again, for the new price.
  await page.getByRole('button', { name: 'Sell membership' }).first().tap();
  await s.getByRole('button', { name: 'Change price' }).tap();
  await s.getByLabel('Plan price').fill('15000');
  await s.getByRole('button', { name: 'Confirm' }).tap();
  await expect(s.getByRole('alert')).toContainText('₹15,000');
  await s.getByLabel('Plan price').fill('1800');
  await expect(s.getByRole('button', { name: 'Confirm' })).toBeVisible();
  await expect(s.getByRole('alert')).toHaveCount(0);
  await s.getByRole('button', { name: 'Confirm' }).tap();
  await expect(s.getByRole('alert')).toHaveText('The price ₹1,800 is more than the plan price, ₹1,500. Tap again to save it anyway.');
  await s.getByRole('button', { name: 'Yes, save' }).tap();
  await expect(page.getByText('Membership saved. No money taken yet.')).toBeVisible();
  // Rs 1,800 + Rs 500 joining fee is owed; no discount line.
  await expect(tile(page, 'Dues')).toContainText('₹2,300');
  await expect(membershipRow(page)).toContainText('₹2,300');
  await expect(membershipRow(page)).not.toContainText('discount');

  // A joining fee above the plan's is asked about too.
  await addMember(page, { name: 'Deepa Nair', phone: '98290 44444' });
  await page.getByRole('button', { name: 'Sell membership' }).first().tap();
  await openSaleBox(s, 'fee');
  await s.getByLabel('Joining fee').fill('800');
  await s.getByRole('button', { name: 'Confirm' }).tap();
  await expect(s.getByRole('alert')).toHaveText('The joining fee ₹800 is more than the plan’s joining fee, ₹500. Tap again to save it anyway.');
  await s.getByRole('button', { name: 'Yes, save' }).tap();
  await expect(page.getByText('Membership saved. No money taken yet.')).toBeVisible();
  await expect(tile(page, 'Dues')).toContainText('₹2,300');

  // Money: Rs 2,300 + Rs 2,300 still due; Asha and Bharat owe nothing.
  await open(page, 'Money');
  await page.getByRole('button', { name: 'Dues' }).tap();
  await expect(tile(page, 'Total due')).toContainText('₹4,600');
  await expect(tile(page, 'Total due')).toContainText('2 members');
  await expect(page.getByRole('main').getByRole('link', { name: 'Bharat Singh' })).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('link', { name: 'Asha Verma' })).toHaveCount(0);
});

// R-893 (owner, 4 Dec 2026, "Yes"): a price set BELOW the plan's with "Change price" is a discount: the gap shows as
// the discount, a reason is required (the same chips), and the member page keeps the reason.
test('J24b owner sets a lower price: it counts as a discount and needs a reason', async ({ page }) => {
  await gymWithMonthlyPlan(page); // Monthly Rs 1,500 + Rs 500 joining fee
  await addMember(page, { name: 'Esha Kapoor', phone: '98290 55555' });
  await page.getByRole('button', { name: 'Sell membership' }).first().tap();
  const s = sheet(page, 'Sell membership');
  await s.getByRole('button', { name: 'Change price' }).tap();
  await s.getByLabel('Plan price').fill('1200');
  // R-978: the Payment part shows the gap in the Discount box and the total under "Total to pay".
  await expect(s.getByTestId('discount-from-price')).toHaveText('₹300');
  await expect(s.getByTestId('sale-total')).toContainText('₹1,700');
  await s.getByRole('button', { name: 'Confirm' }).tap();
  await expect(s.getByRole('alert')).toHaveText('Pick a reason for the discount.');
  // R-893 G5: the Discount box shows the same gap as the summary, read-only.
  await expect(s.getByTestId('discount-from-price')).toHaveText('₹300');
  // R-893 G5: "Paid upfront" shows only once the whole amount is paid now.
  await s.getByLabel('Received now').fill('1000');
  await expect(s.getByRole('button', { name: 'Paid upfront' })).toHaveCount(0);
  await see(s.getByText('"Paid upfront" shows only when the member pays the full amount now.'));
  await s.getByLabel('Received now').fill('1700');
  await s.getByRole('button', { name: 'Paid upfront' }).tap();
  await s.getByRole('button', { name: 'Confirm' }).tap();
  await see(page.getByText('Membership saved. Receipt 2026-27/0001.'));
  await expect(membershipRow(page)).toContainText('₹300 discount · Paid upfront');
  await expectFitsPhone(page, 'after a lower price with a reason');
});
