// R-1124 (F469, owner, 22 Dec 2026): "clicking on see request does not open their own card to start actioning. It just
// goes to the today page of the admin panel, and then they have to kind of find where to go."
// Every tap is on the real screen of the gym panel, against the fake gym server:
//  - phone: two "Become a member" requests wait; "See request" on the OLDER one opens her form, twice; nothing is saved;
//    then another desk finishes it: "This request is already finished.";
//  - computer: three desk requests wait; the tapped one is clean, so his own Add member form opens (F478) and saves nothing;
//  - a paid join opens Approve (locked); one with an online payment still open, and a running free trial, only their row;
//  - an alert on the phone with the panel closed (/#/request/<id>) opens the request, and a reload does not open it again;
//  - not found, no internet and a failed read each say so, with a next step;
//  - "Confirm number" and "Review" go to their own row and answer nothing.
// Pictures go to e2e/.results/uat/r1124-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { Refusal, TODAY, addMember, addPlan, deskSaves, expectFitsPhone, installAlertInbox, openApp, requestOpensAt, see, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const MIN = 60_000;
const uuid = (n) => `0b8c1c1e-5790-4222-8333-${String(n).padStart(12, '0')}`;

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r1124-${name}.png` });
}

function put(server, d) {
  server.version += 1;
  server.records.set(`enquiry:${d.id}`, { k: 'enquiry', id: d.id, x: false, ver: server.version, d: { gymId: server.gym.gymId, followUpOn: TODAY, status: 'open', memberId: null, source: null, ...d } });
}
const enquiryOf = (server, id) => server.records.get(`enquiry:${id}`)?.d;
const planIdOf = (server) => [...server.records.values()].find((x) => x.k === 'plan' && !x.x).id;

/** "Become a member", as the gym server keeps it (0077 / 0081 self_join_send), and its alert in the same moment. */
function asksToJoin(server, box, { n, id, name, phone, at, trial = null }) {
  const selfJoin = {
    v: 1, name, gender: 'female', planId: trial ? '' : planIdOf(server), planName: trial ? '' : 'Monthly', durationUnit: 'month', durationCount: 1,
    priceP: trial ? 0 : 150000, joiningFeeP: 0, totalP: trial ? 0 : 150000, startsOn: TODAY, pay: 'desk', paid: false, phoneChecked: true, lang: 'en',
    consents: { adultAt: at, healthAt: at, wording: '2026-11-14' }, at, ...(trial ? { trial } : {}),
  };
  put(server, { id, name, phone, interest: 'Joined online', createdAt: at, updatedAt: at, selfJoin });
  const first = name.split(' ')[0];
  box.list.push({ id: uuid(n), kind: 'online_join', ref: id, line: `${first} asked to join your gym online (Monthly, from 17 Oct). Make them a member on Today.`, route: '/', urgent: true, at });
}

/** "Ask the desk to add me" (0167 member_ask_desk), and its alert. */
function asksDesk(server, box, { n, id, name, phone, at }) {
  put(server, { id, name, phone, interest: 'Says they are a member. Their number is not on your list.', createdAt: at, updatedAt: at, deskAsk: { at, appMember: `app-${id}`, name, oldRecord: null } });
  box.list.push({ id: uuid(n), kind: 'desk_ask', ref: id, line: `${name.split(' ')[0]} asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request.`, route: '/', urgent: true, at });
}

/** The bell, open, on any width (it is mounted twice; the role query keeps the one on screen). */
async function openBell(page) {
  await page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications/ })).click();
  const panel = page.getByRole('dialog', { name: 'Notifications' });
  await see(panel);
  return panel;
}

/** Tap a card's own verb in the bell. */
async function tapVerb(page, n, verb) {
  const panel = await openBell(page);
  const button = page.locator(`[data-alert-card="${uuid(n)}"]`).getByTestId('bell-verb');
  await see(button);
  await expect(button).toHaveText(verb);
  await button.click();
  await expect(panel).toBeHidden();
}

async function goTo(page, hash) {
  await page.evaluate((h) => {
    window.location.hash = h;
  }, hash);
}

const row = (page, id) => page.locator(`[data-request-row="${id}"]`);
const ringed = (page) => page.locator('[data-request-row][data-found-ring]');

/** The pretend /api/pay: online payments on, with these join payments. */
async function payServer(page, joins) {
  const state = { cancelled: [], claimed: [] };
  await page.route('**/api/pay/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
    const body = route.request().postDataJSON() ?? {};
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (path === 'desk') {
      return json({
        connectOn: true, testMode: false, canManage: true, switches: { ready: true, app: true, web: true },
        providers: [{ id: 'razorpay', name: 'Razorpay', fields: [], oauth: false, connection: { provider: 'razorpay', mode: 'live', testMode: false, via: 'keys', hint: '3456', on: true, offReason: '', connectedAt: '2026-10-01T04:00:00.000Z' } }],
      });
    }
    if (path === 'joins') return json({ joins });
    if (path === 'cancel') state.cancelled.push(body.id);
    if (path === 'claim') state.claimed.push(body.id);
    if (path === 'paid') return json({ paid: [], shopPaid: [] });
    return json({ request: joins.find((j) => j.id === body.id) ?? null });
  });
  return state;
}

const joinPay = (o) => ({
  kind: 'join', memberId: null, amountP: 150000, label: 'Joining: Monthly', note: '', upiId: null, payee: 'Shakti Gym', provider: 'razorpay', providerName: 'Razorpay',
  testMode: false, url: null, status: 'open', failed: false, paidP: 0, method: null, paymentId: null, paidAt: null, late: false, receiptNo: null, recorded: false,
  createdAt: '2026-10-17T04:00:00.000Z', expiresAt: null, said: false, ...o,
});

/** A gym online with one plan and the server's alert list. */
async function gym(page) {
  const server = await openApp(page);
  const box = installAlertInbox(server);
  box.on = true;
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', joining: '0', months: '1' });
  return { server, box };
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('R-1124 phone: "See request" opens the form of the tapped person, twice, and saves nothing; finished by another desk', async ({ page }) => {
    await payServer(page, []);
    const { server, box } = await gym(page);
    const t = await page.evaluate(() => Date.now());
    asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
    asksToJoin(server, box, { n: 2, id: 'join-ravi', name: 'Ravi Kumar', phone: '+919000077006', at: t - 5 * MIN });
    await goTo(page, '/members');
    await page.reload();
    await expect(page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications, 2 waiting/ }))).toHaveCount(1, { timeout: 15_000 });

    // The older of the two, from another page.
    await tapVerb(page, 1, 'See request');
    const form = sheet(page, 'Membership request');
    await see(form);
    await requestOpensAt(form, 'payment', { phone: /90000\s?77005/, name: 'Neha Singh' });
    await shot(page, '1-phone-join-form');
    await form.getByRole('button', { name: 'Close' }).tap();
    await expect(form).toBeHidden();
    expect(enquiryOf(server, 'join-neha').status).toBe('open');

    // "Needs you" at the top counts them; nothing covers Today now.
    await see(page.getByTestId('needs-you-online-join'));
    await expect(page.getByTestId('needs-you-online-join')).toContainText('2 people want to join');
    await expectFitsPhone(page, 'on Today after See request');
    await expect(page.getByTestId('request-card')).toHaveCount(0);
    await shot(page, '2-phone-needs-you');

    // Again, with Today already open: it opens again, for the person tapped.
    await tapVerb(page, 2, 'See request');
    await see(form);
    await requestOpensAt(form, 'payment', { phone: /90000\s?77006/, name: 'Ravi Kumar' });
    await form.getByRole('button', { name: 'Close' }).tap();
    await expect(form).toBeHidden();

    // Another desk makes Neha a member while this bell still shows her card.
    const panel = await openBell(page);
    // (This desk still holds the old copy: the tap reads again before it opens anything.)
    const e = enquiryOf(server, 'join-neha');
    put(server, { ...e, status: 'joined', updatedAt: t });
    Object.assign(box.list[0], { handledAt: t, handledHow: 'joined', handledBy: 'Sunita' });
    await page.locator(`[data-alert-card="${uuid(1)}"]`).getByTestId('bell-verb').tap();
    await expect(panel).toBeHidden();
    const card = page.getByTestId('request-card');
    await expect(card).toContainText(/request is already finished\./, { timeout: 15_000 });
    await expect(card).toContainText('Neha asked to join your gym online');
    await expect(card).toContainText('Done by Sunita');
    await expect(form).toBeHidden();
    await expectFitsPhone(page, 'on Today with a finished request');
    await shot(page, '3-phone-finished');
    // The words say they are in Members, so the button goes there, at Neha.
    await expect(card.getByTestId('request-card-go')).toHaveText('Open Members');
    await card.getByTestId('request-card-go').tap();
    await expect(page).toHaveURL(/#\/members\/find\/Neha/);
    // Back on Today: the old request does not come back.
    await goTo(page, '/');
    await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible(); // in-view
    await expect(card).toHaveCount(0);
  });

  test('R-1124 push alert with the panel closed: opens the request once; not found, no internet and a failed read say so', async ({ page }) => {
    await payServer(page, []);
    const { server, box } = await gym(page);
    const t = await page.evaluate(() => Date.now());
    asksToJoin(server, box, { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005', at: t - 20 * MIN });
    const form = sheet(page, 'Membership request');
    const card = page.getByTestId('request-card');

    // The address the alert opens (public/sw.js), from a page that was closed.
    await page.goto('about:blank');
    await page.goto(`./#/request/${uuid(1)}`);
    await see(form, { timeout: 20_000 });
    await requestOpensAt(form, 'payment', { phone: /90000\s?77005/, name: 'Neha Singh' });
    await expect(page).toHaveURL(/#\/$/);
    await shot(page, '4-phone-from-push');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Neha Singh wants to join' })).toHaveCount(1, { timeout: 15_000 });
    await expect(form).toBeHidden();
    await expect(card).toHaveCount(0);

    // No such alert on this gym's list.
    await goTo(page, `/request/${uuid(99)}`);
    await expect(card).toContainText('We could not find this request.', { timeout: 15_000 });
    await expectFitsPhone(page, 'on Today with a request not found');
    await shot(page, '5-phone-not-found');
    await card.getByTestId('request-card-close').tap();
    await expect(card).toHaveCount(0);

    // The lists cannot be read: said so, never "not found"; then it works again.
    const base = server.answer;
    server.answer = (fn, args) => {
      if (fn === 'owner_alert_list') throw new Refusal('TRY_AGAIN');
      return base(fn, args);
    };
    await goTo(page, `/request/${uuid(98)}`);
    await expect(card).toContainText('Opening the request…');
    await expect(card).toContainText('We could not load your requests.', { timeout: 20_000 });
    server.answer = base;
    await card.getByTestId('request-card-again').tap();
    await expect(card).toContainText('We could not find this request.', { timeout: 15_000 });
    await card.getByTestId('request-card-close').tap();

    // No internet: an unknown request says so; a known one shows its row, and no form.
    // The pretend server answers inside the browser, so it is switched off too.
    await page.context().setOffline(true);
    server.disconnect();
    await goTo(page, `/request/${uuid(97)}`);
    await expect(card).toContainText('You have no internet, so we cannot open this request.', { timeout: 15_000 });
    await shot(page, '6-phone-no-internet');
    await card.getByTestId('request-card-close').tap();
    await goTo(page, `/request/${uuid(1)}`);
    await expect(row(page, 'join-neha')).toBeInViewport({ timeout: 8_000 }); // in-view: the tap lands here
    await expect(form).toBeHidden();
    server.reconnect();
    await page.context().setOffline(false);
  });

  test('R-1124 family: "Confirm number" and "Review" go to their own row and answer nothing', async ({ page }) => {
    const { server, box } = await gym(page);
    await addMember(page, { name: 'Meena Gupta', phone: '98290 71111' });
    await addMember(page, { name: 'Asha Verma', phone: '98290 72222' });
    await expect.poll(() => server.rows('member').length, { timeout: 15_000 }).toBe(2);
    const idOf = (name) => server.rows('member').find((m) => m.fullName === name).id;
    const t = await page.evaluate(() => Date.now());
    const link = (id, name, first, at) => ({ id, rosterId: idOf(name), phone: '+919829071111', status: 'pending', memberName: name, appName: first, createdAt: at, decidedAt: null, decidedBy: null });
    const links = [link('l1', 'Meena Gupta', 'Meena', t - 9 * MIN), link('l2', 'Asha Verma', 'Asha', t - 3 * MIN)];
    const plans = [{ id: 'pr1', kind: 'freeze', from: '2026-10-20', to: '2026-10-27', planId: null, planName: null, status: 'pending', createdAt: t - 6 * MIN, decidedAt: null, rosterId: idOf('Asha Verma'), memberName: 'Asha Verma', decidedBy: null, membershipId: null, startsOn: null, endsOn: null }];
    const answers = [];
    const base = server.answer.bind(server);
    server.answer = (fn, args) => {
      if (fn === 'owner_phone_links') return links;
      if (fn === 'owner_plan_requests') return plans;
      if (fn === 'owner_decide_phone_link' || fn === 'owner_decide_plan_request') answers.push(fn);
      return base(fn, args);
    };
    box.list.push(
      { id: uuid(1), kind: 'phone_link', ref: 'l1', line: 'Meena typed their number at the check-in poster. Confirm it on Today.', route: '/', urgent: true, at: t - 9 * MIN },
      { id: uuid(2), kind: 'phone_link', ref: 'l2', line: 'Asha typed their number at the check-in poster. Confirm it on Today.', route: '/', urgent: true, at: t - 3 * MIN },
      { id: uuid(3), kind: 'plan_request', ref: 'pr1', line: 'Asha asked to pause their plan.', route: '/', urgent: false, at: t - 6 * MIN },
    );
    await page.reload();
    await expect(page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications, 3 waiting/ }))).toHaveCount(1, { timeout: 15_000 });

    await tapVerb(page, 1, 'Confirm number');
    await expect(row(page, 'l1')).toHaveAttribute('data-found-ring', '', { timeout: 8_000 });
    await expect(row(page, 'l1')).toBeInViewport(); // in-view: the tap lands here
    await expect(ringed(page)).toHaveCount(1);
    await shot(page, '7-phone-confirm-number');

    await tapVerb(page, 3, 'Review');
    await expect(row(page, 'pr1')).toHaveAttribute('data-found-ring', '', { timeout: 8_000 });
    await expect(row(page, 'pr1')).toBeInViewport(); // in-view: the tap lands here
    await expect(ringed(page)).toHaveCount(1);
    await shot(page, '8-phone-review');
    expect(answers).toEqual([]);
  });
});

test.describe('on a computer', () => {
  test('R-1124 computer: a clean desk request opens its own form; a paid join opens Approve; an open payment and a free trial only their row', async ({ page }) => {
    // The gym is set up on the phone's bottom bar (support.mjs open()); the desk then works on a computer.
    await page.context().route('**/api/switches', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: false, joinPay: true, aiCharge: false }) }));
    await page.setViewportSize({ width: 390, height: 844 });
    const { server, box } = await gym(page);
    const pay = await payServer(page, [
      joinPay({ id: 'pr_aaaaaaaaaaaaaaaaaaaa', ref: 'join-paid', status: 'paid', paidP: 150000, method: 'upi', paymentId: 'pay_TEST777', paidAt: '2026-10-17T04:20:00.000Z' }),
      joinPay({ id: 'pr_bbbbbbbbbbbbbbbbbbbb', ref: 'join-open', url: 'https://rzp.io/i/x' }),
    ]);
    const t = await page.evaluate(() => Date.now());
    asksDesk(server, box, { n: 1, id: 'ask-sita', name: 'Sita Sharma', phone: '+919876543210', at: t - 30 * MIN });
    asksDesk(server, box, { n: 2, id: 'ask-mohan', name: 'Mohan Das', phone: '+919876543211', at: t - 20 * MIN });
    asksDesk(server, box, { n: 3, id: 'ask-ravi', name: 'Ravi Jain', phone: '+919876543212', at: t - 10 * MIN });
    asksToJoin(server, box, { n: 4, id: 'join-paid', name: 'Kavya Rao', phone: '+919000077007', at: t - 9 * MIN });
    asksToJoin(server, box, { n: 5, id: 'join-open', name: 'Arjun Mehta', phone: '+919000077008', at: t - 8 * MIN });
    asksToJoin(server, box, { n: 6, id: 'join-trial', name: 'Tina Shah', phone: '+919000077009', at: t - 7 * MIN, trial: { days: 3, endsOn: '2026-10-19', feeP: 0 } });
    await page.setViewportSize({ width: 1280, height: 800 });
    await goTo(page, '/members');
    await page.reload();
    await expect(page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications, 6 waiting/ }))).toHaveCount(1, { timeout: 15_000 });
    const anyForm = page.locator('[aria-modal="true"]');
    const pushes = deskSaves(server);

    // Three desk requests wait. Mohan's is clean (no old record, no same name): his own Add member form opens (F478,
    // join-answer-fixes), and behind it only his row has the ring.
    await tapVerb(page, 2, 'See request');
    await expect(row(page, 'ask-mohan')).toHaveAttribute('data-found-ring', '', { timeout: 8_000 });
    await expect(row(page, 'ask-mohan')).toBeInViewport(); // in-view: the tap lands here
    await expect(ringed(page)).toHaveCount(1);
    await expect(row(page, 'ask-mohan').getByTestId('desk-ask-add')).toBeEnabled();
    // The ring stands outside the row, so it covers no letter of it.
    await expect(row(page, 'ask-mohan')).toHaveCSS('outline-offset', '5px');
    const add = sheet(page, 'Add member');
    await see(add);
    await expect(anyForm).toHaveCount(1);
    await requestOpensAt(add, 'plan', { phone: /98765\s?43211/ });
    await shot(page, '9-computer-desk-request');
    // Closed before the next steps: an open form keeps every later request waiting.
    await add.getByTestId('member-form-close').click();
    await expect(add).toBeHidden();
    expect(deskSaves(server)).toBe(pushes);
    expect(enquiryOf(server, 'ask-mohan').status).toBe('open');

    // An online payment is still open: the row, no form, and the payment is not closed.
    await tapVerb(page, 5, 'See request');
    await expect(row(page, 'join-open')).toHaveAttribute('data-found-ring', '', { timeout: 8_000 });
    await page.waitForTimeout(2_000);
    await expect(anyForm).toHaveCount(0);
    expect(pay.cancelled).toEqual([]);
    await shot(page, '10-computer-payment-open');

    // A free trial that runs: its row says until when to let them in; no form.
    await tapVerb(page, 6, 'See request');
    await expect(row(page, 'join-trial')).toHaveAttribute('data-found-ring', '', { timeout: 8_000 });
    await expect(page.getByTestId('join-row').filter({ hasText: 'Tina Shah' })).toContainText('Let them in until 19 Oct 2026');
    await page.waitForTimeout(2_000);
    await expect(anyForm).toHaveCount(0);

    // Paid online: Approve's own form, plan and payment locked; nothing is approved.
    await tapVerb(page, 4, 'See request');
    const form = sheet(page, 'Membership request');
    await see(form);
    await requestOpensAt(form, 'plan');
    await expect(form).toContainText('Kavya asked to become a member and paid online.');
    await shot(page, '11-computer-paid-form');
    await form.getByRole('button', { name: 'Close' }).click();
    await expect(form).toBeHidden();
    expect(pay.claimed).toEqual([]);
    for (const id of ['ask-mohan', 'join-open', 'join-trial', 'join-paid']) expect(enquiryOf(server, id).status).toBe('open');
  });
});
