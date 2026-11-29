// R-657 (F291) UAT, the owner side: a gym with no member in the app yet. When the owner writes a message, the panel
// says members who get the app later also see the messages of the last 7 days, without a notification; the send
// question says nobody gets it today and members who get the app in the next 7 days will see it. (The member side - only the 7 days before joining, already read -
// is the server rule in migration 0106, proven by supabase/tests/0106_new_member_messages.sql.)
// Pictures in e2e/.results/uat/r657-*.png (CI uploads them as "dashboard-uat-pictures").
// UAT types: happy path (the lines show), negative (with app members the lines do not show), edge (a 360 px phone).
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { expectFitsPhone, open, openApp, startDemo } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

test.use({ viewport: { width: 360, height: 780 } });

const NOTE = 'Members who get the app later also see your messages from the last 7 days, without a notification.';
const ASK = 'Nobody gets this today: no member has the app yet. Members who get the app in the next 7 days will see it. Send now?';

async function writeOne(page) {
  await open(page, 'Messages & offers');
  await page.getByRole('group', { name: 'Kind of message' }).getByRole('button', { name: 'Write my own' }).tap();
  await page.getByLabel('Title', { exact: true }).fill('Water cooler fixed');
}

test('R657-1 no member in the app yet: the 7-day lines, on a phone', async ({ page }) => {
  const server = await openApp(page);
  server.appMembers = [];
  server.messages = [];
  await startDemo(page);
  await writeOne(page);
  const note = page.getByText(NOTE, { exact: false });
  await expect(note).toBeVisible();
  await note.scrollIntoViewIfNeeded();
  await expectFitsPhone(page, 'with the 7-day line');
  await page.screenshot({ path: `${DIR}/r657-phone-1-no-app-members.png` });

  await page.getByRole('button', { name: 'Send in the app' }).tap();
  const ask = page.getByText(ASK);
  await expect(ask).toBeVisible();
  await ask.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${DIR}/r657-phone-2-send-question.png` });
});

test('R657-2 negative: with members in the app, no 7-day line and no "no member" question', async ({ page }) => {
  const server = await openApp(page);
  server.appMembers = [
    { member_id: 'app-1', name: 'App One', phone: '+919000000001', joined_at: '2026-10-01T10:00:00Z', last_seen: '2026-10-16T10:00:00Z', orders: 0, spent_p: 0 },
  ];
  server.messages = [];
  await startDemo(page);
  await writeOne(page);
  await expect(page.getByRole('button', { name: 'Send in the app' })).toBeEnabled();
  await expect(page.getByText(NOTE, { exact: false })).toHaveCount(0);
  await page.getByRole('button', { name: 'Send in the app' }).tap();
  await expect(page.getByText(ASK)).toHaveCount(0);
  await page.screenshot({ path: `${DIR}/r657-phone-3-with-app-members.png` });
});
