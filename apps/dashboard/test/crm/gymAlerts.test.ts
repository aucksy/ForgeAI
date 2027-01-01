/** R-506: the gym's alerts list (logic/gymAlerts.ts, from 0075 owner_alerts). */
import { describe, expect, it } from 'vitest';

import { ALERT_WORDS, latestTitle, questionAlertWords, trialAlertWords, alertAge, alertHref, alertNotice, alertShown, alertsFor, freshAlerts, gymAlertsFrom, latestAlerts, type GymAlert } from '../../src/crm/logic/gymAlerts';

const NOW = Date.UTC(2026, 10, 14, 6, 0, 0);
const MIN = 60_000;

const raw = {
  ok: true,
  alerts: [
    { id: 'a1', kind: 'trainer_question', line: 'Asha asked a trainer a question. Open Questions to reply.', route: '/questions', urgent: false, at: NOW - 5 * MIN },
    { id: 'a2', kind: 'member_complaint', line: ' Ravi sent your gym a complaint. Open Member messages to read it. ', route: '/member-messages', urgent: true, at: NOW - 2 * MIN },
    { id: 'a3', kind: 'shop_order', line: 'New shop order 12 from Neha. Get it ready on Shop.', route: 'javascript:alert(1)', urgent: true, at: NOW - 30 * 60 * MIN },
    { id: 'bad1', kind: 'not_a_kind', line: 'x', route: '/', at: NOW },
    { id: 'bad2', kind: 'shop_order', line: '   ', route: '/', at: NOW },
    { id: 'bad3', kind: 'shop_order', line: 'Fine words', route: '/', at: 'soon' },
    { kind: 'shop_order', line: 'No id', route: '/', at: NOW },
    'not an object',
  ],
};

describe('gym alerts', () => {
  const list = gymAlertsFrom(raw) as GymAlert[];

  it('reads the server answer: only real alerts, newest first, a bad page becomes Today', () => {
    expect(list.map((a) => a.id)).toEqual(['a2', 'a1', 'a3']);
    expect(list[0].line).toBe('Ravi sent your gym a complaint. Open Member messages to read it.');
    expect(list[0].urgent).toBe(true);
    expect(list[1].urgent).toBe(false);
    expect(list[2].route).toBe('/');
    expect(gymAlertsFrom({ ok: false })).toBeNull();
    expect(gymAlertsFrom(null)).toBeNull();
    expect(gymAlertsFrom({ ok: true, alerts: 'x' })).toBeNull();
    expect(gymAlertsFrom({ ok: true, alerts: [] })).toEqual([]);
  });

  it('the first look rings for nothing; later only the new ones', () => {
    expect(freshAlerts(null, list)).toEqual([]);
    const seen = new Set(['a1', 'a3']);
    expect(freshAlerts(seen, list).map((a) => a.id)).toEqual(['a2']);
    expect(freshAlerts(new Set(list.map((a) => a.id)), list)).toEqual([]);
  });

  it('one new alert: its own line and page; several: one line that sends you to Today', () => {
    expect(alertNotice([])).toBeNull();
    // Fresh eyes (14 Nov 2026): a complaint opens Member messages on its own Complaints filter.
    expect(alertNotice([list[0]])).toEqual({ title: ALERT_WORDS.noticeTitle, body: list[0].line, route: '/member-messages/complaint' });
    expect(alertNotice([list[1]])?.body).toBe('Asha asked a workout question. Open Member questions to reply.');
    expect(alertNotice(list)).toEqual({ title: ALERT_WORDS.noticeTitle, body: '3 new updates from your members. Open Today to see them.', route: '/' });
  });

  // R-1224 (F552): the owner is told by name, never as "news from your members".
  describe('MettleUp opened the records', () => {
    const LINE = 'MettleUp opened the records of Iron Box for 30 minutes in an emergency, only to read them. See why under MettleUp access.';
    const open = (id: string, at: number) => ({ id, kind: 'support_open', line: LINE, route: '/feedback', urgent: true, at });
    const [support] = gymAlertsFrom({ ok: true, alerts: [open('s1', NOW - 3 * MIN)] }) as GymAlert[];
    const TITLE = 'MettleUp: your records were opened';

    it('the only new alert: its own title, its line, and the page with the list', () => {
      expect(alertNotice([support])).toEqual({ title: TITLE, body: LINE, route: '/feedback' });
    });

    it('with news from members: its title and its line first, wherever it stands; only the others are counted', () => {
      expect(alertNotice([list[0], support])).toEqual({ title: TITLE, body: `${LINE} You also have 1 new update from your members.`, route: '/feedback' });
      expect(alertNotice([...list, support])?.body).toBe(`${LINE} You also have 3 new updates from your members.`);
    });

    it('opened two times: the newest line, never counted as news from members', () => {
      const two = gymAlertsFrom({ ok: true, alerts: [open('s1', NOW - 3 * MIN), { ...open('s2', NOW), line: LINE.replace('30', '15') }] }) as GymAlert[];
      expect(alertNotice(two)).toEqual({ title: TITLE, body: LINE.replace('30', '15'), route: '/feedback' });
    });
  });

  it('Today lists the last 24 hours, at most five', () => {
    expect(latestAlerts(list, NOW).map((a) => a.id)).toEqual(['a2', 'a1']);
    const many = Array.from({ length: 8 }, (_, i) => ({ ...list[0], id: `m${i}`, at: NOW - i * MIN }));
    expect(latestAlerts(many, NOW)).toHaveLength(5);
  });

  it('says how long ago in plain words', () => {
    expect(alertAge(NOW - 20_000, NOW)).toBe('Just now');
    expect(alertAge(NOW - 12 * MIN, NOW)).toBe('12 min ago');
    expect(alertAge(NOW - 3 * 60 * MIN, NOW)).toBe('3 h ago');
    expect(alertAge(NOW - 26 * 60 * MIN, NOW)).toBe('Yesterday');
    expect(alertAge(NOW - 50 * 60 * MIN, NOW)).toBe('2 days ago');
  });

  it('a tap opens the panel page by its hash address, never anything else', () => {
    expect(alertHref('/members/abc-1')).toBe('/#/members/abc-1');
    expect(alertHref('https://evil.example')).toBe('/#/');
    expect(alertHref('/a b')).toBe('/#/');
  });

  it('fresh eyes: a trainer question names the page as the menu does', () => {
    expect(alertShown(list[1])).toEqual({ line: 'Asha asked a workout question. Open Member questions to reply.', route: '/questions', done: false });
    // Already the new words: left alone (no "for trainers for trainers").
    const again = { ...list[1], line: 'Asha asked a workout question. Open Member questions to reply.' };
    expect(alertShown(again).line).toBe(again.line);
  });

  it('R-533: the live server trainer words, the old panel words and the new server words all read the same', () => {
    const want = 'Asha asked a workout question. Open Member questions to reply.';
    expect(questionAlertWords('Asha asked a trainer a question. Open Questions to reply.')).toBe(want);
    expect(questionAlertWords('Asha asked a trainer a question. Open Questions for trainers to reply.')).toBe(want);
    expect(questionAlertWords(want)).toBe(want);
  });

  it('F210 (yes to the trial words, 15 Nov): the live server trial line reads in the approved words', () => {
    const want = 'Ravi started a free 3-day trial online, from 14 Nov to 16 Nov. Please let them in until 16 Nov. If they join, make them a member from Today.';
    expect(trialAlertWords('Ravi started a free 3-day trial online (14 Nov to 16 Nov). Let them in until 16 Nov, and make them a member on Today when they join.')).toBe(want);
    expect(trialAlertWords(want)).toBe(want);
    const a = { ...list[0], kind: 'online_join' as const, line: 'Ravi started a free 3-day trial online (14 Nov to 16 Nov). Let them in until 16 Nov, and make them a member on Today when they join.' };
    expect(alertShown(a).line).toBe(want);
  });

  it('fresh eyes: a shop line reads the same orders as Shop today', () => {
    const shop = list[2];
    expect(alertShown(shop).line).toBe('New shop order #12 from Neha. Get it ready on Shop.');
    expect(alertShown(shop, [{ orderNo: 12, status: 'ordered' }])).toMatchObject({ line: 'New shop order #12 from Neha. Get it ready on Shop.', done: false });
    expect(alertShown(shop, [{ orderNo: 12, status: 'ready' }])).toMatchObject({ line: 'Shop order #12 from Neha is ready for pickup.', done: true });
    expect(alertShown(shop, [{ orderNo: 12, status: 'collected' }])).toMatchObject({ line: 'Neha collected shop order #12.', done: true });
    expect(alertShown(shop, [{ orderNo: 12, status: 'cancelled' }])).toMatchObject({ line: 'Shop order #12 from Neha was cancelled.', done: true });
    // Another order's state never moves this line.
    expect(alertShown(shop, [{ orderNo: 13, status: 'collected' }]).done).toBe(false);
    // Server words the app does not know: only the number gets its "#".
    expect(alertShown({ ...shop, line: 'Neha paid for shop order 12.' }).line).toBe('Neha paid for shop order #12.');
  });

  it('fresh eyes: each member message line opens its own filter', () => {
    const at = (kind: GymAlert['kind']) => alertShown({ ...list[0], kind }).route;
    expect(at('member_complaint')).toBe('/member-messages/complaint');
    expect(at('member_feedback')).toBe('/member-messages/feedback');
    expect(at('member_question')).toBe('/member-messages/question');
    expect(alertShown({ ...list[0], kind: 'paid_online', route: '/members/m1' }).route).toBe('/members/m1');
  });

  it('fresh eyes: a complaint is the owner\'s alone, never on the desk\'s Latest', () => {
    expect(alertsFor(list, 'owner').map((a) => a.id)).toEqual(['a2', 'a1', 'a3']);
    expect(alertsFor(list, 'staff').map((a) => a.id)).toEqual(['a1', 'a3']);
  });

  it('F673: only the owner is told about the winners of a challenge: only the owner gives the free days', () => {
    const winners = { ...list[0]!, id: 'w1', kind: 'challenge_winners' as const };
    expect(alertsFor([winners], 'owner')).toEqual([winners]);
    expect(alertsFor([winners], 'staff')).toEqual([]);
  });

  it('R-1402: a report in the Gym feed goes to the owner and the desk, and opens the page', () => {
    const report = { ...list[0]!, id: 'f1', kind: 'feed_report' as const, route: '/feed' };
    expect(alertsFor([report], 'owner')).toEqual([report]);
    expect(alertsFor([report], 'staff')).toEqual([report]);
    expect(alertShown(report).route).toBe('/feed');
  });

  it('R-1224: the card on Today says that MettleUp is in it only when it lists "MettleUp opened your records"', () => {
    expect(latestTitle(list)).toBe('Latest from your members');
    expect(latestTitle([...list, { ...list[0], kind: 'support_open' }])).toBe('Latest from your members and MettleUp');
  });

  it('R-1235: MettleUp\u2019s answer to a payment has its own title, and is not called news from members', () => {
    const line = 'MettleUp confirmed your payment of \u20b91,499 for Pro. Your plan is paid until 24 Jan 2027.';
    const [paid] = gymAlertsFrom({ ok: true, alerts: [{ id: 'p1', kind: 'plan_paid', line, route: '/settings/mettleup', urgent: true, at: NOW }] }) as GymAlert[];
    expect(alertNotice([paid])).toEqual({ title: 'Your MettleUp plan payment', body: line, route: '/settings/mettleup' });
    // With other news: MettleUp's answer goes first, a refusal before a confirmation, and only members' news is counted.
    const refused: GymAlert = { ...paid, id: 'p2', kind: 'plan_payment_refused', line: 'MettleUp could not confirm your payment.', at: paid.at - MIN };
    expect(alertNotice([list[0], paid])).toEqual({ title: 'Your MettleUp plan payment', body: `${line} You also have 1 new update from your members.`, route: '/settings/mettleup' });
    expect(alertNotice([paid, refused])).toEqual({ title: 'Your MettleUp plan payment', body: refused.line, route: '/settings/mettleup' });
    const looked: GymAlert = { ...paid, id: 's1', kind: 'support_open', line: 'MettleUp opened the records.', route: '/feedback' };
    expect(alertNotice([looked, refused])).toEqual({ title: ALERT_WORDS.supportTitle, body: looked.line, route: '/feedback' });
    expect(latestTitle([...list, paid])).toBe('Latest from your members and MettleUp');
    expect(latestTitle([...list, { ...paid, kind: 'plan_payment_refused' }])).toBe('Latest from your members and MettleUp');
  });

  it('plain words', () => {
    for (const w of [...Object.values(ALERT_WORDS), alertNotice(list)!.body]) {
      expect(w).not.toMatch(/\b(volume|PR|session)\b/i);
    }
  });
});

describe('R-578: a test alert is never one of the gym alerts', () => {
  it('a test alert from the server is dropped, so the open page never rings for it and no list or count shows it', () => {
    const raw = {
      ok: true,
      alerts: [
        { id: 't1', kind: 'test_alert', line: 'Alerts work on this device.', route: '/settings', urgent: true, at: 2000 },
        { id: 'o1', kind: 'shop_order', line: 'New shop order 7 from Neha. Get it ready on Shop.', route: '/shop', urgent: true, at: 1000 },
      ],
    };
    expect((gymAlertsFrom(raw) ?? []).map((a) => a.id)).toEqual(['o1']);
  });
});
