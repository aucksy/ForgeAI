// R-1189 (F582 and F583): the parts of openspec desk-side-of-joining that its verify.md calls PARTLY and that only a screen
// proves. Real taps on the real screens of the gym panel, against the fake gym server; the helpers are those of
// r1189-desk-side.spec.mjs. The parts that a unit test proves: test/crm/deskSideParts.test.ts.
// Pictures go to e2e/.results/uat/r1189-part-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import {
  DESK,
  NOW,
  Refusal,
  SIGN_IN_CODE,
  TODAY,
  addDeskPerson,
  addMember,
  addPlan,
  deskSaves,
  fillNewPin,
  formNext,
  formStep,
  installAlertInbox,
  installQuestions,
  installTalk,
  keepPhotos,
  noPlanNow,
  open,
  openApp,
  openMember,
  openRequests,
  personSteps,
  requestOpensAt,
  secondPhone,
  see,
  sell,
  sheet,
  startOnlineGym,
  typeSignIn,
  wait,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 150_000 });

const MIN = 60_000;
const SIZE = { phone: { width: 360, height: 800 }, computer: { width: 1280, height: 900 } };
const uuid = (n) => `0c9d1d2e-5790-4222-8333-${String(n).padStart(12, '0')}`;
const before = (min) => new Date(NOW.getTime() - min * MIN).toISOString();

/** `name`: "<phone|computer>-<state>". On a phone nothing may be wider than the screen. */
async function shot(page, name) {
  if (name.startsWith('phone-')) {
    // Polled: the page is drawn again after a change of size.
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name}: no sideways scroll` }).toBeLessThanOrEqual(SIZE.phone.width);
  }
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r1189-part-${name}.png` });
}

/** The same screen as a picture on a phone and on a computer; it ends on `last`. */
async function shotBoth(page, name, last) {
  for (const size of last === 'phone' ? ['computer', 'phone'] : ['phone', 'computer']) {
    await page.setViewportSize(SIZE[size]);
    await shot(page, `${size}-${name}`);
  }
}

function put(server, d) {
  server.version += 1;
  server.records.set(`enquiry:${d.id}`, { k: 'enquiry', id: d.id, x: false, ver: server.version, d: { gymId: server.gym.gymId, followUpOn: TODAY, status: 'open', memberId: null, source: null, ...d } });
}
const enquiryOf = (server, id) => server.records.get(`enquiry:${id}`)?.d;
const planIdOf = (server) => [...server.records.values()].find((x) => x.k === 'plan' && !x.x).id;

/** "Become a member", as the gym server keeps it (0077 / 0081 self_join_send), and its alert in the same moment. */
function asksToJoin(server, box, { n, id, name, phone, at, join = {} }) {
  const selfJoin = {
    v: 1, name, gender: 'female', planId: planIdOf(server), planName: 'Monthly', durationUnit: 'month', durationCount: 1,
    priceP: 150000, joiningFeeP: 0, totalP: 150000, startsOn: TODAY, pay: 'desk', paid: false, phoneChecked: true, lang: 'en',
    consents: { adultAt: at, healthAt: at, wording: '2026-11-14' }, at, ...join,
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
  const state = { joins, recorded: [], cancelled: [] };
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

async function closeForm(form) {
  await form.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(form).toBeHidden();
}

const whoAsked = (form) => form.getByTestId('r1189-who-asked');
const memberOf = (server, name) => server.rows('member').find((m) => m.fullName === name);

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

const bell = (page, n) => page.getByTestId('bell-button').and(page.getByRole('button', { name: new RegExp(`^Notifications, ${n} waiting`) }));
const NEHA = { n: 1, id: 'join-neha', name: 'Neha Singh', phone: '+919000077005' };

/** The money step of a request that pays 1,500 in cash, up to "Check and save". */
async function paysCash(form) {
  await form.getByLabel('Received now').fill('1500');
  await form.getByTestId('tile-sale-paid-by-cash').click();
  await formNext(form);
  await see(form.getByTestId('r978-step-body-check'));
}

test('R-1189 part: phone: an old page: refused by the browser, the alert is still in its bell; on slow internet it comes to the front, and the request opens when the load ends', async ({ page }) => {
  // A page from before R-1189 (see r1189-desk-side.spec.mjs): no message is heard and no lock is held.
  await page.addInitScript(() => {
    if (typeof ServiceWorkerContainer === 'undefined' || /[?&]open=/.test(window.location.search)) return;
    const add = EventTarget.prototype.addEventListener;
    ServiceWorkerContainer.prototype.addEventListener = function (type, ...rest) {
      if (type !== 'message') add.call(this, type, ...rest);
    };
    if (typeof LockManager !== 'undefined') LockManager.prototype.request = () => new Promise(() => {});
  });
  await payServer(page);
  const { server, box, t } = await gym(page);
  asksToJoin(server, box, { ...NEHA, at: t - 20 * MIN });
  const saves = await ready(page, server, { size: 'phone', n: 1, at: '/members' });
  const form = sheet(page, 'Membership request');
  await setMark(page);
  await expect.poll(() => page.context().serviceWorkers().length, { timeout: 20_000 }).toBeGreaterThan(0);
  const [worker] = page.context().serviceWorkers();

  // 1. The browser refuses to move the page and to open a window: only "to the front" is left.
  await worker.evaluate(() => {
    self.part = { fronts: 0, navigate: WindowClient.prototype.navigate };
    WindowClient.prototype.focus = async function () {
      self.part.fronts += 1;
      return this;
    };
    WindowClient.prototype.navigate = async () => {
      throw new TypeError('refused');
    };
    Clients.prototype.openWindow = async () => {
      throw new TypeError('refused');
    };
  });
  await tapAlert(page, `/request/${uuid(1)}`);
  expect(await worker.evaluate(() => self.part.fronts)).toBe(1);
  expect(await readMark(page)).toBe('same page');
  await expect(page).toHaveURL(/#\/members$/);
  await expect(form).toHaveCount(0);
  await expect(bell(page, 1)).toHaveCount(1);
  await shot(page, 'phone-old-page-stays');
  await seeRequest(page, 1);
  await requestOpensAt(form, 'payment');
  await closeForm(form);

  // 2. The browser moves the page, but the load gets no answer until the test lets it go.
  await goTo(page, '/members');
  await worker.evaluate(() => {
    WindowClient.prototype.navigate = self.part.navigate;
    self.part.fronts = 0;
    const real = self.fetch.bind(self);
    const held = new Promise((go) => {
      self.part.go = go;
    });
    self.fetch = async (req, ...rest) => {
      if (req instanceof Request && req.mode === 'navigate') await held;
      return real(req, ...rest);
    };
  });
  await tapAlert(page, `/request/${uuid(1)}`);
  // The worker is asked, not the page: a page that waits for its load answers no question of the test.
  const seen = await worker.evaluate(async () => ({
    fronts: self.part.fronts,
    urls: (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).map((c) => c.url),
  }));
  expect(seen.fronts, 'in front while the load still runs').toBe(1);
  expect(seen.urls).toHaveLength(1);
  expect(seen.urls[0], 'still the old page').toMatch(/#\/members$/);
  await worker.evaluate(() => self.part.go());
  await see(form, { timeout: 20_000 });
  await requestOpensAt(form, 'payment', { name: 'Neha Singh' });
  expect(await readMark(page)).toBe(null);
  await shot(page, 'phone-slow-load-ends-at-request');
  expect(deskSaves(server)).toBe(saves);
});

test('R-1189 part: phone and computer: a reply on Member questions and a form under a complaint: the panel asks first; a payment alert opens Money', async ({ page }) => {
  await payServer(page);
  const { server, box, t } = await gym(page);
  const qs = installQuestions(server);
  const talk = installTalk(server);
  qs.on = true;
  talk.on = true;
  qs.list.push({ id: 'q1', name: 'Asha Verma', question: 'Is the 6 am batch full tomorrow?', askedAt: t - 30 * MIN });
  talk.threads.push({
    id: 'c1', kind: 'complaint', anonymous: false, memberId: null, name: 'Ravi Kumar', phone: '98290 22222',
    lines: [{ id: 'c1-0', fromGym: false, who: null, text: 'The AC in the cardio room has not worked for a week.', at: t - 25 * MIN }],
  });
  asksToJoin(server, box, { ...NEHA, at: t - 20 * MIN });
  await ready(page, server, { size: 'phone', n: 1, at: '/questions' });
  const main = page.getByRole('main');
  const form = sheet(page, 'Membership request');

  // A reply is half typed: "Cancel" keeps the reply and the alert.
  const reply = main.getByRole('textbox', { name: 'Your reply' });
  await see(reply, { timeout: 15_000 });
  await reply.fill('No, two places are free');
  await tapAlertAndAnswer(page, `/request/${uuid(1)}`, false);
  await expect(page).toHaveURL(/#\/questions$/);
  await expect(reply).toHaveValue('No, two places are free');
  await expect(bell(page, 1)).toHaveCount(1);
  await expect(form).toHaveCount(0);
  await shotBoth(page, 'reply-kept', 'phone');
  await tapAlertAndAnswer(page, `/request/${uuid(1)}`, true);
  await requestOpensAt(form, 'payment', { name: 'Neha Singh' });

  // The request's form is half typed on Today, and a complaint has its own page.
  await form.getByLabel('Received now').fill('700');
  await tapAlertAndAnswer(page, '/member-messages', false);
  await expect(page).toHaveURL(/#\/$/);
  await expect(form.getByLabel('Received now')).toHaveValue('700');
  await tapAlertAndAnswer(page, '/member-messages', true);
  await expect(page).toHaveURL(/#\/member-messages$/);
  await expect(form).toHaveCount(0);
  await expect(main).toContainText('The AC in the cardio room has not worked for a week.', { timeout: 15_000 });

  // The alert of an online payment, on both sizes: Money, with no question.
  const asked = [];
  page.on('dialog', (d) => {
    asked.push(d.message());
    void d.dismiss();
  });
  for (const size of ['phone', 'computer']) {
    await page.setViewportSize(SIZE[size]);
    await goTo(page, '/members');
    await see(page.getByRole('heading', { name: 'Members', exact: true }));
    await tapAlert(page, '/money');
    await see(page.getByRole('heading', { name: 'Money', exact: true }), { timeout: 15_000 });
    await expect(page).toHaveURL(/#\/money$/);
    await shot(page, `${size}-payment-alert-opens-money`);
  }
  expect(asked).toEqual([]);
});

test('R-1189 part: phone and computer, front desk: one-time code -> "Save my PIN", for a first PIN and for a new one -> the request opens', async ({ page, browser }) => {
  const { server, box, t } = await gym(page, { desk: true, pin: true });
  asksToJoin(server, box, { ...NEHA, at: t - 20 * MIN });
  const person = server.people.get(DESK.phone.replace(/\s/g, ''));
  const saves = deskSaves(server);
  const steps = [
    { size: 'phone', title: 'Set your own PIN', pin: '730518', said: 'PIN saved. Next time, sign in with your mobile number and this PIN.' },
    { size: 'computer', title: 'Choose a new PIN?', pin: '264907', said: 'New PIN saved. Next time, sign in with your mobile number and this PIN.' },
  ];
  for (const { size, title, pin, said } of steps) {
    person.code = SIGN_IN_CODE; // the owner made a code; each code works one time
    const desk = await secondPhone(browser, server);
    await payServer(desk);
    await sizeAndColours(desk, size);
    await desk.goto('about:blank');
    await desk.goto(`./#/request/${uuid(1)}`);
    await see(desk.getByRole('button', { name: 'Sign in', exact: true }), { timeout: 15_000 });
    await typeSignIn(desk, DESK.phone, SIGN_IN_CODE);
    const ask = sheet(desk, title);
    const form = sheet(desk, 'Membership request');
    await see(ask, { timeout: 15_000 });
    await fillNewPin(ask, pin);
    await expect(form).toHaveCount(0);
    await ask.getByRole('button', { name: 'Save my PIN' }).click();
    await expect(desk.getByRole('status').filter({ hasText: said })).toHaveCount(1);
    await expect(ask).toHaveCount(0);
    expect(person.pin).toBe(pin);
    await requestOpensAt(form, 'payment', { phone: /90000\s?77005/, name: 'Neha Singh' });
    await shot(desk, `${size}-after-save-my-pin`);
  }
  expect(deskSaves(server)).toBe(saves);
});

/** A gym where four people wait: Neha joins, Om asks the desk, Meena typed her number at the poster, Asha asks for a pause. */
async function fourWait(page) {
  const { server, box, t } = await gym(page, { desk: true, pin: true });
  await addMember(page, { name: 'Meena Gupta', phone: '98290 71111' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 72222' });
  await expect.poll(() => server.rows('member').length, { timeout: 15_000 }).toBe(2);
  asksToJoin(server, box, { ...NEHA, at: t - 20 * MIN });
  asksDesk(server, box, { n: 2, id: 'ask-om', name: 'Om Prakash', phone: '+919000077006', at: t - 15 * MIN });
  const links = [{ id: 'l1', rosterId: memberOf(server, 'Meena Gupta').id, phone: '+919829071111', status: 'pending', memberName: 'Meena Gupta', appName: 'Meena', createdAt: t - 9 * MIN, decidedAt: null, decidedBy: null }];
  const plans = [{ id: 'pr1', kind: 'freeze', from: '2026-10-20', to: '2026-10-27', planId: null, planName: null, status: 'pending', createdAt: t - 6 * MIN, decidedAt: null, rosterId: memberOf(server, 'Asha Verma').id, memberName: 'Asha Verma', decidedBy: null, membershipId: null, startsOn: null, endsOn: null }];
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_phone_links') return links;
    if (fn === 'owner_plan_requests') return plans;
    return base(fn, args);
  };
  box.list.push(
    { id: uuid(3), kind: 'phone_link', ref: 'l1', line: 'Meena typed their number at the check-in poster. Confirm it on Today.', route: '/', urgent: true, at: t - 9 * MIN },
    { id: uuid(4), kind: 'plan_request', ref: 'pr1', line: 'Asha asked to pause their plan. Answer it on Today.', route: '/', urgent: true, at: t - 6 * MIN },
  );
  return server;
}

/**
 * The front desk opens `route` while signed out, and signs in with a one-time code. One read of the gym's records waits until
 * the PIN question is saved or closed, so the page always has the slow internet case. `slowRead` 1: the first read, and Today
 * is not drawn yet. `slowRead` 2: Today is drawn, and the request is read again (only a request has this second read).
 */
async function signInSlowly(browser, server, { size, pin, route, slowRead }) {
  server.people.get(DESK.phone.replace(/\s/g, '')).code = SIGN_IN_CODE; // the owner made a code; each code works one time
  const desk = await secondPhone(browser, server);
  await payServer(desk);
  await sizeAndColours(desk, size);
  let reads = 0;
  let go = () => undefined;
  const held = new Promise((done) => {
    go = done;
  });
  await desk.route(/\/rest\/v1\/rpc\/crm_pull/, async (r) => {
    reads += 1;
    if (reads >= slowRead) await held;
    await r.fallback();
  });
  await desk.goto('about:blank');
  await desk.goto(`./#${route}`);
  await see(desk.getByRole('button', { name: 'Sign in', exact: true }), { timeout: 15_000 });
  await typeSignIn(desk, DESK.phone, SIGN_IN_CODE);
  const ask = desk.getByRole('dialog', { name: /^(Set your own PIN|Choose a new PIN\?)$/ });
  await see(ask, { timeout: 15_000 });
  if (pin === 'saved') await fillNewPin(ask, '730518');
  await ask.getByRole('button', { name: pin === 'saved' ? 'Save my PIN' : /^(Not now|Keep my old PIN)$/ }).click();
  await expect(ask).toHaveCount(0);
  await expect(anyForm(desk), 'no form before the records are read').toHaveCount(0);
  await expect.poll(() => reads, { message: `read ${slowRead} of the records waits` }).toBeGreaterThanOrEqual(slowRead);
  go();
  return desk;
}
const anyForm = (page) => page.locator('[aria-modal="true"]');

/** No form is open, also none that nobody can see, and the page scrolls. */
async function pageMoves(page, size) {
  await expect(anyForm(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).overflowY)).not.toBe('hidden');
  if (size !== 'phone') return; // on a computer this short page has nothing to scroll
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(180, 400);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
}

for (const size of ['phone', 'computer']) {
  for (const pin of ['saved', 'closed']) {
    test(`R-1415 (TF-625): ${size}, slow internet, the PIN question ${pin} before the records are read: every alert opens where it can be seen`, async ({ page, browser }) => {
      const server = await fourWait(page);
      const saves = deskSaves(server);
      const line = (desk, kind) => desk.getByTestId(`needs-you-${kind}`);

      // 1. A join request: its form. Closed, the page scrolls, and "Review" opens it again.
      const join = await signInSlowly(browser, server, { size, pin, route: `/request/${uuid(1)}`, slowRead: 2 });
      const request = sheet(join, 'Membership request');
      await requestOpensAt(request, 'payment', { phone: /90000\s?77005/, name: 'Neha Singh' });
      await shot(join, `${size}-pin-${pin}-join-form`);
      await closeForm(request);
      await expect(line(join, 'online-join')).toHaveAttribute('aria-expanded', 'true');
      await pageMoves(join, size);
      await line(join, 'online-join').click(); // closes the line
      await expect(line(join, 'online-join')).toHaveAttribute('aria-expanded', 'false');
      await line(join, 'online-join').click();
      await requestOpensAt(request, 'payment');
      await closeForm(request);
      await pageMoves(join, size);

      // 2. "Add me": the Add member form with the name.
      const asked = await signInSlowly(browser, server, { size, pin, route: `/request/${uuid(2)}`, slowRead: 2 });
      const add = sheet(asked, 'Add member');
      await see(add, { timeout: 15_000 });
      await formStep(add, 'name');
      await expect(add.getByLabel('Full name')).toHaveValue('Om Prakash');
      await closeForm(add);
      await pageMoves(asked, size);

      // 3. A number typed at the poster, and a pause: no form, their row.
      for (const [n, kind, row] of [[3, 'phone-link', 'l1'], [4, 'plan-request', 'pr1']]) {
        const desk = await signInSlowly(browser, server, { size, pin, route: `/request/${uuid(n)}`, slowRead: 2 });
        await see(desk.locator(`[data-request-row="${row}"]`), { timeout: 15_000 });
        await expect(line(desk, kind)).toHaveAttribute('aria-expanded', 'true');
        await expect(desk.locator(`[data-request-row="${row}"]`)).toBeInViewport(); // in-view: the alert lands here
        await shot(desk, `${size}-pin-${pin}-${kind}-row`);
        await pageMoves(desk, size);
      }

      // 4. Slower still: the PIN question ends before Today is drawn at all. The join request's form opens too.
      const slowest = await signInSlowly(browser, server, { size, pin, route: `/request/${uuid(1)}`, slowRead: 1 });
      await requestOpensAt(sheet(slowest, 'Membership request'), 'payment', { phone: /90000\s?77005/, name: 'Neha Singh' });
      await closeForm(sheet(slowest, 'Membership request'));
      await pageMoves(slowest, size);
      expect(deskSaves(server)).toBe(saves);
    });

    test(`R-1415 (TF-625): ${size}, slow internet, the PIN question ${pin}: an alert about money, a message, a question, "stopped coming" or the news opens nothing over Today`, async ({ page, browser }) => {
      const server = await fourWait(page);
      for (const route of ['/money', '/member-messages/question', '/questions', '/attendance/risk', '/news']) {
        const desk = await signInSlowly(browser, server, { size, pin, route, slowRead: 1 });
        await see(desk.getByRole('heading', { level: 1, name: 'Today', exact: true }), { timeout: 15_000 });
        await see(desk.getByTestId('needs-you-online-join'), { timeout: 15_000 });
        await desk.waitForTimeout(1_000); // what opens by itself does so within this time after the records
        await pageMoves(desk, size);
      }
    });
  }
}

/**
 * R-1415: a form that opens late is always seen, and never covers another form. The state of the online payments is slow here
 * (`answer()` lets it come), as on a weak network. TF-625 was the first of this family: the form opened in a closed card.
 */
async function slowPayments(page, size) {
  let broken = false;
  const server = await fourWait(page);
  await payServer(page);
  let held = Promise.resolve();
  let answer = () => undefined;
  await page.route('**/api/pay/**', async (r) => {
    await held;
    if (broken) await r.abort('failed');
    else await r.fallback();
  });
  await sizeAndColours(page, size);
  /** Today, loaded new, with no answer about the payments yet. */
  const again = async () => {
    answer();
    held = new Promise((done) => {
      answer = done;
    });
    await page.evaluate(() => {
      window.location.hash = '/';
    });
    await page.reload();
    await see(page.getByTestId('needs-you-online-join'), { timeout: 15_000 });
  };
  const alert = (n) =>
    page.evaluate((h) => {
      window.location.hash = h;
    }, `/request/${uuid(n)}`);
  /** The internet is gone at the moment of the answer. */
  const noAnswer = () => {
    broken = true;
    answer();
  };
  return { server, again, alert, answer: () => answer(), noAnswer, online: () => (broken = false) };
}
const HIDDEN_WAIT = 2_500; // what opens by itself does so within this time after the answer

for (const size of ['phone', 'computer']) {
  test(`R-1415: ${size}, two alerts one after the other: the newest one opens, and no form opens where nobody sees it`, async ({ page }) => {
    const { server, again, alert, answer } = await slowPayments(page, size);
    const saves = deskSaves(server);
    const line = (kind) => page.getByTestId(`needs-you-${kind}`);
    const row = (id) => page.locator(`[data-request-row="${id}"]`);
    // First the join request, whose form waits for the payments. Then a number, and then a pause.
    for (const [n, kind, id] of [[3, 'phone-link', 'l1'], [4, 'plan-request', 'pr1']]) {
      await again();
      await alert(1);
      await expect(row('join-neha')).toHaveAttribute('data-found-ring', '', { timeout: 15_000 });
      await expect(anyForm(page)).toHaveCount(0);
      await alert(n);
      await expect(row(id)).toHaveAttribute('data-found-ring', '', { timeout: 15_000 });
      answer();
      await page.waitForTimeout(HIDDEN_WAIT);
      await expect(line(kind)).toHaveAttribute('aria-expanded', 'true');
      await expect(row(id)).toBeInViewport(); // in-view: the second alert lands here
      await shot(page, `${size}-second-alert-${kind}`);
      await pageMoves(page, size);
    }
    // Then a request to be added: its own form, and only this one.
    await again();
    await alert(1);
    await expect(row('join-neha')).toHaveAttribute('data-found-ring', '', { timeout: 15_000 });
    await alert(2);
    const add = sheet(page, 'Add member');
    await see(add, { timeout: 15_000 });
    answer();
    await page.waitForTimeout(HIDDEN_WAIT);
    await expect(anyForm(page)).toHaveCount(1);
    await closeForm(add);
    await pageMoves(page, size);
    // The other way round: the join request is the second one. Its form opens, seen.
    await again();
    await alert(4);
    await expect(row('pr1')).toHaveAttribute('data-found-ring', '', { timeout: 15_000 });
    await alert(1);
    await expect(row('join-neha')).toHaveAttribute('data-found-ring', '', { timeout: 15_000 });
    answer();
    const request = sheet(page, 'Membership request');
    await requestOpensAt(request, 'payment', { phone: /90000\s?77005/, name: 'Neha Singh' });
    await closeForm(request);
    await pageMoves(page, size);
    expect(deskSaves(server)).toBe(saves);
  });

  test(`R-1415: ${size}, "Make member", then another line before the payments are known: the form is seen, and it never covers another form`, async ({ page }) => {
    const { server, again, answer, noAnswer, online } = await slowPayments(page, size);
    const saves = deskSaves(server);
    const line = (kind) => page.getByTestId(`needs-you-${kind}`);
    const open = async () => {
      await again();
      await line('online-join').click();
      await see(page.locator('[data-request-row="join-neha"]'), { timeout: 15_000 });
    };
    const make = page.getByRole('button', { name: 'Make Neha Singh a member' });
    const request = sheet(page, 'Membership request');

    // 1. Another line is opened, so Neha's card closes. The form brings its card back.
    await open();
    await make.click();
    await line('plan-request').click();
    await expect(line('plan-request')).toHaveAttribute('aria-expanded', 'true');
    await expect(anyForm(page)).toHaveCount(0);
    answer();
    await requestOpensAt(request, 'payment', { phone: /90000\s?77005/, name: 'Neha Singh' });
    await expect(line('online-join')).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('[aria-modal="true"]')))).toBe(true);
    await shot(page, `${size}-late-form`);
    await closeForm(request);
    await pageMoves(page, size);

    // 2. The line is closed by hand: the same.
    await open();
    await make.click();
    await line('online-join').click();
    await expect(line('online-join')).toHaveAttribute('aria-expanded', 'false');
    answer();
    await requestOpensAt(request, 'payment');
    await closeForm(request);
    await pageMoves(page, size);

    // 3. "Decline" and "Call later" ask first, also seen.
    for (const button of ['decline', 'later']) {
      await open();
      await page.getByTestId(`join-${button}`).click();
      await line('plan-request').click();
      answer();
      await expect(anyForm(page)).toHaveCount(1, { timeout: 15_000 });
      await see(anyForm(page));
      await expect(line('online-join')).toHaveAttribute('aria-expanded', 'true');
      await shot(page, `${size}-late-${button}`);
      await page.keyboard.press('Escape');
      await pageMoves(page, size);
    }

    // 4. The desk types in the form of another person: nothing opens over it, and nothing typed is lost.
    await open();
    await make.click();
    await line('desk-ask').click();
    const add = sheet(page, 'Add member');
    await see(add, { timeout: 15_000 });
    await formStep(add, 'name');
    await add.getByLabel('Full name').fill('Om Prakash Rao');
    answer();
    await page.waitForTimeout(HIDDEN_WAIT);
    await expect(anyForm(page)).toHaveCount(1);
    await expect(add.getByLabel('Full name')).toHaveValue('Om Prakash Rao');
    await add.getByRole('button', { name: 'Close', exact: true }).click();
    await add.getByRole('button', { name: 'Close form' }).click(); // "What you typed and did not save will be lost."
    await pageMoves(page, size);
    await line('online-join').click();
    await requestOpensAt(request, 'payment');
    await closeForm(request);

    // 5. No internet at that moment. "Decline" and "Call later": the answer is only words, and they are seen too, not left in
    // the closed card. "Make member": a question, because the person may have paid.
    for (const button of ['decline', 'later', 'make']) {
      await open();
      await (button === 'make' ? make : page.getByTestId(`join-${button}`)).click();
      await line('plan-request').click();
      await expect(line('online-join')).toHaveAttribute('aria-expanded', 'false');
      noAnswer();
      if (button === 'make') {
        await see(anyForm(page).getByTestId('join-money-sheet'), { timeout: 15_000 });
        await see(anyForm(page).getByTestId('join-money-again'));
      } else {
        await see(page.getByText('Could not check their online payment. Check your internet and try again.'), { timeout: 15_000 });
        await expect(anyForm(page)).toHaveCount(0);
      }
      await expect(line('online-join')).toHaveAttribute('aria-expanded', 'true');
      await shot(page, `${size}-late-answer-${button}`);
      online();
    }
    expect(deskSaves(server)).toBe(saves);
  });
}

test('R-1189 part: phone and computer, owner: who asked is seen at once over the payment; the plan fails once and then the photo: the form says so, and the plan is saved one time', async ({ page }) => {
  await payServer(page);
  const { server, box, t } = await gym(page);
  const photos = keepPhotos(server, 'join-neha');
  asksToJoin(server, box, { ...NEHA, at: t - 20 * MIN });
  await ready(page, server, { size: 'phone', n: 1 });
  await seeRequest(page, 1);
  const form = sheet(page, 'Membership request');
  // With no scroll: the desk reads this line first.
  await expect(whoAsked(form)).toBeInViewport({ ratio: 1, timeout: 15_000 }); // in-view
  await expect(whoAsked(form)).toHaveText('Neha asked to become a member. They have not paid yet.');
  await expect(form.getByRole('heading', { name: 'How much did they pay now?' })).toBeInViewport({ ratio: 1 }); // in-view
  await shotBoth(page, 'who-asked-over-the-payment', 'phone');

  await formStep(form, 'name');
  await expect(form.getByTestId('member-form-photo')).toHaveText('Change photo', { timeout: 15_000 });
  await formStep(form, 'payment');
  await paysCash(form);
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'crm_push' && args.p_records.some((r) => r.k === 'membership')) throw new Refusal('INVALID');
    return base(fn, args);
  };
  await form.getByTestId('member-form-save').click();
  await expect(form.getByRole('alert').filter({ hasText: 'Neha Singh is saved, but the plan was not.' })).toHaveCount(1, { timeout: 20_000 });

  // The second press: the plan is saved, and now the photo is refused.
  let tries = 0;
  server.answer = (fn, args) => {
    if (fn === 'owner_save_member_photo') {
      tries += 1;
      throw new Refusal('BAD_PHOTO');
    }
    return base(fn, args);
  };
  await formStep(form, 'payment');
  await paysCash(form);
  await form.getByTestId('member-form-save').click();
  const said = 'Neha Singh is added, but the photo was not saved. Open Neha Singh’s page and tap Take photo to try again.';
  await expect(form.getByRole('alert').filter({ hasText: said })).toHaveCount(1, { timeout: 20_000 });
  expect(tries).toBeGreaterThan(0);
  expect(photos).toHaveLength(0);
  await expect(form.getByTestId('member-form-save')).toHaveCount(0);
  await shotBoth(page, 'photo-not-saved', 'phone');
  await form.getByTestId('member-form-photo-done').click();
  await expect(form).toHaveCount(0);
  await expect.poll(() => enquiryOf(server, 'join-neha').status, { timeout: 15_000 }).toBe('joined');
  const people = server.rows('member').filter((m) => m.fullName === 'Neha Singh');
  expect(people).toHaveLength(1);
  expect(server.rows('membership').filter((m) => m.memberId === people[0].id)).toHaveLength(1);
});

test('R-1189 part: phone and computer, owner: "I have paid by UPI" opens at the plan, locked, and nothing is approved before the bank question; a plan not sold any more and an ended trial open at the plan', async ({ page }) => {
  const pay = await payServer(page, [
    paidJoin({ id: 'pr_cccccccccccccccccccc', ref: 'join-upi', provider: null, providerName: null, upiId: 'shaktigym@okhdfc', status: 'open', said: true, paidP: 0, paymentId: null, paidAt: null }),
  ]);
  const { server, box, t } = await gym(page);
  const monthly = planIdOf(server);
  await addPlan(page, { name: 'Quarterly', price: '4000', joining: '0', months: '3' });
  await expect.poll(() => server.rows('plan').length, { timeout: 15_000 }).toBe(2);
  const quarterly = server.rows('plan').find((p) => p.name === 'Quarterly').id;
  asksToJoin(server, box, {
    n: 1, id: 'join-upi', name: 'Kavya Rao', phone: '+919000077007', at: t - 30 * MIN,
    join: { planId: quarterly, planName: 'Quarterly', durationCount: 3, priceP: 400000, totalP: 400000 },
  });
  asksToJoin(server, box, { n: 2, id: 'join-gone', name: 'Rohan Das', phone: '+919000077008', at: t - 20 * MIN, join: { planId: monthly } });
  asksToJoin(server, box, {
    n: 3, id: 'join-trial', name: 'Isha Jain', phone: '+919000077009', at: t - 10 * MIN,
    join: { planId: '', planName: '', durationUnit: 'day', durationCount: 3, priceP: 0, totalP: 0, startsOn: '2026-10-13', trial: { days: 3, endsOn: '2026-10-15', feeP: 0 } },
  });
  pay.joins[0].amountP = 400000;
  // "Monthly" is taken off sale after Rohan picked it.
  const plan = server.records.get(`plan:${monthly}`);
  server.version += 1;
  server.records.set(`plan:${monthly}`, { ...plan, d: { ...plan.d, active: false }, ver: server.version });
  const saves = await ready(page, server, { size: 'computer', n: 3 });
  const form = sheet(page, 'Membership request');

  // The plan that Rohan picked is gone, and Isha's trial ended two days ago: the desk picks a plan.
  for (const [n, name, picture] of [[2, 'Rohan Das', 'plan-not-sold'], [3, 'Isha Jain', 'trial-ended']]) {
    await seeRequest(page, n);
    await requestOpensAt(form, 'plan', { name });
    await see(form.getByRole('heading', { name: 'Which plan do they want?' }));
    await expect(form.getByRole('radio', { name: 'Quarterly' })).toHaveAttribute('aria-checked', 'false');
    await expect(form.getByRole('radio', { name: 'Monthly' })).toHaveCount(0);
    await shotBoth(page, picture, 'computer');
    await closeForm(form);
  }

  await seeRequest(page, 1);
  await requestOpensAt(form, 'plan');
  const summary = form.getByTestId('r978-paid-summary');
  await expect(whoAsked(form)).toHaveText('Kavya asked to become a member.');
  await expect(summary).toContainText('They say they paid ₹4,000 by UPI. Check that it shows in your bank or UPI app, then approve.');
  await expect(summary).toContainText(/Received now\s*₹4,000/);
  await expect(summary).toContainText('Paid in full');
  await expect(form.getByRole('radio')).toHaveCount(0); // locked: no plan to pick
  await shotBoth(page, 'says-paid-by-upi', 'computer');
  await formNext(form);
  await see(form.getByTestId('r978-step-body-check'));
  expect(deskSaves(server)).toBe(saves);

  const bank = 'Can you see ₹4,000 from Kavya Rao in your bank or UPI app? Approve saves it as paid.';
  for (const yes of [false, true]) {
    const asked = [];
    page.once('dialog', (d) => {
      asked.push(d.message());
      void (yes ? d.accept() : d.dismiss());
    });
    await form.getByTestId('member-form-save').click();
    await expect.poll(() => asked, { timeout: 15_000 }).toEqual([bank]);
    if (yes) continue;
    await expect(form).toContainText('Nothing was saved.');
    // The request itself was read again (two desks on one request), and it still waits: no member, no plan, no money.
    expect(enquiryOf(server, 'join-upi').status).toBe('open');
    for (const kind of ['member', 'membership', 'payment']) expect(server.rows(kind), kind).toHaveLength(0);
    expect(pay.recorded).toHaveLength(0);
  }
  await see(page.getByTestId('r995-saved'), { timeout: 15_000 });
  await expect.poll(() => enquiryOf(server, 'join-upi').status, { timeout: 15_000 }).toBe('joined');
  expect(server.rows('payment').filter((p) => p.memberId === memberOf(server, 'Kavya Rao').id).map((p) => p.amountP)).toEqual([400000]);
  for (const id of ['join-gone', 'join-trial']) expect(enquiryOf(server, id).status).toBe('open');
});

test('R-1189 part: phone, owner: "Same person" with a join photo: the plan is saved, and no photo is sent for the member who was on the list', async ({ page }) => {
  await payServer(page);
  const { server, box, t } = await gym(page);
  const photos = keepPhotos(server, 'join-meera');
  await addMember(page, { name: 'Meena Gupta', phone: '98290 71111' });
  await expect.poll(() => server.rows('member').length, { timeout: 15_000 }).toBe(1);
  const meena = memberOf(server, 'Meena Gupta');
  asksToJoin(server, box, { n: 1, id: 'join-meera', name: 'Meera Shah', phone: '+919829071111', at: t - 10 * MIN });
  await ready(page, server, { size: 'phone', n: 1 });
  await seeRequest(page, 1);
  const form = sheet(page, 'Membership request');
  await requestOpensAt(form, 'number');
  await formNext(form);
  await form.getByTestId('r978-same-yes').click();
  await form.getByTestId('r995-same-confirm-yes').click();
  await expect(form.getByTestId('r978-linked')).toContainText('No second member is made, and their name is not changed.');
  await formNext(form);
  await see(form.getByTestId('r978-step-body-name'));
  // The photo of the join page is on the form, so there is something that could be sent.
  await expect(form.getByTestId('member-form-photo')).toHaveText('Change photo', { timeout: 15_000 });
  await shot(page, 'phone-same-person-photo-on-form');
  await formNext(form);
  await see(form.getByTestId('r978-step-body-plan'));
  await formNext(form);
  await see(form.getByTestId('r978-step-body-payment'));
  await paysCash(form);
  await form.getByTestId('member-form-save').click();
  await see(page.getByTestId('r995-saved'), { timeout: 15_000 });
  await expect.poll(() => enquiryOf(server, 'join-meera').status, { timeout: 15_000 }).toBe('joined');
  await page.waitForTimeout(1_500);
  expect(photos, 'no photo for the member who was on the list').toEqual([]);
  expect(server.rows('member').map((m) => m.fullName)).toEqual(['Meena Gupta']);
  expect(server.rows('membership').map((m) => m.memberId)).toEqual([meena.id]);
});

test('R-1189 part: phone and computer, owner: "Add another member" and an enquiry with no verified number start at the number; "Open receipt" works after a sale, and the receipt after a renewal', async ({ page }) => {
  const { server } = await gym(page);
  await sizeAndColours(page, 'phone');
  await open(page, 'Members');
  await page.getByRole('button', { name: '+ Add member' }).first().click();
  const add = sheet(page, 'Add member');
  await personSteps(add, { name: 'Riya Sharma', phone: '98290 41122' });
  await add.getByRole('radio', { name: 'Monthly' }).click();
  await formNext(add);
  await paysCash(add);
  await add.getByTestId('member-form-save').click();
  const saved = page.getByTestId('r995-saved');
  await see(saved, { timeout: 15_000 });

  // The next person: an empty form at the number, over the Saved screen.
  await saved.getByTestId('r995-saved-again').click();
  await see(add.getByRole('heading', { name: 'What is their mobile number?' }));
  await expect(add.getByLabel('Mobile number')).toHaveValue('');
  await shotBoth(page, 'add-another-member', 'phone');
  await closeForm(add);
  await expect(saved.getByTestId('r978-joined-whatsapp')).toHaveText('Send receipt on WhatsApp');
  await saved.getByTestId('r978-joined-receipt').click();
  await expect(page).toHaveURL(/#\/receipts\//);
  const send = page.getByRole('link', { name: 'Send on WhatsApp' });
  await see(send, { timeout: 15_000 });

  // Renewed from the member's page: a line with the receipt number stands there, not the Saved screen.
  await openMember(page, 'Riya Sharma');
  const line = await sell(page, { received: '1500', title: 'Renew membership' });
  const receipt = /Receipt (\S+)\.$/.exec(line)?.[1];
  expect(receipt, line).toBeTruthy();
  await expect.poll(() => server.rows('membership').length, { timeout: 15_000 }).toBe(2);
  await page.getByRole('main').getByRole('link', { name: new RegExp(receipt) }).first().click();
  await see(send, { timeout: 15_000 });
  await expect(page.locator('.print-sheet')).toContainText(receipt);

  // Deepak called the gym: nobody verified his number, so the form starts there although it is known.
  await open(page, 'Enquiries');
  await page.getByRole('button', { name: '+ Add enquiry' }).first().click();
  const enquiry = sheet(page, 'Add enquiry');
  await enquiry.getByLabel('Name').fill('Deepak Meena');
  await enquiry.getByLabel('Mobile number').fill('98290 44444');
  await enquiry.getByLabel('Follow-up date').fill(TODAY);
  await enquiry.getByRole('button', { name: 'Save enquiry' }).click();
  await expect(enquiry).toHaveCount(0);
  await page.getByRole('button', { name: 'Make Deepak Meena a member' }).click();
  await see(add.getByRole('heading', { name: 'What is their mobile number?' }));
  await expect(add.getByLabel('Mobile number')).toHaveValue(/98290\s?44444/);
  await expect(add).not.toContainText('This number is verified with WhatsApp.');
  await shotBoth(page, 'enquiry-starts-at-number', 'phone');
});

test('R-1189 part: computer, owner: a new request makes one sound and one pop-up, and the next minute makes none', async ({ page }) => {
  await page.addInitScript(() => {
    window.__notes = [];
    window.__sounds = [];
    window.Notification = class {
      static permission = 'granted';
      static requestPermission() {
        return Promise.resolve('granted');
      }
      constructor(title, o = {}) {
        window.__notes.push(o.tag);
      }
      close() {}
    };
    // The sound of the panel (ui/NeedsYou.tsx chime): one AudioContext with two notes.
    window.AudioContext = class {
      constructor() {
        this.currentTime = 0;
        this.destination = {};
        this.notes = [];
        window.__sounds.push(this.notes);
      }
      createOscillator() {
        const { notes } = this;
        const osc = { frequency: { value: 0 }, connect: (x) => x, start: () => notes.push(osc.frequency.value), stop: () => {} };
        return osc;
      }
      createGain() {
        return { gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }, connect: (x) => x };
      }
      close() {
        return Promise.resolve();
      }
    };
  });
  await payServer(page);
  const { server, box, t } = await gym(page);
  asksToJoin(server, box, { ...NEHA, at: t - 20 * MIN });
  await ready(page, server, { size: 'computer', n: 1 });
  const heard = () => page.evaluate(() => ({ sounds: window.__sounds, notes: window.__notes }));
  expect(await heard(), 'what waited already makes no sound').toEqual({ sounds: [], notes: [] });

  asksToJoin(server, box, { n: 2, id: 'join-ravi', name: 'Ravi Kumar', phone: '+919000077006', at: await page.evaluate(() => Date.now()) });
  const once = { sounds: [[660, 880]], notes: [`mettleup-alert-${uuid(2)}`] };
  await wait(page, 61_000);
  await expect.poll(heard, { timeout: 15_000 }).toEqual(once);
  await expect(bell(page, 2)).toHaveCount(1);
  await wait(page, 61_000);
  await page.waitForTimeout(1_000);
  expect(await heard()).toEqual(once);
});

test('R-1189 part: phone and computer, owner: another desk handled the "Ask the desk" request first: the card and the form say so, and nothing is saved', async ({ page }) => {
  await payServer(page);
  const { server, box, t } = await gym(page);
  asksDesk(server, box, { n: 1, id: 'ask-mohan', name: 'Mohan Das', phone: '+919876543211', at: t - 30 * MIN });
  asksDesk(server, box, { n: 2, id: 'ask-kavita', name: 'Kavita Rao', phone: '+919876543212', at: t - 20 * MIN });
  asksDesk(server, box, { n: 3, id: 'ask-sita', name: 'Sita Devi', phone: '+919876543213', at: t - 10 * MIN });
  const saves = await ready(page, server, { size: 'phone', n: 3 });
  const card = page.getByTestId('desk-ask-card');
  await openRequests(page, 'desk-ask');
  const askRow = (name) => card.getByTestId('desk-ask-row').filter({ hasText: name });
  /** The other desk's save reaches the gym server while this desk still looks at its own page. */
  const otherDesk = (id) => put(server, { ...enquiryOf(server, id), status: 'joined', memberId: 'member-of-the-other-desk' });

  // On the card: "Close request" for Mohan.
  await see(askRow('Mohan Das'), { timeout: 15_000 });
  await askRow('Mohan Das').getByTestId('desk-ask-close').click();
  await see(page.getByTestId('desk-ask-close-confirm'));
  otherDesk('ask-mohan');
  await page.getByTestId('desk-ask-close-confirm').click();
  await expect(card.getByRole('status')).toHaveText('Someone else already handled this request.', { timeout: 15_000 });
  await expect(askRow('Mohan Das')).toHaveCount(0);
  await see(card.getByRole('status'));
  await shotBoth(page, 'handled-by-another-desk-card', 'phone');

  // In the form: "Add as member" for Kavita. The same fact, in other words than on the card.
  await askRow('Kavita Rao').getByTestId('desk-ask-add').click();
  const add = sheet(page, 'Add member');
  await requestOpensAt(add, 'plan');
  await noPlanNow(add);
  otherDesk('ask-kavita');
  await add.getByTestId('member-form-save').click();
  await expect(add).toContainText('Another desk already approved or declined this request.', { timeout: 15_000 });
  await shotBoth(page, 'handled-by-another-desk-form', 'phone');

  expect(deskSaves(server)).toBe(saves);
  expect(server.rows('member')).toHaveLength(0);
  for (const id of ['ask-mohan', 'ask-kavita']) expect(enquiryOf(server, id)).toMatchObject({ status: 'joined', memberId: 'member-of-the-other-desk' });
  expect(enquiryOf(server, 'ask-sita').status).toBe('open');
});
