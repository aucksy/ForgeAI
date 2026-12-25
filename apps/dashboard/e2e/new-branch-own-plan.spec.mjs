// R-1310 (openspec new-branch-own-plan): a new branch has its own MettleUp plan. The words an owner reads before the tap on
// "Add branch" and on the branch's own Pay MettleUp page, against the pretend server of e2e/branchNet.mjs.
// The gym is made on the config's phone; then 360 x 800 (dark) and 1280 x 800 (light). Made-up people only.
// Pictures go to e2e/.results/uat/r1310-*.png (CI keeps them as "dashboard-uat-pictures").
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
const TAIL = 'After that it needs its own MettleUp plan, at half price. Write to MettleUp for your amount before you pay.';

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

async function shot(page, look, name, at) {
  await see(at);
  if (look.size === 'phone') await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/r1310-${look.size}-${name}.png`, animations: 'disabled' });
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
