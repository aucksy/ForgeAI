// R-1123 (first-day-fixes, R-850 slice 1; owner "Yes, both A", 21 Dec 2026): on a shared front-desk computer the
// help questions belong to one person. UAT on the real panel screens with the pretend server (support.mjs); the help
// box (/api/help, /api/help/mine) is support.mjs installHelpBox. Pictures at 390 and 1280 px wide go to e2e/.results/uat/r1123-<size>-<state>.png:
//   owner-question   the owner's own question under "Your questions"
//   desk-empty       the front desk signs in next on the same computer: an empty list
//   desk-question    the front desk's own question only
//   owner-back       the owner signs in again: the owner's own question is back (R-1320: the list follows the person)
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { addDeskPerson, DESK, expectFitsPhone, installHelpBox, openApp, OWNER, see, sheet, SIGN_IN_CODE, signIn, startOnlineGym, typeSignIn } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const SIZES = { phone: { width: 390, height: 844 }, computer: { width: 1280, height: 900 } };
const EMPTY = 'Questions you send to MettleUp show here, with their answers.';
const OWNERS = 'How do I change my gym fees?';
const DESKS = 'How do I print a receipt?';

const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, `#${path}`);

/** Every help key in both browser stores (names only). */
const helpKeys = (page) =>
  page.evaluate(() =>
    [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter((k) => /^mettleup_(help_questions|feedback_sender)/.test(k)),
  );

async function openHelp(page) {
  await go(page, '/feedback');
  await see(page.getByRole('heading', { name: 'Your questions', exact: true }));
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

for (const [size, viewport] of Object.entries(SIZES)) {
  test(`R-1123 two people on one computer (${size}): each sees only their own help questions; signing out clears them`, async ({ page }) => {
    const shot = async (state) => {
      if (size === 'phone') await expectFitsPhone(page, state);
      await page.screenshot({ path: `${DIR}/r1123-${size}-${state}.png`, fullPage: true });
    };

    const server = await openApp(page);
    server.pinServer = true; // the owner signs in again with a PIN
    const box = installHelpBox(server);
    await box.attach(page.context());
    await startOnlineGym(page);
    await addDeskPerson(page);
    await page.setViewportSize(viewport);

    // The owner asks, and the list shows it.
    await openHelp(page);
    await see(page.getByText(EMPTY, { exact: true }));
    await ask(page, OWNERS);
    await shot('owner-question');
    // Still there after a reload: only a sign-out clears it.
    await page.reload();
    await openHelp(page);
    await see(page.getByText(OWNERS, { exact: true }));

    // Sign out: nothing about help stays in this browser.
    await signOut(page);
    expect(await helpKeys(page)).toEqual([]);

    // The front desk signs in on the same computer: the owner's question is not there.
    await typeSignIn(page, DESK.phone, SIGN_IN_CODE);
    await sheet(page, 'Set your own PIN').getByRole('button', { name: 'Not now' }).tap();
    await see(page.getByRole('heading', { name: 'Today', exact: true }));
    await openHelp(page);
    await see(page.getByText(EMPTY, { exact: true }));
    await expect(page.getByText(OWNERS, { exact: true })).toHaveCount(0);
    await shot('desk-empty');
    await ask(page, DESKS);
    await expect(page.getByText(OWNERS, { exact: true })).toHaveCount(0);
    await shot('desk-question');

    // The owner is back: the owner's own question again (R-1320), not the desk's.
    await signOut(page);
    expect(await helpKeys(page)).toEqual([]);
    await signIn(page, OWNER.phone, OWNER.pin);
    await openHelp(page);
    await see(page.getByText(OWNERS, { exact: true }));
    await expect(page.getByText(EMPTY, { exact: true })).toHaveCount(0);
    await expect(page.getByText(DESKS, { exact: true })).toHaveCount(0);
    await shot('owner-back');

    // The two people wrote with two different sender ids, so a reply never reaches the other one.
    const senders = box.sent.map((b) => b.sender);
    expect(senders).toHaveLength(2);
    expect(senders[0]).toBeTruthy();
    expect(senders[0]).not.toBe(senders[1]);
  });
}
