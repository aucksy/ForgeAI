// R-1364 (openspec closed-days-are-not-staying-away): after the gym was closed for 10 days, members who could not come
// are on no list, and "Last visit" is red only when the label on the page is a warning too. Real screens, against the
// fake gym server (support.mjs), on Saturday 17 Oct 2026; the gym was closed from 7 to 16 October.
//  Meena came every second day until 6 October: on no list, "Not back yet", not red.
//  Pooja comes once a week, last on 2 October (15 days): "Training", not red.
//  Kavita really stopped, on 10 September: on the list, "Gone quiet", red.
// Pictures go to e2e/.results/uat/r1364-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { TODAY, addMember, addPlan, expectFitsPhone, openApp, see, sell, startOnlineGym, themeByEvents, tile, wait } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const PHONE = { width: 360, height: 800 };
const COMPUTER = { width: 1280, height: 900 };

const day = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const every = (from, to, step) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => to - i * step);

/** Another device of the gym saved these. */
function put(server, k, d) {
  server.version += 1;
  server.records.set(`${k}:${d.id}`, { k, id: d.id, d, x: false, ver: server.version });
}

async function shots(page, name) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await expectFitsPhone(page, name);
  await page.screenshot({ path: `${DIR}/r1364-phone-${name}.png`, animations: 'disabled', fullPage: true });
  await page.setViewportSize(COMPUTER);
  await page.screenshot({ path: `${DIR}/r1364-computer-${name}.png`, animations: 'disabled', fullPage: true });
  await page.setViewportSize(PHONE);
}

test('R-1364 after 10 closed days the lists name only the member who really stopped, and "Last visit" agrees with the label', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize(PHONE);
  const server = await openApp(page);
  await startOnlineGym(page);
  await themeByEvents(page, 'dark');
  await addPlan(page, { name: 'Yearly', price: '5000', months: '12' });
  await addMember(page, { name: 'Asha Verma', phone: '98290 11001' });
  await sell(page, { received: '5000' });
  const [asha] = server.rows('member');
  const [plan] = server.rows('membership');

  const people = [
    { id: 'meena', fullName: 'Meena Joshi', phone: '+919829011002', came: every(-70, -11, 2) },
    { id: 'pooja', fullName: 'Pooja Verma', phone: '+919829011003', came: every(-70, -15, 7) },
    { id: 'kavita', fullName: 'Kavita Singh', phone: '+919829011004', came: every(-70, -37, 3) },
    { id: 'ravi', fullName: 'Ravi Kumar', phone: '+919829011005', came: [0, ...every(-70, -11, 1)] },
  ];
  for (const p of people) {
    put(server, 'member', { ...asha, id: p.id, fullName: p.fullName, phone: p.phone, joinedOn: day(-200), requestId: null });
    put(server, 'membership', { ...plan, id: `ms-${p.id}`, memberId: p.id, startsOn: day(-200), endsOn: day(160), requestId: null });
    for (const n of p.came) {
      put(server, 'visit', { id: `${p.id}:${day(n)}`, gymId: asha.gymId, memberId: p.id, visitedOn: day(n), checkedInAt: Date.parse(`${day(n)}T18:00:00+05:30`), source: 'desk' });
    }
  }
  await wait(page, 16_000); // the panel's own look every 15 seconds brings them

  const main = page.getByRole('main');
  const go = (path) =>
    page.evaluate((p) => {
      window.location.hash = p;
    }, path);

  await go('/attendance/risk');
  await see(main.getByText('Kavita Singh').first(), { timeout: 15_000 });
  await expect(main.getByText('Days when nobody came to the gym are not counted.')).toHaveCount(1);
  await expect(main.getByText('Meena Joshi')).toHaveCount(0);
  await expect(main.getByText('Pooja Verma')).toHaveCount(0);
  await shots(page, 'losing-the-habit');

  /** The colour of the number on "Last visit". */
  const colourOf = async (id, name, label) => {
    await go(`/members/${id}`);
    await see(main.getByText(name).first(), { timeout: 15_000 });
    await see(main.getByText(label, { exact: true }).first(), { timeout: 15_000 });
    await shots(page, `member-${id}`);
    return tile(page, 'Last visit').evaluate((el) => {
      const texts = [...el.querySelectorAll('*')].filter((x) => x.childElementCount === 0 && x.textContent.trim() !== '' && x.textContent.trim() !== 'Last visit');
      return getComputedStyle(texts[0]).color;
    });
  };
  const calm = await colourOf('ravi', 'Ravi Kumar', 'Training');
  expect(await colourOf('pooja', 'Pooja Verma', 'Training')).toBe(calm);
  expect(await colourOf('meena', 'Meena Joshi', 'Not back yet')).toBe(calm);
  expect(await colourOf('kavita', 'Kavita Singh', 'Away for weeks')).not.toBe(calm);

  // Kavita left the gym: the empty list does not say that everybody comes as usual, because nobody knows that yet.
  put(server, 'member', { ...asha, id: 'kavita', fullName: 'Kavita Singh', phone: '+919829011004', joinedOn: day(-200), requestId: null, archived: true });
  await go('/attendance/risk');
  await wait(page, 16_000);
  await see(main.getByText('Nobody is on this list now'), { timeout: 15_000 });
  await expect(main.getByText(/^Nobody checked in from .*7 Oct.* to .*16 Oct.*\. These days do not count as staying away\. If members did come, add their visits\.$/)).toHaveCount(1);
  await expect(main.getByText('is coming as usual')).toHaveCount(0);
  await shots(page, 'empty-list');
});
