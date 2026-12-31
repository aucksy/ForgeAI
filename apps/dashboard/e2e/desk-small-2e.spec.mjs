// R-1207 (openspec desk-small-2, part B), lines 11, 37 and 38, on the real screens of the gym panel, against the pretend
// gym server. Each test runs on a phone (360 x 800, dark) and on a computer (1280 x 800, dark).
//  - the sale: a number that cannot be saved is said at once, with no total and no UPI QR;
//  - the assistant's profit counts the shop, as the Expenses page does;
//  - "Fully paid" only when it is true.
// Made-up people only. Pictures go to e2e/.results/uat/small-2e-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';
import qrcode from 'qrcode-generator';

import {
  DESK, NOW, OWNER, Refusal, TODAY, addDeskPerson, addMember, addPlan, expectFitsPhone, formNext, openApp, openSaleBox, personSteps, secondPhone, see, sell, sheet, signIn, startOnlineGym, tile, wait, openRequests,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 240_000 });
test.use({ serviceWorkers: 'block' });

const LOOKS = [
  { size: 'phone', theme: 'dark', width: 360, height: 800 },
  { size: 'computer', theme: 'dark', width: 1280, height: 800 },
];
const main = (page) => page.getByRole('main');
const UPI = 'shaktigym@okhdfc';

async function shot(page, look, name, at) {
  if (at) await see(at);
  await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/small-2e-${look.size}-${name}.png`, animations: 'disabled' });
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

/** A record that is on the gym server already (the page reads it at its next load). */
function put(server, k, id, d) {
  server.version += 1;
  server.records.set(`${k}:${id}`, { k, id, x: false, ver: server.version, d: { gymId: server.gym.gymId, ...d, id } });
}

function putMember(server, id, name, phone) {
  const at = NOW.getTime() - 3_600_000;
  put(server, 'member', id, {
    fullName: name, phone, email: null, gender: null, dateOfBirth: null, address: null, emergencyName: null, emergencyPhone: null, joinedOn: '2026-01-05',
    photoUri: null, notes: null, batch: null, archived: false, appUserId: null, createdAt: at, updatedAt: at,
  });
}

function putPlan(server, memberId, id, { priceP = 100_000, cancelled = false } = {}) {
  const at = Date.parse('2026-10-01T10:00:00+05:30');
  const plan = server.rows('plan')[0];
  put(server, 'membership', id, {
    memberId, planId: plan.id, planName: plan.name, priceP, joiningFeeP: 0, listPriceP: priceP, startsOn: '2026-10-01', endsOn: '2026-10-31', cancelled, notes: null, soldBy: null, createdAt: at, updatedAt: at,
  });
}

// ---------------------------------------------------------------- line 38: the sale

const HIGH = 'The discount cannot be more than the plan price of ₹100.';
const FEE = 'The joining fee for a new member is ₹500. Only the owner can remove it.';
const OVER = 'Amount received is more than the total.';

/** An online gym with a UPI ID and one plan: Gold ₹100, joining fee ₹500. Made on a phone. */
async function saleGym(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Gold', price: '100', joining: '500' });
  await expect.poll(() => server.rows('plan').length, { timeout: 15_000 }).toBe(1);
  await page.evaluate(() => {
    window.location.hash = '/settings';
  });
  await see(page.getByLabel('Gym UPI ID (optional)'), { timeout: 15_000 });
  await page.getByLabel('Gym UPI ID (optional)').fill(UPI);
  await page.getByRole('button', { name: 'Save details' }).click();
  await see(page.getByText('Saved.'));
  return server;
}

/** Next until the Payment step (a request can open there already). */
async function toPayment(s) {
  const pay = s.getByTestId('r978-step-body-payment');
  for (let i = 0; i < 4; i += 1) {
    await see(s.locator('[data-testid^="r978-step-body-"]').first(), { timeout: 15_000 });
    if (await pay.isVisible()) return;
    const step = () => s.locator('[data-testid^="r978-step-body-"]').first().getAttribute('data-testid');
    const before = await step();
    await formNext(s);
    await expect.poll(step).not.toBe(before);
  }
  await see(pay);
}

async function openSell(page, title = 'Sell membership', button = title) {
  await page.getByRole('button', { name: button, exact: true }).first().click();
  const s = sheet(page, title);
  await toPayment(s);
  return s;
}

const discountBox = (s) => s.getByLabel('Discount (optional)');
const received = (s) => s.getByLabel('Received now');
const said = (s, words) => s.getByText(words, { exact: true });
const anyQr = (s) => s.locator('[data-pay-qr]');
const showQr = (s) => s.getByRole('button', { name: /^(Show UPI QR|UPI QR)/ });

async function typeDiscount(s, text) {
  await openSaleBox(s, 'discount');
  await discountBox(s).fill(text);
}

/** The words are there once, "Total to pay" is a dash in both places, and nobody can pay a wrong sum. */
async function refused(s, words) {
  await see(said(s, words));
  await expect(said(s, words)).toHaveCount(1);
  if (words !== OVER) {
    await expect(s.getByTestId('sale-total')).toHaveText('—');
    await expect(s.getByTestId('r978-bill')).toContainText('—');
  }
  await expect(s.getByText('Pay online', { exact: true })).toHaveCount(0);
  await expect(showQr(s)).toHaveCount(0);
  await expect(anyQr(s)).toHaveCount(0);
  await expect(s.getByTestId('r978-bill')).not.toContainText('till due');
  await expect(s.getByRole('checkbox', { name: /^I see .* in our UPI app$/ })).toHaveCount(0);
}

/** The squares of the QR on the screen are those of the UPI link with this sum (the way of PayQr.tsx). */
async function qrAsksFor(s, rupees, note) {
  await see(s.getByRole('img', { name: `UPI QR code to pay ₹${rupees}` }));
  const link = `upi://pay?pa=${UPI}&pn=${encodeURIComponent(OWNER.gym)}&am=${rupees}.00&cu=INR&tn=${encodeURIComponent(note)}`;
  const code = qrcode(0, 'M');
  code.addData(link);
  code.make();
  let d = '';
  for (let r = 0; r < code.getModuleCount(); r += 1) {
    for (let c = 0; c < code.getModuleCount(); c += 1) if (code.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
  }
  await expect(anyQr(s).locator('path')).toHaveAttribute('d', d);
}

for (const look of LOOKS) {
  test(`R-1207 sale, ${look.size}: a discount above the price, a lower total, and Hinglish`, async ({ page }) => {
    const server = await saleGym(page);
    putMember(server, 'mem-asha', 'Asha Verma', '+919829011001');
    await fresh(page, look, '/members/mem-asha');
    const s = await openSell(page);
    await expect(s.getByTestId('sale-total')).toHaveText('₹600');

    // (a) ₹500 off a ₹100 plan: said while typing. Next stays, with the same words.
    await typeDiscount(s, '500');
    await refused(s, HIGH);
    await shot(page, look, 'a-too-high', said(s, HIGH));
    await formNext(s);
    await see(s.getByTestId('r978-step-body-payment'));
    await refused(s, HIGH);
    await typeDiscount(s, '50');
    await expect(said(s, HIGH)).toHaveCount(0);
    await expect(s.getByTestId('sale-total')).toHaveText('₹550');
    await s.getByRole('button', { name: 'Show UPI QR for ₹550' }).click();
    await qrAsksFor(s, 550, 'Asha, Gold');
    await expect(received(s)).toHaveValue('550');
    await shot(page, look, 'a-right', anyQr(s));

    // (c) The QR is open and a discount comes after it.
    await typeDiscount(s, '500');
    await refused(s, HIGH);
    await typeDiscount(s, '60');
    await refused(s, OVER);
    await expect(s.getByTestId('sale-total')).toHaveText('₹540');
    await shot(page, look, 'c-more-than-total', said(s, OVER));
    await received(s).fill('540');
    await expect(said(s, OVER)).toHaveCount(0);
    await qrAsksFor(s, 540, 'Asha, Gold');

    // (b) A percent: 150 is too high, 100 is right (the plan is free, the fee stays).
    await received(s).fill('');
    await s.getByText('%', { exact: true }).click();
    await typeDiscount(s, '150');
    await refused(s, HIGH);
    await typeDiscount(s, '100');
    await expect(said(s, HIGH)).toHaveCount(0);
    await expect(s.getByTestId('sale-total')).toHaveText('₹500');
    await see(s.getByRole('button', { name: 'Show UPI QR for ₹500' }));

    // The owner may take the joining fee away.
    await openSaleBox(s, 'fee');
    await s.getByLabel('Joining fee', { exact: true }).fill('200');
    await expect(said(s, FEE)).toHaveCount(0);
    await expect(s.getByTestId('sale-total')).toHaveText('₹200');

    await fresh(page, look, '/members/mem-asha', { lang: 'hinglish' });
    await page.getByRole('button', { name: /^(Sell membership|Membership becho)$/ }).first().click();
    const hi = page.getByRole('dialog');
    await toPayment(hi);
    await typeDiscount(hi, '500');
    await see(said(hi, 'Discount plan ke daam ₹100 se zyada nahi ho sakta.'));
    await expect(hi.getByTestId('sale-total')).toHaveText('—');
    await expect(anyQr(hi)).toHaveCount(0);
    await shot(page, look, 'a-hinglish', said(hi, 'Discount plan ke daam ₹100 se zyada nahi ho sakta.'));
  });

  test(`R-1207 sale, ${look.size}: the front desk and the joining fee of a new member`, async ({ page, browser }) => {
    const server = await saleGym(page);
    putMember(server, 'mem-asha', 'Asha Verma', '+919829011001');
    await addDeskPerson(page);
    const desk = await secondPhone(browser, server);
    await signIn(desk, DESK.phone);
    await fresh(desk, look, '/members/mem-asha');
    const s = await openSell(desk);
    await openSaleBox(s, 'fee');
    const fee = s.getByLabel('Joining fee', { exact: true });
    await fee.fill('200');
    await refused(s, FEE);
    await shot(desk, look, 'd-desk-fee', said(s, FEE));
    await fee.fill('500');
    await expect(said(s, FEE)).toHaveCount(0);
    await expect(s.getByTestId('sale-total')).toHaveText('₹600');
    await s.getByRole('button', { name: 'Show UPI QR for ₹600' }).click();
    await qrAsksFor(s, 600, 'Asha, Gold');

    await fresh(desk, look, '/members/mem-asha', { lang: 'hinglish' });
    await desk.getByRole('button', { name: /^(Sell membership|Membership becho)$/ }).first().click();
    const hi = desk.getByRole('dialog');
    await toPayment(hi);
    await openSaleBox(hi, 'fee');
    await hi.getByLabel('Joining fee', { exact: true }).fill('200');
    const words = said(hi, 'Naye member ki joining fee ₹500 hai. Ise sirf owner hata sakte hain.');
    await see(words);
    await shot(desk, look, 'd-hinglish', words);
  });

  test(`R-1207 sale, ${look.size}: the same words in Add member, in Renew and in the form of a request`, async ({ page }) => {
    const server = await saleGym(page);
    await addMember(page, { name: 'Meena Joshi', phone: '98290 11002' });
    await sell(page, {});
    await expect.poll(() => server.rows('membership').length, { timeout: 15_000 }).toBe(1);
    const meena = server.rows('member')[0];

    // Renew has no joining fee: all of ₹100 can go, not more.
    await fresh(page, look, `/members/${meena.id}`);
    let s = await openSell(page, 'Renew membership', 'Renew');
    await typeDiscount(s, '500');
    await refused(s, HIGH);
    await typeDiscount(s, '50');
    await expect(s.getByTestId('sale-total')).toHaveText('₹50');

    await fresh(page, look, '/members');
    await page.getByRole('button', { name: '+ Add member' }).first().click();
    s = sheet(page, 'Add member');
    await personSteps(s, { name: 'Ravi Kumar', phone: '98290 11003' });
    await s.locator('[data-testid^="tile-sale-plan-"]').first().click();
    await toPayment(s);
    await typeDiscount(s, '500');
    await refused(s, HIGH);
    await typeDiscount(s, '50');
    await expect(s.getByTestId('sale-total')).toHaveText('₹550');
    await see(s.getByRole('button', { name: 'Show UPI QR for ₹550' }));

    // "Become a member" on the gym's page, paid at the desk.
    const at = NOW.getTime() - 3_600_000;
    put(server, 'enquiry', 'join-riya', {
      name: 'Riya Shah', phone: '+919829011004', interest: 'Joined online', followUpOn: TODAY, status: 'open', memberId: null, source: null, createdAt: at, updatedAt: at,
      selfJoin: {
        v: 1, name: 'Riya Shah', gender: 'female', planId: server.rows('plan')[0].id, planName: 'Gold', durationUnit: 'month', durationCount: 1, priceP: 10_000, joiningFeeP: 50_000, totalP: 60_000,
        startsOn: TODAY, pay: 'desk', paid: false, phoneChecked: true, lang: 'en', consents: { adultAt: at, healthAt: at, wording: '2026-11-14' }, at,
      },
    });
    await fresh(page, look, '/');
    await openRequests(page, 'online-join');
    const button = page.locator('[data-testid="join-row"][data-request-row="join-riya"]').getByRole('button').first();
    await see(button, { timeout: 20_000 });
    await button.click();
    s = sheet(page, 'membership request');
    await toPayment(s);
    await typeDiscount(s, '500');
    await refused(s, HIGH);
    await typeDiscount(s, '50');
    await expect(s.getByTestId('sale-total')).toHaveText('₹550');
  });

  // -------------------------------------------------------------- line 37: the profit

  test(`R-1207 profit, ${look.size}: the assistant and the Expenses page say one profit, with the shop`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const server = await openApp(page);
    const shop = shopServer(server);
    await page.route('**/api/assist', (route) =>
      route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ actions: [{ tool: 'money_summary', input: { period: 'this_month', from: '', to: '', breakdown: 'profit' } }], note: '', left: 40, masked: 0 }),
      }),
    );
    await startOnlineGym(page);
    await addPlan(page, { name: 'Gold', price: '1000' });
    await addMember(page, { name: 'Asha Verma', phone: '98290 11001' });
    await sell(page, { received: '1000' });
    await expect.poll(() => server.rows('payment').length, { timeout: 15_000 }).toBe(1);

    // The shop has not answered: the fees only, and the card says so.
    shop.held = true;
    let card = await askProfit(page, look);
    await expect(card).toContainText('₹1,000');
    await expect(card).toContainText('Shop orders are not loaded yet, so they are not counted.');
    await shot(page, look, 'profit-not-loaded', card);

    // Asked again after the answer: fees + shop, the number of the Expenses page.
    shop.held = false;
    card = await askProfit(page, look);
    await expect(card).toContainText('₹1,900 (fees ₹1,000 + shop ₹900)');
    await expect(card).not.toContainText('not loaded yet');
    await shot(page, look, 'profit-card', card);
    await fresh(page, look, '/expenses');
    await expect(tile(page, 'Profit')).toContainText('₹1,900', { timeout: 20_000 });
    await expect(tile(page, 'Collected')).not.toContainText('newest 300');
    await shot(page, look, 'profit-expenses', tile(page, 'Profit'));

    // 300 orders of this month: some can be missing, and both places say it.
    shop.many = true;
    card = await askProfit(page, look);
    await expect(card).toContainText('Only the newest 300 shop orders are counted.');
    await fresh(page, look, '/expenses');
    await expect(tile(page, 'Collected')).toContainText('Only the newest 300 shop orders are counted.', { timeout: 20_000 });
    await shot(page, look, 'profit-expenses-300', tile(page, 'Collected'));

    card = await askProfit(page, look, 'hinglish');
    await expect(card).toContainText('Sirf sabse naye 300 shop orders gine gaye hain.');
    await shot(page, look, 'profit-hinglish', card);
  });

  // -------------------------------------------------------------- line 11: "Fully paid"

  test(`R-1207 fully paid, ${look.size}: only for a plan that stands, with no cancelled plan open`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const server = await openApp(page);
    await startOnlineGym(page);
    await addPlan(page, { name: 'Gold', price: '1000' });
    await addMember(page, { name: 'Paid Person', phone: '98290 11001' });
    await sell(page, { received: '1000' });
    await addMember(page, { name: 'Both Plans', phone: '98290 11002' });
    await sell(page, { received: '1000' });
    await expect.poll(() => [server.rows('member').length, server.rows('payment').length], { timeout: 15_000 }).toEqual([2, 2]);
    const idOf = (name) => server.rows('member').find((m) => m.fullName === name).id;
    putMember(server, 'mem-cancelled', 'Asha Verma', '+919829011003');
    putPlan(server, 'mem-cancelled', 'ms-cancelled', { cancelled: true });
    putMember(server, 'mem-none', 'Ravi Kumar', '+919829011004');
    putPlan(server, idOf('Both Plans'), 'ms-both', { cancelled: true });

    for (const [id, words, not] of [
      ['mem-cancelled', 'Nothing due now', 'Fully paid'],
      [idOf('Paid Person'), 'Fully paid', 'Nothing due now'],
      ['mem-none', 'Nothing due now', 'Fully paid'],
      [idOf('Both Plans'), 'Nothing due now', 'Fully paid'],
    ]) {
      await fresh(page, look, `/members/${id}`);
      await expect(tile(page, 'Dues')).toContainText(words, { timeout: 15_000 });
      await expect(tile(page, 'Dues')).not.toContainText(not);
      if (id === 'mem-cancelled') await shot(page, look, 'dues-tile', tile(page, 'Dues'));
    }

    await fresh(page, look, '/money/dues');
    await see(main(page).getByText('Nobody owes money now.', { exact: true }), { timeout: 15_000 });
    await expect(main(page).getByText('fully paid')).toHaveCount(0);
    await shot(page, look, 'dues-empty', main(page).getByText('No dues', { exact: true }));
    await fresh(page, look, '/numbers/owed');
    await see(main(page).getByText('Members who still have to pay will show here.', { exact: true }), { timeout: 15_000 });
    await shot(page, look, 'owed-empty', main(page).getByText('Nobody owes money', { exact: true }));
    await fresh(page, look, '/money/dues', { lang: 'hinglish' });
    await see(main(page).getByText('Kuch baaki nahi', { exact: true }), { timeout: 15_000 });
    await see(main(page).getByText('Abhi kisi ka paisa baaki nahi hai.', { exact: true }));
    await shot(page, look, 'dues-empty-hinglish');
  });
}

test('R-1207 phone: another desk cancels the plan while Collect payment is open: "owes nothing now", never "fully paid"', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Gold', price: '1000' });
  await expect.poll(() => server.rows('plan').length, { timeout: 15_000 }).toBe(1);
  putMember(server, 'mem-asha', 'Asha Verma', '+919829011003');
  putPlan(server, 'mem-asha', 'ms-asha');
  await fresh(page, LOOKS[0], '/members/mem-asha');
  await page.getByRole('button', { name: 'Collect payment' }).first().click();
  const pay = sheet(page, 'Collect payment');
  await see(pay.getByLabel('Amount received'));

  putPlan(server, 'mem-asha', 'ms-asha', { cancelled: true });
  await wait(page, 16_000); // the panel looks for changes of other desks every 15 seconds
  const nothing = pay.getByText('Asha Verma owes nothing now.', { exact: true });
  await see(nothing, { timeout: 15_000 });
  await expect(pay).not.toContainText(/fully paid/i);
  await expect(pay.getByRole('button', { name: 'Save payment' })).toHaveCount(0);
  await shot(page, LOOKS[0], 'collect-nothing-owed', nothing);
});

/**
 * The credits of the pretend server (0071) and its shop orders: one of ₹900 handed over today. `held`: the shop gives no
 * answer; `many`: 299 new orders of today with it, the most that the server gives.
 */
function shopServer(server) {
  const shop = { held: false, many: false };
  const at = NOW.toISOString();
  const order = (n, status) => ({
    order_id: `order-${n}`, order_no: n, member_name: 'Asha Verma', lines: [{ productId: 'shaker', optionId: null, name: 'Shaker bottle', qty: 2, unitPriceP: 45_000 }],
    total_p: 90_000, status, cancelled_by: null, created_at: at, updated_at: at,
  });
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_orders') {
      if (shop.held) throw new Refusal('TRY_LATER');
      return [order(1, 'collected'), ...(shop.many ? Array.from({ length: 299 }, (_, i) => order(i + 2, 'cancelled')) : [])];
    }
    if (fn === 'owner_ai_wallet') return { ok: true, balance: 84, free_left: 34, monthly_free: 100, plan: 'pro', billing: 'yearly', trial: false, month: '2026-10', low_at: 5, packs: [], recent: [] };
    if (fn === 'owner_ai_task_save') return { ok: true, id: args.p_id, status: 'drafted' };
    if (fn === 'owner_ai_spend') return { ok: true, task_id: args.p_task_id, credits: args.p_credits, balance: 83, free_left: 33 };
    if (fn === 'owner_ai_refund') throw new Refusal('NOT_FOUND');
    if (fn === 'owner_ai_tasks') return { ok: true, tasks: [] };
    if (fn === 'owner_ai_status') return { ok: true, paid: true, trial: false };
    return base(fn, args);
  };
  return shop;
}

const COMPOSER = {
  en: { open: 'Open the AI Assistant', box: 'Ask or give a task', send: 'Ask the AI Assistant', card: /^Profit / },
  hinglish: { open: 'AI Assistant kholo', box: 'Poochho ya kaam do', send: 'AI Assistant se poochho', card: / ka munafa$/ },
};

/** The assistant, loaded new (its own page on a phone, the side panel on a computer), asked for the profit. Gives its card. */
async function askProfit(page, look, lang = 'en') {
  const words = COMPOSER[lang];
  const orders = page.waitForResponse((r) => r.url().includes('owner_orders'), { timeout: 20_000 });
  await fresh(page, look, look.size === 'phone' ? '/assistant' : '/', { lang });
  await orders; // the card keeps the numbers of the moment it was asked
  let scope = main(page);
  if (look.size === 'computer') {
    const open = page.getByRole('button', { name: words.open });
    await see(open, { timeout: 15_000 });
    await open.click();
    scope = page.getByRole('complementary', { name: 'AI Assistant' });
  }
  const box = scope.getByLabel(words.box, { exact: true }).last();
  await see(box, { timeout: 15_000 });
  await box.fill('What is my profit this month?');
  await scope.getByRole('button', { name: words.send }).last().click();
  const card = scope.getByRole('article', { name: words.card }).last();
  await see(card, { timeout: 15_000 });
  return card;
}
