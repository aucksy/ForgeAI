// R-893 G5 pictures (owner, 4 Dec 2026): every admin-panel screen the card changed, on a phone (390 wide) and a
// computer, dark (the default) and light. Pictures go to e2e/.results/uat as r893-*.png (CI uploads them as
// "dashboard-uat-pictures"). The gym's server is the pretend one (support.mjs). Saturday 17 Oct 2026, 10:00 am IST.
//
//  1. Sell sheet: "Change price" to a LOWER price: the gap shows as the discount and a reason is asked for; the rest is
//     owed, so "Due amount reminder" asks for the pay-by day ("In 3 days").
//  2. The member page: "₹300 discount · Paid upfront", and what is still due.
//  3. The receipt of that sale: "Plan price ₹1,500, discount ₹300" (never the reason).
//  4. Sell sheet: "Change price" to a HIGHER price plus a discount: the receipt says "Price before discount ₹1,800, discount ₹300".
//  5. Three days later (the pay-by day): the owner's bell shows the "Due amount reminders" card with the member's name
//     and number; the front desk's bell shows the same card (0127: every staff key, also one ticked as Trainer).
//  6. The privacy notice, English and Hindi: the new "Fee reminders from your gym" line.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import {
  DESK,
  NOW,
  OWNER,
  addDeskPerson,
  addMember,
  addPlan,
  installAlertInbox,
  open,
  openApp,
  secondPhone,
  see,
  sheet,
  signIn,
  startOnlineGym,
  typeSignIn,
} from './support.mjs';
import { openSaleBox, sellSave, sellTo } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const COMPUTER = { width: 1280, height: 900 };
const DAY = 24 * 60 * 60_000;

/** The phone's largest text, as Chrome's text scaling at 150 % lays it out (the whole page grows; pictures only). */
async function bigText(page, on) {
  await page.evaluate((z) => {
    document.documentElement.style.zoom = z;
  }, on ? '1.5' : '');
}

/** Close the bell (the calendar first, then the panel); the theme switch and other taps are blocked while it is open. */
async function closeBell(page) {
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  if (await page.getByRole('dialog', { name: 'Notifications' }).isVisible()) await page.getByRole('button', { name: /^Notifications/ }).click();
  await expect(page.getByRole('dialog', { name: 'Notifications' })).toBeHidden();
}

/** Open the bell afresh and wait for the Due amount reminders card in view. */
async function reopenBell(page) {
  await closeBell(page);
  await page.getByRole('button', { name: /^Notifications/ }).click();
  await see(page.getByTestId('fee-due-card'));
}

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r893-${name}.png`, fullPage });
}

/** The theme switch (no sheet or panel open): behind "Screen and language" on a phone, in the side menu on a computer. */
async function theme(page, name) {
  const phone = (page.viewportSize()?.width ?? 390) <= 860;
  const menu = page.getByRole('button', { name: 'Screen and language' });
  if (phone) await menu.tap();
  await page.getByRole('radio', { name }).first().click();
  if (phone) await menu.tap();
}

test('R-893 pictures: lower price with a reason, a higher own price, receipts, member page, the due card, privacy', async ({ page, browser }) => {
  test.setTimeout(360_000);
  const server = await openApp(page);
  const box = installAlertInbox(server);
  box.on = true;
  server.pinServer = true; // the owner signs in again on a second phone with his PIN (step 5)
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });
  await addDeskPerson(page);

  // 1. A lower price: Rs 1,200 instead of Rs 1,500, Rs 1,000 now, the rest in 3 days.
  await addMember(page, { name: 'Esha Kapoor', phone: '98290 55555' });
  await page.getByRole('button', { name: 'Sell membership' }).first().tap();
  const s = sheet(page, 'Sell membership');
  await sellTo(s, 'payment');
  await s.getByRole('button', { name: 'Change price' }).tap();
  await s.getByLabel('Plan price').fill('1200');
  await expect(s.getByTestId('discount-from-price')).toHaveText('₹300'); // R-978: the gap, in the Payment part
  await expect(s.getByTestId('sale-total')).toContainText('₹1,700');
  await shot(page, '01-phone-sell-lower-price');
  // Rs 1,000 now of Rs 1,700: "Paid upfront" is not offered while money is still due.
  await s.getByLabel('Received now').fill('1000');
  await expect(s.getByRole('button', { name: 'Paid upfront' })).toHaveCount(0);
  await see(s.getByText('"Paid upfront" shows only when the member pays the full amount now.'));
  await expect(s.getByTestId('reason-private-line')).toHaveText('Only your gym sees the reason. It is not printed on the receipt.');
  await s.getByRole('button', { name: 'Friend or family' }).tap();
  await s.getByText('Reason for discount', { exact: true }).first().scrollIntoViewIfNeeded();
  await shot(page, '01b-phone-sell-lower-price-reason', false);
  await bigText(page, true);
  await s.getByText('Reason for discount', { exact: true }).first().scrollIntoViewIfNeeded();
  await shot(page, '01c-phone-sell-lower-price-reason-largest-text', false);
  await bigText(page, false);
  await s.getByRole('button', { name: 'In 3 days' }).tap();
  await see(s.getByText('Due amount reminder', { exact: true }));
  await shot(page, '02-phone-sell-lower-price-reason-and-day');
  await page.setViewportSize(COMPUTER);
  await shot(page, '03-computer-sell-lower-price-dark');
  await page.setViewportSize({ width: 390, height: 844 });
  await sellSave(s);
  await see(page.getByText('Membership saved. Receipt 2026-27/0001.'));

  // 2. The member page keeps the reason, says what is still due and by when, and can change the day.
  await see(page.getByRole('main').getByText('₹300 discount · Friend or family'));
  await expect(page.getByTestId('still-due-line')).toHaveText('Still due: ₹700 by Tue, 20 Oct');
  await shot(page, '05-phone-member-page-reason');
  await page.setViewportSize(COMPUTER);
  await shot(page, '06-computer-member-page-reason');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('main').getByRole('button', { name: 'Change pay-by day' }).tap();
  const move = sheet(page, 'Change pay-by day');
  await expect(move).toContainText('Monthly: ₹700 still due, now by Tue, 20 Oct.');
  await expect(move.getByLabel('Pay the rest by')).toHaveCount(1);
  await shot(page, '05b-phone-change-pay-by-day', false);
  await bigText(page, true);
  await shot(page, '05c-phone-change-pay-by-day-largest-text', false);
  await bigText(page, false);
  await move.getByRole('button', { name: 'Cancel' }).tap(); // the day stays Tue, 20 Oct for step 5
  await expect(move).toBeHidden();

  // 4. A higher own price (Rs 1,800) and Rs 300 off it, paid in full; from here on the light theme.
  await theme(page, 'Light');
  await addMember(page, { name: 'Farhan Ali', phone: '98290 66666' });
  await page.getByRole('button', { name: 'Sell membership' }).first().tap();
  await sellTo(s, 'payment');
  await s.getByRole('button', { name: 'Change price' }).tap();
  await s.getByLabel('Plan price').fill('1800');
  await openSaleBox(s, 'discount');
  await s.getByLabel('Discount (optional)').fill('300');
  await s.getByRole('button', { name: 'Festival offer' }).tap();
  await s.getByLabel('Received now').fill('2000');
  await shot(page, '07-phone-sell-higher-price-discount-light');
  await page.setViewportSize(COMPUTER);
  await shot(page, '04-computer-sell-higher-price-light');
  await page.setViewportSize({ width: 390, height: 844 });
  await sellSave(s);
  // The price above the plan's is asked once: a second Next goes on to Check and save.
  const saved2 = page.getByText('Membership saved. Receipt 2026-27/0002.');
  await see(saved2.or(s.getByRole('alert')).first());
  if (!(await saved2.isVisible())) await sellSave(s);
  await see(page.getByText('Membership saved. Receipt 2026-27/0002.'));

  // 3 and 4. Both receipts.
  await open(page, 'Money');
  await page.getByRole('main').getByRole('link', { name: '2026-27/0001' }).tap();
  await see(page.getByText('Plan price ₹1,500, discount ₹300'));
  await see(page.getByText('Pay the rest by Tue, 20 Oct 2026', { exact: true }));
  // R-995 item 7: the reason shows only in the staff box under the receipt ("Only your staff see this part", not printed).
  // R-893's promise stays: nothing the member can get carries it: not the printed sheet, not the WhatsApp receipt.
  await expect(page.getByTestId('r995-staff-reason')).toContainText('Friend or family');
  await expect(page.getByTestId('r995-staff-box')).toContainText('Friend or family');
  await expect(page.locator('.print-sheet')).toHaveCount(1);
  await expect(page.locator('.print-sheet')).not.toContainText('Friend or family');
  const waReceipt = page.getByRole('main').getByRole('link', { name: 'Send on WhatsApp' });
  await expect(waReceipt).toHaveCount(1);
  const waText = decodeURIComponent((await waReceipt.getAttribute('href')) ?? '');
  expect(waText).toContain('2026-27/0001');
  expect(waText).not.toContain('Friend or family');
  await shot(page, '08-phone-receipt-plan-price');
  await page.goBack();
  await page.getByRole('main').getByRole('link', { name: '2026-27/0002' }).tap();
  await see(page.getByText('Price before discount ₹1,800, discount ₹300'));
  // R-995 item 7: the reason sits only in the staff box; the printed sheet and the WhatsApp receipt never carry it.
  await expect(page.getByTestId('r995-staff-box')).toContainText('Festival offer');
  await expect(page.locator('.print-sheet')).toHaveCount(1);
  await expect(page.locator('.print-sheet')).not.toContainText('Festival offer');
  const waOwn = page.getByRole('main').getByRole('link', { name: 'Send on WhatsApp' });
  await expect(waOwn).toHaveCount(1);
  const waOwnText = decodeURIComponent((await waOwn.getAttribute('href')) ?? '');
  expect(waOwnText).toContain('2026-27/0002');
  expect(waOwnText).not.toContain('Festival offer');
  await shot(page, '09-phone-receipt-own-price');
  await page.setViewportSize(COMPUTER);
  await shot(page, '10-computer-receipt-own-price');
  await page.setViewportSize({ width: 390, height: 844 });

  // Money > Dues: the pay-by day for each person who owes (phone row and computer column).
  await page.goBack();
  await page.getByRole('group', { name: 'Money view' }).getByRole('button', { name: /^Dues/ }).tap();
  await expect(page.getByTestId('dues-pay-by').first()).toHaveText('Pay by: Tue, 20 Oct (in 3 days)');
  await shot(page, '18-phone-dues-pay-by-light');
  await page.setViewportSize(COMPUTER);
  await expect(page.getByTestId('dues-pay-by').first()).toHaveText('Tue, 20 Oct (in 3 days)');
  await see(page.getByRole('cell', { name: 'Pay by', exact: true })); // the header row's cells are plain cells (CI 47367314123)
  await shot(page, '19-computer-dues-pay-by-light');
  await page.setViewportSize({ width: 390, height: 844 });

  // 5. Three days later, 9:30 am: the server's fee_due alert (count only); names and numbers come from the gym's list.
  const later = new Date(NOW.getTime() + 3 * DAY);
  const at = later.getTime() - 30 * 60_000;
  box.now = later.getTime();
  box.list.push({ id: 'fd1', kind: 'fee_due', line: '1 member has a fee due today.', route: '/money/dues', at, urgent: true });
  const owner = await secondPhone(browser, server, later);
  await typeSignIn(owner, OWNER.phone, OWNER.pin);
  await see(owner.getByRole('heading', { name: 'Today', exact: true }), { timeout: 15_000 });
  // Today: one line for the fees due today, and the way to the list.
  const dueToday = owner.getByTestId('fees-due-today');
  await see(dueToday, { timeout: 15_000 });
  await expect(dueToday).toContainText('Fees due today: 1 member');
  await see(dueToday.getByRole('button', { name: 'See who' }));
  await shot(owner, '20-phone-owner-today-fees-due', false);
  await owner.getByRole('button', { name: /^Notifications/ }).tap();
  const card = owner.getByTestId('fee-due-card');
  await see(card, { timeout: 15_000 });
  await expect(card).toContainText('Esha Kapoor');
  await expect(card).toContainText('+91 98290 55555'); // spaced, so staff can read it back on a call
  await expect(card).toContainText('Due amount reminders - due on Tue, 20 Oct');
  await shot(owner, '11-phone-owner-due-card', false);
  await owner.getByTestId('fee-due-remind-later').first().tap();
  await expect(owner.getByTestId('fee-due-calendar')).toContainText('Remind me again on');
  await shot(owner, '12-phone-owner-remind-later-calendar', false);
  await bigText(owner, true);
  await shot(owner, '12b-phone-owner-due-card-largest-text', false);
  await bigText(owner, false);
  await owner.setViewportSize(COMPUTER);
  await reopenBell(owner); // the phone's bell panel does not carry over to the computer layout (CI 47339682747 shot 13)
  await shot(owner, '13-computer-owner-due-card-dark', false);
  await closeBell(owner);
  await theme(owner, 'Light');
  await reopenBell(owner);
  await shot(owner, '14-computer-owner-due-card-light', false);

  const desk = await secondPhone(browser, server, later);
  await signIn(desk, DESK.phone);
  // First sign-in with the owner's one-time code on a PIN server: "Set your own PIN" is asked once (pin.spec.mjs J81).
  const ask = sheet(desk, 'Set your own PIN');
  await see(ask, { timeout: 15_000 });
  await ask.getByRole('button', { name: 'Not now' }).tap();
  await expect(ask).toBeHidden();
  await desk.getByRole('button', { name: /^Notifications/ }).tap();
  await see(desk.getByTestId('fee-due-card'), { timeout: 15_000 });
  await expect(desk.getByTestId('fee-due-card')).toContainText('Esha Kapoor');
  await shot(desk, '15-phone-desk-due-card', false);

  // 6. The privacy notice: the new line, English and Hindi, on a phone.
  await page.goto('./privacy.html');
  const en = page.getByText('Fee reminders from your gym:');
  await see(en);
  await en.first().scrollIntoViewIfNeeded();
  await shot(page, '16-phone-privacy-en', false);
  const hi = page.getByText('आपके जिम से फ़ीस की याद:');
  await see(hi);
  await hi.first().scrollIntoViewIfNeeded();
  await shot(page, '17-phone-privacy-hi', false);
});
