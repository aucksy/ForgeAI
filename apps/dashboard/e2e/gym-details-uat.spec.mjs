// R-1022 (ADM-2, 12 Dec 2026) UAT: the one Gym details page (Basics, Brand, Hours, Payments, Web page, Plans), the
// owner's Join online switch, the Settings "Gym details moved" card, the old addresses and the front desk's view.
// Pictures for a person to read: e2e/.results/uat/gymdetails-*.png (CI keeps them as dashboard-uat-pictures), each
// section at 390, 360 and 1280 wide (the approved frames S1-S3 are drawn on a computer and a phone).
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { DESK, addDeskPerson, expectFitsPhone, open, openApp, openGymDetails, secondPhone, signIn, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

async function shot(page, name) {
  await page.screenshot({ path: `${DIR}/gymdetails-${name}.png`, fullPage: true });
}

const SECTIONS = [
  ['basics', 'Basics'],
  ['brand', 'Brand'],
  ['hours', 'Hours'],
  ['payments', 'Payments'],
  ['web', 'Web page'],
  ['plans', 'Plans'],
];

const list = (page) => page.getByRole('navigation', { name: 'Gym details' });
const sectionLink = (page, label) => list(page).getByRole('link', { name: new RegExp(`^${label}`) });

/** The Worker's GYM_PAGES switch (GET /api/switches), on for every phone that follows it. */
async function pagesOn(page) {
  const add = (context) =>
    context.route('**/api/switches', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gymPages: true }) }));
  await add(page.context());
  return (server) => {
    const attach = server.attach.bind(server);
    server.attach = async (context) => {
      await attach(context);
      await add(context);
    };
  };
}

/**
 * 0162 on the pretend server: owner_join_online (any key of the gym reads; only the owner may change it) and
 * owner_set_join_online (owner keys only). Also an empty web page (owner_gym_page) so the Web page section opens.
 */
function installGymDetails(server, { joinOnline = true } = {}) {
  const st = { joinOnline, sets: [] };
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (!['owner_join_online', 'owner_set_join_online', 'owner_gym_page'].includes(fn)) return base(fn, args);
    server.calls.push(fn);
    server.log.push({ fn, args });
    if (fn === 'owner_gym_page') {
      const p = server.anyone(args.p_key);
      return { canEdit: p.role === 'owner', page: null };
    }
    if (fn === 'owner_join_online') {
      const p = server.anyone(args.p_key);
      return { joinOnline: st.joinOnline, canEdit: p.role === 'owner', blocked: false, hasOnlinePlan: true };
    }
    server.ownerOnly(args.p_key);
    st.joinOnline = args.p_on;
    st.sets.push(args.p_on);
    return { ok: true, joinOnline: st.joinOnline };
  };
  return st;
}

test('GYMDETAILS-1 owner: every section opens from the one list, at 390, 360 and 1280 wide', async ({ page }) => {
  await pagesOn(page);
  const server = await openApp(page);
  server.timingsServer = true;
  installGymDetails(server);
  await startOnlineGym(page);

  // The owner's More row opens Basics.
  await openGymDetails(page, 'Basics');
  await expect(page).toHaveURL(/#\/gym\/basics$/);
  for (const [, label] of SECTIONS) await expect(sectionLink(page, label)).toBeVisible();

  for (const width of [390, 360, 1280]) {
    await page.setViewportSize({ width, height: width > 400 ? 900 : 800 });
    for (const [id, label] of SECTIONS) {
      await page.goto(`./#/gym/${id}`);
      await expect(sectionLink(page, label)).toHaveAttribute('aria-current', 'page');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      if (width <= 390) await expectFitsPhone(page, `on Gym details → ${label} at ${width}`);
      await shot(page, `${width}-${id}`);
    }
  }
});

test('GYMDETAILS-2 Join online: off and on again, with the line saying what people see', async ({ page }) => {
  const server = await openApp(page);
  const join = installGymDetails(server);
  await startOnlineGym(page);
  await openGymDetails(page, 'Payments');
  const main = page.getByRole('main');
  const sw = main.getByRole('checkbox', { name: /^People can ask to join online/ });

  // On: the reason line says people can ask, and the owner approves each request.
  await expect(sw).toBeChecked();
  await expect(main.getByText(/^On: people can ask to join from your web page, the app and your join link\./)).toBeVisible();
  await expect(main.getByText('Your web page follows within a few minutes.')).toBeVisible();
  await sw.scrollIntoViewIfNeeded();
  await shot(page, '390-join-on');

  // Off: saved on the server; the line says what stops and that questions still reach the owner.
  await sw.tap();
  await expect(sw).not.toBeChecked();
  await expect.poll(() => join.sets).toEqual([false]);
  await expect(main.getByText(/^Off: people cannot ask to join from your web page, the app or your join link\./)).toBeVisible();
  await expect(main.getByText(/Questions on your web page still reach you\./)).toBeVisible();
  await expectFitsPhone(page, 'on Payments with Join online off');
  await shot(page, '390-join-off');
  await page.setViewportSize({ width: 360, height: 800 });
  await expectFitsPhone(page, 'on Payments with Join online off at 360');
  await shot(page, '360-join-off');

  // On again.
  await sw.tap();
  await expect(sw).toBeChecked();
  await expect.poll(() => join.sets).toEqual([false, true]);
  await expect(main.getByText(/^On: people can ask to join/)).toBeVisible();
  await shot(page, '360-join-on-again');

  // After a reload the switch reads the server again: still on.
  await page.reload();
  await expect(sw).toBeChecked({ timeout: 15_000 });
});

test('GYMDETAILS-3 Settings says the details moved; old addresses open the right section; the front desk sees Hours and Web page only', async ({ page, browser }) => {
  const follow = await pagesOn(page);
  const server = await openApp(page);
  follow(server);
  server.timingsServer = true;
  installGymDetails(server);
  await startOnlineGym(page);

  // Settings -> Gym: one card says where the details went, with a button to them.
  await open(page, 'Settings');
  const main = page.getByRole('main');
  await expect(page.getByRole('heading', { name: 'Gym details moved', exact: true })).toBeVisible();
  await expect(main.getByText('Name, phone, address, UPI ID, logo, timings and your web page are now on one page.')).toBeVisible();
  await page.getByRole('heading', { name: 'Gym details moved', exact: true }).scrollIntoViewIfNeeded();
  await shot(page, '390-settings-moved');
  await page.setViewportSize({ width: 360, height: 800 });
  await expectFitsPhone(page, 'on Settings with the moved card at 360');
  await shot(page, '360-settings-moved');
  await expect(main.getByTestId('settings-open-gym-details')).toHaveText('Open Gym details');
  await main.getByRole('button', { name: 'Open Gym details' }).tap();
  await expect(sectionLink(page, 'Basics')).toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveURL(/#\/gym\/basics$/);
  await page.setViewportSize({ width: 390, height: 844 });

  // Settings -> Member app: "Open branding" leads to the Brand section.
  await page.goto('./#/settings');
  await page.getByRole('group', { name: 'Settings view' }).getByRole('button', { name: /^Member app/ }).tap();
  await main.getByTestId('settings-open-branding').tap();
  await expect(page).toHaveURL(/#\/gym\/brand$/);
  await expect(sectionLink(page, 'Brand')).toHaveAttribute('aria-current', 'page');

  // Set up your gym -> Join online: "Add UPI ID" leads to the Payments section (no UPI ID yet).
  await page.goto('./#/setup/online');
  await main.getByTestId('journey-add-upi').tap();
  await expect(page).toHaveURL(/#\/gym\/payments$/);
  await expect(sectionLink(page, 'Payments')).toHaveAttribute('aria-current', 'page');

  // Old addresses (Get started, What's new, bookmarks) open the matching section.
  for (const [from, to, label] of [
    ['/settings/branding', 'brand', 'Brand'],
    ['/settings/timings', 'hours', 'Hours'],
    ['/settings/payments', 'payments', 'Payments'],
    ['/settings/web-page', 'web', 'Web page'],
  ]) {
    await page.goto(`./#${from}`);
    await expect(page).toHaveURL(new RegExp(`#/gym/${to}$`));
    await expect(sectionLink(page, label)).toHaveAttribute('aria-current', 'page');
  }

  // The front desk: the same row opens Hours; only Hours and Web page are listed.
  await addDeskPerson(page);
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone);
  await openGymDetails(desk, 'Hours');
  await expect(desk).toHaveURL(/#\/gym\/hours$/);
  await expect(sectionLink(desk, 'Web page')).toBeVisible();
  for (const hidden of ['Basics', 'Brand', 'Payments', 'Plans']) await expect(sectionLink(desk, hidden)).toHaveCount(0);
  // A typed owner-only address opens the desk's first section instead.
  await desk.goto('./#/gym/payments');
  await expect(sectionLink(desk, 'Hours')).toHaveAttribute('aria-current', 'page');
  await expectFitsPhone(desk, 'on the desk’s Gym details');
  await shot(desk, '390-desk-hours');
  await desk.context().close();
});
