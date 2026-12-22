/**
 * F455 (openspec/changes/receipt-shows-plan): the WhatsApp receipt names the plan. Driven like the desk on a phone, with
 * pictures in e2e/.results/uat/f455-*.png and the message as WhatsApp would open it in f455-*.txt.
 *  (a) a part payment: the plan line, the total and "still due on this plan"; the printed sheet says the same balance.
 *  (b) a cancelled receipt has no "Send on WhatsApp".
 *  (c) the "Saved" step after an add with a plan sends the same text as the Receipt screen.
 * Approve on a request paid online: joinpay-uat.spec.mjs (R-528).
 */
import { mkdirSync, writeFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { addMember, expectFitsPhone, formNext, gymWithMonthlyPlan, open, openMember, personSteps, see, sell, sheet, toCheck } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

/** The words WhatsApp opens with, from the link itself. */
async function waText(link, name) {
  const href = await link.getAttribute('href');
  const text = new URL(href).searchParams.get('text') ?? '';
  writeFileSync(`${DIR}/${name}.txt`, text);
  return text.split('\n');
}

test('F455 a part payment: the message names the plan, its total and what is due on it; a cancelled one is not sent', async ({ page }) => {
  await gymWithMonthlyPlan(page);
  await addMember(page, { name: 'Sita Devi', phone: '98290 11111' });
  await sell(page, { received: '1000' });
  await page.getByRole('link', { name: /2026-27\/0001/ }).tap();
  await see(page.getByRole('heading', { name: 'Receipt 2026-27/0001', exact: true }));
  await expectFitsPhone(page, 'on the receipt');
  const send = page.getByRole('link', { name: 'Send on WhatsApp' });
  await see(send);
  const lines = await waText(send, 'f455-part-payment');
  expect(lines[0]).toMatch(/^Hi Sita, we received your ₹1,000 on 17 Oct 2026 \(Cash\)\. Receipt no\. 2026-27\/0001\./);
  expect(lines[0]).not.toContain('Thank you!');
  expect(lines.slice(1, 5)).toEqual([
    'Your plan: Monthly, 17 Oct 2026 to 16 Nov 2026.',
    'Plan total: ₹2,000 (₹1,500 for the plan + ₹500 joining fee).',
    '₹1,000 is still due on this plan.',
    'Pay the rest by Sat, 24 Oct 2026.',
  ]);
  expect(lines[5]).toBe('Thank you!');
  // still works: the printed receipt says the same dates and balance.
  const paper = page.locator('.print-sheet');
  await expect(paper).toContainText('17 Oct 2026 to 16 Nov 2026');
  await expect(paper).toContainText('Balance on this membership as on 17 Oct 2026: ₹1,000 of ₹2,000');
  await expect(paper).toContainText('Pay the rest by Sat, 24 Oct 2026');
  await page.screenshot({ path: `${DIR}/f455-receipt-part-payment.png`, fullPage: true });

  // (b) cancelled: nothing to send.
  await openMember(page, 'Sita Devi');
  await page.getByRole('main').getByRole('button', { name: 'Cancel receipt' }).first().tap();
  const s = page.getByRole('dialog');
  await see(s);
  await s.getByRole('textbox').first().fill('Typed twice');
  await s.getByRole('button', { name: 'Cancel receipt' }).tap();
  await expect(s).toHaveCount(0);
  await page.getByRole('link', { name: /2026-27\/0001/ }).tap();
  await expect(page.locator('.print-sheet')).toContainText('CANCELLED');
  await expect(page.getByRole('link', { name: 'Send on WhatsApp' })).toHaveCount(0);
});

test('F455 the "Saved" step sends the same text as the Receipt screen', async ({ page }) => {
  await gymWithMonthlyPlan(page);
  await open(page, 'Members');
  await page.getByRole('button', { name: '+ Add member' }).first().tap();
  const s = sheet(page, 'Add member');
  await personSteps(s, { name: 'Riya Sharma', phone: '98290 41122' });
  await s.getByRole('radio', { name: 'Monthly' }).tap();
  await formNext(s);
  await s.getByTestId('sale-full').tap();
  await toCheck(s);
  await s.getByTestId('member-form-save').tap();
  const saved = page.getByTestId('r995-saved');
  await see(saved, { timeout: 15_000 });
  const fromSaved = await waText(saved.getByTestId('r978-joined-whatsapp'), 'f455-saved-step');
  expect(fromSaved).toContain('Your plan: Monthly, 17 Oct 2026 to 16 Nov 2026.');
  expect(fromSaved).toContain('Plan total: ₹2,000 (₹1,500 for the plan + ₹500 joining fee).');
  expect(fromSaved.join('\n')).not.toContain('still due');
  await page.screenshot({ path: `${DIR}/f455-saved-step.png`, fullPage: true });
  await saved.getByTestId('r978-joined-receipt').tap();
  const send = page.getByRole('link', { name: 'Send on WhatsApp' });
  await see(send);
  expect(await waText(send, 'f455-saved-step-receipt')).toEqual(fromSaved);
});
