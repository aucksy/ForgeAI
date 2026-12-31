// F478 + F479 (owner, 22 Dec 2026; openspec/changes/join-answer-fixes, panel-test-reset): a tap on a line under "Needs
// you" opens the one request that waits. "Maybe it just directly opens the add a member screen": a clean desk request
// ("Ask the desk to add me") opens the Add member form, from the line and from the bell. Nothing is saved by opening.
// UAT on the real panel screens with the pretend server, on a phone and on a computer:
//  1. one clean request: its form, from the line and from the bell; no internet: only its row; finished on another
//     device: the card "We could not find this request." with "Open Enquiries";
//  2. an old record, then the same name: the row with the ring and no form; 3 waiting: their list with the ring; the bell
//     with 3 waiting (an alert with the words from before F479): that person's form; a form that is open already, or a
//     tap after the tap: no second form;
//  3. one online join (its form), one pause request and one check-in number (their row), one question (its page); then
//     the pause request and the number finished on another device.
// Every part checks that the gym server got no save. Pictures: e2e/.results/uat/f478-<size>-<state>.png (CI keeps them as
// "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { TODAY, addMember, addPlan, deskSaves, expectFitsPhone, formStep, installAlertInbox, openApp, requestOpensAt, see, settle, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const SIZES = { phone: { width: 390, height: 844 }, computer: { width: 1280, height: 900 } };
const MIN = 60_000;
const uuid = (n) => `0b8c1c1e-5790-4222-8478-${String(n).padStart(12, '0')}`;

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

/** The words of the alert since F479 (0175), and of the alerts sent before it. */
const NEW_WORDS = 'asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request.';
const OLD_WORDS = 'says they are a member, but their number is not on your list. Open "Today" to see the request.';

/** "Ask the desk to add me" (0167 member_ask_desk), and its alert. */
function asksDesk(server, box, { n, id, name, phone, at, oldRecord = null, words = NEW_WORDS }) {
  put(server, { id, name, phone, interest: 'Says they are a member. Their number is not on your list.', createdAt: at, updatedAt: at, deskAsk: { at, appMember: `app-${id}`, name, oldRecord } });
  box.list.push({ id: uuid(n), kind: 'desk_ask', ref: id, line: `${name.split(' ')[0]} ${words}`, route: '/', urgent: true, at });
}

/** Another device finished this request: its record, and its alert. */
function finishElsewhere(server, box, id, at) {
  put(server, { ...enquiryOf(server, id), status: 'joined', updatedAt: at });
  Object.assign(box.list.find((a) => a.ref === id), { handledAt: at, handledHow: 'joined', handledBy: 'Sunita' });
}

/** The bell, open, on any width (it is mounted twice; the role query keeps the one on screen). */
async function openBell(page) {
  await page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications/ })).click();
  const panel = page.getByRole('dialog', { name: 'Notifications' });
  await see(panel);
  return panel;
}

/** "See request" on one card of the bell. */
async function seeRequest(page, n) {
  const panel = await openBell(page);
  const button = page.locator(`[data-alert-card="${uuid(n)}"]`).getByTestId('bell-verb');
  await see(button);
  await expect(button).toHaveText('See request');
  await button.click();
  await expect(panel).toBeHidden();
}

async function goTo(page, hash) {
  await page.evaluate((h) => {
    window.location.hash = h;
  }, hash);
}

const row = (page, id) => page.locator(`[data-request-row="${id}"]`);
const ringedRows = (page) => page.locator('[data-request-row][data-found-ring]');
const anyForm = (page) => page.locator('[aria-modal="true"]');
/** F658: one line of "Needs you": its words, a small line and its button are one button. */
const line = (page, text) => page.getByTestId('needs-lines').getByRole('button').filter({ hasText: text });
const DESK_ONE = 'asks to be added';

/** Tap a line under "Needs you". */
async function tapLine(page, text) {
  await see(line(page, text));
  // Its card is open from the tap before: "Close" first, as a person does.
  if ((await line(page, text).getAttribute('aria-expanded')) === 'true') await line(page, text).tap();
  await line(page, text).tap();
}

/** Everything a desk could have answered or saved so far. */
const savedSoFar = (server) => ({ pushes: deskSaves(server), answers: server.log.filter((c) => /^owner_(decide|send|save|answer)_/.test(c.fn)).map((c) => c.fn) });

/** No form is open, also after the page has read everything it asked for. */
async function noForm(page) {
  await settle(page);
  await expect(anyForm(page)).toHaveCount(0);
}

/** The person's row, alone, with the ring, on the screen, and no form. */
async function onlyRinged(page, id) {
  await expect(row(page, id)).toHaveAttribute('data-found-ring', '', { timeout: 15_000 });
  await expect(row(page, id)).toBeInViewport(); // in-view: the tap lands here
  await expect(ringedRows(page)).toHaveCount(1);
  await noForm(page);
}

/** The form's X (a "Membership request" form has no Cancel). */
async function closeForm(form) {
  await form.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(form).toBeHidden();
}

async function shot(page, size, name) {
  await settle(page);
  await page.screenshot({ path: `${DIR}/f478-${size}-${name}.png` });
}

/** A gym online with one plan, the server's alert list, and these people on its list. Set up on the phone's bottom bar. */
async function gym(page, members = []) {
  const server = await openApp(page);
  const box = installAlertInbox(server);
  box.on = true;
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', joining: '0', months: '1' });
  for (const m of members) await addMember(page, m);
  // Everything of the set-up is on the server first, so a later save is never one of these.
  await expect.poll(() => [server.rows('plan').length, server.rows('member').length], { timeout: 15_000 }).toEqual([1, members.length]);
  return { server, box, t: await page.evaluate(() => Date.now()) };
}

/** Today, read again from the server, in this size. */
async function today(page, size) {
  await page.setViewportSize(SIZES[size]);
  await goTo(page, '/');
  await page.reload();
  await see(page.getByRole('heading', { name: 'Needs you', exact: true }), { timeout: 15_000 });
  await settle(page);
}

for (const size of Object.keys(SIZES)) {
  test.describe(`on a ${size}`, () => {
    test.use({ viewport: SIZES.phone });

    test(`F478 ${size}: one clean desk request opens its Add member form from the line and the bell; no internet; finished elsewhere`, async ({ page }) => {
      const { server, box, t } = await gym(page);
      asksDesk(server, box, { n: 1, id: 'ask-neha', name: 'Neha Singh', phone: '+919000088002', at: t - 20 * MIN });
      await today(page, size);
      const before = savedSoFar(server);
      await shot(page, size, '1-needs-you');

      // The line: the form, with the number and the name filled in.
      await tapLine(page, DESK_ONE);
      const form = sheet(page, 'Add member');
      await see(form, { timeout: 15_000 });
      await requestOpensAt(form, 'plan', { phone: /90000\s?88002/, name: 'Neha Singh' });
      if (size === 'phone') await expectFitsPhone(page, 'in the form a line opened');
      await shot(page, size, '2-clean-form');
      await formStep(form, 'number');
      await expect(form).toContainText('This number is verified with WhatsApp.');
      await closeForm(form);
      await expect(row(page, 'ask-neha')).toHaveCount(1);

      // The bell, with one waiting: the same form.
      await seeRequest(page, 1);
      await see(form, { timeout: 15_000 });
      await requestOpensAt(form, 'plan', { phone: /90000\s?88002/ });
      await closeForm(form);
      expect(savedSoFar(server)).toEqual(before);
      expect(enquiryOf(server, 'ask-neha').status).toBe('open');

      // No internet: only the row, with its buttons off. (The pretend server answers inside the browser: off too.)
      await page.context().setOffline(true);
      server.disconnect();
      await expect(row(page, 'ask-neha')).toContainText('You are offline.', { timeout: 30_000 });
      await tapLine(page, DESK_ONE);
      await onlyRinged(page, 'ask-neha');
      await shot(page, size, '3-no-internet');
      server.reconnect();
      await page.context().setOffline(false);
      await expect(row(page, 'ask-neha')).not.toContainText('You are offline.', { timeout: 30_000 });
      await noForm(page);

      // Another device made her a member a moment ago; this page still shows the line. The panel's reads are held until
      // the tap, so its own 15-second read cannot take the line away first.
      let letGo;
      const held = new Promise((r) => {
        letGo = r;
      });
      await settle(page);
      await page.route(/\/rest\/v1\/rpc\/crm_pull/, async (route) => {
        await held;
        await route.fallback();
      });
      finishElsewhere(server, box, 'ask-neha', t);
      await tapLine(page, DESK_ONE);
      letGo();
      const card = page.getByTestId('request-card');
      await expect(card).toContainText(/request is already finished\./, { timeout: 15_000 });
      await expect(row(page, 'ask-neha')).toHaveCount(0);
      await noForm(page);
      if (size === 'phone') await expectFitsPhone(page, 'on Today with a request finished elsewhere');
      await shot(page, size, '4-finished-elsewhere');
      await expect(card.getByTestId('request-card-again')).toHaveCount(0);
      await expect(card.getByTestId('request-card-go')).toHaveText('Open Enquiries');
      await card.getByTestId('request-card-go').click();
      await expect(page).toHaveURL(/#\/enquiries/);
      expect(savedSoFar(server)).toEqual(before);
    });

    test(`F478 ${size}: an old record and the same name show the row; 3 waiting show their list; the bell opens one; never a second form`, async ({ page }) => {
      const { server, box, t } = await gym(page, [
        { name: 'Ravi Old', phone: '90000 88001' },
        { name: 'Mohan Das', phone: '91234 56781' },
      ]);
      const raviId = server.rows('member').find((m) => m.fullName === 'Ravi Old').id;

      // The number is on an old record.
      asksDesk(server, box, { n: 1, id: 'ask-ravi', name: 'Ravi Old', phone: '+919000088001', at: t - 50 * MIN, oldRecord: raviId });
      await today(page, size);
      let before = savedSoFar(server);
      await tapLine(page, DESK_ONE);
      await onlyRinged(page, 'ask-ravi');
      await expect(row(page, 'ask-ravi')).toContainText('Their number is on an old record: Ravi Old');
      await shot(page, size, '5-old-record');
      expect(savedSoFar(server)).toEqual(before);

      // Somebody on the list has the same name.
      finishElsewhere(server, box, 'ask-ravi', t);
      asksDesk(server, box, { n: 2, id: 'ask-mohan', name: 'Mohan Das', phone: '+919876543211', at: t - 40 * MIN });
      await today(page, size);
      before = savedSoFar(server);
      await tapLine(page, DESK_ONE);
      await onlyRinged(page, 'ask-mohan');
      await expect(row(page, 'ask-mohan').getByTestId('desk-ask-same-name')).toContainText('You already have Mohan Das with number');
      await shot(page, size, '6-same-name');
      expect(savedSoFar(server)).toEqual(before);

      // Three wait: their list opens under the line, no row has the ring, and no form opens.
      asksDesk(server, box, { n: 3, id: 'ask-neha', name: 'Neha Singh', phone: '+919000088002', at: t - 30 * MIN });
      asksDesk(server, box, { n: 4, id: 'ask-kiran', name: 'Kiran Rao', phone: '+919000088003', at: t - 20 * MIN, words: OLD_WORDS });
      await today(page, size);
      before = savedSoFar(server);
      await tapLine(page, '3 people ask to be added');
      const list = page.locator('#needs-desk-asks');
      await expect(page.getByTestId('needs-you-desk-ask')).toHaveAttribute('aria-expanded', 'true');
      await expect(list).toBeInViewport(); // in-view: the tap lands here
      await expect(ringedRows(page)).toHaveCount(0);
      await noForm(page);
      await shot(page, size, '7-three-waiting');

      // The bell with three waiting names one person: her form, also from an alert sent with the old words.
      await seeRequest(page, 4);
      const form = sheet(page, 'Add member');
      await see(form, { timeout: 15_000 });
      await requestOpensAt(form, 'plan', { phone: /90000\s?88003/ });
      await shot(page, size, '8-bell-of-three');
      await closeForm(form);

      // Neha's form is open by hand when Kiran's alert is tapped: Neha's form stays, and closing it opens no other.
      await see(row(page, 'ask-neha'));
      await row(page, 'ask-neha').getByTestId('desk-ask-add').tap();
      await see(form);
      await goTo(page, `/request/${uuid(4)}`);
      await expect(page).toHaveURL(/#\/$/);
      await settle(page);
      await expect(anyForm(page)).toHaveCount(1);
      await requestOpensAt(form, 'plan', { phone: /90000\s?88002/ });
      await closeForm(form);
      await expect(row(page, 'ask-kiran')).toHaveAttribute('data-found-ring', '', { timeout: 15_000 });
      await noForm(page);

      // The desk taps the page before the fresh records are here: only the ring, no form.
      let letGo;
      const held = new Promise((r) => {
        letGo = r;
      });
      await page.route(/\/rest\/v1\/rpc\/crm_pull/, async (route) => {
        await held;
        await route.fallback();
      });
      await seeRequest(page, 3);
      await page.getByRole('main').getByRole('heading', { name: 'Needs you', exact: true }).tap();
      letGo();
      await expect(row(page, 'ask-neha')).toHaveAttribute('data-found-ring', '', { timeout: 15_000 });
      await noForm(page);

      expect(savedSoFar(server)).toEqual(before);
      for (const id of ['ask-mohan', 'ask-neha', 'ask-kiran']) expect(enquiryOf(server, id).status).toBe('open');
    });

    test(`F478 ${size}: one online join, pause request, check-in number and question each open their own; then finished elsewhere`, async ({ page }) => {
      const { server, box, t } = await gym(page, [{ name: 'Meena Gupta', phone: '98290 71111' }]);
      const meena = server.rows('member')[0].id;
      // Online payments are on, with none for this person.
      await page.route('**/api/pay/**', async (route) => {
        const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
        const body =
          path === 'desk'
            ? {
                connectOn: true, testMode: false, canManage: true, switches: { ready: true, app: true, web: true },
                providers: [{ id: 'razorpay', name: 'Razorpay', fields: [], oauth: false, connection: { provider: 'razorpay', mode: 'live', testMode: false, via: 'keys', hint: '3456', on: true, offReason: '', connectedAt: '2026-10-01T04:00:00.000Z' } }],
              }
            : path === 'joins'
              ? { joins: [] }
              : path === 'paid'
                ? { paid: [], shopPaid: [] }
                : { request: null };
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
      });
      const link = { id: 'l1', rosterId: meena, phone: '+919829071111', status: 'pending', memberName: 'Meena Gupta', appName: 'Meena', createdAt: t - 9 * MIN, decidedAt: null, decidedBy: null };
      const pause = { id: 'pr1', kind: 'freeze', from: '2026-10-20', to: '2026-10-27', planId: null, planName: null, status: 'pending', createdAt: t - 6 * MIN, decidedAt: null, rosterId: meena, memberName: 'Meena Gupta', decidedBy: null, membershipId: null, startsOn: null, endsOn: null };
      const base = server.answer.bind(server);
      server.answer = (fn, args) => {
        if (fn === 'owner_phone_links') return [link];
        if (fn === 'owner_plan_requests') return [pause];
        if (fn === 'owner_question_count') return { ok: true, open: 1 };
        return base(fn, args);
      };
      asksToJoin(server, box, { n: 1, id: 'join-asha', name: 'Asha Verma', phone: '+919000077005', at: t - 20 * MIN });
      await today(page, size);
      const before = savedSoFar(server);

      // The join: the form that "See request" opens.
      await tapLine(page, 'Asha Verma wants to join');
      const form = sheet(page, 'Membership request');
      await see(form, { timeout: 15_000 });
      await requestOpensAt(form, 'payment', { phone: /90000\s?77005/ });
      await shot(page, size, '9-join-form');
      await closeForm(form);

      await tapLine(page, 'Meena Gupta asks to pause their plan');
      await onlyRinged(page, 'pr1');
      await shot(page, size, '10-pause-row');

      await tapLine(page, 'Meena Gupta needs their number confirmed');
      await onlyRinged(page, 'l1');
      await shot(page, size, '11-number-row');

      // Still works: a line without rows on Today opens its page.
      await expect(page.getByTestId('needs-you-trainer-question')).toContainText('1 member question to answer');
      await tapLine(page, '1 member question to answer');
      await expect(page).toHaveURL(/#\/questions/);
      await goTo(page, '/');

      // Finished on another device a moment ago: the lists are read first, so the old row never rings and a card says it.
      const gone = page.getByTestId('request-card');
      pause.status = 'declined';
      Object.assign(pause, { decidedAt: t, decidedBy: 'Sunita' });
      await tapLine(page, 'Meena Gupta asks to pause their plan');
      await expect(gone).toContainText(/request is already finished\./, { timeout: 15_000 });
      await expect(gone.getByTestId('request-card-go')).toHaveText('Open Members');
      await expect(row(page, 'pr1')).toContainText('Declined', { timeout: 15_000 });
      await expect(row(page, 'pr1').getByRole('button')).toHaveCount(0);
      await expect(line(page, 'Meena Gupta asks to pause their plan')).toHaveCount(0);
      await noForm(page);
      await shot(page, size, '12-pause-finished-elsewhere');

      // And the number.
      Object.assign(link, { status: 'approved', decidedAt: t, decidedBy: 'Sunita' });
      await gone.getByTestId('request-card-close').click();
      await tapLine(page, 'Meena Gupta needs their number confirmed');
      await expect(gone).toContainText(/request is already finished\./, { timeout: 15_000 });
      await expect(gone.getByTestId('request-card-go')).toHaveText('Open Members');
      await expect(row(page, 'l1')).toHaveCount(0, { timeout: 15_000 });
      await expect(line(page, 'Meena Gupta needs their number confirmed')).toHaveCount(0);
      await noForm(page);
      await shot(page, size, '13-number-finished-elsewhere');

      expect(savedSoFar(server)).toEqual(before);
      expect(enquiryOf(server, 'join-asha').status).toBe('open');
    });
  });
}
