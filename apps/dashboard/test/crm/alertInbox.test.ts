/**
 * R-604 (owner, 16 Nov 2026, "yes alerts fix"): the bell as this person's to-do list, from the server's truth (0098
 * owner_alert_list). An action item stays until it is done in its page; news until it is opened; the X takes a card off
 * this person's list and never makes it done; Undo puts it back; nothing moves while the panel is open except a card
 * removed with the X; Today keeps an action item that was removed but is not done.
 */
import { describe, expect, it } from 'vitest';

import {
  HISTORY_OUTCOMES,
  INBOX_WORDS,
  alertInboxFrom,
  alertPerson,
  canRemoveOnToday,
  cardRoute,
  foundExactly,
  historyAt,
  historyLine,
  historyTag,
  historyWhen,
  historyWhileOpen,
  isExactly,
  keepHere,
  markOpened,
  markRead,
  markRemoved,
  shownWhileOpen,
  todayFromInbox,
  undoRemoved,
  unreadIds,
  type AlertInbox,
  type HistoryFacts,
  type HereChange,
  type InboxAlert,
} from '../../src/crm/logic/alertInbox';
import { enquirySearchEmpty, filterEnquiries, matchesEnquiry } from '../../src/crm/logic/enquiries';
import { HINGLISH } from '../../src/crm/lang/hinglish';
import type { Enquiry } from '../../src/crm/types';

const NOW = Date.parse('2026-11-16T11:00:00+05:30');
const MIN = 60_000;

const q = (id: string, at: number, extra: Record<string, unknown> = {}) => ({
  id,
  kind: 'member_question',
  line: `Asha sent your gym a question (${id}). Open Member messages to reply.`,
  route: '/member-messages',
  urgent: false,
  at,
  needs: 'action',
  read: false,
  ...extra,
});
const joined = (id: string, at: number, extra: Record<string, unknown> = {}) => ({
  id,
  kind: 'member_joined',
  line: `Vikram joined your gym in the MettleUp app (${id}). See them in Members using the app.`,
  route: '/members/app',
  urgent: false,
  at,
  needs: 'info',
  read: false,
  ...extra,
});

function inbox(open: unknown[], history: unknown[] = []): AlertInbox {
  const box = alertInboxFrom({ ok: true, now: NOW, count: 99, newCount: 99, open, history });
  if (!box) throw new Error('not an inbox');
  return box;
}

describe('reading the server answer', () => {
  it('reads the lists, and counts from them (action not done + news not read)', () => {
    const box = inbox([q('a1', NOW - 5 * MIN), q('a2', NOW - 9 * MIN, { read: true }), joined('i1', NOW - 20 * MIN), joined('i2', NOW - 30 * MIN, { read: true })]);
    expect(box.open.map((a) => [a.id, a.needs, a.read])).toEqual([
      ['a1', 'action', false],
      ['a2', 'action', true],
      ['i1', 'info', false],
      ['i2', 'info', true],
    ]);
    // A read action item still counts (not done yet); a read news item does not.
    expect(box.count).toBe(3);
    expect(box.newCount).toBe(2);
    expect(box.now).toBe(NOW);
    expect(unreadIds(box)).toEqual(['a1', 'i1']);
  });

  it('reads History: why it left, when, who did it; newest first', () => {
    const box = inbox(
      [],
      [
        q('d1', NOW - 60 * MIN, { left: 'done', leftAt: NOW - 30 * MIN, done: true, doneBy: ' Dinesh ' }),
        joined('o1', NOW - 50 * MIN, { left: 'opened', leftAt: NOW - 10 * MIN, done: true }),
        q('r1', NOW - 40 * MIN, { left: 'removed', leftAt: NOW - 20 * MIN, done: false }),
        joined('x1', NOW - 8 * 24 * 60 * MIN, { left: 'nonsense' }),
      ],
    );
    expect(box.history.map((a) => [a.id, a.left, a.done, a.doneBy])).toEqual([
      ['o1', 'opened', true, null],
      ['r1', 'removed', false, null],
      ['d1', 'done', true, 'Dinesh'],
      ['x1', 'done', true, null],
    ]);
    expect(box.count).toBe(0);
  });

  it('is null for anything that is not an answer (the panel then keeps what it had)', () => {
    expect(alertInboxFrom(null)).toBeNull();
    expect(alertInboxFrom({ ok: false })).toBeNull();
    expect(alertInboxFrom({ ok: true, open: [] })).toBeNull();
    expect(alertInboxFrom({ ok: true, alerts: [] })).toBeNull();
  });

  it('drops a line it cannot show, keeps the rest', () => {
    const box = inbox([q('a1', NOW), { id: 'bad', kind: 'not_a_kind', line: 'x', at: NOW }, { id: 'bad2', kind: 'member_question', line: '', at: NOW }]);
    expect(box.open.map((a) => a.id)).toEqual(['a1']);
  });
});

describe('what this person does', () => {
  it('opening the panel reads what it shows: action items stay and still count, news stops counting', () => {
    const box = inbox([q('a1', NOW - MIN), joined('i1', NOW - 2 * MIN)]);
    const read = markRead(box, new Set(unreadIds(box)));
    expect(read.open.map((a) => a.id)).toEqual(['a1', 'i1']);
    expect(read.count).toBe(1);
    expect(read.newCount).toBe(0);
    expect(markRead(box, new Set())).toBe(box);
  });

  it('opening news moves it to History as Opened; opening an action item leaves it waiting until it is done', () => {
    const box = inbox([q('a1', NOW - MIN), joined('i1', NOW - 2 * MIN)]);
    const news = markOpened(box, 'i1', NOW);
    expect(news.open.map((a) => a.id)).toEqual(['a1']);
    expect(news.history[0]).toMatchObject({ id: 'i1', left: 'opened', leftAt: NOW, done: true });
    const action = markOpened(box, 'a1', NOW);
    expect(action.open.map((a) => [a.id, a.read])).toEqual([
      ['a1', true],
      ['i1', false],
    ]);
    expect(action.history).toEqual([]);
    expect(action.count).toBe(2);
    expect(markOpened(box, 'nope', NOW)).toBe(box);
  });

  it('the X never makes an action item done; Undo puts it back in its place by time', () => {
    const box = inbox([q('a1', NOW - MIN), q('a2', NOW - 5 * MIN), joined('i1', NOW - 9 * MIN)]);
    const removed = markRemoved(box, 'a2', NOW);
    expect(removed.open.map((a) => a.id)).toEqual(['a1', 'i1']);
    expect(removed.history[0]).toMatchObject({ id: 'a2', left: 'removed', done: false });
    expect(historyTag(removed.history[0])).toBe(`${INBOX_WORDS.removedTag} · ${INBOX_WORDS.notDoneYet}`);
    expect(removed.count).toBe(2);
    const back = undoRemoved(removed, 'a2');
    expect(back.open.map((a) => a.id)).toEqual(['a1', 'a2', 'i1']);
    expect(back.history).toEqual([]);
    expect(back.count).toBe(3);
    // Undo only puts back what the X took.
    const opened = markOpened(box, 'i1', NOW);
    expect(undoRemoved(opened, 'i1')).toBe(opened);
  });

  it('the X on news: Removed (it is not waiting for anything)', () => {
    const removed = markRemoved(inbox([joined('i1', NOW)]), 'i1', NOW);
    expect(removed.history[0]).toMatchObject({ left: 'removed', done: true });
    expect(historyTag(removed.history[0])).toBe(INBOX_WORDS.removedTag);
  });
});

// R-1224 (F552, supabase 0179): a job on the server, so it never leaves the bell unseen; opening it once is all there is.
describe('MettleUp opened the records', () => {
  const support = (id: string, at: number, extra: Record<string, unknown> = {}) => ({
    id,
    kind: 'support_open',
    line: 'MettleUp opened the records of Iron Box for 30 minutes in an emergency, only to read them. See why under MettleUp access.',
    route: '/feedback',
    urgent: true,
    at,
    needs: 'action',
    read: false,
    ...extra,
  });

  it('it counts until this person opens it, also when they have seen it in the bell', () => {
    const box = inbox([support('s1', NOW - 8 * 24 * 60 * MIN)]);
    expect(box.count).toBe(1);
    expect(markRead(box, new Set(['s1'])).count).toBe(1);
  });

  it('opened: at once in History as Seen, out of the number and off Today', () => {
    const opened = markOpened(inbox([q('a1', NOW - MIN), support('s1', NOW - 2 * MIN)]), 's1', NOW);
    expect(opened.open.map((a) => a.id)).toEqual(['a1']);
    expect(opened.count).toBe(1);
    expect(opened.history[0]).toMatchObject({ id: 's1', left: 'opened', leftAt: NOW, done: true });
    expect(historyTag(opened.history[0])).toBe('Seen');
    expect(historyWhen(opened.history[0], NOW).words).toBe('Seen {when}');
    expect(todayFromInbox(opened, new Set(), NOW).map((a) => a.id)).toEqual(['a1']);
  });

  it('after a reload the server says "removed, not done": still Seen, and not back on Today', () => {
    const box = inbox([], [support('s1', NOW - 2 * MIN, { left: 'removed', leftAt: NOW - MIN, done: false })]);
    expect(box.history[0]).toMatchObject({ left: 'opened', leftAt: NOW - MIN, done: true });
    expect(historyTag(box.history[0])).toBe('Seen');
    expect(historyWhen(box.history[0], NOW).words).toBe('Seen {when}');
    expect(todayFromInbox(box, new Set(), NOW)).toEqual([]);
    // The line keeps its words: they say where the reason is.
    expect(historyLine(box.history[0], box.history[0].line)).toEqual({ line: box.history[0].line, outcome: null });
  });

  it('the X: Seen too, at once, in the open panel and after a reload (the server does not say which it was); Undo puts it back', () => {
    const removed = markRemoved(inbox([support('s1', NOW - MIN)]), 's1', NOW);
    expect(historyTag(removed.history[0])).toBe('Seen');
    expect(historyWhen(removed.history[0], NOW).words).toBe('Seen {when}');
    const shown = historyWhileOpen(inbox([support('s1', NOW - MIN)]).open, [], new Map([['s1', NOW]]));
    expect(historyTag(shown[0])).toBe('Seen');
    expect(historyWhen(shown[0], NOW).words).toBe('Seen {when}');
    expect(undoRemoved(removed, 's1').open.map((a) => a.id)).toEqual(['s1']);
    const read = inbox([], [support('s1', NOW - MIN, { left: 'removed', leftAt: NOW, done: false })]);
    expect(historyTag(read.history[0])).toBe('Seen');
    expect(undoRemoved(read, 's1').open.map((a) => a.id)).toEqual(['s1']);
  });

  it('a removed job of another kind stays "Not done yet", as before', () => {
    const box = inbox([], [q('a1', NOW - 2 * MIN, { left: 'removed', leftAt: NOW - MIN, done: false })]);
    expect(historyTag(box.history[0])).toBe(INBOX_WORDS.removedNotDone);
    expect(todayFromInbox(box, new Set(), NOW).map((a) => a.id)).toEqual(['a1']);
  });
});

describe('the open panel stays still', () => {
  it('keeps every card in place; one done meanwhile gets its Done tag; nothing new slips in', () => {
    const frozen = inbox([q('a1', NOW - MIN), q('a2', NOW - 5 * MIN)]).open;
    // Meanwhile: a2 was answered on another phone, and a new question came.
    const latest = inbox([q('a0', NOW), q('a1', NOW - MIN)], [q('a2', NOW - 5 * MIN, { left: 'done', leftAt: NOW, done: true })]);
    expect(shownWhileOpen(frozen, latest, new Map()).map((x) => [x.alert.id, x.doneNow])).toEqual([
      ['a1', false],
      ['a2', true],
    ]);
  });

  it('a card removed with the X leaves at once and is on top of History', () => {
    const box = inbox([q('a1', NOW - MIN), q('a2', NOW - 5 * MIN)], [joined('o1', NOW - 60 * MIN, { left: 'opened', leftAt: NOW - 30 * MIN })]);
    const removed = new Map([['a2', NOW]]);
    expect(shownWhileOpen(box.open, box, removed).map((x) => x.alert.id)).toEqual(['a1']);
    const hist = historyWhileOpen(box.open, box.history, removed);
    expect(hist.map((a) => [a.id, a.left])).toEqual([
      ['a2', 'removed'],
      ['o1', 'opened'],
    ]);
    expect(hist[0].done).toBe(false);
  });
});

describe('Today', () => {
  it('the last 24 hours: action items until done (removed from the bell too), news until seen on Today', () => {
    const day = 24 * 60 * MIN;
    const box = inbox(
      [q('a1', NOW - MIN), joined('i1', NOW - 2 * MIN), joined('i2', NOW - 3 * MIN), q('old', NOW - day - MIN)],
      [
        q('r1', NOW - 4 * MIN, { left: 'removed', leftAt: NOW, done: false }),
        q('d1', NOW - 5 * MIN, { left: 'done', leftAt: NOW, done: true }),
        joined('o1', NOW - 6 * MIN, { left: 'opened', leftAt: NOW, done: true }),
      ],
    );
    expect(todayFromInbox(box, new Set(['i2']), NOW).map((a) => a.id)).toEqual(['a1', 'i1', 'r1']);
    expect(todayFromInbox(box, new Set(), NOW, 2).map((a) => a.id)).toEqual(['a1', 'i1']);
  });
  it('F588: the X takes a news line off Today and into History; Undo brings it back; a request stays', () => {
    const today = (b: AlertInbox) => todayFromInbox(b, new Set(), NOW).map((a) => a.id);
    const box = inbox([q('a1', NOW - MIN), joined('i1', NOW - 2 * MIN)], []);
    const without = markRemoved(box, 'i1', NOW);
    expect(today(without)).toEqual(['a1']);
    expect(without.history.map((a) => [a.id, a.left])).toEqual([['i1', 'removed']]);
    expect(today(undoRemoved(without, 'i1'))).toEqual(['a1', 'i1']);
    expect(today(markRemoved(box, 'a1', NOW))).toEqual(['a1', 'i1']);
  });

  it('F588: a list the server read before the X (or its Undo) never takes it back; a newer one decides', () => {
    const before = inbox([joined('i1', NOW - MIN), joined('i2', NOW - 2 * MIN)], []);
    const ids = (b: AlertInbox) => b.open.map((a) => a.id);
    // Not saved yet, or saved after this read began (counter 3): the X stays.
    expect(ids(keepHere(before, new Map<string, HereChange>([['i1', { removed: true, savedAt: null }]]), 3, NOW))).toEqual(['i2']);
    expect(ids(keepHere(before, new Map<string, HereChange>([['i1', { removed: true, savedAt: 5 }]]), 3, NOW))).toEqual(['i2']);
    // Two X's: the first read after the first save does not know the second one yet.
    const two = new Map<string, HereChange>([['i1', { removed: true, savedAt: 5 }], ['i2', { removed: true, savedAt: null }]]);
    expect(ids(keepHere(inbox([joined('i2', NOW - 2 * MIN)], []), two, 6, NOW))).toEqual([]);
    // X, then Undo at once: a read that still has the X does not hide the line again.
    const gone = markRemoved(before, 'i1', NOW);
    expect(ids(keepHere(gone, new Map<string, HereChange>([['i1', { removed: false, savedAt: null }]]), 3, NOW))).toEqual(['i1', 'i2']);
    // A read that began after the save: the server decides.
    expect(ids(keepHere(before, new Map<string, HereChange>([['i1', { removed: true, savedAt: 5 }]]), 6, NOW))).toEqual(['i1', 'i2']);
  });

  it('F588: only news has the X on Today; a request and the fees line of the day have none', () => {
    expect(canRemoveOnToday({ needs: 'info', kind: 'member_joined' })).toBe(true);
    expect(canRemoveOnToday({ needs: 'info', kind: 'paid_online' })).toBe(true);
    expect(canRemoveOnToday({ needs: 'action', kind: 'member_question' })).toBe(false);
    expect(canRemoveOnToday({ needs: 'info', kind: 'fee_due' })).toBe(false);
  });
});

describe('the words', () => {
  it('History tags read as plain words', () => {
    expect(historyTag({ left: 'done', done: true, needs: 'action' })).toBe('Done');
    expect(historyTag({ left: 'opened', done: true, needs: 'info' })).toBe('Opened');
    // R-687 G5 round 4: the tag says what happened, never the age ("Older than 7 days" sat next to "Yesterday").
    expect(historyTag({ left: 'old', done: true, needs: 'info' })).toBe('Not opened');
    for (const a of [
      { left: 'done', done: true, needs: 'action' },
      { left: 'opened', done: true, needs: 'info' },
      { left: 'old', done: true, needs: 'info' },
      { left: 'removed', done: false, needs: 'action' },
      { left: 'removed', done: true, needs: 'info' },
    ] as const) {
      expect(historyTag(a)).not.toMatch(/\d|day|week|old/i);
    }
  });

  it('a finished line reads as what happened, not an order (feel review round 4)', () => {
    const done = (kind: InboxAlert['kind'], doneHow: InboxAlert['doneHow']) => ({ kind, needs: 'action' as const, done: true, doneHow, at: NOW });
    // No records loaded: only what is always true (code review 4: "became a member" only when a membership was sold).
    expect(historyLine(done('online_join', 'joined'), 'Kiran asked to join your gym online (Monthly, from 30 Nov). Make them a member on Today.')).toEqual({
      line: 'Kiran asked to join your gym online (Monthly, from 30 Nov).',
      outcome: 'They are in Members now.',
    });
    expect(historyLine(done('phone_link', 'decided'), 'Meena typed their number at the check-in poster. Confirm it on Today.')).toEqual({
      line: 'Meena typed their number at the check-in poster.',
      outcome: 'The desk answered this number.',
    });
    // The trial line as the app words it: both orders go.
    expect(
      historyLine(
        done('online_join', 'not_interested'),
        'Asha started a free 3-day trial online, from 1 Dec to 3 Dec. Please let them in until 3 Dec. If they join, make them a member from Today.',
      ),
    ).toEqual({ line: 'Asha started a free 3-day trial online, from 1 Dec to 3 Dec.', outcome: 'They were marked not interested.' });
    expect(historyLine(done('plan_request', 'decided'), 'Ravi asked for the Quarterly plan. Approve or say no on Today.').outcome).toBe('Their request was answered.');
    // Code review 4: the request is gone; staff may have deleted it, so it never says the member took it back.
    expect(historyLine(done('plan_request', 'taken_back'), 'Ravi asked for the Quarterly plan. Approve or say no on Today.').outcome).toBe(
      'The request was taken back or deleted.',
    );
    expect(historyLine(done('member_complaint', 'reply'), 'A member sent a complaint. Open Member messages to reply.')).toEqual({
      line: 'A member sent a complaint.',
      outcome: 'The gym replied.',
    });
    expect(historyLine(done('online_join', 'gone'), 'Kiran asked to join your gym online. Make them a member on Today.').outcome).toBe('The enquiry was deleted.');
    // R-1235 (0192): the owner sent the refused payment again, so the line asks for nothing any more.
    expect(
      historyLine(
        done('plan_payment_refused', 'moved_on'),
        'MettleUp could not confirm your payment of \u20b91,499. Your plan has not changed. Open Pay MettleUp to see the reason and send the details again.',
      ),
    ).toEqual({ line: 'MettleUp could not confirm your payment of \u20b91,499. Your plan has not changed.', outcome: null });
    // The server did not say how: the order still goes, nothing is made up.
    expect(historyLine(done('online_join', null), 'Kiran asked to join your gym online. Make them a member on Today.')).toEqual({
      line: 'Kiran asked to join your gym online.',
      outcome: null,
    });
    // A shop order's own line already says what happened.
    expect(historyLine(done('shop_order', 'moved_on'), 'Shop order #4 from Asha is ready for pickup.')).toEqual({ line: 'Shop order #4 from Asha is ready for pickup.', outcome: null });
    // News, and a line still waiting, keep their words.
    const news = 'Neha paid online for Monthly. See it on Money.';
    expect(historyLine({ kind: 'paid_online', needs: 'info', done: true, doneHow: null, at: NOW }, news)).toEqual({ line: news, outcome: null });
    const waiting = 'Kiran asked to join your gym online. Make them a member on Today.';
    expect(historyLine({ kind: 'online_join', needs: 'action', done: false, doneHow: null, at: NOW }, waiting)).toEqual({ line: waiting, outcome: null });
  });

  it('code review 4: every order the server writes goes, and a real last sentence stays', () => {
    const done = { kind: 'online_join' as const, needs: 'action' as const, done: true, doneHow: null, at: NOW };
    const cut = (line: string) => historyLine(done, line).line;
    // The free-trial order (0089) was left on the line.
    expect(cut('Asha started a free 3-day trial online (1 Dec to 3 Dec). Let them in until 3 Dec, and make them a member on Today when they join.')).toBe(
      'Asha started a free 3-day trial online (1 Dec to 3 Dec).',
    );
    // The friend line's order is inside its last sentence.
    expect(cut('Priya invited Ravi to your gym. Ravi already asked about joining: call them from Enquiries today.')).toBe(
      'Priya invited Ravi to your gym. Ravi already asked about joining.',
    );
    expect(cut('Kiran sent a message from your gym page. Open Enquiries to read the chat.')).toBe('Kiran sent a message from your gym page.');
    // A last sentence that only starts like an order is the news itself: it stays.
    expect(cut('Meena checked in at the poster. Check-in numbers are kept for 14 days.')).toBe('Meena checked in at the poster. Check-in numbers are kept for 14 days.');
    expect(cut('Kiran asked to join. Call back after 6 pm, they said.')).toBe('Kiran asked to join. Call back after 6 pm, they said.');
  });

  it('code review 4: "they became a member" only when a membership was really sold', () => {
    const DAY = 24 * 60 * MIN;
    const card = { kind: 'online_join' as const, needs: 'action' as const, done: true, doneHow: 'joined' as const, at: NOW - 2 * DAY };
    const line = 'Kiran asked to join your gym online (Monthly, from 30 Nov). Make them a member on Today.';
    const enquiry = { name: 'Kiran Patel', status: 'joined' as const, memberId: 'mk', createdAt: NOW - 2 * DAY };
    const fresh = { id: 'mk', fullName: 'Kiran Patel', createdAt: NOW - DAY };
    const facts = (over: Partial<HistoryFacts>): HistoryFacts => ({ enquiries: [enquiry], members: [fresh], memberships: [], ...over });
    // Sell membership closed without a sale: a member record, no membership.
    expect(historyLine(card, line, facts({})).outcome).toBe('They were added to Members. No membership has been sold yet.');
    // Sold.
    expect(historyLine(card, line, facts({ memberships: [{ memberId: 'mk', cancelled: false, createdAt: NOW - DAY }] })).outcome).toBe('They became a member.');
    // A cancelled sale, or one from before this enquiry, is not this join.
    expect(historyLine(card, line, facts({ memberships: [{ memberId: 'mk', cancelled: true, createdAt: NOW - DAY }] })).outcome).toBe(
      'They were added to Members. No membership has been sold yet.',
    );
    // Linked to someone already in Members (a lapsed member came back), no new sale.
    const old = { id: 'mk', fullName: 'Kiran Patel', createdAt: NOW - 200 * DAY };
    expect(historyLine(card, line, facts({ members: [old], memberships: [{ memberId: 'mk', cancelled: false, createdAt: NOW - 190 * DAY }] })).outcome).toBe(
      'They were already in Members. No new membership has been sold yet.',
    );
    // The enquiry is not linked to a member: say only what is true.
    expect(historyLine(card, line, facts({ enquiries: [{ ...enquiry, memberId: null }] })).outcome).toBe('They are in Members now.');
  });

  it('code review 4: a check-in number the desk turned down never reads as accepted', () => {
    const card = { kind: 'phone_link' as const, needs: 'action' as const, done: true, doneHow: 'decided' as const, at: NOW - 60 * MIN, leftAt: NOW - 30 * MIN };
    const line = 'Meena typed their number at the check-in poster. Confirm it on Today.';
    const row = (status: 'approved' | 'declined' | 'pending') => ({ status, memberName: 'Meena Joshi', appName: 'Meena', decidedAt: status === 'pending' ? null : NOW - 30 * MIN });
    expect(historyLine(card, line, { phoneLinks: [row('approved')] }).outcome).toBe('The desk confirmed it is their number.');
    expect(historyLine(card, line, { phoneLinks: [row('declined')] }).outcome).toBe('The desk said it is not their number.');
    // Not found (older than 14 days, or still pending): never "confirmed".
    expect(historyLine(card, line, { phoneLinks: [row('pending')] }).outcome).toBe('The desk answered this number.');
    expect(historyLine(card, line, { phoneLinks: [] }).outcome).toBe('The desk answered this number.');
  });

  it('code review 4: History is sorted by when each line was dealt with, and says which time it shows', () => {
    const H = 60 * MIN;
    const box = inbox(
      [],
      [
        q('d1', NOW - 9 * H, { left: 'done', leftAt: NOW - H, done: true }),
        q('d2', NOW - 2 * H, { left: 'done', leftAt: NOW - 3 * H, done: true }),
        joined('n1', NOW - 8 * 24 * H, { left: 'old' }),
      ],
    );
    expect(box.history.map((a) => a.id)).toEqual(['d1', 'd2', 'n1']);
    expect(historyAt(box.history[0]!)).toBe(NOW - H);
    expect(historyWhen(box.history[0]!, NOW)).toEqual({ words: 'Done {when}', when: '1 h ago' });
    expect(historyWhen(box.history[2]!, NOW)).toEqual({ words: 'Came in {when}', when: '8 days ago' });
    expect(historyWhen({ at: NOW - 2 * H, left: 'opened', leftAt: NOW - 30 * 1000 }, NOW)).toEqual({ words: 'Opened {when}', when: 'just now' });
    expect(historyWhen({ at: NOW - 30 * H, left: 'removed', leftAt: NOW - 26 * H }, NOW).words).toBe('Removed {when}');
  });

  it('code review 4: a card rings only the exact person, never the first partial match', () => {
    const rows = [{ n: 'Ravi Kiran' }, { n: 'Kiranpal Singh' }];
    expect(foundExactly(rows, (r) => r.n, 'Kiran')).toBeNull();
    expect(foundExactly([...rows, { n: 'Kiran Patel' }], (r) => r.n, 'kiran')).toEqual({ n: 'Kiran Patel' });
    expect(foundExactly([{ n: 'Kiran Patel' }], (r) => r.n, 'Kiran Patel')).toEqual({ n: 'Kiran Patel' });
    // Two people with that first name: no guess.
    expect(foundExactly([{ n: 'Kiran Patel' }, { n: 'Kiran Rao' }], (r) => r.n, 'Kiran')).toBeNull();
    expect(isExactly('Ravi Kiran', 'Kiran')).toBe(false);
    expect(isExactly('  kiran  ', 'Kiran')).toBe(true);
  });

  it('every History word has its Hinglish, and is a full sentence', () => {
    const W = INBOX_WORDS;
    for (const w of [...Object.values(HISTORY_OUTCOMES), W.old, W.historyHint, W.doneBy, W.doneAt, W.openedAt, W.removedAt, W.seen, W.seenAt, W.cameIn]) expect(HINGLISH[w], w).toBeTruthy();
    for (const w of Object.values(HISTORY_OUTCOMES)) expect(w).toMatch(/^[A-Z].*\.$/);
  });

  // R-1007 (12 Dec 2026): R-1003's "still waiting" tag became the bell's groups; a verb button says its card in full.
  it('the verb button\'s spoken name has its words and its Hinglish', () => {
    expect(INBOX_WORDS.verbLabel).toBe('{verb}: {line}');
    expect(HINGLISH[INBOX_WORDS.verbLabel]).toBeTruthy();
  });

  it('every line is a full sentence or a short label, with no jargon', () => {
    for (const w of Object.values(INBOX_WORDS)) {
      expect(w).not.toMatch(/\b(inbox|alert id|RPC|server|null|undefined)\b/i);
    }
    expect(INBOX_WORDS.allDone).toMatch(/\.$/);
    expect(INBOX_WORDS.removed).toMatch(/\.$/);
  });
});

// R-687 (F232, owner find 18 Nov 2026): a History card must open a page that shows it. Today lists only what still
// waits, so a finished online join or check-in number (both point at Today) opens where it now lives.
// G5 feel review + code review 2 (30 Nov): the page must show THAT person first. The alert has no member or enquiry
// id, but its line starts with the person's first name, so the card opens the page with that name in its search box
// (Members, Enquiries, Money) or scrolled to it (Joined in the app). Enquiries opens on All, never on a chip worked
// out from how it was handled: that goes stale (a "called back" person is due again, or joins later).
describe('where a card opens', () => {
  const at = Date.parse('2026-11-22T10:00:00+05:30');
  const card = (kind: string, line: string, extra: Record<string, unknown> = {}) => ({ kind, line, at, ...extra });
  const KIRAN = 'Kiran asked to join your gym online (Monthly, from 30 Nov). Make them a member on Today.';
  const MEENA = 'Meena typed their number at the check-in poster. Confirm it on Today.';

  it('reads the person from the line the server wrote', () => {
    expect(alertPerson(card('online_join', KIRAN))).toBe('Kiran');
    expect(alertPerson(card('online_join', 'Ravi started a free 3-day trial online, from 14 Nov to 16 Nov. Please let them in until 16 Nov.'))).toBe('Ravi');
    expect(alertPerson(card('page_question', 'Asha asked a question on your web page. Reply from Enquiries.'))).toBe('Asha');
    expect(alertPerson(card('page_question', 'Asha wants to join, from the chat on your web page. Open Enquiries to call them.'))).toBe('Asha');
    expect(alertPerson(card('page_question', 'Asha asked for a call, from the chat on your web page. Open Enquiries to call them.'))).toBe('Asha');
    expect(alertPerson(card('phone_link', MEENA))).toBe('Meena');
    expect(alertPerson(card('paid_online', 'Neha paid online for Monthly. See it on Money.'))).toBe('Neha');
    expect(alertPerson(card('paid_online', 'Neha paid online. See it on Money.'))).toBe('Neha');
    // F482 (0175): the three lines of "someone joined", and the new end of 0189; F479: both texts of the desk request, new and before 0175.
    for (const end of ['See them in Members using the app.', 'Their phone number is on your member list.', 'Their phone number is not on your member list.', 'Their phone number is not on your member list. Tap to add them.']) {
      expect(alertPerson(card('member_joined', `Vikram joined your gym in the MettleUp app. ${end}`)), end).toBe('Vikram');
    }
    expect(alertPerson(card('member_joined', 'A member joined your gym in the MettleUp app. Their phone number is on your member list.'))).toBeNull();
    for (const line of [
      'Simran asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request.',
      'Simran asked your gym to add them as a member. Their phone number is on an old record. You can update the record or close the request.',
      'Simran says they are a member, but their number is not on your list. Open "Today" to see the request.',
      'Simran says they are a member. Their number is on an old record. Open "Today" to see the request.',
    ]) expect(alertPerson(card('desk_ask', line)), line).toBe('Simran');
    // No name the server knew: nobody to search for.
    expect(alertPerson(card('phone_link', 'A member typed their number at the check-in poster. Confirm it on Today.'))).toBeNull();
    // R-1259 (0204): two names on the line: the card is about the member who has the number.
    const TWO = "Sonu typed Rahul's number at the check-in poster. Confirm it on Today.";
    expect(alertPerson(card('phone_link', TWO))).toBe('Rahul');
    expect(cardRoute(card('phone_link', TWO, { done: true }), '/')).toBe('/members/find/Rahul');
    expect(alertPerson(card('page_question', 'A visitor asked for a call, from the chat on your web page. Open Enquiries to call them.'))).toBeNull();
    // A friend's enquiry names the member who invited them, not the friend on the enquiry.
    expect(alertPerson(card('friend_referred', "Ravi's friend asked about joining your gym. Call them from Enquiries."))).toBeNull();
    // A line in other words than these: no guess.
    expect(alertPerson(card('paid_online', 'Something else happened.'))).toBeNull();
  });

  it('a finished enquiry card opens Enquiries on All with the name searched, however it was handled', () => {
    for (const doneHow of ['joined', 'not_interested', 'called', 'gone', 'reply', null]) {
      expect(cardRoute(card('online_join', KIRAN, { done: true, doneHow }), '/'), String(doneHow)).toBe('/enquiries/find/Kiran');
    }
    expect(cardRoute(card('page_question', 'Asha asked a question on your web page. Reply from Enquiries.', { done: true }), '/enquiries')).toBe('/enquiries/find/Asha');
    // No name: All, so whatever it is now, it is on the list.
    expect(cardRoute(card('friend_referred', "Ravi's friend asked about joining your gym. Call them from Enquiries.", { done: true }), '/enquiries')).toBe('/enquiries/all');
    expect(cardRoute(card('page_question', 'A visitor asked for a call, from the chat on your web page. Open Enquiries to call them.', { done: true }), '/enquiries')).toBe('/enquiries/all');
    // A friend who is already a member is news about that member: its own page.
    expect(cardRoute(card('friend_referred', 'x', { done: true }), '/members/m1')).toBe('/members/m1');
  });

  it('the enquiry opened that way is on the list whatever it is now', () => {
    const today = '2026-11-30';
    const base = { id: 'e1', gymId: 'g1', name: 'Kiran Patel', phone: '+919829011111', interest: null, followUpOn: today, status: 'open', memberId: null, createdAt: NOW, updatedAt: NOW } as Enquiry;
    const other = { ...base, id: 'e2', name: 'Amit Shah', phone: '+919829022222' } as Enquiry;
    const states: Enquiry[] = [
      { ...base, status: 'joined' },
      { ...base, status: 'lost' },
      // "Called, call again on 25 Nov": that day has passed, so it is due again (code review 2, finding 1).
      { ...base, followUpOn: '2026-11-25' },
      { ...base, followUpOn: '2026-12-05' },
      base,
    ];
    const route = cardRoute(card('online_join', KIRAN, { done: true }), '/');
    const [, page, how, name] = route.split('/');
    expect([page, how]).toEqual(['enquiries', 'find']);
    for (const e of states) {
      const shown = filterEnquiries([e, other], 'all', today).filter((x) => matchesEnquiry(x, decodeURIComponent(name!)));
      expect(shown.map((x) => x.name), `${e.status} ${e.followUpOn}`).toEqual(['Kiran Patel']);
    }
    // Deleted: nothing matches, and the page says so plainly, in the person's name.
    expect(filterEnquiries([other], 'all', today).filter((x) => matchesEnquiry(x, 'Kiran'))).toEqual([]);
    expect(enquirySearchEmpty('Kiran', true)).toMatch(/Kiran/);
    expect(enquirySearchEmpty('Kiran', true)).toMatch(/no longer in Enquiries: it was deleted/);
  });

  it('a finished check-in number opens Members with the name searched', () => {
    expect(cardRoute(card('phone_link', MEENA, { done: true }), '/')).toBe('/members/find/Meena');
    expect(cardRoute(card('phone_link', 'A member typed their number at the check-in poster. Confirm it on Today.', { done: true }), '/')).toBe('/members');
  });

  it('a payment opens Money on the day it came, with the name searched (main list or History)', () => {
    const line = 'Neha paid online for Monthly. See it on Money.';
    expect(cardRoute(card('paid_online', line, { done: true }), '/money')).toBe('/money/paid/2026-11-22/Neha');
    expect(cardRoute(card('paid_online', line), '/money')).toBe('/money/paid/2026-11-22/Neha');
    expect(cardRoute(card('paid_online', 'A member paid online. See it on Money.'), '/money')).toBe('/money/paid/2026-11-22');
    // The day is the gym's day (India), not the computer's UTC day: 1 a.m. IST is still that day.
    expect(cardRoute({ kind: 'paid_online', line, at: Date.parse('2026-11-22T01:00:00+05:30') }, '/money')).toBe('/money/paid/2026-11-22/Neha');
  });

  it('an app join opens Joined in the app at that person', () => {
    const line = 'Vikram joined your gym in the MettleUp app. See them in Members using the app.';
    expect(cardRoute(card('member_joined', line, { done: true }), '/members/app')).toBe('/members/app/find/Vikram');
    expect(cardRoute(card('member_joined', line), '/members/app')).toBe('/members/app/find/Vikram');
  });

  it('a name with marks in it is written safely into the address', () => {
    expect(cardRoute(card('paid_online', 'José paid online. See it on Money.'), '/money')).toBe(`/money/paid/2026-11-22/${encodeURIComponent('José')}`);
  });

  it('keeps the doneHow the server sends on a History card', () => {
    const box = inbox([], [{ ...q('h1', NOW - 9 * MIN), kind: 'online_join', line: KIRAN, route: '/', read: true, left: 'done', leftAt: NOW - 5 * MIN, done: true, doneHow: 'joined' }]);
    expect(box.history[0]?.doneHow).toBe('joined');
    expect(cardRoute(box.history[0]!, box.history[0]!.route)).toBe('/enquiries/find/Kiran');
  });

  it('one that still waits opens Today, where it still waits', () => {
    expect(cardRoute(card('online_join', KIRAN, { done: false }), '/')).toBe('/');
    expect(cardRoute(card('phone_link', MEENA, { done: false }), '/')).toBe('/');
    expect(cardRoute(card('phone_link', MEENA), '/')).toBe('/');
    expect(cardRoute(card('friend_referred', 'x', { done: false }), '/enquiries')).toBe('/enquiries');
  });

  it('every other card opens its own page, done or not', () => {
    expect(cardRoute(card('trainer_question', 'Asha asked a workout question.', { done: true }), '/questions')).toBe('/questions');
    expect(cardRoute(card('member_question', 'x', { done: true }), '/member-messages/question')).toBe('/member-messages/question');
    expect(cardRoute(card('report_sent', 'Asha sent the workout report you asked for.', { done: true }), '/members/m1')).toBe('/members/m1');
    expect(cardRoute(card('test_alert', 'x', { done: true }), '/')).toBe('/');
  });
});
