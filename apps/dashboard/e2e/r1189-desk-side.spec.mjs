// R-1189 (F582 and F583; owner, 23 Dec 2026): "tapping the notification on the phone did not really take me to the desired
// place, but just on the today section", and a request's form asked again for what the gym already knew.
// Every tap is on the real screen of the gym panel, against the fake gym server:
//  - the form of a request opens at the first step that still needs the desk: the payment, the plan (paid online, paid in
//    test mode, "Ask the desk"), the name (their app sent none) or the number (somebody on the list has it);
//  - a tap on an alert, with the real service worker (public/sw.js openPanel): an open page opens the request itself, an
//    old page loads new at it, and a half-typed form is never lost without a question;
//  - sign-in: the request opens after a PIN, after a one-time code (both PIN questions), and when the sign-in dies;
//  - no internet: the card says so;
//  - slice 1b: "Next request" after a save, the line after "Change number" and "Close request", a slow phone, and one
//    pop-up for one alert on a computer (the real browser, the real worker and a push through Chrome's own test door).
// In each case the opening saves nothing.
// Pictures go to e2e/.results/uat/r1189-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import {
  DESK,
  JOIN_JPEG,
  NOW,
  OWNER,
  Refusal,
  SIGN_IN_CODE,
  TODAY,
  addDeskPerson,
  addMember,
  addPlan,
  deskSaves,
  formNext,
  formStep,
  installAlertInbox,
  keepPhotos,
  open,
  openApp,
  openRequests,
  pickFirstPlan,
  pickInTopBar,
  requestOpensAt,
  secondPhone,
  see,
  sheet,
  signIn,
  startOnlineGym,
  typeSignIn,
  wait,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 120_000 });

const MIN = 60_000;
const SIZE = { phone: { width: 360, height: 800 }, computer: { width: 1280, height: 900 } };
const uuid = (n) => `0c9d1d2e-5790-4222-8333-${String(n).padStart(12, '0')}`;
const before = (min) => new Date(NOW.getTime() - min * MIN).toISOString();

/** `name`: "<phone|computer>-<owner|desk>-<state>". On a phone nothing may be wider than the screen. */
async function shot(page, name) {
  if (name.startsWith('phone-')) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name}: no sideways scroll`).toBeLessThanOrEqual(SIZE.phone.width);
  }
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r1189-${name}.png` });
}

function put(server, d) {
  server.version += 1;
  server.records.set(`enquiry:${d.id}`, { k: 'enquiry', id: d.id, x: false, ver: server.version, d: { gymId: server.gym.gymId, followUpOn: TODAY, status: 'open', memberId: null, source: null, ...d } });
}
const enquiryOf = (server, id) => server.records.get(`enquiry:${id}`)?.d;
const planIdOf = (server) => [...server.records.values()].find((x) => x.k === 'plan' && !x.x).id;

/** "Become a member", as the gym server keeps it (0077 / 0081 self_join_send), and its alert in the same moment. */
function asksToJoin(server, box, { n, id, name, phone, at }) {
  const selfJoin = {
    v: 1, name, gender: 'female', planId: planIdOf(server), planName: 'Monthly', durationUnit: 'month', durationCount: 1,
    priceP: 150000, joiningFeeP: 0, totalP: 150000, startsOn: TODAY, pay: 'desk', paid: false, phoneChecked: true, lang: 'en',
    consents: { adultAt: at, healthAt: at, wording: '2026-11-14' }, at,
  };
  put(server, { id, name, phone, interest: 'Joined online', createdAt: at, updatedAt: at, selfJoin });
  box.list.push({ id: uuid(n), kind: 'online_join', ref: id, line: `${name.split(' ')[0]} asked to join your gym online (Monthly, from 17 Oct). Make them a member on Today.`, route: '/', urgent: true, at });
}

/** "Ask the desk to add me" (0167 member_ask_desk), and its alert. `name` null: the app sent none, the server writes "App member". */
function asksDesk(server, box, { n, id, name, phone, at }) {
  const shown = name ?? 'App member';
  put(server, { id, name: shown, phone, interest: 'Says they are a member. Their number is not on your list.', createdAt: at, updatedAt: at, deskAsk: { at, appMember: `app-${id}`, name, oldRecord: null } });
  box.list.push({ id: uuid(n), kind: 'desk_ask', ref: id, line: `${name ? name.split(' ')[0] : shown} asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request.`, route: '/', urgent: true, at });
}

/** The Worker's switches and the pretend /api/pay: online payments on, with these join payments. Before the page loads. */
async function payServer(page, joins = []) {
  const state = { recorded: [], cancelled: [] };
  await page.context().route('**/api/switches', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: false, joinPay: true, aiCharge: false }) }));
  await page.route('**/api/pay/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
    const body = route.request().postDataJSON() ?? {};
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    const request = joins.find((j) => j.id === body.id) ?? null;
    if (path === 'desk') {
      return json({
        connectOn: true, testMode: false, canManage: true, switches: { ready: true, app: true, web: true },
        providers: [{ id: 'razorpay', name: 'Razorpay', fields: [], oauth: false, connection: { provider: 'razorpay', mode: 'live', testMode: false, via: 'keys', hint: '3456', on: true, offReason: '', connectedAt: before(600) } }],
      });
    }
    if (path === 'joins') return json({ joins });
    if (path === 'check') return json(body.beforeApprove ? { request, refunded: false } : { request });
    if (path === 'cancel') state.cancelled.push(body.id);
    if (path === 'claim') return json({ token: 'lease-join', request });
    if (path === 'recorded') {
      state.recorded.push(body);
      if (request) Object.assign(request, { recorded: true, receiptNo: body.receiptNo, status: 'paid' });
    }
    if (path === 'paid') return json({ paid: [], shopPaid: [] });
    return json({ request });
  });
  return state;
}

/** A join payment that the payment company says is paid. */
const paidJoin = (o) => ({
  kind: 'join', memberId: null, amountP: 150000, label: 'Joining: Monthly', note: '', upiId: null, payee: 'Shakti Gym', provider: 'razorpay', providerName: 'Razorpay',
  testMode: false, url: null, status: 'paid', failed: false, paidP: 150000, method: 'upi', paymentId: 'pay_R1189', paidAt: before(10), late: false, receiptNo: null, recorded: false,
  createdAt: before(20), expiresAt: null, said: false, ...o,
});

/** A gym online with one plan and the server's alert list; `desk`: Sunita with her one-time code; `pin`: a server with PINs. */
async function gym(page, { desk = false, pin = false } = {}) {
  const server = await openApp(page);
  if (pin) server.pinServer = true;
  const box = installAlertInbox(server);
  box.on = true;
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', joining: '0', months: '1' });
  if (desk) await addDeskPerson(page);
  const t = await page.evaluate(() => Date.now());
  return { server, box, t };
}

/** The screen of `size`, in its colours (a phone is dark, a computer light) from the next load on. */
async function sizeAndColours(page, size) {
  await page.setViewportSize(SIZE[size]);
  await page.evaluate((mode) => localStorage.setItem('forgeai.theme.v1', mode), size === 'phone' ? 'dark' : 'light');
}

async function goTo(page, hash) {
  await page.evaluate((h) => {
    window.location.hash = h;
  }, hash);
}

/** The panel on `at`, loaded new, with `n` requests in the bell. Gives the number of saves so far. */
async function ready(page, server, { size, n, at = '/' }) {
  await sizeAndColours(page, size);
  await goTo(page, at);
  await page.reload();
  await expect(page.getByTestId('bell-button').and(page.getByRole('button', { name: new RegExp(`^Notifications, ${n} waiting`) }))).toHaveCount(1, { timeout: 20_000 });
  return deskSaves(server);
}

/** F658: opens the line of one request, and takes its ring away again: a ring seen later is the ring of the alert. */
async function openedAndQuiet(page, kind, id) {
  await openRequests(page, kind);
  await expect(row(page, id)).toHaveAttribute('data-found-ring', '', { timeout: 15_000 });
  await page.keyboard.press('Shift');
  await expect(row(page, id)).not.toHaveAttribute('data-found-ring', '');
}

/** The front desk, signed in on her own device. */
async function deskSignedIn(browser, server, joins = []) {
  const desk = await secondPhone(browser, server);
  const pay = await payServer(desk, joins);
  await signIn(desk, DESK.phone);
  return { desk, pay };
}

/** Bell -> "See request" on the card of alert `n`. */
async function seeRequest(page, n) {
  await page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications/ })).click();
  const panel = page.getByRole('dialog', { name: 'Notifications' });
  await see(panel);
  const verb = page.locator(`[data-alert-card="${uuid(n)}"]`).getByTestId('bell-verb');
  await see(verb);
  await expect(verb).toHaveText('See request');
  await verb.click();
  await expect(panel).toBeHidden();
}

/** `typed`: the desk typed words in it, so the form asks first (R-1314). */
async function closeForm(form, { typed = false } = {}) {
  await form.getByRole('button', { name: 'Close', exact: true }).click();
  if (typed) await form.getByTestId('form-close-yes').click();
  await expect(form).toBeHidden();
}

const whoAsked = (form) => form.getByTestId('r1189-who-asked');
const row = (page, id) => page.locator(`[data-request-row="${id}"]`);
const anyForm = (page) => page.locator('[aria-modal="true"]');
const memberOf = (server, name) => server.rows('member').find((m) => m.fullName === name);

test.describe('the form opens at the step that needs the desk', () => {
  test('R-1189 phone, owner: pays at the desk -> opens at the payment, with the photo of the join page; one Next, then saved', async ({ page }) => {
    await payServer(page);
    const { server, box, t } = await gym(page);
    const photos = keepPhotos(server, 'join-neha');
    asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
    const saves = await ready(page, server, { size: 'phone', n: 1 });

    await seeRequest(page, 1);
    const form = sheet(page, 'Membership request');
    await requestOpensAt(form, 'payment');
    await see(form.getByRole('heading', { name: 'How much did they pay now?' }));
    await expect(form.getByTestId('sale-plan-line')).toContainText(', from '); // the plan is named before money is taken
    await expect(whoAsked(form)).toHaveText('Neha asked to become a member. They have not paid yet.');
    expect(deskSaves(server)).toBe(saves);
    await shot(page, 'phone-owner-pays-at-desk');

    // What the gym already knew is there, one tap away, and the photo came with it.
    await requestOpensAt(form, 'payment', { phone: /90000\s?77005/, name: 'Neha Singh' });
    await formStep(form, 'name');
    await see(form.getByTestId('member-form-photo'));
    await expect(form.getByTestId('member-form-photo')).toHaveText('Change photo', { timeout: 15_000 });
    await shot(page, 'phone-owner-photo-from-join-page');
    await formStep(form, 'payment');
    expect(deskSaves(server)).toBe(saves);
    expect(photos).toHaveLength(0);

    // She pays: one Next, then save.
    await form.getByLabel('Received now').fill('1500');
    await form.getByTestId('tile-sale-paid-by-cash').click();
    await formNext(form);
    await see(form.getByTestId('r978-step-body-check'));
    await form.getByTestId('member-form-save').click();
    await see(page.getByTestId('r995-saved'), { timeout: 15_000 });
    await expect.poll(() => enquiryOf(server, 'join-neha').status, { timeout: 15_000 }).toBe('joined');
    const neha = memberOf(server, 'Neha Singh');
    expect(server.rows('payment').filter((p) => p.memberId === neha.id).map((p) => p.amountP)).toEqual([150000]);
    await expect.poll(() => photos.length, { timeout: 15_000 }).toBe(1);
    expect(photos[0]).toMatchObject({ p_member: neha.id, p_jpeg: JOIN_JPEG });
  });

  // F593 (24 Dec 2026): the person is saved, the plan is refused, the desk presses again. The photo was lost without a word.
  test('F593 phone, owner: the plan fails once; the second press saves the plan and also the photo', async ({ page }) => {
    await payServer(page);
    const { server, box, t } = await gym(page);
    const photos = keepPhotos(server, 'join-neha');
    asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
    await ready(page, server, { size: 'phone', n: 1 });
    await seeRequest(page, 1);
    const form = sheet(page, 'Membership request');
    await requestOpensAt(form, 'payment');
    await form.getByLabel('Received now').fill('1500');
    await form.getByTestId('tile-sale-paid-by-cash').click();
    await formNext(form);
    await see(form.getByTestId('r978-step-body-check'));

    const base = server.answer.bind(server);
    server.answer = (fn, args) => {
      if (fn === 'crm_push' && args.p_records.some((r) => r.k === 'membership')) throw new Refusal('INVALID'); // a final no: nothing is kept on this device
      return base(fn, args);
    };
    await form.getByTestId('member-form-save').click();
    await expect(form.getByRole('alert').filter({ hasText: 'Neha Singh is saved, but the plan was not.' })).toHaveCount(1, { timeout: 20_000 });
    expect(photos).toHaveLength(0);
    await shot(page, 'phone-owner-plan-failed-once');

    server.answer = base;
    await formStep(form, 'payment');
    await form.getByLabel('Received now').fill('1500');
    await form.getByTestId('tile-sale-paid-by-cash').click();
    await formNext(form);
    await form.getByTestId('member-form-save').click();
    await see(page.getByTestId('r995-saved'), { timeout: 15_000 });
    const people = server.rows('member').filter((m) => m.fullName === 'Neha Singh');
    expect(people).toHaveLength(1);
    expect(server.rows('membership').filter((m) => m.memberId === people[0].id)).toHaveLength(1);
    await expect.poll(() => photos.length, { timeout: 15_000 }).toBe(1);
    expect(photos[0]).toMatchObject({ p_member: people[0].id, p_jpeg: JOIN_JPEG });
  });

  test('F593 phone, owner: the plan gets no answer; the form never says to press again, the photo is saved, and one plan arrives', async ({ page }) => {
    await payServer(page);
    const { server, box, t } = await gym(page);
    const photos = keepPhotos(server, 'join-neha');
    asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
    await ready(page, server, { size: 'phone', n: 1 });
    await seeRequest(page, 1);
    const form = sheet(page, 'Membership request');
    await requestOpensAt(form, 'payment');
    await form.getByLabel('Received now').fill('1500');
    await form.getByTestId('tile-sale-paid-by-cash').click();
    await formNext(form);
    const base = server.answer.bind(server);
    server.answer = (fn, args) => {
      if (fn === 'crm_push' && args.p_records.some((r) => r.k === 'membership')) throw new Refusal('TRY_AGAIN'); // no real answer
      return base(fn, args);
    };
    await form.getByTestId('member-form-save').click();
    const said = form.getByRole('alert').filter({ hasText: 'Neha Singh is saved.' });
    await expect(said).toHaveCount(1, { timeout: 20_000 });
    await expect(said).toContainText('They are kept on this device and sent when the internet is back. Do not take the money again.');
    await expect(said).not.toContainText('press the button again');
    await expect.poll(() => photos.length, { timeout: 15_000 }).toBe(1);
    await shot(page, 'phone-owner-plan-waits');

    // Nothing to press a second time, and nobody can decline a person who paid: only "Done".
    await expect(form.getByTestId('member-form-save')).toHaveCount(0);
    await expect(form.getByTestId('r978-decline')).toHaveCount(0);

    server.answer = base;
    await form.getByTestId('member-form-photo-done').click();
    await expect(form).toBeHidden();
    await expect.poll(() => server.rows('membership').length, { timeout: 60_000 }).toBe(1);
    // The request is closed too, so no other desk can sell the plan a second time.
    await expect.poll(() => enquiryOf(server, 'join-neha').status, { timeout: 60_000 }).toBe('joined');
    expect(server.rows('member').filter((m) => m.fullName === 'Neha Singh')).toHaveLength(1);
    expect(photos).toHaveLength(1);
  });

  test('R-1189 phone, owner: no name opens at the name; a number of somebody on the list opens at the number', async ({ page }) => {
    await payServer(page);
    const { server, box, t } = await gym(page);
    await addMember(page, { name: 'Meena Gupta', phone: '98290 71111' });
    await expect.poll(() => server.rows('member').length, { timeout: 15_000 }).toBe(1);
    asksDesk(server, box, { n: 1, id: 'ask-noname', name: null, phone: '+919876543210', at: t - 20 * MIN });
    asksToJoin(server, box, { n: 2, id: 'join-meera', name: 'Meera Shah', phone: '+919829071111', at: t - 10 * MIN });
    const saves = await ready(page, server, { size: 'phone', n: 2 });

    // Their app sent no name: the box is empty (never "App member"), and Next asks for it.
    await seeRequest(page, 1);
    const add = sheet(page, 'Add member');
    await requestOpensAt(add, 'name');
    await expect(add.getByLabel('Full name')).toHaveValue('');
    await expect(whoAsked(add)).toHaveText('This person asked your gym to add them as a member. Their number is verified with WhatsApp.');
    await shot(page, 'phone-owner-no-name');
    await formNext(add);
    await expect(add).toContainText('Type the member’s name.');
    await see(add.getByTestId('r978-step-body-name'));
    await add.getByLabel('Full name').fill('Rohit Jain');
    await formNext(add);
    await see(add.getByTestId('r978-step-body-plan'));
    await closeForm(add, { typed: true });

    // Meera's number is Meena's on the list: the desk starts at the number, and Next asks who it is.
    await seeRequest(page, 2);
    const form = sheet(page, 'Membership request');
    await requestOpensAt(form, 'number');
    await expect(form.getByLabel('Mobile number')).toHaveValue(/98290\s?71111/);
    await expect(whoAsked(form)).toHaveText('Meera asked to become a member. They have not paid yet.');
    await shot(page, 'phone-owner-number-on-list');
    await formNext(form);
    await see(form.getByTestId('r978-same-number'));
    await expect(form.getByTestId('r978-same-number')).toContainText('This number is already on your list');
    await expect(form.getByTestId('r978-same-number')).toContainText('Meena Gupta');
    await closeForm(form);
    expect(deskSaves(server)).toBe(saves);
    for (const id of ['ask-noname', 'join-meera']) expect(enquiryOf(server, id).status).toBe('open');
  });

  test('R-1189 computer, front desk: "Ask the desk", test mode and paid online open at the plan; one Next, then approved', async ({ page, browser }) => {
    const { server, box, t } = await gym(page, { desk: true });
    asksDesk(server, box, { n: 1, id: 'ask-mohan', name: 'Mohan Das', phone: '+919876543211', at: t - 30 * MIN });
    asksToJoin(server, box, { n: 2, id: 'join-test', name: 'Rohan Das', phone: '+919000077008', at: t - 20 * MIN });
    asksToJoin(server, box, { n: 3, id: 'join-paid', name: 'Kavya Rao', phone: '+919000077007', at: t - 10 * MIN });
    const { desk, pay } = await deskSignedIn(browser, server, [
      paidJoin({ id: 'pr_aaaaaaaaaaaaaaaaaaaa', ref: 'join-paid' }),
      paidJoin({ id: 'pr_bbbbbbbbbbbbbbbbbbbb', ref: 'join-test', testMode: true, method: 'card', paymentId: 'pay_TESTCARD' }),
    ]);
    const saves = await ready(desk, server, { size: 'computer', n: 3 });

    // "Ask the desk": the title is only "Add member", so the line says who asked.
    await seeRequest(desk, 1);
    const add = sheet(desk, 'Add member');
    await requestOpensAt(add, 'plan');
    await see(add.getByRole('heading', { name: 'Which plan do they want?' }));
    await expect(whoAsked(add)).toHaveText('Mohan asked your gym to add them as a member. Their number is verified with WhatsApp.');
    await shot(desk, 'computer-desk-ask-the-desk');
    await requestOpensAt(add, 'plan', { phone: /98765\s?43211/, name: 'Mohan Das' });
    await closeForm(add);

    // Paid in test mode: no real money came in, and the desk sees that first.
    await seeRequest(desk, 2);
    const form = sheet(desk, 'Membership request');
    await requestOpensAt(form, 'plan');
    const summary = form.getByTestId('r978-paid-summary');
    await expect(whoAsked(form)).toHaveText('Rohan asked to become a member.');
    await expect(summary).toContainText(/Received now\s*₹0/);
    await expect(summary).toContainText(/Still due\s*₹1,500/);
    await expect(summary).not.toContainText('Paid in full');
    await expect(summary).toContainText('This online payment was a test, so no money came in. Press "Approve and make member" first, then take ₹1,500 from them at the desk.');
    await expect(form).not.toContainText(/paid online/i);
    await shot(desk, 'computer-desk-test-mode');
    await closeForm(form);

    // Paid online: the amount, "Paid in full", one Next, approve.
    await seeRequest(desk, 3);
    await requestOpensAt(form, 'plan');
    await expect(whoAsked(form)).toHaveText('Kavya asked to become a member and paid online.');
    await expect(summary).toContainText(/Received now\s*₹1,500/);
    await expect(summary).toContainText('Paid in full');
    await expect(summary).toContainText(/Paid online\s*₹1,500/);
    await expect(summary).not.toContainText('Total to pay');
    await shot(desk, 'computer-desk-paid-online');
    expect(deskSaves(server)).toBe(saves);
    expect(pay.recorded).toHaveLength(0);
    await formNext(form);
    await see(form.getByTestId('r978-step-body-check'));
    await expect(form.getByTestId('member-form-save')).toHaveText('Approve and make member');
    await form.getByTestId('member-form-save').click();
    await see(desk.getByTestId('r995-saved'), { timeout: 15_000 });
    await expect.poll(() => enquiryOf(server, 'join-paid').status, { timeout: 15_000 }).toBe('joined');
    expect(server.rows('payment').filter((p) => p.memberId === memberOf(server, 'Kavya Rao').id).map((p) => p.amountP)).toEqual([150000]);
    expect(pay.recorded).toHaveLength(1);
    expect(pay.cancelled).toEqual([]);
    for (const id of ['ask-mohan', 'join-test']) expect(enquiryOf(server, id).status).toBe('open');
  });
});

const ALERT_ASK = 'A form is open on this page. Open the alert now? What you typed in the form will be lost.';

/** A tap on a push alert: the real service worker of the built panel opens `route` (public/sw.js openPanel). */
async function tapAlert(page, route) {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          await navigator.serviceWorker.ready;
          return navigator.serviceWorker.controller !== null;
        }),
      { timeout: 20_000 },
    )
    .toBe(true);
  const [worker] = page.context().serviceWorkers();
  expect(worker, 'the service worker of the panel runs').toBeTruthy();
  await worker.evaluate((r) => openPanel(r), route);
}

/** The same tap over a half-typed form: the panel asks first, and the desk answers. */
async function tapAlertAndAnswer(page, route, yes) {
  const asked = [];
  page.once('dialog', (d) => {
    asked.push(d.message());
    void (yes ? d.accept() : d.dismiss());
  });
  await tapAlert(page, route);
  await expect.poll(() => asked, { timeout: 15_000 }).toEqual([ALERT_ASK]);
}

const setMark = (page) => page.evaluate(() => { window.r1189Mark = 'same page'; });
const readMark = (page) => page.evaluate(() => window.r1189Mark ?? null);

test.describe('a tap on an alert, with the real service worker', () => {
  test('R-1189 computer, owner on Members: the open page opens the request with no load; a half-typed form asks first', async ({ page }) => {
    await payServer(page);
    const { server, box, t } = await gym(page);
    asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
    asksToJoin(server, box, { n: 2, id: 'join-ravi', name: 'Ravi Kumar', phone: '+919000077006', at: t - 10 * MIN });
    const saves = await ready(page, server, { size: 'computer', n: 2, at: '/members' });
    await setMark(page);

    await tapAlert(page, `/request/${uuid(1)}`);
    const form = sheet(page, 'Membership request');
    await requestOpensAt(form, 'payment', { name: 'Neha Singh' });
    await expect(page).toHaveURL(/\/#\/$/);
    expect(await readMark(page)).toBe('same page');
    await shot(page, 'computer-owner-alert-on-members');
    await closeForm(form);

    // A half-typed form on Members: "Cancel" keeps every word.
    await goTo(page, '/members');
    await page.getByRole('button', { name: '+ Add member' }).first().click();
    const add = sheet(page, 'Add member');
    await see(add.getByTestId('r978-step-body-number'));
    await add.getByLabel('Mobile number').fill('98290 41188');
    await tapAlertAndAnswer(page, `/request/${uuid(2)}`, false);
    await expect(add.getByLabel('Mobile number')).toHaveValue(/98290\s?41188/);
    await expect(page).toHaveURL(/#\/members$/);
    await expect(form).toHaveCount(0);
    await shot(page, 'computer-owner-cancel-keeps-the-form');

    // "OK" opens the request.
    await tapAlertAndAnswer(page, `/request/${uuid(2)}`, true);
    await requestOpensAt(form, 'payment', { name: 'Ravi Kumar' });
    await expect(add).toHaveCount(0);
    expect(await readMark(page)).toBe('same page');

    // A browser question is open, so the page cannot answer the worker. It is not loaded new: the alert waits for the desk.
    await closeForm(form);
    let question = null;
    page.once('dialog', (d) => { question = d; });
    await page.evaluate(() => { setTimeout(() => window.confirm('Can you see the money?'), 0); });
    await expect.poll(() => question?.message() ?? null, { timeout: 15_000 }).toBe('Can you see the money?');
    const [worker] = page.context().serviceWorkers();
    await worker.evaluate((r) => openPanel(r), `/request/${uuid(1)}`);
    await question.accept();
    await requestOpensAt(form, 'payment', { name: 'Neha Singh' });
    expect(await readMark(page)).toBe('same page');
    expect(deskSaves(server)).toBe(saves);
  });

  test('R-1189 phone, owner: an old page that does not answer loads new, at the request', async ({ page }) => {
    // A page from before R-1189 hears no message of the worker; the page that the worker loads ("?open=") does.
    await page.addInitScript(() => {
      if (typeof ServiceWorkerContainer === 'undefined' || /[?&]open=/.test(window.location.search)) return;
      const add = EventTarget.prototype.addEventListener;
      ServiceWorkerContainer.prototype.addEventListener = function (type, ...rest) {
        if (type !== 'message') add.call(this, type, ...rest);
      };
      // Nor does it hold the lock that says "this page takes a tap" (ui/alertTaps.ts).
      if (typeof LockManager !== 'undefined') LockManager.prototype.request = () => new Promise(() => {});
    });
    await payServer(page);
    const { server, box, t } = await gym(page);
    asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
    const saves = await ready(page, server, { size: 'phone', n: 1, at: '/members' });
    await setMark(page);

    await tapAlert(page, `/request/${uuid(1)}`);
    const form = sheet(page, 'Membership request');
    await see(form, { timeout: 20_000 });
    await requestOpensAt(form, 'payment', { name: 'Neha Singh' });
    expect(await readMark(page)).toBe(null);
    await expect(page).toHaveURL(/:\d+\/#\/$/);
    await shot(page, 'phone-owner-old-page-loaded-new');
    expect(deskSaves(server)).toBe(saves);
    expect(enquiryOf(server, 'join-neha').status).toBe('open');
  });

  test('R-1189 phone, front desk: a half-typed request on Today stays under a tap on another request; the shop asks', async ({ page, browser }) => {
    const { server, box, t } = await gym(page, { desk: true });
    asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
    asksToJoin(server, box, { n: 2, id: 'join-ravi', name: 'Ravi Kumar', phone: '+919000077006', at: t - 10 * MIN });
    const { desk } = await deskSignedIn(browser, server);
    const saves = await ready(desk, server, { size: 'phone', n: 2 });
    await seeRequest(desk, 1);
    const form = sheet(desk, 'Membership request');
    await requestOpensAt(form, 'payment');
    await form.getByLabel('Received now').fill('700');

    await tapAlertAndAnswer(desk, '/shop', false);
    await expect(form.getByLabel('Received now')).toHaveValue('700');
    await expect(desk).toHaveURL(/#\/$/);

    // Another request: no question, and the form is not touched.
    const asked = [];
    desk.on('dialog', (d) => {
      asked.push(d.message());
      void d.dismiss();
    });
    await tapAlert(desk, `/request/${uuid(2)}`);
    // The panel has read again and could land now: it waits for the form.
    await desk.waitForTimeout(3_500);
    await expect(form).toHaveCount(1);
    await expect(form.getByLabel('Received now')).toHaveValue('700');
    await expect(whoAsked(form)).toContainText('Neha');
    expect(asked).toEqual([]);
    await shot(desk, 'phone-desk-form-stays');

    // Closed by the desk: Ravi's row is shown, and no second form jumps up.
    await closeForm(form, { typed: true });
    await expect(row(desk, 'join-ravi')).toHaveAttribute('data-found-ring', '', { timeout: 15_000 });
    // The whole row is on the screen, not behind the bars at the top and the bottom.
    await expect(row(desk, 'join-ravi')).toBeInViewport({ ratio: 1 }); // in-view
    await expect(row(desk, 'join-ravi').getByRole('button').first()).toBeInViewport({ ratio: 1 }); // in-view
    await expect
      .poll(async () => (await row(desk, 'join-ravi').boundingBox())?.y ?? -1, { message: 'below the top bar' })
      .toBeGreaterThan(60);
    await expect(anyForm(desk)).toHaveCount(0);
    await shot(desk, 'phone-desk-then-the-other-row');
    expect(deskSaves(server)).toBe(saves);
  });

  test('R-1189 phone, owner: no internet: the card says so; with internet again the request opens', async ({ page }) => {
    await payServer(page);
    const { server, box, t } = await gym(page);
    asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
    const saves = await ready(page, server, { size: 'phone', n: 1 });
    const form = sheet(page, 'Membership request');
    const card = page.getByTestId('request-card');

    // The pretend server answers inside the browser, so it is switched off too. This device never read alert 97.
    await page.context().setOffline(true);
    server.disconnect();
    await tapAlert(page, `/request/${uuid(97)}`);
    await expect(card).toContainText('You have no internet, so we cannot open this request. Connect to the internet, then tap "Try again".', { timeout: 15_000 });
    await expect(card.getByTestId('request-card-again')).toHaveText('Try again');
    await expect(form).toHaveCount(0);
    await shot(page, 'phone-owner-no-internet');
    await card.getByTestId('request-card-close').click();
    await expect(card).toHaveCount(0);

    await page.context().setOffline(false);
    server.reconnect();
    await expect(page.getByRole('status').filter({ hasText: 'Offline: ' })).toBeHidden({ timeout: 20_000 });
    await tapAlert(page, `/request/${uuid(1)}`);
    await requestOpensAt(form, 'payment', { name: 'Neha Singh' });
    expect(deskSaves(server)).toBe(saves);
  });
});

test.describe('signed out: the request opens after the sign-in', () => {
  /** The address that an alert opens, on a device where the panel is closed. */
  async function coldAddress(page, n) {
    await page.goto('about:blank');
    await page.goto(`./#/request/${uuid(n)}`);
    await see(page.getByRole('button', { name: 'Sign in', exact: true }), { timeout: 15_000 });
  }

  test('R-1189 phone, owner: signed out -> PIN -> the request opens', async ({ page }) => {
    await payServer(page);
    const { server, box, t } = await gym(page, { pin: true });
    asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
    await open(page, 'Staff & sign-in');
    await page.getByRole('button', { name: 'Sign out of this device' }).click();
    await sheet(page, 'Sign out of this device?').getByRole('button', { name: 'Sign out' }).click();
    await see(page.getByText('You are signed out of this device.'));
    await sizeAndColours(page, 'phone');
    const saves = deskSaves(server);

    await coldAddress(page, 1);
    await typeSignIn(page, OWNER.phone, OWNER.pin);
    const form = sheet(page, 'Membership request');
    await see(form, { timeout: 20_000 });
    await requestOpensAt(form, 'payment', { phone: /90000\s?77005/, name: 'Neha Singh' });
    await expect(page).toHaveURL(/#\/$/);
    await shot(page, 'phone-owner-after-pin');
    expect(deskSaves(server)).toBe(saves);
  });

  test('R-1189 phone, front desk with no PIN: one-time code -> "Set your own PIN" -> "Not now" -> the request opens', async ({ page, browser }) => {
    const { server, box, t } = await gym(page, { desk: true, pin: true });
    asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
    const desk = await secondPhone(browser, server);
    await payServer(desk);
    await sizeAndColours(desk, 'phone');
    const saves = deskSaves(server);

    await coldAddress(desk, 1);
    await typeSignIn(desk, DESK.phone, SIGN_IN_CODE);
    const ask = sheet(desk, 'Set your own PIN');
    await see(ask, { timeout: 15_000 });
    const form = sheet(desk, 'Membership request');
    await expect(form).toHaveCount(0);
    await shot(desk, 'phone-desk-set-your-own-pin');
    await ask.getByRole('button', { name: 'Not now' }).tap();
    await expect(ask).toBeHidden();
    await requestOpensAt(form, 'payment', { phone: /90000\s?77005/, name: 'Neha Singh' });
    await shot(desk, 'phone-desk-after-code');
    expect(deskSaves(server)).toBe(saves);
  });

  test('R-1189 computer, front desk with a PIN: one-time code -> "Choose a new PIN?" -> "Keep my old PIN" -> the request opens', async ({ page, browser }) => {
    const { server, box, t } = await gym(page, { desk: true, pin: true });
    server.people.get(DESK.phone.replace(/\s/g, '')).pin = '424242';
    asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
    const desk = await secondPhone(browser, server);
    await payServer(desk);
    await sizeAndColours(desk, 'computer');
    const saves = deskSaves(server);

    await coldAddress(desk, 1);
    await typeSignIn(desk, DESK.phone, SIGN_IN_CODE);
    const ask = sheet(desk, 'Choose a new PIN?');
    await see(ask, { timeout: 15_000 });
    const form = sheet(desk, 'Membership request');
    await expect(form).toHaveCount(0);
    await shot(desk, 'computer-desk-choose-a-new-pin');
    await ask.getByRole('button', { name: 'Keep my old PIN' }).click();
    await expect(ask).toBeHidden();
    await requestOpensAt(form, 'payment', { phone: /90000\s?77005/, name: 'Neha Singh' });
    await shot(desk, 'computer-desk-after-code');
    expect(deskSaves(server)).toBe(saves);
  });

  test('R-1189 phone, owner: the sign-in dies while the request opens -> sign in -> the request opens', async ({ page }) => {
    await payServer(page);
    const { server, box, t } = await gym(page, { pin: true });
    asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
    const saves = await ready(page, server, { size: 'phone', n: 1 });

    // Signed out from another device: this one finds it out when it reads again for the tapped alert.
    for (const key of [...server.sessions.keys()]) server.endSession(key);
    await tapAlert(page, `/request/${uuid(1)}`);
    await see(page.getByRole('status').filter({ hasText: 'You were signed out of this gym.' }), { timeout: 20_000 });
    const form = sheet(page, 'Membership request');
    await expect(form).toHaveCount(0);
    await shot(page, 'phone-owner-sign-in-died');
    await typeSignIn(page, OWNER.phone, OWNER.pin);
    await see(form, { timeout: 20_000 });
    await requestOpensAt(form, 'payment', { phone: /90000\s?77005/, name: 'Neha Singh' });
    expect(deskSaves(server)).toBe(saves);
  });
});

// ---------------------------------------------------------------- slice 1b

/** The panel's own colour switch, then the picture: a phone in dark, a computer in dark and in light. */
async function shot1b(page, size, name) {
  for (const colours of size === 'phone' ? ['Dark'] : ['Dark', 'Light']) {
    await pickInTopBar(page, colours);
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(colours.toLowerCase());
    if (size === 'phone') expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name}: no sideways scroll`).toBeLessThanOrEqual(SIZE.phone.width);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${DIR}/r1189-1b-${size}-${colours.toLowerCase()}-${name}.png` });
  }
}

/** From now on the gym server gives this page no answer; `answersIn(ms)`: every answer comes that long after the call. */
async function slowServer(page) {
  let open = () => undefined;
  const opened = new Promise((resolve) => {
    open = resolve;
  });
  await page.route(/\/rest\/v1\/rpc\//, async (route) => {
    await opened;
    // The page may be closed by then (the end of the test).
    await route.fallback().catch(() => undefined);
  });
  return { answersIn: (ms) => void setTimeout(open, ms) };
}

/** Pays the full price in cash on the open payment step, and saves. Ends on "Saved". */
async function payAndSave(page, form) {
  await see(form.getByTestId('r978-step-body-payment'));
  await form.getByLabel('Received now').fill('1500');
  await form.getByTestId('tile-sale-paid-by-cash').click();
  await formNext(form);
  await see(form.getByTestId('r978-step-body-check'));
  await form.getByTestId('member-form-save').click();
  await see(page.getByTestId('r995-saved'), { timeout: 15_000 });
}

test.describe('slice 1b: the next person, and what an answer did', () => {
  for (const size of ['phone', 'computer']) {
    const who = size === 'phone' ? 'owner' : 'front desk';
    test(`R-1189 1b ${size}, ${who}: "Next request" opens the newest of today; one that another desk finished says so`, async ({ page: owner, browser }) => {
      const { server, box, t } = await gym(owner, { desk: size === 'computer' });
      const DAY = 24 * 60 * MIN;
      asksToJoin(server, box, { n: 1, id: 'join-old', name: 'Kiran Joshi', phone: '+919000077001', at: t - DAY });
      asksToJoin(server, box, { n: 2, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 30 * MIN });
      asksToJoin(server, box, { n: 3, id: 'join-ravi', name: 'Ravi Kumar', phone: '+919000077006', at: t - 20 * MIN });
      asksDesk(server, box, { n: 4, id: 'ask-asha', name: 'Asha Rao', phone: '+919876543210', at: t - 10 * MIN });
      let page = owner;
      if (size === 'computer') page = (await deskSignedIn(browser, server)).desk;
      else await payServer(owner);
      await ready(page, server, { size, n: 4 });

      await seeRequest(page, 2);
      const form = sheet(page, 'Membership request');
      await requestOpensAt(form, 'payment', { name: 'Neha Singh' });
      await payAndSave(page, form);
      await expect.poll(() => enquiryOf(server, 'join-neha').status, { timeout: 15_000 }).toBe('joined');
      const next = page.getByTestId('next-request');
      await see(next);
      await expect(next).toHaveText('Next request: Asha (2 asked today)'); // Kiran asked yesterday: not offered, not counted
      await shot1b(page, size, 'next-request-two');

      await next.click();
      const add = sheet(page, 'Add member');
      await requestOpensAt(add, 'plan', { name: 'Asha Rao' });
      await expect(page).toHaveURL(/#\/$/);
      await pickFirstPlan(add);
      await formNext(add);
      await payAndSave(page, add);
      await expect.poll(() => enquiryOf(server, 'ask-asha').status, { timeout: 15_000 }).toBe('joined');
      await see(next);
      await expect(next).toHaveText('Next request: Ravi');
      await shot1b(page, size, 'next-request-one');

      // Another desk makes Ravi a member; this panel has not read it when the desk taps.
      const saves = deskSaves(server);
      const slow = await slowServer(page);
      put(server, { ...enquiryOf(server, 'join-ravi'), status: 'joined' });
      await next.click();
      slow.answersIn(0);
      const card = page.getByTestId('request-card');
      await expect(card).toContainText('Ravi’s request is already finished.', { timeout: 15_000 });
      await expect(card.getByTestId('request-card-go')).toHaveText('Open Enquiries');
      await expect(anyForm(page)).toHaveCount(0);
      await shot1b(page, size, 'next-request-already-finished');
      expect(deskSaves(server)).toBe(saves);
      expect(enquiryOf(server, 'join-old').status).toBe('open');
    });

    test(`R-1189 1b ${size}, owner: "Change number" and "Close request" say what happened, also for the only row; a failed save keeps the row`, async ({ page }) => {
      await payServer(page);
      const { server, box, t } = await gym(page);
      await addMember(page, { name: 'Asha Rao', phone: '91234 56780' });
      await expect.poll(() => server.rows('member').length, { timeout: 15_000 }).toBe(1);
      asksDesk(server, box, { n: 1, id: 'ask-asha', name: 'Asha Rao', phone: '+919876543210', at: t - 20 * MIN });
      await ready(page, server, { size, n: 1 });
      const card = page.getByTestId('desk-ask-card');
      await openRequests(page, 'desk-ask');
      const result = page.getByTestId('desk-ask-result');

      await row(page, 'ask-asha').getByTestId('desk-ask-update-number').click();
      await sheet(page, 'Update number on this record').getByTestId('desk-ask-change-confirm').click();
      await expect(result).toHaveText('Asha can now use the app as your member. We changed the number on the record.', { timeout: 15_000 });
      await expect(row(page, 'ask-asha')).toHaveCount(0);
      await expect(card).toContainText('Members not on your list');
      expect(memberOf(server, 'Asha Rao').phone).toBe('+919876543210');
      expect(enquiryOf(server, 'ask-asha').status).toBe('joined');
      await see(result);
      await shot1b(page, size, 'number-changed');
      await result.click(); // the next tap in the card takes the line away, and with no row left the card
      await expect(card).toHaveCount(0);

      asksDesk(server, box, { n: 2, id: 'ask-ravi', name: 'Ravi Kumar', phone: '+919876543211', at: t - 10 * MIN });
      await page.reload();
      const close = sheet(page, 'Close as not a member');
      await openRequests(page, 'desk-ask');
      const ravi = row(page, 'ask-ravi');
      await see(ravi, { timeout: 20_000 });

      // The save fails: the row stays, and the card says so.
      const base = server.answer.bind(server);
      server.answer = (fn, args) => {
        if (fn === 'crm_push' && args.p_records.some((r) => r.id === 'ask-ravi')) throw new Refusal('TRY_AGAIN');
        return base(fn, args);
      };
      await ravi.getByTestId('desk-ask-close').click();
      await close.getByTestId('desk-ask-close-confirm').click();
      await expect(card).toContainText('We could not save your change. Please try again.', { timeout: 20_000 });
      await expect(ravi).toHaveCount(1);
      await expect(result).toHaveCount(0);
      expect(enquiryOf(server, 'ask-ravi').status).toBe('open');
      await see(card);
      await shot1b(page, size, 'close-failed');

      server.answer = base;
      await ravi.getByTestId('desk-ask-close').click();
      await close.getByTestId('desk-ask-close-confirm').click();
      await expect(result).toHaveText("You closed Ravi's request. They see it in their MettleUp app.", { timeout: 15_000 });
      await expect(ravi).toHaveCount(0);
      expect(enquiryOf(server, 'ask-ravi').status).toBe('lost');
      await see(result);
      await shot1b(page, size, 'request-closed');
    });
  }
});

test.describe('slice 1b: a slow phone', () => {
  const opening = (page) => expect(page.getByTestId('request-card')).toContainText('Opening the request…', { timeout: 3_000 });

  test('R-1189 1b phone, owner: answers after 5 seconds: the form opens; after 9 seconds: only the row', async ({ page }) => {
    await payServer(page);
    const { server, box, t } = await gym(page);
    asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
    const saves = await ready(page, server, { size: 'phone', n: 1 });
    await openedAndQuiet(page, 'online-join', 'join-neha');
    await see(row(page, 'join-neha'));
    const form = sheet(page, 'Membership request');

    let slow = await slowServer(page);
    await tapAlert(page, `/request/${uuid(1)}`);
    slow.answersIn(5_000);
    await opening(page);
    await shot(page, '1b-phone-dark-opening-the-request');
    // Longer than the 3 seconds of a check-in number: still waiting, and no ring yet.
    await page.waitForTimeout(3_000);
    await expect(row(page, 'join-neha')).not.toHaveAttribute('data-found-ring', '');
    await requestOpensAt(form, 'payment', { name: 'Neha Singh' });
    // Loaded new, so the ring of the first tap is gone.
    await ready(page, server, { size: 'phone', n: 1 });
    await openedAndQuiet(page, 'online-join', 'join-neha');
    await see(row(page, 'join-neha'));

    slow = await slowServer(page);
    await tapAlert(page, `/request/${uuid(1)}`);
    slow.answersIn(9_000);
    await opening(page);
    await expect(row(page, 'join-neha')).toHaveAttribute('data-found-ring', '', { timeout: 12_000 });
    await expect(form).toHaveCount(0);
    await shot(page, '1b-phone-dark-only-the-row');
    // The answers come now: the form still does not jump up.
    await page.waitForTimeout(3_000);
    await expect(anyForm(page)).toHaveCount(0);
    expect(deskSaves(server)).toBe(saves);
  });

  test('R-1189 1b phone, owner: a check-in number shows its row after 3 seconds, also when the answers take 9', async ({ page }) => {
    await payServer(page);
    const { server, box, t } = await gym(page);
    await addMember(page, { name: 'Meena Gupta', phone: '98290 71111' });
    await expect.poll(() => server.rows('member').length, { timeout: 15_000 }).toBe(1);
    const at = t - 5 * MIN;
    const links = [{ id: 'l1', rosterId: memberOf(server, 'Meena Gupta').id, phone: '+919829071111', status: 'pending', memberName: 'Meena Gupta', appName: 'Meena', createdAt: at, decidedAt: null, decidedBy: null }];
    const base = server.answer.bind(server);
    server.answer = (fn, args) => (fn === 'owner_phone_links' ? links : base(fn, args));
    box.list.push({ id: uuid(1), kind: 'phone_link', ref: 'l1', line: 'Meena typed their number at the check-in poster. Confirm it on Today.', route: '/', urgent: true, at });
    await ready(page, server, { size: 'phone', n: 1 });
    await openedAndQuiet(page, 'phone-link', 'l1');
    await see(row(page, 'l1'));

    const slow = await slowServer(page);
    await tapAlert(page, `/request/${uuid(1)}`);
    const tapped = Date.now();
    slow.answersIn(9_000);
    await opening(page);
    await expect(row(page, 'l1')).toHaveAttribute('data-found-ring', '', { timeout: 7_000 });
    expect(Date.now() - tapped, 'before the 8 seconds of a request to join').toBeLessThan(7_500);
    await shot(page, '1b-phone-dark-check-in-number');
  });
});

test.describe('slice 1b: one pop-up for one alert on a computer', () => {
  test('R-1189 1b computer, owner: the open panel and the push show one notice, and it opens the request', async ({ page }) => {
    await page.context().grantPermissions(['notifications']);
    await payServer(page);
    const { server, box, t } = await gym(page);
    asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
    await ready(page, server, { size: 'computer', n: 1 });
    const permission = await page.evaluate(() => Notification.permission);
    test.skip(permission !== 'granted', `LIVE OWED (task 1b.7): this browser says "${permission}" for notifications after the grant`);
    await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.active)), { timeout: 20_000 }).toBe(true);
    const notices = () =>
      page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        return (await registration.getNotifications()).map((n) => ({ tag: n.tag, route: n.data?.route, body: n.body }));
      });
    expect(await notices()).toEqual([]);

    // One new alert on the server's list: the open panel finds it on its next look.
    asksToJoin(server, box, { n: 2, id: 'join-ravi', name: 'Ravi Kumar', phone: '+919000077006', at: t - MIN });
    await wait(page, 61_000);
    const tag = `mettleup-alert-${uuid(2)}`;
    const route = `/request/${uuid(2)}`;
    await expect.poll(async () => (await notices()).map((n) => [n.tag, n.route]), { timeout: 15_000 }).toEqual([[tag, route]]);

    // The push of the same alert, through Chrome's own test door: it takes the place of the first one.
    const cdp = await page.context().newCDPSession(page);
    const origin = new URL(page.url()).origin;
    let registrationId = null;
    cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      const mine = registrations.find((r) => !r.isDeleted && r.scopeURL.startsWith(origin));
      if (mine) registrationId = mine.registrationId;
    });
    await cdp.send('ServiceWorker.enable');
    await expect.poll(() => registrationId, { timeout: 15_000 }).not.toBeNull();
    const body = 'Ravi asked to join your gym online. This text came with the push.';
    await cdp.send('ServiceWorker.deliverPushMessage', { origin, registrationId, data: JSON.stringify({ title: 'New request to join', body, route: '/', tag }) });
    await expect.poll(notices, { timeout: 15_000 }).toEqual([{ tag, route, body }]);

    // A tap on it goes to the page that the notice carries.
    await tapAlert(page, route);
    await requestOpensAt(sheet(page, 'Membership request'), 'payment', { name: 'Ravi Kumar' });
    expect(enquiryOf(server, 'join-ravi').status).toBe('open');
  });
});

// R-1256 (F270): the alert rang, and the lists of the open page still said the old thing for up to 2 minutes.
test('R-1256 computer, owner: an alert comes in, and the open page shows the new request at once', async ({ page }) => {
  await page.context().grantPermissions(['notifications']);
  await payServer(page);
  const { server, box, t } = await gym(page);
  asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
  await ready(page, server, { size: 'computer', n: 1 });
  const permission = await page.evaluate(() => Notification.permission);
  expect(permission, 'without it there is no push, and this test proves nothing').toBe('granted');
  await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.active)), { timeout: 20_000 }).toBe(true);
  const cdp = await page.context().newCDPSession(page);
  const origin = new URL(page.url()).origin;
  let registrationId = null;
  cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
    const mine = registrations.find((r) => !r.isDeleted && r.scopeURL.startsWith(origin));
    if (mine) registrationId = mine.registrationId;
  });
  await cdp.send('ServiceWorker.enable');
  await expect.poll(() => registrationId, { timeout: 15_000 }).not.toBeNull();

  // The desk types in a form. All looks of the page are done, and the next ones are far away. Then Ravi asks.
  await goTo(page, '/members');
  await page.getByRole('button', { name: '+ Add member' }).first().click();
  const add = sheet(page, 'Add member');
  await see(add.getByTestId('r978-step-body-number'));
  await add.getByLabel('Mobile number').fill('98290 41188');
  await wait(page, 61_000);
  const pulls = () => server.calls.filter((fn) => fn === 'crm_pull').length;
  await page.waitForTimeout(3_500);
  asksToJoin(server, box, { n: 2, id: 'join-ravi', name: 'Ravi Kumar', phone: '+919000077006', at: t - MIN });

  // The push comes in. No clock is moved: the page looks because of it.
  const rang = Date.now();
  const pulled = pulls();
  await cdp.send('ServiceWorker.deliverPushMessage', {
    origin,
    registrationId,
    data: JSON.stringify({ title: 'New request to join', body: 'Ravi asked to join your gym online.', route: '/', tag: `mettleup-alert-${uuid(2)}` }),
  });
  await expect.poll(pulls, { timeout: 5_000, message: 'the records are read because of the ring' }).toBeGreaterThan(pulled);
  expect(Date.now() - rang, 'before the next look of the records (15 seconds)').toBeLessThan(10_000);
  await expect(add.getByLabel('Mobile number'), 'the half-typed form stays').toHaveValue(/98290\s?41188/);
  page.once('dialog', (d) => d.accept());
  await closeForm(add, { typed: true });
  await expect(page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications, 2 waiting/ }))).toHaveCount(1, { timeout: 8_000 });
  await goTo(page, '/');
  await openRequests(page, 'online-join');
  await see(row(page, 'join-ravi'));
  await shot(page, 'computer-owner-r1256-new-at-once');
});
