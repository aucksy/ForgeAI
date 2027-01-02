// F687 (R-1438, openspec app-first-messages, task 4.3): the buttons of the member page after the new look. Each one does what
// it did before: four squares on top, "Archive member" after the last card, "Restore member" on top. Everybody here is made up.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { TODAY, expectFitsPhone, see, sheet, wait } from './support.mjs';
import { noticeGym } from './app-notice.server.mjs';
import { put, show } from './today-calm.seed.mjs';

const OUT = 'e2e/.results/uat';
mkdirSync(OUT, { recursive: true });
test.describe.configure({ timeout: 120_000 });
test.use({ serviceWorkers: 'block', isMobile: false, hasTouch: true });

const PHONE = { width: 360, height: 800, theme: 'dark' };
const COMPUTER = { width: 1280, height: 900, theme: 'light' };
const SQUARES = ['member-message', 'member-call', 'member-checkin', 'member-card'];

const shot = (page, name) => page.screenshot({ path: `${OUT}/f687-member-${name}.png`, caret: 'hide', animations: 'disabled' });
const main = (page) => page.getByRole('main');
const at = (page, id) => main(page).getByTestId(id);
const top = async (page, id) => (await at(page, id).boundingBox())?.y ?? NaN;

/** The page of Geeta (a plan, paid) in a made-up gym. `member`: what is different about her. */
async function geeta(page, { look = PHONE, member = {} } = {}) {
  const { server } = await noticeGym(page, [{ id: 'p1', name: 'Geeta Rawat' }]);
  if (Object.keys(member).length > 0) put(server, 'member', 'p1', { ...server.records.get('member:p1').d, ...member });
  await show(page, { ...look, path: '/members/p1' });
  await see(at(page, 'member-actions'), { timeout: 15_000 });
  return server;
}
const visits = (server) => server.rows('visit').filter((v) => v.memberId === 'p1' && v.visitedOn === TODAY);
/** The four squares have one width. */
async function oneWidth(page) {
  await expect.poll(async () => {
    const boxes = await Promise.all(SQUARES.map((id) => at(page, id).boundingBox()));
    const widths = boxes.map((b) => Math.round(b?.width ?? 0));
    return Math.min(...widths) > 100 && Math.max(...widths) - Math.min(...widths) <= 1 ? 'one width' : widths.join(', ');
  }).toBe('one width');
}

test('still works: archive and restore a member', async ({ page }) => {
  const server = await geeta(page);
  const archive = at(page, 'member-archive');
  await expect(archive).toHaveText('Archive member');
  // After the last card: no button of the page stands under it.
  expect(await main(page).getByRole('button').last().getAttribute('data-testid')).toBe('member-archive');
  expect(await top(page, 'member-archive')).toBeGreaterThan(await top(page, 'share-app-link'));
  await see(archive);
  await shot(page, 'archive-at-the-end');
  await archive.click();
  await see(page.getByText('Member archived.'));
  await expect.poll(() => server.records.get('member:p1').d.archived).toBe(true);
  await expect(page.getByRole('dialog')).toHaveCount(0); // it asks nothing new
  await expect(archive).toHaveText('Restore member');
  await expect(archive).toHaveCount(1);
  expect(await main(page).getByRole('button').last().getAttribute('data-testid')).not.toBe('member-archive');
  await see(archive);
  await shot(page, 'restore-on-top');
  await archive.click();
  await see(page.getByText('Member restored.'));
  await expect.poll(() => server.records.get('member:p1').d.archived).toBe(false);
  await expect(archive).toHaveText('Archive member');
});

test('still works: call a member', async ({ page }) => {
  const server = await geeta(page);
  const { phone } = server.records.get('member:p1').d;
  await expect(at(page, 'member-call')).toHaveAttribute('href', `tel:${phone}`);
  await see(main(page).getByText(new RegExp(`${phone.slice(3, 8)}\\s?${phone.slice(8)}`)).first());
});

test('still works: check-in, card, photo and app link on the member page', async ({ page }) => {
  const opened = [];
  await page.context().route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, async (route) => {
    opened.push(decodeURIComponent(route.request().url()));
    await route.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp</p>' });
  });
  const server = await geeta(page);
  await oneWidth(page);
  await expectFitsPhone(page, 'on the member page');
  await shot(page, 'phone');

  await at(page, 'member-card').click();
  await see(sheet(page, 'Member card'));
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await expect(at(page, 'member-photo')).toHaveText('Take photo');
  await at(page, 'member-photo').click();
  await see(page.getByRole('dialog').first());
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const popup = page.waitForEvent('popup');
  await at(page, 'share-app-link').click();
  await (await popup).close();
  await expect.poll(() => opened.length).toBe(1);
  expect(opened[0]).toContain('919829020101');
  expect(opened[0]).toContain('MettleUp app link');

  // Two taps, one visit.
  await expect(at(page, 'member-checkin')).toHaveText('Check in');
  await at(page, 'member-checkin').dblclick();
  await expect(at(page, 'member-checkin')).toHaveText('Checked in today');
  await expect(at(page, 'member-checkin')).toBeDisabled();
  await expect.poll(() => visits(server).length).toBe(1);
  await shot(page, 'checked-in');

  // No internet: no message and no app link; a visit and the card still work (they wait on the device).
  server.disconnect();
  await wait(page, 16_000);
  await expect(at(page, 'member-message')).toBeDisabled({ timeout: 15_000 });
  await expect(at(page, 'share-app-link')).toBeDisabled();
  await expect(at(page, 'member-call')).toHaveAttribute('href', /^tel:/);
  await shot(page, 'no-internet');
  await at(page, 'member-card').click();
  await see(sheet(page, 'Member card'));
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await at(page, 'member-photo').click(); // the photo waits on this device, as before
  await see(page.getByRole('dialog').first());
});

test('still works: a pass member gets a pass visit', async ({ page }) => {
  const server = await geeta(page, { member: { passCompany: 'FITPASS', passSince: '2026-09-01' } });
  await expect(at(page, 'member-checkin')).toHaveText('Pass visit');
  await shot(page, 'pass');
  await at(page, 'member-checkin').click();
  await expect(at(page, 'member-checkin')).toHaveText('Pass counted today');
  await see(page.getByText('Pass visit counted for FITPASS.'));
  await expect.poll(() => visits(server).length).toBe(1);
});

test('the member page on a computer, in the bright look', async ({ page }) => {
  await geeta(page, { look: COMPUTER });
  await oneWidth(page);
  expect(Math.abs((await top(page, 'share-app-link')) - (await top(page, 'member-photo')))).toBeLessThanOrEqual(1); // side by side
  expect(await main(page).getByRole('button').last().getAttribute('data-testid')).toBe('member-archive');
  await shot(page, 'computer');
});
