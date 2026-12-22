/**
 * F470 brainstorm (lab branch only): real pictures of the member's receipt as it is today and of 3 options, each on the
 * hard cases: part payment with a discount and a joining fee, PT pack, cancelled, no logo with a very long name, paid in
 * full. Phone (360 wide) as PNG and A4 paper as PDF, in e2e/.results/uat/f470-*. All names and numbers are made up.
 */
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, TODAY, expectFitsPhone, openApp, see, startOnlineGym } from './support.mjs';

// A try-out round keeps only the tryout-code folder, so the pictures go there.
const DIR = process.env.GITHUB_WORKSPACE ? `${process.env.GITHUB_WORKSPACE}/tryout-code/f470` : 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const LOGO = `data:image/png;base64,${readFileSync(new URL('./fixtures/logo-white-box.png', import.meta.url)).toString('base64')}`;

const at = NOW.getTime();
const row = (id, d) => ({ id, gymId: 'g-online', createdAt: at, updatedAt: at, ...d });
const member = (id, fullName, phone) => ['member', row(id, { fullName, phone, gender: 'female', email: null, dateOfBirth: null, address: null, batch: null, notes: null, photoUri: null, joinedOn: '2026-10-17', archived: false, emergencyName: null, emergencyPhone: null })];
const term = (id, memberId, d) => ['membership', row(id, { memberId, planId: 'pl1', planName: 'Monthly', priceP: 150000, listPriceP: 150000, joiningFeeP: 0, startsOn: '2026-10-17', endsOn: '2026-11-16', cancelled: false, notes: null, soldBy: null, soldByName: 'Sunita Verma', ...d })];
const pay = (id, memberId, membershipId, receiptNo, d) => ['payment', row(id, { memberId, membershipId, receiptNo, amountP: 150000, method: 'upi', paidOn: '2026-10-17', reference: null, note: null, voided: false, voidReason: null, collectedBy: null, collectedByName: 'Sunita Verma', ...d })];

const ROWS = [
  member('m1', 'Sita Devi', '+919829011111'),
  term('t1', 'm1', { planName: 'Quarterly', priceP: 400000, listPriceP: 450000, joiningFeeP: 50000, endsOn: '2027-01-16', dueOn: '2026-10-31' }),
  pay('p0', 'm1', 't1', '2026-27/0041', { amountP: 100000, method: 'cash', paidOn: '2026-10-16' }),
  pay('part', 'm1', 't1', '2026-27/0042', { amountP: 200000, reference: 'UPI 4411 2093' }),
  member('m2', 'Riya Sharma', '+919829011112'),
  term('t2', 'm2', { planName: 'Yearly', priceP: 1200000, listPriceP: 1200000, joiningFeeP: 0, endsOn: '2027-10-16' }),
  pay('full', 'm2', 't2', '2026-27/0043', { amountP: 1200000, method: 'card' }),
  member('m3', 'Kabir Rao', '+919829011113'),
  term('t3', 'm3', { planName: 'PT 12 sessions', ptSessions: 12, trainer: 'Rohit Meena', priceP: 600000, listPriceP: 600000, endsOn: '2026-12-16' }),
  pay('pt', 'm3', 't3', '2026-27/0044', { amountP: 600000, method: 'cash' }),
  pay('void', 'm2', 't2', '2026-27/0045', { amountP: 1200000, voided: true, voidReason: 'Entered twice' }),
  member('m4', 'Venkata Naga Lakshmi Subramaniam Iyer', '+919829011114'),
  term('t4', 'm4', { planName: 'Half-yearly couple plan with steam and locker', priceP: 1100000, listPriceP: 1300000, joiningFeeP: 100000, endsOn: '2027-04-16', dueOn: '2026-11-01' }),
  pay('long', 'm4', 't4', '2026-27/0046', { amountP: 700000, reference: 'HDFC0001234567890123' }),
];
const LONG_GYM = 'Shree Balaji Fitness and Wellness Centre for Men and Women, Vaishali Nagar';

const ADDRESS = '12, MI Road, Jaipur 302001';
const LONG_ADDRESS = 'Second floor, Plot 114-115, Amrapali Circle, opposite the main bus stand, Vaishali Nagar, Jaipur, Rajasthan 302021';
const find = (kind, id) => ROWS.find(([k, d]) => k === kind && d.id === id)?.[1] ?? null;

async function keep(page, name) {
  const paper = page.locator('.print-sheet');
  await see(paper, { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await paper.screenshot({ path: `${DIR}/f470-${name}-phone.png` });
  await page.pdf({ path: `${DIR}/f470-${name}-a4.pdf`, format: 'A4', margin: { top: '14mm', right: '14mm', bottom: '14mm', left: '14mm' } });
  return paper.innerText();
}

test.describe('F470 pictures', () => {
  test.use({ viewport: { width: 360, height: 800 } });

  for (const look of ['a', 'b', 'c']) {
    test(`option ${look} on every hard case`, async ({ page }) => {
      for (const id of ['part', 'full', 'pt', 'void', 'long']) {
        const payment = find('payment', id);
        const long = id === 'long';
        const data = {
          gym: { gymId: 'g-online', joinCode: 'QA0002', name: long ? LONG_GYM : 'Shakti Gym', phone: '+919829099999', address: long ? LONG_ADDRESS : ADDRESS, gstin: null, createdAt: 0 },
          payment,
          member: find('member', payment.memberId),
          membership: find('membership', payment.membershipId),
          memberPayments: ROWS.filter(([k, d]) => k === 'payment' && d.memberId === payment.memberId).map(([, d]) => d),
          today: TODAY,
          brand: long ? null : { logoUrl: LOGO, bg: '#FFFFFF' },
        };
        await page.goto(`/?look=${look}`);
        await page.evaluate((d) => localStorage.setItem('f470', JSON.stringify(d)), data);
        await page.reload();
        await expect(page.getByTestId(`receipt-look-${look}`)).toHaveCount(1, { timeout: 15_000 });
        await expect(page.getByTestId('look-logo')).toHaveCount(long ? 0 : 1);
        await expectFitsPhone(page, `on option ${look} ${id}`);
        const words = await keep(page, `${look}-${id}`);
        const must = {
          part: ['₹2,000', '17 Oct 2026', 'Quarterly', '16 Jan 2027', '₹1,500', '31 Oct 2026', '2026-27/0042', 'Sunita Verma', 'Shakti Gym', 'MI Road', '98290 99999', '₹500', 'UPI 4411 2093'],
          full: ['₹12,000', 'Yearly', '16 Oct 2027', '2026-27/0043'],
          pt: ['PT 12 sessions', 'Rohit Meena', '₹6,000', '16 Dec 2026'],
          void: ['Cancelled', 'Entered twice', '2026-27/0045'],
          long: ['Vaishali Nagar', '₹7,000', '₹5,000', '1 Nov 2026'],
        }[id];
        for (const w of must) expect(words, `${look} ${id}: ${w}`).toContain(w);
      }
    });
  }

  // Today's receipt, in the real panel, from the same rows.
  test('the receipt as it is today', async ({ page }) => {
    const server = await openApp(page);
    await startOnlineGym(page);
    for (const [k, d] of ROWS) {
      server.version += 1;
      server.records.set(`${k}:${d.id}`, { k, id: d.id, x: false, ver: server.version, d });
    }
    await page.reload();
    await page.evaluate(() => { window.location.hash = '/settings'; });
    await see(page.getByLabel('Phone', { exact: true }), { timeout: 15_000 });
    await page.getByLabel('Phone', { exact: true }).fill('98290 99999');
    await page.getByLabel('Address').fill(ADDRESS);
    await page.getByRole('button', { name: 'Save details' }).tap();
    await see(page.getByText('Saved.'));
    for (const id of ['part', 'pt', 'void']) {
      await page.evaluate((x) => { window.location.hash = `/receipts/${x}`; }, id);
      await expect(page.locator('.print-sheet')).toContainText(find('payment', id).receiptNo, { timeout: 15_000 });
      await keep(page, `today-${id}`);
    }
  });
});
