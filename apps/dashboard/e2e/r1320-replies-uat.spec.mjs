// R-1320 (plan openspec/changes/replies-reach-the-person): a person's questions to MettleUp and our replies follow the
// person to every device, and the bell says that we replied. UAT on the real panel screens with the pretend server; the
// help box is support.mjs installHelpBox (the rules of deploy/panel/help.js, whose own tests are deploy/panel/help.test.mjs).
// Each test has the name of its scenario in specs/help-replies-panel/spec.md. The desk computer is the test's own page
// (360 x 800 or 1280 x 900). Pictures go to e2e/.results/uat/r1320-<size>-<state>.png:
//   dot-alone, bell-line, reply-open, no-dot, second-device, dot-beside-number, two-replies, desk-empty, read-before
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import {
  addDeskPerson,
  browserOnlyGym,
  DESK,
  expectFitsPhone,
  expectNothingPastScreen,
  installAlertInbox,
  installHelpBox,
  NOW,
  openApp,
  OWNER,
  secondPhone,
  see,
  setClock,
  settle,
  sheet,
  SIGN_IN_CODE,
  signIn,
  startDemo,
  startOnlineGym,
  typeSignIn,
  wait,
} from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const SIZES = { phone: { width: 360, height: 800 }, computer: { width: 1280, height: 900 } };
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const EMPTY = 'Questions you send to MettleUp show here, with their answers.';
const EMPTY_NO_SIGN_IN = 'Questions you send from this browser show here, with their answers.';
const OWNERS = 'How do I change the fees of my gym for members who joined before this year?';
const QUICK = 'Open More, then Plans, and tap the plan to change its price.';
const REPLY = 'Yes. Members who joined before keep their old price until they renew.';
const REPLY_2 = 'One more thing: you can also change the price for one member on their page.';
const SAID = '. The MettleUp team replied to you';

const bellOf = (page) => page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications/ }));
const panelOf = (page) => page.getByRole('dialog', { name: 'Notifications' });
const newsDot = (page) => page.locator('[data-bell-news-dot]');
const replyDot = (page) => page.locator('[data-bell-reply-dot]');
const newTags = (page) => page.getByTestId('team-reply').getByText('New', { exact: true });
const bellSays = (page, name) => expect(bellOf(page)).toHaveAttribute('aria-label', name, { timeout: 15_000 });

const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, `#${path}`);

/** Every help key of a person in both browser stores (names only; the read marks hold no person). */
const helpKeys = (page) =>
  page.evaluate(() =>
    [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter((k) => /^mettleup_(help_questions|feedback_sender)/.test(k)),
  );

/** Do `step`, then wait until the panel has one more list from the server and has handled it. */
async function withList(page, box, step) {
  const had = box.lists;
  await step();
  await expect.poll(() => box.lists, { timeout: 15_000 }).toBeGreaterThan(had);
  await settle(page);
}

/** "Help and feedback", with this person's list read again. */
async function openHelp(page, box) {
  await withList(page, box, () => go(page, '/feedback'));
  await see(page.getByRole('heading', { name: 'Your questions', exact: true }));
}

/** Another page, so that the Help page does not read a reply that comes now. */
async function openToday(page) {
  await go(page, '/');
  await see(page.getByRole('heading', { name: 'Today', exact: true }));
}

async function ask(page, text) {
  await page.getByLabel('Your message').fill(text);
  await page.getByRole('button', { name: 'Send', exact: true }).tap();
  await expect(page.getByLabel('Your message')).toHaveValue('');
  await see(page.getByText(text, { exact: true }));
}

async function signOut(page) {
  await go(page, '/settings/people');
  await page.getByRole('button', { name: 'Sign out of this device' }).tap();
  await sheet(page, 'Sign out of this device?').getByRole('button', { name: 'Sign out' }).tap();
  await see(page.getByText('You are signed out of this device.'));
}

/**
 * The person scrolls to the reply and reads it: the reply stands in the middle of the screen. see() stops as soon as the
 * reply is inside the window, and on a small phone its words can then still be behind the bar at the bottom; the panel is
 * right not to count that as read (26 Dec 2026).
 */
async function readReply(reply) {
  await see(reply);
  await reply.evaluate((el) => el.scrollIntoView({ block: 'center' }));
}

/** A gym with no person signed in: a reply gives the bell no dot of a reply, and no line when it is open. */
async function bellSaysNothingOfReply(page) {
  await expect(replyDot(page)).toHaveCount(0);
  await bellOf(page).tap();
  await see(panelOf(page));
  await expect(panelOf(page).getByText('The MettleUp team replied to your question')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(panelOf(page)).toHaveCount(0);
}

/** The bell has no dot, no number and no line about a reply. */
async function bellIsQuiet(page) {
  await bellSays(page, 'Notifications');
  await expect(newsDot(page)).toHaveCount(0);
  await expect(replyDot(page)).toHaveCount(0);
}

/** An online gym with the help box, and an empty list of gym jobs from the server; the owner has asked nothing yet. */
async function gym(page, { desk = false } = {}) {
  const server = await openApp(page);
  server.pinServer = true; // the owner signs in again with a PIN
  const inbox = installAlertInbox(server);
  inbox.on = true;
  const box = installHelpBox(server);
  box.answer = QUICK;
  await box.attach(page.context());
  await startOnlineGym(page);
  if (desk) await addDeskPerson(page);
  return { server, inbox, box };
}

for (const [size, viewport] of Object.entries(SIZES)) {
  const shot = async (page, state, full = false) => {
    if (size === 'phone') await expectFitsPhone(page, state);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${DIR}/r1320-${size}-${state}.png`, fullPage: full });
  };

  test(`R-1320 second device; reply while the panel is open; only the bell was opened; read the reply (${size})`, async ({ page, browser }) => {
    const { server, box } = await gym(page);
    await page.setViewportSize(viewport);
    await openHelp(page, box);
    await see(page.getByText(EMPTY, { exact: true }));
    await ask(page, OWNERS);
    // HQ sees which gym asks.
    expect(box.sent[0].gym).toBe(server.gym.joinCode);
    await openToday(page);
    await bellIsQuiet(page);

    // The second device: the question and the quick answer are there, before any reply.
    const second = await secondPhone(browser, server);
    await box.attach(second.context());
    if (size === 'computer') await second.setViewportSize(SIZES.phone);
    await signIn(second, OWNER.phone, OWNER.pin);
    await openHelp(second, box);
    await see(second.getByText(OWNERS, { exact: true }));
    await see(second.getByText(QUICK, { exact: true }));
    await expect(second.getByTestId('team-reply')).toHaveCount(0);
    await openToday(second);

    // HQ replies while the panel stays open: at most 15 minutes later the bell shows it.
    box.reply(OWNERS, REPLY);
    await withList(page, box, () => wait(page, 15 * MIN + 1_000));
    await bellSays(page, `Notifications${SAID}`);
    await expect(newsDot(page)).toHaveCount(1);
    await expect(replyDot(page)).toHaveCount(0);
    await shot(page, 'dot-alone');

    await bellOf(page).tap();
    const line = panelOf(page).getByTestId('bell-reply');
    await see(line);
    await expect(line).toHaveCount(1);
    await expect(line).toContainText('The MettleUp team replied to your question');
    await expect(line).toContainText(OWNERS);
    await expect(line).toContainText('17 Oct 2026');
    await expect(line).toContainText('New');
    await expect(panelOf(page).getByRole('heading', { name: /^From MettleUp\s*1$/ })).toHaveCount(1);
    await expect(line.getByTestId('bell-read-reply')).toContainText('Read the reply');
    await expectNothingPastScreen(page, 'the bell with a reply', { scope: '[data-testid="bell-reply"]' });
    await shot(page, 'bell-line');

    // Only the bell was opened: the line stays until the reply is read.
    await page.keyboard.press('Escape');
    await expect(panelOf(page)).toHaveCount(0);
    await bellSays(page, `Notifications${SAID}`);
    await bellOf(page).tap();
    await see(line);

    await line.getByTestId('bell-read-reply').tap();
    await expect(panelOf(page)).toHaveCount(0);
    // The page opens at the reply itself: nobody has to look for it below the message box and the videos.
    const reply = page.getByTestId('team-reply').filter({ hasText: REPLY });
    await expect(reply).toBeInViewport({ ratio: 1, timeout: 15_000 }); // in-view
    await shot(page, 'opens-at-the-reply');
    await see(page.getByRole('heading', { name: 'Your questions', exact: true }));
    await see(reply);
    await expect(newTags(page)).toHaveCount(1);
    await shot(page, 'reply-open', true);

    // Read: the dot and the line are gone, also on another page and in the open bell.
    await bellIsQuiet(page);
    await openToday(page);
    await bellIsQuiet(page);
    await shot(page, 'no-dot');
    await bellOf(page).tap();
    await see(panelOf(page));
    await expect(page.getByTestId('bell-reply')).toHaveCount(0);

    // The second device tells of it too, and shows the question, the quick answer and the reply.
    await withList(second, box, () => second.reload());
    await bellSays(second, `Notifications${SAID}`);
    await openHelp(second, box);
    await see(second.getByText(OWNERS, { exact: true }));
    await see(second.getByText(QUICK, { exact: true }));
    await see(second.getByTestId('team-reply').filter({ hasText: REPLY }));
    await second.waitForTimeout(300);
    await second.screenshot({ path: `${DIR}/r1320-${size}-second-device.png`, fullPage: true });
  });

  test(`R-1320 reply while gym alerts wait; still works: the bell's number is the gym's number (${size})`, async ({ page }) => {
    const { inbox, box } = await gym(page);
    await page.setViewportSize(viewport);
    await openHelp(page, box);
    await ask(page, OWNERS);
    await openToday(page);
    const at = NOW.getTime() - 5 * MIN;
    inbox.list.push(
      { id: 'pl1', kind: 'phone_link', line: 'Ravi typed his number at the check-in poster. Confirm it on Today.', route: '/', at, urgent: true },
      { id: 'pr1', kind: 'plan_request', line: 'Sunil asked to pause his plan for 10 days. Approve it on Today.', route: '/', at },
    );
    await withList(page, box, () => page.reload());
    await bellSays(page, 'Notifications, 2 waiting for you');
    await expect(replyDot(page)).toHaveCount(0);

    box.reply(OWNERS, REPLY);
    await withList(page, box, () => page.reload());
    await bellSays(page, `Notifications, 2 waiting for you${SAID}`);
    await expect(replyDot(page)).toHaveCount(1);
    await expect(newsDot(page)).toHaveCount(0);
    // Both can be seen: the dot stands on the bell, left of the number.
    const number = bellOf(page).getByText('2', { exact: true });
    await see(number);
    const dotAt = await replyDot(page).boundingBox();
    const numberAt = await number.boundingBox();
    expect(dotAt.width).toBeGreaterThanOrEqual(8);
    expect(dotAt.x + dotAt.width, 'the dot is left of the number').toBeLessThan(numberAt.x);
    await shot(page, 'dot-beside-number');

    await bellOf(page).tap();
    await panelOf(page).getByTestId('bell-read-reply').tap();
    await expect(page.getByTestId('team-reply').filter({ hasText: REPLY })).toBeInViewport({ timeout: 15_000 }); // in-view
    await bellSays(page, 'Notifications, 2 waiting for you');
    await expect(replyDot(page)).toHaveCount(0);
  });

  // Fresh review, 25 Dec 2026: the page went to its top and the reply was not shown; and on a computer a reply at the
  // very top of the window never counted as read. The older questions below it let the page scroll that far.
  test(`R-1320 read the reply while the page is open already (${size})`, async ({ page }) => {
    const { box } = await gym(page);
    // A low laptop window: the reply is below the first screen.
    await page.setViewportSize(size === 'computer' ? { width: 1280, height: 700 } : viewport);
    await openHelp(page, box);
    for (const n of [1, 2, 3, 4, 5]) await ask(page, `Older question ${n}`);
    await ask(page, OWNERS);
    for (const n of [1, 2, 3]) await ask(page, `Newer question ${n}`);
    await page.evaluate(() => window.scrollTo(0, 0));
    box.reply(OWNERS, REPLY);
    await withList(page, box, () => wait(page, 15 * MIN + 1_000));
    const reply = page.getByTestId('team-reply').filter({ hasText: REPLY });
    await expect(reply).toHaveCount(1);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(reply).not.toBeInViewport(); // in-view
    await bellSays(page, `Notifications${SAID}`);
    await bellOf(page).tap();
    await panelOf(page).getByTestId('bell-read-reply').tap();
    await expect(panelOf(page)).toHaveCount(0);
    await expect(reply).toBeInViewport({ ratio: 1, timeout: 15_000 }); // in-view
    await bellIsQuiet(page);
    await expect(newTags(page)).toHaveCount(1);
    await shot(page, 'opens-while-open');
  });

  test(`R-1320 two replies to one question (${size})`, async ({ page }) => {
    const { box } = await gym(page);
    await page.setViewportSize(viewport);
    await openHelp(page, box);
    await ask(page, OWNERS);
    await openToday(page);
    box.now = NOW.getTime() + HOUR;
    box.reply(OWNERS, REPLY);
    box.now = NOW.getTime() + DAY + HOUR;
    box.reply(OWNERS, REPLY_2);
    await setClock(page, new Date(box.now + MIN));
    await openHelp(page, box);
    const replies = page.getByTestId('team-reply');
    await expect(replies).toHaveCount(2);
    await see(replies.last());
    await expect(replies.nth(0)).toContainText(REPLY);
    await expect(replies.nth(0)).toContainText('17 Oct');
    await expect(replies.nth(1)).toContainText(REPLY_2);
    await expect(replies.nth(1)).toContainText('18 Oct');
    // "New" is on the newest one.
    await expect(newTags(page)).toHaveCount(1);
    await expect(replies.nth(1).getByText('New', { exact: true })).toHaveCount(1);
    await shot(page, 'two-replies', true);
  });

  test(`R-1320 sign out and in again; another person of the gym; read before, signed out, signed in again (${size})`, async ({ page }) => {
    const { box } = await gym(page, { desk: true });
    await page.setViewportSize(viewport);
    await openHelp(page, box);
    await ask(page, OWNERS);
    box.reply(OWNERS, REPLY);
    await openToday(page);
    await openHelp(page, box);
    await readReply(page.getByTestId('team-reply').filter({ hasText: REPLY }));
    await bellIsQuiet(page); // it was on the screen, so it is read

    // The next person at this computer: nothing of the owner, and a quiet bell.
    await signOut(page);
    expect(await helpKeys(page)).toEqual([]);
    await withList(page, box, async () => {
      await typeSignIn(page, DESK.phone, SIGN_IN_CODE);
      await sheet(page, 'Set your own PIN').getByRole('button', { name: 'Not now' }).tap();
      await see(page.getByRole('heading', { name: 'Today', exact: true }));
    });
    await bellIsQuiet(page);
    await openHelp(page, box);
    await see(page.getByText(EMPTY, { exact: true }));
    await expect(page.getByText(OWNERS, { exact: true })).toHaveCount(0);
    await expect(page.getByTestId('team-reply')).toHaveCount(0);
    await shot(page, 'desk-empty', true);

    // The owner again: the list is complete, and the reply that was read here is not "New".
    await signOut(page);
    expect(await helpKeys(page)).toEqual([]);
    await withList(page, box, () => signIn(page, OWNER.phone, OWNER.pin));
    await bellIsQuiet(page);
    await openHelp(page, box);
    await see(page.getByText(OWNERS, { exact: true }));
    await see(page.getByText(QUICK, { exact: true }));
    await see(page.getByTestId('team-reply').filter({ hasText: REPLY }));
    await expect(newTags(page)).toHaveCount(0);
    await shot(page, 'read-before', true);
  });
}

test('R-1320 the reply is not on the screen: the bell keeps its dot until the person sees it', async ({ page }) => {
  const { box } = await gym(page);
  await page.setViewportSize(SIZES.phone);
  await openHelp(page, box);
  await ask(page, OWNERS);
  // The person stays on the page, at its top, where the message box stands.
  await page.evaluate(() => window.scrollTo(0, 0));
  box.reply(OWNERS, REPLY);
  await withList(page, box, () => wait(page, 15 * MIN + 1_000));
  const reply = page.getByTestId('team-reply').filter({ hasText: REPLY });
  await expect(reply).toHaveCount(1);
  expect(await page.evaluate(() => window.scrollY), 'the page did not move by itself').toBe(0);
  await expect(reply).not.toBeInViewport(); // in-view
  await bellSays(page, `Notifications${SAID}`);
  await expect(newsDot(page)).toHaveCount(1);
  // Seen now: the dot goes, and "New" stays while the page is open.
  await readReply(reply);
  await bellIsQuiet(page);
  await expect(newTags(page)).toHaveCount(1);
});

test('R-1320 person signs out while the list is read', async ({ page }) => {
  const { box } = await gym(page);
  await openHelp(page, box);
  await ask(page, OWNERS);
  await openToday(page);
  // The next lists wait for us, on their way back to the browser.
  let release = () => {};
  box.hold = new Promise((r) => {
    release = r;
  });
  const asked = box.asked;
  const given = box.lists;
  await go(page, '/feedback');
  await expect.poll(() => box.asked, { timeout: 15_000 }).toBeGreaterThan(asked);
  await signOut(page);
  expect(await helpKeys(page)).toEqual([]);
  release();
  await expect.poll(() => box.lists, { timeout: 15_000 }).toBeGreaterThan(given);
  await settle(page);
  expect(await helpKeys(page), 'the late answer wrote nothing').toEqual([]);
});

test('R-1320 questions from before the update', async ({ page }) => {
  const { box } = await gym(page);
  await openHelp(page, box);
  await openToday(page);
  // The browser as the older panel left it: a random number of its own, and a question under it.
  const old = { sender: 'old-browser-number-0001', key: 'old-question-secret-000000001', text: 'How do I add a trainer?', at: NOW.getTime() - DAY };
  box.questions.push({ id: 7, at: new Date(old.at).toISOString(), text: old.text, sender: old.sender, replyKey: old.key, answer: '', replies: [] });
  await page.evaluate((o) => {
    const g = JSON.parse(localStorage.getItem('forgeai.cloudGym.v1'));
    const scope = `${g.gymId}:${g.person.staffId}`;
    localStorage.setItem(`mettleup_feedback_sender:${scope}`, o.sender);
    const q = { key: o.key, id: 7, text: o.text, at: o.at, waiting: false, answer: '', ai: false, covered: 'none', rated: null, reply: '', replyAt: '', replySeen: false };
    localStorage.setItem(`mettleup_help_questions:${scope}`, JSON.stringify([q]));
  }, old);
  await withList(page, box, () => page.reload());
  expect(box.questions[0].sender, 'the question belongs to the person now').toMatch(/^p-/);

  // So a sign-out does not lose it.
  await signOut(page);
  await withList(page, box, () => signIn(page, OWNER.phone, OWNER.pin));
  await openHelp(page, box);
  await see(page.getByText(old.text, { exact: true }));
});

test('R-1320 old replies on a new device', async ({ page, browser }) => {
  const { server, box } = await gym(page);
  await openHelp(page, box);
  await ask(page, OWNERS);
  // The question and its reply are 20 and 15 days old for the device that signs in now.
  box.questions[0].at = new Date(NOW.getTime() - 20 * DAY).toISOString();
  box.now = NOW.getTime() - 15 * DAY;
  box.reply(OWNERS, REPLY);
  const second = await secondPhone(browser, server);
  await box.attach(second.context());
  await withList(second, box, () => signIn(second, OWNER.phone, OWNER.pin));
  await bellIsQuiet(second);
  await openHelp(second, box);
  await see(second.getByTestId('team-reply').filter({ hasText: REPLY }));
  await expect(newTags(second)).toHaveCount(0);
});

test('R-1320 gym without sign-in: the list stays in this browser', async ({ page }) => {
  const server = await browserOnlyGym(page);
  const box = installHelpBox(server);
  await box.attach(page.context());
  await go(page, '/feedback');
  await see(page.getByText(EMPTY_NO_SIGN_IN, { exact: true }));
  await ask(page, OWNERS);
  box.reply(OWNERS, REPLY);
  await openToday(page);
  await go(page, '/feedback');
  await see(page.getByTestId('team-reply').filter({ hasText: REPLY }));
  expect(box.asked, 'no list of a person is asked for').toBe(0);
  expect(box.sent[0].gym, 'and no gym code goes with the question').toBeUndefined();
  await openToday(page);
  await bellSaysNothingOfReply(page);
});

test('R-1320 the demo gym: the list stays in this browser, and the bell says nothing of a reply', async ({ page }) => {
  const server = await openApp(page);
  const box = installHelpBox(server);
  await box.attach(page.context());
  await startDemo(page);
  await go(page, '/feedback');
  await ask(page, OWNERS);
  box.reply(OWNERS, REPLY);
  await openToday(page);
  await go(page, '/feedback');
  await see(page.getByTestId('team-reply').filter({ hasText: REPLY }));
  expect(box.asked, 'no list of a person is asked for').toBe(0);
  await openToday(page);
  await bellSaysNothingOfReply(page);
});
