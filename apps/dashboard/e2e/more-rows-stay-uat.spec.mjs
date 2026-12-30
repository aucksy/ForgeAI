// R-1420 (TF-582): the page More and the computer's side menu keep every row in its place while late answers of the
// gym's server are still on their way. Before: "Member messages", "Training progress", "Member questions" and "AI
// Assistant" came in one after the other and pushed the rows below down, so a tap opened the wrong page. The answers are
// held here by hand; the finger goes to the place where the row stood BEFORE they came.
//
//  1. The owner on a new device, on a phone: a tap while the answers wait, and a tap at the old place after them.
//  2. The next visits: a gym without the trainer pages does not get their rows for a moment; a switch-on comes in.
//  3. The front desk: without the Trainer tick, and from the second visit with it.
//  4. A computer's side menu.
//  5. Two branches: "All branches" is there from the first moment, and its page waits for the list; the side menu makes
//     room for the list of branches; the same after a sign-out and a sign-in.
//  6. The AI credits cannot be read: the row stays, and its page says so and has "Try again".
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { BranchNetwork } from './branchNet.mjs';
import { DESK, NOW, NoSuchFunction, OWNER, SIGN_IN_CODE, addDeskPerson, expectFitsPhone, fixClock, installQuestions, installTalk, openApp, secondPhone, see, sheet, signIn, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const LATE = ['owner_ai_wallet', 'owner_talk_count', 'owner_trainer_members', 'owner_question_count', 'owner_branches'];
const LATE_LINKS = ['#/assistant', '#/member-messages', '#/trainer', '#/questions'];
const KEPT = 'forgeai.menu.rows.v1';

const goTo = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);
const heading = (page, name) => page.getByRole('heading', { level: 1, name, exact: true });

/** Holds the late answers until the test lets them go; `asked` says which were asked for. */
async function hold(page) {
  let open;
  const gate = new Promise((done) => {
    open = done;
  });
  const asked = new Set();
  const which = new RegExp(`/rpc/(${LATE.join('|')})$`);
  const wait = async (route) => {
    asked.add(/rpc\/([a-z_]+)/.exec(route.request().url())[1]);
    await gate;
    await route.fallback();
  };
  await page.route(which, wait);
  return {
    asked,
    // The handler stays: taking it away while a call waits makes Playwright send that call on by itself, a second time.
    letGo: () => open(),
  };
}

/** Each row of the menu with its place on the whole page, so also what stands above the menu counts: { '#/shop': 812 }. */
const places = (menu) =>
  menu.evaluate((el) => Object.fromEntries([...el.querySelectorAll('a[href^="#/"]')].map((a) => [a.getAttribute('href'), Math.round(a.getBoundingClientRect().top + window.scrollY)])));

/** The owner's AI credits (0071), as far as the menu needs them. */
function installWallet(server) {
  const ai = { on: true };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn !== 'owner_ai_wallet') return base(fn, args);
    if (!ai.on) throw new NoSuchFunction('Could not find the function public.owner_ai_wallet in the schema cache');
    return { ok: true, balance: 84, free_left: 34, monthly_free: 100, plan: 'pro', low_at: 5, packs: [], recent: [] };
  };
  return ai;
}

/** A gym with all the late parts, 2 messages and 1 question waiting. */
async function fullGym(page) {
  const server = await openApp(page);
  const talk = installTalk(server);
  const qs = installQuestions(server);
  const ai = installWallet(server);
  talk.on = true;
  qs.on = true;
  const at = NOW.getTime() - 3 * 3600_000;
  for (const id of ['q1', 'q2']) talk.threads.push({ id, kind: 'question', anonymous: false, memberId: null, name: 'Asha Verma', phone: '98290 11111', lines: [{ id: `${id}-0`, fromGym: false, who: null, text: 'Is the gym open on Diwali?', at }] });
  qs.list.push({ id: 'a1', name: 'Asha Verma', question: 'Is the 6 am batch full tomorrow?', askedAt: at });
  await startOnlineGym(page);
  return { server, talk, qs, ai };
}

test('the owner on a phone: a tap opens the row that stood there, before and after the late answers', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const { qs, ai } = await fullGym(page);
  const main = page.getByRole('main');

  // 1. A new device: nothing kept, and no answer yet.
  await page.evaluate((k) => localStorage.removeItem(k), KEPT);
  let late = await hold(page);
  await page.reload();
  await see(heading(page, 'Today'), { timeout: 15_000 });
  await goTo(page, '/more');
  await see(heading(page, 'More'));
  await expect.poll(() => late.asked.has('owner_talk_count') && late.asked.has('owner_trainer_members') && late.asked.has('owner_ai_wallet')).toBe(true);
  const before = await places(main);
  for (const href of LATE_LINKS) expect(Object.keys(before)).toContain(href);
  await page.screenshot({ path: `${DIR}/more-rows-1-waiting-360.png`, fullPage: true });

  // A tap while they wait.
  const shop = main.locator('a[href="#/shop"]');
  await see(shop);
  await shop.tap();
  await see(heading(page, 'Shop'));
  await goTo(page, '/more');
  await see(heading(page, 'More'));

  // The finger is on its way to "Shop"; the answers come in; the finger lands where "Shop" stood.
  await shop.evaluate((a) => a.scrollIntoView({ block: 'center' })); // not under the bottom bar
  const box = await shop.boundingBox();
  const invite = await page.getByTestId('invite-fab').boundingBox();
  late.letGo();
  // Counted, not looked at: a look would scroll the page.
  await expect(main.getByRole('link', { name: /^Member messages.*2/ })).toHaveCount(1);
  await expect(main.getByRole('link', { name: /^Member questions.*1/ })).toHaveCount(1);
  expect(await places(main)).toEqual(before);
  // The round Invite button stands where the assistant's button does not come.
  await expect(page.getByRole('button', { name: 'Open the AI Assistant' })).toHaveCount(1);
  expect(await page.getByTestId('invite-fab').boundingBox()).toEqual(invite);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await see(heading(page, 'Shop'));
  late.letGo();

  // 2. A gym whose server has no trainer pages and no AI: this device knows it from the last answer.
  qs.on = false;
  ai.on = false;
  await page.reload();
  await goTo(page, '/more');
  await expect(main.locator('a[href="#/trainer"]')).toHaveCount(0);
  await expect(main.locator('a[href="#/questions"]')).toHaveCount(0);
  late = await hold(page);
  await page.reload();
  await goTo(page, '/more');
  await see(heading(page, 'More'));
  await expect.poll(() => late.asked.has('owner_trainer_members')).toBe(true);
  const short = await places(main);
  expect(Object.keys(short)).toContain('#/member-messages');
  expect(Object.keys(short)).not.toContain('#/trainer');
  expect(Object.keys(short)).not.toContain('#/questions');
  // It is switched on: the row comes with the answer, as every new row does.
  qs.on = true;
  late.letGo();
  await expect(main.locator('a[href="#/trainer"]')).toHaveCount(1);
  await expect(main.locator('a[href="#/questions"]')).toHaveCount(1);
  await expectFitsPhone(page, 'on More');
});

test('the front desk: no trainer rows without the tick, and from the first moment with it', async ({ page, browser }) => {
  const { server, qs } = await fullGym(page);
  await addDeskPerson(page);
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone);
  const main = desk.getByRole('main');
  for (const tick of [false, true]) {
    if (tick) {
      // The owner ticks "Trainer". The desk's next visit learns it; the one after that has the rows at once.
      qs.trainers.add(DESK.name);
      await desk.reload();
      await goTo(desk, '/more');
      await expect(main.locator('a[href="#/questions"]')).toHaveCount(1);
    }
    const late = await hold(desk);
    await desk.reload();
    await goTo(desk, '/more');
    await see(heading(desk, 'More'));
    await expect.poll(() => late.asked.has('owner_talk_count') && late.asked.has('owner_trainer_members')).toBe(true);
    const before = await places(main);
    expect(Object.keys(before)).toContain('#/member-messages');
    expect(Object.keys(before)).not.toContain('#/assistant');
    expect(Object.keys(before).includes('#/trainer')).toBe(tick);
    expect(Object.keys(before).includes('#/questions')).toBe(tick);
    late.letGo();
    await see(main.getByRole('link', { name: /^Member messages.*2/ }));
    if (tick) await see(main.getByRole('link', { name: /^Member questions.*1/ }));
    expect(await places(main)).toEqual(before);
  }
});

test('the side menu of a computer: no row moves', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  await fullGym(page);
  await page.evaluate((k) => localStorage.removeItem(k), KEPT);
  const late = await hold(page);
  await page.reload();
  await see(heading(page, 'Today'), { timeout: 15_000 });
  const menu = page.getByRole('navigation', { name: 'Main' });
  await expect.poll(() => late.asked.has('owner_talk_count') && late.asked.has('owner_trainer_members') && late.asked.has('owner_ai_wallet')).toBe(true);
  const before = await places(menu);
  for (const href of LATE_LINKS) expect(Object.keys(before)).toContain(href);
  await page.screenshot({ path: `${DIR}/more-rows-2-side-menu-1280.png` });
  await menu.locator('a[href="#/shop"]').click();
  await see(heading(page, 'Shop'));
  late.letGo();
  await expect(menu.getByRole('link', { name: /^Member messages.*2/ })).toHaveCount(1);
  await expect(menu.getByRole('link', { name: /^Member questions.*1/ })).toHaveCount(1);
  expect(await places(menu)).toEqual(before);
});

test('two branches: "All branches" keeps its place, and its page waits for the list', async ({ page }) => {
  const net = new BranchNetwork();
  await net.attach(page.context());
  await fixClock(page, NOW);
  await page.goto('./');
  await startOnlineGym(page, { gym: 'Shakti Gym' });
  const main = page.getByRole('main');
  await goTo(page, '/more');
  await see(heading(page, 'More'));
  await expect(main.locator('a[href="#/branches"]')).toHaveCount(0);

  await goTo(page, '/settings');
  await main.getByRole('button', { name: 'Add a branch' }).tap();
  const add = page.getByRole('dialog', { name: 'Add a branch' });
  await add.getByLabel('Branch name').fill('Shakti Gym, Vaishali');
  await add.getByRole('button', { name: 'Add branch' }).tap();
  await expect(add).toBeHidden();
  await goTo(page, '/more');
  await expect(main.locator('a[href="#/branches"]')).toHaveCount(1);

  // The next visit: the row is there before the list, and the page does not say "One branch".
  const late = await hold(page);
  await page.reload();
  await goTo(page, '/more');
  await see(heading(page, 'More'));
  const before = await places(main);
  expect(Object.keys(before)).toContain('#/branches');
  await main.locator('a[href="#/branches"]').tap();
  await see(heading(page, 'All branches'));
  await see(main.getByText('Loading…'));
  await expect(main.getByText('One branch')).toHaveCount(0);
  late.letGo();
  await expect(main).toContainText('Shakti Gym · 2 branches');

  // A computer: the list of branches comes over the side menu, and no row of the menu goes down.
  await page.setViewportSize({ width: 1280, height: 1400 });
  const wide = await hold(page);
  await page.reload();
  const menu = page.getByRole('navigation', { name: 'Main' });
  await see(menu.locator('a[href="#/shop"]'));
  await expect.poll(() => wide.asked.has('owner_branches')).toBe(true);
  await expect(page.getByRole('combobox', { name: 'Branch' })).toHaveCount(0);
  const beside = await places(menu);
  expect(Object.keys(beside)).toContain('#/branches');
  wide.letGo();
  await expect(page.getByRole('combobox', { name: 'Branch' })).toHaveCount(1);
  expect(await places(menu)).toEqual(beside);
  await page.setViewportSize({ width: 390, height: 844 });

  // Sign out and in again on the same page: the list is not known yet, and the row is there.
  await goTo(page, '/settings/people');
  await page.getByRole('button', { name: 'Sign out of this device' }).tap();
  await sheet(page, 'Sign out of this device?').getByRole('button', { name: 'Sign out' }).tap();
  await see(page.getByText('You are signed out of this device.'));
  const again = await hold(page);
  // The made-up branch server knows codes and no PINs: the owner gets a code, as the desk does.
  for (const p of net.first.people.values()) if (p.role === 'owner') p.code = SIGN_IN_CODE;
  await signIn(page, OWNER.phone);
  await goTo(page, '/more');
  await see(heading(page, 'More'));
  await expect(main.locator('a[href="#/branches"]')).toHaveCount(1);
  again.letGo();
  await goTo(page, '/branches');
  await expect(main).toContainText('Shakti Gym · 2 branches');

  // The list cannot be read: the page says so and has a way on.
  const broken = /\/rpc\/owner_branches$/;
  await page.route(broken, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'no answer' }) }));
  await page.reload();
  await see(main.getByText('Your branches did not load'));
  await expectFitsPhone(page, 'on All branches, not loaded');
  await page.screenshot({ path: `${DIR}/more-rows-3-branches-not-loaded-390.png`, fullPage: true });
  await page.unroute(broken);
  await main.getByTestId('branches-try-again').tap();
  await expect(main).toContainText('Shakti Gym · 2 branches');
});

test('the AI credits cannot be read: the row stays, and the page says so', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await fullGym(page);
  const main = page.getByRole('main');
  await goTo(page, '/more');
  await expect(main.locator('a[href="#/assistant"]')).toHaveCount(1);
  const broken = /\/rpc\/owner_ai_wallet$/;
  let tries = 0;
  await page.route(broken, (route) => {
    tries += 1;
    return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'no answer' }) });
  });
  await page.reload();
  await goTo(page, '/more');
  await see(heading(page, 'More'));
  await expect.poll(() => tries).toBeGreaterThan(0);
  const row = main.locator('a[href="#/assistant"]');
  await expect(row).toHaveCount(1);
  await row.tap();
  await see(main.getByText('The AI Assistant did not load'));
  await expectFitsPhone(page, 'on AI Assistant, not loaded');
  await page.screenshot({ path: `${DIR}/more-rows-4-assistant-not-loaded-360.png`, fullPage: true });
  await page.unroute(broken);
  await main.getByTestId('assistant-try-again').tap();
  await expect(main.getByTestId('assistant-try-again')).toHaveCount(0);
  await see(page.getByRole('heading', { level: 1, name: 'AI Assistant' }));
});
