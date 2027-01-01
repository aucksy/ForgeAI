// R-1402 (openspec gym-feed, 1.14 to 1.20): the page "Gym feed" of the gym panel, and "Feed reports" of HQ, as people use them.
// The pretend servers: gym-feed.seed.mjs, and the routes of HQ below. Pictures: e2e/.results/uat/gym-feed-*.png and hq-feed-*.png.
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { expect, test } from '@playwright/test';

import { DESK, NOW, addDeskPerson, expectFitsPhone, expectNothingPastScreen, fixClock, installAlertInbox, secondPhone, see, signIn, wait } from './support.mjs';
import { FACES, feedServer } from './gym-feed.seed.mjs';
import { calmGym, show } from './today-calm.seed.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 240_000 });
test.use({ serviceWorkers: 'block' });

const PHONE = { width: 360, height: 800, theme: 'dark', path: '/feed' };
const COMPUTER = { width: 1280, height: 900, theme: 'light', path: '/feed' };
const NET = ['**/rest/v1/rpc/**', '**/api/pay/**'];
const drop = (route) => route.abort('internetdisconnected');
const main = (page) => page.getByRole('main');
const part = (page, id) => main(page).getByTestId(id);
const said = (page, words) => page.getByRole('status').filter({ hasText: words });
const changes = (st) => st.calls.filter(([fn]) => fn !== 'owner_feed');

/** Each picture starts at the top of the page, without the message of the step before it. */
async function shot(page, name, { full = false } = {}) {
  const toast = page.locator('[data-floating="toast"]');
  if (await toast.count()) await wait(page, 6_000);
  await expect(toast).toHaveCount(0);
  if (!(await page.getByRole('dialog').count())) await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
  await expectFitsPhone(page, `(${name})`);
  if (await page.getByRole('dialog').count()) await expectNothingPastScreen(page, `(${name})`, { scope: '[role="dialog"]' });
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage: full, animations: 'disabled' });
}

test('the owner: the alert opens the page; reports, workouts, remove and put back, stop and allow, and the switch', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  const st = feedServer(server);
  const box = installAlertInbox(server);
  box.on = true;
  box.list.push({ id: 'fr1', kind: 'feed_report', line: 'A member reported a workout in the Gym feed. Please look at it within 24 hours.', route: '/feed', at: NOW.getTime() - 600_000, urgent: true });

  await show(page, { ...PHONE, path: '/' });
  await page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications/ })).click();
  const alert = page.getByRole('dialog', { name: 'Notifications' }).locator('[data-band="today"] [data-alert-card="fr1"]');
  await see(alert, { timeout: 15_000 });
  await expect(alert.getByTestId('bell-verb')).toHaveText('See report');
  await alert.getByTestId('bell-verb').click();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#/feed');

  await see(part(page, 'feed-sharing'), { timeout: 15_000 });
  await expect(part(page, 'feed-sharing')).toHaveText('8 of 42 members in the app share their workouts');
  await expect(main(page).getByRole('heading', { level: 2 }).first()).toHaveText('Reports');
  await expect(part(page, 'feed-posts').getByRole('listitem')).toHaveCount(30);
  await expect(part(page, 'report-by')).toHaveText(['Please answer now.', 'The 24 hours are over. Please answer now.']);
  await expect.poll(() => part(page, 'report-photo').evaluate((i) => i.naturalWidth)).toBeGreaterThan(50);
  await shot(page, 'gym-feed-owner-phone');
  await shot(page, 'gym-feed-owner-phone-whole', { full: true });
  await show(page, COMPUTER);
  await see(part(page, 'feed-posts'), { timeout: 15_000 });
  await shot(page, 'gym-feed-owner-wide');

  // The same page in Hinglish, with the reports and a question.
  for (const [name, view] of [['wide', COMPUTER], ['phone', PHONE]]) {
    await show(page, { ...view, lang: 'hinglish' });
    await see(part(page, 'feed-posts'), { timeout: 15_000 });
    await expect(part(page, 'feed-sharing')).toHaveText('App ke 42 members mein se 8 apne workouts share karte hain');
    await shot(page, `gym-feed-hinglish-${name}`, { full: name === 'phone' });
  }
  await part(page, 'report-stop').first().click();
  await expect(page.getByRole('dialog')).toContainText('Unki membership nahi badlegi.');
  await shot(page, 'gym-feed-hinglish-stop');
  await page.getByTestId('feed-no').click();
  await show(page, PHONE);

  // A page of 30, then the rest; what was shown stays after a change.
  await part(page, 'feed-more').click({ timeout: 15_000 });
  await expect(part(page, 'feed-posts').getByRole('listitem')).toHaveCount(32);
  await expect(part(page, 'feed-more')).toHaveCount(0);

  // Remove asks first, and "Cancel" sends nothing.
  const first = part(page, 'feed-posts').getByRole('listitem').first();
  await expect(first).toContainText('Aditi Rao');
  await first.getByTestId('post-menu').click();
  await see(page.getByTestId('menu-stop'));
  await shot(page, 'gym-feed-owner-menu');
  await page.getByTestId('menu-remove').click();
  await expect(page.getByRole('dialog')).toContainText('Aditi Rao will read that the gym removed it. It stays in their own app.');
  await shot(page, 'gym-feed-owner-remove');
  await page.getByTestId('feed-no').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(changes(st)).toEqual([]);
  await first.getByTestId('post-menu').click();
  await page.getByTestId('menu-remove').click();
  await page.getByTestId('feed-yes').click();
  await see(said(page, 'Removed from the feed.'));
  await expect(part(page, 'feed-posts').getByRole('listitem')).toHaveCount(31);
  const gone = part(page, 'feed-removed').getByRole('listitem').filter({ hasText: 'Aditi Rao' }).filter({ hasText: 'Ramesh Sharma' });
  await expect(gone).toContainText('Removed by Ramesh Sharma on 17 Oct');
  await expect(part(page, 'feed-removed').getByRole('listitem').filter({ hasText: 'Removed by MettleUp' }).getByRole('button')).toHaveCount(0);
  await gone.getByTestId('post-back').click();
  await see(said(page, 'The workout is in the feed again.'));
  await expect(first).toContainText('Aditi Rao');

  // The report about a person, kept; the one about a workout, removed.
  const reports = part(page, 'feed-reports').getByRole('listitem');
  await reports.filter({ hasText: 'Karan Malhotra' }).getByTestId('report-keep').click();
  await see(said(page, 'Kept. The report is closed.'));
  await expect(reports).toHaveCount(1);
  await reports.getByTestId('report-remove').click();
  await page.getByTestId('feed-yes').click();
  await see(said(page, 'Removed from the feed.'));
  await expect(part(page, 'feed-reports')).toHaveCount(0);
  expect(changes(st).slice(-2).map(([, a]) => [a.p_report, a.p_remove])).toEqual([[2, false], [1, true]]);

  // Stop needs a reason of 3 letters.
  await first.getByTestId('post-menu').click();
  await page.getByTestId('menu-stop').click();
  await expect(page.getByTestId('feed-yes')).toBeDisabled();
  await page.getByRole('dialog').getByRole('textbox').fill('Rude words, two times');
  await shot(page, 'gym-feed-owner-stop');
  await page.getByTestId('feed-yes').click();
  await see(said(page, 'Aditi Rao is stopped.'));
  const stopped = part(page, 'feed-stopped').getByRole('listitem');
  await expect(stopped).toContainText('Rude words, two times');
  await expect(part(page, 'feed-posts')).not.toContainText('Aditi Rao');
  await wait(page, 6_000); // the message of the step before is gone
  await stopped.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${DIR}/gym-feed-owner-stopped.png`, animations: 'disabled' });
  await stopped.getByTestId('member-allow').click();
  await see(said(page, 'Aditi Rao can use the Gym feed again.'));
  await expect(part(page, 'feed-stopped')).toHaveCount(0);

  // Somebody else was faster: the page says so and reads the list again.
  st.refuse = 'BY_METTLEUP';
  await first.getByTestId('post-menu').click();
  await page.getByTestId('menu-remove').click();
  await page.getByTestId('feed-yes').click();
  await see(said(page, 'MettleUp decided this, so the gym cannot change it.'));

  // Off and on again.
  await part(page, 'feed-switch').click();
  await expect(page.getByRole('dialog', { name: 'Turn the Gym feed off?' })).toContainText('You can turn it on again within 30 days and all posts come back.');
  await shot(page, 'gym-feed-owner-turn-off');
  await page.getByTestId('feed-no').click();
  await expect(part(page, 'feed-switch')).toBeChecked();
  await part(page, 'feed-switch').click();
  await page.getByTestId('feed-yes').click();
  await expect(part(page, 'feed-off')).toHaveText('The Gym feed is off. Posts will be deleted on 16 Nov.');
  await expect(part(page, 'feed-posts')).toHaveCount(0);
  await shot(page, 'gym-feed-off-phone');
  await show(page, COMPUTER);
  await see(part(page, 'feed-off'), { timeout: 15_000 });
  await shot(page, 'gym-feed-off-wide');
  await part(page, 'feed-turn-on').click();
  await see(part(page, 'feed-posts'));

  // No answer: the page says so, and "Try again" reads it. The Refresh in the top bar shows what is new.
  server.offline.add('owner_feed');
  await show(page, PHONE);
  await see(part(page, 'feed-again'), { timeout: 15_000 });
  await expect(main(page)).toContainText('Couldn’t load the Gym feed.');
  await shot(page, 'gym-feed-no-answer-phone');
  server.offline.delete('owner_feed');
  await part(page, 'feed-again').click();
  await see(part(page, 'feed-posts'));
  st.posts[1].removed = { on: '2026-10-17', by: 'gym', who: 'Sunita Verma' };
  await page.getByTestId('panel-refresh').getByRole('button', { name: /^Refresh/ }).click();
  await expect(part(page, 'feed-removed')).toContainText('Removed by Sunita Verma on 17 Oct');

  // Without internet: what is there stays, every button is off, and the page says why.
  for (const url of NET) await page.route(url, drop);
  await wait(page, 16_000); // the panel's own look every 15 seconds finds no internet
  await see(part(page, 'feed-offline'), { timeout: 15_000 });
  await expect(part(page, 'feed-offline')).toHaveText('You need internet for this.');
  await expect(part(page, 'feed-posts').getByTestId('post-menu').first()).toBeDisabled();
  await shot(page, 'gym-feed-offline-phone');
  for (const url of NET) await page.unroute(url, drop);
});

test('nobody shares yet: what to do; a server without the feed has no menu line', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  await show(page, { ...COMPUTER, path: '/' });
  await see(page.getByRole('link', { name: 'Challenges' }).first(), { timeout: 15_000 });
  await expect(page.getByRole('link', { name: 'Gym feed' })).toHaveCount(0);

  feedServer(server, { posts: 0, reports: 'none', sharing: 0 });
  await show(page, COMPUTER);
  await see(main(page).getByText('Members can turn it on with the next app version: Gym, then Feed.'), { timeout: 15_000 });
  await expect(main(page)).toContainText('No member shares yet.');
  await see(page.getByRole('link', { name: 'Gym feed' }).first());
  await shot(page, 'gym-feed-empty-wide');
  await show(page, PHONE);
  await see(main(page).getByText('No member shares yet.'), { timeout: 15_000 });
  await shot(page, 'gym-feed-empty-phone');
});

test('no answer to the first question: the menu line comes when the person comes back to the panel', async ({ page }) => {
  const server = await calmGym(page, 'busy');
  feedServer(server);
  server.offline.add('owner_feed');
  await show(page, { ...COMPUTER, path: '/' });
  await see(page.getByRole('link', { name: 'Challenges' }).first(), { timeout: 15_000 });
  await expect(page.getByRole('link', { name: 'Gym feed' })).toHaveCount(0);
  server.offline.delete('owner_feed');
  await page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));
  await see(page.getByRole('link', { name: 'Gym feed' }).first(), { timeout: 15_000 });
});

test('the front desk answers and removes, and can neither stop a member nor switch the feed off', async ({ page, browser }) => {
  const server = await calmGym(page, 'busy');
  const st = feedServer(server);
  const code = await addDeskPerson(page);
  const desk = await secondPhone(browser, server);
  await signIn(desk, DESK.phone, code);
  await show(desk, PHONE);
  await see(part(desk, 'feed-reports'), { timeout: 15_000 });
  for (const id of ['feed-switch', 'report-stop', 'feed-stopped']) await expect(part(desk, id)).toHaveCount(0);
  await shot(desk, 'gym-feed-desk-phone');
  await part(desk, 'feed-posts').getByTestId('post-menu').first().click();
  await see(desk.getByTestId('menu-remove'));
  await expect(desk.getByTestId('menu-stop')).toHaveCount(0);
  await desk.getByTestId('menu-remove').click();
  await desk.getByTestId('feed-yes').click();
  await see(said(desk, 'Removed from the feed.'));
  expect(changes(st)).toHaveLength(1);
  await show(desk, COMPUTER);
  await see(part(desk, 'feed-posts'), { timeout: 15_000 });
  await shot(desk, 'gym-feed-desk-wide');
  await desk.context().close();
});

test('the demo gym: made-up people, a report and a removed workout; nothing goes to a server', async ({ page }) => {
  const asked = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (/^\/(sb|api)\//.test(u.pathname) || /supabase\.co$/.test(u.hostname)) asked.push(r.url());
  });
  for (const [name, width, height] of [['phone', 360, 800], ['wide', 1280, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/demo#/feed');
    await see(part(page, 'feed-posts'), { timeout: 20_000 });
    await expect(part(page, 'feed-sharing')).toContainText(/^14 of \d+ members in the app share their workouts$/);
    await expect(part(page, 'feed-reports').getByRole('listitem')).toHaveCount(1);
    await expect(part(page, 'feed-removed').getByRole('listitem')).toHaveCount(1);
    await shot(page, `gym-feed-demo-${name}`);
  }
  expect(asked).toEqual([]);
});

// ------------------------------------------------------------------ HQ
const HQ = 'http://hq.test';
const PUBLIC = new URL('../../hq/public/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const ago = (hours) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();

async function hqFeed(page) {
  const report = (id, hours, more) => ({ id, gymId: 'g1', gym: 'Shakti Gym', kind: 'post', reason: 'rude', at: ago(hours), until: ago(hours - 24), name: 'Vikram Shah', copy: {}, hasPhoto: false, onlyHq: false, reporter: 'Meera J', blockedBy: 0, decidedBy: null, decision: null, decidedName: null, decidedAt: null, ...more });
  const st = {
    sent: [], photoDown: false,
    many: [{ gymId: 'g1', gym: 'Shakti Gym', name: 'Vikram Shah', count: 3 }],
    reports: [
      report(3, 25, { copy: { name: 'Vikram Shah', workout: 'Losers of this gym', ex: ['Show-off curl'] }, blockedBy: 3 }),
      report(4, 20.5, { kind: 'person', reason: 'photo', name: 'Imran Qureshi', copy: { name: 'Imran Qureshi', line: 'Personal training, call me' }, hasPhoto: true, onlyHq: true }),
      report(1, 60, { name: 'Sneha Kulkarni', copy: { workout: 'Leg day', ex: [] }, reason: 'other', decidedBy: 'gym', decision: 'kept', decidedName: 'Sunita', decidedAt: ago(50) }),
    ],
  };
  await page.route(`${HQ}/**`, async (route) => {
    const url = new URL(route.request().url());
    const answer = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    const open = st.reports.filter((r) => !r.decidedAt);
    if (url.pathname === '/api/me') return answer({ email: 'hq@test.example' });
    if (url.pathname === '/api/needs') return answer({ leadsNew: 1, feedbackNew: 0, helpNeedsReply: 0, gymsNew: 0, paymentsWaiting: 0, paymentsToCheck: null, feedReports: { open: open.length, oldest: open[0]?.at ?? null } });
    if (url.pathname === '/api/feed-reports') return answer({ open: open.length, oldest: open[0]?.at ?? null, reports: [...open, ...st.reports.filter((r) => r.decidedAt)], many: st.many });
    if (url.pathname === '/api/feed-photo') return answer({ photo: FACES[1] });
    if (url.pathname === '/api/feed-decide') {
      const b = route.request().postDataJSON();
      st.sent.push(b);
      const r = st.reports.find((x) => x.id === b.report);
      if (!r) return answer({ error: 'REPORT_GONE' }, 400);
      Object.assign(r, { decidedBy: 'hq', decidedName: 'MettleUp', decision: b.remove ? 'removed' : 'kept', decidedAt: NOW.toISOString() });
      return answer({ report: r });
    }
    if (url.pathname.startsWith('/api/')) return answer({ error: 'NOT_FOUND' }, 404);
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    try {
      return await route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(new URL(file, PUBLIC)) });
    } catch {
      return route.fulfill({ status: 404, body: '' });
    }
  });
  await fixClock(page, NOW);
  return st;
}

test('HQ: the line in Needs you, the reports with their time, the photo, and each answer', async ({ page }) => {
  const st = await hqFeed(page);
  const hq = page.locator('#main');
  const card = (name) => hq.getByTestId('feed-report').filter({ hasText: name });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(`${HQ}/#needs`);
  const line = hq.getByRole('link', { name: '2 reports in the Gym feed, the oldest is late' });
  await see(line);
  await expect(hq).toContainText('3 things to do.');
  await expect(hq).toContainText('1 new lead to call');
  await shot(page, 'hq-feed-needs-phone');
  await line.click();
  await see(card('Vikram Shah').first());
  await expect(card('Losers of this gym')).toContainText('The 24 hours are over');
  await expect(card('Losers of this gym')).toContainText('Blocked by 3 people');
  await expect(card('Personal training')).toContainText('3 hours left');
  await expect(card('Personal training')).toContainText('The gym does not see this report: only you can answer it.');
  await expect.poll(() => card('Personal training').getByRole('img', { name: 'The reported photo' }).evaluate((i) => i.naturalWidth)).toBeGreaterThan(50);
  await shot(page, 'hq-feed-report-phone', { full: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ colorScheme: 'light' });
  await shot(page, 'hq-feed-report-wide', { full: true });

  // "Remove" asks; "Cancel" sends nothing.
  let ask = '';
  const answers = [false, true];
  page.on('dialog', (d) => {
    ask = d.message();
    return answers.shift() ? d.accept() : d.dismiss();
  });
  await card('Losers of this gym').getByTestId('feed-stop').check();
  await card('Losers of this gym').getByRole('button', { name: 'Remove' }).click();
  await expect.poll(() => ask).toContain('Remove this workout from the feed?');
  expect(ask).toContain('The member is stopped in the Gym feed');
  expect(st.sent).toEqual([]);
  await card('Losers of this gym').getByRole('button', { name: 'Remove' }).click();
  await see(hq.getByRole('status').filter({ hasText: 'The workout is removed from the feed.' }));
  await card('Personal training').getByRole('button', { name: 'Keep' }).click();
  await see(hq.getByRole('heading', { name: 'No open reports' }));
  expect(st.sent).toEqual([{ report: 3, remove: true, stop: true }, { report: 4, remove: false, stop: false }]);
  await hq.getByText('Answered reports (3)').click();
  await expect(card('Leg day')).toContainText('Kept by the gym (Sunita) on');
  await expect(card('Losers of this gym')).toContainText('Removed by MettleUp on');
  await expect(card('Losers of this gym').getByRole('button')).toHaveText(['Put it back']);
  await page.setViewportSize({ width: 360, height: 800 });
  await shot(page, 'hq-feed-answered-phone', { full: true });
});
