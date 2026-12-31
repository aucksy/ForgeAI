// R-1360 (F631, openspec paid-or-not-known): the desk never reads "not paid" about a person who may have paid online. On the
// real gym panel, against the pretend gym server and a pretend /api/pay; a phone (360 x 780) and a computer (1280 x 800), dark.
//  - the payments cannot be read, or the payment company is silent: Today and Enquiries say so, and "Make member" asks first;
//  - paid a minute ago: "Approve" on Today, "Open Today" in Enquiries; a slow answer still counts;
//  - "Decline" in Enquiries reads first; the desk is never stopped: "Make member" goes on, and the open link is closed then;
//  - still works: join payments are held (all gyms today), a free trial, a typed enquiry.
// The server's half: deploy/panel/payNoAnswer.test.mjs. Made-up people only.
// Pictures go to e2e/.results/uat/paid-known-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { NOW, TODAY, addPlan, expectFitsPhone, formStep, openApp, openPageAfterSave, requestOpensAt, see, sheet, startOnlineGym, toCheck, openRequests } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
test.use({ serviceWorkers: 'block' });

const SIZES = [['phone', 360, 780], ['computer', 1280, 800]];
const NEHA = 'join-0a1b2c3d4e5f60718293a4b5c6d7e8f9';
const LINK = 'pr_aaaaaaaaaaaaaaaaaaaa';
const UNKNOWN = '₹1,500 · We could not check if they paid online';
const HELD = '₹1,500 to pay at the desk · Not paid yet';
const UNREAD = 'Could not check their online payment. Check your internet and try again.';

const row = (page, id = NEHA) => page.locator(`[data-request-row="${id}"]`);
const make = (page, id = NEHA) => row(page, id).getByTestId('join-make-member');
const question = (page) => page.getByTestId('join-money-sheet');
const form = (page) => sheet(page, 'Membership request');
const kept = (server, id = NEHA) => server.records.get(`enquiry:${id}`)?.d;
const link = (o = {}) => ({
  id: LINK, ref: NEHA, kind: 'join', memberId: null, amountP: 150_000, label: 'Joining: Monthly', note: '', upiId: null, payee: 'Gym', provider: 'razorpay', providerName: 'Razorpay',
  testMode: false, url: 'https://rzp.io/i/x', status: 'open', failed: false, paidP: 0, method: null, paymentId: null, paidAt: null, late: false, receiptNo: null, recorded: false,
  createdAt: NOW.toISOString(), expiresAt: null, said: false, ...o,
});
const paid = (o = {}) => link({ status: 'paid', paidP: 150_000, method: 'upi', paymentId: 'pay_NEHA1', paidAt: NOW.toISOString(), ...o });

function put(server, id, d) {
  server.version += 1;
  const at = NOW.getTime() - 3_600_000;
  server.records.set(`enquiry:${id}`, {
    k: 'enquiry', id, x: false, ver: server.version,
    d: { id, gymId: server.gym.gymId, interest: 'Joined online: Monthly', followUpOn: TODAY, status: 'open', memberId: null, source: null, createdAt: at, updatedAt: at, ...d },
  });
}
/** "Become a member", as the gym server keeps it (0077, 0081; a free trial: 0088). */
function asksToJoin(server, id, name, phone, trial = null, startsOn = TODAY) {
  const at = NOW.getTime() - 3_600_000;
  const plan = [...server.records.values()].find((x) => x.k === 'plan' && !x.x).id;
  const priceP = trial ? 0 : 150_000;
  put(server, id, {
    name, phone,
    selfJoin: {
      v: 1, name, gender: 'female', planId: trial ? '' : plan, planName: trial ? '' : 'Monthly', durationUnit: 'month', durationCount: 1, priceP, joiningFeeP: 0, totalP: priceP,
      startsOn, pay: 'desk', paid: false, phoneChecked: true, lang: 'en', consents: { adultAt: at, healthAt: at, wording: '2026-11-14' }, at, ...(trial ? { trial } : {}),
    },
  });
}

/**
 * The pretend server. `live`: people can pay when they join. `down`: the payments cannot be read. `wait`: milliseconds before
 * an answer. `onCancel`: what the company says when a link is closed ({ status } or { asked: false }).
 */
async function payments(page, o = {}) {
  const pay = { live: true, down: false, wait: 0, joins: [], onCancel: {}, asked: [], cancelled: [], ...o };
  await page.context().route('**/api/switches', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: false, joinPay: pay.live, aiCharge: false }) }));
  await page.route('**/api/pay/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
    const body = route.request().postDataJSON() ?? {};
    const json = (x, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) }).catch(() => undefined);
    if (path === 'desk') {
      const connection = { provider: 'razorpay', mode: 'live', testMode: false, via: 'keys', hint: '3456', on: true, offReason: '', connectedAt: '2026-10-17T04:00:00.000Z' };
      return json({ connectOn: true, testMode: false, canManage: true, providers: [{ id: 'razorpay', name: 'Razorpay', fields: [], oauth: false, connection }], switches: { ready: true, app: true, web: true } });
    }
    if (path === 'joins') {
      pay.asked.push(body.enquiry ?? '');
      const { down, wait } = pay;
      if (wait) await new Promise((r) => setTimeout(r, wait));
      return down ? json({ error: 'FAILED' }, 500) : json({ joins: pay.joins });
    }
    if (path === 'cancel') {
      if (pay.down) return json({ error: 'FAILED' }, 500);
      pay.cancelled.push(body.id);
      const { asked, ...change } = pay.onCancel;
      pay.joins = pay.joins.map((j) => (j.id === body.id ? { ...j, status: 'cancelled', ...change } : j));
      return json({ request: pay.joins.find((j) => j.id === body.id), ...(asked === false ? { asked } : {}) });
    }
    return json(path === 'paid' ? { paid: [], shopPaid: [] } : { on: false, why: 'NOT_READY' });
  });
  return pay;
}

async function gym(page, width, height, o) {
  await page.setViewportSize({ width: 375, height: 812 });
  const pay = await payments(page, o);
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await page.evaluate(() => localStorage.setItem('forgeai.theme.v1', 'dark'));
  await page.setViewportSize({ width, height });
  asksToJoin(server, NEHA, 'Neha Singh', '+919000077005');
  return { server, pay };
}
async function go(page, path, lang = 'en') {
  await page.evaluate(([p, l]) => {
    localStorage.setItem('forgeai.lang.v1', l);
    window.location.hash = p;
  }, [path, lang]);
  await page.reload();
  if (path === '/') await openRequests(page, 'online-join');
}

for (const [size, width, height] of SIZES) {
  const shot = async (page, name, at) => {
    if (at) await see(at);
    await expectFitsPhone(page, `(${name})`);
    await page.screenshot({ path: `${DIR}/paid-known-${size}-${name}.png`, animations: 'disabled' });
  };
  const add = (page) => page.getByTestId('enquiry-add-member');

  test(`F631 ${size}: Today: the payments cannot be read: the line says so, "Make member" asks, "Check again" works`, async ({ page }) => {
    const { pay } = await gym(page, width, height, { down: true });
    await go(page, '/');
    await see(row(page).getByText(UNKNOWN), { timeout: 20_000 });
    await expect(row(page)).not.toContainText('Not paid');
    await shot(page, '1-today-not-read', row(page));

    await make(page).click();
    await see(sheet(page, 'Did Neha pay online?'));
    await see(question(page).getByText('We could not check. Ask them to show the payment on their phone. If they paid online, do not take the money again.'));
    expect(pay.asked.at(-1), 'their payments are asked about first').toBe(NEHA);
    await shot(page, '2-question');
    await page.getByTestId('join-money-again').click();
    await see(question(page).getByText('We still could not check. Try again in a minute, or look at the payment on their phone.'));
    await shot(page, '3-question-again');

    // Now it answers, and nothing was paid: the form opens with the old words, and the row is true again.
    pay.down = false;
    await page.getByTestId('join-money-again').click();
    await see(form(page).getByText('Neha asked to become a member. They have not paid yet.'), { timeout: 15_000 });
    await expect(question(page)).toHaveCount(0);
    await form(page).getByRole('button', { name: 'Close', exact: true }).click();
    await see(row(page).getByText(HELD));
  });

  test(`F631 ${size}: Today: the first reading is slow, then the true line; a payment of one minute ago gives Approve`, async ({ page }) => {
    const { pay } = await gym(page, width, height, { wait: 5000 });
    await go(page, '/');
    await see(row(page).getByText('₹1,500 · Checking if they paid online…'), { timeout: 20_000 });
    await shot(page, '4-today-checking', row(page));
    await see(row(page).getByText(HELD), { timeout: 15_000 });

    // Two fast taps: one check runs. She has paid since the last reading: no form, and her row has "Approve".
    pay.wait = 800;
    pay.joins = [paid()];
    const before = pay.asked.length;
    await make(page).dblclick();
    await see(row(page).getByText('Checking…'));
    await see(page.locator('#needs-online-joins').getByText('Neha Singh has just paid online. Tap Approve instead.'), { timeout: 15_000 });
    await expect(row(page).getByTestId('join-approve')).toHaveCount(1);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(pay.asked.length - before).toBe(1);
    await shot(page, '5-today-just-paid', row(page));
  });

  test(`F631 ${size}: Today: no answer in 6 seconds: the question; money that is found later moves it to Approve`, async ({ page }) => {
    const { pay } = await gym(page, width, height);
    await go(page, '/');
    await see(row(page).getByText(HELD), { timeout: 20_000 });
    pay.wait = 9000;
    pay.joins = [paid()];
    await make(page).click();
    await see(question(page), { timeout: 10_000 });
    await see(row(page).getByTestId('join-approve'), { timeout: 15_000 });
    await expect(question(page)).toHaveCount(0);
    await see(page.locator('#needs-online-joins').getByText('Neha Singh has just paid online. Tap Approve instead.'));
  });

  test(`R-1360 ${size}: the desk goes on without an answer, then the money comes in: the open form says so`, async ({ page }) => {
    const { server, pay } = await gym(page, width, height);
    await go(page, '/');
    await see(row(page).getByText(HELD), { timeout: 20_000 });
    pay.wait = 10_000;
    pay.joins = [paid()];
    await make(page).click();
    await see(question(page), { timeout: 10_000 });
    await page.getByTestId('join-money-go').click();
    await see(form(page));
    const late = sheet(page, 'Neha already paid online');
    await see(late, { timeout: 15_000 });
    await shot(page, '13-paid-while-form-open');
    await late.getByRole('button', { name: 'Open Today', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await see(row(page).getByTestId('join-approve'));
    expect(kept(server).status).toBe('open');
  });

  test(`F631 ${size}: the payment company is silent: the desk goes on, the form never says "not paid", and the open link is closed after the save`, async ({ page }) => {
    const { server, pay } = await gym(page, width, height, { joins: [link({ unsure: true })], onCancel: { asked: false, unsure: true } });
    await go(page, '/');
    await see(row(page).getByText(UNKNOWN), { timeout: 20_000 });
    await make(page).click();
    await see(question(page), { timeout: 10_000 });
    expect(pay.cancelled).toEqual([LINK]);
    // She pays at the desk. A second link that she opened meanwhile is closed when she is saved.
    pay.joins = [...pay.joins, link({ id: 'pr_bbbbbbbbbbbbbbbbbbbb' })];
    await page.getByTestId('join-money-go').click();
    const add2 = form(page);
    await requestOpensAt(add2, 'payment', { name: 'Neha Singh' });
    await expect(add2).toContainText('Neha asked to become a member.');
    await expect(add2).not.toContainText('They have not paid yet');
    await shot(page, '6-form-nobody-knows');
    await formStep(add2, 'plan');
    await toCheck(add2);
    await add2.getByRole('button', { name: 'Approve, ₹1,500 still due', exact: true }).click();
    await openPageAfterSave(page, 'Neha Singh');
    await expect.poll(() => kept(server).status, { timeout: 15_000 }).toBe('joined');
    await expect.poll(() => pay.cancelled).toEqual([LINK, 'pr_bbbbbbbbbbbbbbbbbbbb']);
  });

  test(`F631 ${size}: Enquiries: the same line, the question, "Open Today" for a person who paid, "says they paid"`, async ({ page }) => {
    const { pay } = await gym(page, width, height, { down: true });
    await go(page, '/enquiries');
    const line = page.getByTestId('enquiry-join-pay');
    await see(line.getByText(UNKNOWN), { timeout: 20_000 });
    await shot(page, '7-enquiries-not-read', line);
    await add(page).click();
    await see(sheet(page, 'Did Neha pay online?'));

    // "Check again" finds the payment: the question becomes "already paid", and Today opens at her row.
    pay.down = false;
    pay.joins = [paid()];
    await page.getByTestId('join-money-again').click();
    const already = sheet(page, 'Neha already paid online');
    await see(already.getByText('Neha paid online. Approve the request on Today, so that the money gets its receipt.'), { timeout: 15_000 });
    await expect(line).toHaveText('Paid online ₹1,500');
    await shot(page, '8-enquiries-paid');
    await page.getByTestId('join-money-today').click();
    await see(row(page).getByTestId('join-approve'), { timeout: 15_000 });

    // "Approve" can be impossible (the plan is gone, the money was given back): "Make member" still goes on.
    await go(page, '/enquiries');
    await see(line.getByText('Paid online ₹1,500'), { timeout: 20_000 });
    await add(page).click();
    await see(already);
    await page.getByTestId('join-money-go').click();
    await see(form(page));
    await expect(form(page)).not.toContainText('They have not paid yet');
    await form(page).getByRole('button', { name: 'Close', exact: true }).click();

    pay.joins = [link({ provider: null, providerName: null, url: null, said: true })];
    await add(page).click();
    await see(question(page).getByText('Neha says they paid by UPI. Look in your bank first. If the money is there, do not take it again.'));
    await shot(page, '9-enquiries-says-paid');
    await page.getByTestId('join-money-not-now').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(pay.cancelled, 'nothing was closed on the way').toEqual([]);
  });

  test(`F631 ${size}: Enquiries: "Decline" reads the payments first; it opens nothing when they cannot be read`, async ({ page }) => {
    const { server, pay } = await gym(page, width, height, { down: true });
    await go(page, '/enquiries');
    await see(page.getByTestId('enquiry-join-pay').getByText(UNKNOWN), { timeout: 20_000 });
    await page.getByTestId('r978-row-decline').click();
    await see(page.getByTestId('enquiry-pay-unread').getByText(UNREAD));
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await shot(page, '10-decline-not-read', page.getByTestId('enquiry-pay-unread'));

    // Nothing paid: the box opens. She pays while it is open: "Yes, decline" says so and declines nobody.
    pay.down = false;
    await page.getByTestId('r978-row-decline').click();
    const box = sheet(page, 'Decline Neha’s request?');
    await see(box);
    await expect(page.getByTestId('enquiry-pay-unread')).toHaveCount(0);
    pay.joins = [paid()];
    await box.getByRole('button', { name: 'Not a real request' }).click();
    await box.getByTestId('r978-decline-confirm').click();
    await see(box.getByText('Neha has just paid online. Check the payment before you decline.'), { timeout: 15_000 });
    expect(kept(server).status).toBe('open');
  });

  test(`F631 ${size}: still works: join payments are held: no new word, no question and no new reading at a tap`, async ({ page }) => {
    const { server, pay } = await gym(page, width, height, { live: false, down: true });
    await go(page, '/');
    await see(row(page).getByText(HELD), { timeout: 20_000 });
    await expect.poll(() => pay.asked.length).toBeGreaterThan(0);
    const before = pay.asked.filter(Boolean).length;
    await make(page).click();
    await see(form(page).getByText('Neha asked to become a member. They have not paid yet.'));
    await form(page).getByRole('button', { name: 'Close', exact: true }).click();
    await go(page, '/enquiries');
    await see(page.getByTestId('enquiry-join-pay').getByText('Pays at the desk ₹1,500'), { timeout: 20_000 });
    await add(page).click();
    await see(form(page));
    expect(pay.asked.filter(Boolean).length - before).toBe(0);
    expect(kept(server).status).toBe('open');
  });

  test(`F631 ${size}: still works: a free trial and a typed enquiry open at once, with no word about online money`, async ({ page }) => {
    const { server, pay } = await gym(page, width, height, { down: true });
    asksToJoin(server, 'join-over', 'Omkar Rao', '+919000077002', { days: 3, endsOn: '2026-10-16', feeP: 0 }, '2026-10-14');
    put(server, 'typed-1', { name: 'Kavita Joshi', phone: '+919000077009', interest: '3 months' });
    await go(page, '/');
    await see(row(page, 'join-over'), { timeout: 20_000 });
    await expect(row(page, 'join-over')).not.toContainText('paid online');
    await make(page, 'join-over').click();
    await see(form(page));
    await go(page, '/enquiries');
    await see(page.getByText('Kavita Joshi', { exact: true }), { timeout: 20_000 });
    await page.getByRole('button', { name: 'Make Kavita Joshi a member' }).click();
    await see(page.getByRole('dialog'));
    await expect(question(page)).toHaveCount(0);
    expect(pay.asked.filter(Boolean)).toEqual([]);
  });

  test(`R-1360 ${size}: Hinglish, "Approve" with more than the plan costs, and the line in Settings about money given back`, async ({ page }) => {
    const { pay } = await gym(page, width, height, { down: true });
    await go(page, '/', 'hinglish');
    await see(row(page).getByText('₹1,500 · Online payment check nahi ho paya'), { timeout: 20_000 });
    await make(page).click();
    await see(sheet(page, 'Kya Neha ne online pay kiya hai?'));
    await shot(page, '11-question-hinglish');

    pay.down = false;
    pay.joins = [paid({ paidP: 153_000 })];
    await go(page, '/');
    await see(row(page).getByText('₹1,530 paid online, but the plan is ₹1,500 · Check before approving'), { timeout: 20_000 });
    await row(page).getByTestId('join-approve').click();
    await toCheck(form(page));
    const words = new Promise((r) => page.once('dialog', (d) => void d.dismiss().then(() => r(d.message()))));
    await form(page).getByRole('button', { name: 'Approve and make member' }).click();
    expect(await words).toBe('Neha Singh paid ₹1,530. The plan is ₹1,500. Approve saves ₹1,500 as paid. The other ₹30 is not on the receipt: it can be the fee of the payment company.');
    await see(form(page).getByText('Nothing was saved.'));

    await go(page, '/settings/payments');
    const note = page.getByTestId('pay-give-back-note');
    await see(note, { timeout: 20_000 });
    await expect(note).toHaveText('If you give money back in Razorpay, also cancel its receipt here. MettleUp does not see money that you give back.');
    await note.scrollIntoViewIfNeeded();
    await shot(page, '12-settings-given-back');
  });
}
