// R-1207 (openspec desk-small-2, part B), lines 9, 13, 14 and 15, on the real screens of the gym panel, against the pretend
// gym server. The gym is made on the config's phone, then each page is read at 360 x 800 (dark) and 1280 x 800 (light).
//  - a page that says "write to MettleUp" has the e-mail link and the button to Help and feedback;
//  - Branding of a business with two branches names the branch;
//  - Profit says when GST is in it, and Settings says that the prices then include GST;
//  - Your growth calls its first number "Fees collected";
//  - Visits: the tags of a member's line never lie on the name.
// Made-up people only. Pictures go to e2e/.results/uat/desk-small-2d-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { BranchNetwork } from './branchNet.mjs';
import { NOW, TODAY, addMember, addPlan, expectFitsPhone, fixClock, openApp, see, sell, sheet, startDemo, startOnlineGym, tile, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
test.use({ serviceWorkers: 'block' });

const LOOKS = [
  { size: 'phone', theme: 'dark', width: 360, height: 800 },
  { size: 'computer', theme: 'light', width: 1280, height: 800 },
];
const MAIL = 'contact@mettleup.fit';
/** The number of e2e/gst.spec.mjs: its 15th letter is its check letter. */
const GSTIN = '08AABCU9603R1ZN';
const main = (page) => page.getByRole('main');

async function shot(page, look, name, at) {
  if (at) await see(at);
  if (look.size === 'phone') await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/desk-small-2d-${look.size}-${name}.png`, animations: 'disabled' });
}

/** The page at `path`, loaded new, in this size, these colours and this language. */
async function fresh(page, look, path, { lang = 'en' } = {}) {
  await page.setViewportSize({ width: look.width, height: look.height });
  await page.evaluate(
    ([mode, words, hash]) => {
      localStorage.setItem('forgeai.theme.v1', mode);
      localStorage.setItem('forgeai.lang.v1', words);
      window.location.hash = hash;
    },
    [look.theme, lang, path],
  );
  await page.reload();
  await see(page.getByRole('heading', { level: 1 }).first(), { timeout: 15_000 });
}

/** The two ways to reach MettleUp inside `box`; the button opens Help and feedback. */
async function twoWays(page, box) {
  const ways = box.getByTestId('write-to-mettleup');
  await see(ways);
  await expect(ways).toContainText('Need help? Email MettleUp at');
  await expect(ways.getByRole('link', { name: MAIL })).toHaveAttribute('href', `mailto:${MAIL}`);
  await ways.getByTestId('write-open-help').click();
  await expect(page).toHaveURL(/#\/feedback$/);
}

test('R-1207 line 9: Pay MettleUp shows the e-mail link and the button when paying is not ready', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  for (const look of LOOKS) {
    await fresh(page, look, '/settings/mettleup');
    const box = main(page).getByTestId('pay-not-ready');
    await expect(box).toContainText('To pay now, write to MettleUp and we will send you the payment details.');
    await shot(page, look, 'pay-not-ready', box.getByTestId('write-to-mettleup'));
    await twoWays(page, box);
    await see(page.getByRole('heading', { level: 1, name: 'Help and feedback' }));
  }

  // Once in Hinglish.
  await fresh(page, LOOKS[0], '/settings/mettleup', { lang: 'hinglish' });
  const hi = main(page).getByTestId('pay-not-ready').getByTestId('write-to-mettleup');
  await expect(hi.getByRole('button', { name: 'Help aur feedback kholo' })).toHaveCount(1);
  await shot(page, LOOKS[0], 'pay-not-ready-hinglish', hi);

  // The server can take payments, but MettleUp has not added its payment details.
  server.payServer = true;
  for (const look of LOOKS) {
    await fresh(page, look, '/settings/mettleup');
    const box = main(page).getByTestId('pay-not-available');
    await expect(box).toContainText('Write to MettleUp to pay.');
    await shot(page, look, 'pay-not-available', box.getByTestId('write-to-mettleup'));
    await twoWays(page, box);
  }

  // With the details (made up): the small line under the price has a link to the same page.
  server.payTo = { upiId: 'test@upi', payeeName: 'Test Payee', accountName: 'Test Account', accountNumber: '000000000000', ifsc: 'TEST0000000', bankName: 'Test Bank' };
  await fresh(page, LOOKS[0], '/settings/mettleup');
  await expect(main(page)).toContainText('Write to MettleUp from Help and feedback for your total before you pay.');
  const link = main(page).getByRole('link', { name: 'Help and feedback', exact: true });
  await shot(page, LOOKS[0], 'pay-price-line', link);
  await link.click();
  await expect(page).toHaveURL(/#\/feedback$/);
});

test('R-1207 line 9: no branches on the server and no internet: the box Branches still shows both ways', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  for (const look of LOOKS) {
    await fresh(page, look, '/settings');
    const box = main(page).getByTestId('write-to-mettleup');
    await see(box);
    await expect(main(page)).toContainText('Branches are not switched on for your gym yet. Write to MettleUp to switch them on.');
    await page.context().setOffline(true);
    server.disconnect();
    // The panel's own look every 15 seconds finds no internet.
    await wait(page, 16_000);
    await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 15_000 });
    await shot(page, look, 'branches-offline', box);
    await twoWays(page, main(page));
    await expect(main(page)).toContainText('Help and feedback needs the internet');
    await page.context().setOffline(false);
    server.reconnect();
  }
});

test('R-1207 line 13: Branding names the branch it changes; a gym with one branch has no such line', async ({ page }) => {
  const net = new BranchNetwork();
  await net.attach(page.context());
  await fixClock(page, NOW);
  await page.goto('./');
  await see(page.getByRole('button', { name: 'Start demo' }), { timeout: 15_000 });
  await startOnlineGym(page, { gym: 'Shakti Gym' });
  const line = main(page).getByTestId('brand-branch-line');
  const save = main(page).getByRole('button', { name: 'Save', exact: true });
  const branch = page.getByRole('combobox', { name: 'Branch' });

  await fresh(page, LOOKS[0], '/settings/branding');
  await see(save, { timeout: 15_000 });
  await expect(line).toHaveCount(0);

  await fresh(page, LOOKS[0], '/settings');
  const add = main(page).getByRole('button', { name: 'Add a branch' });
  await see(add);
  await add.click();
  const s = sheet(page, 'Add a branch');
  await s.getByLabel('Branch name').fill('Shakti Gym, Vaishali');
  await s.getByRole('button', { name: 'Add branch' }).click();
  await expect(s).toHaveCount(0, { timeout: 15_000 });

  const words = (name) => `This look is for ${name} only. To change the look of another branch, first open that branch at the top of the screen.`;
  for (const look of LOOKS) {
    await fresh(page, look, '/settings/branding');
    await see(save, { timeout: 15_000 });
    await expect(line).toHaveText(words('Shakti Gym'));
    const [over, under] = [await line.boundingBox(), await save.boundingBox()];
    expect(over.y + over.height).toBeLessThanOrEqual(under.y);
    expect(under.y - (over.y + over.height)).toBeLessThan(40);
    // The words are true: with the page at "Save", the list of branches is still at the top.
    await expect(branch).toBeInViewport(); // in-view
    await shot(page, look, 'branding', save);
  }

  await fresh(page, LOOKS[0], '/settings/branding', { lang: 'hinglish' });
  await expect(line).toHaveText('Yeh look sirf Shakti Gym ke liye hai. Doosri branch ka look badalne ke liye, pehle screen ke upar se woh branch kholo.', { timeout: 15_000 });
  await shot(page, LOOKS[0], 'branding-hinglish', line);

  // The other branch: its own name.
  await fresh(page, LOOKS[0], '/');
  await branch.selectOption({ label: 'Shakti Gym, Vaishali' });
  await expect(branch).toHaveValue('g-branch-2', { timeout: 15_000 });
  await fresh(page, LOOKS[0], '/settings/branding');
  await expect(line).toHaveText(words('Shakti Gym, Vaishali'), { timeout: 15_000 });
});

test('R-1207 line 14: Profit says when GST is in it, also after a loss; Settings says the prices then include GST', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await sell(page, { received: '1500' });

  // No GST number when the money was taken: no line.
  await fresh(page, LOOKS[0], '/expenses');
  const profit = tile(page, 'Profit');
  await expect(profit).toContainText('₹1,500');
  await expect(profit).not.toContainText('GST');

  // The gym types its number. The old receipt stays without GST.
  await fresh(page, LOOKS[0], '/settings');
  await main(page).getByLabel('GSTIN (optional)').fill(GSTIN);
  await main(page).getByRole('button', { name: 'Save details' }).click();
  await expect(page.getByText('Saved.', { exact: true })).toHaveCount(1);
  for (const look of LOOKS) {
    await fresh(page, look, '/settings');
    const line = main(page).getByText('If your gym is registered for GST, this number shows on your receipts, and your prices then include GST.');
    await shot(page, look, 'settings-gst', line);
  }
  await fresh(page, LOOKS[0], '/settings', { lang: 'hinglish' });
  await shot(page, LOOKS[0], 'settings-gst-hinglish', main(page).getByText('aur tab aapke prices mein GST shaamil hota hai.'));
  await fresh(page, LOOKS[0], '/expenses');
  await expect(profit).toContainText('₹1,500');
  await expect(profit).not.toContainText('GST');

  // The next sale is a receipt with GST.
  await page.setViewportSize({ width: 390, height: 844 });
  await addMember(page, { name: 'Bharat Singh', phone: '98290 22222' });
  await sell(page, { received: '1500' });
  for (const look of LOOKS) {
    await fresh(page, look, '/expenses');
    await expect(profit).toContainText('₹3,000');
    await expect(profit).toContainText('Includes the GST you collected');
    await expect(profit).not.toContainText('Spent more than collected');
    await shot(page, look, 'profit-gst', profit);
  }

  // More goes out than came in: both facts in one line.
  await main(page).getByRole('button', { name: '+ Add expense' }).first().click();
  const s = sheet(page, 'Add expense');
  await s.getByLabel('Amount').fill('5000');
  await s.getByRole('button', { name: 'Save expense' }).click();
  await expect(s).toHaveCount(0);
  await expect.poll(() => server.rows('expense').length, { timeout: 15_000 }).toBe(1);
  for (const look of LOOKS) {
    await fresh(page, look, '/expenses');
    await expect(profit).toContainText('-₹2,000');
    await expect(profit).toContainText('Spent more than collected. Includes the GST you collected');
    await shot(page, look, 'loss-gst', profit);
  }
  await fresh(page, LOOKS[0], '/expenses', { lang: 'hinglish' });
  await expect(profit).toContainText('Kamai se zyada kharcha hua. Isme aapka liya hua GST bhi hai');
  await shot(page, LOOKS[0], 'loss-gst-hinglish', profit);
});

test('R-1207 line 15: Your growth calls its first number "Fees collected"', async ({ page }) => {
  await openApp(page);
  await startDemo(page);
  for (const look of LOOKS) {
    await fresh(page, look, '/growth');
    const head = page.getByRole('heading', { level: 2, name: 'Fees collected', exact: true });
    await see(head, { timeout: 15_000 });
    await expect(page.getByRole('region', { name: 'Summary' })).toContainText('Fees collected:');
    await expect(main(page)).not.toContainText('Money collected');
    await shot(page, look, 'growth', head);
  }
});

test('Visits: on a small phone the tags stand under the name of the member, and "Undo" stays on the screen', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  await expect.poll(() => server.rows('member').length, { timeout: 15_000 }).toBe(1);
  // She has no plan and checked in with the app: the desk sees two tags in her line.
  const asha = server.rows('member')[0].id;
  const id = `${asha}:app:${TODAY}`;
  server.version += 1;
  server.records.set(`visit:${id}`, {
    k: 'visit', id, x: false, ver: server.version,
    d: { id, gymId: server.gym.gymId, memberId: asha, visitedOn: TODAY, checkedInAt: Date.parse(`${TODAY}T07:10:00+05:30`), source: 'app' },
  });
  for (const look of LOOKS) {
    await fresh(page, look, '/attendance');
    const undo = main(page).getByRole('button', { name: 'Undo check-in for Asha Verma' });
    await see(undo, { timeout: 15_000 });
    await expectFitsPhone(page, `(visits, ${look.size})`);
    const name = await main(page).getByRole('link', { name: 'Asha Verma' }).locator('span').boundingBox();
    const tag = await main(page).getByText('No membership', { exact: true }).first().boundingBox();
    const apart = tag.y >= name.y + name.height - 1 || tag.x >= name.x + name.width;
    expect(apart, `${look.size}: the tag lies on the name`).toBe(true);
    expect(name.height, `${look.size}: the name is on one line`).toBeLessThan(60);
    if (look.size === 'phone') expect(tag.y).toBeGreaterThan(name.y + name.height / 2);
    await shot(page, look, 'visits-tags', undo);
  }
});
