// UAT WP5b journeys 18 and 19 (INVENTORY O-66, O-67).
//
// J18: the owner imports his old payments list: one row per payment, a "paid so far" running total,
// and two rows for one member. The plans, receipts and dues that come out are checked on screen.
//
// J19: an online import of 600 members when the internet drops after the first batch of 500. The
// words say what was saved; importing the same file again finishes it, and nobody is added twice.
//
// J19b (R-1261): the internet drops when the plans and payments are saved. The page says to undo and to import again; nothing
// of them comes in by itself, and after it each plan and receipt is there once.
import { writeFile } from 'node:fs/promises';

import { expect, test } from '@playwright/test';

import { Refusal, chooseFile, membersFile, expectFitsPhone, freshGym, open, openApp, openMember, see, startOnlineGym, tile, wait } from './support.mjs';

/** One receipt row on a member's page. */
function paymentRow(page, receiptNo) {
  return page
    .getByRole('main')
    .locator('div')
    .filter({ has: page.getByRole('link', { name: new RegExp(receiptNo.replace(/\//g, '\\/')) }) })
    .filter({ hasText: '₹' })
    .last();
}

test('J18 import plans and payments: a payments list with a running total and two rows for one member', async ({ page }, testInfo) => {
  await freshGym(page);
  const csv = testInfo.outputPath('payments.csv');
  await writeFile(
    csv,
    [
      'Name,Mobile,Plan,Plan start,Valid till,Plan price,Amount paid,Payment date',
      // Ravi pays a Rs 6,000 quarter in two goes; the sheet keeps "paid so far": 2,000, then 4,500.
      'Ravi Kumar,9829050001,Quarterly,01/08/2026,31/10/2026,6000,2000,01/08/2026',
      'Ravi Kumar,9829050001,Quarterly,01/08/2026,31/10/2026,6000,4500,01/09/2026',
      'Sita Devi,9829050002,Monthly,05/10/2026,04/11/2026,1500,1500,05/10/2026',
      '',
    ].join('\n'),
  );
  await chooseFile(page, csv);
  await expectFitsPhone(page, 'on the import review');

  // The review: two new members; Ravi's second row is his second payment, not a second member.
  const main = page.getByRole('main');
  await expect(main).toContainText('3 rows: 2 will be added, 1 already members or repeated, 0 with a problem.');
  await expect(main).toContainText('Same member as row 2. This plan and payment are added to them');
  // What the file brings: the money actually paid is Rs 6,000 (Ravi 4,500 so far, Sita 1,500).
  await expect(main).toContainText('2 members come with their plan and its dates (2 plan names).');
  await expect(main).toContainText('Paid in your file: ₹6,000.');
  // R-1065: what Ravi still owes is said before the import; the file says what was paid, so nothing is asked.
  await expect(main).toContainText('This import adds ₹1,500 in dues for 1 member.');
  await expect(page.getByTestId('r1065-question')).toHaveCount(0);
  // R-1244: a file with no birth dates has no line about members under 18.
  await expect(page.getByTestId('import-under-18')).toHaveCount(0);

  await page.getByRole('button', { name: 'Add 2 members' }).tap();
  await expect(main).toContainText('2 added, 0 skipped');
  await expect(main).toContainText('2 plans with their dates · 3 receipts · 2 new plan names added to Plans.');

  // Ravi: one Quarterly plan, two receipts (2,000 on 1 Aug, then the 2,500 more by 1 Sep), Rs 1,500 due.
  await openMember(page, 'Ravi Kumar');
  await expect(tile(page, 'Dues')).toContainText('₹1,500');
  await expect(main).toContainText('1 Aug 2026 → 31 Oct 2026');
  await expect(paymentRow(page, 'IMP/2026-27/0001')).toContainText('₹2,000');
  await expect(paymentRow(page, 'IMP/2026-27/0001')).toContainText('1 Aug 2026');
  await expect(paymentRow(page, 'IMP/2026-27/0002')).toContainText('₹2,500');
  await expect(paymentRow(page, 'IMP/2026-27/0002')).toContainText('1 Sep 2026');
  await expect(main.getByRole('link', { name: /^IMP\// })).toHaveCount(2);

  // Sita: fully paid.
  await openMember(page, 'Sita Devi');
  await expect(tile(page, 'Dues')).toContainText('Fully paid');
  await expect(paymentRow(page, 'IMP/2026-27/0003')).toContainText('₹1,500');

  // Dues: only Ravi, Rs 1,500, owed since 1 Aug (77 days: over 60).
  await open(page, 'Money');
  await page.getByRole('button', { name: 'Dues' }).tap();
  await expect(tile(page, 'Total due')).toContainText('₹1,500');
  await expect(tile(page, 'Total due')).toContainText('1 member');
  await expect(tile(page, 'Over 60 days')).toContainText('₹1,500');
  await expect(main).toContainText('77 days');

  // Collections over this financial year: the three receipts are listed, marked "Imported", and none is money
  // collected in MettleUp (R-1065).
  await page.getByRole('button', { name: 'Collections' }).tap();
  await page.getByRole('group', { name: 'Period' }).getByRole('button', { name: 'This financial year' }).tap();
  await expect(tile(page, 'Collected')).toContainText('₹0');
  await expect(tile(page, 'Collected')).toContainText('0 receipts');
  await expect(main).toContainText('IMP/2026-27/0001');
  await expect(main).toContainText(/Imported/);

  // Plans: the two plan names from the file, at the file's prices.
  await open(page, 'Plans');
  await expect(main.getByText('Quarterly', { exact: true })).toBeVisible();
  await expect(main.getByText('Monthly', { exact: true })).toBeVisible();
  await expect(main).toContainText('₹6,000');
});

test('J18b R-1244 import: one member of the list is under 18; the review says it, and no row is refused', async ({ page }, testInfo) => {
  await freshGym(page);
  const csv = testInfo.outputPath('one-child.csv');
  await writeFile(csv, ['Name,Mobile,Date of birth', 'Aarav Nair,9829050011,14/03/2012', 'Sita Devi,9829050012,02/06/1994', ''].join('\n'));
  await chooseFile(page, csv);
  const main = page.getByRole('main');
  await expect(main).toContainText('2 rows: 2 will be added, 0 already members or repeated, 0 with a problem.');
  await expect(page.getByTestId('import-under-18')).toHaveText('1 member in this file is under 18. Ask their parent or guardian, then add the name on the member’s page.');
  await expectFitsPhone(page, 'on the import review with a member under 18');
  await page.getByRole('button', { name: 'Add 2 members' }).tap();
  await expect(main).toContainText('2 added, 0 skipped');
  // The child is on the list, and their page says that nobody was asked yet.
  await openMember(page, 'Aarav Nair');
  await see(main.getByText('Not asked yet. Add the name with "Edit".'));
});

test('J19 online import: the internet drops after the first 500; the words say what was saved; a retry adds nobody twice', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const server = await openApp(page);
  await startOnlineGym(page);

  const csv = await membersFile(testInfo, 'six-hundred.csv', 600);
  await chooseFile(page, csv);
  await expect(page.getByRole('button', { name: 'Add 600 members' })).toBeVisible();
  // The first batch (500) reaches the server; then the internet drops.
  server.dropAfterCalls('crm_push', 1);
  await page.getByRole('button', { name: 'Add 600 members' }).tap();
  // The panel sends the same batch again twice (1.5 s, then 4 s) before it says so.
  await expect(page.getByText(/^Saving stopped halfway:/)).toBeVisible({ timeout: 30_000 });
  const main = page.getByRole('main');
  await expect(main).toContainText('500 added, 100 skipped');
  await expect(main).toContainText(
    'Saving stopped halfway: Can’t reach the internet. Check the connection and try again. 500 members were saved (up to row 501). The rest may not be saved. When the internet is back, tap “Try again” below, or import the same file again. Members already added are skipped, so nobody is added twice.',
  );
  await expectFitsPhone(page, 'after the import stopped');
  expect(server.rows('member')).toHaveLength(500);

  // The same file again, still without internet: 500 are members now, 100 are still to add.
  await page.getByRole('button', { name: 'Import another file' }).tap();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose file' }).tap();
  await (await chooser).setFiles(csv);
  await expect(main).toContainText('600 rows: 100 will be added, 500 already members or repeated, 0 with a problem.');
  // The internet comes back as the owner taps Add. The panel first sends the batch it kept from the
  // failed try (those 100 land now), then carries on: the 100 read as already members. U-A11: this
  // used to stop with "Saving stopped halfway ... No new members were saved" although all 600 were in.
  server.reconnect();
  await page.getByRole('button', { name: 'Add 100 members' }).tap();
  await expect(main).toContainText('0 added, 600 skipped');
  await expect(page.getByText(/^Saving stopped halfway:/)).toHaveCount(0);
  await expect(main).not.toContainText('No new members were saved');

  // 600 members, each once, here and on the server.
  await page.getByRole('button', { name: 'Open members' }).tap();
  await expect(page.getByText('600 members', { exact: true })).toBeVisible();
  const phones = server.rows('member').map((m) => m.phone);
  expect(phones).toHaveLength(600);
  expect(new Set(phones).size).toBe(600);
  // And still 600 after the next refresh, from the server.
  await wait(page, 16_000);
  await page.reload();
  await open(page, 'Members');
  await expect(page.getByText('600 members', { exact: true })).toBeVisible();
});

test('J19b R-1261 online import: the internet drops at the plans and payments; undo, then the same file again: each receipt once', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const server = await openApp(page);
  await startOnlineGym(page);
  const csv = testInfo.outputPath('payments-online.csv');
  await writeFile(
    csv,
    [
      'Name,Mobile,Plan,Plan start,Valid till,Plan price,Amount paid,Payment date',
      'Ravi Kumar,9829050001,Quarterly,01/08/2026,31/10/2026,6000,2000,01/08/2026',
      'Ravi Kumar,9829050001,Quarterly,01/08/2026,31/10/2026,6000,4500,01/09/2026',
      'Sita Devi,9829050002,Monthly,05/10/2026,04/11/2026,1500,1500,05/10/2026',
      '',
    ].join('\n'),
  );
  const main = page.getByRole('main');
  await chooseFile(page, csv);
  // The members reach the server (one save); then the internet drops for the save of the plans and payments.
  server.dropAfterCalls('crm_push', 1);
  await page.getByRole('button', { name: 'Add 2 members' }).tap();
  await see(main.getByText('Members are saved, but not all their plans and payments. Can’t reach the internet. Check the connection and try again. Tap “Undo this import” below. Then import the same file again, so every payment comes in only once.'), { timeout: 30_000 });
  await expectFitsPhone(page, 'after the plans and payments stopped');
  expect(server.rows('member')).toHaveLength(2);

  // The internet is back and the panel looks again: nothing of the plans and payments comes in by itself.
  server.reconnect();
  await wait(page, 16_000);
  expect([server.rows('membership').length, server.rows('payment').length]).toEqual([0, 0]);

  // What the page said: undo, then the same file again.
  await main.getByText('Undo this import', { exact: true }).tap();
  await page.getByRole('button', { name: 'Yes, undo it' }).tap();
  await see(main.getByText('Import undone: 2 members removed.'), { timeout: 15_000 });
  expect(server.rows('member')).toHaveLength(0);
  await page.getByRole('button', { name: 'Import another file' }).tap();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose file' }).tap();
  await (await chooser).setFiles(csv);
  await page.getByRole('button', { name: 'Add 2 members' }).tap();
  await expect(main).toContainText('2 plans with their dates · 3 receipts · 2 new plan names added to Plans.', { timeout: 15_000 });
  expect(server.rows('member')).toHaveLength(2);
  expect(server.rows('membership')).toHaveLength(2);
  expect(server.rows('payment').map((p) => p.amountP).sort((a, b) => a - b)).toEqual([150_000, 200_000, 250_000]);
});

// R-1367 (A-24): the undo of an import removed people who use the MettleUp app already. Now they stay, and when the panel cannot
// see who uses the app, nothing is removed.
test('R-1367 online import: undo keeps the member who uses the app, and stops when it cannot see that', async ({ page }, testInfo) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  const csv = testInfo.outputPath('members-app.csv');
  await writeFile(csv, ['Name,Mobile', 'Ravi Kumar,9829050001', 'Sita Devi,9829050002', ''].join('\n'));
  const main = page.getByRole('main');
  await chooseFile(page, csv);
  await page.getByRole('button', { name: 'Add 2 members' }).tap();
  await expect(main).toContainText('2 added', { timeout: 15_000 });
  server.inUse = [server.rows('member').find((m) => m.fullName === 'Ravi Kumar').id];

  // The panel cannot see who uses the app: no question, nothing removed, and the words say what to do.
  const answer = server.answer.bind(server);
  let fail = true;
  server.answer = (fn, args) => {
    if (fn === 'owner_people_in_use' && fail) throw new Refusal('Failed to fetch');
    return answer(fn, args);
  };
  const undo = page.getByRole('button', { name: /^Undo the import of/ });
  await undo.tap();
  await see(main.getByText('We could not see which members use the MettleUp app, so nothing was removed. Check the internet, then tap “Undo this import” again.'));
  await expect(page.getByRole('button', { name: 'Yes, undo it' })).toHaveCount(0);
  await expectFitsPhone(page, 'when the undo cannot see who uses the app');
  await page.screenshot({ path: 'e2e/.results/uat/r1367-01-cannot-see.png', fullPage: true });

  // It can see it: Ravi stays, Sita goes.
  fail = false;
  await undo.tap();
  await expect(main).toContainText('This removes what this file added: 1 member. 1 member stays, with their receipts, because the gym or the member uses them (for example the MettleUp app,');
  await expectFitsPhone(page, 'on the question before the undo');
  await page.screenshot({ path: 'e2e/.results/uat/r1367-02-question.png', fullPage: true });
  await page.getByRole('button', { name: 'Yes, undo it' }).tap();
  await expect(main).toContainText('Import undone: 1 member removed.', { timeout: 15_000 });
  expect(server.rows('member').map((m) => m.fullName)).toEqual(['Ravi Kumar']);
  // Nothing of this file is left to take back.
  await expect(undo).toHaveCount(0);

  // The page opened again does not know yet who is in use: a tap says why nothing goes, and the answer stays on the page.
  await page.reload();
  await see(undo, { timeout: 15_000 });
  await undo.tap();
  await see(main.getByText(/^Nothing was removed\. 1 member stays, with their receipts, because the gym or the member uses them/));
  await expect(undo).toHaveCount(0);
  expect(server.rows('member').map((m) => m.fullName)).toEqual(['Ravi Kumar']);
  await page.screenshot({ path: 'e2e/.results/uat/r1367-03-nothing-removed.png', fullPage: true });
});
