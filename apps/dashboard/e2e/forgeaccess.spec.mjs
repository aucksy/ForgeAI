// #51 MettleUp HQ, the gym owner's side: Help and feedback → MettleUp access (migration 0028; R-449 moved it there
// from Settings → Sign-in & data), and
// a gym MettleUp paused (0027: looking works, saving says why it cannot). Pretend server: support.mjs.
import { expect, test } from '@playwright/test';

import {
  expectFitsPhone,
  open,
  openApp,
  sheet,
  startOnlineGym,
  openSettings,
  personSteps,
  see,
  themeByEvents,
  toCheck,
} from './support.mjs';

const PAUSED = 'MettleUp has paused this gym, so nothing can be changed or saved.';

test('J51a the owner lets MettleUp support look for an hour, sees it listed, and closes it early', async ({ page }) => {
  await openApp(page);
  await startOnlineGym(page);
  // R-449: an owner who looks under Settings → Sign-in & data is told where it is now.
  await openSettings(page, 'Sign-in & data');
  await expect(page.getByRole('link', { name: 'Help and feedback, MettleUp access' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'MettleUp access' })).toHaveCount(0);
  await open(page, 'Help and feedback');
  await expect(page.getByRole('heading', { name: 'MettleUp access' })).toBeVisible();
  await expect(page.getByText('never a member’s name or number', { exact: false })).toBeVisible();
  // R-1224: MettleUp can open the records itself in an emergency, and the owner is told at once.
  await see(page.getByText('You then get an alert in the bell at once', { exact: false }));
  const card = page.getByRole('main');
  await expect(card.getByText('MettleUp support has not opened your records in the last 2 years.')).toBeVisible();

  await card.getByRole('button', { name: 'Let MettleUp support look (1 hour)' }).tap();
  const ask = sheet(page, 'Let MettleUp support look?');
  await expect(ask).toContainText('They cannot change anything.');
  await expectFitsPhone(page, 'in the support access sheet');
  await ask.getByTestId('access-cancel').tap();
  await expect(ask).toBeHidden();
  await card.getByRole('button', { name: 'Let MettleUp support look (1 hour)' }).tap();
  await ask.getByRole('button', { name: 'Yes, for 1 hour' }).tap();
  await expect(ask).toBeHidden();
  await expect(card.getByText('Support access is open until 11:00 (you opened it). Nothing looked at yet.', { exact: false })).toBeVisible();

  await card.getByRole('button', { name: 'Close it now' }).tap();
  await expect(card.getByText('Support access was open 17 Oct, 10:00-10:00 (you opened it). Nothing was looked at.')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Let MettleUp support look (1 hour)' })).toBeVisible();
  await expectFitsPhone(page, 'on Help and feedback with the MettleUp access list');
});

test('J51b a gym MettleUp paused: records still open, a save says why it cannot', async ({ page }) => {
  const server = await openApp(page);
  await startOnlineGym(page);
  server.hqStatus = 'suspended';
  server.hqActions = [{ at: new Date('2026-10-17T09:00:00+05:30').toISOString(), action: 'suspend_gym', reason: 'Unpaid for 3 months' }];

  await open(page, 'Help and feedback');
  await expect(page.getByText(PAUSED).first()).toBeVisible();
  await expect(page.getByText('17 Oct, 09:00: MettleUp paused your gym. Reason: Unpaid for 3 months')).toBeVisible();

  await open(page, 'Members');
  await page.getByRole('button', { name: '+ Add member' }).first().tap();
  const s = sheet(page, 'Add member');
  await personSteps(s, { name: 'Kiran Das', phone: '98290 60001' });
  await toCheck(s);
  await s.getByRole('button', { name: 'Add member' }).tap();
  await expect(page.getByText(PAUSED).first()).toBeVisible();
  // Nothing of the gym's was saved (the device's receipt-series claim, made while the gym was on, is not a member).
  expect([...server.records.keys()].filter((k) => !k.startsWith('enquiry:deskseries-'))).toEqual([]);
});

// R-1250 (audit A-19): one list, newest first; under it the card names what is not in it; a failed read offers
// "Try again"; the list says when it is at its limit. Pictures r1250-*, 360 wide, dark and light.
const NOT_LISTED = 'The person who runs MettleUp’s systems can also read or change records without support access. Those reads and changes are not in this list. Automatic work by our servers, and looks at the nightly backup copy, are not in this list either.';
const grant = (id, at, extra = {}) => ({
  grantId: id, openedBy: 'gym', openedByName: 'Owner', reasonKind: 'gym_asked', reason: 'The gym asked MettleUp support to look',
  startsAt: new Date(at).toISOString(), endsAt: new Date(Date.parse(at) + 60 * 60_000).toISOString(), endedEarly: false, looked: [], ...extra,
});

test('J51c a failed read can be tried again; one list, newest first, and what is not in it; Hinglish too', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const server = await openApp(page);
  await startOnlineGym(page);
  // The pretend server keeps the oldest first and sends the newest first.
  server.hqGrants = [
    grant('g1', '2026-10-14T11:00:00+05:30', { openedBy: 'hq', openedByName: 'MettleUp', reasonKind: 'leak', reason: 'A list was seen online' }),
    grant('g2', '2026-10-16T15:20:00+05:30', { looked: [{ at: new Date('2026-10-16T15:25:00+05:30').toISOString(), what: 'member', rows: 3 }] }),
  ];
  // R-1368: the kinds that 0221 added.
  server.hqActions = [
    { at: new Date('2026-10-15T09:00:00+05:30').toISOString(), action: 'set_plan', reason: null },
    { at: new Date('2026-10-13T12:00:00+05:30').toISOString(), action: 'reject_payment', reason: 'No payment with this number arrived' },
    { at: new Date('2026-10-13T10:00:00+05:30').toISOString(), action: 'delete_request_added', reason: null },
    { at: new Date('2026-10-12T10:00:00+05:30').toISOString(), action: 'gym_page_off', reason: null },
  ];
  await themeByEvents(page, 'dark');
  server.offline.add('owner_hq_access');
  await open(page, 'Help and feedback');
  const card = page.getByRole('main');
  const list = page.getByRole('list', { name: 'MettleUp access list' });
  await see(card.getByRole('button', { name: 'Try again' }));
  await expect(list).toHaveCount(0);
  await expect(card.getByText('Loading…')).toHaveCount(0);
  await expect(card.getByText('MettleUp support has not opened your records in the last 2 years.')).toHaveCount(0);
  await page.screenshot({ path: 'e2e/.results/uat/r1250-01-failed-dark.png' });

  server.offline.delete('owner_hq_access');
  await card.getByTestId('access-try-again').tap();
  await expect(list.getByRole('listitem')).toHaveText([
    'MettleUp support viewed your members on 16 Oct, 15:25-15:25 (you opened it). Reason: you asked MettleUp support to look.',
    '15 Oct, 09:00: MettleUp updated your plan.',
    'Support access was open 14 Oct, 11:00-12:00 (MettleUp opened it in an emergency). Nothing was looked at. Reason: a suspected data leak: A list was seen online.',
    '13 Oct, 12:00: MettleUp did not confirm your payment to MettleUp. Reason: No payment with this number arrived',
    '13 Oct, 10:00: MettleUp wrote down a request to delete your gym. If nobody at your gym asked for it, tell us in Help and feedback.',
    '12 Oct, 10:00: MettleUp switched the web page of your gym off.',
  ]);
  await expect(card.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  await see(card.getByText(NOT_LISTED));
  await expectFitsPhone(page, 'on the MettleUp access list');
  await page.screenshot({ path: 'e2e/.results/uat/r1250-02-list-dark.png', fullPage: true });
  await themeByEvents(page, 'light');
  await see(card.getByText(NOT_LISTED));
  await page.screenshot({ path: 'e2e/.results/uat/r1250-03-list-light.png', fullPage: true });

  await page.evaluate(() => localStorage.setItem('forgeai.lang.v1', 'hinglish'));
  await page.reload();
  await see(card.getByText('Aisa padhna ya badalna is list mein nahi dikhta.', { exact: false }));
  await expectFitsPhone(page, 'on the MettleUp access list in Hinglish');
  await page.screenshot({ path: 'e2e/.results/uat/r1250-04-list-hinglish.png', fullPage: true });
});

test('J51e the list cannot be read again after the owner let support look: no old list, no second ask; Try again shows the open look', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const server = await openApp(page);
  await startOnlineGym(page);
  await open(page, 'Help and feedback');
  const card = page.getByRole('main');
  await see(card.getByText('MettleUp support has not opened your records in the last 2 years.'));
  await card.getByRole('button', { name: 'Let MettleUp support look (1 hour)' }).tap();
  server.offline.add('owner_hq_access');
  await sheet(page, 'Let MettleUp support look?').getByRole('button', { name: 'Yes, for 1 hour' }).tap();
  await see(card.getByTestId('access-try-again'));
  await expect(page.getByRole('list', { name: 'MettleUp access list' })).toHaveCount(0);
  await expect(card.getByText(NOT_LISTED)).toHaveCount(0);
  await expect(card.getByTestId('access-ask')).toHaveText('Let MettleUp support look (1 hour)');
  await expect(card.getByRole('button', { name: 'Let MettleUp support look (1 hour)' })).toBeDisabled();
  server.offline.delete('owner_hq_access');
  await card.getByTestId('access-try-again').tap();
  await see(card.getByRole('button', { name: 'Close it now' }));
  await see(card.getByText('Support access is open until 11:00 (you opened it). Nothing looked at yet.', { exact: false }));
});

test('J51d no support look: the card says so above the other actions; at the limit it says that older ones can exist', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const server = await openApp(page);
  await startOnlineGym(page);
  server.hqActions = [{ at: new Date('2026-10-15T09:00:00+05:30').toISOString(), action: 'set_plan', reason: null }];
  await open(page, 'Help and feedback');
  const list = page.getByRole('list', { name: 'MettleUp access list' });
  await expect(list.getByRole('listitem')).toHaveText([
    'MettleUp support has not opened your records in the last 2 years.',
    '15 Oct, 09:00: MettleUp updated your plan.',
  ]);
  await see(page.getByText(NOT_LISTED));
  await page.screenshot({ path: 'e2e/.results/uat/r1250-05-no-look.png', fullPage: true });

  server.hqGrants = Array.from({ length: 100 }, (_, i) => grant(`g${i}`, '2026-10-14T11:00:00+05:30'));
  await page.reload();
  await expect(list.getByRole('listitem')).toHaveCount(102);
  await expect(list.getByRole('listitem').last()).toHaveText('This list shows only the newest entries. There may be older ones.');
  await see(page.getByText(NOT_LISTED));
});
