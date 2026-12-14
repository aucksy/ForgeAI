// R-1007 (12 Dec 2026): the bell in groups (Design A, board https://claude.ai/artifact/PRAK9vyk15t9P17fp1avDN).
// Plan docs/plans/notifications-complaints-door.md slice 1; note docs/designs/R-1007.md. Owner, 12 Dec 2026: "yes to
// all 5, start building". The fake server answers by 0098/0156's rules (support.mjs installAlertInbox). Pictures go to
// e2e/.results/uat (CI: "dashboard-uat-pictures"), named bell-a-*. Each picture is taken BEFORE its checks, so the
// tests-first run (old panel) leaves the before pictures and the build run the after ones.
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { installAlertInbox, installQuestions, openApp, see, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });

const MIN = 60_000;

async function shot(page, name, full = false) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/bell-a-${name}.png`, fullPage: full });
}

// The bell is mounted twice (desktop bar and phone bar); the role query keeps only the one on screen.
const bellOf = (page) => page.getByTestId('bell-button').and(page.getByRole('button', { name: /^Notifications/ }));
const panelOf = (page) => page.getByRole('dialog', { name: 'Notifications' });

async function scrollPanelToEnd(page) {
  await panelOf(page).evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
}

test('R-1007 pictures: Do now, Today and For your info, each job with one verb', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const server = await openApp(page);
  // Fresh eyes (12 Dec 2026): Reply opened a page that said "Something went wrong" (no questions on the fake server).
  const qs = installQuestions(server);
  qs.on = true;
  // Installed last: it sees the answers the others take, the way 0098's triggers do.
  const box = installAlertInbox(server);
  box.on = true;
  await startOnlineGym(page);
  const t = await page.evaluate(() => Date.now());
  qs.list.push({ id: 'q1', name: 'Asha Verma', question: 'Can I swap squats for leg press this week?', askedAt: t - 20 * MIN });
  const many = [
    { id: 'pl1', kind: 'phone_link', line: 'Ravi typed his number at the check-in poster. Confirm it on Today.', route: '/', at: t - 5 * MIN, urgent: true },
    { id: 'tq1', kind: 'trainer_question', line: 'Asha asked a workout question. Open Member questions to reply.', route: '/questions', at: t - 20 * MIN },
    { id: 'po1', kind: 'paid_online', line: 'Kiran paid ₹1,500 online for the Monthly plan. See it on Money.', route: '/money', at: t - 25 * MIN },
    { id: 'fd1', kind: 'fee_due', line: '3 members have a fee due today.', route: '/money/dues', at: t - 30 * MIN, urgent: true },
    { id: 'pr1', kind: 'plan_request', line: 'Sunil asked to pause his plan for 10 days. Approve it on Today.', route: '/', at: t - 50 * MIN },
    { id: 'mj1', kind: 'member_joined', line: 'Priyanka Venkataraman-Iyer joined your gym in the MettleUp app.', route: '/members', at: t - 90 * MIN },
  ];
  const bell = bellOf(page);

  // Many: one of each group.
  box.list.push(...many);
  await page.reload();
  await expect(bell).toHaveAttribute('aria-label', /Notifications, \d+ waiting for you/, { timeout: 15_000 });
  // One count everywhere (plan s1): 3 jobs + 3 unread news. The bell, Today's menu badge and the tab title say 6.
  await shot(page, '00-one-count-390');
  await expect(bell).toHaveAttribute('aria-label', 'Notifications, 6 waiting for you');
  await expect(page).toHaveTitle(/^\(6\) /);
  await expect(page.getByRole('link', { name: /^Today/ }).first()).toContainText('6');
  await bell.tap();
  await see(panelOf(page));
  await shot(page, '01-many-390-top');
  await scrollPanelToEnd(page);
  await shot(page, '02-many-390-bottom');

  const panel = panelOf(page);
  const headings = panel.getByRole('heading', { level: 3 });
  await expect(headings.filter({ hasText: /^(Do now|Do today|For your info)/ })).toHaveText([/^Do now/, /^Do today/, /^For your info/]);
  await expect(panel.getByRole('heading', { name: /^Your gym/ })).toHaveCount(0);
  await expect(page.locator('[data-waiting-tag]')).toHaveCount(0);
  // Do now: the number to check (and the live fees card); Today: the question and the plan request; news: no button.
  await expect(page.locator('[data-band="now"] [data-alert-card="pl1"]')).toHaveCount(1);
  await expect(page.locator('[data-band="today"] [data-alert-card="tq1"]')).toHaveCount(1);
  await expect(page.locator('[data-band="today"] [data-alert-card="pr1"]')).toHaveCount(1);
  await expect(page.locator('[data-band="info"] [data-alert-card="po1"]')).toHaveCount(1);
  await expect(page.locator('[data-band="info"] [data-verb]')).toHaveCount(0);
  await expect(page.getByTestId('bell-verb')).toHaveCount(3);
  // Every card opens with a tap on its line. Nobody is left to pay today, so the fees card is plain news with true words.
  await expect(panel.getByTestId('bell-card-open')).toHaveCount(6);
  await expect(page.locator('[data-band="info"] [data-alert-card="fd1"]')).toContainText('Everyone due today has paid');
  await expect(page.locator('[data-alert-card="tq1"] [data-verb]')).toHaveText('Reply');
  await expect(page.locator('[data-alert-card="pl1"] [data-verb]')).toHaveText('Confirm number');
  await expect(page.locator('[data-alert-card="pr1"] [data-verb]')).toHaveText('Review');

  // One tap on the verb opens the page where the job is done.
  await page.locator('[data-alert-card="tq1"]').getByTestId('bell-verb').tap();
  await expect(panelOf(page)).toBeHidden();
  await expect(page).toHaveURL(/\/questions/);
  await see(page.getByText('Can I swap squats for leg press this week?'));
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
  await shot(page, '03-reply-opens-questions');
  // The news was read when the panel opened: the jobs are left, and all three places still agree.
  await expect(bell).toHaveAttribute('aria-label', 'Notifications, 3 waiting for you', { timeout: 15_000 });
  await expect(page).toHaveTitle(/^\(3\) /);
  await expect(page.getByRole('link', { name: /^Today/ }).first()).toContainText('3');

  // A narrow phone (360): the same groups fit, buttons on their own line.
  await page.setViewportSize({ width: 360, height: 780 });
  await bell.tap();
  await see(panelOf(page));
  await shot(page, '04-many-360-top');
  await scrollPanelToEnd(page);
  await shot(page, '05-many-360-bottom');
  await bell.tap();
  await expect(panelOf(page)).toBeHidden();

  // One group only: a payment and yesterday's fees (news).
  box.list.length = 0;
  box.marks.clear();
  box.list.push({ ...many[2], id: 'po2', at: t - 2 * MIN });
  // Code review: yesterday's "fees due" is kept as news (7 days), never a job under Do now.
  box.list.push({ ...many[3], id: 'fd0', at: t - 26 * 60 * MIN });
  await page.reload();
  await bell.tap();
  await see(panelOf(page));
  await shot(page, '06-news-only-360');
  await expect(page.locator('[data-band="info"] [data-alert-card="fd0"]')).toHaveCount(1);
  // Fresh eyes: yesterday's card no longer says "due today".
  await expect(page.locator('[data-alert-card="fd0"]')).toContainText('Fees were due on');
  await expect(page.locator('[data-alert-card="fd0"]')).not.toContainText('due today');
  await expect(page.getByTestId('bell-verb')).toHaveCount(0);
  await expect(panelOf(page).getByRole('heading', { level: 3 }).filter({ hasText: /^(Do now|Do today|For your info)/ })).toHaveText([/^For your info/]);
  await bell.tap();

  // None: all done.
  box.list.length = 0;
  box.marks.clear();
  await page.reload();
  await bell.tap();
  await see(panelOf(page));
  await shot(page, '07-none-360');
  await see(page.getByTestId('bell-all-done'));

  // A desktop: the panel hangs from the bell.
  await bell.tap();
  box.list.push(...many.map((a) => ({ ...a, id: `${a.id}d` })));
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.reload();
  await bellOf(page).click();
  await see(panelOf(page));
  await shot(page, '08-many-desktop');
});
