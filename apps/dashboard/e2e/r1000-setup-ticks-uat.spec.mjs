// R-1000 (A-63, owner, 12 Dec 2026) UAT: "Set up your gym" ticks are kept with the gym, not only in the browser that
// ticked them. The pretend server (support.mjs) gets 0155's two calls here, with the same rules as the SQL: ticks only
// add, "link shared" only turns on, "move down" and "Not now" keep the newer change by their own time.
// Pictures: e2e/.results/uat/r1000-*.png (CI keeps them as dashboard-uat-pictures).
//
//  1. Laptop (1366 x 768): a new online gym; Set up your gym; tick "Print the check-in poster" and "Add your logo and
//     colours"; move the page down. The gym server now has them.
//  2. Phone (390 x 844), its own browser storage: the owner signs in; the same two ticks and "moved down" show.
//     Also at double text size.
//  3. Phone: "Show this page at the top of the menu again" (a newer change). Laptop reopens: the page is back on top,
//     and the two ticks stay (a fresh device never undoes a tick).
//  4. Negative: a server without 0155 (PGRST202): ticks still work in this browser, no error shown, asked once only.
//     A second browser then shows the steps undone: that is today's behaviour (the BEFORE picture), and the live one
//     until 0155 is applied.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, NoSuchFunction, OWNER, expectFitsPhone, openApp, secondPhone, see, signIn, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

async function shot(page, name) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${DIR}/r1000-${name}.png`, fullPage: true });
}

const LAPTOP = { viewport: { width: 1366, height: 768 }, isMobile: false };
const HAND = ['brand', 'staff', 'timings', 'poster'];

/** 0155 on the pretend server. `on` false = the server has no 0155 yet (PGRST202). */
function installSetupState(server, { on = true } = {}) {
  const kept = { ticked: [], linkShared: false, hidden: false, hiddenAt: 0, pageNotNow: false, pageNotNowAt: 0 };
  const extra = { kept, saves: 0, reads: 0 };
  const base = server.answer.bind(server);
  const at = (v) => (typeof v === 'number' && v > 0 ? Math.min(Math.floor(v), Date.now()) : 0);
  server.answer = (fn, args) => {
    if (fn === 'owner_setup_state' || fn === 'owner_save_setup_state') {
      server.calls.push(fn);
      if (!on) throw new NoSuchFunction(`Could not find the function public.${fn} in the schema cache`);
      server.checkKey(args.p_key);
      if (fn === 'owner_setup_state') {
        extra.reads += 1;
        return { ...kept, ticked: [...kept.ticked] };
      }
      server.ownerOnly(args.p_key);
      extra.saves += 1;
      const s = args.p_state ?? {};
      kept.ticked = HAND.filter((k) => kept.ticked.includes(k) || (Array.isArray(s.ticked) && s.ticked.includes(k))).sort();
      kept.linkShared = kept.linkShared || s.linkShared === true;
      const h = at(s.hiddenAt);
      if (h > kept.hiddenAt) Object.assign(kept, { hidden: s.hidden === true, hiddenAt: h });
      const p = at(s.pageNotNowAt);
      if (p > kept.pageNotNowAt) Object.assign(kept, { pageNotNow: s.pageNotNow === true, pageNotNowAt: p });
      return { ...kept, ticked: [...kept.ticked] };
    }
    return base(fn, args);
  };
  return extra;
}

const setupPage = (page) => page.goto('./#/setup');
const markDone = (page, step) => page.getByRole('button', { name: `Mark “${step}” as done` });
const doneStep = (page, step) => page.getByRole('button', { name: `${step} (done). Open` });
const POSTER = 'Print the check-in poster';
const LOGO = 'Add your logo and colours';

test.describe('R1000 set-up ticks follow the gym', () => {
  test.use(LAPTOP);

  test('R1000-1 ticked on the laptop, the same on the phone; a newer change on the phone wins', async ({ page, browser }) => {
    const server = await openApp(page);
    server.pinServer = true; // the owner signs in on the phone with his own PIN (0034)
    const setup = installSetupState(server);
    await startOnlineGym(page);
    await setupPage(page);
    await see(markDone(page, POSTER));
    await shot(page, '1-laptop-before');

    await markDone(page, POSTER).click();
    await markDone(page, LOGO).click();
    await page.getByRole('button', { name: 'Move this page to the bottom of the menu' }).click();
    await see(doneStep(page, POSTER));
    await expect.poll(() => setup.kept.ticked).toEqual(['brand', 'poster']);
    await expect.poll(() => setup.kept.hidden).toBe(true);
    await shot(page, '2-laptop-ticked');

    // A phone with its own browser storage: nothing of the laptop's is in it.
    // Its clock starts 10 minutes later (each page's clock runs from where it was set), so its change is the newer.
    const phone = await secondPhone(browser, server, new Date(NOW.getTime() + 10 * 60_000));
    await signIn(phone, OWNER.phone, OWNER.pin);
    await setupPage(phone);
    await see(doneStep(phone, POSTER));
    await see(doneStep(phone, LOGO));
    await see(phone.getByRole('button', { name: 'Show this page at the top of the menu again' }));
    await expectFitsPhone(phone, 'on Set up your gym');
    await shot(phone, '3-phone-same-ticks');
    await phone.evaluate(() => {
      document.documentElement.style.zoom = '2';
    });
    await shot(phone, '4-phone-same-ticks-big-text');
    await phone.evaluate(() => {
      document.documentElement.style.zoom = '';
    });

    // The phone puts the page back on top: newer than the laptop's "move down".
    await phone.getByRole('button', { name: 'Show this page at the top of the menu again' }).click();
    await expect.poll(() => setup.kept.hidden).toBe(false);

    // The laptop opens the admin app again: back on top, both ticks kept.
    await page.reload();
    await setupPage(page);
    await see(page.getByRole('button', { name: 'Move this page to the bottom of the menu' }));
    await see(doneStep(page, POSTER));
    await see(doneStep(page, LOGO));
    await shot(page, '5-laptop-after-phone');
  });

  test('R1000-2 a gym server without 0155: ticks work in this browser, nothing breaks, asked once', async ({ page, browser }) => {
    const server = await openApp(page);
    server.pinServer = true; // the owner signs in on the phone with his own PIN (0034)
    installSetupState(server, { on: false });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await startOnlineGym(page);
    await setupPage(page);
    await markDone(page, POSTER).click();
    await see(doneStep(page, POSTER));
    await page.reload();
    await setupPage(page);
    await see(doneStep(page, POSTER));
    await shot(page, '6-laptop-old-server');
    expect(errors).toEqual([]);
    // Once per app run: never a call on every tick.
    expect(server.calls.filter((c) => c === 'owner_save_setup_state')).toEqual([]);
    expect(server.calls.filter((c) => c === 'owner_setup_state').length).toBeLessThanOrEqual(2);

    // BEFORE (today): the phone does not know the laptop's tick.
    const phone = await secondPhone(browser, server);
    await signIn(phone, OWNER.phone, OWNER.pin);
    await setupPage(phone);
    await see(markDone(phone, POSTER));
    await shot(phone, '0-before-phone-steps-undone');
  });

  // G6 life event "offline" (12 Dec 2026): a tick made with no internet stays on this browser, shows no error, and
  // reaches the gym's copy the next time the admin app opens online; the phone then shows it too.
  test('R1000-3 ticked with no internet: kept here, no error, sent when the app opens online again', async ({ page, browser }) => {
    const server = await openApp(page);
    server.pinServer = true;
    const setup = installSetupState(server);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await startOnlineGym(page);
    await setupPage(page);
    await see(markDone(page, POSTER));

    server.disconnect();
    await markDone(page, POSTER).click();
    await see(doneStep(page, POSTER));
    await shot(page, '7-laptop-offline-ticked');
    expect(setup.kept.ticked).toEqual([]);

    server.reconnect();
    await page.reload();
    await setupPage(page);
    await see(doneStep(page, POSTER));
    await expect.poll(() => setup.kept.ticked).toEqual(['poster']);
    expect(errors).toEqual([]);

    const phone = await secondPhone(browser, server);
    await signIn(phone, OWNER.phone, OWNER.pin);
    await setupPage(phone);
    await see(doneStep(phone, POSTER));
    await shot(phone, '8-phone-after-offline-tick');
  });
});
