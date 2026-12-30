// R-893 G6 (4 Dec 2026): every control the card put on the admin panel's screens, driven once, online (the pretend
// gym server, support.mjs), then the neighbours no test drove with the pay-by day in play: the online "Change pay-by
// day" save, Today's "See who", Collect from Money > Dues, and the receipts once the fee is paid. Saturday
// 17 Oct 2026, 10:00 am IST. Pictures e2e/.results/uat/r893-g6-*.png.
//
//  1. Sell with Rs 1,000 of Rs 2,000 now, the rest "In 3 days": the member page says "Still due: Rs 1,000 by Tue, 20 Oct";
//     Today has no "Fees due today" line (nobody's day is today).
//  2. "Change pay-by day": a past day is refused in words; today is saved; the page and the toast say the new day.
//  3. Today: "Gita Rao: fees due today" -> "Collect" opens her page; in Dues the row says "Pay by: Today".
//  4. Collect the rest from the Dues row: the Today line, the still-due line and "Change pay-by day" all go; neither
//     receipt says "Pay the rest by" any more.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { addMember, addPlan, open, openApp, openMember, see, sheet, startOnlineGym } from './support.mjs';
import { sellSave, sellTo } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r893-g6-${name}.png`, fullPage: true });
}

test('R-893 G6: pay-by day changed online, Today line, Dues, collect the rest, receipts after', async ({ page }) => {
  test.setTimeout(240_000);
  await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });

  // 1. A part payment with a pay-by day a week out.
  await addMember(page, { name: 'Gita Rao', phone: '98290 77777' });
  await page.getByRole('button', { name: 'Sell membership' }).first().tap();
  const s = sheet(page, 'Sell membership');
  await sellTo(s, 'payment');
  await s.getByLabel('Received now').fill('1000');
  await s.getByRole('button', { name: 'In 3 days' }).tap();
  await sellSave(s);
  await see(page.getByText('Membership saved. Receipt 2026-27/0001.'));
  await expect(page.getByTestId('still-due-line')).toHaveText('Still due: ₹1,000 by Tue, 20 Oct');
  await open(page, 'Today');
  await see(page.getByRole('heading', { name: 'Today', exact: true }));
  await expect(page.getByTestId('fees-due-today')).toHaveCount(0);

  // 2. Change pay-by day: the past is refused, today is saved.
  await openMember(page, 'Gita Rao');
  await page.getByRole('main').getByRole('button', { name: 'Change pay-by day' }).tap();
  const move = sheet(page, 'Change pay-by day');
  await expect(move).toContainText('Monthly: ₹1,000 still due, now by Tue, 20 Oct.');
  await move.getByLabel('Pay the rest by').fill('2026-10-16');
  await move.getByRole('button', { name: 'Save' }).tap();
  await see(move.getByText('The "Pay the rest by" day cannot be in the past. Pick today or a later day.'));
  await shot(page, '1-past-day-refused');
  await move.getByLabel('Pay the rest by').fill('2026-10-17');
  await move.getByRole('button', { name: 'Save' }).tap();
  await expect(move).toBeHidden();
  await see(page.getByText('Pay-by day set to Sat, 17 Oct.'));
  await expect(page.getByTestId('still-due-line')).toHaveText('Still due: ₹1,000 by today, Sat, 17 Oct');
  await shot(page, '2-member-page-due-today');

  // 3. Today's line and its way to the list.
  await open(page, 'Today');
  const dueToday = page.getByTestId('fees-due-today');
  await see(dueToday);
  await expect(dueToday).toContainText('Gita Rao: fees due today');
  await shot(page, '3-today-line');
  await expect(dueToday).toContainText('Collect');
  await dueToday.tap();
  await expect(page).toHaveURL(/#\/members\/[^/]+$/);
  await page.evaluate(() => {
    window.location.hash = '/money/dues';
  });
  await expect(page.getByTestId('dues-pay-by').first()).toHaveText('Pay by: Today');
  await shot(page, '4-dues-pay-by-today');

  // 4. Collect the rest from the Dues row.
  await page.getByRole('main').getByRole('button', { name: 'Collect', exact: true }).first().tap();
  const pay = sheet(page, 'Collect payment');
  await see(pay);
  await expect(pay).toContainText('₹1,000 due in total');
  await pay.getByRole('button', { name: 'Save payment' }).tap();
  await see(page.getByText('Payment saved. Receipt 2026-27/0002.', { exact: true })); // R-1186: the same words as on the member's page
  await open(page, 'Today');
  await see(page.getByRole('heading', { name: 'Today', exact: true }));
  await expect(page.getByTestId('fees-due-today')).toHaveCount(0);
  await openMember(page, 'Gita Rao');
  await expect(page.getByTestId('still-due-line')).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('button', { name: 'Change pay-by day' })).toHaveCount(0);
  await shot(page, '5-member-page-paid');
  for (const no of ['2026-27/0001', '2026-27/0002']) {
    await open(page, 'Money');
    await page.getByRole('main').getByRole('link', { name: no }).tap();
    await see(page.getByText(no).first());
    await expect(page.getByRole('main')).not.toContainText('Pay the rest by');
  }
  await shot(page, '6-receipt-after-paid');
});
