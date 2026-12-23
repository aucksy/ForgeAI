// F586 (R-1190, owner, 23 Dec 2026): "in the right bottom corner above the AI assistant button, I want you to put the
// invite and QR code poster button, because that will be used a lot of the times, and to go again and again in the today
// section to get it is just a pain." Every step is on the real screen, against the pretend gym server:
//  1. phone, owner, no AI Assistant: the button stands above the bottom bar; one tap opens Invite members, where it is
//     gone, and Back brings it back;
//  2. the AI Assistant on: the button stands above it, 12 px apart, never over it; both still take a tap;
//  3. it is on Members, Money, More and Staff & sign-in too; it shrinks to the QR square while the page scrolls down,
//     the words come back on the way up, and the end of a page is never under it;
//  4. a sheet and the phone's keyboard hide it;
//  5. a computer: the full words; the AI side panel hides it, closing the panel brings it back;
//  6. the front desk has it, with no AI button, in the AI button's place; the demo gym does not have it.
// Pictures: e2e/.results/uat/r1190-*.png (CI "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { DESK, addDeskPerson, addMember, expectFitsPhone, expectNothingPastScreen, openApp, pickInTopBar, secondPhone, signIn, startDemo, startOnlineGym, themeByEvents } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const PHONE_SIZE = { width: 360, height: 800 };
const COMPUTER = { width: 1280, height: 900 };

const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);
const heading = (page, name) => page.getByRole('heading', { level: 1, name, exact: true });
const inviteOf = (page) => page.locator('[data-invite-fab]');
const aiOf = (page) => page.locator('[data-assistant-fab]');

async function shot(page, name) {
  for (const mode of ['light', 'dark']) {
    await themeByEvents(page, mode);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${DIR}/r1190-${name}-${mode}.png` });
  }
}

/** The AI wallet (0071) on the pretend server, for the owner only: the AI Assistant shows once `wallet.on` is true. */
function installWallet(server) {
  const wallet = { on: false };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn !== 'owner_ai_wallet' || !wallet.on) return base(fn, args);
    server.calls.push(fn);
    const p = server.anyone(args.p_key);
    if (p.role !== 'owner') return base(fn, args);
    return {
      ok: true, balance: 84, free_left: 34, monthly_free: 100, plan: 'pro', billing: 'yearly', trial: false, month: '2026-10', low_at: 5,
      packs: [{ credits: 50, inr: 149 }], recent: [],
    };
  };
  return wallet;
}

/** The button takes a tap at its middle: nothing lies over it. */
async function expectOnTop(locator, where) {
  const top = await locator.evaluate((el) => {
    const b = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
  });
  expect(top, `nothing lies over the button ${where}`).toBe(true);
}

/** At the end of the page the last words stand higher than the button. */
async function expectEndFree(page, where) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(250);
  const gap = await page.evaluate(() => {
    const main = document.querySelector('main');
    const end = Math.max(...[...main.children].map((c) => c.getBoundingClientRect().bottom));
    return document.querySelector('[data-invite-fab]').getBoundingClientRect().top - end;
  });
  expect(gap, `the end of the page is above the button ${where}`).toBeGreaterThanOrEqual(0);
}

test.use({ viewport: PHONE_SIZE });

test('R-1190 the invite button: on every page, above the AI Assistant, one tap to the QR poster', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const server = await openApp(page);
  const wallet = installWallet(server);
  await startOnlineGym(page);
  await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
  const invite = inviteOf(page);
  const ai = aiOf(page);

  // 1. No AI Assistant: the button stands in its place, above the bottom bar.
  await go(page, '/');
  await expect(heading(page, 'Today')).toBeVisible();
  await expect(ai).toHaveCount(0);
  await expect(invite).toBeVisible();
  await expect(invite).toHaveText('Invite poster');
  let box = await invite.boundingBox();
  expect(Math.round(PHONE_SIZE.width - (box.x + box.width)), 'from the right edge').toBe(16);
  expect(Math.round(PHONE_SIZE.height - (box.y + box.height)), 'above the bottom bar').toBe(90);
  await expectOnTop(invite, 'on Today');
  await expectFitsPhone(page, 'on Today with the invite button');
  await expectNothingPastScreen(page, 'on Today with the invite button');
  await shot(page, 'phone-today-no-ai');
  await invite.click();
  await expect(heading(page, 'Invite members')).toBeVisible();
  await expect(invite).toHaveCount(0);
  await shot(page, 'phone-invite-page');
  await page.goBack();
  await expect(heading(page, 'Today')).toBeVisible();
  await expect(invite).toBeVisible();

  // 2. The AI Assistant on: the invite button stands above it, 12 px apart.
  wallet.on = true;
  await page.reload();
  await expect(heading(page, 'Today')).toBeVisible({ timeout: 15_000 });
  await expect(ai).toBeVisible();
  await expect(invite).toBeVisible();
  box = await invite.boundingBox();
  const aiBox = await ai.boundingBox();
  expect(Math.round(aiBox.y - (box.y + box.height)), 'the gap between the two').toBe(12);
  expect(Math.round(aiBox.x + aiBox.width), 'the same right edge').toBe(Math.round(box.x + box.width));
  await expectOnTop(invite, 'above the AI Assistant');
  await expectOnTop(ai, 'under the invite button');
  await shot(page, 'phone-today-ai');
  await pickInTopBar(page, 'Hinglish');
  await expect(invite).toHaveText('Invite poster');
  await expectNothingPastScreen(page, 'on Today in Hinglish');
  await shot(page, 'phone-today-ai-hinglish');
  await pickInTopBar(page, 'English');

  // 3. Every other page has it, and the end of the page stays free.
  for (const [path, title] of [['/members', 'Members'], ['/money', 'Money'], ['/more', 'More'], ['/settings/people', 'Staff & sign-in']]) {
    await go(page, path);
    await expect(heading(page, title)).toBeVisible();
    await expect(invite, title).toBeVisible();
    await expectEndFree(page, `on ${title}`);
  }
  await go(page, '/more');
  await expect(heading(page, 'More')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(invite).toHaveText('Invite poster');
  await page.evaluate(() => window.scrollTo(0, 300));
  await expect(invite).toHaveText('');
  await expect(invite).toHaveAccessibleName('Invite poster');
  await page.waitForTimeout(250);
  box = await invite.boundingBox();
  expect([Math.round(box.width), Math.round(box.height)], 'a square to tap, 48 by 48').toEqual([48, 48]);
  await shot(page, 'phone-more-scrolled');
  await page.evaluate(() => window.scrollTo(0, 200));
  await expect(invite).toHaveText('Invite poster');

  // 4. A sheet and the keyboard hide it.
  await go(page, '/members');
  await expect(heading(page, 'Members')).toBeVisible();
  const search = page.getByRole('main').getByPlaceholder('Search name or mobile number');
  await search.focus();
  await expect(invite).toHaveCount(0);
  await search.blur();
  await expect(invite).toBeVisible();
  await go(page, '/settings/people');
  await page.getByRole('button', { name: 'Add a person' }).click();
  await expect(page.getByRole('dialog', { name: 'Add a person' })).toBeVisible();
  await expect(invite).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Add a person' })).toHaveCount(0);
  await expect(invite).toBeVisible();

  // 6. The front desk: the same button, in the AI Assistant's place.
  await addDeskPerson(page);
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone);
  await expect(aiOf(desk)).toHaveCount(0);
  await expect(inviteOf(desk)).toBeVisible();
  const deskBox = await inviteOf(desk).boundingBox();
  expect(Math.round(844 - (deskBox.y + deskBox.height)), 'no empty gap at the front desk').toBe(90);
  await shot(desk, 'phone-desk');
  await inviteOf(desk).click();
  await expect(heading(desk, 'Invite members')).toBeVisible();

  // 5. A computer.
  await page.setViewportSize(COMPUTER);
  await go(page, '/');
  await expect(heading(page, 'Today')).toBeVisible();
  await expect(invite).toHaveText('Invite & QR poster');
  box = await invite.boundingBox();
  const wideAi = await ai.boundingBox();
  expect(Math.round(COMPUTER.width - (box.x + box.width)), 'from the right edge of a computer').toBe(28);
  expect(Math.round(wideAi.y - (box.y + box.height)), 'the gap on a computer').toBe(12);
  await expectOnTop(invite, 'on a computer');
  await shot(page, 'computer-today');
  await go(page, '/members');
  await expect(heading(page, 'Members')).toBeVisible();
  await expectEndFree(page, 'on Members, a computer');
  await shot(page, 'computer-members');
  await ai.click();
  const panel = page.getByRole('complementary', { name: 'AI Assistant' });
  await expect(panel).toBeVisible();
  await expect(invite).toHaveCount(0);
  await panel.getByRole('button', { name: 'Close' }).first().click();
  await expect(panel).toHaveCount(0);
  await expect(invite).toBeVisible();
  await invite.click();
  await expect(heading(page, 'Invite members')).toBeVisible();
  await expect(invite).toHaveCount(0);
});

test('R-1190 the demo gym has no invite button: it has no real link to give', async ({ page }) => {
  await openApp(page);
  await startDemo(page);
  await expect(heading(page, 'Today')).toBeVisible();
  await expect(inviteOf(page)).toHaveCount(0);
});
