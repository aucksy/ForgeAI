// R-1202 (openspec desk-small-truths): small truths at the desk, on the real screens of the gym panel, against the pretend
// gym server. Each test runs on a phone (360 x 800, dark) and on a computer (1280 x 800).
//  - a tab that stands open across an update says so, asks before typed words go, and loads only when our site answers;
//  - a part of the page that did not load is not called a broken file;
//  - another branch opens only when all is sent; a search says when it stops at 50;
//  - no AI credits: Help starts the message, and the assistant is still one tap away;
//  - the pages for members say how many have joined in the app; Gym timings say "Not saved yet".
// Made-up people only. Pictures go to e2e/.results/uat/small-truths-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { BranchNetwork } from './branchNet.mjs';
import { NOW, TODAY, addMember, addPlan, expectFitsPhone, fixClock, membersFile, openApp, openMember, see, sell, sheet, startOnlineGym, toast, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });
// The page's own requests are answered here, so no service worker may stand between.
test.use({ serviceWorkers: 'block' });

const LOOKS = [
  { size: 'phone', theme: 'dark', width: 360, height: 800 },
  { size: 'computer', theme: 'dark', width: 1280, height: 800 },
];
const HOUR_AND_MORE = 76 * 60_000;
const ASK = 'Something on this page is not saved. Reload now? It will be lost.';
const main = (page) => page.getByRole('main');
const line = (page) => page.getByTestId('update-line');
const reloadButton = (page) => page.getByTestId('update-reload');
const reach = (page) => page.getByTestId('app-reach');
const nameOf = (look) => `${look.size}, ${look.theme}`;

async function shot(page, look, name, at) {
  if (at) await see(at);
  await expectFitsPhone(page, `(${name})`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/small-truths-${look.size}-${look.theme}-${name}.png`, animations: 'disabled' });
}

/** Another page of the panel, without a new load. */
async function go(page, path) {
  await page.evaluate((hash) => {
    window.location.hash = hash;
  }, path);
  await see(page.getByRole('heading', { level: 1 }).first(), { timeout: 15_000 });
}

/** The panel's own look every 15 seconds finds no internet: from now on a payment is kept on this device. */
async function knowsOffline(page) {
  await wait(page, 16_000);
  await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 15_000 });
}

/** The page at `path`, loaded new, in this size and these colours. The gym was made on the phone size. */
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

/**
 * Our site as the open tab asks it. `now`: 'same', 'newer' (another script, which is there), 'half' (another script that is
 * answered with a page), 'wifi' (somebody else's page), 'none' (no internet) or 'silent' (it never answers). `asked` counts the questions for "/".
 */
async function site(page) {
  const state = { now: 'same', asked: 0 };
  await page.route(
    (url) => url.pathname === '/',
    async (route) => {
      if (route.request().resourceType() !== 'fetch') return route.fallback();
      state.asked += 1;
      if (state.now === 'none') return route.abort('internetdisconnected');
      if (state.now === 'silent') return undefined; // the question stays open
      if (state.now === 'wifi') return route.fulfill({ status: 200, contentType: 'text/html', body: '<html><title>Free Wi-Fi</title></html>' });
      const response = await route.fetch();
      const html = await response.text();
      const body = state.now === 'same' ? html : html.replace(/(src="\/assets\/[^"]+)(\.js")/, '$1NEXT$2');
      return route.fulfill({ response, body });
    },
  );
  await page.route('**/assets/*NEXT.js', (route) =>
    state.now === 'half'
      ? route.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' })
      : route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }),
  );
  return state;
}

/** A sign on this load of the page: gone after a real reload. */
const mark = (page) => page.evaluate(() => void (window.__thisLoad = true));
const sameLoad = (page) => page.evaluate(() => window.__thisLoad === true);

for (const look of LOOKS) {
  test.describe(`R-1202 ${nameOf(look)}`, () => {
    test.use({ viewport: { width: 360, height: 800 } });

    test('an update while the tab is open: the line, then Reload opens the same page, still signed in', async ({ page }) => {
      await openApp(page);
      const our = await site(page);
      await startOnlineGym(page);
      await fresh(page, look, '/plans');
      await mark(page);
      const asked = [];
      page.on('dialog', (d) => {
        asked.push(d.message());
        void d.accept();
      });

      our.now = 'newer';
      await expect(line(page)).toHaveCount(0);
      await wait(page, HOUR_AND_MORE);
      await expect(line(page)).toContainText('MettleUp was updated. Save what you are doing, then reload this page.');
      await shot(page, look, 'update-line');

      our.now = 'same'; // the new page has the new name
      await reloadButton(page).tap();
      await expect.poll(() => sameLoad(page).catch(() => true), { timeout: 15_000 }).toBe(false);
      await see(page.getByRole('heading', { level: 1, name: 'Plans' }), { timeout: 15_000 });
      await expect(line(page)).toHaveCount(0);
      expect(asked, 'nothing was typed, so nothing is asked').toEqual([]);
    });

    test('something was typed on this page: it asks first; no internet at the tap: no reload', async ({ page }) => {
      const server = await openApp(page);
      server.timingsServer = true;
      const our = await site(page);
      await startOnlineGym(page);
      await fresh(page, look, '/settings/timings');
      await mark(page);
      await main(page).getByRole('button', { name: /^Morning and evening/ }).tap();
      await see(main(page).getByText(/^Not saved yet\. After you save, members see today \(Saturday\):/));
      const closes = main(page).getByLabel('Monday closes', { exact: true });
      await closes.fill('10:30');
      await shot(page, look, 'timings-not-saved', main(page).getByText(/^Not saved yet\./));

      our.now = 'newer';
      await wait(page, HOUR_AND_MORE);
      await see(line(page));
      const asked = [];
      const answers = [false, true, true, true];
      page.on('dialog', (d) => {
        asked.push(d.message());
        void (answers.shift() ? d.accept() : d.dismiss());
      });

      // Cancel: nothing changes.
      await reloadButton(page).tap();
      expect(asked).toEqual([ASK]);
      await expect(closes).toHaveValue('10:30');
      expect(await sameLoad(page)).toBe(true);

      // Yes, but our site does not answer: the page stays, and says why.
      our.now = 'none';
      await reloadButton(page).tap();
      await expect(line(page).getByRole('alert')).toHaveText('The page could not be reloaded. Check the internet and try again.');
      await expect(closes).toHaveValue('10:30');
      expect(await sameLoad(page)).toBe(true);
      await shot(page, look, 'update-no-internet');

      // Our site never answers: after 10 seconds the same words, and the button works again.
      our.now = 'silent';
      await reloadButton(page).tap();
      await expect(reloadButton(page)).toBeDisabled();
      await expect(line(page).getByRole('alert')).toHaveCount(0);
      await wait(page, 10_000);
      await expect(line(page).getByRole('alert')).toHaveText('The page could not be reloaded. Check the internet and try again.');
      await expect(reloadButton(page)).toBeEnabled();
      expect(await sameLoad(page)).toBe(true);

      // The next tap asks our site again, and now it loads.
      our.now = 'same';
      await reloadButton(page).tap();
      await expect.poll(() => sameLoad(page).catch(() => true), { timeout: 15_000 }).toBe(false);
      expect(asked).toHaveLength(4);
    });

    test('work done by taps only: Reload asks for a tapped template, an import under review and an open form', async ({ page }, testInfo) => {
      const server = await openApp(page);
      server.timingsServer = true;
      const our = await site(page);
      await startOnlineGym(page);
      await fresh(page, look, '/settings/timings');
      const asked = [];
      page.on('dialog', (d) => {
        asked.push(d.message());
        void d.dismiss();
      });
      our.now = 'newer';
      await wait(page, HOUR_AND_MORE);
      await see(line(page));
      await mark(page);

      await main(page).getByRole('button', { name: /^Morning and evening/ }).tap();
      await see(main(page).getByText(/^Not saved yet\./));
      await reloadButton(page).tap();
      expect(asked).toEqual([ASK]);

      // A form is open. It covers the line for a finger, so the button is pressed as a keyboard does.
      await go(page, '/members');
      await page.getByRole('button', { name: '+ Add member' }).first().tap();
      const form = sheet(page, 'Add member');
      await see(form);
      await reloadButton(page).dispatchEvent('click');
      expect(asked).toEqual([ASK, ASK]);
      await see(form);

      // A list is under review: nothing typed. While it is saved, the button is grey.
      await fresh(page, look, '/members/import');
      await wait(page, HOUR_AND_MORE);
      await see(line(page));
      await mark(page);
      const chooser = page.waitForEvent('filechooser');
      await main(page).getByRole('button', { name: 'Choose file' }).tap();
      await (await chooser).setFiles(await membersFile(testInfo, 'members.csv', 2));
      const add = main(page).getByRole('button', { name: 'Add 2 members' });
      await see(add, { timeout: 15_000 });
      await reloadButton(page).tap();
      expect(asked).toEqual([ASK, ASK, ASK]);
      let letGo = () => undefined;
      const held = new Promise((r) => (letGo = r));
      await page.route(/\/rest\/v1\/rpc\/crm_push/, async (route) => {
        await held;
        await route.fallback();
      });
      await add.tap();
      await expect(reloadButton(page)).toBeDisabled();
      letGo();
      await expect(reloadButton(page)).toBeEnabled({ timeout: 20_000 });
      await expect.poll(() => server.rows('member').length).toBe(2);
      expect(await sameLoad(page)).toBe(true);
    });

    test('typing alone asks, and so does a colour picked in Branding; after Save nothing is asked', async ({ page }) => {
      await openApp(page);
      const our = await site(page);
      await startOnlineGym(page);
      await fresh(page, look, '/settings');
      our.now = 'newer';
      await wait(page, HOUR_AND_MORE);
      await see(line(page));
      await mark(page);
      const asked = [];
      page.on('dialog', (d) => {
        asked.push(d.message());
        void d.dismiss();
      });

      // Settings does not say by itself that it holds work, so only the typing makes the question.
      const gstin = main(page).getByLabel('GSTIN (optional)');
      await gstin.fill('08ABC');
      await reloadButton(page).tap();
      expect(asked).toEqual([ASK]);
      await expect(gstin).toHaveValue('08ABC');
      expect(await sameLoad(page)).toBe(true);

      // A colour is picked. Only "change" is sent, not "input": so nothing counts as typed, and Branding itself must say it.
      await go(page, '/settings/branding');
      const picker = main(page).getByLabel('Your brand colour: picker');
      await see(picker, { timeout: 15_000 });
      await picker.evaluate((el) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '#15803d');
        el.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const code = main(page).getByRole('textbox', { name: 'Your brand colour', exact: true });
      await expect(code).toHaveValue('#15803D');
      await reloadButton(page).tap();
      expect(asked).toEqual([ASK, ASK]);
      await expect(code).toHaveValue('#15803D');
      expect(await sameLoad(page)).toBe(true);

      // Saved: the page loads new, with no question.
      const save = main(page).getByRole('button', { name: 'Save', exact: true });
      await save.tap();
      await expect(save).toBeDisabled();
      await expect(save).toHaveText('Save');
      our.now = 'same';
      await reloadButton(page).tap();
      await expect.poll(() => sameLoad(page).catch(() => true), { timeout: 15_000 }).toBe(false);
      expect(asked).toHaveLength(2);
    });

    test('a payment waits, then Reload: it is still there and is sent once', async ({ page }) => {
      const server = await openApp(page);
      const our = await site(page);
      await startOnlineGym(page);
      await addPlan(page, { name: 'Monthly', price: '1500' });
      await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
      await sell(page, { received: '500' });
      await expect.poll(() => server.records.has('enquiry:deskseries-1'), { timeout: 20_000 }).toBe(true);
      await page.context().setOffline(true);
      server.disconnect();
      await knowsOffline(page);
      await page.getByRole('button', { name: 'Collect payment' }).first().tap();
      const pay = sheet(page, 'Collect payment');
      await pay.getByLabel('Amount received').fill('1000');
      await pay.getByRole('button', { name: 'Save payment' }).tap();
      await expect(pay).toBeHidden({ timeout: 25_000 });
      server.hqStatus = 'suspended'; // the internet is back, and the server takes nothing yet
      await page.context().setOffline(false);
      server.reconnect();
      const sending = page.getByText('Sending 1 saved on this device');
      await see(sending, { timeout: 25_000 });
      await page.setViewportSize({ width: look.width, height: look.height });

      const asked = [];
      page.on('dialog', (d) => {
        asked.push(d.message());
        void d.accept();
      });
      our.now = 'newer';
      await wait(page, HOUR_AND_MORE);
      await see(line(page));
      await mark(page);
      our.now = 'same';
      await reloadButton(page).tap();
      await expect.poll(() => sameLoad(page).catch(() => true), { timeout: 15_000 }).toBe(false);
      expect(asked, 'the saved form is closed, so nothing is asked').toEqual([]);
      await see(sending, { timeout: 25_000 });
      server.hqStatus = 'active';
      const paid = () => server.rows('payment').filter((p) => p.amountP === 100_000);
      await expect.poll(() => paid().length, { timeout: 25_000 }).toBe(1);
      await expect(sending).toHaveCount(0, { timeout: 25_000 });
      expect(paid()).toHaveLength(1);
    });

    test('no update, a script that is not there yet, a Wi-Fi page: no line, and few questions', async ({ page }) => {
      await openApp(page);
      const our = await site(page);
      await startOnlineGym(page);
      await fresh(page, look, '/plans');
      const before = our.asked;
      for (let i = 0; i < 5; i += 1) {
        await wait(page, 61 * 60_000);
        await expect(line(page)).toHaveCount(0);
      }
      await expect.poll(() => our.asked - before).toBeGreaterThan(0);
      expect(our.asked - before).toBeLessThanOrEqual(5);

      for (const now of ['half', 'wifi', 'none']) {
        our.now = now;
        const was = our.asked;
        await wait(page, HOUR_AND_MORE);
        await expect.poll(() => our.asked, { message: `${now}: our site was asked` }).toBeGreaterThan(was);
        await wait(page, 1_000);
        await expect(line(page), now).toHaveCount(0);
      }
    });

    test('a part of the page does not load: the file is not blamed, and Reload is there', async ({ page }) => {
      await openApp(page);
      await site(page);
      await startOnlineGym(page);
      // An old .xls by its first letters, and damaged after them.
      const buffer = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(1_000)]);
      const pick = async () => {
        const chooser = page.waitForEvent('filechooser');
        await main(page).getByRole('button', { name: 'Choose file' }).tap();
        await (await chooser).setFiles({ name: 'members.xls', mimeType: 'application/vnd.ms-excel', buffer });
      };
      const banner = main(page).getByRole('alert');

      // The part gets no answer.
      await page.route('**/assets/xlsx-*.js', (route) => route.abort('internetdisconnected'));
      await fresh(page, look, '/members/import');
      await pick();
      await expect(banner.first()).toContainText('This is not about your file. A part of this page did not load. Check the internet, reload this page, then pick the file again.');
      await see(reloadButton(page));
      await shot(page, look, 'import-part-failed', banner);

      // The part is answered with a page (what our site does for a file that is gone).
      await page.unroute('**/assets/xlsx-*.js');
      await page.route('**/assets/xlsx-*.js', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<html></html>' }));
      await fresh(page, look, '/settings/data');
      await main(page).getByRole('button', { name: 'Download all your gym’s data' }).tap();
      const note = main(page).getByText('The file was not made, because a part of this page did not load. Check the internet, reload this page, then try again.');
      await see(note);
      await see(reloadButton(page));
      await expect(main(page)).toContainText('Not downloaded from this browser yet.');
      await shot(page, look, 'download-part-failed', note);

      // still works: a broken file is still called a broken file (the part loads now).
      await page.unroute('**/assets/xlsx-*.js');
      await fresh(page, look, '/members/import');
      await pick();
      await expect(banner.first()).toContainText('We couldn’t read that file.');
      await expect(reloadButton(page)).toHaveCount(0);
    });

    test('the internet drops while the last due is saved: the sheet says so, not "no dues"', async ({ page }) => {
      const server = await openApp(page);
      await startOnlineGym(page);
      await addPlan(page, { name: 'Monthly', price: '1500' });
      await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
      await sell(page, { received: '500' });
      await expect.poll(() => server.records.has('enquiry:deskseries-1'), { timeout: 20_000 }).toBe(true);
      await page.setViewportSize({ width: look.width, height: look.height });
      await page.getByRole('button', { name: 'Collect payment' }).first().tap();
      const pay = sheet(page, 'Collect payment');
      await pay.getByLabel('Amount received').fill('1000');
      server.disconnect();
      await pay.getByRole('button', { name: 'Save payment' }).tap();
      const said = pay.getByText('The internet dropped while saving', { exact: false });
      await see(said, { timeout: 25_000 });
      await expect(said).toContainText('Don\'t take this payment again');
      await expect(pay.getByText('owes nothing now', { exact: false })).toHaveCount(0);
      await shot(page, look, 'payment-dropped', said);
      // It is sent once, by itself, when the internet is back.
      await pay.getByRole('button', { name: 'Close' }).tap();
      server.reconnect();
      await wait(page, 16_000);
      await expect.poll(() => server.rows('payment').filter((p) => p.amountP === 100_000).length, { timeout: 25_000 }).toBe(1);
    });

    test('another branch opens only when all is sent; a search with many finds says so', async ({ page }) => {
      const net = new BranchNetwork();
      await net.attach(page.context());
      let offline = false;
      await page.route(/\/rest\/v1\/rpc\//, (route) => (offline ? route.abort('internetdisconnected') : route.fallback()));
      await fixClock(page, NOW);
      await page.goto('./');
      await startOnlineGym(page, { gym: 'Shakti Gym' });
      await addPlan(page, { name: 'Monthly', price: '1500' });
      await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
      await sell(page, { received: '500' });
      const first = net.servers[0];
      await expect.poll(() => first.records.has('enquiry:deskseries-1'), { timeout: 20_000 }).toBe(true);

      const addBranch = async (name) => {
        await go(page, '/settings');
        const button = main(page).getByRole('button', { name: 'Add a branch' });
        await see(button);
        await button.tap();
        const s = sheet(page, 'Add a branch');
        await s.getByLabel('Branch name').fill(name);
        await s.getByRole('button', { name: 'Add branch' }).tap();
        await expect(s).toBeHidden();
      };
      await addBranch('Shakti Gym, Vaishali');
      await expect(page.getByTestId('branch-open-new')).toBeEnabled();

      // A payment is taken without internet. Then the internet is back, and the server takes nothing yet.
      await openMember(page, 'Asha Verma');
      offline = true;
      await page.context().setOffline(true);
      await knowsOffline(page);
      await page.getByRole('button', { name: 'Collect payment' }).first().tap();
      const pay = sheet(page, 'Collect payment');
      await pay.getByLabel('Amount received').fill('1000');
      await pay.getByRole('button', { name: 'Save payment' }).tap();
      await expect(pay).toBeHidden({ timeout: 25_000 });
      first.hqStatus = 'suspended';
      offline = false;
      await page.context().setOffline(false);
      await see(page.getByText('Internet is back. Sending 1 saved on this device'), { timeout: 25_000 });
      await page.setViewportSize({ width: look.width, height: look.height });
      await page.evaluate((mode) => {
        document.documentElement.dataset.theme = mode;
      }, look.theme);

      await go(page, '/branches');
      const waits = page.getByTestId('branches-wait');
      const words = 'Another branch opens when everything saved on this device is sent.';
      await expect(waits).toHaveText(words);
      await expect(page.getByText(words)).toHaveCount(1); // the list at the top does not say it again here
      await expect(page.getByTestId('branch-open')).toBeDisabled();
      await shot(page, look, 'branches-wait', waits);

      // A member of this branch still opens.
      await main(page).getByPlaceholder('Name or mobile number').fill('asha');
      await main(page).getByRole('button', { name: 'Open Asha Verma in Shakti Gym' }).last().tap();
      await see(page.getByRole('heading', { name: 'Asha Verma' }).first());

      // A branch that was just added waits too.
      await addBranch('Shakti Gym, Sodala');
      const openNew = page.getByTestId('branch-open-new');
      await expect(openNew).toBeDisabled();
      await see(main(page).getByText(words));
      await shot(page, look, 'branch-added-wait', openNew);

      // All is sent: it opens again by itself, with no reload.
      first.hqStatus = 'active';
      await wait(page, 61_000); // the panel tries again by itself, at most a minute later
      await expect(openNew).toBeEnabled({ timeout: 25_000 });
      expect(first.rows('payment').filter((p) => p.amountP === 100_000)).toHaveLength(1);

      // 50 finds: no line. 51: the line, and still 50 rows.
      const base = [...first.records.values()].find((r) => r.k === 'member');
      const more = (from, to) => {
        first.version += 1;
        for (let i = from; i <= to; i += 1) {
          const id = `zoya-${i}`;
          first.records.set(`member:${id}`, { ...base, id, ver: first.version, d: { ...base.d, id, fullName: `Zoya Sample ${i}`, phone: `+9198291${String(10_000 + i)}` } });
        }
      };
      const search = async () => {
        await fresh(page, look, '/branches');
        await expect(waits).toHaveCount(0);
        await main(page).getByPlaceholder('Name or mobile number').fill('zoya');
        await expect(main(page).getByRole('button', { name: /^Open Zoya Sample/ })).toHaveCount(50, { timeout: 20_000 });
      };
      const fifty = main(page).getByText('Showing the first 50. Type more of the name or number.');
      more(1, 50);
      await search();
      await expect(fifty).toHaveCount(0);
      more(51, 51);
      await search();
      await see(fifty);
      await shot(page, look, 'branches-first-50', fifty);

      await page.getByTestId('branch-open').first().tap();
      await see(page.getByRole('heading', { name: 'Today', exact: true }), { timeout: 15_000 });
    });

    test('no internet after "Add branch": Open is grey with "Needs internet", and no line about sending', async ({ page }) => {
      const net = new BranchNetwork();
      await net.attach(page.context());
      await fixClock(page, NOW);
      await page.goto('./');
      await startOnlineGym(page, { gym: 'Shakti Gym' });
      await fresh(page, look, '/settings');
      await main(page).getByRole('button', { name: 'Add a branch' }).tap();
      const s = sheet(page, 'Add a branch');
      await s.getByLabel('Branch name').fill('Shakti Gym, Vaishali');
      await s.getByRole('button', { name: 'Add branch' }).tap();
      await expect(s).toBeHidden();
      const openNew = page.getByTestId('branch-open-new');
      await expect(openNew).toBeEnabled();
      const added = main(page).getByRole('status').filter({ hasText: 'Shakti Gym, Vaishali is added.' });
      await expect(added).not.toContainText('Needs internet');

      await page.route(/\/rest\/v1\/rpc\//, (route) => route.abort('internetdisconnected'));
      await page.context().setOffline(true);
      await knowsOffline(page);
      await expect(openNew).toBeDisabled();
      await expect(added).toContainText('Needs internet');
      await expect(page.getByText('Another branch opens when everything saved on this device is sent.')).toHaveCount(0);
      await shot(page, look, 'branch-added-offline', openNew);
    });

    test('no AI credits: Help starts the message, and the assistant is still there', async ({ page }) => {
      await openApp(page);
      const sent = [];
      await page.route('**/api/help', (route) => {
        sent.push(route.request().postDataJSON().text);
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            id: sent.length,
            answer: 'Your gym has no AI credits left, so this answer is from the help pages. To get more, write to us here how many credits you want. We read every message and reply as soon as we can.',
            ai: false,
            credits: 'no_credits',
          }),
        });
      });
      await startOnlineGym(page);
      await fresh(page, look, '/feedback');
      const box = page.getByLabel('Your message');
      const send = page.getByRole('button', { name: 'Send', exact: true });
      await box.fill('Can I sell a plan on credit?');
      await send.tap();
      const ask = page.getByTestId('credits-ask');
      const assistant = main(page).getByRole('button', { name: 'Open AI Assistant' });
      await expect(ask).toHaveText('Ask for credits');
      await see(assistant);
      await shot(page, look, 'help-ask-for-credits', ask);

      await ask.tap();
      const start = 'Please add AI credits to our gym. How many we want: ';
      await expect(box).toHaveValue(start);
      await expect(box).toBeFocused();
      expect(sent, 'the tap sends nothing').toHaveLength(1);

      await box.fill(`${start}100`);
      await send.tap();
      await see(main(page).getByText('We have your message about AI credits.'));
      await expect(main(page).getByRole('status').filter({ hasText: 'We have your message about AI credits.' })).not.toContainText('To get more, write to us here');
      await expect(ask).toHaveCount(0);
      await see(assistant);
      expect(sent).toEqual(['Can I sell a plan on credit?', `${start}100`]);
      await shot(page, look, 'help-credits-asked', assistant);
    });

    test('the pages for members say how many have joined in the app', async ({ page }) => {
      const server = await openApp(page);
      server.timingsServer = true;
      server.reminderServer = true;
      const day = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
      const challenge = (id, title, status, from, to) => ({
        id, title, status, measure: 'workouts', goal: 12, startsOn: day(from), endsOn: day(to), prizeDays: 7, createdByName: 'Ramesh Sharma', createdAt: NOW.getTime(), cancelledAt: null, entrants: 0, hitters: [],
      });
      await page.route(/\/rest\/v1\/rpc\/owner_challenges/, (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ canEdit: true, autoRewards: true, challenges: [challenge('c1', 'October goal', 'running', -5, 10), challenge('c2', 'November goal', 'upcoming', 15, 40)] }),
        }),
      );
      await startOnlineGym(page);
      const people = (n) =>
        Array.from({ length: n }, (_, i) => ({ member_id: `app-${i}`, name: `Sample Person ${i}`, phone: `+9198292${10_000 + i}`, joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 }));
      const NOBODY = 'Nobody has joined your gym in the MettleUp app yet, so nobody sees this now. To bring members in, open “Invite members” (on a phone, it is under More).';
      const JOINED = { 1: '1 member has joined your gym in the MettleUp app.', 12: '12 members have joined your gym in the MettleUp app.' };
      const PAGES = [
        ['branding', '/settings/branding', 'They can see this.'],
        ['timings', '/settings/timings', 'They will see this after you save.'],
        ['challenges', '/challenges', 'They can see this.'],
        ['reminders', '/messages', 'They get these if reminders are on in their app.'],
      ];
      const openPage = async (path) => {
        await fresh(page, look, path);
        if (path === '/messages') await page.getByRole('group', { name: 'Section' }).getByRole('button', { name: 'Reminders' }).tap();
      };
      for (const [name, path, second] of PAGES) {
        for (const n of [0, 1, 12]) {
          server.appMembers = people(n);
          await openPage(path);
          await expect(reach(page), `${name}, ${n}`).toHaveCount(1, { timeout: 15_000 });
          await expect(reach(page)).toHaveText(n === 0 ? (name === 'reminders' ? NOBODY.replace('sees this', 'gets these') : NOBODY) : `${JOINED[n]} ${second}`);
          if (n !== 1) await shot(page, look, `reach-${name}-${n}`, reach(page));
        }
      }

      // The list cannot be read: no line, never "Nobody".
      await page.route(/\/rest\/v1\/rpc\/owner_app_members/, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' }));
      for (const [name, path] of PAGES) {
        const read = page.waitForResponse(/owner_app_members/);
        await openPage(path);
        await read;
        await wait(page, 1_000);
        await expect(reach(page), `${name}, no answer`).toHaveCount(0);
      }
    });
  });
}

test('R-1202 the update line in light colours and in Hinglish', async ({ page }) => {
  await openApp(page);
  const our = await site(page);
  await startOnlineGym(page);
  for (const [look, lang, words] of [
    [{ ...LOOKS[0], theme: 'light' }, 'en', 'MettleUp was updated.'],
    [{ ...LOOKS[1], theme: 'light' }, 'en', 'MettleUp was updated.'],
    [LOOKS[0], 'hinglish', 'MettleUp ka naya version aa gaya hai.'],
  ]) {
    our.now = 'same';
    await fresh(page, look, '/plans', { lang });
    our.now = 'newer';
    await wait(page, HOUR_AND_MORE);
    await expect(line(page)).toContainText(words);
    await shot(page, look, `update-line-${lang}`);
  }
});

test('R-1202 the sign-in page shows the update line; the demo gym never asks and never shows it', async ({ page }) => {
  await openApp(page);
  const our = await site(page);
  our.now = 'newer';
  await wait(page, HOUR_AND_MORE);
  await see(line(page));
  await see(page.getByRole('button', { name: 'Start demo' }));

  await page.goto('./demo');
  await see(page.getByRole('heading', { name: 'Today', exact: true }), { timeout: 30_000 });
  const before = our.asked;
  await wait(page, HOUR_AND_MORE);
  await expect(line(page)).toHaveCount(0);
  expect(our.asked).toBe(before);
});

test('R-1202 timings: after the save the page says what members see right now', async ({ page }) => {
  const server = await openApp(page);
  server.timingsServer = true;
  await startOnlineGym(page);
  await go(page, '/settings/timings');
  await main(page).getByRole('button', { name: /^Morning and evening/ }).tap();
  await main(page).getByRole('button', { name: 'Save and show members' }).tap();
  await expect(toast(page)).toContainText('Gym timings saved.');
  const now = main(page).getByText(/^Right now members see:/);
  await expect(now).toContainText('Open now · closes 11:00 am');
  // Changed, then changed back: the saved words again.
  const closes = main(page).getByLabel('Monday closes', { exact: true });
  await closes.fill('10:30');
  await see(main(page).getByText(/^Not saved yet\./));
  await closes.fill('11:00');
  await see(now);
  await expect(main(page).getByText(/^Not saved yet\./)).toHaveCount(0);
});
