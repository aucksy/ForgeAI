// R-1082 / R-1097 change 1b (desk-adds-missing-member), task 4.2: Today's "Members not on your list" on the gym panel.
// A member whose verified number is not on the gym's list taps "Ask the desk to add me" in the app; the gym server keeps
// it as an open enquiry with a `deskAsk` block (written here straight into the fake server, the way member_ask_desk
// does). The owner, online, on a phone (390 x 844):
//  - Neha (new number): "Add as member" opens Add member with the number filled in and "This number is verified with WhatsApp.";
//  - Sita (same name, another number, a plan running): "Update number on this record" asks first, then changes the
//    number, keeps the old one in the notes and joins the request to that record;
//  - Mohan (same name, added 200 days ago, no plan: the claim rule says no): "Open record" only;
//  - Kavita (same name, the record is linked to an app account): "This record is used in the app on another phone.",
//    no button to change it;
//  - Ravi (his number is on an old record): the old-record line and "Open record", no "Add as member";
//  - Neha again: "Close as not a member" asks first, then declines the request.
// And the bell: a desk_ask alert's "See request" opens Today at the person, and a clean request's Add member form (F478).
// Pictures go to e2e/.results/uat/r1082-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, TODAY, addMember, addPlan, deskSaves, expectFitsPhone, installAlertInbox, openApp, see, sell, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const INTEREST = 'Says they are a member. Their number is not on your list.';

async function shot(page, name, fullPage = false) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r1082-${name}.png`, fullPage });
}

/** The gym server's member record for this name, once the panel's save has reached it. */
async function rosterRecord(server, fullName) {
  const find = () => [...server.records.values()].find((r) => r.k === 'member' && !r.x && r.d.fullName === fullName);
  await expect.poll(() => Boolean(find()), { timeout: 15_000 }).toBe(true);
  return find();
}

/** Change a member record on the gym server (a newer version, so the panel takes it on its next read). */
async function patchMember(server, fullName, patch) {
  const r = await rosterRecord(server, fullName);
  server.version += 1;
  server.records.set(`member:${r.id}`, { ...r, d: { ...r.d, ...patch }, ver: server.version });
  return r.id;
}

/** A member's "Ask the desk to add me", as the gym server (member_ask_desk) keeps it: an open enquiry with `deskAsk`. */
function memberAsksDesk(server, { id, name, phone, at, oldRecord = null }) {
  server.version += 1;
  const d = {
    id,
    gymId: server.gym.gymId,
    name,
    phone,
    interest: INTEREST,
    followUpOn: TODAY,
    status: 'open',
    memberId: null,
    source: null,
    createdAt: at,
    updatedAt: at,
    deskAsk: { at, appMember: `app-${id}`, name, oldRecord },
  };
  server.records.set(`enquiry:${id}`, { k: 'enquiry', id, x: false, ver: server.version, d });
}

const enquiryOf = (server, id) => server.records.get(`enquiry:${id}`)?.d;
const memberOf = (server, id) => server.records.get(`member:${id}`)?.d;

async function openToday(page) {
  await page.evaluate(() => {
    window.location.hash = '/';
  });
}

test.describe('Members not on your list', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('R-1082 owner: add, update number, open record, in use, old record and close, each from its row', async ({ page }) => {
    const server = await openApp(page);
    await startOnlineGym(page);
    await addPlan(page, { name: 'Monthly', price: '1500', joining: '0', months: '1' });

    // Sita: a plan running, so the claim rule says yes.
    await addMember(page, { name: 'Sita Sharma', phone: '91234 56780' });
    await sell(page, { received: '1500' });
    // Mohan: added 200 days ago, no plan, so the claim rule says no.
    await addMember(page, { name: 'Mohan Das', phone: '91234 56781' });
    // Kavita: linked to an app account, so the record is in use on another phone.
    await addMember(page, { name: 'Kavita Rao', phone: '91234 56782' });
    // Ravi: the number his request comes from is on this old record.
    await addMember(page, { name: 'Ravi Old', phone: '90000 88001' });

    const sitaId = (await rosterRecord(server, 'Sita Sharma')).id;
    const mohanId = await patchMember(server, 'Mohan Das', { createdAt: NOW.getTime() - 200 * DAY });
    await patchMember(server, 'Kavita Rao', { appUserId: '0b8c1c1e-5790-4222-8333-000000001082' });
    const raviId = await patchMember(server, 'Ravi Old', { createdAt: NOW.getTime() - 400 * DAY });

    const t = await page.evaluate(() => Date.now());
    memberAsksDesk(server, { id: 'ask-sita', name: 'Sita Sharma', phone: '+919876543210', at: t - 10 * MIN });
    memberAsksDesk(server, { id: 'ask-mohan', name: 'Mohan Das', phone: '+919876543211', at: t - 20 * MIN });
    memberAsksDesk(server, { id: 'ask-kavita', name: 'Kavita Rao', phone: '+919876543212', at: t - 30 * MIN });
    memberAsksDesk(server, { id: 'ask-old', name: 'Ravi Old', phone: '+919000088001', at: t - 40 * MIN, oldRecord: raviId });
    memberAsksDesk(server, { id: 'ask-new', name: 'Neha New', phone: '+919000088002', at: t - 50 * MIN });
    await openToday(page);
    await page.reload();

    const card = page.getByTestId('desk-ask-card');
    await expect(card).toContainText('Members not on your list', { timeout: 15_000 });
    const rows = card.getByTestId('desk-ask-row');
    await expect(rows).toHaveCount(5);
    const rowOf = (name) => rows.filter({ hasText: name });
    await see(card);
    await expectFitsPhone(page, 'on Today with Members not on your list');
    await shot(page, '1-card');

    // Neha, a new number: "Add as member" opens Add member, the number filled in and marked verified.
    const neha = rowOf('Neha New');
    await neha.getByTestId('desk-ask-add').tap();
    const add = sheet(page, 'Add member');
    await see(add.getByTestId('r978-step-body-number'));
    await expect(add.getByLabel('Mobile number')).toHaveValue(/90000\s?88002/);
    await expect(add).toContainText('This number is verified with WhatsApp.');
    await shot(page, '2-add-member');
    await add.getByTestId('member-form-close').tap();
    await expect(add).toBeHidden();
    await expect(rows).toHaveCount(5);

    // Sita: same name, another number, the claim rule says yes: the owner may update the number. Keep first, then change.
    const sita = rowOf('Sita Sharma');
    await expect(sita.getByTestId('desk-ask-same-name')).toContainText('You already have Sita Sharma with number');
    await sita.getByTestId('desk-ask-update-number').tap();
    const change = sheet(page, 'Update number on this record');
    await see(change);
    await expect(change).toContainText("Change Sita Sharma's number from");
    await shot(page, '3-update-number');
    await change.getByTestId('desk-ask-change-keep').tap();
    await expect(change).toBeHidden();
    expect(memberOf(server, sitaId)?.phone).not.toBe('+919876543210');
    await sita.getByTestId('desk-ask-update-number').tap();
    await see(change);
    await change.getByTestId('desk-ask-change-confirm').tap();
    await expect(change).toBeHidden({ timeout: 15_000 });
    await expect.poll(() => memberOf(server, sitaId)?.phone, { timeout: 15_000 }).toBe('+919876543210');
    expect(memberOf(server, sitaId)?.notes ?? '').toContain('Number changed from');
    await expect.poll(() => enquiryOf(server, 'ask-sita')?.status, { timeout: 15_000 }).toBe('joined');
    expect(enquiryOf(server, 'ask-sita')?.memberId).toBe(sitaId);
    await expect(rows).toHaveCount(4);

    // Mohan: added too long ago with no plan, so the claim rule says no: "Open record" only.
    const mohan = rowOf('Mohan Das');
    await expect(mohan.getByTestId('desk-ask-same-name')).toContainText('You already have Mohan Das with number');
    await expect(mohan.getByTestId('desk-ask-update-number')).toHaveCount(0);
    await mohan.getByTestId('desk-ask-same-open').tap();
    await expect(page).toHaveURL(new RegExp(`/members/${mohanId}`));
    await openToday(page);
    await expect(rows).toHaveCount(4, { timeout: 15_000 });

    // Kavita: the record is used in the app on another phone: said so, and nothing to change it with.
    const kavita = rowOf('Kavita Rao');
    await expect(kavita.getByTestId('desk-ask-same-name')).toContainText('This record is used in the app on another phone.');
    await expect(kavita.getByTestId('desk-ask-update-number')).toHaveCount(0);
    await expect(kavita.getByTestId('desk-ask-same-open')).toHaveCount(0);

    // Ravi: his number is on an old record: that line and "Open record", never "Add as member".
    const ravi = rowOf('Ravi Old');
    await expect(ravi).toContainText('Their number is on an old record: Ravi Old');
    await expect(ravi.getByTestId('desk-ask-add')).toHaveCount(0);
    await ravi.getByTestId('desk-ask-open-record').tap();
    await expect(page).toHaveURL(new RegExp(`/members/${raviId}`));
    await openToday(page);
    await expect(rows).toHaveCount(4, { timeout: 15_000 });

    // Neha: "Close as not a member" asks first. Keep, then close: the usual decline, so the app tells her.
    await neha.getByTestId('desk-ask-close').tap();
    const close = sheet(page, 'Close as not a member');
    await see(close);
    await expect(close).toContainText('Close this request? We will tell Neha');
    await shot(page, '4-close');
    await close.getByTestId('desk-ask-close-keep').tap();
    await expect(close).toBeHidden();
    expect(enquiryOf(server, 'ask-new')?.status).toBe('open');
    await neha.getByTestId('desk-ask-close').tap();
    await see(close);
    await close.getByTestId('desk-ask-close-confirm').tap();
    await expect(close).toBeHidden({ timeout: 15_000 });
    await expect.poll(() => enquiryOf(server, 'ask-new')?.status, { timeout: 15_000 }).toBe('lost');
    expect(enquiryOf(server, 'ask-new')?.declined).toBeTruthy();
    await expect(rows).toHaveCount(3);
    await shot(page, '5-after');
  });

  test('R-1097 1b bell: "See request" on a clean desk request opens Today and his Add member form, and saves nothing', async ({ page }) => {
    const server = await openApp(page);
    const box = installAlertInbox(server);
    box.on = true;
    await startOnlineGym(page);
    const t = await page.evaluate(() => Date.now());
    const at = t - 15 * MIN;
    memberAsksDesk(server, { id: 'ask-mohan', name: 'Mohan Das', phone: '+919876543211', at });
    box.list.push({
      id: 'da1',
      kind: 'desk_ask',
      ref: 'ask-mohan',
      line: 'Mohan asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request.',
      route: '/',
      at,
    });
    // Start away from Today: the tap must open Today and land on the section.
    await page.evaluate(() => {
      window.location.hash = '/members';
    });
    await page.reload();

    // The bell is mounted twice (desktop bar and phone bar); the role query keeps only the one on screen.
    const bell = page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications/ }));
    await expect(bell).toHaveAttribute('aria-label', /Notifications, \d+ waiting for you/, { timeout: 15_000 });
    await bell.tap();
    const panel = page.getByRole('dialog', { name: 'Notifications' });
    await see(panel);
    const alert = page.locator('[data-alert-card="da1"]');
    await see(alert);
    await expect(alert.getByTestId('bell-verb')).toHaveText('See request');
    await shot(page, '6-bell');
    const pushes = deskSaves(server);
    await alert.getByTestId('bell-verb').tap();
    await expect(panel).toBeHidden();
    // F478 (join-answer-fixes): nobody else has his name or number, so his Add member form opens, filled in.
    const add = sheet(page, 'Add member');
    await see(add);
    await expect(add.getByLabel('Mobile number')).toHaveValue(/98765\s?43211/);
    await expect(page.locator('#needs-desk-asks')).toBeInViewport({ timeout: 8_000 }); // in-view: the tap lands here
    await expect(page.getByTestId('desk-ask-card')).toContainText('Mohan Das');
    // R-1124: at his own row, with the ring.
    await expect(page.locator('[data-request-row="ask-mohan"]')).toHaveAttribute('data-found-ring', '');
    await shot(page, '7-bell-lands');
    // Opening saved nothing: he still waits after the form is closed.
    await add.getByTestId('member-form-close').tap();
    await expect(add).toBeHidden();
    await expect(page.getByTestId('desk-ask-card')).toContainText('Mohan Das');
    expect(deskSaves(server)).toBe(pushes);
    expect(enquiryOf(server, 'ask-mohan').status).toBe('open');
  });
});

// R-1103 F452 + F453 (tasks 8.7 and 8.10, design P7 and P10): a real "Become a member" request, as 0077 self_join_send
// writes it, for the gym's SECOND plan, with the photo she added on the join page. The owner, on a computer (the bill
// sits beside the steps): the name step shows the photo row with her join photo; the plan step starts on her plan
// with its own price and fee; the member is saved with that photo. Then a walk-in Members -> Add member starts with
// no plan, and Next says "Tap a plan above, or tap “No plan now” to add them without a plan.".
const JOIN_JPEG = `/9j/${'QUJD'.repeat(60)}`;

function planIdOf(server, name) {
  const r = [...server.records.values()].find((x) => x.k === 'plan' && !x.x && x.d.name === name);
  if (!r) throw new Error(`no plan ${name}`);
  return r.id;
}

/** What 0077 self_join_send writes for Quarterly (₹4,000 + ₹300 joining fee), paid at the desk. */
function personAsksForQuarterly(server, { id, name, phone }) {
  server.version += 1;
  const at = NOW.getTime();
  const block = {
    v: 1, name, gender: 'female', planId: planIdOf(server, 'Quarterly'), planName: 'Quarterly', durationUnit: 'month', durationCount: 3,
    priceP: 400000, joiningFeeP: 30000, totalP: 430000, startsOn: TODAY, pay: 'desk', paid: false,
    phoneChecked: true, lang: 'en', consents: { adultAt: at, healthAt: at, wording: '2026-11-14' }, at,
  };
  const d = {
    id, gymId: server.gym.gymId, name, phone, interest: 'Joined online: Quarterly. Pays at the desk.', followUpOn: TODAY,
    status: 'open', memberId: null, source: null, selfJoin: block, createdAt: at, updatedAt: at,
  };
  server.records.set(`enquiry:${id}`, { k: 'enquiry', id, x: false, ver: server.version, d });
}

/** A gym server that keeps member photos (0043) and join photos (0148): the join photo only for `enquiryId`. */
function keepPhotos(server, enquiryId) {
  const saved = [];
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_member_photos') return [];
    if (fn === 'owner_join_photo') return args.p_enquiry === enquiryId ? { photo: JOIN_JPEG } : { photo: null };
    if (fn === 'owner_save_member_photo') {
      saved.push(args);
      return { memberId: args.p_member, jpeg: args.p_jpeg, updatedAt: Date.now() };
    }
    return base(fn, args);
  };
  return saved;
}

test.describe('Add member: the plan she picked, and her join photo (R-1103)', () => {

  test('F452 + F453: a Become a member request for the second plan starts on it with its photo; a walk-in starts with no plan', async ({ page }) => {
    const server = await openApp(page);
    await startOnlineGym(page);
    await addPlan(page, { name: 'Monthly', price: '1500', joining: '500', months: '1' });
    await addPlan(page, { name: 'Quarterly', price: '4000', joining: '300', months: '3' });
    const eid = 'join-2d3e4f5a6b7c80919203a4b5c6d7e8f9';
    const saved = keepPhotos(server, eid);
    personAsksForQuarterly(server, { id: eid, name: 'Asha Verma', phone: '+919000088011' });
    // The gym and plan setup uses the phone's bottom bar (support.mjs open()); the bill shows beside the steps only
    // at computer width, so the form part runs there.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(() => {
      window.location.hash = '/enquiries';
    });
    await page.reload();

    await page.getByRole('main').getByRole('button', { name: 'Make Asha Verma a member' }).click({ timeout: 15_000 });
    const req = sheet(page, 'Membership request');
    await see(req.getByTestId('r978-step-body-number'));
    await req.getByTestId('r978-next').click();

    // F453: the photo row is on the name step, with the photo she added when joining.
    await see(req.getByTestId('r978-step-body-name'));
    await expect(req.getByLabel('Full name')).toHaveValue('Asha Verma');
    await see(req.getByTestId('member-form-photo'));
    await expect(req.getByTestId('member-form-photo')).toHaveText('Change photo', { timeout: 15_000 });
    await see(req.getByTestId('member-form-photo-remove'));
    await shot(page, '8-name-step-join-photo');
    await req.getByTestId('r978-next').click();

    // F452: the plan step starts on Quarterly (the gym's second plan) with its own price and fee.
    await see(req.getByTestId('r978-step-body-plan'));
    await expect(req.getByRole('radio', { name: /Quarterly/ })).toHaveAttribute('aria-checked', 'true');
    await expect(req.getByRole('radio', { name: /Monthly/ })).toHaveAttribute('aria-checked', 'false');
    const bill = req.getByTestId('r978-bill');
    await expect(bill).toContainText('Plan price');
    await expect(bill).toContainText('₹4,000');
    await expect(bill).toContainText('Joining fee');
    await expect(bill).toContainText('₹300');
    await expect(bill).toContainText('₹4,300');
    await expect(bill).not.toContainText('₹1,500');
    await shot(page, '9-plan-step-quarterly');

    // Saved: the member keeps the photo she added when joining.
    await req.getByTestId('r978-next').click();
    await see(req.getByRole('heading', { name: 'How much did they pay now?' }));
    await req.getByLabel('Received now').fill('4300');
    await req.getByTestId('tile-sale-paid-by-cash').click();
    await req.getByTestId('r978-next').click();
    await see(req.getByRole('heading', { name: 'Check and save' }));
    await req.getByTestId('member-form-save').click();
    await see(page.getByTestId('r995-saved'), { timeout: 15_000 });
    await expect.poll(() => saved.length, { timeout: 15_000 }).toBe(1);
    expect(saved[0].p_jpeg).toBe(JOIN_JPEG);
    await page.getByTestId('r995-saved').getByTestId('r995-saved-open-page').click();
    await see(page.getByRole('heading', { name: 'Asha Verma', exact: true }));

    // F452 walk-in: Members -> Add member starts with no plan; Next without one points to a plan or "No plan now".
    await page.evaluate(() => {
      window.location.hash = '/members';
    });
    await page.getByRole('button', { name: '+ Add member' }).first().click({ timeout: 15_000 });
    const add = sheet(page, 'Add member');
    await see(add.getByTestId('r978-step-body-number'));
    await add.getByLabel('Mobile number').fill('98290 41188');
    await add.getByTestId('r978-next').click();
    await see(add.getByTestId('r978-step-body-name'));
    await add.getByLabel('Full name').fill('Kiran Rao');
    // F453: a walk-in has no join photo: the row offers "Take photo".
    await expect(add.getByTestId('member-form-photo')).toHaveText('Take photo');
    await add.getByTestId('r978-next').click();
    await see(add.getByTestId('r978-step-body-plan'));
    for (const t of await add.locator('[data-testid^="tile-sale-plan-"]').all()) await expect(t).toHaveAttribute('aria-checked', 'false');
    await expect(add.getByTestId('r978-bill')).not.toContainText('₹');
    await add.getByTestId('r978-next').click();
    await expect(add).toContainText('Tap a plan above, or tap “No plan now” to add them without a plan.');
    await see(add.getByTestId('r978-step-body-plan'));
    await shot(page, '10-walk-in-no-plan');
  });
});
