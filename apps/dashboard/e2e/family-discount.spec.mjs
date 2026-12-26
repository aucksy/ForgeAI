// F314 (openspec family-discount), task 3.1, lines a to l, on the real screens of the gym panel, against the pretend gym
// server. Each test runs on a phone (360 x 800, dark) and on a computer (1280 x 800, dark).
//  - the owner sets one family discount on Plans; the desk gives it with a person it picks from the list;
//  - the sums, the UPI QR, the renewal, the member's page, the receipt and the ready message say what is true.
// Made-up people only. Pictures (task 3.2) go to e2e/.results/uat/f314-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';
import qrcode from 'qrcode-generator';

import {
  DESK, NOW, OWNER, TODAY, addDeskPerson, expectFitsPhone, formNext, openApp, openSaleBox, personSteps, secondPhone, see, sellSave, sheet, signIn, startOnlineGym, tile, toCheck, wait,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
test.use({ serviceWorkers: 'block' });

const LOOKS = [
  { size: 'phone', theme: 'dark', width: 360, height: 800 },
  { size: 'computer', theme: 'dark', width: 1280, height: 800 },
];
const UPI = 'shaktigym@okhdfc';
const main = (page) => page.getByRole('main');
const exact = (at, words) => at.getByText(words, { exact: true });

async function shot(page, look, name, at) {
  if (at) await see(at);
  await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/f314-${look.size}-${name}.png`, animations: 'disabled' });
}

/** The page at `path`, loaded new, in this size and these colours. The gym was made on the phone size. */
async function fresh(page, look, path) {
  await page.setViewportSize({ width: look.width, height: look.height });
  await page.evaluate(
    ([mode, hash]) => {
      localStorage.setItem('forgeai.theme.v1', mode);
      localStorage.setItem('forgeai.lang.v1', 'en');
      window.location.hash = hash;
    },
    [look.theme, path],
  );
  await page.reload();
  await see(page.getByRole('heading', { level: 1 }).first(), { timeout: 15_000 });
}

// ---------------------------------------------------------------- the gym, as its server has it

/** A record that another device saved (an open page reads it at its next look, 15 seconds later). */
function put(server, k, id, d) {
  server.version += 1;
  server.records.set(`${k}:${id}`, { k, id, x: false, ver: server.version, d: { gymId: server.gym.gymId, ...d, id } });
}

const HOUR = 3_600_000;
const PLANS = {
  monthly: { name: 'Monthly', priceP: 150_000, joiningFeeP: 50_000, sortOrder: 1 },
  quarterly: { name: 'Quarterly', priceP: 400_000, joiningFeeP: 50_000, durationCount: 3, sortOrder: 2 },
  weekly: { name: 'Weekly', priceP: 10_000, joiningFeeP: 50_000, durationUnit: 'day', durationCount: 7, sortOrder: 3 },
  trial: { name: 'Trial day', priceP: 9_900, joiningFeeP: 0, durationUnit: 'day', durationCount: 1, sortOrder: 4 },
  pt: { name: 'PT pack', priceP: 300_000, joiningFeeP: 0, ptSessions: 12, trainer: 'Rohit', sortOrder: 5 },
};

function putPlan(server, key) {
  const at = NOW.getTime() - 48 * HOUR;
  put(server, 'plan', key, { durationUnit: 'month', durationCount: 1, description: null, active: true, ptSessions: null, trainer: null, createdAt: at, updatedAt: at, ...PLANS[key] });
}

const RAVI = { id: 'mem-ravi', name: 'Ravi Kumar', phone: '+919829011001', shown: '+91 98290 11001' };
const RAVI_2 = { id: 'mem-ravi-2', name: 'Ravi Kumar', phone: '+919829011002', shown: '+91 98290 11002' };
const RAVI_SHAH = { id: 'mem-shah', name: 'Ravi Shah', phone: '+919829011003', shown: '+91 98290 11003' };
const SITA = { id: 'mem-sita', name: 'Sita Rao', phone: '+919829011004', shown: '+91 98290 11004' };
const MEENA = { id: 'mem-meena', name: 'Meena Joshi', phone: '+919829011005', shown: '+91 98290 11005' };

function putMember(server, who) {
  const at = NOW.getTime() - 24 * HOUR;
  put(server, 'member', who.id, {
    fullName: who.name, phone: who.phone, email: null, gender: null, dateOfBirth: null, address: null, emergencyName: null, emergencyPhone: null, joinedOn: '2026-01-05',
    photoUri: null, notes: null, batch: null, archived: false, appUserId: null, createdAt: at, updatedAt: at,
  });
}

/** A Monthly plan that this member has. It runs till 31 Oct 2026 when nothing else is said. */
function putSale(server, who, id, d = {}) {
  const at = NOW.getTime() - 12 * HOUR;
  put(server, 'membership', id, {
    memberId: who.id, planId: 'monthly', planName: 'Monthly', priceP: 150_000, joiningFeeP: 0, listPriceP: 150_000, startsOn: '2026-10-01', endsOn: '2026-10-31',
    cancelled: false, notes: null, soldBy: null, soldByName: null, createdAt: at, updatedAt: at, ...d,
  });
}
const ENDED = { startsOn: '2026-08-01', endsOn: '2026-08-31', createdAt: NOW.getTime() - 60 * 24 * HOUR };
const WITH_RAVI = { priceP: 135_000, discountReason: 'Family discount', familyWith: RAVI.id };

const gymRow = (server) => server.records.get('gym:gym')?.d ?? {};
/** The family discount as another device of the owner saved it: { percent }, { amountP }, or null (off: no key). */
function setFamily(server, value) {
  const { familyDiscount: _old, ...rest } = gymRow(server);
  put(server, 'gym', 'gym', value ? { ...rest, familyDiscount: value } : rest);
}

/** An online gym with a UPI ID, these plans and these members. Made on a phone. `desk`: Sunita may sign in. */
async function gym(page, { family = { percent: 10 }, plans = ['monthly'], members = [], desk = false } = {}) {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  await startOnlineGym(page);
  if (desk) await addDeskPerson(page);
  // A new gym has no gym record on its server until somebody saves a gym setting; so this one is made here.
  put(server, 'gym', 'gym', { name: OWNER.gym, phone: null, address: null, gstin: null, ...gymRow(server), upiId: UPI, friendRewardDays: 7 });
  if (family) setFamily(server, family);
  for (const key of plans) putPlan(server, key);
  for (const who of members) putMember(server, who);
  return server;
}

async function deskDevice(browser, server) {
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone);
  return desk;
}

const salesOf = (server, id) => server.rows('membership').filter((m) => m.memberId === id).sort((a, b) => a.createdAt - b.createdAt);
const newestOf = (server, id) => salesOf(server, id).at(-1);

// ---------------------------------------------------------------- the forms

const step = (s, key) => s.getByTestId(`r978-step-body-${key}`);

/** Next until the Payment step (a request can open there already). */
async function toPayment(s) {
  const any = s.locator('[data-testid^="r978-step-body-"]').first();
  for (let i = 0; i < 4; i += 1) {
    await see(any, { timeout: 15_000 });
    if (await step(s, 'payment').isVisible()) return;
    const before = await any.getAttribute('data-testid');
    await formNext(s);
    await expect.poll(() => any.getAttribute('data-testid')).not.toBe(before);
  }
  await see(step(s, 'payment'));
}

async function pickPlan(s, key) {
  const t = s.getByTestId(`tile-sale-plan-${key}`);
  await see(t);
  await t.click();
  await expect(t).toHaveAttribute('aria-checked', 'true');
}

/** On the Payment step: Back, another plan, and Next again. */
async function changePlan(s, key) {
  await s.getByTestId('r978-back').click();
  await see(step(s, 'plan'));
  await pickPlan(s, key);
  await toPayment(s);
}

/** A member's page -> Sell membership or Renew -> this plan -> Payment. */
async function openSell(page, look, who, { plan = 'monthly', renew = false } = {}) {
  await fresh(page, look, `/members/${who.id}`);
  const button = page.getByRole('button', { name: renew ? 'Renew' : 'Sell membership', exact: true }).first();
  await see(button, { timeout: 15_000 });
  await button.click();
  const s = sheet(page, renew ? 'Renew membership' : 'Sell membership');
  await see(step(s, 'plan'), { timeout: 15_000 });
  await pickPlan(s, plan);
  await toPayment(s);
  return s;
}

/** "Check and save", then Confirm. The sheet closes and the server has one more plan of this member. */
async function saveSale(s, server, id) {
  const before = salesOf(server, id).length;
  await sellSave(s);
  await expect(s).toBeHidden({ timeout: 15_000 });
  await expect.poll(() => salesOf(server, id).length, { timeout: 15_000 }).toBe(before + 1);
  return newestOf(server, id);
}

const link = (s) => s.getByTestId('sale-family');
const search = (s) => s.getByTestId('family-search');
const hits = (s) => s.getByTestId('family-hit');
const picked = (s) => s.getByTestId('family-picked');
const tooHigh = (s) => s.getByTestId('family-too-high');
const total = (s) => s.getByTestId('sale-total');
const bill = (s) => s.getByTestId('r978-bill');
const discountBox = (s) => s.getByLabel('Discount (optional)');
const received = (s) => s.getByLabel('Received now');
const upiTick = (s) => s.getByRole('checkbox', { name: /^I see .* in our UPI app$/ });
const reasons = (s) => s.getByRole('group', { name: 'Reason for discount' });
const inRupees = (s) => s.getByRole('group', { name: 'Discount in' }).getByRole('button', { name: '₹', exact: true });
const action = (at, name) => at.getByRole('button', { name, exact: true });
const EMPTY_BOX = 'There is no amount in the discount box, so no discount is given.';
const NOBODY = 'Nobody on your list matches. Check the spelling, or tap “Give a discount” to type a discount yourself.';
const NOBODY_ELSE = 'Nobody on your list matches. Check the spelling, or tap “Close search” to keep the person you picked.';
const ZERO = 'This discount comes to ₹0, so no discount is given.';
const cross = (s) => s.getByRole('button', { name: 'Close', exact: true });
const question = (s) => s.getByTestId('form-close-ask');

async function typeName(s, text) {
  await see(search(s));
  await s.getByLabel('Who from their family is on your list?').fill(text);
}

/** The link, a name in the search, and a tap on the person with this phone number. */
async function giveFamily(s, who = RAVI) {
  await see(link(s));
  await link(s).click();
  await typeName(s, who.name);
  await tapHit(s, who);
}

async function tapHit(s, who) {
  const hit = hits(s).filter({ hasText: who.shown });
  await see(hit);
  await hit.click();
  await expect(search(s)).toHaveCount(0);
  await see(exact(picked(s), `Family discount with ${who.name}`));
}

/** A finger can hit it: at least 44 px high. */
async function tall(locator) {
  await see(locator);
  const box = await locator.first().boundingBox();
  expect(box?.height ?? 0, 'at least 44 px high').toBeGreaterThanOrEqual(43.5);
}

/** The squares of the QR on the screen are those of the UPI link with this sum (the way of PayQr.tsx). */
async function qrAsksFor(s, rupees, note) {
  await see(s.getByRole('img', { name: `UPI QR code to pay ₹${rupees}` }));
  const code = qrcode(0, 'M');
  code.addData(`upi://pay?pa=${UPI}&pn=${encodeURIComponent(OWNER.gym)}&am=${rupees}.00&cu=INR&tn=${encodeURIComponent(note)}`);
  code.make();
  let d = '';
  for (let r = 0; r < code.getModuleCount(); r += 1) {
    for (let c = 0; c < code.getModuleCount(); c += 1) if (code.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
  }
  await expect(s.locator('[data-pay-qr]').locator('path')).toHaveAttribute('d', d);
}

// ---------------------------------------------------------------- requests to join

/** "Become a member" on the gym's page, as the gym server keeps it. */
function asksToJoin(server, id, name, phone) {
  const at = NOW.getTime() - HOUR;
  put(server, 'enquiry', id, {
    name, phone, interest: 'Joined online', followUpOn: TODAY, status: 'open', memberId: null, source: null, createdAt: at, updatedAt: at,
    selfJoin: {
      v: 1, name, gender: 'female', planId: 'monthly', planName: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150_000, joiningFeeP: 0, totalP: 150_000,
      startsOn: TODAY, pay: 'desk', paid: false, phoneChecked: true, lang: 'en', consents: { adultAt: at, healthAt: at, wording: '2026-11-14' }, at,
    },
  });
}

/** The pretend /api/pay (as in r1189-desk-side.spec.mjs): this request was paid online. */
async function paidOnline(page, ref) {
  const at = NOW.getTime() - HOUR;
  const request = {
    id: 'pr_aaaaaaaaaaaaaaaaaaaa', ref, kind: 'join', memberId: null, amountP: 150_000, label: 'Joining: Monthly', note: '', upiId: null, payee: OWNER.gym, provider: 'razorpay', providerName: 'Razorpay',
    testMode: false, url: null, status: 'paid', failed: false, paidP: 150_000, method: 'upi', paymentId: 'pay_F314', paidAt: at, late: false, receiptNo: null, recorded: false, createdAt: at, expiresAt: null, said: false,
  };
  const json = (route, o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
  await page.context().route('**/api/switches', (r) => json(r, { gymPages: false, joinPay: true, aiCharge: false }));
  await page.route('**/api/pay/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
    const body = route.request().postDataJSON() ?? {};
    if (path === 'desk') {
      return json(route, {
        connectOn: true, testMode: false, canManage: true, switches: { ready: true, app: true, web: true },
        providers: [{ id: 'razorpay', name: 'Razorpay', fields: [], oauth: false, connection: { provider: 'razorpay', mode: 'live', testMode: false, via: 'keys', hint: '3456', on: true, offReason: '', connectedAt: at } }],
      });
    }
    if (path === 'joins') return json(route, { joins: [request] });
    if (path === 'check') return json(route, body.beforeApprove ? { request, refunded: false } : { request });
    if (path === 'claim') return json(route, { token: 'lease-join', request });
    if (path === 'recorded') Object.assign(request, { recorded: true, receiptNo: body.receiptNo });
    if (path === 'paid') return json(route, { paid: [], shopPaid: [] });
    return json(route, { request });
  });
}

const requestRow = (page, id) => page.locator(`[data-testid="join-row"][data-request-row="${id}"]`);

// ---------------------------------------------------------------- the message

const kinds = (page) => page.getByRole('group', { name: 'Kind of message' });
const ready = (page) => page.getByRole('group', { name: 'Ready messages' });
const family = (page) => ready(page).getByRole('button', { name: 'Couple and family' });
const title = (page) => page.getByLabel('Title', { exact: true });
const words = (page) => page.getByLabel('Message', { exact: true });
const queue = (page) => sheet(page, 'WhatsApp one by one');
const bodyFor = (rate) => `Does someone from your family train here? You get ${rate} off your gym plan, but not off the joining fee or PT. Ask at the front desk.`;
const NEW_NUMBER = (rate) => `The family discount is now ${rate}. Check the message before you send it.`;
const NOW_OFF = 'The family discount is off now, so this message is not in the list any more.';

async function openQueue(page) {
  const button = page.getByRole('button', { name: /^WhatsApp one by one/ });
  await see(button);
  await button.click();
  await see(queue(page).getByText(/^1 of 2: /));
}

/** The question "Send now?" under "Send in the app". */
async function askToSend(page) {
  const button = page.getByRole('button', { name: 'Send in the app' });
  await see(button);
  await button.click();
  await see(page.getByRole('button', { name: 'Yes, send' }));
}

for (const look of LOOKS) {
  // ------------------------------------------------------------------------------------------------ a

  test(`F314 a ${look.size}: Plans: no plans, Off, a wrong number, 10%, and what the front desk reads`, async ({ page, browser }) => {
    const server = await gym(page, { family: null, plans: [], desk: true });
    await fresh(page, look, '/plans');
    await see(exact(main(page), 'No plans yet'));
    await expect(page.getByTestId('family-card')).toHaveCount(0);

    putPlan(server, 'monthly');
    await fresh(page, look, '/plans');
    const card = page.getByTestId('family-card');
    await see(card, { timeout: 15_000 });
    await expect(card).toContainText('Set one discount for families. When the front desk sells a plan, they tap “Family discount” and pick the family member. The discount is then filled in.');
    await expect(card.getByRole('button', { name: 'Off', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(card.getByRole('textbox')).toHaveCount(0);
    await shot(page, look, 'plans-off', card);

    // The setting is off: the front desk reads nothing about it.
    const desk = await deskDevice(browser, server);
    await fresh(desk, look, '/plans');
    await see(main(desk).getByText('Monthly', { exact: true }), { timeout: 15_000 });
    await expect(main(desk)).not.toContainText('Family discount');

    const save = action(card, 'Save family discount');
    await expect(card.getByTestId('family-save')).toHaveCount(1);
    await action(card, '%').click();
    const percent = card.getByLabel('Percent off the plan price');
    await expect(card).toContainText('It is not taken off the joining fee or a PT plan.');
    for (const wrong of ['0', '101', '7.5', 'ten']) {
      await percent.fill(wrong);
      await save.click();
      await see(exact(card, 'Type a whole number from 1 to 100.'));
    }
    await shot(page, look, 'plans-wrong-number', exact(card, 'Type a whole number from 1 to 100.'));
    await action(card, '₹').click();
    const rupees = card.getByLabel('Rupees off the plan price');
    for (const wrong of ['0', '99.50']) {
      await rupees.fill(wrong);
      await save.click();
      await see(exact(card, 'Type whole rupees, from ₹1 to ₹10,00,000.'));
    }
    expect(gymRow(server).familyDiscount ?? null).toBe(null);

    await action(card, '%').click();
    // The owner sees a price before he saves: 100 typed for 10 is seen at once.
    const example = card.getByTestId('family-example');
    await expect(example).toHaveCount(0);
    await percent.fill('100');
    await expect(example).toHaveText('Monthly: ₹1,500 becomes ₹0.');
    await percent.fill('10');
    await expect(example).toHaveText('Monthly: ₹1,500 becomes ₹1,350.');
    await save.click();
    await see(exact(page, 'Saved. The family discount is 10% off.'), { timeout: 15_000 });
    await expect.poll(() => gymRow(server).familyDiscount, { timeout: 15_000 }).toEqual({ percent: 10 });
    // The other settings of the gym stay.
    expect(gymRow(server)).toMatchObject({ upiId: UPI, friendRewardDays: 7 });
    await shot(page, look, 'plans-ten-percent', card);

    // The open page of the front desk has it at its next look, about 15 seconds later.
    await wait(desk, 16_000);
    const line = exact(main(desk), 'Family discount: 10% off the plan price. Not for the joining fee or a PT plan.');
    await see(line, { timeout: 15_000 });
    await expect(action(main(desk), 'Save family discount')).toHaveCount(0);
    await shot(desk, look, 'plans-front-desk', line);
  });

  test(`F314 a ${look.size}: Plans: a plan that costs less, a new number, Off, and no internet`, async ({ page }) => {
    const server = await gym(page, { plans: ['monthly', 'weekly', 'pt'] });
    const OLD_MESSAGE = 'If a family message is set to go out later, it still shows the old discount. Cancel it in “Messages & offers”.';
    await fresh(page, look, '/plans');
    const card = page.getByTestId('family-card');
    await see(card, { timeout: 15_000 });
    await expect(card.getByLabel('Percent off the plan price')).toHaveValue('10');
    await expect(card).not.toContainText(OLD_MESSAGE);
    await expect(card).not.toContainText(/less than this discount/);

    await action(card, '₹').click();
    await card.getByLabel('Rupees off the plan price').fill('500');
    // Said before the save, above the button.
    const one = exact(card, '“Weekly” costs less than this discount. The front desk cannot use the family discount for it.');
    await see(one);
    await expect(card.getByTestId('family-example')).toHaveText('Monthly: ₹1,500 becomes ₹1,000.');
    await action(card, 'Save family discount').click();
    await see(exact(page, 'Saved. The family discount is ₹500 off.'), { timeout: 15_000 });
    await expect.poll(() => gymRow(server).familyDiscount, { timeout: 15_000 }).toEqual({ amountP: 50_000 });
    await see(one);
    await see(exact(card, OLD_MESSAGE));
    await shot(page, look, 'plans-one-plan-costs-less', one);

    putPlan(server, 'trial');
    await wait(page, 16_000);
    const two = exact(card, '2 plans cost less than this discount. The front desk cannot use the family discount for them.');
    await see(two, { timeout: 15_000 });
    await expect(one).toHaveCount(0);

    // Loaded new, the line about messages is gone; from a number to Off it is there again.
    await fresh(page, look, '/plans');
    await see(two, { timeout: 15_000 });
    await expect(card).not.toContainText(OLD_MESSAGE);
    await action(card, 'Off').click();
    await action(card, 'Save family discount').click();
    await see(exact(page, 'Saved. The family discount is off.'), { timeout: 15_000 });
    await expect.poll(() => 'familyDiscount' in gymRow(server), { timeout: 15_000 }).toBe(false);
    expect(gymRow(server)).toMatchObject({ upiId: UPI, friendRewardDays: 7 });
    await see(exact(card, OLD_MESSAGE));
    await expect(card).not.toContainText(/less than this discount/);
    await shot(page, look, 'plans-old-message', exact(card, OLD_MESSAGE));

    // No internet: the button waits, as the other buttons of this page, and nothing is saved.
    await action(card, '%').click();
    await card.getByLabel('Percent off the plan price').fill('15');
    await page.context().setOffline(true);
    server.disconnect();
    await wait(page, 16_000);
    await expect(action(card, 'Save family discount')).toBeDisabled({ timeout: 15_000 });
    await expect(card).toContainText('Needs internet');
    await page.context().setOffline(false);
    server.reconnect();
    expect('familyDiscount' in gymRow(server)).toBe(false);
  });

  // ------------------------------------------------------------------------------------------------ b

  test(`F314 b ${look.size}: the front desk adds Meena with the family discount; what the owner reads`, async ({ page, browser }) => {
    const server = await gym(page, { members: [RAVI], desk: true });
    putSale(server, RAVI, 'ms-ravi');
    const desk = await deskDevice(browser, server);
    await fresh(desk, look, '/members');
    await desk.getByRole('button', { name: '+ Add member' }).first().click();
    const s = sheet(desk, 'Add member');
    await personSteps(s, { name: MEENA.name, phone: '98290 11005' });
    await pickPlan(s, 'monthly');
    await toPayment(s);
    await expect(total(s)).toHaveText('₹2,000');
    await expect(link(s)).toHaveText('Family discount (10%)');
    await shot(desk, look, 'payment-link', link(s));

    await link(s).click();
    await typeName(s, 'Ravi');
    await expect(hits(s)).toHaveCount(1);
    await expect(hits(s)).toContainText('Plan till 31 Oct');
    await tapHit(s, RAVI);
    await expect(link(s)).toHaveCount(0);
    await expect(reasons(s)).toHaveCount(0);
    await expect(discountBox(s)).toHaveValue('10');
    await expect(bill(s)).toContainText('₹150');
    await expect(total(s)).toHaveText('₹1,850');
    await expect(picked(s)).toContainText('Only your gym sees the reason. It is not printed on the receipt.');
    // Two people can have one name: the number says which one.
    await expect(s.getByTestId('family-picked-phone')).toHaveText('+91 98290 11001');
    await expect(picked(s)).not.toContainText('has no plan now');
    await shot(desk, look, 'payment-picked', picked(s));

    await received(s).fill('1000');
    await expect(bill(s)).toContainText('₹850');
    await toCheck(s);
    const row = s.getByTestId('r978-check-discount');
    await expect(row).toContainText('₹150 · Family discount with Ravi Kumar');
    await shot(desk, look, 'check-and-save', row);
    await s.getByTestId('r978-change-discount').click();
    await see(step(s, 'payment'));
    await see(picked(s));
    await expect(received(s)).toHaveValue('1000');
    await toCheck(s);
    await s.getByTestId('member-form-save').click();
    await see(desk.getByTestId('r995-saved'), { timeout: 15_000 });

    await expect.poll(() => server.rows('member').filter((m) => m.fullName === MEENA.name).length, { timeout: 15_000 }).toBe(1);
    const meena = server.rows('member').find((m) => m.fullName === MEENA.name);
    await expect.poll(() => salesOf(server, meena.id).length, { timeout: 15_000 }).toBe(1);
    const sale = newestOf(server, meena.id);
    expect(sale).toMatchObject({ priceP: 135_000, listPriceP: 150_000, joiningFeeP: 50_000, discountReason: 'Family discount', familyWith: RAVI.id, soldByName: DESK.name });
    expect(sale.dueOn).toBe('2026-10-24');
    expect(server.rows('payment').filter((p) => p.memberId === meena.id).map((p) => p.amountP)).toEqual([100_000]);
    // One sale, one record: nothing is written on Ravi's own plan.
    expect(salesOf(server, RAVI.id)).toHaveLength(1);
    expect(newestOf(server, RAVI.id)).not.toHaveProperty('familyWith');

    // The owner's page of Meena. (No check here of a plan that the owner sold: online, that sale keeps the owner's name too.)
    await fresh(page, look, `/members/${meena.id}`);
    await expect(main(page)).toContainText('₹150 discount · Family discount with Ravi Kumar', { timeout: 15_000 });
    await expect(page.getByTestId('sold-by')).toHaveText(`Sold by ${DESK.name}`);
    await expect(tile(page, 'Dues')).toContainText('₹850');
    await expect(page.getByTestId('family-named')).toHaveCount(0);
    await shot(page, look, 'meena-page', page.getByTestId('sold-by'));

    await fresh(page, look, `/members/${RAVI.id}`);
    await expect(page.getByTestId('family-named')).toHaveText('Named in 1 family discount', { timeout: 15_000 });
    await shot(page, look, 'ravi-page', page.getByTestId('family-named'));

    // The front desk reads who it was for, and not how often Ravi was named.
    await fresh(desk, look, `/members/${meena.id}`);
    await expect(main(desk)).toContainText('₹150 discount · Family discount with Ravi Kumar', { timeout: 15_000 });
    await fresh(desk, look, `/members/${RAVI.id}`);
    await see(exact(main(desk), 'Memberships'), { timeout: 15_000 });
    await expect(main(desk)).toContainText('1 Oct 2026 → 31 Oct 2026');
    await expect(desk.getByTestId('family-named')).toHaveCount(0);
  });

  // ------------------------------------------------------------------------------------------------ c

  test(`F314 c ${look.size}: her receipt shows ₹150 off, and never "Family" or "Ravi"`, async ({ page }) => {
    const server = await gym(page, { members: [RAVI, MEENA] });
    putSale(server, RAVI, 'ms-ravi');
    putSale(server, MEENA, 'ms-meena', { ...WITH_RAVI, joiningFeeP: 50_000, soldByName: DESK.name, dueOn: '2026-10-24' });
    const at = NOW.getTime() - HOUR;
    put(server, 'payment', 'pay-meena', {
      memberId: MEENA.id, membershipId: 'ms-meena', receiptNo: '2026-27/0042', amountP: 100_000, method: 'cash', paidOn: TODAY, reference: null, note: null, voided: false, voidReason: null,
      collectedBy: null, collectedByName: DESK.name, gstinAtSale: null, createdAt: at, updatedAt: at,
    });
    await fresh(page, look, '/receipts/pay-meena');
    const paper = page.locator('.print-sheet');
    await expect(paper).toHaveCount(1, { timeout: 15_000 });
    await expect(paper).toContainText('₹150');
    await expect(paper).not.toContainText(/family/i);
    await expect(paper).not.toContainText('Ravi');
    const reason = page.getByTestId('r995-staff-reason');
    await expect(reason).toContainText('Family discount');
    await expect(page.getByTestId('r995-staff-box')).not.toContainText('Ravi');
    const send = main(page).getByRole('link', { name: 'Send on WhatsApp' });
    await expect(send).toHaveCount(1);
    const text = decodeURIComponent((await send.getAttribute('href')) ?? '');
    expect(text).toContain('2026-27/0042');
    expect(text).not.toMatch(/family|ravi/i);
    await shot(page, look, 'receipt', reason);
  });

  // ------------------------------------------------------------------------------------------------ d

  test(`F314 d ${look.size}: renewals: one tap for Meena, Meena is offered to Ravi, and when nobody is offered`, async ({ page }) => {
    const server = await gym(page, { members: [RAVI, MEENA] });
    putSale(server, RAVI, 'ms-ravi');
    putSale(server, MEENA, 'ms-meena', { ...WITH_RAVI, createdAt: NOW.getTime() - 6 * HOUR });

    let s = await openSell(page, look, MEENA, { renew: true });
    await expect(link(s)).toHaveText('Family discount with Ravi Kumar again (10%)');
    // It is never given without a tap.
    await expect(total(s)).toHaveText('₹1,500');
    await expect(picked(s)).toHaveCount(0);
    await shot(page, look, 'payment-again', link(s));
    await link(s).click();
    await expect(search(s)).toHaveCount(0);
    await see(exact(picked(s), 'Family discount with Ravi Kumar'));
    await expect(total(s)).toHaveText('₹1,350');
    const renewed = await saveSale(s, server, MEENA.id);
    expect(renewed).toMatchObject({ priceP: 135_000, joiningFeeP: 0, startsOn: '2026-11-01', discountReason: 'Family discount', familyWith: RAVI.id });

    // Ravi renews: Meena's newest plan names him. He does not take it.
    s = await openSell(page, look, RAVI, { renew: true });
    await expect(link(s)).toHaveText('Family discount with Meena Joshi again (10%)');
    const plain = await saveSale(s, server, RAVI.id);
    expect(plain).toMatchObject({ priceP: 150_000, startsOn: '2026-11-01' });
    expect(plain.familyWith ?? null).toBe(null);
    expect(plain.discountReason ?? null).toBe(null);

    // A renewal of Meena without the discount ends the offer, for both.
    const later = { startsOn: '2026-12-01', endsOn: '2026-12-31', createdAt: NOW.getTime() + 6 * HOUR };
    putSale(server, MEENA, 'ms-meena-3', later);
    for (const who of [MEENA, RAVI]) {
      s = await openSell(page, look, who, { renew: true });
      await expect(link(s)).toHaveText('Family discount (10%)');
    }
    // That renewal is cancelled: it does not count, and the one before it does.
    putSale(server, MEENA, 'ms-meena-3', { ...later, cancelled: true });
    s = await openSell(page, look, MEENA, { renew: true });
    await expect(link(s)).toHaveText('Family discount with Ravi Kumar again (10%)');
    // Ravi has no plan that runs or is booked: he is not offered.
    putSale(server, RAVI, 'ms-ravi', ENDED);
    putSale(server, RAVI, plain.id, { ...plain, cancelled: true });
    s = await openSell(page, look, MEENA, { renew: true });
    await expect(link(s)).toHaveText('Family discount (10%)');
  });

  // ------------------------------------------------------------------------------------------------ e

  test(`F314 e ${look.size}: the search: three people, nobody, the buyer himself, and a plan that ended`, async ({ page }) => {
    const server = await gym(page, { members: [RAVI, RAVI_2, RAVI_SHAH, SITA, MEENA] });
    putSale(server, RAVI, 'ms-ravi');
    putSale(server, RAVI_2, 'ms-ravi-2', { endsOn: '2026-11-15' });
    putSale(server, SITA, 'ms-sita', ENDED);
    const s = await openSell(page, look, MEENA);
    await tall(link(s));
    await link(s).click();
    await typeName(s, 'R');
    await expect(hits(s)).toHaveCount(0);
    await expect(s.getByTestId('family-not-yet')).toHaveCount(0);
    await typeName(s, 'Ravi');
    await see(s.getByTestId('family-not-yet'));
    await expect(s.getByTestId('family-not-yet')).toHaveText('No discount is added yet. Tap the person to add it.');
    await expect(hits(s)).toHaveCount(3);
    // Two people with one name: each one has his own number.
    await expect(hits(s).filter({ hasText: RAVI.shown })).toContainText('Plan till 31 Oct');
    await expect(hits(s).filter({ hasText: RAVI_2.shown })).toContainText('Plan till 15 Nov');
    await expect(hits(s).nth(2)).toContainText('Ravi Shah');
    await expect(hits(s).nth(2)).toContainText('No plan now');
    for (let i = 0; i < 3; i += 1) await tall(hits(s).nth(i));
    await shot(page, look, 'search-three', hits(s).nth(2));

    await typeName(s, 'Zubin');
    await see(exact(s, NOBODY));
    await expect(hits(s)).toHaveCount(0);
    await shot(page, look, 'search-nobody', exact(s, NOBODY));
    // The buyer is never in the search.
    await typeName(s, 'Meena');
    await see(exact(s, NOBODY));
    await expect(hits(s)).toHaveCount(0);
    await tall(action(s, 'Close search'));
    await expect(s.getByTestId('family-close-search')).toHaveCount(1);
    await action(s, 'Close search').click();
    await expect(search(s)).toHaveCount(0);
    await expect(total(s)).toHaveText('₹2,000');

    // By the last digits of the phone; his plan ended, and the discount can still be given.
    await link(s).click();
    await typeName(s, '11004');
    await expect(hits(s)).toHaveCount(1);
    await tapHit(s, SITA);
    const amber = exact(picked(s), 'Sita Rao has no plan now. To take the discount off, tap “Remove family discount”.');
    await see(amber);
    await expect(total(s)).toHaveText('₹1,850');
    await shot(page, look, 'picked-no-plan-now', amber);
    const sale = await saveSale(s, server, MEENA.id);
    expect(sale).toMatchObject({ priceP: 135_000, familyWith: SITA.id });
  });

  test(`F314 e ${look.size}: change the sum and the person, remove, another plan, and a PT plan`, async ({ page }) => {
    const server = await gym(page, { plans: ['monthly', 'quarterly', 'pt'], members: [RAVI, SITA, MEENA] });
    putSale(server, RAVI, 'ms-ravi');
    putSale(server, SITA, 'ms-sita');
    const s = await openSell(page, look, MEENA);
    await giveFamily(s, RAVI);
    await discountBox(s).fill('20');
    await expect(total(s)).toHaveText('₹1,700');
    await see(exact(picked(s), 'Family discount with Ravi Kumar'));
    await received(s).fill('700');
    await tall(action(picked(s), 'Change person'));
    await expect(picked(s).getByTestId('family-change-person')).toHaveCount(1);
    await action(picked(s), 'Change person').click();
    // "Give a discount" is not on the page now, so the line does not name it.
    await typeName(s, 'Zubin');
    await see(exact(s, NOBODY_ELSE));
    await expect(s).not.toContainText(NOBODY);
    await typeName(s, 'Sita');
    await tapHit(s, SITA);
    // The sum and the money typed stay; only the name is new.
    await expect(discountBox(s)).toHaveValue('20');
    await expect(total(s)).toHaveText('₹1,700');
    await expect(received(s)).toHaveValue('700');
    await expect(picked(s)).not.toContainText('Ravi');

    await tall(action(picked(s), 'Remove family discount'));
    await expect(picked(s).getByTestId('family-remove')).toHaveCount(1);
    await action(picked(s), 'Remove family discount').click();
    await expect(picked(s)).toHaveCount(0);
    await expect(total(s)).toHaveText('₹2,000');
    await expect(received(s)).toHaveValue('');
    await expect(link(s)).toHaveText('Family discount (10%)');

    // Another gym plan: the gym's number comes off the new price, and Ravi stays.
    await giveFamily(s, RAVI);
    await changePlan(s, 'quarterly');
    await see(exact(picked(s), 'Family discount with Ravi Kumar'));
    await expect(discountBox(s)).toHaveValue('10');
    await expect(total(s)).toHaveText('₹4,100');

    // A PT plan: no link and no family discount. Back on a gym plan nobody is picked.
    await changePlan(s, 'pt');
    await expect(total(s)).toHaveText('₹3,000');
    for (const gone of [link(s), picked(s), tooHigh(s)]) await expect(gone).toHaveCount(0);
    await changePlan(s, 'monthly');
    await expect(link(s)).toHaveText('Family discount (10%)');
    await expect(picked(s)).toHaveCount(0);
    await expect(total(s)).toHaveText('₹2,000');
  });

  // ------------------------------------------------------------------------------------------------ f

  test(`F314 f ${look.size}: an empty discount box: Ravi stays, and nothing of it is saved`, async ({ page }) => {
    const server = await gym(page, { plans: ['monthly', 'quarterly'], members: [RAVI, MEENA] });
    putSale(server, RAVI, 'ms-ravi');
    const s = await openSell(page, look, MEENA);
    await giveFamily(s, RAVI);
    await discountBox(s).fill('');
    await see(exact(picked(s), EMPTY_BOX));
    await see(exact(picked(s), 'Family discount with Ravi Kumar'));
    await expect(total(s)).toHaveText('₹2,000');
    await shot(page, look, 'picked-empty-box', exact(picked(s), EMPTY_BOX));

    // ₹300 typed again is with Ravi, and asks for no reason.
    await inRupees(s).click();
    await discountBox(s).fill('300');
    await expect(total(s)).toHaveText('₹1,700');
    await see(exact(picked(s), 'Family discount with Ravi Kumar'));
    await expect(picked(s)).not.toContainText(EMPTY_BOX);
    await expect(reasons(s)).toHaveCount(0);

    // After "Remove", the same ₹300 is a discount by hand: it needs a reason.
    await action(picked(s), 'Remove family discount').click();
    await openSaleBox(s, 'discount');
    await discountBox(s).fill('300');
    await expect(total(s)).toHaveText('₹1,700');
    await see(reasons(s));
    await formNext(s);
    await see(s.getByRole('alert').first());
    await expect(step(s, 'payment')).toHaveCount(1);
    await expect(step(s, 'check')).toHaveCount(0);

    // Emptied, and then another plan: the box stays empty, and no discount comes back by itself.
    await giveFamily(s, RAVI);
    await expect(total(s)).toHaveText('₹1,850');
    await discountBox(s).fill('');
    await changePlan(s, 'quarterly');
    await expect(discountBox(s)).toHaveValue('');
    await see(exact(picked(s), 'Family discount with Ravi Kumar'));
    await see(exact(picked(s), EMPTY_BOX));
    await expect(total(s)).toHaveText('₹4,500');

    await toCheck(s);
    await expect(s.getByTestId('r978-check-discount')).toHaveCount(0);
    const sale = await saveSale(s, server, MEENA.id);
    expect(sale).toMatchObject({ planId: 'quarterly', priceP: 400_000, joiningFeeP: 50_000 });
    expect(sale.discountReason ?? null).toBe(null);
    expect(sale.familyWith ?? null).toBe(null);
  });

  // ------------------------------------------------------------------------------------------------ g

  test(`F314 g ${look.size}: ₹500 off on a ₹100 plan, and 1% of ₹99: the total and the QR stay right`, async ({ page }) => {
    const server = await gym(page, { family: { amountP: 50_000 }, plans: ['monthly', 'weekly', 'trial'], members: [RAVI, MEENA] });
    putSale(server, RAVI, 'ms-ravi');
    const TOO_HIGH = 'The family discount of ₹500 is more than this plan’s price. You can type a lower discount yourself.';
    let s = await openSell(page, look, MEENA, { plan: 'weekly' });
    await expect(tooHigh(s)).toHaveText(TOO_HIGH);
    await expect(link(s)).toHaveCount(0);
    await expect(total(s)).toHaveText('₹600');
    await action(s, 'Show UPI QR for ₹600').click();
    await qrAsksFor(s, 600, 'Meena, Weekly');
    await shot(page, look, 'payment-too-high', tooHigh(s));

    // Ravi is picked on the Monthly plan first, and this plan after.
    s = await openSell(page, look, MEENA);
    await expect(link(s)).toHaveText('Family discount (₹500)');
    await expect(tooHigh(s)).toHaveCount(0);
    await giveFamily(s, RAVI);
    await expect(discountBox(s)).toHaveValue('500');
    await expect(total(s)).toHaveText('₹1,500');
    await changePlan(s, 'weekly');
    await expect(discountBox(s)).toHaveValue('');
    await expect(tooHigh(s)).toHaveText(TOO_HIGH);
    await see(exact(picked(s), 'Family discount with Ravi Kumar'));
    await expect(picked(s)).not.toContainText(EMPTY_BOX);
    await expect(total(s)).toHaveText('₹600');
    await action(s, 'Show UPI QR for ₹600').click();
    await qrAsksFor(s, 600, 'Meena, Weekly');
    // The panel emptied the box, not the desk: back on the Monthly plan the gym's number is there again.
    await changePlan(s, 'monthly');
    await expect(discountBox(s)).toHaveValue('500');
    await see(exact(picked(s), 'Family discount with Ravi Kumar'));
    await expect(total(s)).toHaveText('₹1,500');
    // 1% typed on a plan of ₹99: a sum stands in the box, but it comes to nothing.
    await changePlan(s, 'trial');
    await s.getByRole('group', { name: 'Discount in' }).getByRole('button', { name: '%', exact: true }).click();
    await discountBox(s).fill('1');
    await see(exact(picked(s), ZERO));
    await expect(picked(s)).not.toContainText(EMPTY_BOX);
    await expect(total(s)).toHaveText('₹99');
    await shot(page, look, 'picked-comes-to-zero', exact(picked(s), ZERO));

    // 1% of ₹99 is nothing in whole rupees: no link and no line. On the Monthly plan it is ₹15.
    setFamily(server, { percent: 1 });
    s = await openSell(page, look, MEENA, { plan: 'trial' });
    await expect(total(s)).toHaveText('₹99');
    for (const none of [link(s), tooHigh(s), picked(s)]) await expect(none).toHaveCount(0);
    await changePlan(s, 'monthly');
    await expect(link(s)).toHaveText('Family discount (1%)');
  });

  // ------------------------------------------------------------------------------------------------ h

  test(`F314 h ${look.size}: a discount by hand and UPI money were there first`, async ({ page }) => {
    const server = await gym(page, { members: [RAVI, MEENA] });
    putSale(server, RAVI, 'ms-ravi');
    const s = await openSell(page, look, MEENA);
    const byHand = async () => {
      await received(s).fill('1700');
      await s.getByTestId('tile-sale-paid-by-upi').click();
      await see(upiTick(s));
      await upiTick(s).check();
      await expect(upiTick(s)).toBeChecked();
    };
    await openSaleBox(s, 'discount');
    await discountBox(s).fill('300');
    await reasons(s).getByRole('button', { name: 'Festival offer', exact: true }).click();
    await expect(total(s)).toHaveText('₹1,700');
    await byHand();

    await giveFamily(s, RAVI);
    await expect(discountBox(s)).toHaveValue('10');
    await expect(bill(s)).toContainText('₹150');
    await expect(total(s)).toHaveText('₹1,850');
    await expect(received(s)).toHaveValue('');
    await expect(upiTick(s)).toHaveCount(0);
    await expect(reasons(s)).toHaveCount(0);
    // The same amount typed again needs a new tick.
    await received(s).fill('1700');
    await see(upiTick(s));
    await expect(upiTick(s)).not.toBeChecked();
    await upiTick(s).check();

    // Removing it empties them too, and "Festival offer" does not come back.
    await action(picked(s), 'Remove family discount').click();
    await expect(received(s)).toHaveValue('');
    await expect(total(s)).toHaveText('₹2,000');
    await received(s).fill('1700');
    await see(upiTick(s));
    await expect(upiTick(s)).not.toBeChecked();
    await openSaleBox(s, 'discount');
    await discountBox(s).fill('300');
    await see(reasons(s));
    await expect(reasons(s).getByRole('button', { pressed: true })).toHaveCount(0);
  });

  test(`F314 h ${look.size}: a tap on the link is not typing, and the owner's lower price is the family discount`, async ({ page }) => {
    const server = await gym(page, { members: [RAVI, MEENA] });
    putSale(server, RAVI, 'ms-ravi');
    let s = await openSell(page, look, MEENA);
    await giveFamily(s, RAVI);
    await expect(discountBox(s)).toHaveValue('10');
    await cross(s).click();
    await expect(s).toBeHidden();

    // A sum typed by hand is typing: the form asks first.
    s = await openSell(page, look, MEENA);
    await giveFamily(s, RAVI);
    await discountBox(s).fill('20');
    await cross(s).click();
    await see(question(s));
    await question(s).getByTestId('form-close-keep').click();
    await expect(discountBox(s)).toHaveValue('20');

    // "Change price": no reason is asked for, so the line under the box does not speak of one.
    await action(s, 'Change price').click();
    await see(exact(s, 'Leave this box blank to keep the plan price. If you type a lower price, it counts as the family discount.'));
    await expect(s).not.toContainText('you must pick a reason below');
    await s.getByLabel('Plan price', { exact: true }).fill('1200');
    await expect(total(s)).toHaveText('₹1,700');
    await expect(reasons(s)).toHaveCount(0);
    await shot(page, look, 'picked-change-price', picked(s));
    const sale = await saveSale(s, server, MEENA.id);
    expect(sale).toMatchObject({ priceP: 120_000, discountReason: 'Family discount', familyWith: RAVI.id });
  });

  // ------------------------------------------------------------------------------------------------ i

  test(`F314 i ${look.size}: Add member: the picked person turns out to be the buyer`, async ({ page }) => {
    const server = await gym(page, { members: [RAVI] });
    putSale(server, RAVI, 'ms-ravi');
    await fresh(page, look, '/members');
    await page.getByRole('button', { name: '+ Add member' }).first().click();
    const s = sheet(page, 'Add member');
    await personSteps(s, { name: 'R Kumar', phone: '98290 11009' });
    await pickPlan(s, 'monthly');
    await toPayment(s);
    await giveFamily(s, RAVI);
    await expect(total(s)).toHaveText('₹1,850');

    for (const key of ['plan', 'name', 'number']) {
      await s.getByTestId('r978-back').click();
      await see(step(s, key));
    }
    await s.getByLabel('Mobile number').fill('98290 11001');
    await formNext(s);
    await see(s.getByTestId('r978-same-yes'));
    await s.getByTestId('r978-same-yes').click();
    await s.getByTestId('r995-same-confirm-yes').click();
    await see(s.getByTestId('r978-linked'));
    await toPayment(s);
    await expect(picked(s)).toHaveCount(0);
    await expect(link(s)).toHaveText('Family discount (10%)');
    // His own next plan: the full price, and no joining fee a second time.
    await expect(total(s)).toHaveText('₹1,500');
    await toCheck(s);
    await expect(s.getByTestId('r978-check-discount')).toHaveCount(0);
    await s.getByTestId('member-form-save').click();
    await expect.poll(() => salesOf(server, RAVI.id).length, { timeout: 15_000 }).toBe(2);
    const sale = newestOf(server, RAVI.id);
    expect(sale.priceP).toBe(150_000);
    expect(sale.familyWith ?? null).toBe(null);
    expect(sale.discountReason ?? null).toBe(null);
    expect(server.rows('member')).toHaveLength(1);
  });

  // ------------------------------------------------------------------------------------------------ j

  test(`F314 j ${look.size}: a request that pays at the desk has the link; one that was paid online has not`, async ({ page }) => {
    const server = await gym(page, { members: [RAVI] });
    putSale(server, RAVI, 'ms-ravi');
    asksToJoin(server, 'join-desk', 'Riya Shah', '+919829011006');
    asksToJoin(server, 'join-paid', 'Kavya Rao', '+919829011007');
    await paidOnline(page, 'join-paid');

    await fresh(page, look, '/');
    const make = requestRow(page, 'join-desk').getByRole('button', { name: 'Make Riya Shah a member' });
    await see(make, { timeout: 20_000 });
    await make.click();
    let s = sheet(page, 'Membership request');
    await toPayment(s);
    await expect(link(s)).toHaveText('Family discount (10%)');
    await giveFamily(s, RAVI);
    await expect(bill(s)).toContainText('₹150');

    await fresh(page, look, '/');
    const approve = requestRow(page, 'join-paid').getByRole('button', { name: 'Approve Kavya Rao' });
    await see(approve, { timeout: 20_000 });
    await approve.click();
    s = sheet(page, 'Membership request');
    await see(step(s, 'plan'), { timeout: 15_000 });
    await expect(s.getByTestId('r978-paid-summary')).toContainText('Paid in full');
    await expect(link(s)).toHaveCount(0);
    await formNext(s);
    await see(step(s, 'check'));
    await expect(step(s, 'payment')).toHaveCount(0);
    await expect(s.getByTestId('r978-check-discount')).toHaveCount(0);
    await s.getByTestId('member-form-save').click();
    await expect.poll(() => server.rows('member').some((m) => m.fullName === 'Kavya Rao'), { timeout: 20_000 }).toBe(true);
    const kavya = server.rows('member').find((m) => m.fullName === 'Kavya Rao');
    await expect.poll(() => salesOf(server, kavya.id).length, { timeout: 15_000 }).toBe(1);
    const sale = newestOf(server, kavya.id);
    expect(sale.priceP).toBe(150_000);
    expect(sale.familyWith ?? null).toBe(null);
    expect(sale.discountReason ?? null).toBe(null);
  });

  // ------------------------------------------------------------------------------------------------ k

  test(`F314 k ${look.size}: no internet: the sale waits here and goes once, with its family member`, async ({ page }) => {
    const server = await gym(page, { members: [RAVI, MEENA] });
    putSale(server, RAVI, 'ms-ravi');
    const s = await openSell(page, look, MEENA);
    await page.context().setOffline(true);
    server.disconnect();
    await wait(page, 16_000);
    await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 15_000 });
    await giveFamily(s, RAVI);
    await expect(total(s)).toHaveText('₹1,850');
    await sellSave(s);
    await expect(s).toBeHidden({ timeout: 20_000 });
    await expect(main(page)).toContainText('₹150 discount · Family discount with Ravi Kumar');
    await see(main(page).getByText('Waiting to send').first());
    expect(salesOf(server, MEENA.id)).toHaveLength(0);

    await page.context().setOffline(false);
    server.reconnect();
    await wait(page, 16_000);
    await expect.poll(() => salesOf(server, MEENA.id).length, { timeout: 25_000 }).toBe(1);
    const sale = newestOf(server, MEENA.id);
    expect(sale).toMatchObject({ priceP: 135_000, discountReason: 'Family discount', familyWith: RAVI.id });
    await expect(main(page).getByText('Waiting to send')).toHaveCount(0, { timeout: 15_000 });
    // A later look and a new load send nothing again.
    await wait(page, 16_000);
    await fresh(page, look, `/members/${MEENA.id}`);
    await expect(main(page)).toContainText('₹150 discount · Family discount with Ravi Kumar', { timeout: 15_000 });
    expect(salesOf(server, MEENA.id)).toHaveLength(1);
    expect(server.pushes.flat().filter((r) => r.k === 'membership' && r.id === sale.id)).toHaveLength(1);
  });

  // ------------------------------------------------------------------------------------------------ l

  test(`F314 l ${look.size}: the setting is off: no link, and the message is not offered`, async ({ page }) => {
    const server = await gym(page, { family: null, members: [RAVI, MEENA] });
    putSale(server, RAVI, 'ms-ravi');
    const s = await openSell(page, look, MEENA);
    for (const none of [link(s), tooHigh(s), picked(s)]) await expect(none).toHaveCount(0);
    await see(s.getByTestId('sale-give-discount'));

    await fresh(page, look, '/messages/family');
    await expect(action(kinds(page), 'Gym news')).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 });
    await expect(ready(page).getByRole('button', { pressed: true })).toHaveCount(0);
    await expect(title(page)).toHaveCount(0);
    await action(kinds(page), 'Offers').click();
    await expect(ready(page).getByRole('button')).toHaveCount(5);
    await expect(family(page)).toHaveCount(0);
  });

  test(`F314 l ${look.size}: the message says the gym's number, and follows it while it is open`, async ({ page }) => {
    const server = await gym(page, { members: [RAVI, MEENA] });
    await fresh(page, look, '/messages/family');
    await expect(family(page)).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 });
    await expect(ready(page).getByRole('button')).toHaveCount(6);
    await page.getByRole('group', { name: 'Language of the message' }).getByRole('button', { name: 'English' }).click();
    await expect(title(page)).toHaveValue('Train with your family: 10% off');
    await expect(words(page)).toHaveValue(bodyFor('10%'));
    // The number comes from Plans: no box for it.
    const from = exact(page, 'The discount comes from your Plans page: 10% off.');
    await see(from);
    await expect(page.getByLabel('Discount', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('In', { exact: true })).toHaveCount(0);
    // No last day: the message can be sent, and says nothing about a day.
    await expect(page.getByText(/^Fill in: /)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Send in the app' })).toBeEnabled();
    const after = exact(page, 'Switch the discount off on Plans after this day.');
    await expect(after).toHaveCount(0);
    await shot(page, look, 'message-no-last-day', from);

    const till = page.getByLabel('Till (optional)', { exact: true });
    await till.fill('2026-10-31');
    await expect(words(page)).toHaveValue(/ Offer till .*31 Oct.*\.$/);
    await see(after);
    await shot(page, look, 'message-last-day', after);
    await till.fill('');
    await expect(words(page)).toHaveValue(bodyFor('10%'));

    // The send sheet is open, and another device makes it 15%.
    await openQueue(page);
    await expect(queue(page)).toContainText('10%');
    setFamily(server, { percent: 15 });
    await wait(page, 16_000);
    await see(exact(page, NEW_NUMBER('15%')), { timeout: 15_000 });
    await expect(queue(page)).toHaveCount(0);
    await expect(title(page)).toHaveValue('Train with your family: 15% off');
    await expect(words(page)).toHaveValue(bodyFor('15%'));

    // Words changed by hand and the question "Send now?": the next number takes their place.
    await title(page).fill('Bring your family');
    await askToSend(page);
    setFamily(server, { amountP: 20_000 });
    await wait(page, 16_000);
    await see(exact(page, NEW_NUMBER('₹200')), { timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Yes, send' })).toHaveCount(0);
    await expect(title(page)).toHaveValue('Train with your family: ₹200 off');

    // The send sheet is open, and another device switches it off.
    await openQueue(page);
    setFamily(server, null);
    await wait(page, 16_000);
    await see(exact(page, NOW_OFF), { timeout: 15_000 });
    await expect(queue(page)).toHaveCount(0);
    await expect(family(page)).toHaveCount(0);
    await expect(ready(page).getByRole('button', { pressed: true })).toHaveCount(0);
    await expect(title(page)).toHaveCount(0);
    expect(server.messages).toHaveLength(0);
  });
}
