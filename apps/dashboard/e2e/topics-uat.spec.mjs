// R-1008 UAT (owner, 12 Dec 2026, "yes to all 5"): members pick what their message is about; the gym's fixed routing
// decides the readers. Admin side, phone 390 x 844 and 360 x 780, pictures to e2e/.results/uat (CI uploads them).
// The pretend server (support.mjs installTalk) is wrapped here to add each thread's `topic`, as 0158 sends it.
//  1. Member messages: each topic thread shows its chip ("Machines", "A trainer"); an old thread keeps "To: Gym owner".
//  2. Settings: the read-only card "Who handles each topic", board rows and footnotes.
//  3. OLD-PANEL CHECK: topic messages use today's alert kinds (member_complaint / member_feedback / member_question),
//     so the bell of a panel that knows nothing of topics still lists them (older panels drop unknown kinds).
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, addMember, expectFitsPhone, installTalk, openApp, see, startOnlineGym } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
const T0 = NOW.getTime();
const TOPIC = { m1: 'machines', t1: 'trainer' };

const go = (page, path) =>
  page.evaluate((p) => {
    window.location.hash = p;
  }, path);

function withTopics(server) {
  const base = server.answer.bind(server);
  const add = (r) => {
    if (r && Array.isArray(r.threads)) r.threads = r.threads.map((t) => (TOPIC[t.id] ? { ...t, topic: TOPIC[t.id] } : t));
    // 0158's owner_talk_list says the server routes by topic (the Settings card shows only then).
    if (r && Array.isArray(r.threads)) r.topics = true;
    return r;
  };
  server.answer = (...a) => {
    const r = base(...a);
    return r && typeof r.then === 'function' ? r.then(add) : add(r);
  };
}

for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 780 }]) {
  test(`Topics on the admin panel at ${vp.width}`, async ({ page }) => {
    await page.setViewportSize(vp);
    const server = await openApp(page);
    const talk = installTalk(server);
    withTopics(server);
    await startOnlineGym(page);
    await addMember(page, { name: 'Ravi Kumar', phone: '98290 22222' });
    talk.on = true;
    talk.threads.push(
      { id: 'm1', kind: 'complaint', anonymous: false, name: 'Ravi Kumar', lines: [{ id: 'm1-0', fromGym: false, who: null, text: 'The treadmill near the window is not working.', at: T0 - 3600_000 }] },
      { id: 't1', kind: 'complaint', anonymous: false, name: 'Ravi Kumar', lines: [{ id: 't1-0', fromGym: false, who: null, text: 'My trainer comes late every day.', at: T0 - 7200_000 }] },
      { id: 'o1', kind: 'question', anonymous: false, name: 'Ravi Kumar', to: 'owner', lines: [{ id: 'o1-0', fromGym: false, who: null, text: 'Is the gym open on Sunday?', at: T0 - 9000_000 }] },
    );
    const main = page.getByRole('main');

    // 1. Member messages: chips, and the old thread's "To:" line.
    await go(page, '/member-messages');
    await see(main.getByTestId('talk-topic-chip').filter({ hasText: 'Machines' }));
    await see(main.getByTestId('talk-topic-chip').filter({ hasText: 'A trainer' }));
    await see(main.getByText('To: Gym owner'));
    await expect(main.getByTestId('talk-topic-chip')).toHaveCount(2);
    await expectFitsPhone(page, 'Member messages with topics');
    await page.screenshot({ path: `${DIR}/r1008-admin-messages-${vp.width}.png`, fullPage: true });

    // 2. Settings: Who handles each topic.
    await go(page, '/settings');
    const card = main.getByTestId('topic-routing-card');
    await card.scrollIntoViewIfNeeded();
    await see(card.getByRole('heading', { name: 'Who handles each topic' }));
    await expect(card).toContainText('You always see every message. A complaint about a trainer or the front desk goes only to you.');
    for (const row of ['My workoutTrainers, you', 'A trainerOnly you*', 'Front desk staffOnly you*', 'MachinesFront desk, you', 'Something elseFront desk, you†']) {
      await expect(card).toContainText(row);
    }
    await expect(card).toContainText('* Questions on these go to the front desk too.');
    await expect(card).toContainText('† Complaints go only to you.');
    await expectFitsPhone(page, 'Settings, Who handles each topic');
    await card.screenshot({ path: `${DIR}/r1008-admin-settings-${vp.width}.png` });
  });
}

test('OLD-PANEL CHECK: topic alerts use known kinds only', async () => {
  const { readFileSync } = await import('node:fs');
  const sql = readFileSync(new URL('../../../supabase/migrations/0158_message_topics.sql', import.meta.url), 'utf8');
  // 0158 adds no alert kind: the gym_alerts kind check is not touched, and the alert line keeps the three old kinds.
  expect(sql).not.toMatch(/gym_alerts[^;]*kind[^;]*check/i);
  expect(sql).toContain("'member_complaint'");
  expect(sql).toContain("'member_feedback'");
  expect(sql).toContain("'member_question'");
});
