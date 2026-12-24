// F395 (owner, 16-17 Dec 2026): "Start as a new member" on the owner's TEST gym (Crispy Curves), above "Remove test
// member". UAT on the real panel screens with the pretend server (support.mjs). The test-gym calls are answered with
// page.route (a page route wins over the pretend server's context routes): owner_test_gym_status -> true, and each
// run of owner_start_test_member_fresh answers one of the four results (done, kept, mixed, no account).
// Built like r916-app-member-uat.spec.mjs. Pictures at 390 and 1280 px wide, light, go to
// e2e/.results/uat/f395-<size>-<state>.png (CI uploads them as "dashboard-uat-pictures"):
//   member-page        a member page with both buttons and the shared caption
//   joined-card        the "Joined in the app" card with both buttons
//   popup              the "Start ... again as a new member?" pop-up
//   members-done       Members with the done line (an account deleted)
//   members-kept       Members with the kept line (staff)
//   members-mixed      Members with the mixed line (one deleted, one kept: also used by another gym member)
//   members-none       Members with the no-account line
//   remove-still-works "Remove test member" still removes, with its own line
//   popup-hinglish     the pop-up in Hinglish
// Design: openspec/changes/start-as-new-member/design.md (E6, E7, E8).
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { addMember, expectFitsPhone, openApp, see, sheet, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const SIZES = { phone: { width: 390, height: 844 }, computer: { width: 1280, height: 900 } };

const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);

const appPerson = (id, name, phone = null, joined = '2026-10-15T10:00:00Z') => ({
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
const PHONE_STEP_END = 'On an iPhone, delete the app and install it again.';

const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

/**
 * The real server deletes the person (crm_records gone, the app link gone), so the list the app pulls next no longer
 * shows them. The pretend server does the same here (3.2 review: the pictures showed the removed person still listed).
 */
function forget(server, r) {
  const a = r.request().postDataJSON() || {};
  const rec = a.p_member ? server.records.get(`member:${a.p_member}`) : null;
  if (rec) {
    server.version += 1;
    rec.x = true;
    rec.ver = server.version;
  }
  if (a.p_app_member) server.appMembers = server.appMembers.filter((p) => p.member_id !== a.p_app_member);
  return server.version;
}

/** The test-gym calls, answered on this page. `state.accounts` is read at the moment of each call. */
async function testGymRoutes(page, state, server) {
  await page.route(/\/rest\/v1\/rpc\/owner_test_gym_status/, (r) => r.fulfill(json(true)));
  await page.route(/\/rest\/v1\/rpc\/owner_test_removed_ids/, (r) => r.fulfill(json([])));
  await page.route(/\/rest\/v1\/rpc\/owner_start_test_member_fresh/, (r) => {
    state.freshCalls += 1;
    const version = forget(server, r);
    return r.fulfill(json({ ok: true, version, removed: REMOVED, accounts: state.accounts }));
  });
  await page.route(/\/rest\/v1\/rpc\/owner_remove_test_member/, (r) => {
    state.removeCalls += 1;
    const version = forget(server, r);
    return r.fulfill(json({ ok: true, version, removed: REMOVED }));
  });
}

/** The one-time line on Members. */
const notice = (page, text) => page.getByRole('status').filter({ hasText: text });

/** F476: the result opens as a pop-up with the same words; "Done" closes it and the line stays on Members. */
async function closeResult(page, name, words) {
  const result = sheet(page, `You removed ${name}`);
  await expect(result.getByTestId('removed-result')).toContainText(words);
  await result.getByTestId('removed-result-done').tap();
  await expect(result).toHaveCount(0);
}

for (const size of ['phone', 'computer']) {
  test.describe(size, () => {
    // The computer is a computer (isMobile off; touch stays on for the shared helpers' tap()). With phone emulation at
    // 1280 px a full-page picture briefly redrew the phone layout, which closed the open pop-up (TF-121, run 49985140428).
    test.use(size === 'phone' ? { viewport: SIZES.phone } : { viewport: SIZES.computer, isMobile: false });

    test(`F395 ${size}: Start as a new member, four results, Remove test member still works, Hinglish pop-up`, async ({ page }) => {
      test.setTimeout(240_000);
      // A pop-up is pictured as the screen shows it (the page behind it cannot scroll); a page in full.
      const shot = async (name, fullPage = true) => {
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${DIR}/f395-${size}-${name}.png`, fullPage });
      };
      const fits = async (where) => {
        if (size === 'phone') await expectFitsPhone(page, where);
      };
      await page.addInitScript(() => localStorage.setItem('forgeai.theme.v1', 'light'));
      const state = { accounts: { reset: 1, kept: [] }, freshCalls: 0, removeCalls: 0 };
      const server = await openApp(page);
      await testGymRoutes(page, state, server);
      await startOnlineGym(page);
      server.appMembers = [appPerson('app-neha', 'Neha Gupta', null, '2026-10-16T08:00:00Z')];
      const main = page.getByRole('main');

      // 1. A member page: "Start as a new member" above "Remove test member", one caption under both.
      await addMember(page, { name: 'Asha Verma', phone: '98290 41001' });
      const fresh = main.getByTestId('start-as-new-member');
      const remove = main.getByTestId('remove-test-member');
      await see(fresh);
      await see(remove);
      await expect(fresh).toHaveText('Start as a new member');
      await expect(remove).toHaveText('Remove test member');
      await see(main.getByText('These buttons only show on your test gym.', { exact: true }));
      const [fb, rb] = [await fresh.boundingBox(), await remove.boundingBox()];
      expect(fb && rb && fb.y < rb.y, 'Start as a new member sits above Remove test member').toBe(true);
      await fits('on the member page');
      await shot('member-page');

      // 2. The pop-up asks first; "Keep member" closes it and nothing is called.
      await fresh.tap();
      const pop = sheet(page, 'Start Asha Verma again as a new member?');
      await see(pop);
      await see(pop.getByText(/^This removes Asha Verma from this gym and deletes everything about them here, the same as "Remove test member"\. It also deletes their MettleUp app account and the workouts saved in it\.$/));
      await see(pop.getByText('You cannot undo this.', { exact: true }));
      // Only one Asha Verma here, so the pop-up names no other person (R-874: the who line's test name).
      await expect(pop.getByTestId('start-as-new-member-who')).toHaveCount(0);
      await see(pop.getByText(/We keep an app account that is also used at a real gym, by gym staff, by another gym member or for MettleUp Plus\. We tell you if that happens\.$/));
      await expect(pop.getByTestId('start-as-new-member-confirm')).toHaveText('Start as new');
      await expect(pop.getByTestId('start-as-new-member-keep')).toHaveText('Keep member');
      await fits('in the pop-up');
      await shot('popup', false);
      await pop.getByTestId('start-as-new-member-keep').tap();
      await expect(pop).toBeHidden();
      expect(state.freshCalls).toBe(0);

      // 3. Done: an account was deleted; Members shows the done line with the phone step.
      await fresh.tap();
      await sheet(page, 'Start Asha Verma again as a new member?').getByTestId('start-as-new-member-confirm').tap();
      await closeResult(page, 'Asha Verma', 'Asha Verma can start again as a new member.');
      await see(notice(page, 'Asha Verma can start again as a new member. We deleted their MettleUp app account. Now clear the app on their phone.'));
      await expect(notice(page, 'Asha Verma can start again')).not.toHaveAttribute('data-warn', 'true'); // full success: no amber
      await expect(notice(page, 'Asha Verma can start again')).toContainText('"Clear storage"');
      await expect(notice(page, 'Asha Verma can start again')).toContainText(PHONE_STEP_END);
      await expect(main.getByText('Asha Verma', { exact: true })).toHaveCount(0);
      expect(state.freshCalls).toBe(1);
      await shot('members-done');

      // 4. Kept (staff): nothing deleted, the reason named.
      state.accounts = { reset: 0, kept: ['STAFF'] };
      await addMember(page, { name: 'Bala Iyer', phone: '98290 41002' });
      await main.getByTestId('start-as-new-member').tap();
      await sheet(page, 'Start Bala Iyer again as a new member?').getByTestId('start-as-new-member-confirm').tap();
      await closeResult(page, 'Bala Iyer', 'because it is also used by gym staff.');
      await see(notice(page, 'You removed Bala Iyer from this gym. We kept their MettleUp app account, because it is also used by gym staff.'));
      await expect(notice(page, 'You removed Bala Iyer')).toHaveAttribute('data-warn', 'true'); // amber: the job is not finished
      await expect(notice(page, 'You removed Bala Iyer')).toContainText(PHONE_STEP_END);
      await shot('members-kept');

      // 5. Mixed: one deleted, one kept (also used by another gym member). 0166: an older account is reset, never kept.
      state.accounts = { reset: 1, kept: ['OTHER_MEMBER'] };
      await addMember(page, { name: 'Chitra Das', phone: '98290 41003' });
      await main.getByTestId('start-as-new-member').tap();
      await sheet(page, 'Start Chitra Das again as a new member?').getByTestId('start-as-new-member-confirm').tap();
      await closeResult(page, 'Chitra Das', 'because it is also used by another gym member.');
      await see(notice(page, 'You removed Chitra Das from this gym and deleted 1 of their MettleUp app accounts. We kept another one, because it is also used by another gym member.'));
      await expect(notice(page, 'You removed Chitra Das')).toHaveAttribute('data-warn', 'true'); // amber: the job is not finished
      await shot('members-mixed');

      // 6. No account found: the app's own path.
      state.accounts = { reset: 0, kept: [] };
      await addMember(page, { name: 'Dev Malhotra', phone: '98290 41004' });
      await main.getByTestId('start-as-new-member').tap();
      await sheet(page, 'Start Dev Malhotra again as a new member?').getByTestId('start-as-new-member-confirm').tap();
      await closeResult(page, 'Dev Malhotra', 'We could not find a MettleUp app account to delete from here.');
      await see(notice(page, 'You removed Dev Malhotra from this gym. We could not find a MettleUp app account to delete from here.'));
      await expect(notice(page, 'You removed Dev Malhotra')).toHaveAttribute('data-warn', 'true'); // amber: the job is not finished
      await expect(notice(page, 'You removed Dev Malhotra')).toContainText(
        'Go to the "Profile" tab, tap "Settings" (the gear at the top right), tap "Erase or start over" under "Your data", tap "Erase all data" and choose "Delete my account".',
      );
      await shot('members-none');
      expect(state.freshCalls).toBe(4);

      // 7. Still works: "Remove test member" removes with its own words and its own call.
      await addMember(page, { name: 'Esha Kapoor', phone: '98290 41005' });
      await main.getByTestId('remove-test-member').tap();
      await sheet(page, 'Remove Esha Kapoor completely?').getByTestId('remove-test-member-confirm').tap();
      await closeResult(page, 'Esha Kapoor', 'You removed Esha Kapoor and everything your gym had about them.');
      await see(notice(page, 'You removed Esha Kapoor and everything your gym had about them. Their MettleUp app account and workouts stay, and they can join your gym again as a new member with your gym code.'));
      // 3.2 review: the removed person leaves the list (the pretend server forgets them, as the real one does).
      await expect(main.getByText('Esha Kapoor', { exact: true })).toHaveCount(0);
      expect(state.removeCalls).toBe(1);
      expect(state.freshCalls).toBe(4);
      await shot('remove-still-works');

      // 8. The "Joined in the app" card: both buttons under someone who is only in the app.
      await go(page, '/members/app');
      const card = main.getByTestId('joined-app-card').filter({ hasText: 'Neha Gupta' });
      await see(card);
      const area = main.getByTestId('remove-test-member-area').first();
      await see(area.getByTestId('start-as-new-member'));
      await see(area.getByTestId('remove-test-member'));
      await fits('on Joined in the app');
      await shot('joined-card');

      // 9. Hinglish: the pop-up's own words.
      await addMember(page, { name: 'Farah Khan', phone: '98290 41006' });
      await page.evaluate(() => localStorage.setItem('forgeai.lang.v1', 'hinglish'));
      await page.reload();
      const freshHi = page.getByRole('main').getByTestId('start-as-new-member');
      await see(freshHi, { timeout: 15_000 });
      await expect(freshHi).toHaveText('Naye member ki tarah shuru karein');
      await see(page.getByText('Ye buttons sirf aapke test gym par dikhte hain.', { exact: true }));
      await freshHi.tap();
      const popHi = sheet(page, 'Farah Khan ko naye member ki tarah dobara shuru karein?');
      await see(popHi);
      await expect(popHi.getByTestId('start-as-new-member-confirm')).toHaveText('Naye sire se shuru karein');
      await see(popHi.getByText(/^Farah Khan is gym se hat jayenge/));
      await fits('in the Hinglish pop-up');
      await shot('popup-hinglish', false);
      await popHi.getByTestId('start-as-new-member-keep').tap();
      await page.evaluate(() => localStorage.setItem('forgeai.lang.v1', 'en'));
    });
  });
}
