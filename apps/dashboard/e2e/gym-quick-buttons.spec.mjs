// desk-choices-reach-each-device, part 1 (R-1211): the owner's quick buttons on Today are kept with the gym, so each
// phone and computer shows them. One gym server, two devices; a phone (360 x 780) and a computer (1280 x 800), dark.
import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { DESK, SIGN_IN_CODE, addDeskPerson, deskSaves, expectFitsPhone, open, openApp, secondPhone, see, settle, sheet, signIn, startDemo, startOnlineGym, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const FOUR = ['New member', 'Collect dues', 'Check in', 'Shop orders'];
const ALL = [...FOUR, 'New enquiry', 'Add expense', 'Invite poster', 'Workout plans'];
const FAILED = 'Could not save. Check your internet and try again.';
const LATER = 'Your change may still be saved when the internet is back.';
const EVERY = 'Every phone and computer of this gym shows these buttons.';
const PUSH = /\/rest\/v1\/rpc\/crm_push/;

const today = (page) => page.getByRole('navigation', { name: 'Quick actions' });
const links = (page) => today(page).getByRole('link');
const box = (page) => sheet(page, 'Quick buttons');
const done = (page) => box(page).getByTestId('quick-sheet-done');
const look = (page) => page.evaluate(() => window.dispatchEvent(new Event('focus')));
const change = async (page) => {
  await page.getByTestId('quick-change-buttons').click();
  await see(box(page));
};
/** One tick. A second row within half a second counts as a double tap, so each tick waits for that time. */
const tick = async (page, label, on = true) => {
  await box(page).getByRole('checkbox', { name: label, exact: true }).setChecked(on);
  await page.waitForTimeout(600);
};
const only = async (page, labels) => {
  for (const label of ALL) {
    const row = box(page).getByRole('checkbox', { name: label, exact: true });
    if ((await row.isChecked()) !== labels.includes(label)) await tick(page, label, labels.includes(label));
  }
};
const closeX = (page) => page.keyboard.press('Escape');
const saved = (server) => server.records.get('gym:gym')?.d?.quickButtons;

for (const [size, width, height] of [['phone', 360, 780], ['computer', 1280, 800]]) {
  /** `pin`: the live server's PIN part. A desk that signs in with a one-time code is then asked for an own PIN. */
  const gym = async (page, pin = false) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ colorScheme: 'dark' });
    const server = await openApp(page);
    server.pinServer = pin;
    await startOnlineGym(page);
    return server;
  };
  const shot = async (page, name) => {
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${DIR}/quick-gym-${size}-${name}.png` });
  };

  test(`R-1211 ${size}: the owner's buttons show on the front desk's device, with only the pages it may open`, async ({ page, browser }) => {
    const server = await gym(page, true);
    await addDeskPerson(page);
    const desk = await secondPhone(browser, server);
    await signIn(desk, DESK.phone, SIGN_IN_CODE);
    const pin = sheet(desk, 'Set your own PIN');
    await see(pin, { timeout: 15_000 });
    await pin.getByRole('button', { name: 'Not now' }).tap();
    await expect(links(desk)).toHaveText(FOUR);

    await page.setViewportSize({ width, height });
    await open(page, 'Today');
    await expect(links(page)).toHaveText(FOUR);
    await change(page);
    await expect(box(page)).toContainText(EVERY);
    await shot(page, '1-sheet');
    await only(page, ['New member', 'Add expense']);
    await done(page).click();
    await expect(box(page)).toHaveCount(0);
    expect(saved(server)).toEqual(['new-member', 'expense']);
    await expect(links(page)).toHaveText(['New member', 'Add expense']);

    // No reload: the open page of the desk reads it with its next look.
    await look(desk);
    await expect(links(desk)).toHaveText(['New member'], { timeout: 20_000 });
    await expect(desk.getByTestId('quick-change-buttons')).toHaveCount(0);

    // No buttons at all is a choice too: the default four do not come back.
    await change(page);
    await only(page, []);
    await done(page).click();
    await expect(box(page)).toHaveCount(0);
    expect(saved(server)).toEqual([]);
    await expect(links(page)).toHaveCount(0);
    await look(desk);
    await expect(links(desk)).toHaveCount(0, { timeout: 20_000 });
  });

  test(`R-1211 ${size}: a gym with no choice shows what this device had; "Done" shares it once, the X with no change sends nothing`, async ({ page }) => {
    const server = await gym(page);
    // This device's own choice from before the update.
    await page.evaluate((id) => localStorage.setItem(`forgeai.quickActions.${id}`, JSON.stringify(['invite', 'dues'])), server.gym.gymId);
    await page.reload();
    await page.setViewportSize({ width, height });
    await expect(links(page)).toHaveText(['Invite poster', 'Collect dues'], { timeout: 15_000 });
    const sent = deskSaves(server);
    await change(page);
    await closeX(page);
    await expect(box(page)).toHaveCount(0);
    await settle(page);
    expect(deskSaves(server)).toBe(sent);
    expect(saved(server)).toBeUndefined();

    await change(page);
    await done(page).click();
    await expect(box(page)).toHaveCount(0);
    expect(saved(server)).toEqual(['invite', 'dues']);
    const shared = deskSaves(server);
    await change(page);
    await done(page).click();
    await expect(box(page)).toHaveCount(0);
    expect(deskSaves(server)).toBe(shared);

    // Closing after a change keeps it, and the gym's other details stay.
    const before = { ...server.records.get('gym:gym').d };
    await change(page);
    await tick(page, 'Check in');
    await closeX(page);
    await expect(box(page)).toHaveCount(0);
    await expect(links(page)).toHaveText(['Invite poster', 'Collect dues', 'Check in']);
    await expect.poll(() => saved(server)).toEqual(['invite', 'dues', 'check-in']);
    expect(server.records.get('gym:gym').d).toEqual({ ...before, quickButtons: ['invite', 'dues', 'check-in'] });

    // The page opened again without internet shows the gym's buttons (once this device has written its own copy).
    await settle(page);
    server.disconnect();
    await page.reload();
    await expect(links(page)).toHaveText(['Invite poster', 'Collect dues', 'Check in'], { timeout: 20_000 });
  });

  test(`R-1211 ${size}: the save gets no answer: the ticks stay, and "Done" again saves the newest list`, async ({ page }) => {
    const server = await gym(page);
    await page.setViewportSize({ width, height });
    await change(page);
    await tick(page, 'Invite poster');
    server.dropAfterCalls('crm_push', 0);
    await done(page).click();
    await see(box(page).getByRole('button', { name: 'Saving…' }));
    await see(box(page).getByText(FAILED), { timeout: 30_000 });
    await see(box(page).getByText(LATER));
    await expect(box(page).getByRole('checkbox', { name: 'Invite poster', exact: true })).toBeChecked();
    await expect(box(page).getByTestId('quick-sheet-close')).toBeEnabled();
    await expectFitsPhone(page, 'on the quick buttons with an error');
    await shot(page, '2-sheet-error');
    server.reconnect();
    await tick(page, 'Workout plans');
    await done(page).click();
    await expect(box(page)).toHaveCount(0, { timeout: 15_000 });
    expect(saved(server)).toEqual(['new-member', 'dues', 'check-in', 'shop', 'invite', 'workouts']);
    await expect(page.getByText(FAILED)).toHaveCount(0);
  });

  test(`R-1211 ${size}: closed with no internet: Today shows the gym's buttons, the reason and "Try again"`, async ({ page }) => {
    const server = await gym(page);
    await page.setViewportSize({ width, height });
    server.disconnect();
    await wait(page, 16_000); // the panel's own look every 15 seconds finds no internet
    await see(page.getByRole('status').filter({ hasText: 'Offline: ' }), { timeout: 15_000 });
    await change(page);
    await tick(page, 'Invite poster');
    await closeX(page);
    await expect(box(page)).toHaveCount(0);
    await see(today(page).getByText(FAILED), { timeout: 30_000 });
    await expect(links(page)).toHaveText(FOUR);
    await expectFitsPhone(page, 'on Today with "Try again"');
    await shot(page, '3-today-try-again');
    // Another page and back: Today still says it.
    await open(page, 'Members');
    await open(page, 'Today');
    await see(today(page).getByText(FAILED));
    server.reconnect();
    await today(page).getByTestId('quick-save-again').click();
    await expect.poll(() => saved(server), { timeout: 15_000 }).toEqual(['new-member', 'dues', 'check-in', 'shop', 'invite']);
    await expect(today(page).getByText(FAILED)).toHaveCount(0);
    await expect(links(page)).toHaveText([...FOUR, 'Invite poster']);

    // The same sheet in Hinglish.
    await page.evaluate(() => localStorage.setItem('forgeai.lang.v1', 'hinglish'));
    await page.reload();
    await page.getByTestId('quick-change-buttons').click({ timeout: 15_000 });
    await see(page.getByRole('dialog').getByText('Is gym ke har phone aur computer par yehi buttons dikhenge.'));
    await expectFitsPhone(page, 'on the quick buttons, Hinglish');
    await shot(page, '4-sheet-hinglish');
  });

  test(`R-1211 ${size}: closed while it saves, opened again: the first answer does not close the sheet`, async ({ page }) => {
    const server = await gym(page);
    await page.setViewportSize({ width, height });
    let letGo = () => {};
    const held = new Promise((resolve) => (letGo = resolve));
    await page.route(PUSH, async (route) => {
      await held;
      await route.fallback();
    });
    await change(page);
    await tick(page, 'Add expense');
    await done(page).click();
    await see(box(page).getByRole('button', { name: 'Saving…' }));
    await expect(box(page).getByRole('checkbox', { name: 'Add expense', exact: true })).toBeDisabled();
    await closeX(page);
    await expect(box(page)).toHaveCount(0);
    await expect(links(page)).toHaveText([...FOUR, 'Add expense']);

    await change(page);
    await tick(page, 'Invite poster');
    letGo();
    await expect.poll(() => saved(server), { timeout: 15_000 }).toEqual(['new-member', 'dues', 'check-in', 'shop', 'expense']);
    await page.waitForTimeout(500);
    await see(box(page));
    await expect(box(page).getByRole('checkbox', { name: 'Invite poster', exact: true })).toBeChecked();
    await done(page).click();
    await expect(box(page)).toHaveCount(0);
    expect(saved(server)).toEqual(['new-member', 'dues', 'check-in', 'shop', 'expense', 'invite']);
  });

  test(`R-1211 ${size}: a tick taken back while its save is on its way, or after no answer, is the choice that stays`, async ({ page }) => {
    const server = await gym(page);
    await page.setViewportSize({ width, height });
    let letGo = () => {};
    const held = new Promise((resolve) => (letGo = resolve));
    await page.route(PUSH, async (route) => {
      await held;
      await route.fallback();
    });
    await change(page);
    await tick(page, 'Add expense');
    await closeX(page);
    await expect(box(page)).toHaveCount(0);
    await change(page);
    await tick(page, 'Add expense', false);
    await done(page).click();
    await see(box(page).getByRole('button', { name: 'Saving…' }));
    letGo();
    await expect(box(page)).toHaveCount(0, { timeout: 15_000 });
    expect(saved(server)).toEqual(['new-member', 'dues', 'check-in', 'shop']);
    await expect(links(page)).toHaveText(FOUR);

    await change(page);
    await tick(page, 'Invite poster');
    server.dropAfterCalls('crm_push', 0);
    await done(page).click();
    await see(box(page).getByText(FAILED), { timeout: 30_000 });
    await tick(page, 'Invite poster', false);
    server.reconnect();
    await closeX(page);
    await expect(box(page)).toHaveCount(0);
    await settle(page);
    await expect(links(page)).toHaveText(FOUR);
    await expect.poll(() => saved(server), { timeout: 15_000 }).toEqual(['new-member', 'dues', 'check-in', 'shop']);
    await page.waitForTimeout(1_500);
    expect(saved(server)).toEqual(['new-member', 'dues', 'check-in', 'shop']);
  });
}

test('R-1211 still works: in the demo gym the buttons stay in this browser, and no line speaks of other devices', async ({ page }) => {
  await openApp(page);
  await startDemo(page);
  await change(page);
  await expect(box(page)).not.toContainText(EVERY);
  await tick(page, 'Add expense');
  await done(page).click();
  await expect(box(page)).toHaveCount(0);
  await page.reload();
  await expect(links(page)).toHaveText([...FOUR, 'Add expense']);
});
