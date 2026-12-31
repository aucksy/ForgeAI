// R-1310 (openspec new-branch-own-plan): a new branch has its own MettleUp plan. The words an owner reads before the tap on
// "Add branch" and on the branch's own Pay MettleUp page, against the pretend server of e2e/branchNet.mjs.
// The gym is made on the config's phone; then 360 x 800 (dark) and 1280 x 800 (light). Made-up people only.
// R-1313: with the database step 0211 the page itself asks the right price: half for an extra branch.
// Pictures go to e2e/.results/uat/r1310-*.png and r1313-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { BranchNetwork } from './branchNet.mjs';
import { NOW, expectFitsPhone, fixClock, see, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
test.use({ serviceWorkers: 'block' });

const LOOKS = [
  { size: 'phone', theme: 'dark', width: 360, height: 800 },
  { size: 'computer', theme: 'light', width: 1280, height: 800 },
];
const main = (page) => page.getByRole('main');
const TAIL = 'After that it needs its own MettleUp plan, at half price.';

async function openGym(page) {
  const net = new BranchNetwork();
  await net.attach(page.context());
  await fixClock(page, NOW);
  await page.goto('./');
  await see(page.getByRole('button', { name: 'Start demo' }));
  await startOnlineGym(page, { gym: 'Shakti Gym' });
  return net;
}

/** The page at `path`, loaded new, in this size and these colours. */
async function fresh(page, look, path) {
  await page.setViewportSize({ width: look.width, height: look.height });
  await page.evaluate(
    ([mode, hash]) => {
      localStorage.setItem('forgeai.theme.v1', mode);
      window.location.hash = hash;
    },
    [look.theme, path],
  );
  await page.reload();
  await see(page.getByRole('heading', { level: 1 }).first(), { timeout: 15_000 });
}

async function shot(page, look, name, at, card = 'r1310') {
  await see(at);
  if (look.size === 'phone') await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/${card}-${look.size}-${name}.png`, animations: 'disabled' });
}

/** Opens "Add a branch" in Settings. */
async function openSheet(page) {
  const button = main(page).getByRole('button', { name: 'Add a branch' });
  await see(button);
  await button.click();
  const s = sheet(page, 'Add a branch');
  await see(s);
  return s;
}

test('R1310-1 the sheet says the last day of the free trial and the half price before the tap', async ({ page }) => {
  const net = await openGym(page);
  net.newBranchTrialEndsAt = '2027-03-13T20:00:00+00:00';
  for (const look of LOOKS) {
    await fresh(page, look, '/settings');
    const line = (await openSheet(page)).getByTestId('branch-plan-line');
    await expect(line).toHaveText(`Its free trial ends on 14 Mar 2027. ${TAIL}`);
    await shot(page, look, 'sheet', line);
  }
  // A server without 0209 sends no day: the same line with no date.
  net.newBranchTrialEndsAt = null;
  await fresh(page, LOOKS[0], '/settings');
  const line = (await openSheet(page)).getByTestId('branch-plan-line');
  await expect(line).toHaveText(`Its free trial ends when your first branch’s does. ${TAIL}`);
});

test('R1310-2 Pay MettleUp of a new branch says half price; the first branch keeps its line', async ({ page }) => {
  const net = await openGym(page);
  const pay = { upiId: 'test@upi', payeeName: 'Test Payee', accountName: 'Test Account', accountNumber: '000000000000', ifsc: 'TEST0000000', bankName: 'Test Bank' };
  net.servers[0].payServer = true;
  net.servers[0].payTo = pay;
  const first = 'The price for one branch. More than one branch? Write to MettleUp from Help and feedback for your total before you pay.';
  await fresh(page, LOOKS[0], '/settings/mettleup');
  await expect(main(page).getByTestId('pay-branch-line')).toHaveText(first);

  await fresh(page, LOOKS[0], '/settings');
  const s = await openSheet(page);
  await s.getByLabel('Branch name').fill('Shakti Gym, Vaishali');
  await s.getByRole('button', { name: 'Add branch' }).click();
  await expect(s).toBeHidden();
  net.servers[1].payServer = true;
  net.servers[1].payTo = pay;
  await main(page).getByTestId('branch-open-new').click();
  await see(page.getByRole('heading', { name: 'Staff & sign-in', exact: true }), { timeout: 15_000 });
  for (const look of LOOKS) {
    await fresh(page, look, '/settings/mettleup');
    const line = main(page).getByTestId('pay-branch-line');
    await expect(line).toHaveText('This is an extra branch, so it pays half price. Before you pay, write to MettleUp from Help and feedback for your amount.');
    await shot(page, look, 'pay', line);
  }
  await main(page).getByTestId('pay-branch-line').getByRole('link', { name: 'Help and feedback' }).click();
  await expect(page).toHaveURL(/#\/feedback$/);
});

/** The price of the page in all its places: under the plan, in the title, in the UPI code and in the amount box. */
async function pageAsks(page, rupees, shown) {
  await expect(main(page).getByTestId('pay-amount')).toContainText(shown);
  await see(main(page).getByText(`2. Pay ${shown}`, { exact: true }));
  await expect(main(page).getByTestId('pay-upi-link')).toHaveAttribute('href', new RegExp(`&am=${rupees}\\.00&`));
  await expect(main(page).getByLabel('Amount paid')).toHaveValue(String(rupees));
}

test('R1313-1 with 0211 an extra branch pays half in every place of the page, and the first branch pays the full price', async ({ page }) => {
  const net = await openGym(page);
  const pay = { upiId: 'test@upi', payeeName: 'Test Payee', accountName: 'Test Account', accountNumber: '000000000000', ifsc: 'TEST0000000', bankName: 'Test Bank' };
  Object.assign(net.servers[0], { payServer: true, payTo: pay, halfPrice: false });
  const line = main(page).getByTestId('pay-branch-line');

  // One branch.
  await fresh(page, LOOKS[0], '/settings/mettleup');
  await expect(line).toHaveText('The price for one branch. Each extra branch pays half.');
  await pageAsks(page, 1499, '₹1,499');
  await shot(page, LOOKS[0], 'one-branch', line, 'r1313');

  // A second branch, opened: half, for each plan and each time.
  await fresh(page, LOOKS[0], '/settings');
  const s = await openSheet(page);
  await s.getByLabel('Branch name').fill('Shakti Gym, Vaishali');
  await s.getByRole('button', { name: 'Add branch' }).click();
  await expect(s).toBeHidden();
  Object.assign(net.servers[1], { payServer: true, payTo: pay, halfPrice: true });
  await main(page).getByTestId('branch-open-new').click();
  await see(page.getByRole('heading', { name: 'Staff & sign-in', exact: true }), { timeout: 15_000 });
  for (const look of LOOKS) {
    await fresh(page, look, '/settings/mettleup');
    await expect(line).toHaveText('Shakti Gym, Vaishali is an extra branch, so it pays half price. Pay for each branch separately.');
    await pageAsks(page, 749, '₹749');
    await shot(page, look, 'extra', line, 'r1313');
  }
  const pick = (group, name) => main(page).getByRole('group', { name: group }).getByRole('button', { name }).click();
  await pick('Pay for', '1 year');
  await pageAsks(page, 7495, '₹7,495');
  await pick('Plan', 'Starter');
  await pageAsks(page, 4995, '₹4,995');
  await pick('Pay for', '1 month');
  await pageAsks(page, 499, '₹499');
  await pick('Plan', 'Pro');

  // The example in the refusal is this branch's price. The payment goes out with ₹749.
  await main(page).getByLabel('Reference number (UTR)').fill('123456789012');
  await main(page).getByLabel('Amount paid').fill('');
  await main(page).getByRole('button', { name: 'Send for confirmation' }).click();
  await expect(main(page)).toContainText('Type the amount you paid, in rupees, like 749.');
  // R-1390: an amount that is not the price says so under the box. The right amount takes the line away.
  const notThePrice = main(page).getByText('The price above is ₹749. Look at the amount again before you send it.', { exact: true });
  await main(page).getByLabel('Amount paid').fill('1499');
  await see(notThePrice);
  await main(page).getByLabel('Amount paid').fill('749');
  await expect(notThePrice).toHaveCount(0);
  await main(page).getByRole('button', { name: 'Send for confirmation' }).click();
  await expect(main(page).getByTestId('pay-status').first()).toContainText('₹749 for Pro, monthly, reference 123456789012');
  expect(net.servers[1].mettlePayments[0]).toMatchObject({ plan: 'pro', billing: 'monthly', pricePaise: 74900, amountPaise: 74900 });
  await main(page).getByLabel('Reference number (UTR)').fill('123456789012');
  await main(page).getByRole('button', { name: 'Send for confirmation' }).click();
  const again = main(page).getByText('This reference number was already sent. Look at “Your payments” at the top. If you have more than one branch, pay for each branch separately.');
  await expect(again).toHaveCount(1);
  // At once, not after a wait: the note of the send before goes away by itself after some seconds.
  expect(await page.getByText('Sent. MettleUp will check the payment and confirm it here.').count()).toBe(0);
  await shot(page, LOOKS[1], 'same-reference', again, 'r1313');

  // Hinglish.
  await page.evaluate(() => localStorage.setItem('forgeai.lang.v1', 'hinglish'));
  await fresh(page, LOOKS[0], '/settings/mettleup');
  await expect(line).toHaveText('Shakti Gym, Vaishali extra branch hai, isliye iska price aadha hai. Har branch ke liye alag payment karein.');
  await line.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot(page, LOOKS[0], 'extra-hinglish', line, 'r1313');

  // Back in the first branch: the full price, and who pays what.
  await page.evaluate(() => localStorage.setItem('forgeai.lang.v1', 'en'));
  await fresh(page, LOOKS[0], '/');
  await page.getByRole('banner').getByRole('combobox', { name: 'Branch' }).selectOption({ label: 'Shakti Gym' });
  await expect(page.getByRole('banner').getByRole('combobox', { name: 'Branch' })).toHaveValue('g-online');
  await fresh(page, LOOKS[0], '/settings/mettleup');
  await expect(line).toHaveText('Shakti Gym is your first branch, so it pays the full price. Each extra branch pays half. Pay for each branch separately.');
  await pageAsks(page, 1499, '₹1,499');
  await shot(page, LOOKS[0], 'first-of-two', line, 'r1313');
});
