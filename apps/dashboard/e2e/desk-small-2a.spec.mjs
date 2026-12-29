// R-1207 (openspec desk-small-2), lines 3, 12 and 4, on the real screens of the gym panel against the pretend gym server.
// Each test runs on a phone (360 x 800, dark) and on a computer (1280 x 800).
//  - "Bring them back" keeps the form open with everything typed, and the details are saved on the person who is back;
//  - an emergency number may be a landline, and a wrong one says what to type;
//  - an import puts an archived member with a new running plan back on the Members list, and says who stays archived.
// Made-up people only. Pictures go to e2e/.results/uat/small-2a-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';

import { expect, test } from '@playwright/test';

import { BranchNetwork } from './branchNet.mjs';
import { NOW, Refusal, TODAY, addPlan, expectFitsPhone, fixClock, formNext, noPlanNow, open, openRequests, openApp, requestOpensAt, see, sheet, startOnlineGym, toCheck } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
// The page's own requests are answered here, so no service worker may stand between.
test.use({ serviceWorkers: 'block' });

const LOOKS = [
  { size: 'phone', theme: 'dark', width: 360, height: 800 },
  { size: 'computer', theme: 'dark', width: 1280, height: 800 },
];
const HOUR = 3_600_000;
const main = (page) => page.getByRole('main');

async function shot(page, look, name, at) {
  if (at) await see(at);
  await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/small-2a-${look.size}-${name}.png`, animations: 'disabled' });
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
const memberOf = (server, id) => server.records.get(`member:${id}`).d;
const enquiryOf = (server, id) => server.records.get(`enquiry:${id}`).d;
const withNumber = (server, phone) => server.rows('member').filter((m) => m.phone === phone);

const ARJUN = { id: 'mem-arjun', name: 'Arjun Mehta', phone: '+919829071111', typed: '98290 71111' };
const RIYA = { id: 'mem-riya', name: 'Riya Shah', phone: '+919829044444' };
const JOIN = 'join-arjun';
const ADDRESS = '12 MG Road';
const BACK = 'Arjun Mehta is back on your Members list. What you typed is still here.';
const notSaved = (details) => `Arjun Mehta is saved, but these details are not: ${details}. Open Arjun Mehta’s page, tap Edit, and add them there.`;

function putMember(server, { id, name, phone }, over = {}) {
  const at = NOW.getTime() - HOUR;
  put(server, 'member', id, {
    fullName: name, phone, email: null, gender: null, dateOfBirth: null, address: null, emergencyName: null, emergencyPhone: null, joinedOn: '2026-01-05',
    photoUri: null, notes: null, batch: null, archived: false, appUserId: null, createdAt: at, updatedAt: at, ...over,
  });
}

/** "Become a member" from the web page: paid at the desk, or online (payServer). */
function putJoin(server) {
  const at = NOW.getTime() - HOUR;
  const planId = [...server.records.values()].find((r) => r.k === 'plan' && !r.x).id;
  put(server, 'enquiry', JOIN, {
    name: ARJUN.name, phone: ARJUN.phone, interest: 'Joined online', followUpOn: TODAY, status: 'open', memberId: null, source: null, createdAt: at, updatedAt: at,
    selfJoin: {
      v: 1, name: ARJUN.name, gender: 'male', planId, planName: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000, joiningFeeP: 0, totalP: 150000,
      startsOn: TODAY, pay: 'desk', paid: false, phoneChecked: true, lang: 'en', consents: { adultAt: at, healthAt: at, wording: '2026-11-14' }, at,
    },
  });
}

/** The pretend /api/pay with one join payment that is paid with real money. Before the page loads. */
async function payServer(page) {
  const at = (min) => new Date(NOW.getTime() - min * 60_000).toISOString();
  const request = {
    id: 'pr_aaaaaaaaaaaaaaaaaaaa', ref: JOIN, kind: 'join', memberId: null, amountP: 150000, label: 'Joining: Monthly', note: '', upiId: null, payee: 'Shakti Gym', provider: 'razorpay', providerName: 'Razorpay',
    testMode: false, url: null, status: 'paid', failed: false, paidP: 150000, method: 'upi', paymentId: 'pay_R1207', paidAt: at(10), late: false, receiptNo: null, recorded: false, createdAt: at(20), expiresAt: null, said: false,
  };
  await page.context().route('**/api/switches', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: false, joinPay: true, aiCharge: false }) }));
  await page.route('**/api/pay/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/pay/', '');
    const body = route.request().postDataJSON() ?? {};
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (path === 'desk') {
      return json({
        connectOn: true, testMode: false, canManage: true, switches: { ready: true, app: true, web: true },
        providers: [{ id: 'razorpay', name: 'Razorpay', fields: [], oauth: false, connection: { provider: 'razorpay', mode: 'live', testMode: false, via: 'keys', hint: '3456', on: true, offReason: '', connectedAt: at(600) } }],
      });
    }
    if (path === 'joins') return json({ joins: [request] });
    if (path === 'check') return json(body.beforeApprove ? { request, refunded: false } : { request });
    if (path === 'claim') return json({ token: 'lease-join', request });
    if (path === 'recorded') Object.assign(request, { recorded: true, receiptNo: body.receiptNo });
    if (path === 'paid') return json({ paid: [], shopPaid: [] });
    return json({ request });
  });
}

/** An online gym with one plan, and Arjun, who was archived. The gym is made on a phone. */
async function gym(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  await startOnlineGym(page);
  await addPlan(page, { name: 'Monthly', price: '1500', months: '1' });
  await expect.poll(() => server.rows('plan').length, { timeout: 15_000 }).toBe(1);
  putMember(server, ARJUN, { archived: true });
  return server;
}

/** Today -> the request's own button -> the form at the number, which is on the list. */
async function openRequest(page) {
  await openRequests(page, 'online-join');
  const button = page.locator(`[data-testid="join-row"][data-request-row="${JOIN}"]`).getByRole('button').first();
  await see(button, { timeout: 20_000 });
  await button.click();
  const form = sheet(page, 'membership request');
  await requestOpensAt(form, 'number');
  return form;
}

/** Next on the number -> "Bring them back" -> the form goes on with him. */
async function bringBack(form) {
  await formNext(form);
  await see(form.getByTestId('member-form-bring-back'));
  await form.getByTestId('member-form-bring-back').click();
  await see(form.getByTestId('r978-linked'), { timeout: 15_000 });
  await expect(form.getByTestId('member-form-bring-back')).toHaveCount(0);
}

async function typeAddress(form) {
  await form.getByTestId('r978-more-details').click();
  const box = form.getByLabel(/^(Address|Pata) \(/);
  await see(box);
  await box.fill(ADDRESS);
}

/** Number -> Name -> "No plan now" -> Check, with an address under "More details". */
async function noPlanAndAddress(form, { joinedOn } = {}) {
  await formNext(form);
  await see(form.getByTestId('r978-step-body-name'));
  if (joinedOn) await form.getByLabel('Joining date').fill(joinedOn);
  await formNext(form);
  await see(form.getByTestId('r978-step-body-plan'));
  await noPlanNow(form);
  await typeAddress(form);
}

const alertWith = (scope, words) => scope.getByRole('alert').filter({ hasText: words });

for (const look of LOOKS) {
  test(`R-1207 ${look.size}: (a) a request of an archived member: "Bring them back" keeps the form, and the address is saved`, async ({ page }) => {
    const server = await gym(page);
    putJoin(server);
    await fresh(page, look, '/');
    const form = await openRequest(page);
    await bringBack(form);
    await expect(form.getByTestId('r978-linked')).toContainText(BACK);
    await expect(form.getByTestId('r978-linked')).toContainText('The plan goes on Arjun Mehta’s page. No second member is made, and their name is not changed.');
    await shot(page, look, 'a-back', form.getByTestId('r978-linked'));
    await noPlanAndAddress(form);
    await form.getByTestId('member-form-save').click();
    await expect(form).toHaveCount(0, { timeout: 20_000 });
    await expect.poll(() => enquiryOf(server, JOIN).status, { timeout: 15_000 }).toBe('joined');
    expect(enquiryOf(server, JOIN).memberId).toBe(ARJUN.id);
    expect(withNumber(server, ARJUN.phone)).toHaveLength(1);
    // The request said "male" and nothing was saved before, so that is kept too.
    expect(memberOf(server, ARJUN.id)).toMatchObject({ archived: false, address: ADDRESS, gender: 'male', joinedOn: '2026-01-05' });
    expect(server.rows('membership')).toHaveLength(0);
  });

  test(`R-1207 ${look.size}: (b) closed, declined or cancelled after "Bring them back": he is on the list, with no plan and no details`, async ({ page }) => {
    const server = await gym(page);
    putJoin(server);
    await fresh(page, look, '/');
    let form = await openRequest(page);
    await bringBack(form);
    await form.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(form).toHaveCount(0);
    expect(memberOf(server, ARJUN.id)).toMatchObject({ archived: false, address: null });
    expect(enquiryOf(server, JOIN).status).toBe('open');

    // Once more, with "Decline".
    putMember(server, ARJUN, { archived: true });
    await fresh(page, look, '/');
    form = await openRequest(page);
    await bringBack(form);
    await form.getByTestId('r978-decline').click();
    await see(page.getByTestId('r978-decline-confirm'));
    await page.getByTestId('r978-decline-confirm').click();
    await see(page.getByTestId('r978-declined-screen'), { timeout: 15_000 });
    expect(enquiryOf(server, JOIN).status).toBe('lost');
    expect(memberOf(server, ARJUN.id).archived).toBe(false);

    // Once more, from "+ Add member": the number is changed to his, then "Cancel".
    putMember(server, ARJUN, { archived: true });
    await fresh(page, look, '/members');
    await see(page.getByRole('button', { name: '+ Add member' }));
    await page.getByRole('button', { name: '+ Add member' }).first().click();
    form = sheet(page, 'Add member');
    await see(form.getByTestId('r978-step-body-number'));
    await form.getByLabel('Mobile number').fill('98290 55555');
    await formNext(form);
    await see(form.getByTestId('r978-step-body-name'));
    await form.getByLabel('Full name').fill(ARJUN.name);
    await form.getByTestId('r978-back').click();
    await see(form.getByTestId('r978-step-body-number'));
    await form.getByLabel('Mobile number').fill(ARJUN.typed);
    await bringBack(form);
    await expect(form.getByTestId('r978-linked')).toContainText(BACK);
    await form.getByTestId('member-form-close').click();
    await form.getByTestId('form-close-yes').click(); // R-1314: words were typed
    await expect(form).toHaveCount(0);
    expect(memberOf(server, ARJUN.id)).toMatchObject({ archived: false, address: null });
    expect(server.rows('membership')).toHaveLength(0);
    expect(server.rows('member')).toHaveLength(1);
  });

  test(`R-1207 ${look.size}: (c) Edit member with the number of an archived member: what was typed stays, and goes to nobody else`, async ({ page }) => {
    const server = await gym(page);
    putMember(server, RIYA);
    await fresh(page, look, `/members/${RIYA.id}`);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    const edit = sheet(page, 'Edit member');
    await see(edit.getByLabel('Full name'));
    await edit.getByLabel('Address (optional)').fill(ADDRESS);
    await edit.getByLabel('Mobile number').fill(ARJUN.typed);
    await edit.getByTestId('member-form-save').click();
    await see(edit.getByTestId('member-form-bring-back'), { timeout: 15_000 });
    await edit.getByTestId('member-form-bring-back').click();
    await expect(edit).toContainText('Arjun Mehta already has this mobile number in Members.', { timeout: 15_000 });
    await expect(edit.getByTestId('member-form-bring-back')).toHaveCount(0);
    await expect(edit.getByLabel('Address (optional)')).toHaveValue(ADDRESS);
    await shot(page, look, 'c-edit-stays', edit.getByLabel('Mobile number'));
    expect(memberOf(server, ARJUN.id)).toMatchObject({ archived: false, address: null, fullName: ARJUN.name });
    expect(memberOf(server, RIYA.id)).toMatchObject({ phone: RIYA.phone, address: null });
  });

  test(`R-1207 ${look.size}: (d) the details are refused: the form says so, and he keeps his place on the list`, async ({ page }) => {
    const server = await gym(page);
    putJoin(server);
    await fresh(page, look, '/');
    const form = await openRequest(page);
    await bringBack(form);
    const base = server.answer.bind(server);
    server.answer = (fn, args) => {
      if (fn === 'crm_push' && args.p_records.some((r) => r.k === 'member')) throw new Refusal('INVALID');
      return base(fn, args);
    };
    await noPlanAndAddress(form);
    await form.getByTestId('member-form-save').click();
    // The gender came with the request (nothing was saved before), so it is not saved either.
    await expect(alertWith(form, notSaved('Gender, Address'))).toHaveCount(1, { timeout: 30_000 });
    await expect(form.getByTestId('member-form-save')).toHaveCount(0);
    await shot(page, look, 'd-details-not-saved', alertWith(form, notSaved('Gender, Address')));
    await form.getByTestId('member-form-photo-done').click();
    await expect(form).toHaveCount(0);
    await expect.poll(() => enquiryOf(server, JOIN).status, { timeout: 15_000 }).toBe('joined');
    expect(memberOf(server, ARJUN.id)).toMatchObject({ archived: false, address: null });
  });

  test(`R-1207 ${look.size}: (f) still works: an enquiry that the desk typed is joined in one tap`, async ({ page }) => {
    const server = await gym(page);
    const at = NOW.getTime() - HOUR;
    put(server, 'enquiry', 'enq-arjun', { name: ARJUN.name, phone: ARJUN.phone, interest: 'Walked in', followUpOn: TODAY, status: 'open', memberId: null, source: null, createdAt: at, updatedAt: at });
    await fresh(page, look, '/enquiries');
    const make = page.getByRole('button', { name: 'Make Arjun Mehta a member' });
    await see(make, { timeout: 15_000 });
    await make.click();
    const box = sheet(page, 'Already a member (archived)');
    await see(box.getByTestId('enquiry-bring-back'));
    await box.getByTestId('enquiry-bring-back').click();
    await expect.poll(() => enquiryOf(server, 'enq-arjun').status, { timeout: 15_000 }).toBe('joined');
    expect(memberOf(server, ARJUN.id).archived).toBe(false);
  });

  test(`R-1207 ${look.size}: (g) a request paid online: "Bring them back", an address, Approve: one plan, one receipt, the address`, async ({ page }) => {
    await payServer(page);
    const server = await gym(page);
    putJoin(server);
    await fresh(page, look, '/');
    await openRequests(page, 'online-join');
    const approve = page.getByTestId('join-approve');
    await see(approve, { timeout: 20_000 });
    const form = await openRequest(page);
    await bringBack(form);
    await expect(form.getByTestId('r978-linked')).toContainText(BACK);
    await toCheck(form);
    await typeAddress(form);
    await form.getByTestId('member-form-save').click();
    await expect.poll(() => enquiryOf(server, JOIN).status, { timeout: 20_000 }).toBe('joined');
    await expect.poll(() => memberOf(server, ARJUN.id).address, { timeout: 15_000 }).toBe(ADDRESS);
    expect(memberOf(server, ARJUN.id).archived).toBe(false);
    expect(server.rows('membership').map((m) => m.memberId)).toEqual([ARJUN.id]);
    expect(server.rows('payment').map((p) => p.amountP)).toEqual([150000]);
    expect(server.rows('member')).toHaveLength(1);
  });

  test(`R-1207 ${look.size}: (h) another joining date is not saved here: the form says so, and the address is saved`, async ({ page }) => {
    const server = await gym(page);
    putJoin(server);
    await fresh(page, look, '/');
    const form = await openRequest(page);
    await bringBack(form);
    await noPlanAndAddress(form, { joinedOn: '2026-10-01' });
    await form.getByTestId('member-form-save').click();
    await expect(alertWith(form, notSaved('Joining date'))).toHaveCount(1, { timeout: 30_000 });
    expect(memberOf(server, ARJUN.id)).toMatchObject({ archived: false, address: ADDRESS, joinedOn: '2026-01-05' });
  });

  test(`R-1207 ${look.size}: the emergency number: a landline is saved as typed, a wrong one says what to type`, async ({ page }) => {
    const server = await gym(page);
    putMember(server, RIYA);
    const number = async (lang) => {
      await fresh(page, look, `/members/${RIYA.id}`, { lang });
      await page.getByRole('button', { name: 'Edit', exact: true }).click();
      const save = page.getByTestId('member-form-save');
      await see(save);
      const box = page.getByLabel(/^Emergency number \(/);
      await see(box);
      return { box, save };
    };
    let f = await number('en');
    await f.box.fill('12345');
    await f.save.click();
    const wrong = page.getByText('This emergency number looks wrong. Type a 10-digit mobile number, or a landline with its area code, like 011 2345 6789.');
    await shot(page, look, 'emergency-wrong', wrong);
    expect(memberOf(server, RIYA.id).emergencyPhone).toBe(null);

    await f.box.fill('011 2345 6789');
    await f.save.click();
    await expect(f.save).toHaveCount(0, { timeout: 15_000 });
    expect(memberOf(server, RIYA.id).emergencyPhone).toBe('011 2345 6789');
    await shot(page, look, 'emergency-landline', main(page).getByText('011 2345 6789').first());

    f = await number('hinglish');
    await f.box.fill('12345');
    await f.save.click();
    await see(page.getByText('Yeh emergency number galat lag raha hai. 10 digit ka mobile number daalein, ya area code ke saath landline number, jaise 011 2345 6789.'));
  });
}

test('R-1207 phone: "Yes, this is" a person on the list: the address is saved on that person', async ({ page }) => {
  const server = await gym(page);
  putMember(server, RIYA);
  await fresh(page, LOOKS[0], '/members');
  await page.getByRole('button', { name: '+ Add member' }).first().click();
  const form = sheet(page, 'Add member');
  await see(form.getByTestId('r978-step-body-number'));
  await form.getByLabel('Mobile number').fill('98290 44444');
  await formNext(form);
  await form.getByTestId('r978-same-yes').click();
  await form.getByTestId('r995-same-confirm-yes').click();
  await see(form.getByTestId('r978-linked'));
  await formNext(form);
  await see(form.getByTestId('r978-step-body-name'));
  await form.getByLabel('Full name').fill('Riya S');
  await formNext(form);
  await see(form.getByTestId('r978-step-body-plan'));
  await noPlanNow(form);
  await typeAddress(form);
  await form.getByTestId('member-form-save').click();
  await expect(form).toHaveCount(0, { timeout: 20_000 });
  await expect.poll(() => memberOf(server, RIYA.id).address, { timeout: 15_000 }).toBe(ADDRESS);
  expect(memberOf(server, RIYA.id)).toMatchObject({ fullName: RIYA.name, archived: false });
  expect(withNumber(server, RIYA.phone)).toHaveLength(1);
});

test('R-1207 phone: no internet at "Bring them back": the reason shows, and the question and the typed words stay', async ({ page }) => {
  const server = await gym(page);
  await fresh(page, LOOKS[0], '/members');
  await page.getByRole('button', { name: '+ Add member' }).first().click();
  const form = sheet(page, 'Add member');
  await see(form.getByTestId('r978-step-body-number'));
  await form.getByLabel('Mobile number').fill('98290 55555');
  await formNext(form);
  await see(form.getByTestId('r978-step-body-name'));
  await form.getByLabel('Full name').fill(ARJUN.name);
  await form.getByTestId('r978-back').click();
  await form.getByLabel('Mobile number').fill(ARJUN.typed);
  await formNext(form);
  const back = form.getByTestId('member-form-bring-back');
  await see(back);

  server.disconnect();
  await page.context().setOffline(true);
  await back.click();
  // The panel knows already that it is offline, or it finds out with this save.
  const reason = alertWith(form, /No internet, so this can't be saved now\.|Can’t reach the internet\./);
  await see(reason, { timeout: 30_000 });
  await see(back);
  await expect(back).toBeEnabled();
  await expect(form.getByTestId('r978-linked')).toHaveCount(0);
  await expect(form.getByLabel('Mobile number')).toHaveValue(/98290 ?71111/);
  await shot(page, LOOKS[0], 'b-no-internet', reason);
  await form.getByTestId('r978-step-name').click();
  await expect(form.getByLabel('Full name')).toHaveValue(ARJUN.name);
  expect(memberOf(server, ARJUN.id).archived).toBe(true);
  await page.context().setOffline(false);
});

test('R-1207 phone, Hinglish: (e) "Bring them back" keeps the form, and the address is saved', async ({ page }) => {
  const look = LOOKS[0];
  const server = await gym(page);
  putJoin(server);
  await fresh(page, look, '/', { lang: 'hinglish' });
  const form = await openRequest(page);
  await bringBack(form);
  await expect(form.getByTestId('r978-linked')).toContainText('Arjun Mehta ab aapki Members list mein wapas hai. Aapne jo type kiya hai, woh abhi bhi yahin hai.');
  await shot(page, look, 'e-back-hinglish', form.getByTestId('r978-linked'));
  await noPlanAndAddress(form);
  await form.getByTestId('member-form-save').click();
  await expect.poll(() => memberOf(server, ARJUN.id).address, { timeout: 20_000 }).toBe(ADDRESS);
});

// ---------------------------------------------------------------- line 4: the import

const RAVI = { id: 'mem-ravi', name: 'Ravi Kumar', phone: '+919829050001' };
const SITA = { id: 'mem-sita', name: 'Sita Devi', phone: '+919829050002' };
const DEV = { id: 'mem-dev', name: 'Dev Rao', phone: '+919829050003' };
const HEAD = 'Name,Mobile,Plan,Plan start,Valid till,Plan price,Amount paid,Payment date';
const FILE = [
  HEAD,
  'Ravi Kumar,9829050001,Monthly,17/10/2026,16/11/2026,1500,1500,17/10/2026', // new, and it runs
  'Sita Devi,9829050002,Monthly,01/08/2026,31/08/2026,1500,1500,01/08/2026', // it has ended
  'Dev Rao,9829050003,Monthly,05/10/2026,04/11/2026,1500,1500,05/10/2026', // it runs, from before he was archived
];
const STILL = (name) => `The plan is saved, but ${name} is still archived. Open their page and tap “Restore member”.`;
const RAVI_BACK = 'Ravi Kumar was archived and is back on your Members list, because this file has a new plan for them.';
const backLine = (page) => page.getByTestId('import-back');
const stillLine = (page) => page.getByTestId('import-still-archived');

/** "Import members from Excel" -> the file -> the review. */
async function review(page, path) {
  const choose = page.getByRole('button', { name: 'Choose file' });
  await see(choose);
  const chooser = page.waitForEvent('filechooser');
  await choose.click();
  await (await chooser).setFiles(path);
  await see(page.getByRole('button', { name: /^Add \d+ plans and payments$/ }), { timeout: 15_000 });
}
async function importNow(page) {
  await page.getByTestId('import-run').click();
  await see(page.getByText('Import finished', { exact: true }), { timeout: 30_000 });
}
async function csvFile(testInfo, name, lines) {
  const path = testInfo.outputPath(name);
  await writeFile(path, `${lines.join('\n')}\n`);
  return path;
}

/** The three members, archived by hand at the desk an hour ago. */
async function importGym(page) {
  const server = await gym(page);
  server.records.delete(`member:${ARJUN.id}`);
  for (const p of [RAVI, SITA, DEV]) putMember(server, p, { archived: true });
  return server;
}

for (const look of LOOKS) {
  test(`R-1207 ${look.size}: an import brings back the archived member with a new plan, and names the one who stays archived`, async ({ page }, testInfo) => {
    const server = await importGym(page);
    const csv = await csvFile(testInfo, 'archived.csv', FILE);
    await fresh(page, look, '/members/import');
    await review(page, csv);
    const rows = main(page);
    await expect(rows).toContainText('Already a member (Ravi Kumar, archived). Back on your Members list if this plan is new');
    await expect(rows).not.toContainText('(Sita Devi, archived). Back');
    await expect(rows).not.toContainText('(Dev Rao, archived). Back');
    await expect(page.getByTestId('import-skip-plans')).toHaveText('Their details stay as they are. New plans and payments in this file are still added.');
    await shot(page, look, 'import-review', rows.getByText('Already a member (Ravi Kumar, archived)').first());

    await importNow(page);
    await expect(backLine(page)).toHaveText(RAVI_BACK);
    await expect(stillLine(page)).toHaveText(STILL('Dev Rao'));
    await expect(main(page)).toContainText('Plans added: 3. Receipts added: 3.');
    await expect(main(page)).not.toContainText('0 added');
    await shot(page, look, 'import-finished', backLine(page));
    expect(server.rows('membership')).toHaveLength(3);
    expect([RAVI, SITA, DEV].map((p) => memberOf(server, p.id).archived)).toEqual([false, true, true]);
    await fresh(page, look, '/members');
    await see(main(page).getByRole('link', { name: /Ravi Kumar/ }), { timeout: 15_000 });
    await expect(main(page).getByRole('link', { name: /Sita Devi|Dev Rao/ })).toHaveCount(0);

    // Archived once more, and the same file again: nothing is new, so nobody comes back.
    put(server, 'member', RAVI.id, { ...memberOf(server, RAVI.id), archived: true });
    await fresh(page, look, '/members/import');
    await review(page, csv);
    await importNow(page);
    await expect(main(page)).toContainText('3 already here, not added again');
    await expect(main(page)).toContainText('Everything in this file was here already.');
    await expect(backLine(page)).toHaveCount(0);
    await expect(stillLine(page)).toHaveCount(0);
    expect(memberOf(server, RAVI.id).archived).toBe(true);
  });

  test(`R-1207 ${look.size}: the import's save of the member is refused: the plan is saved, and the page says what to tap`, async ({ page }, testInfo) => {
    const server = await importGym(page);
    const csv = await csvFile(testInfo, 'refused.csv', [...FILE.slice(0, 2), FILE[2]]);
    await fresh(page, look, '/members/import');
    await review(page, csv);
    const base = server.answer.bind(server);
    server.answer = (fn, args) => {
      if (fn === 'crm_push' && args.p_records.some((r) => r.k === 'member')) throw new Refusal('INVALID');
      return base(fn, args);
    };
    await importNow(page);
    await expect(stillLine(page)).toHaveText(STILL('Ravi Kumar'));
    await expect(backLine(page)).toHaveCount(0);
    await shot(page, look, 'import-refused', stillLine(page));
    expect(server.rows('membership')).toHaveLength(2);
    expect(memberOf(server, RAVI.id).archived).toBe(true);
  });
}

test('R-1207 phone, Hinglish: the import says who is back and who stays archived', async ({ page }, testInfo) => {
  await importGym(page);
  const csv = await csvFile(testInfo, 'hinglish.csv', FILE);
  await fresh(page, LOOKS[0], '/members/import', { lang: 'hinglish' });
  await review(page, csv);
  await importNow(page);
  await expect(backLine(page)).toHaveText('Ravi Kumar archived the. Is file mein unka naya plan hai, isliye woh aapki Members list mein wapas aa gaye hain.');
  await expect(stillLine(page)).toContainText('Dev Rao');
  await expect(stillLine(page)).not.toContainText('still archived');
  await shot(page, LOOKS[0], 'import-hinglish', backLine(page));
});

test('R-1207 phone: two branches: one member back in each, each line starts with its branch', async ({ page }, testInfo) => {
  const look = LOOKS[0];
  await page.setViewportSize({ width: 390, height: 844 });
  const net = new BranchNetwork();
  await net.attach(page.context());
  await fixClock(page, NOW);
  await page.goto('./');
  await see(page.getByRole('button', { name: 'Start demo' }), { timeout: 15_000 });
  await startOnlineGym(page, { gym: 'Shakti Gym' });
  await open(page, 'Settings');
  await page.getByRole('button', { name: 'Add a branch' }).click();
  const add = sheet(page, 'Add a branch');
  await see(add.getByLabel('Branch name'));
  await add.getByLabel('Branch name').fill('Shakti Gym, Vaishali');
  await add.getByRole('button', { name: 'Add branch' }).click();
  await expect(add).toHaveCount(0, { timeout: 15_000 });
  putMember(net.servers[0], RAVI, { archived: true });
  putMember(net.servers[1], SITA, { archived: true });
  const csv = await csvFile(testInfo, 'branches.csv', [
    `${HEAD},Branch`,
    'Ravi Kumar,9829050001,Monthly,17/10/2026,16/11/2026,1500,1500,17/10/2026,Shakti Gym',
    'Sita Devi,9829050002,Monthly,17/10/2026,16/11/2026,1500,1500,17/10/2026,Vaishali',
  ]);
  await fresh(page, look, '/members/import');
  await review(page, csv);
  await importNow(page);
  await expect(backLine(page)).toHaveText([
    `Shakti Gym: ${RAVI_BACK}`,
    'Shakti Gym, Vaishali: Sita Devi was archived and is back on your Members list, because this file has a new plan for them.',
  ]);
  await expect(stillLine(page)).toHaveCount(0);
  await shot(page, look, 'import-branches', backLine(page).first());
  expect(memberOf(net.servers[0], RAVI.id).archived).toBe(false);
  expect(memberOf(net.servers[1], SITA.id).archived).toBe(false);
});
