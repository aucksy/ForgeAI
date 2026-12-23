// F476 (owner, 22 Dec 2026; openspec/changes/join-answer-fixes, panel-test-reset): after "Start as a new member" on the
// owner's TEST gym he saw no result. The line stood under the Members header while he was far down the list, and a reset
// from /members/find/<name> or /members/f/<filter> built the page again and lost it.
// UAT on the real panel screens with the pretend server (support.mjs). The test-gym calls are answered with page.route,
// as in start-fresh-uat.spec.mjs.
//  - 25 people are "Only in the app" (newest first), so the last one, with a waiting desk request, is far down. The
//    reset is done from /members, /members/find/<name> and /members/f/<filter>; each time the result is on the screen
//    with no scrolling.
// Pictures go to e2e/.results/uat/f476-<size>-<state>.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { TODAY, expectFitsPhone, openApp, see, settle, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const SIZES = { phone: { width: 390, height: 844 }, computer: { width: 1280, height: 900 } };

const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);

const appPerson = (id, name, phone, joined) => ({
  member_id: id,
  name,
  phone,
  roster_id: null,
  joined_at: joined,
  last_seen: '2026-10-16T10:00:00Z',
  orders: 0,
  spent_p: 0,
});

const REMOVED = { appLinks: 1, records: 1, alerts: 0, orders: 0 };
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** The desk request as the gym server keeps it (0167 member_ask_desk). */
function asksDesk(server, { id, name, phone, appMember, at }) {
  server.version += 1;
  const d = {
    gymId: server.gym.gymId, followUpOn: TODAY, status: 'open', memberId: null, source: null, id, name, phone,
    interest: 'Says they are a member. Their number is not on your list.', createdAt: at, updatedAt: at,
    deskAsk: { at, appMember, name, oldRecord: null },
  };
  server.records.set(`enquiry:${id}`, { k: 'enquiry', id, x: false, ver: server.version, d });
}

/** The real server deletes the person: the list record, the app link and (F476, 0175) their waiting desk request. */
function forget(server, a) {
  const drop = (rec) => {
    server.version += 1;
    rec.x = true;
    rec.ver = server.version;
  };
  const rec = a.p_member ? server.records.get(`member:${a.p_member}`) : null;
  if (rec) drop(rec);
  if (a.p_app_member) {
    server.appMembers = server.appMembers.filter((p) => p.member_id !== a.p_app_member);
    for (const r of server.records.values()) {
      if (r.k === 'enquiry' && !r.x && r.d?.deskAsk?.appMember === a.p_app_member) drop(r);
    }
  }
  return server.version;
}

/** The test-gym calls, answered on this page. Every call is written down in `state.calls`. */
async function testGymRoutes(page, state, server) {
  await page.route(/\/rest\/v1\/rpc\/owner_test_gym_status/, (r) => r.fulfill(json(true)));
  await page.route(/\/rest\/v1\/rpc\/owner_test_removed_ids/, (r) => r.fulfill(json([])));
  const answer = (fn) => (r) => {
    const a = r.request().postDataJSON() ?? {};
    state.calls.push({ fn, sure: a.p_sure ?? 'not sent' });
    const version = forget(server, a);
    return r.fulfill(json({ ok: true, version, removed: REMOVED, ...(fn === 'fresh' ? { accounts: { reset: 1, kept: [] } } : {}) }));
  };
  await page.route(/\/rest\/v1\/rpc\/owner_start_test_member_fresh/, answer('fresh'));
  await page.route(/\/rest\/v1\/rpc\/owner_remove_test_member/, answer('remove'));
}

/** One "Only in the app" person on Members: the table row (computer), or the card with its buttons (phone). */
function appRow(page, name) {
  const who = page.getByRole('button', { name: new RegExp(`^${name}: `) });
  const area = page.getByTestId('remove-test-member-area');
  // The smallest box that holds both the name and the buttons.
  return page.getByRole('main').locator('tr, div').filter({ has: who }).filter({ has: area }).last();
}

/** True when these words of a result (the line under the header, or a pop-up) are on the screen, with no scrolling. */
const resultOnScreen = (page, words) =>
  page.evaluate(
    (w) =>
      [...document.querySelectorAll('[role="status"], [role="dialog"]')].some((el) => {
        const box = el.getBoundingClientRect();
        return (el.textContent ?? '').includes(w) && box.height > 0 && box.bottom > 0 && box.top < window.innerHeight;
      }),
    words,
  );

const shoot = async (page, name) => {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/f476-${name}.png` });
};

/** A test gym online; `people` are in the app only. */
async function testGym(page, people) {
  await page.addInitScript(() => localStorage.setItem('forgeai.theme.v1', 'light'));
  const state = { calls: [] };
  const server = await openApp(page);
  await testGymRoutes(page, state, server);
  await startOnlineGym(page);
  server.appMembers = people;
  return { state, server };
}

const LAST = 'Zoya Khan';
const crowd = () => [
  ...Array.from({ length: 24 }, (_, i) =>
    appPerson(`app-${i + 1}`, `Person ${String(i + 1).padStart(2, '0')}`, `+9198290420${String(i + 1).padStart(2, '0')}`, `2026-10-16T${String(23 - (i % 24)).padStart(2, '0')}:00:00Z`),
  ),
  appPerson('app-zoya', LAST, '+919829042099', '2026-10-01T10:00:00Z'), // joined first, so she stands last
];

const STARTS = [
  { id: 'all', path: '/members', far: true },
  { id: 'find', path: `/members/find/${encodeURIComponent(LAST)}`, far: false },
  { id: 'filter', path: '/members/f/active', far: true, chip: /^Only in the app/ },
];

for (const size of ['phone', 'computer']) {
  test.describe(size, () => {
    // As start-fresh-uat.spec.mjs: the computer is a computer (isMobile off; touch stays on for tap()).
    test.use(size === 'phone' ? { viewport: SIZES.phone } : { viewport: SIZES.computer, isMobile: false });

    for (const start of STARTS) {
      test(`F476 ${size}: the result of "Start as a new member" is on the screen (from ${start.id})`, async ({ page }) => {
        test.setTimeout(120_000);
        const { state, server } = await testGym(page, crowd());
        const at = await page.evaluate(() => Date.now());
        asksDesk(server, { id: 'ask-zoya', name: LAST, phone: '+919829042099', appMember: 'app-zoya', at: at - 60_000 });
        await go(page, '/');
        await page.reload();
        const request = page.locator('[data-request-row="ask-zoya"]');
        await see(request, { timeout: 15_000 });

        // Scroll to her row, tap, confirm.
        await go(page, start.path);
        if (start.chip) {
          const chip = page.getByRole('group', { name: 'Filter members' }).getByRole('button', { name: start.chip });
          await see(chip);
          await chip.tap();
        }
        const fresh = appRow(page, LAST).getByTestId('start-as-new-member');
        await see(fresh);
        if (start.far) {
          const top = await page.getByRole('heading', { name: 'Members', exact: true }).boundingBox();
          expect(top && top.y + top.height < 0, 'the row is so far down that the page header is off the screen').toBe(true);
        }
        await fresh.tap();
        const pop = sheet(page, `Start ${LAST} again as a new member?`);
        await pop.getByTestId('start-as-new-member-confirm').tap();
        await expect(pop).toHaveCount(0);
        await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#/members');
        await settle(page);
        await shoot(page, `${size}-${start.id}-result`); // before the check: the picture shows what the owner sees
        expect(state.calls).toEqual([{ fn: 'fresh', sure: 'not sent' }]);

        // What was deleted and what to do on the phone, where he is looking.
        await expect
          .poll(() => resultOnScreen(page, `${LAST} can start again as a new member. We deleted their MettleUp app account.`), {
            message: 'the result is on the screen without scrolling',
            timeout: 8_000,
          })
          .toBe(true);

        // The pop-up holds the whole result; "Done" closes only the pop-up and the page scrolls again.
        const result = sheet(page, `You removed ${LAST}`);
        await expect(result.getByTestId('removed-result')).toBeInViewport(); // in-view: a pop-up, seen without scrolling
        await expect(result.getByTestId('removed-result')).toContainText('On an iPhone, delete the app and install it again.');
        if (size === 'phone') await expectFitsPhone(page, 'in the result pop-up');
        await expect(result.getByTestId('removed-result-done')).toHaveText('Done');
        await result.getByTestId('removed-result-done').tap();
        await expect(result).toHaveCount(0);
        expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');

        // The line under the header stays until he leaves Members, and she is off the list.
        const line = page.getByRole('status').filter({ hasText: `${LAST} can start again as a new member.` });
        await see(line);
        await expect(page.getByRole('main').getByRole('button', { name: new RegExp(`^${LAST}: `) })).toHaveCount(0);
        await shoot(page, `${size}-${start.id}-after-done`);

        // Her desk request is gone from Today, and the result does not come back with Members.
        await go(page, '/');
        await see(page.getByRole('heading', { name: 'Today', exact: true }));
        await expect(request).toHaveCount(0);
        await go(page, '/members');
        await see(page.getByRole('group', { name: 'Filter members' }));
        await expect(line).toHaveCount(0);
        await expect(result).toHaveCount(0);
      });
    }
  });
}
