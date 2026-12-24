// R-1099 task 1.2 (design D11), journey XJ8, the owner's steps (admin app, live server): the amount the gym asks for
// is the amount the member sees. Only the run's own throwaway gym A; nobody pays: the UPI ID belongs to no bank, and
// no step opens it or saves a payment.
//   XJ8a  (gym A) Settings: the gym's UPI ID; Plans: "QA Pay plan" at an odd price; a second member, Rohit Other
//   XJ8b  (gym A) Kiran Desk: sold that plan with nothing paid; her page and Collect payment show the exact due;
//         "Send to their app"; the server's answer holds the same amount
// The phone's half: apps/mobile/qa/xj-8-pay.yaml. Rohit's half (he sees no request): xj_server.py pay-none.
import { expect, test } from '@playwright/test';

import { sellSave, sellTo } from '../e2e/support.mjs';
import { addMember, addPlan, open, openAsOwner, sheet, shot, tile } from './support.mjs';

// run-journeys.sh gives the plan and its price to both halves. An odd price: no default anywhere is 1234.
const PLAN = process.env.XJ_PAY_PLAN || 'QA Pay plan';
const RUPEES = process.env.XJ_PAY_RUPEES || '1234';
const ASKED = `₹${Number(RUPEES).toLocaleString('en-IN')}`;
const UPI_ID = 'qa.not.a.real.id@mettleupqa';
const PAYER = 'Kiran Desk'; // the phone's own member since J4
const OTHER = { name: 'Rohit Other', phone: '98765 00012' };

test('XJ8a owner saves the UPI ID, adds the odd-priced plan and a second member', async ({ page }, testInfo) => {
  await openAsOwner(page, 'A');
  await open(page, 'Settings');
  await page.getByLabel('Gym UPI ID (optional)').fill(UPI_ID);
  await page.getByRole('button', { name: 'Save details' }).tap();
  await expect(page.getByText('Saved.', { exact: true })).toBeVisible();
  await addPlan(page, { name: PLAN, price: RUPEES, joining: '0', months: '1' });
  await addMember(page, OTHER);
  await shot(page, testInfo, 'xj8a-second-member');
});

test('XJ8b desk sells the plan unpaid and sends the due to the member app', async ({ page }, testInfo) => {
  await openAsOwner(page, 'A');
  await open(page, 'Members');
  await page.getByRole('main').getByRole('link', { name: new RegExp(PAYER) }).tap();
  await expect(page.getByRole('heading', { name: PAYER, exact: true })).toBeVisible();

  // Her Monthly plan is running and fully paid (XJ4a), so this is a renewal: the odd-priced plan, nothing paid.
  await page.getByRole('button', { name: 'Renew', exact: true }).first().tap();
  const s = sheet(page, 'Renew membership');
  await expect(s).toBeVisible();
  const pick = s.getByRole('radio', { name: PLAN, exact: true });
  await pick.tap();
  await expect(pick).toHaveAttribute('aria-checked', 'true');
  await sellTo(s, 'payment');
  await s.getByTestId('sale-nothing').tap();
  await sellSave(s);
  await expect(s).toBeHidden({ timeout: 30_000 });
  await expect(page.getByText('Membership saved. No money taken yet.')).toBeVisible();

  // The panel's own amount, before anything is asked: the plan's price, on her page and in the sheet. Her new plan
  // starts after the one that runs, so its money is booked, not due yet (R-1186); the desk can still ask for it now.
  await expect(tile(page, 'Dues').filter({ hasText: 'Booked, not started' })).toContainText(ASKED);
  // R-1186: the sheet reads the gym's app members when it opens. The answer decides if the button works and what the
  // line after the tap says, so the test waits for it, as a person at the desk does.
  const listRead = page.waitForResponse((r) => r.url().endsWith('/rpc/owner_app_members') && r.ok(), { timeout: 30_000 });
  await page.getByRole('button', { name: 'Collect payment' }).first().tap();
  const c = sheet(page, 'Collect payment');
  await expect(c).toBeVisible();
  await expect(c).toContainText(`${ASKED} booked, not started`);
  await expect(c.getByRole('button', { name: `Show UPI QR for ${ASKED}`, exact: true })).toBeVisible();
  await shot(page, testInfo, 'xj8b-due');

  await (await listRead).finished();
  const answered = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/pay/request', { timeout: 45_000 });
  await c.getByRole('button', { name: 'Send to their app', exact: true }).tap({ timeout: 30_000 });
  const res = await answered;
  const said = await res.json().catch(() => ({}));
  // A refusal is said in the server's own words: it can be a real fault of the app, never something to step around.
  if (!res.ok() || !said.request) throw new Error(`the server refused the request: ${res.status()} ${said.error ?? said.why ?? 'no reason'}`);
  expect(said.request.amountP).toBe(Number(RUPEES) * 100);
  expect(said.request.status).toBe('open');
  // Both lines are agreed words: the sure one, and the "If" one when the tap came before the list was on the screen.
  // Step 5 proves on her phone that the request reached her.
  const line = c.getByTestId('send-to-app-sent');
  await expect(line).toHaveText(
    /^Sent\. (They see it under My membership in the MettleUp app|If Kiran has the MettleUp app, they see it under My membership)\. Tap Save payment when the money shows\.$/,
  );
  console.log(`CHECK the line after the tap: ${await line.textContent()}`);
  await shot(page, testInfo, 'xj8b-sent');
  await c.getByRole('button', { name: 'Cancel', exact: true }).tap();
  await expect(c).toBeHidden();
  console.log(`CHECK OK A pay request: ${PAYER} asked for ${ASKED}, the panel's own due`);
});
