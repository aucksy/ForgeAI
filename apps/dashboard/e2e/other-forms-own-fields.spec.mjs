// other-forms-own-fields (R-1205): a form is open here while another device of the gym saves. A save here sends only what
// this person changed, on top of the newest record, and the page shows the newest one.
import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { NOW, addMember, expectFitsPhone, openApp, see, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const PAGE = {
  slug: 'shakti-gym-sector-12', published: true, indexable: true, hiddenByHq: false, hqNote: null, area: 'Sector 12', city: 'Jaipur',
  about: 'A friendly gym near the market.', highlights: ['ac', 'trainers'], photos: [], mapsUrl: '', lat: 26.9, lng: 75.8,
  showPhone: true, whatsapp: false, aiHelper: true, termsAt: NOW.getTime() - 86_400_000, updatedAt: NOW.getTime() - 86_400_000,
};

/** owner_gym_page and owner_save_gym_page (0080) on the pretend server. `web.page` can be changed: another device saved. */
async function gymWithPage(page) {
  await page.context().route('**/api/switches', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: true }) }));
  const server = await openApp(page);
  const web = { page: { ...PAGE }, saves: 0 };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn === 'owner_gym_page') return { canEdit: server.anyone(args.p_key).role === 'owner', page: web.page };
    if (fn !== 'owner_save_gym_page') return base(fn, args);
    server.ownerOnly(args.p_key);
    const { termsAgreed: _tick, ...p } = args.p_page;
    web.saves += 1;
    web.page = { ...web.page, ...p, updatedAt: NOW.getTime() };
    return { ok: true, page: web.page };
  };
  await startOnlineGym(page);
  return { server, web };
}

/** Calls of `fn` wait until the returned function is called. */
async function hold(page, fn) {
  let go;
  const gate = new Promise((done) => (go = done));
  await page.route(new RegExp(`/rpc/${fn}$`), async (route) => {
    await gate;
    await route.fallback();
  });
  return go;
}

test('R-1205 phone: Your web page saves only what was changed here', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ colorScheme: 'dark' });
  const { server, web } = await gymWithPage(page);
  const main = page.getByRole('main');
  await page.goto('./#/settings');
  await main.getByLabel('Phone', { exact: true }).fill('98290 12345');
  await main.getByRole('button', { name: 'Save details' }).click();
  await see(page.getByText('Saved.', { exact: true }));

  const about = main.getByLabel('A few lines for people who may join');
  const city = main.getByLabel('City', { exact: true });
  const area = main.getByLabel('Area', { exact: true });
  const showPhone = main.getByRole('checkbox', { name: /Show my gym’s phone number/ });
  const save = main.getByRole('button', { name: 'Save', exact: true });
  const allSaved = main.getByText('All changes saved.');
  await page.goto('./#/settings/web-page');
  await expect(showPhone).toBeChecked({ timeout: 15_000 });

  // The page is open here. Another device saves; then About is changed and saved here.
  web.page = { ...web.page, showPhone: false, city: 'Ajmer', highlights: ['ac', 'trainers', 'women'] };
  await about.fill('Open early.');
  await save.click();
  await see(allSaved);
  expect(web.page).toMatchObject({ about: 'Open early.', showPhone: false, city: 'Ajmer', highlights: ['ac', 'trainers', 'women'], published: true, lat: 26.9 });
  await expect(city).toHaveValue('Ajmer');
  await expect(showPhone).not.toBeChecked();
  await expectFitsPhone(page, 'on Your web page');
  await page.screenshot({ path: `${DIR}/r1205-page-1-saved.png`, fullPage: true });

  // The answer of a save is lost: Save can be tapped again, and it saves what the form shows now.
  await page.route(/\/rpc\/owner_save_gym_page$/, async (route) => {
    server.answer('owner_save_gym_page', route.request().postDataJSON());
    await route.abort('internetdisconnected');
  }, { times: 1 });
  await showPhone.click();
  await save.click();
  const failed = main.getByText(/No answer from the internet|Your page could not be saved/);
  await see(failed);
  await showPhone.click();
  await expect(allSaved).toBeHidden();
  await save.click();
  await see(allSaved);
  expect(web.page).toMatchObject({ showPhone: false, about: 'Open early.', city: 'Ajmer' });

  // The newest page cannot be read: nothing is sent, the words that exist say it, and what was typed stays.
  server.offline.add('owner_gym_page');
  const saves = web.saves;
  await city.fill('Udaipur');
  await save.click();
  await see(failed);
  expect(web.saves).toBe(saves);
  await expect(city).toHaveValue('Udaipur');
  await page.screenshot({ path: `${DIR}/r1205-page-2-no-internet.png`, fullPage: true });
  server.offline.delete('owner_gym_page');

  // Typed while it is saving: the text stays in its box.
  const answer = await hold(page, 'owner_save_gym_page');
  await save.click();
  await see(main.getByRole('button', { name: 'Saving…' }));
  await about.fill('Open late too.');
  answer();
  await see(save);
  expect(web.page).toMatchObject({ city: 'Udaipur', about: 'Open early.' });
  await expect(about).toHaveValue('Open late too.');

  // Opened again: the page shows its last copy, then the newest one arrives. A typed box stays.
  await page.goto('./#/settings');
  await expect(about).toBeHidden();
  web.page = { ...web.page, area: 'Civil Lines' };
  const read = await hold(page, 'owner_gym_page');
  await page.goto('./#/settings/web-page');
  await city.fill('Kota');
  read();
  await expect(area).toHaveValue('Civil Lines', { timeout: 15_000 });
  await expect(city).toHaveValue('Kota');

  // The first read is slow: it began before a save here and comes after it. The page keeps what was saved.
  await page.goto('./#/settings');
  await expect(about).toBeHidden();
  let sendFirstRead;
  const gate = new Promise((done) => (sendFirstRead = done));
  await page.route(/\/rpc\/owner_gym_page$/, async (route) => {
    const body = JSON.stringify(server.answer('owner_gym_page', route.request().postDataJSON()));
    await gate;
    await route.fulfill({ status: 200, contentType: 'application/json', body });
  }, { times: 1 });
  const first = page.waitForRequest(/\/rpc\/owner_gym_page$/);
  await page.goto('./#/settings/web-page');
  const slow = await first;
  await area.fill('Vaishali Nagar');
  await save.click();
  await see(allSaved);
  sendFirstRead();
  await (await slow.response()).finished();
  await page.waitForTimeout(300);
  await expect(area).toHaveValue('Vaishali Nagar');

  // "Turn off my page" changes only whether the page is on.
  await page.goto('./#/setup/online');
  await see(main.getByRole('button', { name: 'Turn off my page' }), { timeout: 15_000 });
  web.page = { ...web.page, about: 'New words.' };
  await main.getByRole('button', { name: 'Turn off my page' }).click();
  await sheet(page, 'Turn off your web page?').getByRole('button', { name: 'Turn off my page' }).click();
  await expect(main).toContainText('Your web page is off. Your one link below opens the join form instead.');
  expect(web.page).toMatchObject({ published: false, showPhone: false, about: 'New words.', city: 'Udaipur', area: 'Vaishali Nagar', lat: 26.9 });
  await page.screenshot({ path: `${DIR}/r1205-page-3-off.png` });
});

test('R-1205 computer: five forms save only what was changed here', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 375, height: 812 });
  const server = await openApp(page);
  Object.assign(server, { reminderServer: true, timingsServer: true, bodyServer: true });
  await startOnlineGym(page);
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  const memberPage = page.url();
  const memberId = server.rows('member')[0].id;
  const body = { byName: null, createdAt: NOW.getTime(), updatedAt: NOW.getTime() };
  const split = { kind: 'hours', ranges: [{ open: '05:00', close: '11:00' }, { open: '16:00', close: '22:00' }] };
  const week = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, split]));
  const closed = { kind: 'closed', ranges: [] };
  server.timings = { hours: { week, special: [], note: null }, updatedByName: null, updatedAt: NOW.getTime() };
  server.brand = { accent: '#1D4ED8', bg: null, logoUrl: null, heading: 'normal', updatedAt: NOW.toISOString() };
  server.diets.push({ id: '00000000-0000-4000-9000-000000000777', title: 'Fat loss veg', goal: null, kcal: 1800, proteinG: null, meals: [{ name: 'Lunch', time: null, items: ['Dal'] }], notes: null, assign: { memberIds: [], planIds: [] }, withdrawn: false, ...body });
  server.measures.push({ id: '00000000-0000-4000-8000-000000000777', memberId, date: '2026-09-17', weightKg: 74, bodyFat: null, tape: { waist: 86 }, note: null, ...body });
  await page.setViewportSize({ width: 1280, height: 900 });
  const main = page.getByRole('main');
  const click = (where, name) => where.getByRole('button', { name, exact: true }).click();

  // In each form: open it, another device saves one detail, change another detail here, save. Both are there.
  await page.goto('./#/settings/timings');
  const tuesday = main.getByRole('group', { name: 'Tuesday', exact: true });
  await see(tuesday, { timeout: 15_000 });
  server.timings = { ...server.timings, hours: { week: { ...week, sun: closed }, special: [], note: 'Ladies batch at 11' } };
  await click(tuesday, 'Closed');
  await click(main, 'Save timings');
  await expect.poll(() => server.timings.hours.week.tue.kind).toBe('closed');
  expect(server.timings.hours).toMatchObject({ week: { sun: closed, mon: split }, note: 'Ladies batch at 11' });
  await expect(main.getByLabel('One line members see under the timings')).toHaveValue('Ladies batch at 11');
  await page.screenshot({ path: `${DIR}/r1205-timings.png`, fullPage: true });

  await page.goto('./#/settings/branding');
  const bold = main.getByRole('radio', { name: /Bold italic/ });
  await expect(bold).not.toBeChecked({ timeout: 15_000 });
  server.brand = { ...server.brand, accent: '#15803D' };
  await bold.click();
  await click(page, 'Save');
  await expect.poll(() => server.brand.heading).toBe('bold-italic');
  expect(server.brand.accent.toUpperCase()).toBe('#15803D');

  await page.goto('./#/diet');
  await click(main, 'Edit Fat loss veg');
  const diet = sheet(page, 'Edit diet plan');
  await diet.getByLabel('Notes for the member (optional)').fill('Drink water');
  Object.assign(server.diets[0], { kcal: 1600, assign: { memberIds: [memberId], planIds: [] } });
  await click(diet, 'Save changes');
  await expect(diet).toBeHidden();
  expect(server.diets[0]).toMatchObject({ kcal: 1600, notes: 'Drink water', assign: { memberIds: [memberId] } });

  await page.goto(memberPage);
  await click(main, 'Fix the measurements of 17 Sep 2026');
  const fix = sheet(page, 'Fix measurements');
  await fix.getByLabel('Waist').fill('84');
  Object.assign(server.measures[0], { weightKg: 73 });
  await click(fix, 'Save');
  await expect(fix).toBeHidden();
  expect(server.measures[0]).toMatchObject({ weightKg: 73, tape: { waist: 84 } });

  await page.goto('./#/messages/reminders');
  const onOff = (title) => main.getByRole('group', { name: title, exact: true }).getByRole('switch');
  await expect(onOff('Birthday wish')).toBeChecked({ timeout: 15_000 });
  server.autoReminders = { settings: { birthday: { on: false } }, updatedAt: NOW.toISOString(), updatedByName: 'Sunita' };
  await onOff('Welcome').click();
  await click(main, 'Save changes');
  await expect(onOff('Birthday wish')).not.toBeChecked();
  expect(server.autoReminders.settings).toMatchObject({ birthday: { on: false }, welcome: { on: false }, plan_ended: { on: true } });
  await page.screenshot({ path: `${DIR}/r1205-reminders.png`, fullPage: true });
});

test('R-1205 phone: no answer from the internet, the change stays on the form and nothing is sent', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const server = await openApp(page);
  server.timingsServer = true;
  await startOnlineGym(page);
  await page.goto('./#/settings/timings');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: /^Morning and evening/ }).click();
  const save = main.getByRole('button', { name: 'Save and show members' });
  const saves = () => server.log.filter((c) => c.fn === 'owner_save_gym_timings').length;
  server.offline.add('owner_gym_timings');
  await main.getByRole('group', { name: 'Sunday', exact: true }).getByRole('button', { name: 'Closed', exact: true }).click();
  await save.click();
  await expect.poll(() => server.calls.includes('owner_gym_timings (offline)')).toBe(true);
  await expect(save).toBeEnabled();
  expect(saves()).toBe(0);
  await expect(main.getByRole('group', { name: 'Sunday', exact: true })).toContainText('Closed');
  await expect(main.getByRole('alert')).toBeInViewport(); // in-view
  await page.screenshot({ path: `${DIR}/r1205-timings-no-internet.png` });
  server.offline.delete('owner_gym_timings');
  await save.click();
  await expect.poll(saves).toBe(1);
  expect(server.timings.hours.week.sun.kind).toBe('closed');
});
