// R-829 (part B): old pass visits keep their company when a member's pass changes or stops, and an owner can move them
// after a wrong pick. An online gym; Riya and her QR visits are put on the pretend server as the gym server writes them.
// Pictures go to e2e/.results/uat (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { addDeskPerson, DESK, deskSaves, expectFitsPhone, openApp, secondPhone, see, sheet, signIn, startOnlineGym, tile } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const SIZES = [['phone', 360, 800, 'dark'], ['computer', 1280, 900, 'light']];
const LONG = 'Sri Venkateswara Fitness and Yoga Centre'; // 40 letters, the longest name the form takes

/** Riya on `company` since 15 October, with one QR visit on each day of `days` (no company on them). */
function putRiya(server, { company = 'FITPASS', days = ['2026-10-15', '2026-10-16', '2026-10-17'] } = {}) {
  const gymId = server.gym.gymId;
  server.version += 1;
  const put = (k, id, d) => server.records.set(`${k}:${id}`, { k, id, d, x: false, ver: server.version });
  put('member', 'riya', {
    id: 'riya', gymId, fullName: 'Riya Shah', phone: '+919829044444', email: null, gender: null, dateOfBirth: null, address: null,
    emergencyName: null, emergencyPhone: null, joinedOn: '2026-10-15', photoUri: null, notes: null, archived: false,
    passCompany: company, passSince: '2026-10-15', createdAt: 1, updatedAt: 1,
  });
  for (const day of days) {
    put('visit', `qr-${day}`, { id: `qr-${day}`, gymId, memberId: 'riya', visitedOn: day, checkedInAt: Date.parse(`${day}T07:00:00+05:30`), source: 'app' });
  }
}

async function onlineGym(page, theme) {
  await page.addInitScript((t) => localStorage.setItem('forgeai.theme.v1', t), theme);
  await page.setViewportSize({ width: 375, height: 812 });
  const server = await openApp(page);
  await startOnlineGym(page);
  return server;
}

const go = (page, path) => page.evaluate((p) => { window.location.hash = p; }, path);

/** Riya's page, read again from the server. */
async function riyaPage(page) {
  await go(page, '/members/riya');
  await page.reload();
  await see(page.getByRole('heading', { name: 'Riya Shah', exact: true }), { timeout: 15_000 });
}

/** Opens the edit form on Riya's page. `title`: the form's name in the language on screen. */
async function openEdit(page, title = 'Edit member') {
  await page.getByRole('button', { name: 'Edit', exact: true }).tap();
  const edit = sheet(page, title);
  const box = edit.getByTestId('r829-move-earlier');
  const pick = (company) => edit.getByRole('group', { name: 'Pass company' }).getByRole('button', { name: company, exact: true }).tap();
  await see(edit.getByRole('group', { name: 'Pass company' }).or(edit.getByLabel('Full name')));
  return { edit, box, pick };
}

const HINT =
  'Tick this only if FITPASS was picked by mistake. If you do not tick it, these 2 visits stay with FITPASS. You may not be able to undo this later.';

for (const [size, width, height, theme] of SIZES) {
  test(`R-829 ${size}: the company changes, stops and starts again, and old pass visits keep their company`, async ({ page }) => {
    test.setTimeout(150_000);
    const server = await onlineGym(page, theme);
    putRiya(server);
    await page.setViewportSize({ width, height });
    const main = page.getByRole('main');
    const shot = (name) => page.screenshot({ path: `${DIR}/r829-${size}-${name}.png` });
    const save = async (edit) => {
      await edit.getByRole('button', { name: 'Save changes' }).tap();
      await expect(edit).toBeHidden();
    };
    /** Pass visits shows exactly these lines: [company, visits]. */
    const passVisits = async (...want) => {
      await go(page, '/attendance/pass');
      const table = main.getByRole('table', { name: 'Visits by pass company' });
      for (const [company, visits] of want) {
        const line = table.getByRole('row').filter({ has: page.getByRole('cell', { name: company, exact: true }) });
        await expect(line.getByRole('cell')).toHaveText([company, 'Oct 2026', String(visits), '1']);
      }
      await expect(table.getByRole('row')).toHaveCount(want.length + 1);
    };
    const passTile = async (visits, company) => {
      await expect(tile(page, 'Pass visits this month').locator('div').first()).toHaveText(String(visits));
      await expect(tile(page, 'Pass visits this month')).toContainText(`For ${company}`);
    };
    const edited = async (change) => {
      await go(page, '/members/riya');
      const form = await openEdit(page);
      await change(form);
      await save(form.edit);
    };

    await riyaPage(page);
    await passTile(3, 'FITPASS');
    await passVisits(['FITPASS', 3]);

    // Nothing to move: the note alone shows no box. Closed before saving: nothing is sent.
    await go(page, '/members/riya');
    const sent = deskSaves(server);
    const first = await openEdit(page);
    await expect(first.box).toHaveCount(0);
    await first.pick('cultpass');
    await see(first.box);
    await expect(first.box).toContainText('Move 2 earlier FITPASS visits (since 15 Oct 2026) to cultpass too');
    await expect(first.box).toContainText(HINT);
    await expect(first.box.getByRole('checkbox')).not.toBeChecked();
    await expectFitsPhone(page, 'in Edit member with the box');
    await shot('1-owner-form');
    // Another choice clears the tick.
    await first.box.getByRole('checkbox').check();
    await first.pick('FITPASS');
    await expect(first.box).toHaveCount(0);
    await first.pick('cultpass');
    await expect(first.box.getByRole('checkbox')).not.toBeChecked();
    await first.box.getByRole('checkbox').check();
    await first.edit.getByRole('button', { name: 'Cancel' }).tap();
    await first.edit.getByTestId('form-close-yes').tap(); // R-1314: words were typed
    await expect(first.edit).toBeHidden();
    expect(deskSaves(server)).toBe(sent);

    // FITPASS to cultpass, no tick: today's visit counts for cultpass, the two earlier ones stay.
    await edited(({ pick }) => pick('cultpass'));
    await passTile(1, 'cultpass');
    await expectFitsPhone(page, 'on the member after the change');
    await shot('2-member-page');
    await passVisits(['FITPASS', 2], ['cultpass', 1]);
    // Riya stands in the list once for each company, but she is one person.
    await expect(tile(page, 'Pass members who came').locator('div').first()).toHaveText('1');
    await expectFitsPhone(page, 'on Pass visits');
    await shot('3-pass-visits');
    const [file] = await Promise.all([page.waitForEvent('download'), main.getByRole('button', { name: 'Download Excel file' }).tap()]);
    const lines = readFileSync(await file.path(), 'utf8').split(/\r\n/).filter(Boolean);
    expect(lines.slice(1).sort()).toEqual([
      '2026-10-15,FITPASS,Riya Shah,91 98290 44444,MettleUp app QR',
      '2026-10-16,FITPASS,Riya Shah,91 98290 44444,MettleUp app QR',
      '2026-10-17,cultpass,Riya Shah,91 98290 44444,MettleUp app QR',
    ]);
    await see(page.getByText('Exported 3 pass visits.'));

    // The pass stops: no box, and the two FITPASS visits stay.
    await edited(async ({ edit, box }) => {
      await edit.getByRole('checkbox', { name: 'Comes with a pass (FITPASS, cultpass and others)' }).uncheck();
      await expect(box).toHaveCount(0);
      await shot('4-owner-form-unticked');
    });
    await passVisits(['FITPASS', 2]);

    // FITPASS again: today's visit counts for it.
    await edited(async ({ edit, pick }) => {
      await edit.getByRole('checkbox', { name: 'Comes with a pass (FITPASS, cultpass and others)' }).check();
      await pick('FITPASS');
    });
    await passTile(3, 'FITPASS');
    await passVisits(['FITPASS', 3]);

    // To cultpass with the box: the two earlier visits move too.
    await edited(async ({ box, pick }) => {
      await pick('cultpass');
      await box.getByRole('checkbox').check();
      await shot('9-owner-form-ticked');
    });
    await see(page.getByText('Saved. 2 FITPASS visits moved to cultpass.'));
    await shot('10-moved');
    await passTile(3, 'cultpass');
    await passVisits(['cultpass', 3]);
    await shot('11-pass-visits-moved');
  });

  test(`R-829 ${size}: the box with one visit, with a long name and in Hinglish`, async ({ page }) => {
    const server = await onlineGym(page, theme);
    await page.setViewportSize({ width, height });
    const look = async (name, setUp, words, title) => {
      putRiya(server, setUp);
      await riyaPage(page);
      const { box, pick } = await openEdit(page, title);
      await pick('cultpass');
      await see(box);
      await expect(box).toContainText(words);
      await expectFitsPhone(page, `in Edit member, ${name}`);
      await page.screenshot({ path: `${DIR}/r829-${size}-${name}.png` });
    };
    // First with one visit; the second visit comes for the other two pictures.
    await look('5-one-visit', { days: ['2026-10-15'] }, 'Move 1 earlier FITPASS visit (15 Oct 2026) to cultpass too');
    await look('6-long-name', { company: LONG, days: ['2026-10-15', '2026-10-16'] }, `Move 2 earlier ${LONG} visits (since 15 Oct 2026) to cultpass too`);
    await page.evaluate(() => localStorage.setItem('forgeai.lang.v1', 'hinglish'));
    await look('7-hinglish', { days: ['2026-10-15', '2026-10-16'] }, 'FITPASS ki 2 purani visits (15 Oct 2026 se) ko bhi cultpass mein daalo', 'Member badlo');
  });
}

test('R-829 front desk: no box, and old pass visits keep their company', async ({ page, browser }) => {
  const server = await onlineGym(page, 'light');
  await addDeskPerson(page);
  putRiya(server);
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone);
  await desk.setViewportSize({ width: 360, height: 800 });
  await riyaPage(desk);
  const { edit, box, pick } = await openEdit(desk);
  await pick('cultpass');
  await expect(edit.getByRole('button', { name: 'cultpass', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(box).toHaveCount(0);
  await expectFitsPhone(desk, 'in Edit member at the front desk');
  await desk.screenshot({ path: `${DIR}/r829-phone-8-front-desk.png` });
  await edit.getByRole('button', { name: 'Save changes' }).tap();
  await expect(edit).toBeHidden();
  await expect.poll(() => server.records.get('member:riya').d.passCompany).toBe('cultpass');
  expect(server.rows('visit').map((v) => [v.visitedOn, v.passCompany]).sort()).toEqual([
    ['2026-10-15', 'FITPASS'],
    ['2026-10-16', 'FITPASS'],
    ['2026-10-17', 'cultpass'],
  ]);
});
