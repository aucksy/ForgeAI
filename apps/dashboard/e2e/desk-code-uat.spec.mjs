// R-1403 (F647, plan desk-types-the-code), UAT. While WhatsApp is down.
// Part 1: the public "Become a member" page (public/join-online.html), served as the Worker serves it, with made-up answers of
// /api/phone-code/inbound/...: `down` in an answer = what deploy/panel/phoneInbound.js says (deskCode.test.mjs proves that side).
// Part 2: the card "MettleUp’s WhatsApp is not working now" on Today, on the real panel, with made-up answers of GET /api/switches
// and POST /api/desk-code; the line "Number verified at the desk by ..."; the demo gym.
// Made-up people only. Pictures: e2e/.results/uat/desk-code-*.png.
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { DESK, addDeskPerson, expectFitsPhone, expectNothingPastScreen, noPlanNow, openApp, personSteps, secondPhone, see, setClock, sheet, signIn, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const PUB = new URL('../public/', import.meta.url);

// ---------------------------------------------------------------- 1. the Become a member page
const PROOF = `v1.join.9000077001.1999999999.${'a'.repeat(32)}.${'b'.repeat(64)}`;
const GYM = {
  gymName: 'Shakti Gym', joinCode: 'QA0002', brand: { accent: '#0E7C66' }, closed: false, today: '2026-11-14', lastDay: '2026-12-14',
  plans: [{ id: 'plan-month', name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000, joiningFeeP: 50000, totalP: 200000 }],
};
const DOWN = {
  en: 'WhatsApp is not working right now. Please ask the front desk to add you.',
  hi: 'WhatsApp अभी काम नहीं कर रहा है। कृपया जिम के काउंटर पर कहें कि वे आपको मेंबर के तौर पर जोड़ दें।',
};

/** `said`: what the server says now; a test changes it while the page waits. */
async function serveJoinPage(page, said) {
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route(/^https:\/\/app\.mettleup\.fit\//, async (route) => {
    const { pathname } = new URL(route.request().url());
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...body, ...(said.down ? { down: said.down } : {}) }) });
    const expiresAt = Date.now() + 600_000;
    if (pathname === '/api/phone-code/inbound/start') return json({ id: '0b7c6f0e-1111-4222-8333-944455556666', code: '123456', waNumber: '919000000000', waText: 'MettleUp code 123456.', expiresAt });
    if (pathname === '/api/phone-code/inbound/status') return json(said.verified ? { state: 'verified', proof: PROOF, expiresAt } : { state: 'waiting', expiresAt });
    if (pathname === '/m/QA0002') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: readFileSync(new URL('join-online.html', PUB)) });
    if (pathname === '/vendor/qrcode-generator-2.0.4.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: readFileSync(new URL('vendor/qrcode-generator-2.0.4.js', PUB)) });
    return route.fulfill({ status: 404, body: 'Not found' });
  });
  await page.addInitScript((g) => {
    window.__GYM__ = g;
  }, GYM);
}

for (const look of [
  { size: 'phone', width: 360, height: 800, scheme: 'light', lang: 'en' },
  { size: 'phone', width: 360, height: 800, scheme: 'dark', lang: 'hi' },
  { size: 'computer', width: 1280, height: 900, scheme: 'dark', lang: 'en' },
]) {
  const tag = `${look.size}-${look.scheme}-${look.lang}`;
  test(`R-1403 Become a member page while WhatsApp is down, ${tag}: not connected, back again, silent, verified`, async ({ page }) => {
    await page.setViewportSize({ width: look.width, height: look.height });
    await page.emulateMedia({ colorScheme: look.scheme });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const said = { down: 'number', verified: false };
    await serveJoinPage(page, said);
    const shot = async (name) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `${DIR}/desk-code-join-${tag}-${name}.png`, fullPage: true, animations: 'disabled' });
    };
    await page.goto('https://app.mettleup.fit/m/QA0002');
    if (look.lang === 'hi') await page.locator('#lang').click();
    const line = page.locator('#wa-down');
    const usual = ['#verify', '#wa-open', '#wa-manual', '#wa-wait'];
    await expect(line).toBeHidden();
    await page.locator('#first').fill('Ravi');
    await page.locator('#last').fill('Kumar');
    await page.locator('#phone').fill('90000 77001');

    // Our number is not connected: no message can arrive, so only the line stands there.
    await page.locator('#verify').click();
    await see(line);
    await expect(line).toHaveText(DOWN[look.lang]);
    await expect(line).toBeFocused();
    for (const id of [...usual, '#wa-how', '#wa-qr-box']) await expect(page.locator(id), id).toBeHidden();
    await shot('1-not-connected');

    // The page asks by itself: WhatsApp is back, and the usual way stands there again with the same code.
    said.down = '';
    await expect(line).toBeHidden({ timeout: 10_000 });
    for (const id of usual) await see(page.locator(id));
    await expect(page.locator('#wa-manual')).toContainText('123456');

    // Silent: a message may still arrive, so the usual way stays under the line. Also after a new load of the page.
    said.down = 'silent';
    await see(line, { timeout: 10_000 });
    await expect(line).toHaveText(DOWN[look.lang]);
    await see(page.locator('#wa-open'));
    await shot('2-silent');
    said.down = 'number';
    await expect(page.locator('#wa-open')).toBeHidden({ timeout: 10_000 });
    await page.reload();
    await see(line);
    await expect(page.locator('#wa-open')).toBeHidden();

    said.verified = true;
    await see(page.locator('#checked'), { timeout: 10_000 });
    await expect(page.locator('#wa')).toBeHidden();
    expect(errors).toEqual([]);
  });
}

// ---------------------------------------------------------------- 2. the card on Today
const PHONE_BOX = 'Member’s own mobile number';
const CODE_BOX = 'MettleUp code';
const PHONE_LOOK = { size: 'phone', theme: 'dark', width: 360, height: 800 };
const LOOKS = [PHONE_LOOK, { ...PHONE_LOOK, theme: 'light' }, { size: 'computer', theme: 'dark', width: 1280, height: 800 }, { size: 'computer', theme: 'light', width: 1280, height: 800 }];

/** The two answers of our server, made up. `said` changes while the page is open. */
async function serveDesk(page) {
  const said = { open: false, next: null, status: 200, asked: [], switches: 0 };
  await page.route('**/api/switches', (route) => {
    said.switches += 1;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: false, ...(said.open ? { deskCode: true } : {}) }) });
  });
  await page.route('**/api/desk-code', (route) => {
    said.asked.push(route.request().postDataJSON());
    if (said.next === null) return route.abort('internetdisconnected');
    return route.fulfill({ status: said.status, contentType: 'application/json', body: JSON.stringify(said.next) });
  });
  return said;
}

/** The page `at` in this look, loaded anew (so the panel asks for its switches). */
async function fresh(page, look, at = '/', heading = 'Today', lang = 'en') {
  await page.setViewportSize({ width: look.width, height: look.height });
  await page.evaluate(([theme, hash, words]) => {
    localStorage.setItem('forgeai.theme.v1', theme);
    localStorage.setItem('forgeai.lang.v1', words);
    window.location.hash = hash;
  }, [look.theme, at, lang]);
  await page.reload();
  if (heading) await see(page.getByRole('heading', { name: heading, level: 1 }), { timeout: 15_000 });
}

function shooter(page, look, group, scope = 'main') {
  return async (name) => {
    await expectFitsPhone(page, `(${name})`);
    await expectNothingPastScreen(page, `(${name})`, { scope });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.screenshot({ path: `${DIR}/desk-code-${group}-${look.size}-${look.theme}-${name}.png`, animations: 'disabled' });
  };
}

async function onlineGym(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  await startOnlineGym(page);
  return server;
}

const cardOf = (page) => page.getByTestId('desk-code-card');
async function type(page, phone = '98290 11003', code = '123 456') {
  await cardOf(page).getByLabel(PHONE_BOX).fill(phone);
  await cardOf(page).getByLabel(CODE_BOX).fill(code);
}

test.describe('R-1403 the card on Today', () => {
  test.describe.configure({ timeout: 180_000 });
  test.use({ serviceWorkers: 'block' });

  for (const look of LOOKS) {
    test(`${look.size} ${look.theme}: closed, open, each answer, two people, add the member, verified`, async ({ page }) => {
      const said = await serveDesk(page);
      await onlineGym(page);
      const shot = shooter(page, look, 'card');
      const card = cardOf(page);
      const confirm = page.getByTestId('desk-code-confirm');
      const error = page.getByTestId('desk-code-error');

      // Closed, as built: nothing new on Today.
      await fresh(page, look);
      await expect(card).toHaveCount(0);

      said.open = true;
      await fresh(page, look);
      await see(card);
      await expect(card).toContainText('MettleUp’s WhatsApp is not working now');
      await expect(card).toContainText('New members cannot verify their number with it. You can verify a member at your desk here.');
      await shot('01-at-rest');
      await page.getByTestId('desk-code-start').click();
      await expect(card.getByLabel(PHONE_BOX)).toBeFocused();
      await shot('02-form');

      // Nothing goes to the server until both boxes are complete.
      await confirm.click();
      await expect(card).toContainText('Type the 10-digit mobile number.');
      await expect(card).toContainText('Type the 6 digits of the code.');
      await expect(card.getByLabel(PHONE_BOX)).toBeFocused();
      expect(said.asked).toHaveLength(0);
      await shot('03-boxes-empty');

      await type(page);
      const answers = [
        ['NO_MATCH', 'This number and this code do not match.'],
        ['WRONG_PAGE', 'This code is from another page of the app.'],
        ['IN_USE', 'only WhatsApp can verify it.'],
        ['TOO_MANY', 'Too many wrong codes. Please try again in one hour.'],
        ['LATER', 'We cannot verify more members at the desk right now.'],
        ['PAUSED', 'MettleUp has paused this gym'],
        ['OFF', 'WhatsApp works again.'],
      ];
      for (const [word, words] of answers) {
        said.next = { error: word };
        await confirm.click();
        await expect(error).toContainText(words);
        await expect(error).toBeFocused();
        await expect(card.getByLabel(CODE_BOX)).toHaveValue('123 456');
        if (word === 'NO_MATCH' || word === 'IN_USE') await shot(`04-${word.toLowerCase().replace('_', '-')}`);
      }
      expect(said.asked.at(-1)).toMatchObject({ phone: '9829011003', code: '123456' });
      expect(typeof said.asked.at(-1).key).toBe('string');

      // A lost answer: the same tap again is the way on.
      said.next = null;
      await confirm.click();
      await expect(error).toHaveText('We could not reach the server. Please tap “Verify member” again.');

      said.next = { error: 'OLD', id: 'old-1', name: 'Asha Verma' };
      await confirm.click();
      await see(page.getByTestId('desk-code-open-member'));
      await shot('05-old-plan');

      // Two people on one number: only the question, the names and Back.
      said.next = { error: 'WHO', people: [{ id: 'a', name: 'Asha Verma' }, { id: 'b', name: 'Rohan Verma' }] };
      await confirm.click();
      await see(page.getByTestId('desk-code-who'));
      await expect(page.getByTestId('desk-code-person')).toHaveText(['Asha Verma', 'Rohan Verma']);
      await expect(confirm).toHaveCount(0);
      await shot('06-two-people');
      await page.getByTestId('desk-code-back').click();
      await expect(card.getByLabel(CODE_BOX)).toHaveValue('123 456');
      await confirm.click();
      said.next = { ok: true, name: 'Asha Verma' };
      await page.getByTestId('desk-code-person').filter({ hasText: 'Asha Verma' }).click();
      await see(card.getByRole('heading', { name: 'Asha Verma is verified' }));
      expect(said.asked.at(-1).person).toBe('a');
      await page.getByTestId('desk-code-another').click();
      await expect(card.getByLabel(PHONE_BOX)).toHaveValue('');

      // Not on the list: Add member has the number; after saving, the form is there again with number and code.
      await type(page);
      said.next = { error: 'NOT_ON_LIST' };
      await confirm.click();
      await see(page.getByTestId('desk-code-add'));
      await shot('07-not-on-list');
      await page.getByTestId('desk-code-add').click();
      const add = sheet(page, 'Add member');
      await see(add.getByLabel('Mobile number'));
      await expect(add.getByLabel('Mobile number')).toHaveValue(/98290 ?11003/);
      await personSteps(add, { name: 'Priya Shah' });
      await noPlanNow(add);
      await add.getByRole('button', { name: 'Add member' }).click();
      await expect(add).toBeHidden();
      await expect(card.getByLabel(PHONE_BOX)).toHaveValue(/98290 ?11003/);
      await expect(card.getByLabel(CODE_BOX)).toHaveValue('123 456');
      await expect(error).toHaveCount(0);

      said.next = { ok: true, name: 'Priya Shah' };
      await confirm.click();
      await see(card.getByRole('heading', { name: 'Priya Shah is verified' }));
      await expect(page.getByTestId('desk-code-done')).toContainText('Your gym opens in their app in a few seconds.');
      await shot('08-verified');
      await page.getByTestId('desk-code-finish').click();
      await see(page.getByTestId('desk-code-start'));
    });
  }

  test('it opens on "Refresh" and when Today opens 5 minutes later, never by a timer; an open form stays when the door closes', async ({ page }) => {
    const said = await serveDesk(page);
    await onlineGym(page);
    await fresh(page, PHONE_LOOK);
    const card = cardOf(page);
    await expect(card).toHaveCount(0);

    said.open = true;
    await page.getByTestId('panel-refresh').getByRole('button').click();
    await see(card);
    await page.getByTestId('desk-code-start').click();
    await type(page);
    said.open = false;
    await page.getByTestId('panel-refresh').getByRole('button').click();
    await expect.poll(() => said.switches).toBeGreaterThanOrEqual(3);
    await expect(card.getByLabel(CODE_BOX)).toHaveValue('123 456');
    said.next = { error: 'OFF' };
    await page.getByTestId('desk-code-confirm').click();
    await expect(page.getByTestId('desk-code-error')).toContainText('WhatsApp works again.');
    await page.getByTestId('desk-code-close').click();
    await expect(card).toHaveCount(0);
    // Closing the form after "WhatsApp works again" asked once more.
    await expect.poll(() => said.switches).toBeGreaterThanOrEqual(4);

    // Another page and back at once asks nothing; 6 minutes later Today asks, and the card is there.
    said.open = true;
    const before = said.switches;
    const to = (hash) => page.evaluate((h) => { window.location.hash = h; }, hash);
    await to('/members');
    await see(page.getByRole('heading', { name: 'Members', level: 1 }));
    await to('/');
    await see(page.getByRole('heading', { name: 'Today', level: 1 }));
    await expect(card).toHaveCount(0);
    expect(said.switches).toBe(before);
    await to('/members');
    await see(page.getByRole('heading', { name: 'Members', level: 1 }));
    await setClock(page, new Date('2026-10-17T10:20:00+05:30'));
    await to('/');
    await see(card, { timeout: 15_000 });
  });

  test('keyboard only: from the button to "verified" and back, and the busy button takes one tap', async ({ page }) => {
    const said = await serveDesk(page);
    await onlineGym(page);
    said.open = true;
    await fresh(page, LOOKS[2]);
    const card = cardOf(page);
    await page.getByTestId('desk-code-start').focus();
    await page.keyboard.press('Enter');
    await expect(card.getByLabel(PHONE_BOX)).toBeFocused();
    await page.keyboard.type('9829011003');
    await page.keyboard.press('Tab');
    await expect(card.getByLabel(CODE_BOX)).toBeFocused();
    await page.keyboard.type('123456');
    said.next = { error: 'WHO', people: [{ id: 'a', name: 'Asha Verma' }, { id: 'b', name: 'Asha Verma' }] };
    await page.keyboard.press('Enter');
    await see(page.getByTestId('desk-code-who'));
    await expect(page.getByTestId('desk-code-person').first()).toContainText('No plan bought');
    await shooter(page, LOOKS[2], 'keys')('1-same-name');
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('desk-code-person').first()).toBeFocused();
    said.next = { ok: true, name: 'Asha Verma' };
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('desk-code-done')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('desk-code-finish')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('desk-code-start')).toBeFocused();

    // Slow network: the button is busy after the first tap, and only one question goes out.
    await page.keyboard.press('Enter');
    await type(page);
    let letGo = () => undefined;
    const held = new Promise((r) => { letGo = r; });
    const sent = [];
    await page.route('**/api/desk-code', async (route) => {
      sent.push(1);
      await held;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, name: 'Asha Verma' }) });
    });
    await page.getByTestId('desk-code-confirm').click();
    await expect(page.getByTestId('desk-code-confirm')).toHaveText('Verifying…');
    await expect(page.getByTestId('desk-code-confirm')).toBeDisabled();
    await card.getByLabel(CODE_BOX).press('Enter');
    letGo();
    await see(page.getByTestId('desk-code-done'));
    expect(sent).toHaveLength(1);
  });

  test('no internet: the button waits and says so; a sign-in that ended goes to the sign-in page', async ({ page }) => {
    const said = await serveDesk(page);
    await onlineGym(page);
    said.open = true;
    await fresh(page, PHONE_LOOK);
    await page.getByTestId('desk-code-start').click();
    await type(page);
    await page.route(/\/rest\/v1\/rpc\//, (route) => route.abort('internetdisconnected'));
    await page.context().setOffline(true);
    const confirm = page.getByTestId('desk-code-confirm');
    await expect(confirm).toBeDisabled({ timeout: 30_000 });
    await expect(cardOf(page)).toContainText('Needs internet');
    await shooter(page, PHONE_LOOK, 'offline')('1');
    expect(said.asked).toHaveLength(0);
    await page.context().setOffline(false);
    await page.unroute(/\/rest\/v1\/rpc\//);
    await expect(confirm).toBeEnabled({ timeout: 40_000 });
    expect(said.asked).toHaveLength(0);

    said.next = { error: 'SIGN_IN' };
    said.status = 401;
    await confirm.click();
    await see(page.getByLabel('PIN (6 digits)'), { timeout: 15_000 });
  });

  test('a paused gym: the first refused save takes the card away', async ({ page }) => {
    const said = await serveDesk(page);
    const server = await onlineGym(page);
    said.open = true;
    await fresh(page, PHONE_LOOK);
    await page.getByTestId('desk-code-start').click();
    await type(page);
    said.next = { error: 'NOT_ON_LIST' };
    await page.getByTestId('desk-code-confirm').click();
    await page.getByTestId('desk-code-add').click();
    const add = sheet(page, 'Add member');
    await personSteps(add, { name: 'Priya Shah' });
    await noPlanNow(add);
    server.hqStatus = 'suspended';
    await add.getByRole('button', { name: 'Add member' }).click();
    await expect(cardOf(page)).toHaveCount(0, { timeout: 30_000 });
    expect(said.asked).toHaveLength(1);
  });

  test('the front desk has the card too, in Hinglish; "Number verified at the desk by" on the row and on the page', async ({ page, browser }) => {
    const server = await onlineGym(page);
    await addDeskPerson(page);
    const desk = await secondPhone(browser, server);
    const said = await serveDesk(desk);
    said.open = true;
    await signIn(desk, DESK.phone);
    const staff = shooter(desk, PHONE_LOOK, 'staff');
    await fresh(desk, PHONE_LOOK, '/', null, 'hinglish');
    await see(cardOf(desk), { timeout: 15_000 });
    await staff('1-hinglish-at-rest');
    await desk.getByTestId('desk-code-start').click();
    await staff('2-hinglish-form');
    await fresh(desk, PHONE_LOOK);
    await desk.getByTestId('desk-code-start').click();
    await type(desk);
    said.next = { error: 'NOT_ON_LIST' };
    await desk.getByTestId('desk-code-confirm').click();
    await desk.getByTestId('desk-code-add').click();
    const add = sheet(desk, 'Add member');
    await personSteps(add, { name: 'Priya Shah' });
    await noPlanNow(add);
    await add.getByRole('button', { name: 'Add member' }).click();
    await expect(add).toBeHidden();

    // The owner's side: her row and her page name the person at the desk; a member who used WhatsApp has no such line.
    const person = (id, name, phone, more) => ({ member_id: id, name, phone, roster_id: null, joined_at: '2026-10-17T04:20:00Z', last_seen: '2026-10-17T04:25:00Z', orders: 0, spent_p: 0, not_twin_of: [], ...more });
    server.appMembers = [person('app-1', 'Priya Shah', '+919829011003', { confirmed_by: DESK.name }), person('app-2', 'Rohan Verma', '+919829011004', { confirmed_by: null })];
    for (const look of [PHONE_LOOK, LOOKS[3]]) {
      // Only this change's own line: the row's older layout is narrow at 360 px (reported on its own).
      const shot = shooter(page, look, 'owner', '[data-testid="desk-confirmed-by"]');
      await fresh(page, look, '/members/app', null);
      const rows = page.getByRole('main').getByTestId('joined-app-card');
      await see(rows.first(), { timeout: 15_000 });
      await expect(rows.filter({ hasText: 'Priya Shah' })).toContainText(`Number verified at the desk by ${DESK.name}`);
      await expect(rows.filter({ hasText: 'Rohan Verma' })).not.toContainText('Number verified at the desk');
      await shot('1-joined-in-the-app');
      await rows.filter({ hasText: 'Priya Shah' }).click();
      await see(page.getByRole('heading', { name: 'Priya Shah', exact: true }));
      await expect(page.getByTestId('desk-confirmed-by')).toHaveText(`Number verified at the desk by ${DESK.name}`);
      await shot('2-her-page');
    }
    // She verifies with WhatsApp later: the line goes away.
    server.appMembers = [person('app-1', 'Priya Shah', '+919829011003', { confirmed_by: null })];
    await page.reload();
    await see(page.getByRole('heading', { name: 'Priya Shah', exact: true }), { timeout: 15_000 });
    await expect(page.getByTestId('desk-confirmed-by')).toHaveCount(0);
  });

  test('the demo gym: closed; ?desk-code=on opens the card, and nothing leaves the page', async ({ page }) => {
    const calls = [];
    page.on('request', (r) => {
      if (/\/api\/(desk-code|switches)/.test(r.url())) calls.push(r.url());
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./demo');
    await see(page.getByRole('heading', { name: 'Today', level: 1 }), { timeout: 15_000 });
    await expect(cardOf(page)).toHaveCount(0);
    await page.goto('./demo?desk-code=on');
    await see(cardOf(page), { timeout: 15_000 });
    await page.getByTestId('desk-code-start').click();
    await type(page, '99999 99999', '000000');
    await page.getByTestId('desk-code-confirm').click();
    await expect(page.getByTestId('desk-code-error')).toContainText('This number and this code do not match.');
    expect(calls).toEqual([]);
  });
});
