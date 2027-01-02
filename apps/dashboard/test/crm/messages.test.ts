/**
 * Gym messages, Phase 1 (14 Oct 2026): the owner's checks before a message goes, the server's rows
 * read for the Sent list, and the words for the caps (0008_gym_messages.sql).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DAY_MAX,
  MESSAGE_KINDS,
  ALWAYS_RINGS,
  calmNudge,
  capProblem,
  ordinal,
  draftProblem,
  isCapped,
  messageErrorWords,
  seenText,
  sentLine,
  sentFromRows,
  standsApart,
  toOneMember,
  whatsAppLeft,
  whatsAppOpen,
  type SentMessage,
} from '../../src/crm/shop/messages';
import { waitingKey } from '../../src/crm/logic/sendQueue';
import type { MemberView } from '../../src/crm/types';

// The remembered lists read the clock. Only the date is set, so timers and promises run as always (TF-097).
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-10-22T10:00:00+05:30') });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('a draft', () => {
  it('needs a title, fits the limits, and has no [blanks] left', () => {
    expect(draftProblem({ kind: 'announcement', title: '', body: '' })).toBe('Write a title.');
    expect(draftProblem({ kind: 'announcement', title: 'x'.repeat(61), body: '' })).toMatch(/60/);
    expect(draftProblem({ kind: 'announcement', title: 'Hi', body: 'x'.repeat(301) })).toMatch(/300/);
    const closed = MESSAGE_KINDS.find((k) => k.kind === 'closed')!;
    expect(draftProblem({ kind: 'closed', title: closed.title, body: closed.body })).toMatch(/brackets/);
    expect(draftProblem({ kind: 'closed', title: 'Gym closed on Sunday', body: 'Diwali.' })).toBeNull();
  });

  it('every ready-made title fits once its blanks are filled', () => {
    for (const k of MESSAGE_KINDS) expect(k.title.replace(/\[[^\]]*\]/g, 'Sunday').length).toBeLessThanOrEqual(60);
  });

  it('only offers and events are capped', () => {
    expect(MESSAGE_KINDS.filter((k) => isCapped(k.kind)).map((k) => k.kind)).toEqual(['offer', 'event']);
  });
});

describe('the server\'s limits, checked before sending (22 Oct 2026)', () => {
  // 22 Oct 2026, 10:00 in India.
  const NOW = Date.parse('2026-10-22T10:00:00+05:30');
  const at = (iso: string) => Date.parse(iso);
  const msg = (kind: SentMessage['kind'], createdAt: number, withdrawn = false): SentMessage => ({
    id: `${kind}-${createdAt}`,
    kind,
    title: 'x',
    body: '',
    createdAt,
    recipients: 10,
    seen: 0,
    withdrawn,
    sendAt: null,
    toGroup: false,
  });

  it('nothing stops a first offer, or gym news at any time', () => {
    expect(capProblem('offer', [], NOW)).toBeNull();
    expect(capProblem('offer', null, NOW)).toBeNull();
    expect(capProblem('closed', [msg('offer', at('2026-10-22T09:00:00+05:30'))], NOW)).toBeNull();
  });

  it('one offer or event a day, by the India day', () => {
    expect(capProblem('event', [msg('offer', at('2026-10-22T00:30:00+05:30'))], NOW)).toMatch(/already sent an offer or event today/);
    // 11:50 pm the day before, India time (18:20 UTC): yesterday.
    expect(capProblem('offer', [msg('offer', at('2026-10-21T23:50:00+05:30'))], NOW)).toBeNull();
    // One taken back does not count here (the server is asked, and has the last word).
    expect(capProblem('offer', [msg('offer', at('2026-10-22T09:00:00+05:30'), true)], NOW)).toBeNull();
  });

  it('three offers or events in any 7 days', () => {
    const week = ['2026-10-16', '2026-10-18', '2026-10-21'].map((d) => msg('offer', at(`${d}T12:00:00+05:30`)));
    expect(capProblem('offer', week, NOW)).toMatch(/3 offers or events this week/);
    const older = ['2026-10-15', '2026-10-18', '2026-10-21'].map((d) => msg('event', at(`${d}T12:00:00+05:30`)));
    expect(capProblem('offer', older, NOW)).toBeNull();
  });

  it('10 messages of any kind in a day (20 until R-195)', () => {
    expect(DAY_MAX).toBe(10);
    const many = Array.from({ length: 10 }, (_, i) => msg('closed', at('2026-10-22T08:00:00+05:30') + i * 60_000));
    expect(capProblem('announcement', many, NOW)).toBe(
      'You sent 10 messages today. That is the most for one day. Send it in the app tomorrow, or on WhatsApp now.',
    );
    expect(capProblem('announcement', many.slice(1), NOW)).toBeNull();
    // Yesterday's do not count.
    const yesterday = Array.from({ length: 10 }, (_, i) => msg('closed', at('2026-10-21T08:00:00+05:30') + i * 60_000));
    expect(capProblem('announcement', yesterday, NOW)).toBeNull();
  });
});

describe('the calm line before sending (R-195)', () => {
  const NOW = Date.parse('2026-10-22T10:00:00+05:30');
  const at = (iso: string) => Date.parse(iso);
  const msg = (createdAt: number, more: Partial<SentMessage> = {}): SentMessage => ({
    id: `m-${createdAt}-${Math.random()}`,
    kind: 'announcement',
    title: 'x',
    body: '',
    createdAt,
    recipients: 10,
    seen: 0,
    withdrawn: false,
    sendAt: null,
    toGroup: false,
    ...more,
  });
  const today = (h: number, more: Partial<SentMessage> = {}) => msg(at(`2026-10-22T0${h}:00:00+05:30`), more);
  const POPUP = 'so members get it in the app without a phone pop-up';

  it('says nothing before the 3rd message of the day', () => {
    expect(calmNudge(null, NOW)).toBeNull();
    expect(calmNudge([], NOW)).toBeNull();
    expect(calmNudge([today(8)], NOW)).toBeNull();
  });

  it('the 3rd message of the day gets the day line, with the pop-up words once the server marks quiet ones', () => {
    expect(calmNudge([today(8), today(9)], NOW)).toBe(
      'This is your 3rd message today. Members who get many messages start to ignore them, so send only what matters.',
    );
    expect(calmNudge([today(8, { quiet: false }), today(9, { quiet: false })], NOW)).toBe(
      `This is your 3rd message today, ${POPUP}. Members who get many messages start to ignore them.`,
    );
    expect(calmNudge([today(7), today(8), today(9, { quiet: true })], NOW)).toMatch(/^This is your 4th message today, /);
  });

  it('the 8th message in any 7 days gets the week line', () => {
    const week = ['16', '17', '18', '19', '20', '21', '22'].map((d) => msg(at(`2026-10-${d}T12:00:00+05:30`), { quiet: false }));
    expect(calmNudge(week, NOW)).toBe(
      'This is your 8th message this week. Members who get many messages start to ignore them, so send only what matters.',
    );
    // The 7th: nothing yet. The 15th was 8 days ago: outside the week.
    expect(calmNudge(week.slice(1), NOW)).toBeNull();
    expect(calmNudge([msg(at('2026-10-15T12:00:00+05:30')), ...week.slice(1)], NOW)).toBeNull();
  });

  it('messages taken back and messages of another day do not count', () => {
    expect(calmNudge([today(8), today(9, { withdrawn: true })], NOW)).toBeNull();
    expect(calmNudge([msg(at('2026-10-21T23:50:00+05:30')), today(1)], NOW)).toBeNull();
    // Timed for tomorrow: not today's.
    expect(calmNudge([today(8, { sendAt: at('2026-10-23T09:00:00+05:30') }), today(9)], NOW)).toBeNull();
  });

  it('a timed message counts on the day it appears', () => {
    // Two sent yesterday, both timed for today: today's 3rd.
    const timed = [0, 1].map((i) => msg(at('2026-10-21T20:00:00+05:30') + i, { sendAt: at('2026-10-22T18:00:00+05:30') }));
    expect(calmNudge(timed, NOW)).toMatch(/^This is your 3rd message today\./);
    // Timing this one for tomorrow, which already has 2: "that day".
    const tomorrow = [0, 1].map((i) => today(8, { sendAt: at('2026-10-23T07:00:00+05:30') + i, quiet: false }));
    expect(calmNudge(tomorrow, NOW, at('2026-10-23T19:00:00+05:30'))).toBe(
      `This is your 3rd message for that day, ${POPUP}. Members who get many messages start to ignore them.`,
    );
    expect(calmNudge(tomorrow, NOW)).toBeNull();
  });

  // R-1199 (0196): what the server does with the 3rd message of a day.
  const CLOSED = 'A “Gym closed” message still shows a phone pop-up.';
  const note = (h: number, more: Partial<SentMessage> = {}) => today(h, { toGroup: true, recipients: 1, quiet: false, ...more });

  it('"Gym closed" as the 3rd of the day still rings, and the line says so; also for another day', () => {
    const two = [today(8, { quiet: false }), today(9, { quiet: false })];
    expect(ALWAYS_RINGS).toEqual(['closed']);
    expect(calmNudge(two, NOW, NOW, 'closed')).toBe(`This is your 3rd message today. ${CLOSED}`);
    const tomorrow = [0, 1].map((i) => today(8, { sendAt: at('2026-10-23T07:00:00+05:30') + i, quiet: false }));
    expect(calmNudge(tomorrow, NOW, at('2026-10-23T19:00:00+05:30'), 'closed')).toBe(`This is your 3rd message for that day. ${CLOSED}`);
    // Its first two of the day: no line, as before.
    expect(calmNudge(two.slice(1), NOW, NOW, 'closed')).toBeNull();
  });

  it('"Gym closed" when 10 messages stand on that day already: no pop-up, and the line does not promise one', () => {
    const tomorrow = Array.from({ length: 10 }, (_, i) => today(8, { sendAt: at('2026-10-23T07:00:00+05:30') + i, quiet: false }));
    const evening = at('2026-10-23T19:00:00+05:30');
    expect(calmNudge(tomorrow.slice(1), NOW, evening, 'closed')).toBe(`This is your 10th message for that day. ${CLOSED}`);
    expect(calmNudge(tomorrow, NOW, evening, 'closed')).toBe(`This is your 11th message for that day, ${POPUP}. Members who get many messages start to ignore them.`);
  });

  it('every other kind keeps the words about no pop-up', () => {
    const two = [today(8, { quiet: false }), today(9, { quiet: false })];
    for (const kind of ['timing', 'announcement', 'reminder', 'offer', 'event'] as const) {
      expect(calmNudge(two, NOW, NOW, kind), kind).toBe(`This is your 3rd message today, ${POPUP}. Members who get many messages start to ignore them.`);
    }
  });

  it('two notes to one member each, then an announcement: it rings, so nothing about a pop-up', () => {
    expect(calmNudge([note(8), note(9)], NOW, NOW, 'announcement')).toBe(
      'This is your 3rd message today. Members who get many messages start to ignore them, so send only what matters.',
    );
    // One to many and one note: still only one loud message before this one.
    expect(calmNudge([today(7, { quiet: false }), note(9)], NOW, NOW, 'announcement')).not.toContain('pop-up');
    // Two groups of 2 members count.
    expect(calmNudge([note(8, { recipients: 2 }), note(9, { recipients: 2 })], NOW, NOW, 'announcement')).toContain(POPUP);
  });

  it('a note to one member after two such notes arrives silently, as before', () => {
    expect(calmNudge([note(8), note(9)], NOW, NOW, 'announcement', true)).toBe(
      `This is your 3rd message today, ${POPUP}. Members who get many messages start to ignore them.`,
    );
  });

  it('counts with the right endings', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd']);
  });

  it('reads the quiet mark from the server only when it is there', () => {
    const [a, b] = sentFromRows([
      { id: 'a', kind: 'closed', title: 'A', createdAt: '2026-10-22T04:00:00Z', quiet: true },
      { id: 'b', kind: 'closed', title: 'B', createdAt: '2026-10-22T04:00:00Z' },
    ]);
    expect(a.quiet).toBe(true);
    expect('quiet' in b).toBe(false);
  });
});

describe('R-1251: praise and prize messages stand outside the 10 of the day (D-75)', () => {
  const NOW = Date.parse('2026-10-22T10:00:00+05:30');
  const rows = (n: number, more: Record<string, unknown>) =>
    sentFromRows(
      Array.from({ length: n }, (_, i) => ({
        id: `r-${JSON.stringify(more)}-${i}`, kind: 'announcement', title: 'x', createdAt: '2026-10-22T03:00:00Z', recipients: 1, toGroup: true, quiet: false, ...more,
      })),
    );

  it('after 10 "Well done" and 4 winners, "The gym is closed today" goes, with a pop-up', () => {
    const sent = [...rows(10, { apart: 'person' }), ...rows(4, { apart: 'prize' })];
    expect(sent).toHaveLength(14);
    expect(capProblem('closed', sent, NOW)).toBeNull();
    expect(calmNudge(sent, NOW)).toBeNull();
  });

  it('the 10 to everyone stay 10, and an older server without the mark counts as before', () => {
    expect(capProblem('closed', [...rows(9, {}), ...rows(5, { apart: 'person' })], NOW)).toBeNull();
    expect(capProblem('closed', [...rows(10, {}), ...rows(5, { apart: 'person' })], NOW)).toMatch(/^You sent 10 messages today/);
    expect(calmNudge([...rows(2, { recipients: 40, toGroup: false }), ...rows(5, { apart: 'prize' })], NOW)).toMatch(/^This is your 3rd message today, so members get it in the app without a phone pop-up/);
    // R-1199: two notes to one member each (no free place left) take a place of the day, but the next one to all still rings.
    expect(calmNudge([...rows(2, {}), ...rows(5, { apart: 'prize' })], NOW)).toMatch(/^This is your 3rd message today\. Members/);
  });

  it('reads the two marks; null = an ordinary message; no key = a server before 0198', () => {
    expect(rows(1, { apart: 'person' })[0].apart).toBe('person');
    expect(rows(1, { apart: 'prize' })[0].apart).toBe('prize');
    for (const apart of [null, 'other', true]) expect(rows(1, { apart })[0].apart).toBeNull();
    expect('apart' in rows(1, {})[0]).toBe(false);
  });

  it('stands apart = an announcement, now, to exactly one app member, once the server marks messages', () => {
    const marked = rows(1, { apart: null });
    expect(standsApart('announcement', ['a'], false, marked)).toBe(true);
    expect(standsApart('announcement', ['a', 'a'], false, marked)).toBe(true);
    for (const to of [['a', 'b'], [], null]) expect(standsApart('announcement', to, false, marked)).toBe(false);
    expect(standsApart('announcement', ['a'], true, marked)).toBe(false);
    for (const k of ['offer', 'event', 'closed', 'timing', 'reminder'] as const) expect(standsApart(k, ['a'], false, marked)).toBe(false);
    // A server before 0198: the old limits and the old line.
    expect(standsApart('announcement', ['a'], false, rows(3, {}))).toBe(false);
    expect(standsApart('announcement', ['a'], false, null)).toBe(false);
  });
});

describe('F687: a ready message that staff sent in the app (a notice)', () => {
  const NOW = Date.parse('2026-10-22T10:00:00+05:30');
  const row = (more: Record<string, unknown> = {}) => ({ id: 'n', kind: 'reminder', title: 'Your gym fee is due', body: '', createdAt: '2026-10-22T03:00:00Z', recipients: 4, toGroup: true, quiet: false, apart: 'notice', notice: 'fees', byName: 'Meena', ...more });
  const notices = (n: number) => sentFromRows(Array.from({ length: n }, (_, i) => row({ id: `n${i}` })));

  it('reads which message it was and who sent it', () => {
    expect(sentFromRows([row()])[0]).toMatchObject({ apart: 'notice', notice: 'fees', byName: 'Meena' });
    expect(sentFromRows([row({ byName: '  ' })])[0].byName).toBeNull();
    expect('notice' in sentFromRows([row({ notice: 'something new' })])[0]).toBe(false);
    // Only on a notice: every other row is exactly what it was.
    const other = sentFromRows([row({ apart: null })])[0];
    expect('notice' in other || 'byName' in other).toBe(false);
  });

  it('never counts in the 10 of the owner, and never makes the calm line', () => {
    expect(notices(40)).toHaveLength(40);
    expect(capProblem('closed', notices(40), NOW)).toBeNull();
    expect(calmNudge(notices(40), NOW)).toBeNull();
  });

  it('one fee list and two messages to everyone: the next one is quiet; with one message to everyone it still rings', () => {
    const everyone = (n: number) => sentFromRows(Array.from({ length: n }, (_, i) => row({ id: `e${i}`, kind: 'announcement', apart: null, notice: null })));
    expect(calmNudge([...notices(1), ...everyone(2)], NOW)).toBe(calmNudge(everyone(2), NOW));
    expect(calmNudge(everyone(2), NOW)).not.toBeNull();
    expect(calmNudge([...notices(1), ...everyone(1)], NOW)).toBeNull();
  });

  it('offers no WhatsApp in the Sent list: it went only to members the app reaches', () => {
    const [m] = sentFromRows([row()]);
    expect(whatsAppLeft(m, [], [], {}, NOW)).toBeNull();
    expect(whatsAppLeft({ ...m, apart: null }, [], [], {}, NOW)).toBe('unknown');
  });
});

describe('the Sent list', () => {
  it('reads the rows and says how many saw each', () => {
    const list = sentFromRows([
      { id: 'a', kind: 'closed', title: 'Gym closed on Sunday', body: 'Diwali', createdAt: '2026-10-14T06:21:19Z', recipients: 40, seen: 12, withdrawn: false },
      { id: 'b', kind: 'weird', title: 'x', createdAt: '2026-10-14T06:21:19Z' },
    ]);
    expect(list).toHaveLength(1);
    expect(seenText(list[0])).toBe('Seen by 12 of 40');
    expect(seenText({ seen: 5, recipients: 3 })).toBe('Seen by 3 of 3');
    expect(seenText({ seen: 0, recipients: 0 })).toBe('No app members yet');
  });

  it('a planned message says when it goes out, a cancelled one that it will not, and a sent one who saw it', () => {
    const now = Date.parse('2026-10-17T10:00:00+05:30');
    const m = { seen: 0, recipients: 12, sendAt: Date.parse('2026-10-18T08:00:00+05:30'), withdrawn: false };
    expect(sentLine(m, now)).toBe('Goes out 18 Oct 2026, 8:00 am · 12 members');
    expect(sentLine({ ...m, withdrawn: true }, now)).toBe('It was planned for 18 Oct 2026, 8:00 am. It will not go out.');
    expect(sentLine(m, now + 2 * 24 * 60 * 60_000)).toBe('Seen by 0 of 12');
    expect(sentLine({ ...m, sendAt: null }, now)).toBe('Seen by 0 of 12');
  });

  it('turns the caps into plain words', () => {
    expect(messageErrorWords(new Error('OFFER_TODAY'))).toMatch(/one a day/);
    expect(messageErrorWords({ message: 'OFFER_WEEK' })).toMatch(/3 a week/);
    expect(messageErrorWords(new Error('TOO_MANY'))).toBe('You sent 10 messages today. That is the most for one day. Send it tomorrow.');
    expect(messageErrorWords(new Error('deadlock detected'))).toBe('Something went wrong. Please try again. Check the Sent list below before sending it again.');
    expect(draftProblem({ kind: 'announcement', title: 'Closed [', body: '' })).toMatch(/brackets/);
  });
});

describe('R-1253: WhatsApp from the Sent list', () => {
  const NOW = Date.parse('2026-10-17T10:00:00+05:30');
  const DAY = 24 * 60 * 60_000;
  const m = (over: Partial<SentMessage> = {}): SentMessage => ({
    id: 'msg-1', kind: 'closed', title: 'Gym closed', body: 'Closed on Sunday.', createdAt: NOW, recipients: 5, seen: 0, withdrawn: false, sendAt: null, toGroup: false, ...over,
  });
  const view = (id: string) => ({ member: { id, fullName: id, phone: null } }) as unknown as MemberView;
  const noApp = [view('asha'), view('ravi'), view('new')];
  const views = [...noApp, view('has-the-app-now')];
  const ids = (x: ReturnType<typeof whatsAppLeft>) => (Array.isArray(x) ? x.map((v: MemberView) => v.member.id) : x);
  const notes = (members: string[], id = 'msg-1', at = NOW) => ({ [id]: { members, at } });

  it('is there while a message waits, on the next day, and for 7 days after it went out; never after a take-back', () => {
    expect(whatsAppOpen(m({ sendAt: NOW + DAY }), NOW)).toBe(true);
    expect(whatsAppOpen(m({ createdAt: NOW - 20 * DAY, sendAt: NOW - DAY }), NOW)).toBe(true);
    expect(whatsAppOpen(m({ createdAt: NOW - 7 * DAY }), NOW)).toBe(true);
    expect(whatsAppOpen(m({ createdAt: NOW - 7 * DAY - 1 }), NOW)).toBe(false);
    expect(whatsAppLeft(m({ withdrawn: true, sendAt: NOW + DAY }), noApp, views, {}, NOW)).toBeNull();
  });

  it('to everyone: every member without the app now, also one who joined since', () => {
    expect(whatsAppLeft(m(), noApp, views, {}, NOW)).toBe(noApp);
  });

  it('to a group: its own members only; also one who got the app since (the server never shows it to them); not one who left the gym or joined since', () => {
    expect(ids(whatsAppLeft(m({ toGroup: true }), noApp, views, notes(['ravi', 'left-the-gym', 'has-the-app-now']), NOW))).toEqual(['ravi', 'has-the-app-now']);
    expect(ids(whatsAppLeft(m({ toGroup: true }), noApp, views, notes([]), NOW))).toEqual([]);
  });

  it('a group with one app member keeps its button, although the server marks it "person" (0198)', () => {
    const one = m({ toGroup: true, kind: 'announcement', recipients: 1, apart: 'person' });
    expect(ids(whatsAppLeft(one, noApp, views, notes(['ravi']), NOW))).toEqual(['ravi']);
  });

  it('the label says "To one member" only when nobody else was meant', () => {
    const one = m({ toGroup: true, kind: 'announcement', recipients: 1, apart: 'person' });
    expect(toOneMember(one, {})).toBe(true); // praise
    expect(toOneMember(one, notes([]))).toBe(true); // a group of one, who has the app
    expect(toOneMember(one, notes(['ravi']))).toBe(false); // one has the app, one does not
    expect(toOneMember(m({ toGroup: true, recipients: 5 }), {})).toBe(false);
  });

  it('a group this browser does not know says so, also with 1 receiver; praise and a prize say nothing', () => {
    expect(whatsAppLeft(m({ toGroup: true }), noApp, views, {}, NOW)).toBe('unknown');
    expect(whatsAppLeft(m({ toGroup: true, recipients: 1 }), noApp, views, {}, NOW)).toBe('unknown');
    expect(whatsAppLeft(m({ toGroup: true, recipients: 1, kind: 'announcement', apart: 'person' }), noApp, views, {}, NOW)).toBeNull();
    expect(whatsAppLeft(m({ toGroup: true, recipients: 1, kind: 'announcement' }), noApp, views, {}, NOW)).toBeNull();
    expect(whatsAppLeft(m({ toGroup: true, recipients: 1, apart: 'prize' }), noApp, views, {}, NOW)).toBeNull();
  });

  it('after a lost answer the group is found by the same words and time, near that moment only', () => {
    const lost = notes(['ravi'], waitingKey(m()));
    expect(ids(whatsAppLeft(m({ toGroup: true, createdAt: NOW + 5000 }), noApp, views, lost, NOW))).toEqual(['ravi']);
    expect(whatsAppLeft(m({ toGroup: true, title: 'Other words' }), noApp, views, lost, NOW)).toBe('unknown');
    expect(whatsAppLeft(m({ toGroup: true, createdAt: NOW - DAY }), noApp, views, lost, NOW)).toBe('unknown');
  });
});
