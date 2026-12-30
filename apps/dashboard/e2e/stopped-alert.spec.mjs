// F658 (openspec stopped-coming-alert): the daily alert "a member stopped coming", as the gym sees it: its line in the bell,
// the tap, "Just added" and the ready message on Visits, and the choice in Settings for the owner and the desk. The made-up
// gym is the busy one of today-calm.seed.mjs (Saturday 17 Oct 2026, 10:00). Which members count, and when the alert goes out:
// supabase/tests/0230_stopped_coming_alert.sql. Pictures: e2e/.results/uat/stopped-alert-*.png.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { DESK, NOW, NoSuchFunction, Refusal, addDeskPerson, expectFitsPhone, installAlertInbox, secondPhone, see, signIn } from './support.mjs';
import { calmGym, show } from './today-calm.seed.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 240_000 });
test.use({ serviceWorkers: 'block' });

const PHONE = { width: 360, height: 800, theme: 'dark' };
const COMPUTER = { width: 1280, height: 900, theme: 'light' };
/** The server's own words (0230). */
const LINE = '2 more members are on your “Stopped coming” list. Open it to see who, and send them a message.';

const main = (page) => page.getByRole('main');
const bell = (page) => page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications/ }));
const card = (page) => page.getByRole('dialog', { name: 'Notifications' }).locator('[data-band="today"] [data-alert-card="st1"]');
const rows = (page) => main(page).getByTestId('risk-row');
const choice = (page) => main(page).getByTestId('alerts-stopped');
const option = (page, name) => choice(page).getByRole('button', { name, exact: true });
const hash = (page) => page.evaluate(() => window.location.hash);

async function shot(page, name, at = null) {
  if (at) await at.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(700);
  await expectFitsPhone(page, `(${name})`);
  await page.screenshot({ path: `${DIR}/stopped-alert-${name}.png`, animations: 'disabled' });
}

/** The parts of 0230 on the pretend server. `known` false: a server without them. */
function alertServer(server, { known = true, ids = [] } = {}) {
  const st = { known, when: 'daily', ids };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_web_push_on') return { ok: true, on: false };
    if (fn === 'owner_alert_settings') {
      const p = server.anyone(args.p_key);
      return { ok: true, mode: 'daily', minute: 660, weekday: 1, canEdit: p.role === 'owner', ...(st.known ? { stopped: st.when } : {}) };
    }
    if (!st.known || (fn !== 'owner_save_stopped_alert' && fn !== 'owner_stopped_new')) return base(fn, args);
    const p = server.anyone(args.p_key);
    if (fn === 'owner_stopped_new') return { ok: true, ids: st.ids };
    if (p.role !== 'owner') throw new Refusal('OWNER_ONLY');
    st.when = args.p_when;
    return { ok: true, mode: 'daily', minute: 660, weekday: 1, canEdit: true, stopped: st.when };
  };
  return st;
}

async function gym(page, o) {
  const server = await calmGym(page, 'busy');
  const st = alertServer(server, o);
  const box = installAlertInbox(server);
  box.on = true;
  return { server, st, box };
}

test('the alert in the bell, the tap, who is new, and the ready message', async ({ page }) => {
  const { box } = await gym(page, { ids: ['sahil', 'nisha'] });
  box.list.push({ id: 'st1', kind: 'stopped_coming', line: LINE, route: '/attendance/risk', at: NOW.getTime() });

  await show(page, PHONE);
  await bell(page).click();
  await see(card(page), { timeout: 15_000 });
  await expect(card(page)).toContainText(LINE);
  await expect(card(page).getByTestId('bell-verb')).toHaveText('See who');
  for (const name of ['Sahil', 'Nisha', 'Meera']) await expect(card(page)).not.toContainText(name);
  await shot(page, 'bell-phone-dark');

  await card(page).getByTestId('bell-verb').click();
  await expect.poll(() => hash(page)).toBe('#/attendance/risk');
  await see(rows(page).first(), { timeout: 15_000 });
  await expect(rows(page).filter({ hasText: 'Just added' })).toHaveCount(2);
  await expect(rows(page).nth(0)).toContainText('Just added');
  await expect(rows(page).nth(1)).toContainText('Just added');
  await expect(rows(page).filter({ hasText: 'Sahil Kapoor' })).toContainText('Just added');
  await expect(rows(page).filter({ hasText: 'Nisha Gill' })).toContainText('Just added');
  await expect(rows(page).filter({ hasText: 'Meera Nair' })).toHaveCount(1);
  await expect(rows(page).filter({ hasText: 'Meera Nair' })).not.toContainText('Just added');
  await shot(page, 'list-phone-dark', rows(page).first());

  await rows(page).filter({ hasText: 'Sahil Kapoor' }).getByTestId('risk-ready-message').click();
  const message = page.getByRole('dialog', { name: 'WhatsApp Sahil Kapoor' });
  await expect(message).toContainText('we haven’t seen you in 12 days');
  await expect(message).not.toContainText('₹');
  await expect(message).not.toContainText('runs till');
  await shot(page, 'message-phone-dark');
  await page.keyboard.press('Escape');

  // It was opened: it leaves the list of the bell, and the jobs of the gym stay on Today.
  await show(page, PHONE);
  await bell(page).click();
  await see(page.getByRole('dialog', { name: 'Notifications' }));
  await expect(card(page)).toHaveCount(0);
  await page.keyboard.press('Escape');

  for (const [name, look] of [['computer', COMPUTER], ['phone-hinglish', { ...PHONE, theme: 'light', lang: 'hinglish' }]]) {
    await show(page, { ...look, path: '/attendance/risk' });
    await see(rows(page).first(), { timeout: 15_000 });
    await expect(rows(page).filter({ hasText: look.lang ? 'Abhi list mein aaye' : 'Just added' })).toHaveCount(2);
    await shot(page, `list-${name}`, rows(page).first());
  }
});

test('a member of the alert who came in is not on the list; without an answer nobody is "Just added"', async ({ page }) => {
  // Priya comes as usual: she was in an alert some days ago, and trained after it.
  const { st } = await gym(page, { ids: ['reg-5', 'sahil'] });
  await show(page, { ...PHONE, path: '/attendance/risk' });
  await expect(rows(page).filter({ hasText: 'Just added' })).toHaveCount(1, { timeout: 15_000 });
  await expect(rows(page).filter({ hasText: 'Priya Menon' })).toHaveCount(0);
  const all = await rows(page).count();
  expect(all).toBeGreaterThan(3);
  /** The list as a person reads it, without the mark and without Sahil, who stands first because of it. */
  const others = async () => (await rows(page).allInnerTexts()).map((x) => x.replace(/Just added\s*/, '').trim()).filter((x) => !x.includes('Sahil Kapoor'));
  const before = await others();

  await page.route(/\/rpc\/owner_stopped_new/, (route) => route.abort());
  await show(page, { ...PHONE, path: '/attendance/risk' });
  await expect(rows(page)).toHaveCount(all, { timeout: 15_000 });
  await expect(main(page).getByText('Just added')).toHaveCount(0);
  expect(await others(), 'the same rows in the same order').toEqual(before);
  await page.unroute(/\/rpc\/owner_stopped_new/);

  st.known = false; // a server before 0230
  await show(page, { ...PHONE, path: '/attendance/risk' });
  await expect(rows(page)).toHaveCount(all, { timeout: 15_000 });
  await expect(main(page).getByText('Just added')).toHaveCount(0);
});

test('all of them came in: the list says so in its own words', async ({ page }) => {
  const server = await calmGym(page, 'quiet');
  alertServer(server, { ids: ['reg-5'] });
  await show(page, { ...PHONE, path: '/attendance/risk' });
  await see(main(page).getByText('Nobody has stopped coming'), { timeout: 15_000 });
  await expect(main(page)).toContainText('Every member with a running plan is coming as usual, or is on a freeze.');
  await expect(rows(page)).toHaveCount(0);
});

test('Settings: the owner picks how often it comes; not saved shows the old choice; an older server has no such part', async ({ page }) => {
  const { st } = await gym(page);
  await show(page, { ...PHONE, path: '/settings' });
  await see(choice(page), { timeout: 15_000 });
  await expect(choice(page)).toContainText('Members who stopped coming');
  await expect(option(page, 'Every day')).toHaveAttribute('aria-pressed', 'true');
  await expect(choice(page)).toContainText('You get one alert in the morning, and only when one more member stops coming.');
  await shot(page, 'setting-phone-dark', choice(page));

  // The new choice is pressed at once, before the server answers; "Saved." comes with the answer.
  let answer = () => {};
  const held = new Promise((done) => { answer = done; });
  await page.route(/\/rpc\/owner_save_stopped_alert/, async (route) => { await held; await route.fallback(); });
  await option(page, 'Once a week, on Monday').click();
  await expect(option(page, 'Once a week, on Monday')).toHaveAttribute('aria-pressed', 'true');
  await expect(choice(page).getByRole('status')).toHaveText('');
  answer();
  await expect(choice(page).getByRole('status')).toHaveText('Saved.');
  await page.unroute(/\/rpc\/owner_save_stopped_alert/);
  await expect(option(page, 'Once a week, on Monday')).toHaveAttribute('aria-pressed', 'true');
  expect(st.when).toBe('weekly');

  // No internet: the old choice stands again, and a line says so.
  await page.route(/\/rpc\/owner_save_stopped_alert/, (route) => route.abort());
  await option(page, 'Never').click();
  await expect(choice(page).getByRole('status')).toHaveText('Not saved. Check the internet and try again.', { timeout: 30_000 });
  await expect(option(page, 'Once a week, on Monday')).toHaveAttribute('aria-pressed', 'true');
  expect(st.when).toBe('weekly');
  await shot(page, 'setting-not-saved-phone-dark', choice(page));
  await page.unroute(/\/rpc\/owner_save_stopped_alert/);

  await option(page, 'Never').click();
  await expect(choice(page).getByRole('status')).toHaveText('Saved.');
  await expect(choice(page)).toContainText('You get no alert. The list on Today and Visits stays.');
  expect(st.when).toBe('off');
  // "Never" takes nothing away from the list.
  await show(page, { ...PHONE, path: '/attendance/risk' });
  await see(rows(page).first(), { timeout: 15_000 });

  st.when = 'daily';
  await show(page, { ...COMPUTER, path: '/settings' });
  await see(choice(page), { timeout: 15_000 });
  await shot(page, 'setting-computer', choice(page));
  await show(page, { ...PHONE, theme: 'light', lang: 'hinglish', path: '/settings' });
  await see(choice(page), { timeout: 15_000 });
  await expect(option(page, 'Har din')).toHaveAttribute('aria-pressed', 'true');
  await shot(page, 'setting-phone-hinglish', choice(page));

  st.known = false;
  await show(page, { ...PHONE, path: '/settings' });
  await see(main(page).getByTestId('alerts-when'), { timeout: 15_000 });
  await expect(choice(page)).toHaveCount(0);
  await expect(main(page).getByText('Members who stopped coming')).toHaveCount(0);
});

test('Settings: the desk reads the choice and cannot change it', async ({ page, browser }) => {
  const { server, st } = await gym(page);
  st.when = 'weekly';
  await show(page, PHONE);
  await addDeskPerson(page);
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone);
  await show(desk, { ...PHONE, path: '/settings' });
  const words = main(desk).getByTestId('alerts-stopped-readonly');
  await see(words, { timeout: 15_000 });
  await expect(words).toHaveText('Members who stopped coming: once a week, on Monday.');
  await expect(main(desk)).toContainText('Only the owner can change when they come.');
  await expect(choice(desk)).toHaveCount(0);
  await shot(desk, 'setting-desk-phone-dark', words);
});
