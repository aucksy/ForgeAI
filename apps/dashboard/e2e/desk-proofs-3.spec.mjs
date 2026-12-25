// desk-proofs-3: parts of the desk plans R-829 and R-1204 that only a screen proves and that no test had yet.
// The gym panel against the pretend gym server, on a phone of 360 x 800 in dark. Made-up people only.
// Pictures go to e2e/.results/uat/desk-proofs-3-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { BranchNetwork } from './branchNet.mjs';
import { NOW, deskSaves, expectFitsPhone, fixClock, open, openApp, see, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('forgeai.theme.v1', 'dark'));
});

const DAYS = ['2026-10-15', '2026-10-16', '2026-10-17'];
const main = (page) => page.getByRole('main');
const small = (page) => page.setViewportSize({ width: 360, height: 800 });
const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);

async function shot(page, name) {
  await expectFitsPhone(page, name);
  await page.screenshot({ path: `${DIR}/desk-proofs-3-${name}.png`, animations: 'disabled' });
}

/** An online gym with Riya, who comes with FITPASS, and one visit by QR on each day of DAYS. */
async function gymWithRiya(page) {
  const server = await openApp(page);
  await startOnlineGym(page);
  const gymId = server.gym.gymId;
  server.version += 1;
  const put = (k, id, d) => server.records.set(`${k}:${id}`, { k, id, d, x: false, ver: server.version });
  put('member', 'riya', {
    id: 'riya', gymId, fullName: 'Riya Shah', phone: '+919829044444', email: null, gender: null, dateOfBirth: null, address: 'Old street',
    emergencyName: null, emergencyPhone: null, joinedOn: '2026-10-15', photoUri: null, notes: null, archived: false,
    passCompany: 'FITPASS', passSince: '2026-10-15', createdAt: 1, updatedAt: 1,
  });
  for (const day of DAYS) {
    put('visit', `qr-${day}`, { id: `qr-${day}`, gymId, memberId: 'riya', visitedOn: day, checkedInAt: Date.parse(`${day}T07:00:00+05:30`), source: 'app' });
  }
  await small(page);
  return server;
}

/** Riya's page, read again from the server, with Edit member open. */
async function editRiya(page) {
  await go(page, '/members/riya');
  await page.reload();
  await see(page.getByRole('heading', { name: 'Riya Shah', exact: true }), { timeout: 15_000 });
  await page.getByRole('button', { name: 'Edit', exact: true }).tap();
  const edit = sheet(page, 'Edit member');
  await see(edit.getByLabel('Full name'));
  return {
    edit,
    pass: edit.getByRole('checkbox', { name: 'Comes with a pass (FITPASS, cultpass and others)' }),
    box: edit.getByTestId('r829-move-earlier'),
    pick: (company) => edit.getByRole('group', { name: 'Pass company' }).getByRole('button', { name: company, exact: true }).tap(),
  };
}

test('R-829 proof: the pass is switched off and on while the box is ticked: the box is empty again', async ({ page }) => {
  await gymWithRiya(page);
  const { pass, box, pick } = await editRiya(page);
  await pick('cultpass');
  await see(box);
  await box.getByRole('checkbox').check();
  await pass.uncheck();
  await expect(box).toHaveCount(0);
  await pass.check();
  await pick('cultpass');
  await see(box);
  await expect(box.getByRole('checkbox')).not.toBeChecked();
});

test('R-829 proof: the page is closed before the save: nothing is sent, and the member and the visits stay', async ({ page }) => {
  const server = await gymWithRiya(page);
  const { edit, box, pick } = await editRiya(page);
  const before = structuredClone(server.records.get('member:riya').d);
  const visits = structuredClone(server.rows('visit'));
  const sent = deskSaves(server);
  await edit.getByLabel('Address (optional)').fill('New street');
  await pick('cultpass');
  await see(box);
  await box.getByRole('checkbox').check();

  const again = await editRiya(page); // the page is loaded new: what was typed is gone
  await expect(again.edit.getByLabel('Address (optional)')).toHaveValue('Old street');
  await expect(again.edit.getByRole('group', { name: 'Pass company' }).getByRole('button', { name: 'FITPASS', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(again.box).toHaveCount(0);
  expect(deskSaves(server)).toBe(sent);
  expect(server.records.get('member:riya').d).toEqual(before);
  expect(server.rows('visit')).toEqual(visits);
});

test('R-829 proof: the earlier visits are moved: the Excel file has each visit with the new company', async ({ page }) => {
  const server = await gymWithRiya(page);
  const { edit, box, pick } = await editRiya(page);
  await pick('cultpass');
  await see(box);
  await box.getByRole('checkbox').check();
  await edit.getByRole('button', { name: 'Save changes' }).tap();
  await expect(edit).toBeHidden();
  await see(page.getByText('Saved. 2 FITPASS visits moved to cultpass.'));
  await expect.poll(() => server.records.get('member:riya').d.passCompany).toBe('cultpass');

  await go(page, '/attendance/pass');
  const table = main(page).getByRole('table', { name: 'Visits by pass company' });
  await see(table);
  await expect(table.getByRole('row')).toHaveCount(2); // the head and one company
  const [file] = await Promise.all([page.waitForEvent('download'), main(page).getByRole('button', { name: 'Download Excel file' }).tap()]);
  const lines = readFileSync(await file.path(), 'utf8').split(/\r\n/).filter(Boolean);
  expect(lines.slice(1).sort()).toEqual(DAYS.map((day) => `${day},cultpass,Riya Shah,91 98290 44444,MettleUp app QR`));
});

test('R-1204 proof: typed for one branch and not saved, then another branch is opened: each branch keeps its own details', async ({ page }) => {
  const net = new BranchNetwork();
  await net.attach(page.context());
  await fixClock(page, NOW);
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Start demo' })).toBeVisible();
  await startOnlineGym(page, { gym: 'Shakti Gym' });

  // The second branch, made in Settings.
  await open(page, 'Settings');
  await main(page).getByRole('button', { name: 'Add a branch' }).tap();
  const add = sheet(page, 'Add a branch');
  await add.getByLabel('Branch name').fill('Shakti Gym, Vaishali');
  await add.getByRole('button', { name: 'Add branch' }).tap();
  await expect(add).toBeHidden();
  await small(page);

  const upi = page.getByLabel('Gym UPI ID (optional)');
  const address = page.getByLabel('Address', { exact: true });
  const save = page.getByRole('button', { name: 'Save details' });
  const branch = page.getByRole('banner').getByRole('combobox', { name: 'Branch' });
  const gym = (i) => net.servers[i].records.get('gym:gym')?.d ?? {};
  const openBranch = async (label) => {
    await branch.selectOption({ label });
    await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15_000 });
    await go(page, '/settings');
    await see(upi, { timeout: 15_000 });
  };

  await go(page, '/settings');
  await see(upi, { timeout: 15_000 });
  await upi.fill('first@okhdfc');
  await save.click();
  await expect.poll(() => gym(0).upiId).toBe('first@okhdfc');

  // Typed for the first branch, not saved. The second branch does not show it, and does not save it.
  await upi.fill('typed@okhdfc');
  await address.fill('Typed street');
  await openBranch('Shakti Gym, Vaishali');
  await expect(upi).not.toHaveValue('typed@okhdfc');
  await expect(address).not.toHaveValue('Typed street');
  await shot(page, 'other-branch');
  const shown = await upi.inputValue();
  await address.fill('Second street');
  await save.click();
  await expect.poll(() => gym(1).address).toBe('Second street');
  expect(gym(1).upiId ?? '').toBe(shown);
  expect(gym(0)).toMatchObject({ upiId: 'first@okhdfc' });
  expect(gym(0).address ?? '').not.toBe('Second street');

  // Back: the first branch has what was saved for it.
  await openBranch('Shakti Gym');
  await expect(upi).toHaveValue('first@okhdfc');
  await expect(address).not.toHaveValue('Second street');
  await expect(address).not.toHaveValue('Typed street');
});
