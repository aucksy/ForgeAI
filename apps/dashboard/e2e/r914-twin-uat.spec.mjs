// R-914 slice 1 (owner, 5 Dec 2026 "Yes, both"; docs/designs/R-914.md, board docs/designs/R-914-board.dc.html): a member
// who got the MettleUp app again and joined a second time shows twice in "Joined in the app". Under the OLDER of two
// same-name entries: "Possible duplicate", one line with both dates, and for the owner "Remove older one" (a pop-up
// first) and "Keep both". UAT on the real screen with the pretend server (support.mjs) answering 0146's
// owner_app_members (not_twin_of) and owner_app_member_twin the way the migration does (the real one is
// supabase/tests/0146_possible_duplicate.sql). Pictures: e2e/.results/uat/r914-<size>-<theme>-<state>.png.
//
// The app list (clock 17 Oct 2026): Ravi Kumar joined 1 Oct, last opened 2 Oct; Ravi Kumar again joined 2 Oct (a
// reinstall). Priya Nair twice the same way (two real people with one name: Keep both). Arjun Mehta twice, but the
// server finds the older one opened the app meanwhile (NOT_QUIET). Seema Joshi twice with different numbers (never
// tagged). Before 0146 (no not_twin_of) nothing shows at all.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { DESK, Refusal, addDeskPerson, expectFitsPhone, expectNothingPastScreen, open, openApp, secondPhone, see, sheet, signIn, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);

const person = (id, name, joined, seen, phone = null) => ({
  member_id: id, name, phone, roster_id: null, joined_at: joined, last_seen: seen, orders: 0, spent_p: 0, not_twin_of: [],
});

function appList() {
  return [
    person('app-ravi-old', 'Ravi Kumar', '2026-10-01T05:00:00Z', '2026-10-02T04:00:00Z'),
    person('app-ravi-new', 'Ravi Kumar', '2026-10-02T05:00:00Z', '2026-10-16T12:00:00Z'),
    person('app-priya-old', 'Priya Nair', '2026-09-20T05:00:00Z', '2026-09-21T05:00:00Z'),
    person('app-priya-new', 'Priya Nair', '2026-09-21T06:00:00Z', '2026-10-15T05:00:00Z'),
    person('app-arjun-old', 'Arjun Mehta', '2026-09-10T05:00:00Z', '2026-09-11T05:00:00Z'),
    person('app-arjun-new', 'Arjun Mehta', '2026-09-11T06:00:00Z', '2026-10-16T05:00:00Z'),
    person('app-seema-a', 'Seema Joshi', '2026-09-01T05:00:00Z', '2026-09-02T05:00:00Z', '+919000011111'),
    person('app-seema-b', 'Seema Joshi', '2026-09-03T05:00:00Z', '2026-10-16T05:00:00Z', '+919000022222'),
  ];
}

/** 0146 on the pretend server: owner only; remove = the older one leaves; keep = not asked about this pair again. */
function installTwins(server) {
  const asked = [];
  const base = server.answer.bind(server);
  server.answer = (fn, args) => {
    if (fn !== 'owner_app_member_twin') return base(fn, args);
    server.calls.push(fn);
    asked.push({ older: args.p_older, newer: args.p_newer, action: args.p_action });
    const who = server.who(args.p_key);
    if (who.role !== 'owner') throw new Refusal('OWNER_ONLY');
    if (args.p_older === 'app-arjun-old') {
      // He opened the app meanwhile: the server says so, and a fresh read shows him as just seen.
      server.appMembers.find((m) => m.member_id === 'app-arjun-old').last_seen = '2026-10-17T04:00:00Z'; // the pretend today
      throw new Refusal('NOT_QUIET');
    }
    const older = server.appMembers.find((m) => m.member_id === args.p_older);
    if (!older) throw new Refusal('GONE');
    if (args.p_action === 'remove') server.appMembers = server.appMembers.filter((m) => m.member_id !== args.p_older);
    else older.not_twin_of = [...older.not_twin_of, args.p_newer];
    return { ok: true };
  };
  return asked;
}

for (const size of [{ name: 'phone', width: 390, height: 844 }, { name: 'computer', width: 1280, height: 860 }]) {
  for (const theme of ['light', 'dark']) {
    test(`R-914 ${size.name} ${theme}: Possible duplicate under the older entry; Remove older one, Keep both, a refusal`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.addInitScript((t) => localStorage.setItem('forgeai.theme.v1', t), theme);
      const shot = async (name) => {
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${DIR}/r914-${size.name}-${theme}-${name}.png`, fullPage: true });
      };
      const server = await openApp(page);
      const asked = installTwins(server);
      await startOnlineGym(page);
      server.appMembers = appList();
      await go(page, '/members/app');
      const main = page.getByRole('main');
      const notes = main.getByTestId('twin-note');

      // 1. Three tags: the older Ravi, Priya and Arjun; never the newer ones, never Seema (different numbers).
      await see(main.getByText('Ravi Kumar joined again on 2 Oct, maybe after getting the app again. This older one has not opened the app since 2 Oct. If they are the same person, you can remove this older one.'));
      await expect(notes).toHaveCount(3);
      await expect(main.getByText('Possible duplicate', { exact: true })).toHaveCount(3);
      await expect(notes.filter({ hasText: 'Seema Joshi' })).toHaveCount(0);
      if (size.name === 'phone') {
        await expectFitsPhone(page, 'in Joined in the app with Possible duplicate');
        await expectNothingPastScreen(page, 'in Joined in the app with Possible duplicate');
      }
      await shot('1-list');

      // 2. Remove older one -> the pop-up (Cancel keeps everything).
      const ravi = notes.filter({ hasText: 'Ravi Kumar joined again' });
      await ravi.getByTestId('twin-remove').click();
      const sheetBox = sheet(page, 'Remove the older Ravi Kumar?');
      await see(sheetBox);
      await see(sheetBox.getByText('This removes the Ravi Kumar who joined on 1 Oct and has not opened the app since 2 Oct. The newer Ravi Kumar, who joined on 2 Oct, stays on your list.'));
      await see(sheetBox.getByText('Only do this if both are the same person. You cannot undo it. If you remove the wrong person, they need to join again with your gym code.'));
      await shot('2-popup');
      await sheetBox.getByTestId('twin-cancel').click();
      await expect(sheetBox).toHaveCount(0);
      expect(asked).toHaveLength(0);

      // 3. Remove for real: the line, Ravi shows once, his tag is gone.
      await ravi.getByTestId('twin-remove').click();
      await sheet(page, 'Remove the older Ravi Kumar?').getByTestId('twin-confirm').click();
      await see(main.getByTestId('twin-done'));
      await expect(main.getByTestId('twin-done')).toHaveText('We removed the older one. Ravi Kumar now shows once.');
      expect(asked[0]).toEqual({ older: 'app-ravi-old', newer: 'app-ravi-new', action: 'remove' });
      await expect(main.getByTestId('joined-app-card').filter({ hasText: 'Ravi Kumar' })).toHaveCount(1);
      await expect(notes).toHaveCount(2);
      await shot('3-removed');

      // 4. Keep both on Priya: the line, her tag never comes back.
      await notes.filter({ hasText: 'Priya Nair joined again' }).getByTestId('twin-keep').click();
      await expect(main.getByTestId('twin-done')).toHaveText('We kept both, and we will not ask you about these two again.');
      expect(asked[1]).toEqual({ older: 'app-priya-old', newer: 'app-priya-new', action: 'keep' });
      await expect(notes).toHaveCount(1);
      await expect(main.getByTestId('joined-app-card').filter({ hasText: 'Priya Nair' })).toHaveCount(2);

      // 5. The server refuses Arjun (he opened the app meanwhile): said plainly inside the pop-up, nothing removed.
      const arjun = notes.filter({ hasText: 'Arjun Mehta joined again' });
      await arjun.getByTestId('twin-remove').click();
      const arjunSheet = sheet(page, 'Remove the older Arjun Mehta?');
      await arjunSheet.getByTestId('twin-confirm').click();
      // The pop-up closes, the reason shows at the top, the list reads again: Arjun is just seen, so no tag, no button.
      await expect(arjunSheet).toHaveCount(0);
      await see(main.getByTestId('twin-done'));
      await expect(main.getByTestId('twin-done')).toHaveText('We could not remove this older Arjun Mehta, because they opened the app in the last 3 days. If they are two different people with the same name, tap "Keep both".');
      await expect(notes).toHaveCount(0);
      await shot('4-refused');
      await expect(main.getByTestId('joined-app-card').filter({ hasText: 'Arjun Mehta' })).toHaveCount(2);

      // 6. All members still opens; the remaining people are listed (the tag lives only in "Joined in the app").
      if (size.name === 'phone') await open(page, 'Members');
      else await go(page, '/members');
      await see(page.getByRole('heading', { name: 'Members', exact: true }));
      await shot('5-all-members');
    });
  }
}

test('R-914 phone: the front desk sees the tag and that only the owner can remove it; a server before 0146 shows nothing', async ({ page, browser }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  installTwins(server);
  await startOnlineGym(page);
  await addDeskPerson(page);
  server.appMembers = appList();
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone);
  await go(desk, '/members/app');
  const main = desk.getByRole('main');
  await see(main.getByText('Possible duplicate', { exact: true }).first());
  await expect(main.getByTestId('twin-note')).toHaveCount(3);
  // R-914 feel review A: the desk's line says the owner can remove it, never "you can remove".
  await expect(main.getByText(/If they are the same person, the gym owner can remove this older one\.$/)).toHaveCount(3);
  await expect(main.getByText(/you can remove this older one/)).toHaveCount(0);
  await expect(main.getByTestId('twin-remove')).toHaveCount(0);
  await expect(main.getByTestId('twin-keep')).toHaveCount(0);
  await desk.waitForTimeout(300);
  await desk.screenshot({ path: `${DIR}/r914-phone-light-6-desk.png`, fullPage: true });

  // A server before 0146 sends no not_twin_of: no tag, no buttons (they would call a function that is not there).
  server.appMembers = appList().map(({ not_twin_of, ...m }) => m);
  await go(page, '/members');
  await go(page, '/members/app');
  await see(page.getByRole('main').getByTestId('joined-app-card').first());
  await expect(page.getByRole('main').getByTestId('twin-note')).toHaveCount(0);
  await expect(page.getByRole('main').getByText('Possible duplicate', { exact: true })).toHaveCount(0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/r914-phone-light-7-before-0146.png`, fullPage: true });
});
