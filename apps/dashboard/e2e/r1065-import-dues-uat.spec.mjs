// R-1065 (22 Dec 2026): importing a member file never makes up dues. The owner's file has a price and nothing about
// paying, so the page asks "Have they paid?" and shows what the import adds to "Fees due" before Add. Pictures go to
// e2e/.results/uat (CI uploads them as "dashboard-uat-pictures"). Today is 17 Oct 2026.
//
//   Asha    Monthly    5 Oct - 4 Nov     1,500   running
//   Bala    Quarterly  1 Sep - 30 Nov    6,000   running
//   Chetan  Monthly    1 Jun - 30 Jun    1,500   ended more than 30 days ago: never a due
//   Divya   Monthly    1 Nov - 30 Nov    1,500   booked, not started
import { mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';

import { expect, test } from '@playwright/test';
import * as XLSX from 'xlsx';

import { chooseFile, expectFitsPhone, freshGym, open, openMember, see, themeByEvents, tile } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const QUESTION = '4 members have a price but nothing paid in your file. Have they paid?';

async function priceOnlyFile(testInfo) {
  const csv = testInfo.outputPath('price-only.csv');
  await writeFile(
    csv,
    [
      'Name,Mobile,Plan,Plan start,Valid till,Plan price',
      'Asha Verma,9829060001,Monthly,05/10/2026,04/11/2026,1500',
      'Bala Iyer,9829060002,Quarterly,01/09/2026,30/11/2026,6000',
      'Chetan Rao,9829060003,Monthly,01/06/2026,30/06/2026,1500',
      'Divya Nair,9829060004,Monthly,01/11/2026,30/11/2026,1500',
      '',
    ].join('\n'),
  );
  return csv;
}

/** The card in both colours, and the whole page once. */
async function shots(page, name) {
  const card = page.getByTestId('r1065-money').locator('xpath=..');
  for (const mode of ['light', 'dark']) {
    await themeByEvents(page, mode);
    await page.waitForTimeout(300);
    await card.screenshot({ path: `${DIR}/${name}-${mode}.png` });
  }
  await page.screenshot({ path: `${DIR}/${name}-page.png`, fullPage: true });
}

test('R-1065 on a phone: the question, "they still owe", who owes, and the same dues after Add', async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  await freshGym(page);
  await chooseFile(page, await priceOnlyFile(testInfo));
  const main = page.getByRole('main');
  const money = page.getByTestId('r1065-money');

  // No paid column in the file: "Yes" is picked, and nobody owes.
  await expect(page.getByTestId('r1065-question')).toContainText(QUESTION);
  await expect(money).toContainText('Marked paid by your answer: ₹10,500.');
  await expect(money).toContainText('This import adds no dues.');
  await expect(page.getByTestId('see-who-r1065')).toHaveCount(0);
  await expectFitsPhone(page, 'on the import review, paid');
  await shots(page, 'r1065-phone-1-paid');

  // "No": the two running plans are dues, the booked one is said apart, the one that ended in June is not owed.
  await page.getByTestId('tile-r1065-paid-owe').tap();
  await expect(money).toContainText('This import adds ₹7,500 in dues for 2 members.');
  await expect(money).toContainText('Booked, not started: ₹1,500.');
  await expect(money).not.toContainText('Marked paid');
  await expect(main).toContainText('Plans that ended more than 30 days ago are not counted as owed.');
  await expect(page.getByTestId('see-who-r1065')).toHaveText('See who');
  await page.getByTestId('see-who-r1065').tap();
  const who = page.getByTestId('who-r1065');
  await expect(who.getByRole('listitem')).toHaveCount(3);
  await expect(page.getByTestId('show-all-r1065')).toHaveCount(0);
  await expect(who).toContainText('Bala Iyer');
  await expect(who).not.toContainText('Chetan Rao');
  await expectFitsPhone(page, 'on the import review, owing');
  await shots(page, 'r1065-phone-2-owe');

  await main.getByRole('button', { name: 'Add 4 members' }).tap();
  await expect(main).toContainText('4 added, 0 skipped');

  // What the page said is what the gym has: 7,500 from 2 members, and nothing collected.
  await open(page, 'Money');
  await page.getByRole('button', { name: 'Dues' }).tap();
  await expect(tile(page, 'Total due')).toContainText('₹7,500');
  await expect(tile(page, 'Total due')).toContainText('2 members');
  await openMember(page, 'Chetan Rao');
  await expect(tile(page, 'Dues')).not.toContainText('₹1,500');
  await expect(main).toContainText('Old plan, price ₹1,500. Not counted as owed.');
  // The owner said he still owes, so the page never says that he paid.
  await expect(tile(page, 'Dues')).toContainText('Nothing due now');
  await expect(main).not.toContainText('Fully paid');
  await expect(main.getByText('Paid', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: `${DIR}/r1065-phone-3-not-chased.png`, fullPage: true });
});

test('R-1065 on a phone: a long list of who owes opens in full with "Show all", and folds again', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const COUNT = 60;
  const csv = testInfo.outputPath('many-owing.csv');
  const rows = Array.from(
    { length: COUNT },
    (_, i) => `Member No${i + 1},98290610${String(i).padStart(2, '0')},Monthly,05/10/2026,04/11/2026,1500`,
  );
  await writeFile(csv, ['Name,Mobile,Plan,Plan start,Valid till,Plan price', ...rows, ''].join('\n'));
  await freshGym(page);
  await chooseFile(page, csv);
  await page.getByTestId('tile-r1065-paid-owe').tap();
  await expect(page.getByTestId('r1065-money')).toContainText('This import adds ₹90,000 in dues for 60 members.');
  const names = page.getByTestId('who-r1065').getByRole('listitem');
  await page.getByTestId('see-who-r1065').tap();
  await expect(names).toHaveCount(20);
  await expect(page.getByTestId('show-all-r1065')).toHaveText('Show all 60');
  await page.getByTestId('show-all-r1065').tap();
  await expect(names).toHaveCount(COUNT);
  await expect(page.getByTestId('show-all-r1065')).toHaveCount(0);
  await expectFitsPhone(page, 'on the import review, every name open');
  await expect(page.getByTestId('see-who-r1065')).toHaveText('Hide who');
  await page.getByTestId('see-who-r1065').tap();
  await expect(names).toHaveCount(0);
});

test('R-1065 on a phone: the answer stays when a column changes, and starts again with another sheet or file', async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  const HEAD = ['Name', 'Mobile', 'Plan', 'Plan start', 'Valid till', 'Plan price', 'Extra'];
  const book = XLSX.utils.book_new();
  for (const [name, rows] of [
    ['Members A', [
      ['Asha Verma', '9829060001', 'Monthly', '05/10/2026', '04/11/2026', '1500', ''],
      ['Bala Iyer', '9829060002', 'Quarterly', '01/09/2026', '30/11/2026', '6000', ''],
    ]],
    ['Members B', [['Esha Jain', '9829060005', 'Monthly', '10/10/2026', '09/11/2026', '1800', '']]],
  ]) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([HEAD, ...rows]), name);
  const twoSheets = testInfo.outputPath('two-sheets.xlsx');
  await writeFile(twoSheets, XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }));

  await freshGym(page);
  await chooseFile(page, twoSheets);
  const money = page.getByTestId('r1065-money');
  const paid = page.getByTestId('tile-r1065-paid-paid');
  const owe = page.getByTestId('tile-r1065-paid-owe');
  const feesPaid = page.getByLabel('Fees paid', { exact: true });
  await expect(paid).toBeChecked();
  await expect(money).toContainText('This import adds no dues.');

  // Not answered yet: with a "Fees paid" column, an empty cell means "not paid". Without it, "Yes" again.
  await feesPaid.selectOption('6');
  await expect(owe).toBeChecked();
  await expect(money).toContainText('This import adds ₹7,500 in dues for 2 members.');
  await feesPaid.selectOption('');
  await expect(paid).toBeChecked();
  await expect(money).toContainText('This import adds no dues.');

  // Answered "No": a changed column keeps his answer.
  await owe.tap();
  await feesPaid.selectOption('6');
  await feesPaid.selectOption('');
  await expect(owe).toBeChecked();
  await expect(money).toContainText('This import adds ₹7,500 in dues for 2 members.');

  // Another sheet is another list: the answer starts again.
  await page.getByLabel('Sheet', { exact: true }).selectOption('1');
  await expect(page.getByTestId('r1065-question')).toContainText('1 member has a price but nothing paid in your file.');
  await expect(paid).toBeChecked();
  await expect(money).toContainText('Marked paid by your answer: ₹1,800.');
  await owe.tap();
  await expect(money).toContainText('This import adds ₹1,800 in dues for 1 member.');

  // Another file too.
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose another file' }).tap();
  await (await chooser).setFiles(await priceOnlyFile(testInfo));
  await expect(page.getByTestId('r1065-question')).toContainText(QUESTION);
  await expect(paid).toBeChecked();
  await expect(money).toContainText('This import adds no dues.');

  // Closed and opened again before Add: nothing came in, and he can pick the file again.
  await page.reload();
  await see(page.getByRole('button', { name: 'Choose file' }));
  await expect(money).toHaveCount(0);
  await open(page, 'Members');
  await expect(page.getByRole('main')).not.toContainText('Asha Verma');
});

test('R-1065 on a phone: a newer file with another balance is said before Add, and on the last page', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const file = async (name, money) => {
    const csv = testInfo.outputPath(name);
    await writeFile(csv, `Name,Mobile,Plan,Plan start,Valid till,Plan price,Amount paid,Balance\nAsha Verma,9829060001,Monthly,05/10/2026,04/11/2026,6000,${money}\n`);
    return csv;
  };
  const LINE = '1 member has a different balance in this file. MettleUp keeps the balance it has now. To use the balance from this file, first undo the earlier import.';
  const main = page.getByRole('main');
  await freshGym(page);
  await chooseFile(page, await file('first.csv', '2000,4000'));
  await expect(page.getByTestId('r1065-money')).toContainText('This import adds ₹4,000 in dues for 1 member.');
  await expect(page.getByTestId('other-balance')).toHaveCount(0);
  await main.getByRole('button', { name: 'Add 1 member' }).tap();
  await expect(main).toContainText('1 added, 0 skipped');

  await open(page, 'Members');
  await chooseFile(page, await file('newer.csv', '6000,0'));
  await see(page.getByTestId('other-balance-undo'));
  await expect(page.getByTestId('other-balance-undo')).toHaveText(LINE);
  await page.getByTestId('see-who-other-balance').tap();
  await expect(page.getByTestId('who-other-balance')).toContainText('In this file: ₹0 · In MettleUp: ₹4,000');
  await expectFitsPhone(page, 'on the import review, another balance');
  await page.screenshot({ path: `${DIR}/r1065-phone-6-other-balance.png`, fullPage: true });
  await main.getByRole('button', { name: 'Add 1 plan and payment' }).tap();
  await expect(page.getByTestId('done-other-balance-undo')).toHaveText(LINE);
  await expect(main).not.toContainText('Everything in this file was here already.');
});

test.describe('on a computer', () => {
  // hasTouch stays on: the shared gym set-up in support.mjs taps. The set-up runs at phone size.
  test.use({ isMobile: false, hasTouch: true });

  test('R-1065 on a computer: "they have paid" leaves nobody owing, and an import is not money collected', async ({ page }, testInfo) => {
    test.setTimeout(150_000);
    await freshGym(page);
    await chooseFile(page, await priceOnlyFile(testInfo));
    await page.setViewportSize({ width: 1280, height: 900 });
    const main = page.getByRole('main');
    const money = page.getByTestId('r1065-money');
    await expect(money).toContainText('This import adds no dues.');
    // Changing the answer and changing it back gives the first numbers again.
    await page.getByTestId('tile-r1065-paid-owe').click();
    await expect(money).toContainText('This import adds ₹7,500 in dues for 2 members.');
    await shots(page, 'r1065-computer-2-owe');
    await page.getByTestId('tile-r1065-paid-paid').click();
    await expect(money).toContainText('This import adds no dues.');
    await expect(money).toContainText('Marked paid by your answer: ₹10,500.');
    await shots(page, 'r1065-computer-1-paid');
    await main.getByRole('button', { name: 'Add 4 members' }).click();
    await expect(main).toContainText('4 added, 0 skipped');

    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, 'Money');
    await page.getByRole('button', { name: 'Dues' }).tap();
    await expect(main).toContainText('Nobody owes money now.');
    await page.getByRole('button', { name: 'Collections' }).tap();
    await page.getByRole('group', { name: 'Period' }).getByRole('button', { name: 'This financial year' }).tap();
    await expect(tile(page, 'Collected')).toContainText('₹0');
    const imported = main.getByText(/ · Imported$/);
    await expect(imported).toHaveCount(4);
    await see(imported.first());
    await see(page.getByTestId('imported-note'));
    await expect(page.getByTestId('imported-note')).toHaveText('Imported receipts are from your old records. They are not in "Collected".');
    await page.screenshot({ path: `${DIR}/r1065-phone-4-collections.png`, fullPage: true });

    // The member's own page says where the receipt came from.
    await openMember(page, 'Asha Verma');
    await see(page.getByTestId('r1065-imported'));
    await expect(page.getByTestId('r1065-imported')).toHaveText('Imported');
    await page.screenshot({ path: `${DIR}/r1065-phone-5-imported-receipt.png`, fullPage: true });
  });
});
