/**
 * R-604 (owner, 16 Nov 2026, "yes alerts fix"): the bell as this person's to-do list, from the server's truth (0098
 * owner_alert_list). An action item stays until it is done in its page; news until it is opened; the X takes a card off
 * this person's list and never makes it done; Undo puts it back; nothing moves while the panel is open except a card
 * removed with the X; Today keeps an action item that was removed but is not done.
 */
import { describe, expect, it } from 'vitest';

import {
  INBOX_WORDS,
  alertInboxFrom,
  historyRoute,
  historyTag,
  historyWhileOpen,
  markOpened,
  markRead,
  markRemoved,
  shownWhileOpen,
  todayFromInbox,
  undoRemoved,
  unreadIds,
  type AlertInbox,
} from '../../src/crm/logic/alertInbox';
import { enquiryFilterFrom, filterEnquiries } from '../../src/crm/logic/enquiries';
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
});

describe('the words', () => {
  it('History tags read as plain words', () => {
    expect(historyTag({ left: 'done', done: true, needs: 'action' })).toBe('Done');
    expect(historyTag({ left: 'opened', done: true, needs: 'info' })).toBe('Opened');
    expect(historyTag({ left: 'old', done: true, needs: 'info' })).toBe('Older than 7 days');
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
describe('where a History card opens', () => {
  it('a finished online join opens Enquiries, a finished check-in number opens Members', () => {
    expect(historyRoute({ kind: 'online_join', done: true, doneHow: 'joined' }, '/')).toMatch(/^\/enquiries/);
    expect(historyRoute({ kind: 'phone_link', done: true }, '/')).toBe('/members');
  });

  // G5 code review 30 Nov: Enquiries opens on "Follow up today", and a finished request is not there. A finished
  // enquiry card opens Enquiries on the chip that holds the person (the server's doneHow, 0098), or on All.
  it('a finished enquiry card opens Enquiries on the chip that holds it', () => {
    expect(historyRoute({ kind: 'online_join', done: true, doneHow: 'joined' }, '/')).toBe('/enquiries/joined');
    expect(historyRoute({ kind: 'online_join', done: true, doneHow: 'not_interested' }, '/')).toBe('/enquiries/lost');
    expect(historyRoute({ kind: 'online_join', done: true, doneHow: 'called' }, '/')).toBe('/enquiries/later');
    expect(historyRoute({ kind: 'online_join', done: true, doneHow: 'gone' }, '/')).toBe('/enquiries/all');
    expect(historyRoute({ kind: 'online_join', done: true }, '/')).toBe('/enquiries/all');
    // The same for a friend's enquiry and a web page question (both point at Enquiries).
    expect(historyRoute({ kind: 'friend_referred', done: true, doneHow: 'joined' }, '/enquiries')).toBe('/enquiries/joined');
    expect(historyRoute({ kind: 'page_question', done: true, doneHow: 'not_interested' }, '/enquiries')).toBe('/enquiries/lost');
    expect(historyRoute({ kind: 'page_question', done: true, doneHow: 'chat_done' }, '/enquiries')).toBe('/enquiries/all');
    // A friend who is already a member is news about that member: its own page.
    expect(historyRoute({ kind: 'friend_referred', done: true }, '/members/m1')).toBe('/members/m1');
    // Not done yet: it still waits where it pointed (Today, or Follow up today).
    expect(historyRoute({ kind: 'friend_referred', done: false }, '/enquiries')).toBe('/enquiries');
  });

  it('the chip it opens shows that person', () => {
    const today = '2026-11-16';
    const base: Enquiry = {
      id: 'e1', gymId: 'g1', name: 'Kiran Patel', phone: '+919829011111', interest: null, followUpOn: today, status: 'open', memberId: null, createdAt: NOW, updatedAt: NOW,
    } as Enquiry;
    const cases: [string, Enquiry][] = [
      ['joined', { ...base, status: 'joined' }],
      ['not_interested', { ...base, status: 'lost' }],
      ['called', { ...base, followUpOn: '2026-11-20' }],
      ['gone', base],
    ];
    for (const [how, e] of cases) {
      const route = historyRoute({ kind: 'online_join', done: true, doneHow: how }, '/');
      const chip = enquiryFilterFrom(route.split('/')[2]);
      expect(chip, route).toBeDefined();
      expect(filterEnquiries([e], chip!, today).map((x) => x.name), route).toEqual(['Kiran Patel']);
    }
    // The page's own start, "Follow up today", would hide a joined one: the reason for the chip.
    expect(filterEnquiries([{ ...base, status: 'joined' }], 'due', today)).toEqual([]);
  });

  it('keeps the doneHow the server sends on a History card', () => {
    const box = inbox([], [{ ...q('h1', NOW - 9 * MIN), kind: 'online_join', route: '/', read: true, left: 'done', leftAt: NOW - 5 * MIN, done: true, doneHow: 'joined' }]);
    expect(box.history[0]?.doneHow).toBe('joined');
    expect(historyRoute(box.history[0]!, box.history[0]!.route)).toBe('/enquiries/joined');
  });

  it('one that still waits opens Today, where it still waits', () => {
    expect(historyRoute({ kind: 'online_join', done: false }, '/')).toBe('/');
    expect(historyRoute({ kind: 'phone_link', done: false }, '/')).toBe('/');
    expect(historyRoute({ kind: 'phone_link' }, '/')).toBe('/');
  });

  it('every other card opens its own page, done or not', () => {
    expect(historyRoute({ kind: 'trainer_question', done: true }, '/questions')).toBe('/questions');
    expect(historyRoute({ kind: 'paid_online', done: true }, '/money')).toBe('/money');
    expect(historyRoute({ kind: 'member_question', done: true }, '/member-messages/question')).toBe('/member-messages/question');
    expect(historyRoute({ kind: 'test_alert', done: true }, '/')).toBe('/');
  });
});
