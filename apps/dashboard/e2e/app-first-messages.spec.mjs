// F687 (R-1438, openspec app-first-messages, task 4.1): a ready message goes to members in the MettleUp app first, and on
// WhatsApp to the others. Each test has the title of its scenario. Most on a phone of 360 x 800, dark. The pretend server with
// the three new calls: app-notice.server.mjs. Everybody here is made up, and WhatsApp itself never opens.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, Refusal, clockTo, expectFitsPhone, openApp, secondPhone, see, sheet, signIn, startDemo, wait } from './support.mjs';
import { duesList, installNotices, noticeGym } from './app-notice.server.mjs';
import { day, put, show } from './today-calm.seed.mjs';

const OUT = 'e2e/.results/uat';
mkdirSync(OUT, { recursive: true });
test.describe.configure({ timeout: 120_000 });
test.use({ serviceWorkers: 'block', isMobile: false, hasTouch: true });

const PHONE = { width: 360, height: 800, theme: 'dark' };
const COMPUTER = { width: 1280, height: 900, theme: 'light' };
const MEENA = { name: 'Meena Joshi', phone: '98290 54321' };
const HOUR = 3_600_000;

const shot = (page, name) => page.screenshot({ path: `${OUT}/f687-${name}.png`, caret: 'hide', animations: 'disabled' });
const main = (page) => page.getByRole('main');
const box = (page) => page.getByRole('dialog').first();
const part = (page, id) => box(page).getByTestId(id);
const row = (page, way) => part(page, `today-fold-notice-${way}-button`);
const people = (page, way) => part(page, `notice-people-${way}`).getByRole('listitem');
const nobodyMissed = (names, list) => expect([...names].sort()).toEqual(list.map((p) => p.name).sort());

/** A tap on a WhatsApp link only counts here: no tab opens. */
const noWhatsApp = (page) => page.addInitScript(() => document.addEventListener('click', (e) => { if (e.target.closest?.('a[target=_blank]')) e.preventDefault(); }, true));

/** The gym with these people, and the member list open. */
async function gymOf(page, list, { look = PHONE, path = '/members', ...more } = {}) {
  const gym = await noticeGym(page, list, more);
  await noWhatsApp(page);
  await show(page, { ...look, path });
  return gym;
}
const chip = (page, name) => main(page).getByRole('button', { name }).first();
/** A list of the member page, and its button "Message all {n}". */
async function openList(page, n, name = /^Has dues/) {
  await chip(page, name).click();
  const all = main(page).getByTestId('message-list-all');
  await see(all);
  await expect(all).toHaveText(`Message all ${n}`);
  await all.click();
  await see(box(page));
}
async function openOne(page, id) {
  await page.evaluate((p) => { window.location.hash = p; }, `/members/${id}`);
  await see(main(page).getByTestId('member-message'), { timeout: 15_000 });
  await main(page).getByTestId('member-message').click();
  await see(box(page));
}
const mainButton = (page) => part(page, 'notice-send');
const sendAll = async (page, name) => {
  await expect(mainButton(page)).toHaveText(name);
  await mainButton(page).click();
};
const news = (page) => part(page, 'notice-news');
const tabs = (page) => box(page).getByRole('group', { name: 'How to send it' });
const words = (page) => part(page, 'notice-bubble').getByRole('textbox');

/** Everybody of the open one-by-one page, in its order, without a message to anybody. */
async function walkQueue(page, list) {
  const queue = page.getByRole('dialog', { name: /one by one$/ });
  await see(queue.getByText(/^1 of \d+$/));
  const n = Number((await queue.getByText(/^1 of \d+$/).textContent()).split(' of ')[1]);
  const names = [];
  for (let i = 1; i <= n; i += 1) {
    await see(queue.getByText(`${i} of ${n}`, { exact: true }));
    const text = await queue.innerText();
    names.push(list.find((p) => text.includes(p.name))?.name ?? `nobody I know: ${text.slice(0, 80)}`);
    await queue.getByTestId('queue-skip').click();
  }
  await expect(queue).toBeHidden();
  return names;
}

/** Meena of the front desk, on her own sign-in. */
function meena(server) {
  const staffId = server.addPerson({ ...MEENA, phone: '9829054321', role: 'staff', code: '482913' });
  const key = server.newKey('key');
  server.sessions.set(key, staffId);
  return { staffId, key };
}
const meenaSends = (server, key, kind, ids) => server.answer('desk_notice_send', { p_key: key, p_kind: kind, p_lang: 'en', p_people: ids, p_once: `meena-${kind}-${ids[0]}`, p_text: null });

/** The lines "opened WhatsApp" on the pretend server (0196). */
function keepMarks(server, list = []) {
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'desk_message_marks') return list.map((m) => ({ ...m }));
    if (fn !== 'desk_mark_message') return base(fn, args);
    const me = server.anyone(args.p_key);
    list.push({ memberId: args.p_member, kind: args.p_kind, at: NOW.getTime() + 60_000, byName: me.name });
    return { ok: true };
  };
  return list;
}

/** A door for one call: it stays shut until the test opens it. `only`: for which arguments. */
async function shut(page, fn, only = () => true) {
  let open;
  const opened = new Promise((r) => { open = r; });
  await page.route(new RegExp(`/rpc/${fn}`), async (route) => {
    if (only(route.request().postDataJSON() ?? {})) await opened;
    await route.fallback();
  });
  return open;
}

/** Rs 100 in cash on this member's page with no internet; then the internet is back, and the server refuses it (R-1183). */
async function paymentWaits(page, server, id) {
  await page.evaluate((p) => { window.location.hash = p; }, `/members/${id}`);
  await see(main(page).getByTestId('member-message'), { timeout: 15_000 });
  // The first look at a money sheet gives this device its receipt numbers; they must be on the server before the internet goes.
  await main(page).getByRole('button', { name: 'Collect payment' }).first().click();
  await see(sheet(page, 'Collect payment').getByLabel('Amount received'));
  await page.keyboard.press('Escape');
  await expect(sheet(page, 'Collect payment')).toBeHidden();
  await expect.poll(() => [...server.records.keys()].some((k) => k.startsWith('enquiry:deskseries-')), { timeout: 20_000 }).toBe(true);
  server.disconnect();
  await wait(page, 16_000);
  await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 15_000 });
  await main(page).getByRole('button', { name: 'Collect payment' }).first().click();
  const pay = sheet(page, 'Collect payment');
  await pay.getByLabel('Amount received').fill('100');
  await pay.getByRole('button', { name: 'Save payment' }).click();
  await expect(pay).toBeHidden({ timeout: 25_000 });
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'crm_push') throw new Refusal('DUP_RECEIPT'); // a busy server is not enough: that payment only waits, and goes up a moment later
    return base(fn, args);
  };
  server.reconnect();
  await wait(page, 16_000);
  await expect(page.getByRole('status').filter({ hasText: 'Offline: ' })).toHaveCount(0, { timeout: 15_000 });
  await expect(main(page).getByTestId('member-message')).not.toContainText('Needs internet');
  await see(main(page).getByTestId('held-money-line').first(), { timeout: 15_000 });
  await page.evaluate(() => { window.location.hash = '/members'; });
  await see(chip(page, /^Has dues/), { timeout: 15_000 });
}

// ------------------------------------------------------------------------------------------------ a list

test('the server of before', async ({ page }) => {
  const list = duesList({ app: 2, auto: 1, others: 1 });
  const { server } = await gymOf(page, list, { notices: false });
  const marks = keepMarks(server);
  await chip(page, /^Has dues/).click();
  const all = main(page).getByRole('button', { name: 'WhatsApp all 4, one by one', exact: true });
  await see(all);
  await expect(main(page).getByRole('button', { name: /^Message all/ })).toHaveCount(0);
  await shot(page, 'before-list');
  await all.click();
  nobodyMissed(await walkQueue(page, list), list);
  await openOne(page, 'p1');
  await see(part(page, 'notice-whatsapp-one'));
  await expect(tabs(page)).toHaveCount(0);
  await expect(part(page, 'notice-reason')).toHaveCount(0);
  await expect(part(page, 'notice-send-one')).toHaveCount(0);
  await part(page, 'notice-whatsapp-one').click();
  await expect(part(page, 'messaged-mark')).toHaveText(/^Ramesh Sharma opened WhatsApp with “Fees reminder” \(today, 10:\d\d am\)$/);
  await expect.poll(() => marks.map((m) => `${m.memberId} ${m.kind}`)).toEqual(['p1 fees']);
  expect(server.calls).not.toContain('desk_notice_send');
});

const TWENTY_FOUR = duesList({ app: 18, auto: 2, others: 4 });

test('twenty-four members with dues', async ({ page }) => {
  await gymOf(page, TWENTY_FOUR);
  await openList(page, 24);
  await expect(mainButton(page)).toHaveText('Send to 18 in the app');
  await expect(row(page, 'app')).toHaveText(/MettleUp app.*18/);
  await expect(row(page, 'whatsapp')).toHaveText(/WhatsApp.*4/);
  await expect(row(page, 'none')).toHaveText(/No message needed.*2/);
  await expect(part(page, 'notice-whatsapp')).toHaveText('WhatsApp the other 4, one by one');
  // The locked phone shows no amount; the message in the app does.
  await expect(part(page, 'notice-popup')).toContainText('Your gym fee is due');
  await expect(part(page, 'notice-popup')).not.toContainText('₹');
  await expect(part(page, 'notice-bubble')).toContainText('₹');
  await expect(part(page, 'notice-preview')).toContainText('In the app. Only here they see the amount.');
  await expect(part(page, 'notice-warning')).toHaveCount(0);
  await expectFitsPhone(page, 'on the page of a list');
  await shot(page, 'list-ready');
});

test('see who', async ({ page }) => {
  await gymOf(page, TWENTY_FOUR);
  await openList(page, 24);
  await row(page, 'app').click();
  await expect(people(page, 'app')).toHaveCount(8);
  await expect(part(page, 'notice-all-app')).toHaveText('Show all 18');
  await part(page, 'notice-all-app').click();
  await expect(people(page, 'app')).toHaveCount(18);
  await row(page, 'whatsapp').click();
  await expect(people(page, 'whatsapp')).toHaveCount(4);
  await expect(people(page, 'whatsapp').filter({ hasText: 'No MettleUp app' })).toHaveCount(2);
  await expect(people(page, 'whatsapp').filter({ hasText: 'Notifications are off, or it is an iPhone' })).toHaveCount(1);
  await expect(people(page, 'whatsapp').filter({ hasText: 'App not opened for 7 days' })).toHaveCount(1);
  await row(page, 'none').click();
  await expect(people(page, 'none').filter({ hasText: 'Automatic reminder today, if it is on' })).toHaveCount(2);
  await see(part(page, 'notice-row-whatsapp-none'));
  await shot(page, 'list-open-rows');
});

test('after the send', async ({ page }) => {
  await gymOf(page, TWENTY_FOUR);
  const open = await shut(page, 'desk_notice_send');
  await openList(page, 24);
  await sendAll(page, 'Send to 18 in the app');
  await expect(mainButton(page)).toHaveText('Sending…');
  await expect(mainButton(page)).toBeDisabled();
  open();
  await expect(news(page)).toContainText('Sent to 18 members in the app.');
  await expect(news(page)).toContainText('Now WhatsApp the others.');
  await expect(row(page, 'app')).toHaveText(/Sent just now.*18/);
  await expect(mainButton(page)).toHaveCount(0);
  await expect(part(page, 'notice-whatsapp')).toHaveText('WhatsApp the other 4, one by one');
  await see(part(page, 'notice-done'));
  await shot(page, 'list-sent');
});

test('WhatsApp starts with the others', async ({ page }) => {
  await gymOf(page, TWENTY_FOUR);
  await openList(page, 24);
  await sendAll(page, 'Send to 18 in the app');
  await part(page, 'notice-whatsapp').click();
  nobodyMissed(await walkQueue(page, TWENTY_FOUR), TWENTY_FOUR.slice(20));
});

test('the send leaves out today\'s automatic reminder', async ({ page }) => {
  const { st } = await gymOf(page, TWENTY_FOUR);
  await openList(page, 24);
  await sendAll(page, 'Send to 18 in the app');
  await expect(news(page)).toContainText('Sent to 18 members in the app.');
  expect(st.calls).toHaveLength(1);
  expect([...st.calls[0].p_people].sort()).toEqual(TWENTY_FOUR.slice(0, 18).map((p) => p.id).sort());
});

test('only automatic reminders are left', async ({ page }) => {
  const { st } = await gymOf(page, duesList({ auto: 3 }));
  await openList(page, 3);
  await see(box(page).getByText('Nobody on this list needs this message now.'));
  await expect(people(page, 'none').filter({ hasText: 'Automatic reminder today, if it is on' })).toHaveCount(3);
  await see(part(page, 'notice-done'));
  await expect(mainButton(page)).toHaveCount(0);
  await expect(part(page, 'notice-whatsapp')).toHaveCount(0);
  await shot(page, 'list-only-automatic');
  await part(page, 'notice-done').click();
  await expect(box(page)).toBeHidden();
  expect(st.calls).toHaveLength(0);
});

test('WhatsApp to members the app reaches', async ({ page }) => {
  const list = duesList({ app: 18, auto: 2 });
  await gymOf(page, list);
  await openList(page, 20);
  await row(page, 'app').click();
  await expect(part(page, 'notice-row-whatsapp-app')).toHaveText('WhatsApp these 18 instead');
  await part(page, 'notice-row-whatsapp-app').click();
  nobodyMissed(await walkQueue(page, list), list.slice(0, 18));
  // After the send the button is there for a second message, and the members with the automatic reminder have one too.
  await openList(page, 20);
  await sendAll(page, 'Send to 18 in the app');
  await expect(news(page)).toContainText('Sent to 18 members in the app.');
  await row(page, 'app').click();
  await expect(part(page, 'notice-row-whatsapp-app')).toHaveText('Send to these 18 on WhatsApp');
  await row(page, 'none').click();
  await expect(part(page, 'notice-row-whatsapp-none')).toHaveText('Send to these 2 on WhatsApp');
  await part(page, 'notice-row-whatsapp-none').click();
  nobodyMissed(await walkQueue(page, list), list.slice(18));
});

test('a second desk an hour later', async ({ page }) => {
  const list = duesList({ app: 18, others: 4 });
  const { server } = await gymOf(page, list);
  meenaSends(server, meena(server).key, 'fees', list.slice(0, 18).map((p) => p.id));
  await clockTo(page, '2026-10-17T11:00:00+05:30');
  await openList(page, 22);
  await expect(news(page)).toHaveText('18 members already got it in the app today.');
  await expect(row(page, 'app')).toHaveText(/Sent today.*18/);
  await expect(mainButton(page)).toHaveCount(0);
  await expect(part(page, 'notice-whatsapp')).toHaveText('WhatsApp the other 4, one by one');
  await shot(page, 'list-second-desk');
  await part(page, 'notice-whatsapp').click();
  nobodyMissed(await walkQueue(page, list), list.slice(18));
});

test('more than 1,000 members', async ({ page }) => {
  const list = duesList({ app: 1_200 });
  const { st } = await gymOf(page, list);
  await openList(page, 1200);
  await expect(mainButton(page)).toHaveText('Send to the first 1,000 in the app');
  const fifth = st.looks[0].p_people[4];
  st.reach[fifth] = 'no_popup'; // the fifth of the list on the page: one of them switches pop-ups off before the tap: the page says it beside the next part too
  await mainButton(page).click();
  await expect(news(page)).toContainText('Sent to 999 members in the app.', { timeout: 20_000 });
  await expect(part(page, 'notice-not-sent')).toHaveText(`${list.find((m) => m.id === fifth).name} did not get it. See the reason below.`);
  await shot(page, 'list-first-1000');
  await sendAll(page, 'Send to 200 in the app');
  await expect(mainButton(page)).toHaveCount(0);
  expect(st.sends.map((s) => s.people.length)).toEqual([999, 200]);
  expect(st.calls[0].p_people).toHaveLength(1_000);
  expect(new Set(st.sends.flatMap((s) => s.people)).size).toBe(1_199); // nobody twice
});

test('nobody needs it', async ({ page }) => {
  const [told, auto, later] = duesList({ app: 1, auto: 2 });
  const { server, st } = await gymOf(page, [told, auto, { ...later, dueOn: day(10) }]);
  meenaSends(server, meena(server).key, 'fees', [told.id]);
  await openList(page, 3);
  await see(box(page).getByText('Nobody on this list needs this message now.'));
  await see(box(page).getByText('See the reasons below.'));
  await expect(people(page, 'none').filter({ hasText: auto.name })).toContainText('Automatic reminder today, if it is on');
  await expect(people(page, 'none').filter({ hasText: later.name })).toContainText('Pays by 27 Oct');
  await expect(row(page, 'app')).toHaveText(/Sent today.*1/);
  await expect(mainButton(page)).toHaveCount(0);
  await shot(page, 'list-nobody-needs-it');
  expect(st.calls).toHaveLength(1); // Meena's own
});

test('the member paid', async ({ page }) => {
  const { server, st } = await gymOf(page, duesList({ app: 3 }));
  // Another desk takes the whole fee of the first one, and this panel did not read it yet: the server knows better.
  const [first] = server.rows('payment').filter((p) => p.memberId === 'p1');
  server.version += 1;
  server.records.set('payment:other-desk', { k: 'payment', id: 'other-desk', d: { ...first, id: 'other-desk', amountP: 50_000, receiptNo: '2026-27/9001' }, x: false, ver: server.version });
  await openList(page, 3);
  await expect(mainButton(page)).toHaveText('Send to 2 in the app');
  await row(page, 'none').click();
  await expect(people(page, 'none')).toHaveText(/Geeta Rawat.*No fee is due/);
  await expect(part(page, 'notice-row-whatsapp-none')).toHaveCount(0); // and no WhatsApp for somebody who owes nothing
  await shot(page, 'list-no-fee-is-due');
  await mainButton(page).click();
  await expect(news(page)).toContainText('Sent to 2 members in the app.');
  expect(st.sends[0].people).toEqual(expect.not.arrayContaining(['p1']));
});

test('nobody has the app', async ({ page }) => {
  const list = duesList({ others: 3 });
  await gymOf(page, list);
  await openList(page, 3);
  await see(box(page).getByText('Nobody on this list gets messages in the app, so they all go on WhatsApp.'));
  await expect(mainButton(page)).toHaveCount(0);
  await expect(part(page, 'notice-whatsapp')).toHaveText('WhatsApp all 3, one by one');
  await shot(page, 'list-nobody-has-the-app');
  await part(page, 'notice-whatsapp').click();
  nobodyMissed(await walkQueue(page, list), list);
});

test('the page stood open over midnight', async ({ page }) => {
  const { st } = await gymOf(page, [{ id: 'e1', name: 'Geeta Rawat', ends: 0 }, { id: 'e2', name: 'Yash Thakur', ends: 3 }], { reminders: {} });
  await openList(page, 2, /^Expiring/);
  await expect(mainButton(page)).toHaveText('Send to 2 in the app');
  st.today = day(1);
  await mainButton(page).click();
  await expect(news(page)).toContainText('Sent to 1 member in the app.');
  await expect(box(page)).toContainText('Geeta Rawat did not get it. See the reason below.');
  await row(page, 'none').click();
  await expect(people(page, 'none')).toHaveText(/Geeta Rawat.*This message does not fit today/);
  await shot(page, 'list-over-midnight');
  expect(st.sends.map((s) => s.people)).toEqual([['e2']]);
});

test('a birthday list of yesterday', async ({ page }) => {
  const { st } = await gymOf(page, [{ id: 'b1', name: 'Rahul Nanda', birthday: true }], { reminders: {}, path: '/members/f/birthday' });
  await main(page).getByRole('button', { name: 'Message all 1', exact: true }).click();
  await expect(mainButton(page)).toHaveText('Send to 1 member in the app');
  const looks = st.looks.length;
  st.today = day(1);
  await mainButton(page).click();
  // Nobody was left, so the page asks again and says why.
  await expect(people(page, 'none')).toHaveText(/Rahul Nanda.*This message does not fit today/);
  await expect(mainButton(page)).toHaveCount(0);
  expect(st.calls).toHaveLength(1);
  expect(st.looks.length).toBeGreaterThan(looks);
  expect(st.sends).toEqual([]);
  await shot(page, 'list-birthday-of-yesterday');
});

test('birthdays and expired members', async ({ page }) => {
  await gymOf(page, [{ id: 'x1', name: 'Geeta Rawat', ends: -3 }, { id: 'x2', name: 'Yash Thakur', ends: -5 }, { id: 'b1', name: 'Rahul Nanda', birthday: true }], { reminders: {} });
  await openList(page, 2, /^Expired/);
  await expect(box(page)).toContainText('Plan ended · 2 members');
  await expect(part(page, 'notice-bubble')).toContainText(/your plan ended on 1[24] Oct/);
  await expect(mainButton(page)).toHaveText('Send to 2 in the app');
  await shot(page, 'list-expired');
  await show(page, { ...PHONE, path: '/members/f/birthday' });
  await main(page).getByRole('button', { name: 'Message all 1', exact: true }).click();
  await expect(box(page)).toContainText('Birthday wish · 1 member');
  await expect(part(page, 'notice-popup')).toContainText('Happy birthday!');
  await expect(mainButton(page)).toHaveText('Send to 1 member in the app');
});

test('something changed between the look and the send', async ({ page }) => {
  const { st } = await gymOf(page, duesList({ app: 6, others: 2 }));
  await openList(page, 8);
  await expect(mainButton(page)).toHaveText('Send to 6 in the app');
  st.reach.p1 = 'no_popup';
  await mainButton(page).click();
  await expect(news(page)).toContainText('Sent to 5 members in the app.');
  await expect(box(page)).toContainText('Geeta Rawat did not get it. See the reason below.');
  await expect(part(page, 'notice-whatsapp')).toHaveText('WhatsApp the other 3, one by one');
  await row(page, 'whatsapp').click();
  await expect(people(page, 'whatsapp').filter({ hasText: 'Geeta Rawat' })).toContainText('Notifications are off, or it is an iPhone');
  await shot(page, 'list-one-did-not-get-it');
});

test('an automatic fee reminder', async ({ page }) => {
  const list = duesList({ app: 1, auto: 1 });
  const { st } = await gymOf(page, list);
  await openList(page, 2);
  await expect(mainButton(page)).toHaveText('Send to 1 member in the app');
  await row(page, 'none').click();
  await expect(people(page, 'none')).toHaveText(new RegExp(`${list[1].name}.*Automatic reminder today, if it is on`));
  await mainButton(page).click();
  await expect(news(page)).toContainText('Sent to 1 member in the app.');
  expect(st.sends[0].people).toEqual(['p1']);
});

test('the reminder settings were not read', async ({ page }) => {
  const { server } = await noticeGym(page, duesList({ app: 3, others: 1 }));
  const rest = server.answer;
  let broken = true;
  server.answer = (fn, args) => {
    if (fn === 'owner_auto_reminders' && broken) throw new Error('the server is busy');
    return rest(fn, args);
  };
  await show(page, { ...PHONE, path: '/members' });
  await openList(page, 4);
  await expect(part(page, 'notice-no-settings')).toHaveText('We could not read today’s automatic reminders, so some members may get this two times.');
  await expect(mainButton(page)).toHaveCount(0);
  await expect(part(page, 'notice-whatsapp')).toHaveText('WhatsApp all 4, one by one');
  await shot(page, 'list-no-reminder-settings');
  broken = false;
  await part(page, 'notice-again').click();
  await expect(mainButton(page)).toHaveText('Send to 3 in the app');
});

test('the reminder settings were not read, and a member paid', async ({ page }) => {
  const { server } = await noticeGym(page, duesList({ app: 3 }));
  const rest = server.answer;
  server.answer = (fn, args) => {
    if (fn === 'owner_auto_reminders') throw new Error('the server is busy');
    const a = rest(fn, args);
    if (fn === 'desk_notice_look') a.people = a.people.map((p) => (p.id === 'p2' ? { id: 'p2', state: 'paid', body: null, payBy: null, got: null } : p)); // another desk took the fee a moment ago
    return a;
  };
  await show(page, { ...PHONE, path: '/members' });
  await openList(page, 3);
  await expect(part(page, 'notice-left-out-paid')).toHaveText('1 member is left out. Reason: No fee is due.');
  await expect(part(page, 'notice-whatsapp')).toHaveText('WhatsApp these 2, one by one');
  await shot(page, 'list-no-settings-one-paid');
});

test('gym pop-ups off, reminders on', async ({ page }) => {
  await gymOf(page, [{ id: 'p1', name: 'Geeta Rawat', due: 500, dueOn: day(-3), reach: 'no_popup' }]);
  await openList(page, 1);
  await expect(row(page, 'whatsapp')).toHaveText(/WhatsApp.*1/);
  await part(page, 'notice-whatsapp').click();
  const queue = page.getByRole('dialog', { name: 'Fees reminder · one by one' });
  await see(queue.getByText('Their MettleUp app sends them this too, if its notifications are on.', { exact: true }));
  await see(queue.getByTestId('queue-send')); // the line stands there before the tap
  await shot(page, 'queue-app-sends-too');
});

test('money that is not due yet', async ({ page }) => {
  const { server } = await noticeGym(page, [{ id: 'p1', name: 'Geeta Rawat', due: 1500, ends: 20 }], { reminders: {} });
  const { id: _, ...now } = server.rows('membership').find((m) => m.memberId === 'p1');
  put(server, 'membership', 'ms-p1-next', { ...now, priceP: 300_000, listPriceP: 300_000, startsOn: day(21), endsOn: day(50), dueOn: day(21) });
  await show(page, { ...PHONE, path: '/members' });
  await chip(page, /^Has dues/).click();
  await see(main(page).getByText(/₹1,500/).first()); // the number of the list
  await expect(main(page)).not.toContainText('₹4,500');
  await main(page).getByTestId('message-list-all').click();
  await expect(part(page, 'notice-bubble')).toContainText('₹1,500 of your fees is due');
});

test('a gym on hold', async ({ page }) => {
  const { server, st } = await gymOf(page, duesList({ app: 2 }));
  await openList(page, 2);
  const rest = server.answer;
  server.answer = (fn, args) => {
    if (fn === 'desk_notice_send') throw new Refusal('SUSPENDED');
    return rest(fn, args);
  };
  await sendAll(page, 'Send to 2 in the app');
  await expect(news(page)).toContainText('MettleUp has paused this gym, so nothing can be changed or saved.');
  expect(st.sends).toEqual([]);
  await shot(page, 'list-gym-on-hold');
});

test('told an hour ago by somebody else', async ({ page }) => {
  const list = duesList({ app: 3 });
  const { server, st } = await gymOf(page, list);
  meenaSends(server, meena(server).key, 'fees', ['p1']);
  await clockTo(page, '2026-10-17T11:00:00+05:30');
  await openList(page, 3);
  await expect(mainButton(page)).toHaveText('Send to 2 in the app');
  await row(page, 'none').click();
  await expect(people(page, 'none')).toHaveText(new RegExp(`${list[0].name}.*Told in the app today`));
  await mainButton(page).click();
  await expect(news(page)).toContainText('Sent to 2 members in the app.');
  expect([...st.calls[1].p_people].sort()).toEqual(['p2', 'p3']);
});

test('a double tap', async ({ page }) => {
  const { st } = await gymOf(page, duesList({ app: 3 }));
  await openList(page, 3);
  await expect(mainButton(page)).toHaveText('Send to 3 in the app');
  await mainButton(page).dblclick();
  await expect(news(page)).toContainText('Sent to 3 members in the app.');
  expect(st.sends).toHaveLength(1);
  expect(new Set(st.calls.map((c) => c.p_once)).size).toBe(1);
});

test('the answer is lost', async ({ page }) => {
  const { server, st } = await gymOf(page, duesList({ app: 3, others: 1 }));
  await page.route(/\/rpc\/desk_notice_send/, async (route) => {
    server.answer('desk_notice_send', route.request().postDataJSON()); // it arrives, and the answer gets lost
    await route.abort();
  });
  await openList(page, 4);
  await sendAll(page, 'Send to 3 in the app');
  await expect(news(page)).toContainText('We could not confirm that it was sent.');
  await expect(news(page)).toContainText('Tap “Try again”. Nobody gets it twice.');
  await shot(page, 'list-no-answer');
  await page.unroute(/\/rpc\/desk_notice_send/);
  await part(page, 'notice-again').click();
  await expect(news(page)).toContainText('Sent to 3 members in the app.');
  expect(st.calls).toHaveLength(2);
  expect(st.calls[1].p_once).toBe(st.calls[0].p_once);
  expect(st.sends).toHaveLength(1);
});

test('a payment waits on this device', async ({ page }) => {
  const list = duesList({ app: 4 });
  const { server, st } = await gymOf(page, list);
  await paymentWaits(page, server, 'p1');
  await openList(page, 4);
  await expect(mainButton(page)).toHaveText('Send to 3 in the app');
  await row(page, 'none').click();
  await expect(people(page, 'none')).toHaveText(new RegExp(`${list[0].name}.*Payment not saved yet`));
  await expect(part(page, 'notice-row-whatsapp-none')).toHaveCount(0);
  await shot(page, 'list-payment-waits');
  await mainButton(page).click();
  await expect(news(page)).toContainText('Sent to 3 members in the app.');
  expect(st.sends[0].people).not.toContain('p1');
});

// ------------------------------------------------------------------------------------------------ warnings

const FIVE = { p1: 2, p2: 3, p3: 2, p4: 2, p5: 7, p6: 1 };

test('the warning', async ({ page }) => {
  await gymOf(page, duesList({ app: 18, others: 2, got: FIVE }));
  await openList(page, 20);
  await expect(part(page, 'notice-warning')).toContainText('5 of these members already got 2 or more messages from your gym today.');
  await expect(part(page, 'notice-warning')).toContainText('Members who get many messages start to ignore them.');
  await expect(mainButton(page)).toHaveText('Send to 18 in the app');
  await expect(mainButton(page)).toBeEnabled();
  await expectFitsPhone(page, 'with the warning');
  await shot(page, 'list-warning');
});

test('one message is no reason to warn', async ({ page }) => {
  await gymOf(page, duesList({ app: 3, got: { p1: 1, p2: 1, p3: 1 } }));
  await openList(page, 3);
  await expect(mainButton(page)).toHaveText('Send to 3 in the app');
  await expect(part(page, 'notice-warning')).toHaveCount(0);
});

test('the warning never stops a send', async ({ page }) => {
  const { st } = await gymOf(page, duesList({ app: 18, got: FIVE }));
  await openList(page, 18);
  await see(part(page, 'notice-warning'));
  await sendAll(page, 'Send to 18 in the app');
  await expect(news(page)).toContainText('Sent to 18 members in the app.');
  await expect(part(page, 'notice-warning')).toHaveCount(0);
  expect(st.sends.map((s) => s.people.length)).toEqual([18]);
});

test('the warning on the page of one member', async ({ page }) => {
  const list = duesList({ app: 1, got: { p1: 2 } });
  const { st } = await gymOf(page, list);
  await openOne(page, 'p1');
  await expect(part(page, 'notice-warning')).toContainText(`${list[0].name} already got 2 or more messages from your gym today.`);
  await shot(page, 'one-warning');
  await part(page, 'notice-send-one').click();
  await expect(news(page)).toContainText('Sent to Geeta in the app.');
  expect(st.sends).toHaveLength(1);
});

test('the safety stop', async ({ page }) => {
  const list = duesList({ app: 3, others: 2, got: { p1: 4 } });
  const { st } = await gymOf(page, list);
  // The page was open before: the server refuses the send, and the page says why.
  await openList(page, 5);
  await expect(mainButton(page)).toHaveText('Send to 3 in the app');
  st.before = 300;
  await mainButton(page).click();
  await expect(news(page)).toContainText('Your gym already sent 300 messages in the app today. That is the most for one day.');
  await expect(news(page)).toContainText('Send it on WhatsApp now. 3 of these members can get it in the app tomorrow.');
  await expect(mainButton(page)).toHaveCount(0);
  await expect(part(page, 'notice-warning')).toHaveCount(0);
  await expect(part(page, 'notice-whatsapp')).toHaveText('WhatsApp all 5, one by one');
  await shot(page, 'list-safety-stop');
  await part(page, 'notice-whatsapp').click();
  nobodyMissed(await walkQueue(page, list), list);
  // A page that opens now says it at once, for a list and for one member.
  await openList(page, 5);
  await expect(news(page)).toContainText('Your gym already sent 300 messages in the app today.');
  await expect(mainButton(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(box(page)).toBeHidden();
  await openOne(page, 'p2');
  await expect(part(page, 'notice-reason')).toHaveText('Your gym already sent 300 messages in the app today. That is the most for one day. Send this one on WhatsApp.');
  await expect(tabs(page)).toHaveCount(0);
  await see(part(page, 'notice-whatsapp-one'));
  await shot(page, 'one-safety-stop');
  expect(st.sends).toHaveLength(0);
});

// ------------------------------------------------------------------------------------------------ one member

test('a member with the app', async ({ page }) => {
  const { st } = await gymOf(page, duesList({ app: 1 }));
  await openOne(page, 'p1');
  await expect(box(page)).toHaveAccessibleName('Message Geeta Rawat');
  await expect(tabs(page).getByRole('button')).toHaveText(['MettleUp app', 'WhatsApp']);
  await expect(part(page, 'notice-send-one')).toHaveText('Send in the app');
  await expect(words(page)).toHaveValue(/^Hi Geeta, ₹500 of your fees is due\./);
  await expect(part(page, 'notice-popup')).not.toContainText('₹');
  await expectFitsPhone(page, 'on the page of one member');
  await shot(page, 'one-ready');
  await part(page, 'notice-send-one').click();
  await expect(news(page)).toContainText('Sent to Geeta in the app.');
  await shot(page, 'one-sent');
  expect(st.calls[0].p_text).toBeNull(); // the server's own words
  await part(page, 'notice-done').click();
  await openOne(page, 'p1');
  await expect(part(page, 'notice-reason')).toHaveText('Geeta Rawat already got this message in the app today.');
});

test('a member without the app', async ({ page }) => {
  await gymOf(page, duesList({ others: 1 }));
  await openOne(page, 'p1');
  await expect(part(page, 'notice-reason')).toHaveText('Geeta Rawat does not get messages in the app. Reason: No MettleUp app.');
  await expect(tabs(page)).toHaveCount(0);
  await expect(part(page, 'notice-send-one')).toHaveCount(0);
  await expect(part(page, 'notice-whatsapp-one')).toHaveAttribute('href', /wa\.me\/919829/);
  await shot(page, 'one-without-the-app');
});

test('a changed text', async ({ page }) => {
  const { st } = await gymOf(page, duesList({ app: 1 }));
  await openOne(page, 'p1');
  await expect(words(page)).toHaveValue(/^Hi Geeta/);
  await words(page).fill('Hi Geeta, please pay ₹500 on Monday when you come.');
  await part(page, 'notice-send-one').click();
  await expect(news(page)).toContainText('Sent to Geeta in the app.');
  expect(st.sends[0]).toMatchObject({ people: ['p1'], words: 'Hi Geeta, please pay ₹500 on Monday when you come.', title: 'Your gym fee is due' });
});

test('a member who may not need it', async ({ page }) => {
  await gymOf(page, duesList({ auto: 1 }));
  await openOne(page, 'p1');
  await expect(part(page, 'notice-not-needed')).toContainText('Geeta Rawat may not need this message. Reason: Automatic reminder today, if it is on.');
  await expect(part(page, 'app-sends-too')).toHaveCount(0); // said one time
  await expect(part(page, 'notice-not-needed')).toContainText('You can still send it on WhatsApp.');
  await expect(part(page, 'notice-send-one')).toHaveCount(0);
  await shot(page, 'one-may-not-need-it');
  await part(page, 'notice-whatsapp-one').click();
  await expect(part(page, 'messaged-mark')).toContainText('opened WhatsApp with “Fees reminder”');
});

test('words that are too long for the app', async ({ page }) => {
  const { st } = await gymOf(page, duesList({ app: 1 }));
  await openOne(page, 'p1');
  await expect(words(page)).toHaveValue(/^Hi Geeta/);
  await words(page).fill('a'.repeat(412));
  await see(box(page).getByText('This is too long for the app. Take out 12 letters, or send it on WhatsApp.'));
  await expect(part(page, 'notice-send-one')).toBeDisabled();
  await shot(page, 'one-too-long');
  await words(page).fill('a'.repeat(400));
  await part(page, 'notice-send-one').click();
  await expect(news(page)).toContainText('Sent to Geeta in the app.');
  expect(st.sends[0].words).toHaveLength(400);
});

test('the server is slow', async ({ page }) => {
  await gymOf(page, duesList({ app: 1 }));
  const open = await shut(page, 'desk_notice_look');
  await openOne(page, 'p1');
  await see(part(page, 'notice-loading'));
  // After 2 seconds the WhatsApp message is there and can go.
  await expect(part(page, 'notice-whatsapp-one')).toHaveAttribute('href', /wa\.me/);
  await expect(words(page)).toHaveValue(/Geeta/);
  await expect(tabs(page)).toHaveCount(0);
  await expect(part(page, 'notice-reason')).toHaveText('Looking for Geeta Rawat in the app…');
  await shot(page, 'one-slow-server');
  open();
  await expect(part(page, 'notice-reason')).toHaveCount(0);
  await see(tabs(page));
  await see(part(page, 'notice-whatsapp-one')); // the page stays on WhatsApp
  await expect(part(page, 'notice-send-one')).toHaveCount(0);
  await tabs(page).getByRole('button', { name: 'MettleUp app' }).click();
  await see(part(page, 'notice-send-one'));
});

test('another kind of message', async ({ page }) => {
  await gymOf(page, [{ id: 'p1', name: 'Geeta Rawat', due: 500, ends: 5 }], { reminders: {} });
  const open = await shut(page, 'desk_notice_look', (a) => a.p_kind === 'ending');
  await openOne(page, 'p1');
  await expect(words(page)).toHaveValue(/of your fees is due/);
  await box(page).getByRole('button', { name: 'Plan ending', exact: true }).click();
  await expect(part(page, 'notice-send-one')).toBeDisabled();
  await expect(words(page)).toHaveCount(0); // a grey box, with no words of the message before
  await expect(part(page, 'notice-bubble')).toContainText('Getting the message…');
  await shot(page, 'one-another-kind');
  open();
  await expect(words(page)).toHaveValue(/^Hi Geeta, your plan ends on 22 Oct\./);
  await expect(part(page, 'notice-popup')).toContainText('Time to renew your gym plan');
});

test('no mobile number', async ({ page }) => {
  const { server } = await noticeGym(page, duesList({ others: 1 }));
  put(server, 'member', 'p1', { ...server.records.get('member:p1').d, phone: '+9198290' });
  await show(page, { ...PHONE, path: '/members' });
  await openOne(page, 'p1');
  await see(box(page).getByText('This mobile number is not complete, so WhatsApp can’t open it. Tap Edit on their page to fix it.'));
  await expect(part(page, 'notice-whatsapp-one')).toBeDisabled();
  await expect(part(page, 'notice-send-one')).toHaveCount(0);
  await shot(page, 'one-no-number');
});

// ------------------------------------------------------------------------------------------------ who was told

test('the other person at the desk', async ({ page }) => {
  const list = duesList({ app: 3, others: 1 });
  const { server } = await gymOf(page, list);
  const lines = () => main(page).getByTestId('messaged-mark');
  await chip(page, /^Has dues/).click();
  await see(main(page).getByRole('button', { name: 'Message all 4', exact: true }));
  await expect(lines()).toHaveCount(0);
  meenaSends(server, meena(server).key, 'fees', ['p1', 'p2', 'p3']);
  await wait(page, 5 * 60_000 + 1_000); // the page stays open: its own look every 5 minutes
  await expect(lines()).toHaveCount(3, { timeout: 15_000 });
  await expect(lines().first()).toHaveText('Meena Joshi told them in the app: “Fees reminder” (today, 10:00 am)');
  await shot(page, 'list-told-by-meena');
  await show(page, { ...PHONE, path: '/members' }); // and at once when the page opens
  await chip(page, /^Has dues/).click();
  await expect(lines()).toHaveCount(3);
});

/** Messages & offers, a personal message of this kind. */
async function personal(page, name) {
  await show(page, { ...PHONE, path: '/messages' });
  await page.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Personal' }).click();
  await page.getByRole('button', { name, exact: true }).click();
}

test('Messages & offers goes on where it stopped', async ({ page }) => {
  const list = duesList({ app: 18, others: 6 }).map((p) => ({ ...p, due: 0, ends: 5 }));
  await gymOf(page, list, { reminders: {} });
  await personal(page, 'Plan ending');
  await see(main(page).getByText('Goes to the app first. WhatsApp is there for the members the app does not reach.'));
  await expect(page.getByTestId('message-all')).toHaveText('Message all 24');
  await shot(page, 'messages-personal');
  await page.getByTestId('message-all').click();
  await sendAll(page, 'Send to 18 in the app');
  await part(page, 'notice-done').click();
  await see(main(page).getByText('18 of 24 done for this message, in the app or on WhatsApp.'));
  await expect(page.getByTestId('message-one-by-one')).toHaveText('WhatsApp one by one (24)');
  await page.getByTestId('message-one-by-one').click();
  const queue = sheet(page, 'WhatsApp one by one');
  await see(queue);
  const text = await queue.innerText();
  expect(list.slice(18).filter((p) => text.includes(p.name))).toHaveLength(1);
  expect(list.slice(0, 18).filter((p) => text.includes(p.name))).toHaveLength(0);
  await shot(page, 'messages-goes-on');
});

test('both ways', async ({ page }) => {
  const { server } = await gymOf(page, duesList({ app: 1 }));
  keepMarks(server);
  meenaSends(server, meena(server).key, 'fees', ['p1']);
  await show(page, { ...PHONE, path: '/members' });
  const line = main(page).getByTestId('messaged-mark');
  await chip(page, /^Has dues/).click();
  await expect(line).toHaveText(/^Meena Joshi told them in the app: “Fees reminder”/);
  await openOne(page, 'p1');
  await part(page, 'notice-whatsapp-one').click();
  await page.keyboard.press('Escape');
  await show(page, { ...PHONE, path: '/members' });
  await chip(page, /^Has dues/).click();
  await expect(line).toHaveText(/^Ramesh Sharma opened WhatsApp with “Fees reminder”/);
});

test('the owner\'s list', async ({ page }) => {
  const { server, st } = await gymOf(page, duesList({ app: 3 }));
  meenaSends(server, meena(server).key, 'fees', ['p1', 'p2', 'p3']);
  await show(page, { ...PHONE, path: '/messages' });
  const line = page.getByTestId('sent-notice');
  await expect(line).toHaveCount(1, { timeout: 15_000 });
  await see(line);
  await expect(line).toContainText('Fees reminder · each member got their own message');
  await expect(line).toContainText('Sent by Meena Joshi');
  await see(main(page).getByText(/Seen by 0 of 3/));
  await shot(page, 'owner-sent-list');
  page.once('dialog', (d) => d.accept()); // the browser's own question
  await main(page).getByRole('button', { name: 'Take back Your gym fee is due' }).click();
  await expect.poll(() => st.sends[0].row.withdrawn).toBe(true);
});

// ------------------------------------------------------------------------------------------------ who may send, and no answer

test('a trainer', async ({ page, browser }) => {
  const { server, st } = await gymOf(page, duesList({ app: 3 }));
  st.trainers.add(meena(server).staffId);
  const hers = await secondPhone(browser, server);
  await signIn(hers, MEENA.phone);
  await noWhatsApp(hers);
  await show(hers, { ...PHONE, path: '/members' });
  await openOne(hers, 'p1');
  await see(part(hers, 'notice-whatsapp-one'));
  await expect(part(hers, 'notice-send-one')).toHaveCount(0);
  await expect(part(hers, 'notice-reason')).toHaveCount(0); // no "We could not see who has the app."
  await expect(part(hers, 'notice-again')).toHaveCount(0);
  await expect(tabs(hers)).toHaveCount(0);
  await shot(hers, 'trainer-one-member');
  expect(st.sends).toHaveLength(0);
});

test('no internet', async ({ page }) => {
  const { server } = await gymOf(page, duesList({ app: 3 }));
  await chip(page, /^Has dues/).click();
  const all = main(page).getByRole('button', { name: /^Message all 3/ });
  await see(all);
  server.disconnect();
  await wait(page, 16_000);
  await expect(all).toBeDisabled({ timeout: 15_000 });
  await see(main(page).getByText('Needs internet').first());
  await shot(page, 'no-internet-list');
  await page.evaluate(() => { window.location.hash = '/members/p1'; });
  await expect(main(page).getByTestId('member-message')).toBeDisabled({ timeout: 15_000 });
  await expect(main(page).getByTestId('member-message')).toContainText('Needs internet');
});

test('the look failed', async ({ page }) => {
  const { st } = await gymOf(page, duesList({ app: 3, others: 1 }));
  await page.route(/\/rpc\/desk_notice_look/, (route) => route.abort());
  await openList(page, 4);
  await expect(news(page)).toContainText('We could not see who has the app.');
  await expect(news(page)).toContainText('Try again, or send it on WhatsApp.');
  await expect(part(page, 'notice-whatsapp')).toHaveText('WhatsApp all 4, one by one');
  await expect(mainButton(page)).toHaveCount(0);
  expect(st.looks).toHaveLength(0);
  await page.unroute(/\/rpc\/desk_notice_look/);
  await part(page, 'notice-again').click();
  await expect(mainButton(page)).toHaveText('Send to 3 in the app');
  expect(st.looks).toHaveLength(1);
});

test('WhatsApp after a failed look leaves out today\'s automatic reminder', async ({ page }) => {
  const list = duesList({ app: 6, auto: 2, others: 3 });
  await gymOf(page, list);
  await page.route(/\/rpc\/desk_notice_look/, (route) => route.abort());
  await openList(page, 11);
  await expect(part(page, 'notice-left-out-auto')).toHaveText('2 members are left out. Reason: Automatic reminder today, if it is on.');
  await expect(part(page, 'notice-whatsapp')).toHaveText('WhatsApp these 9, one by one');
  await shot(page, 'list-look-failed');
  await part(page, 'notice-whatsapp').click();
  nobodyMissed(await walkQueue(page, list), [...list.slice(0, 6), ...list.slice(8)]);
});

test('the small demo on this device', async ({ page }) => {
  const server = await openApp(page);
  const st = installNotices(server);
  await startDemo(page);
  await show(page, { ...PHONE, path: '/members' });
  await chip(page, /^Has dues/).click();
  // No online sign-in: nobody can be asked who has the app, so it is the WhatsApp list of before.
  await main(page).getByRole('button', { name: /^WhatsApp all \d+, one by one$/ }).click();
  await see(page.getByRole('dialog', { name: /one by one$/ }).getByText(/^1 of \d+$/));
  await expect(page.getByText('We could not see who has the app.')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(box(page)).toBeHidden();
  await main(page).locator('a[href^="#/members/"]').first().click();
  await main(page).getByTestId('member-message').click();
  await see(part(page, 'notice-whatsapp-one'));
  await expect(part(page, 'notice-send-one')).toHaveCount(0);
  await expect(part(page, 'notice-reason')).toHaveCount(0);
  expect([...st.looks, ...st.calls]).toHaveLength(0);
});

test('the demo gym', async ({ page }) => {
  const server = await openApp(page);
  const st = installNotices(server);
  await page.goto('./demo'); // the sales demo: its own gym server lives in the page (crm/demo/demoServer.ts)
  await see(page.getByRole('heading', { name: 'Today', exact: true }), { timeout: 15_000 });
  await show(page, { ...PHONE, path: '/members' });
  await chip(page, /^Has dues/).click();
  await main(page).getByRole('button', { name: /^Message all \d+$/ }).click();
  await expect(mainButton(page)).toHaveText(/^Send to (\d+ in the app|1 member in the app)$/);
  await shot(page, 'demo-ready');
  await mainButton(page).click();
  await expect(news(page)).toContainText(/Sent to (\d+ members|1 member) in the app\./);
  await shot(page, 'demo-sent');
  expect([...st.looks, ...st.calls]).toHaveLength(0); // nothing left the browser
});

// ------------------------------------------------------------------------------------------------ still works

test('still works: WhatsApp one by one', async ({ page }) => {
  const { server } = await gymOf(page, duesList({ others: 3 }));
  const marks = keepMarks(server);
  await openList(page, 3);
  await part(page, 'notice-whatsapp').click();
  const queue = page.getByRole('dialog', { name: 'Fees reminder · one by one' });
  await see(queue.getByText('1 of 3', { exact: true }));
  await expect(queue.getByTestId('queue-back')).toBeDisabled();
  await expect(queue.getByTestId('queue-send')).toHaveAttribute('href', /wa\.me\/919829/);
  await shot(page, 'queue-first');
  await queue.getByTestId('queue-send').click();
  await expect(queue.getByTestId('queue-next')).toHaveText(/^Next: /);
  await expect(queue.getByTestId('queue-again')).toHaveText('Open WhatsApp again');
  await expect.poll(() => marks.length).toBe(1);
  await queue.getByTestId('queue-next').click();
  await see(queue.getByText('2 of 3', { exact: true }));
  await queue.getByTestId('queue-back').click();
  await see(queue.getByTestId('queue-again'));
  await queue.getByTestId('queue-next').click();
  await queue.getByTestId('queue-skip').click();
  await see(queue.getByText('3 of 3', { exact: true }));
  await queue.getByTestId('queue-skip').click(); // the last one: "Done"
  await expect(queue).toBeHidden();
  expect(marks).toHaveLength(1);
  expect(marks[0]).toMatchObject({ kind: 'fees', byName: 'Ramesh Sharma' });
});

test('the one-by-one page says what the panel knows', async ({ page }) => {
  await gymOf(page, duesList({ others: 2 }));
  await openList(page, 2);
  await part(page, 'notice-whatsapp').click();
  const queue = page.getByRole('dialog', { name: 'Fees reminder · one by one' });
  await see(queue.getByText('0 opened so far', { exact: true }));
  await queue.getByTestId('queue-send').click();
  await see(queue.getByText(/WhatsApp opened/).first());
  await see(queue.getByText('1 opened so far', { exact: true }));
  await expect(queue.getByRole('progressbar')).toHaveAccessibleName('1 opened so far');
  expect(await queue.innerText()).not.toMatch(/\bsent\b/i);
  await shot(page, 'queue-whatsapp-opened');
});

test('still works: personal messages one by one in Messages & offers', async ({ page }) => {
  const list = duesList({ app: 3 }).map((p) => ({ ...p, due: 0, ends: 5 }));
  await gymOf(page, list, { reminders: {} });
  await personal(page, 'Plan ending');
  await page.getByRole('button', { name: 'WhatsApp one by one (3)' }).click();
  const queue = sheet(page, 'WhatsApp one by one');
  await see(queue.getByText(/^1 of 3/));
  await queue.getByRole('link', { name: /^Open WhatsApp for / }).click();
  await queue.getByRole('button', { name: 'Close' }).first().click();
  await expect(queue).toBeHidden();
  await see(main(page).getByText('1 of 3 done for this message, in the app or on WhatsApp.'));
  await page.getByRole('button', { name: 'WhatsApp one by one (3)' }).click();
  await see(queue.getByText(/^2 of 3/));
});

test('still works: who opened WhatsApp', async ({ page }) => {
  const { server } = await noticeGym(page, duesList({ app: 2 }));
  keepMarks(server, [
    { memberId: 'p1', kind: 'fees', at: NOW.getTime() - 47 * HOUR, byName: 'Meena Joshi' },
    { memberId: 'p2', kind: 'fees', at: NOW.getTime() - 73 * HOUR, byName: 'Meena Joshi' },
  ]);
  await show(page, { ...PHONE, path: '/members' });
  await chip(page, /^Has dues/).click();
  const line = main(page).getByTestId('messaged-mark');
  await see(line.first());
  await expect(line).toHaveText([/^Meena Joshi opened WhatsApp with “Fees reminder”/]); // 3 days back, and no longer
});

test('still works: no fee message while a payment waits', async ({ page }) => {
  const { server } = await gymOf(page, duesList({ app: 1 }), { notices: false });
  await paymentWaits(page, server, 'p1');
  await chip(page, /^Has dues/).click();
  await main(page).getByRole('button', { name: 'WhatsApp all 1, one by one', exact: true }).click();
  const queue = page.getByRole('dialog', { name: 'Fees reminder · one by one' });
  await expect(queue.getByTestId('held-open-page')).toHaveText('Open their page');
  await expect(queue.getByTestId('queue-send')).toHaveCount(0);
  await shot(page, 'queue-payment-waits');
  await queue.getByTestId('held-open-page').click();
  await see(main(page).getByTestId('member-message'));
});

// ------------------------------------------------------------------------------------------------ the other looks

test('a list and one member on a computer, in the bright look', async ({ page }) => {
  await gymOf(page, duesList({ app: 18, auto: 2, others: 4, got: FIVE }), { look: COMPUTER });
  await openList(page, 24);
  await expect(mainButton(page)).toHaveText('Send to 18 in the app');
  await shot(page, 'computer-list');
  await page.keyboard.press('Escape');
  await openOne(page, 'p7');
  await see(part(page, 'notice-send-one'));
  await shot(page, 'computer-one');
});

test('a list and one member in Hinglish', async ({ page }) => {
  await gymOf(page, duesList({ app: 3, auto: 1, others: 2, got: { p1: 2 } }), { look: { ...PHONE, lang: 'hinglish' } });
  await chip(page, /^Fees baaki/).click();
  await main(page).getByRole('button', { name: 'Sabhi 6 ko message karo', exact: true }).click();
  await expect(mainButton(page)).toHaveText('3 ko app mein bhejo');
  await expect(box(page)).toContainText('Kisko jayega');
  await expect(part(page, 'notice-warning')).toContainText('In mein se 1 member ko aaj aapke gym se 2 ya zyada messages mil chuke hain.');
  await shot(page, 'hinglish-list');
  await mainButton(page).click();
  await expect(news(page)).toContainText('3 members ko app mein bhej diya.');
  await shot(page, 'hinglish-sent');
  await part(page, 'notice-whatsapp').click();
  await see(part(page, 'queue-send'));
  await expectFitsPhone(page, 'one by one in Hinglish');
  await shot(page, 'hinglish-queue');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await openOne(page, 'p5');
  await see(part(page, 'notice-reason'));
  await expectFitsPhone(page, 'in Hinglish');
  await shot(page, 'hinglish-one');
});
