/**
 * F470 (openspec/changes/receipt-payment-first): the receipt's paper, "Two cards" (his pick, 22 Dec 2026): the payment,
 * the membership, then the small details. The real panel, a gym on our server with a logo, made-up people. Every case: the words, the order, no
 * sideways scroll at 360 wide, every label on one line, and exactly one A4 page. Pictures: e2e/.results/uat/f470-*.
 */
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, OWNER, expectFitsPhone, openApp, see, sheet, startOnlineGym, wait } from './support.mjs';

// A try-out round (lab/) keeps only its tryout-code folder.
const DIR = process.env.GITHUB_REF_NAME?.startsWith('lab/') ? `${process.env.GITHUB_WORKSPACE}/tryout-code/f470` : 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const PNG = readFileSync(new URL('./fixtures/logo-white-box.png', import.meta.url));
// Our own picture store: the panel's safety rule (img-src in public/_headers, and LOGO_URL_RE) blocks any other address.
const LOGO = `https://hdxzqbdiokjklnypfisq.supabase.co/storage/v1/object/public/gym-logos/${'a1b2c3d4'.repeat(6)}/shakti.png`;
// 58 letters: the panel keeps at most 60 of a gym's name.
const LONG_GYM = 'Shree Balaji Fitness and Wellness Centre for Men and Women';
const LONG_ADDRESS = 'Second floor, Plot 114-115, Amrapali Circle, opposite the main bus stand, Vaishali Nagar, Jaipur, Rajasthan 302021';

const at = NOW.getTime();
const row = (id, d) => ({ id, gymId: 'g-online', createdAt: at, updatedAt: at, ...d });
const member = (id, fullName, phone) => ['member', row(id, { fullName, phone, gender: 'female', email: null, dateOfBirth: null, address: null, batch: null, notes: null, photoUri: null, joinedOn: '2026-10-17', archived: false, emergencyName: null, emergencyPhone: null })];
const term = (id, memberId, d) => ['membership', row(id, { memberId, planId: 'pl1', planName: 'Monthly', priceP: 150000, listPriceP: 150000, joiningFeeP: 0, startsOn: '2026-10-17', endsOn: '2026-11-16', cancelled: false, notes: null, soldBy: null, soldByName: 'Sunita Verma', ...d })];
const pay = (id, memberId, membershipId, no, d) => ['payment', row(id, { memberId, membershipId, receiptNo: `2026-27/${no}`, amountP: 150000, method: 'upi', paidOn: '2026-10-17', reference: null, note: null, voided: false, voidReason: null, collectedBy: null, collectedByName: 'Sunita Verma', gstinAtSale: null, ...d })];
/** The registered gym of gst.spec.mjs, made up. */
const GSTIN = /const GSTIN = '([^']+)'/.exec(readFileSync(new URL('./gst.spec.mjs', import.meta.url), 'utf8'))[1];

const ROWS = [
  member('m1', 'Sita Devi', '+919829011111'),
  term('t1', 'm1', { planName: 'Quarterly', priceP: 400000, listPriceP: 450000, joiningFeeP: 50000, endsOn: '2027-01-16', dueOn: '2026-10-31', discountReason: 'Friend or family' }),
  pay('p0', 'm1', 't1', '0041', { amountP: 100000, method: 'cash', paidOn: '2026-10-16' }),
  pay('part', 'm1', 't1', '0042', { amountP: 200000, reference: 'UPI 4411 2093' }),
  member('m2', 'Riya Sharma', '+919829011112'),
  term('t2', 'm2', { planName: 'Yearly', priceP: 1200000, listPriceP: 1200000, endsOn: '2027-10-16' }),
  pay('full', 'm2', 't2', '0043', { amountP: 1200000, method: 'card', reference: '4411' }),
  pay('void', 'm2', 't2', '0045', { amountP: 1200000, voided: true, voidReason: 'Entered twice' }),
  member('m3', 'Kabir Rao', '+919829011113'),
  term('t3', 'm3', { planName: 'PT 12 sessions', ptSessions: 12, trainer: 'Rohit Meena', priceP: 600000, listPriceP: 600000, endsOn: '2026-12-16' }),
  pay('pt', 'm3', 't3', '0044', { amountP: 600000, method: 'cash' }),
  member('m4', 'Venkata Naga Lakshmi Subramaniam Iyer', '+919829011114'),
  term('t4', 'm4', { planName: 'Half-yearly couple plan with steam and locker', priceP: 1100000, listPriceP: 1300000, joiningFeeP: 100000, endsOn: '2027-04-16', dueOn: '2026-11-01' }),
  pay('long', 'm4', 't4', '0046', { amountP: 700000, reference: 'HDFC0001234567890123' }),
  member('m5', 'Asha Verma', '+919829011115'),
  term('t5', 'm5', { cancelled: true }),
  pay('stopped', 'm5', 't5', '0047', { amountP: 50000 }),
  pay('noplan', 'm5', null, '0048', { amountP: 70000, method: 'other' }),
  member('m6', 'Om Prakash', '+919829011116'),
  term('t6', 'm6', {}),
  pay('over', 'm6', 't6', '0049', { amountP: 100000 }),
  pay('over2', 'm6', 't6', '0050', { amountP: 100000 }),
  member('m7', 'Pooja Rani', '+919829011117'),
  term('t7', 'm7', { priceP: 400000, listPriceP: 450000, joiningFeeP: 50000, endsOn: '2026-11-26', dueOn: '2026-10-31', notes: '+7 days (Freeze - medical): 2026-11-16 -> 2026-11-23\n+3 days (Gift - extra days): 2026-11-23 -> 2026-11-26' }),
  pay('gst', 'm7', 't7', '0051', { amountP: 200000, method: 'bank', gstinAtSale: GSTIN, reference: 'UTR 9001', note: 'Paid at the branch near the bus stand, the member will bring the company letter for the rest of the amount before the pay-by day' }),
  // What renewPay.ts saves for a renewal the member paid by UPI in the app.
  member('m8', 'Neha Joshi', '+919829011118'),
  term('t8', 'm8', {}),
  pay('renewal', 'm8', 't8', '0053', { reference: 'UPI', note: 'Renewed in the app, paid by UPI, checked at the desk' }),
  // An Excel import: another row of "Basic" had a higher price, so its list price is not a price the gym gave a discount on.
  member('m10', 'Lata Devi', '+919829011120'),
  term('t10', 'm10', { planName: 'Basic', priceP: 150000, listPriceP: 1200000, importId: 'imp-1' }),
  pay('imported', 'm10', 't10', '0039', { method: 'other', importId: 'imp-1' }),
  member('m9', 'Imran Khan', '+919829011119'),
  term('t9', 'm9', {}),
  pay('gstvoid', 'm7', 't7', '0052', { amountP: 100000, gstinAtSale: GSTIN, voided: true, voidReason: 'Wrong amount' }),
];

const paper = (page) => page.getByTestId('receipt-paper');

async function gym(page, { logo = LOGO, broken = false, name = OWNER.gym } = {}) {
  await page.context().route(LOGO, (r) => (broken ? r.abort() : r.fulfill({ body: PNG, contentType: 'image/png' })));
  const server = await openApp(page);
  await startOnlineGym(page, { gym: name });
  for (const [k, d] of ROWS) {
    server.version += 1;
    server.records.set(`${k}:${d.id}`, { k, id: d.id, x: false, ver: server.version, d });
  }
  if (logo) server.brand = { accent: null, bg: '#FFFFFF', logoUrl: logo };
  await page.reload();
  return server;
}

async function saveGym(page, address) {
  await page.evaluate(() => { window.location.hash = '/settings'; });
  await see(page.getByLabel('Phone', { exact: true }), { timeout: 15_000 });
  await page.getByLabel('Phone', { exact: true }).fill('98290 99999');
  await page.getByLabel('Address').fill(address);
  await page.getByRole('button', { name: 'Save details' }).tap();
  await see(page.getByText('Saved.'));
}

/** Opens one receipt, checks what every receipt must hold, and keeps its phone picture and its A4 page. */
async function receipt(page, id, name = id) {
  await page.evaluate((x) => { window.location.hash = `/receipts/${x}`; }, id);
  const p = paper(page);
  await expect(p).toContainText(ROWS.find(([k, d]) => k === 'payment' && d.id === id)[1].receiptNo, { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  await expectFitsPhone(page, `on receipt ${name}`);
  // Every label on one line: a broken "Plan / name" was a fault of the first pictures.
  const broken = await p.locator('dt').evaluateAll((els) => els.filter((e) => e.getClientRects().length && e.getBoundingClientRect().height > 1.6 * parseFloat(getComputedStyle(e).lineHeight)).map((e) => e.textContent));
  expect(broken, `labels on two lines on receipt ${name}`).toEqual([]);
  // A tall screen for the picture only: on a short one the panel's top and bottom bars cover parts of the paper.
  const screen = page.viewportSize();
  await page.setViewportSize({ width: screen.width, height: 2400 });
  await p.screenshot({ path: `${DIR}/f470-${name}-phone.png` });
  await page.setViewportSize(screen);
  const pdf = await page.pdf({ path: `${DIR}/f470-${name}-a4.pdf`, format: 'A4', margin: { top: '14mm', right: '14mm', bottom: '14mm', left: '14mm' } });
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)?.length, `A4 pages of receipt ${name}`).toBe(1);
  return p;
}

/** The words stand in this order on the paper. */
async function inOrder(p, words) {
  const text = (await p.textContent()) ?? '';
  let from = 0;
  for (const w of words) {
    const i = text.indexOf(w, from);
    expect(i, `"${w}" after "${text.slice(Math.max(0, from - 40), from)}" in: ${text}`).toBeGreaterThanOrEqual(0);
    from = i + w.length;
  }
}

test.describe('F470 the receipt is two cards', () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test('every kind of receipt: the words, the order, one page', async ({ page }) => {
    test.slow();
    await gym(page);
    await saveGym(page, '12, MI Road, Jaipur 302001');

    let p = await receipt(page, 'part');
    await see(p.getByTestId('receipt-logo').locator('img'));
    await inOrder(p, [OWNER.gym, 'Receipt 2026-27/0042 for Sita Devi', 'Payment received₹2,00017 Oct 2026, by UPI', '₹3,000paid of ₹4,500', '₹1,500 dueby Sat, 31 Oct 2026', 'MembershipQuarterly', 'Starts17 Oct 2026', 'Ends16 Jan 2027', 'Details', 'Plan total₹4,500 − ₹500 discount + ₹500 joining fee = ₹4,500', 'Paid on other receipts₹1,000', 'Received bySunita Verma', 'Payment referenceUPI 4411 2093', 'Member’s mobile+91 98290 11111', 'Amount in wordsRupees Two Thousand Only', '12, MI Road, Jaipur 302001', '98290 99999', 'Valid without a signature.', 'Made with MettleUp']);
    // The bar says the same as its two amounts: 3,000 of 4,500.
    const bar = await p.evaluate((el) => { const b = el.querySelector('.rcpt-bar'); return b.firstElementChild.getBoundingClientRect().width / b.clientWidth; });
    expect(bar).toBeGreaterThan(0.64);
    expect(bar).toBeLessThan(0.68);
    // Must NOT be on the paper: the reason of the discount (it is the gym's own), and any tax words with no GSTIN.
    await expect(p).not.toContainText('Friend or family');
    await expect(p).not.toContainText(/GST|Total received|Tax invoice/);
    await expect(p.getByTestId('receipt-tax')).toHaveCount(0);
    // The staff-only box names the reason on the plan's first receipt, under the paper and never on it.
    await expect(page.getByTestId('r995-staff-reason')).toHaveCount(0);
    p = await receipt(page, 'p0', 'part-first');
    await expect(page.getByTestId('r995-staff-reason')).toContainText('Friend or family');
    await expect(p).not.toContainText('Friend or family');

    p = await receipt(page, 'full');
    await expect(p.getByTestId('receipt-due')).toHaveText('Paid in full');
    await inOrder(p, ['₹12,000', 'by card', 'Paid in full', 'Yearly', 'Card ending4411']);
    await expect(p).not.toContainText('Payment reference');

    p = await receipt(page, 'renewal');
    await inOrder(p, ['₹1,500', 'by UPI', 'Paid in full', 'NoteRenewed in the app, paid by UPI, checked at the desk']);
    await expect(p).not.toContainText('Payment reference');

    p = await receipt(page, 'pt');
    await inOrder(p, ['₹6,000', '17 Oct 2026, by cash', 'Paid in full', 'Personal trainingPT 12 sessions', '12 sessions, Trainer: Rohit Meena', 'Starts17 Oct 2026', 'Ends16 Dec 2026']);

    p = await receipt(page, 'void');
    await inOrder(p, ['Cancelled: this receipt does not count', 'Reason: Entered twice', 'Payment cancelled₹12,000', '17 Oct 2026, by UPI', 'Yearly', 'Computer-generated receipt.']);
    await expect(p.getByTestId('receipt-due')).toHaveCount(0);
    for (const never of ['Valid without a signature', 'Payment received', 'Paid in full', 'paid of']) await expect(p).not.toContainText(never);

    p = await receipt(page, 'stopped');
    await inOrder(p, ['This plan was cancelled.', 'Starts', 'Plan total₹1,500', 'Not paid (plan cancelled)₹1,000']);
    await expect(p.getByTestId('receipt-due')).toHaveCount(0);

    p = await receipt(page, 'noplan');
    await inOrder(p, ['Payment received₹700', '17 Oct 2026']);
    await expect(p.getByTestId('receipt-due')).toHaveCount(0);
    await expect(p.getByTestId('receipt-plan')).toHaveCount(0);
    await expect(p).not.toContainText('another method');

    p = await receipt(page, 'imported');
    await inOrder(p, ['Payment received₹1,500', '17 Oct 2026', 'Paid in full', 'Basic']);
    await expect(p).not.toContainText(/discount|another method/);
    await page.evaluate(() => { window.location.hash = '/members/m10'; });
    await see(page.getByRole('heading', { name: 'Lata Devi', exact: true }));
    await expect(page.getByRole('main')).toContainText('Basic');
    await expect(page.getByRole('main')).not.toContainText(/₹[\d,]+ discount/);

    p = await receipt(page, 'over');
    await expect(p.getByTestId('receipt-due')).toHaveText('₹500 was paid above the plan totalPlease ask the front desk about it.');
    await expect(p).not.toContainText('Paid in full');

    p = await receipt(page, 'gst');
    await inOrder(p, ['Tax invoice 2026-27/0051 for Pooja Rani', '₹2,000', 'by bank transfer', '₹2,000paid of ₹4,500', '₹2,500 dueby Sat, 31 Oct 2026', 'Ends16 Nov 2026', 'Now ends 26 Nov 2026', 'Extended free by 7 days (freeze) to 23 Nov 2026', 'Extended free by 3 days (gift) to 26 Nov 2026', 'NotePaid at the branch', 'GST included in the ₹2,000 received · SAC 999723', 'Taxable value₹1,904.76', 'CGST @ 2.5%₹47.62', 'SGST @ 2.5%₹47.62', 'Total received₹2,000.00', `GSTIN${GSTIN}`, 'Place of supply', 'Reverse chargeNo', 'Amount received includes GST at 5%.', 'Computer-generated tax invoice.', `For ${OWNER.gym}`, 'Authorised signatory']);
    await expect(p.getByTestId('receipt-tax')).toContainText('CGST @ 2.5%');
    const gstin = await p.getByText(GSTIN, { exact: true }).evaluate((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
    expect(gstin, 'the GSTIN stays on one line').toBeLessThan(1.6);
    // The plan's note is for the staff only: under the paper, never on it, and gone in print.
    await expect(page.getByTestId('r995-staff-note')).toContainText('Freeze - medical');
    await expect(p).not.toContainText('medical');
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByTestId('r995-staff-box')).toBeHidden();
    await page.emulateMedia({ media: null });
    await expect(p).not.toContainText('Valid without a signature');

    p = await receipt(page, 'gstvoid');
    await inOrder(p, ['Cancelled: this receipt does not count', 'GST on this cancelled invoice · SAC 999723', 'Computer-generated tax invoice.']);
    for (const never of ['Total received', 'Authorised signatory', 'Amount received includes GST']) await expect(p).not.toContainText(never);

    // Black and white: the same words and lines carry it.
    await page.addStyleTag({ content: 'html { filter: grayscale(1); }' });
    await receipt(page, 'part', 'part-grey');
    await receipt(page, 'void', 'void-grey');

    // A computer: the two cards stand side by side.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.reload();
    p = await receipt(page, 'part', 'part-computer');
    const tops = await p.evaluate((el) => ['receipt-payment', 'receipt-plan'].map((t) => el.querySelector(`[data-testid="${t}"]`).getBoundingClientRect().top));
    expect(Math.abs(tops[0] - tops[1]), 'the two cards side by side').toBeLessThan(2);
  });

  test('very long names and no logo', async ({ page }) => {
    await gym(page, { logo: null, name: LONG_GYM });
    await saveGym(page, LONG_ADDRESS);
    const p = await receipt(page, 'long');
    await expect(p.getByTestId('receipt-logo')).toHaveCount(0);
    await inOrder(p, [LONG_GYM, 'for Venkata Naga Lakshmi Subramaniam Iyer', '₹7,000', '₹5,000 dueby Sun, 1 Nov 2026', 'Half-yearly couple plan with steam and locker', '₹13,000 − ₹2,000 discount + ₹1,000 joining fee = ₹12,000', 'HDFC0001234567890123']);
  });

  test('a logo that does not load leaves the name alone, and Print still prints', async ({ page }) => {
    await gym(page, { broken: true });
    await saveGym(page, '12, MI Road, Jaipur 302001');
    const p = await receipt(page, 'part', 'broken-logo');
    await expect(p.getByTestId('receipt-logo')).toHaveCount(0);
    await page.evaluate(() => { window.print = () => { window.__printed = (window.__printed ?? 0) + 1; }; });
    await page.getByRole('main').getByRole('button', { name: 'Print' }).tap();
    await expect.poll(() => page.evaluate(() => window.__printed ?? 0)).toBe(1);
  });

  test('Print waits for a slow logo, and never longer than 1.5 seconds', async ({ page }) => {
    await gym(page);
    await page.evaluate(() => { window.location.hash = '/receipts/part'; });
    await see(page.getByTestId('receipt-logo').locator('img'));
    let arrive;
    const held = new Promise((done) => { arrive = done; });
    await page.context().route(/shakti\.png\?(slow|stuck)$/, async (r) => {
      if (!r.request().url().endsWith('slow')) return; // stuck: never answered
      await held;
      await r.fulfill({ body: PNG, contentType: 'image/png' });
    });
    // What each print saw: was the logo there?
    await page.evaluate(() => { window.__prints = []; window.print = () => { window.__prints.push(document.querySelector('.rcpt img').complete); }; });
    const prints = () => page.evaluate(() => window.__prints);
    const logoFrom = (q) => page.evaluate((src) => { document.querySelector('.rcpt img').src = src; }, `${LOGO}?${q}`);
    const print = page.getByRole('main').getByRole('button', { name: 'Print' });

    await logoFrom('slow');
    await print.tap();
    expect(await prints()).toEqual([]);
    arrive();
    await expect.poll(prints).toEqual([true]);

    await logoFrom('stuck');
    await print.tap();
    expect(await prints()).toEqual([true]);
    await wait(page, 1_600);
    await expect.poll(prints).toEqual([true, false]);
  });

  test('a receipt opened from Money, and one that is not here', async ({ page }) => {
    await gym(page);
    await page.evaluate(() => { window.location.hash = '/money'; });
    const link = page.getByRole('main').getByRole('link', { name: '2026-27/0043' }).first();
    await see(link, { timeout: 15_000 });
    await link.tap();
    await inOrder(paper(page), ['Receipt 2026-27/0043 for Riya Sharma', '₹12,000']);
    await page.evaluate(() => { window.location.hash = '/receipts/not-here'; });
    await see(page.getByText('Receipt not found'));
    await see(page.getByRole('button', { name: 'Back to Money' }));
    await expect(paper(page)).toHaveCount(0);
  });

  test('Collect payment: the box fits the way they paid, and cash has no box and saves no number', async ({ page }) => {
    const server = await gym(page);
    const collect = async () => {
      await page.evaluate(() => { window.location.hash = '/members/m9'; });
      await page.getByRole('main').getByRole('button', { name: /^Collect/ }).first().tap();
      return sheet(page, 'Collect payment');
    };
    const saved = () => [...server.records.values()].filter((r) => r.k === 'payment' && r.d.memberId === 'm9').map((r) => [r.d.method, r.d.reference]);

    let c = await collect();
    await c.getByLabel('Amount received').fill('500');
    await c.getByLabel('Paid by').selectOption({ label: 'UPI' });
    await c.getByLabel('UPI ref no. (optional)').fill('4411 2093');
    await c.getByLabel('Paid by').selectOption({ label: 'Cash' });
    await expect(c.getByLabel(/ref no|last 4 digits|Payment number|Reference/)).toHaveCount(0);
    await c.screenshot({ path: `${DIR}/f470-collect-cash-phone.png` });
    await c.getByRole('button', { name: 'Save payment' }).tap();
    await expect(c).toBeHidden();
    await expect.poll(saved).toEqual([['cash', null]]);

    c = await collect();
    await c.getByLabel('Amount received').fill('400');
    await c.getByLabel('Paid by').selectOption({ label: 'Card' });
    await c.getByLabel('Card: last 4 digits (optional)').fill('4411');
    // Another way of paying empties the box: card digits never become a UPI number.
    await c.getByLabel('Paid by').selectOption({ label: 'UPI' });
    await expect(c.getByLabel('UPI ref no. (optional)')).toHaveValue('');
    await c.getByLabel('Paid by').selectOption({ label: 'Card' });
    await c.getByLabel('Card: last 4 digits (optional)').fill('4411');
    await c.screenshot({ path: `${DIR}/f470-collect-card-phone.png` });
    await c.getByRole('button', { name: 'Save payment' }).tap();
    await expect(c).toBeHidden();
    await expect.poll(saved).toEqual([['cash', null], ['card', '4411']]);
    const card = [...server.records.values()].find((r) => r.k === 'payment' && r.d.memberId === 'm9' && r.d.method === 'card').d;
    await page.evaluate((x) => { window.location.hash = `/receipts/${x}`; }, card.id);
    await expect(paper(page)).toContainText('Card ending4411');
    await expect(paper(page)).toContainText('₹900paid of ₹1,500');
  });
});
