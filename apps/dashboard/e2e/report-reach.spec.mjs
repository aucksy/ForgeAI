// R-1211 (desk-choices-reach-each-device), row 26: while a request for a workout report waits, the member's page says if
// nobody in the app can see the question, and what to do. On the real screen of the gym panel, against the pretend gym
// server, on a phone (360 x 780) and on a computer (1280 x 800). The words come from the server's `reach` (0205; its rules
// are in supabase/tests/0205_pop_ups_when_it_counts.sql). Made-up people only.
// Pictures go to e2e/.results/uat/report-reach-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync, readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, expectFitsPhone, openApp, see, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 240_000 });
test.use({ serviceWorkers: 'block' });

const LOOKS = [
  { size: 'phone', width: 360, height: 780 },
  { size: 'computer', width: 1280, height: 800 },
];
const DAY = 86_400_000;
const ID = 'mem-reach';
const WAITING = 'Asked on 17 Oct 2026. Waiting for the member to say yes in the app.';
const LINES = {
  none: 'Asked on 17 Oct 2026. We did not find this member in the MettleUp app, so nobody has seen the question yet. Ask them to join your gym in the app and to verify the mobile number that you have here.',
  shared: 'Asked on 17 Oct 2026. More than one person on your list has this mobile number, so the app does not know who this is. Give each person their own number.',
  no_number: 'Asked on 17 Oct 2026. There is no full mobile number here for this member, so the app cannot show them the question. Add their mobile number first.',
  archived: 'Asked on 17 Oct 2026. This member is archived, so the app cannot show them the question. Tap “Restore member” first.',
};
const main = (page) => page.getByRole('main');

/** The report calls of the pretend server (0045). `report.reach` undefined: a server before 0205. */
function installReports(server) {
  const report = { reach: undefined, agreed: false, rows: [], asks: 0, csv: null };
  const base = server.answer.bind(server);
  const view = (r) => ({ ...r, agreed: report.agreed, ...(report.reach === undefined ? {} : { reach: report.agreed ? null : report.reach }) });
  server.answer = (fn, args) => {
    if (fn === 'owner_report_requests') {
      server.checkKey(args.p_key);
      return report.rows.map(view);
    }
    if (fn === 'owner_request_report') {
      server.checkKey(args.p_key);
      report.asks += 1;
      if (report.rows.length === 0) {
        const at = NOW.getTime();
        report.rows = [{ id: 'rep-1', status: 'pending', fromDay: '2026-01-05', createdAt: at, answeredAt: null, sentAt: null, expiresAt: at + 30 * DAY, rosterId: args.p_member, memberName: 'Asha Verma', requestedBy: 'Ramesh Sharma', workouts: null, sets: null, firstDay: null, lastDay: null }];
      }
      return view(report.rows[0]);
    }
    if (fn === 'owner_report_file') {
      server.checkKey(args.p_key);
      return { ...view(report.rows.find((r) => r.id === args.p_request)), csv: report.csv };
    }
    return base(fn, args);
  };
  return report;
}

/** A member that is on the gym server already (the page reads it at its next load). */
function putMember(server, over = {}) {
  const at = NOW.getTime() - 3_600_000;
  server.version += 1;
  server.records.set(`member:${ID}`, {
    k: 'member', id: ID, x: false, ver: server.version,
    d: {
      gymId: server.gym.gymId, id: ID, fullName: 'Asha Verma', phone: '+919829011003', email: null, gender: null, dateOfBirth: null, address: null,
      emergencyName: null, emergencyPhone: null, joinedOn: '2026-01-05', photoUri: null, notes: null, batch: null, archived: false, appUserId: null,
      createdAt: at, updatedAt: at, ...over,
    },
  });
}

/** The member's page, opened again. */
async function openPage(page, look) {
  await page.setViewportSize({ width: look.width, height: look.height });
  await page.evaluate((hash) => { window.location.hash = hash; }, `/members/${ID}`);
  await page.reload();
  await see(page.getByRole('heading', { name: 'Asha Verma', exact: true }), { timeout: 15_000 });
}

async function shot(page, look, name, at) {
  await see(at);
  await expectFitsPhone(page, `(${name})`);
  const box = await at.boundingBox();
  expect(box.x, `(${name}) the line starts on the screen`).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, `(${name}) the line ends on the screen`).toBeLessThanOrEqual(look.width);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${DIR}/report-reach-${look.size}-${name}.png`, animations: 'disabled' });
}

async function gym(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  const report = installReports(server);
  await startOnlineGym(page);
  putMember(server);
  return { server, report };
}

for (const look of LOOKS) {
  test(`R-1211 report, ${look.size}: a member who is not in the app: the line says it after the tap, and it changes when they join`, async ({ page }) => {
    const { report } = await gym(page);
    report.reach = 'none';
    await openPage(page, look);
    const ask = main(page).getByRole('button', { name: 'Request workout report' });
    await see(ask, { timeout: 15_000 });
    await ask.click();
    const line = main(page).getByText(LINES.none, { exact: true });
    await shot(page, look, 'none', line);
    expect(report.asks).toBe(1);
    // The request stays open: no second question, and no "Waiting" that nobody can answer.
    await expect(ask).toHaveCount(0);
    await expect(main(page).getByText(WAITING, { exact: true })).toHaveCount(0);

    // The member joins and verifies the number; the desk opens the page again.
    report.reach = 'ok';
    await openPage(page, look);
    await shot(page, look, 'ok', main(page).getByText(WAITING, { exact: true }));
    await expect(line).toHaveCount(0);

    // The member said yes.
    report.agreed = true;
    await openPage(page, look);
    await see(main(page).getByText('The member said yes. The report is on its way.', { exact: true }), { timeout: 15_000 });
    const download = main(page).getByRole('button', { name: 'Download full history' });
    await expect(download).toHaveCount(0);

    // The report came: the desk downloads it, and the file holds what the member's app sent.
    report.csv = 'Date,Exercise,Weight (kg),Reps\n2026-10-12,Bench Press,60,8\n';
    Object.assign(report.rows[0], { status: 'sent', answeredAt: NOW.getTime(), sentAt: NOW.getTime(), workouts: 1, sets: 1, firstDay: '2026-10-12', lastDay: '2026-10-12' });
    await openPage(page, look);
    await shot(page, look, 'sent', main(page).getByText('Sent on 17 Oct 2026: 1 workout, from 12 Oct 2026 to 12 Oct 2026.', { exact: true }));
    const [file] = await Promise.all([page.waitForEvent('download'), download.click()]);
    expect(file.suggestedFilename()).toBe('workout-report-asha-verma-2026-10-17.csv');
    const text = readFileSync(await file.path(), 'utf8');
    expect(text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim()).toBe(report.csv.trim());
  });

  test(`R-1211 report, ${look.size}: a number on two people, no number, an archived member, and a server before 0205`, async ({ page }) => {
    const { server, report } = await gym(page);
    server.answer('owner_request_report', { p_key: [...server.sessions.keys()][0], p_member: ID });
    const people = { shared: {}, no_number: { phone: '' }, archived: { archived: true } };
    for (const [reach, over] of Object.entries(people)) {
      putMember(server, over);
      report.reach = reach;
      await openPage(page, look);
      await shot(page, look, reach, main(page).getByText(LINES[reach], { exact: true }));
      await expect(main(page).getByText(WAITING, { exact: true })).toHaveCount(0);
    }
    // The button that the line names is on this page.
    await see(main(page).getByRole('button', { name: 'Restore member' }));

    putMember(server);
    report.reach = undefined;
    await openPage(page, look);
    await shot(page, look, 'older-server', main(page).getByText(WAITING, { exact: true }));
  });
}
