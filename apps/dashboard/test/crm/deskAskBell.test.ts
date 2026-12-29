/**
 * R-1097 change 1b (desk-adds-missing-member), tasks 3.3 and 3.5 (design E15, E28): the desk request in the bell,
 * "Needs you" and the demo gym. A member in the app says they are a member, but their number is not on the gym's list;
 * the server writes an enquiry with a `deskAsk` block and one urgent 'desk_ask' alert (audience 'all') with the line
 * "{name} asked your gym to add them as a member. Their phone number is not on your list. You can add them or close
 * the request." (F479, 0175; alerts sent before it say "says they are a member ... Open "Today" to see the request.").
 * Build answer D: no render tests; the pure rules are tested here, the wiring by its source text.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { alertEnquiry, alertState, HANDLED_BY, MATCH_MS, type AlertFacts, type EnquiryFact } from '../../src/crm/logic/alertHandled';
import { alertPerson, cardRoute, historyLine, HISTORY_OUTCOMES } from '../../src/crm/logic/alertInbox';
import { BELL_BAND, bellBand, bellVerb } from '../../src/crm/logic/bellGroups';
import { enquiriesFindPath } from '../../src/crm/logic/enquiries';
import { GYM_ALERT_KINDS, gymAlertsFrom, type GymAlert } from '../../src/crm/logic/gymAlerts';
import { arrivalLine, needsItems, needsLines, openDeskAskIds } from '../../src/crm/logic/needsYou';
import { requestRoute } from '../../src/crm/logic/openRequest';
import { HINGLISH } from '../../src/crm/lang/hinglish';
import { buildShowcase } from '../../src/crm/demo/showcase';
import type { DateISO } from '../../src/crm/logic/dates';

const T = Date.UTC(2026, 11, 18, 4, 30, 0); // the alert's server time
const SEEN = 1_000_000; // this browser's clock when it first had the alert
const MIN = 60_000;
const LINE = 'Simran asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request.';
const OLD_LINE = 'Simran asked your gym to add them as a member. Their phone number is on an old record. You can update the record or close the request.';
// F479: the two texts before 0175; alerts already sent keep them.
const LINE_BEFORE = 'Simran says they are a member, but their number is not on your list. Open "Today" to see the request.';
const OLD_LINE_BEFORE = 'Simran says they are a member. Their number is on an old record. Open "Today" to see the request.';

// The fixed-dates guard (TF-097): alertInbox.ts reads the real clock, so this test sets it to the alert's day.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T);
});
afterAll(() => {
  vi.useRealTimers();
});

const src = (p: string) => readFileSync(join(__dirname, '../../src/crm', p), 'utf8');

function alert(extra: Partial<GymAlert> = {}): GymAlert {
  return { id: 'a-desk', kind: 'desk_ask', line: LINE, route: '/', urgent: true, at: T, ...extra };
}

function facts(enquiries: EnquiryFact[] | null, extra: Partial<AlertFacts> = {}): AlertFacts {
  return {
    now: SEEN + 5 * MIN,
    today: '2026-12-18',
    firstSeen: () => SEEN,
    talkCount: null,
    talk: null,
    questionCount: null,
    questions: null,
    plan: null,
    links: null,
    orders: [],
    enquiries,
    seenInfo: new Set(),
    ...extra,
  };
}

const request = (over: Partial<EnquiryFact> = {}): EnquiryFact => ({
  status: 'open',
  followUpOn: '2026-12-18',
  createdAt: T,
  updatedAt: T,
  deskAsk: { at: T },
  ...over,
});

describe('3.3 the desk_ask alert kind', () => {
  it('is a kind the panel reads from owner_alerts (it is not dropped as unknown)', () => {
    expect(GYM_ALERT_KINDS).toContain('desk_ask');
    const read = gymAlertsFrom({ ok: true, alerts: [{ id: 'x1', kind: 'desk_ask', line: LINE, route: '/', urgent: true, at: T }] });
    expect(read).toEqual([{ id: 'x1', kind: 'desk_ask', line: LINE, route: '/', urgent: true, at: T }]);
  });

  it('is handled through its enquiry (not news), so it stays in the bell number until the request closes', () => {
    expect(HANDLED_BY.desk_ask).toBe('enquiry');
  });

  it('sits under Do now with the button "See request" (Hinglish twin exists)', () => {
    expect(BELL_BAND.desk_ask).toBe('now');
    expect(bellBand(alert())).toBe('now');
    expect(bellVerb(alert())).toBe('See request');
    expect(HINGLISH['See request']).toBeTruthy();
  });

  // R-1124 (F469): it opens that person's request on Today now, not only the section (openRequest.test.ts).
  it('"See request" opens that request on Today; a finished one opens Enquiries at the person', () => {
    expect(requestRoute(alert(), cardRoute({ ...alert(), done: false }, '/'))).toBe('/request/a-desk');
    const doneRoute = cardRoute({ ...alert(), done: true }, '/');
    expect(doneRoute).toBe(enquiriesFindPath('Simran'));
    expect(requestRoute(alert(), doneRoute)).toBe(doneRoute);
  });

  it('reads the person from both server lines, and History drops the order at the end', () => {
    expect(alertPerson({ kind: 'desk_ask', line: LINE })).toBe('Simran');
    expect(alertPerson({ kind: 'desk_ask', line: OLD_LINE })).toBe('Simran');
    const done = { kind: 'desk_ask' as const, needs: 'action' as const, done: true, at: T };
    expect(historyLine({ ...done, doneHow: 'joined' }, LINE)).toEqual({
      line: 'Simran asked your gym to add them as a member. Their phone number is not on your list.',
      outcome: HISTORY_OUTCOMES.joinedUnknown,
    });
    expect(historyLine({ ...done, doneHow: 'not_interested' }, OLD_LINE)).toEqual({
      line: 'Simran asked your gym to add them as a member. Their phone number is on an old record.',
      outcome: 'The desk could not find their membership.',
    });
    // An online join closed the same way still says what it always said.
    expect(historyLine({ ...done, kind: 'online_join', doneHow: 'not_interested' }, 'Kiran asked to join your gym online.').outcome).toBe(
      HISTORY_OUTCOMES.notInterested,
    );
    expect(HINGLISH[HISTORY_OUTCOMES.deskNotMember]).toBeTruthy();
  });
});

describe('F479 the words of the alert', () => {
  it('still works: an alert sent before the new words keeps its person, and History drops its old order', () => {
    const done = { kind: 'desk_ask' as const, needs: 'action' as const, done: true, at: T };
    for (const before of [LINE_BEFORE, OLD_LINE_BEFORE]) {
      expect(alertPerson({ kind: 'desk_ask', line: before })).toBe('Simran');
      expect(cardRoute({ ...alert({ line: before }), done: true }, '/')).toBe(enquiriesFindPath('Simran'));
    }
    expect(historyLine({ ...done, doneHow: 'joined' }, LINE_BEFORE).line).toBe('Simran says they are a member, but their number is not on your list.');
    expect(historyLine({ ...done, doneHow: 'not_interested' }, OLD_LINE_BEFORE).line).toBe('Simran says they are a member. Their number is on an old record.');
  });

  it('a name in two words is read whole; no name is nobody', () => {
    expect(alertPerson({ kind: 'desk_ask', line: LINE.replace('Simran', 'Sita Devi') })).toBe('Sita Devi');
    expect(alertPerson({ kind: 'desk_ask', line: LINE.replace('Simran', 'A member') })).toBeNull();
  });

  it('no new line sends the desk to "Today"', () => {
    for (const w of [LINE, OLD_LINE, arrivalLine([{ kind: 'desk-ask', id: 'ask-1' }])]) expect(w).not.toMatch(/\bToday\b/);
  });
});

describe('3.3 a desk_ask alert is matched to its request by deskAsk.at, and done only when the request closes', () => {
  it('open request: waiting; added (joined) or closed (lost): done', () => {
    expect(alertState(alert(), facts([request()]))).toBe('waiting');
    expect(alertState(alert(), facts([request({ status: 'joined' })]))).toBe('done');
    expect(alertState(alert(), facts([request({ status: 'lost' })]))).toBe('done');
  });

  it('a later follow-up day does not close it (only closing the request does)', () => {
    expect(alertState(alert(), facts([request({ followUpOn: '2026-12-25' })]))).toBe('waiting');
  });

  it('never matched by time to an enquiry that was only made or changed then (review A1)', () => {
    const other: EnquiryFact = { status: 'joined', followUpOn: null, createdAt: T, updatedAt: T };
    const mine = request({ createdAt: T - 60 * MIN, updatedAt: T - 60 * MIN, deskAsk: { at: T + MATCH_MS / 2 } });
    expect(alertEnquiry(alert(), [other, mine])).toBe(mine);
    expect(alertState(alert(), facts([other, mine]))).toBe('waiting');
  });

  it('a re-asked request (a second tap within 24 hours: deskAsk.at moved on, no new alert) keeps its alert open until it closes', () => {
    const reasked = request({ createdAt: T, updatedAt: T + 3 * 60 * MIN, deskAsk: { at: T + 3 * 60 * MIN } });
    expect(alertEnquiry(alert(), [reasked])).toBe(reasked);
    expect(alertState(alert(), facts([reasked], { now: SEEN + 4 * 60 * MIN }))).toBe('waiting');
    expect(alertState(alert(), facts([{ ...reasked, status: 'lost' }], { now: SEEN + 4 * 60 * MIN }))).toBe('done');
  });

  it('when the same person also sent "Become a member", the join request wins (build answer B): the desk alert is done', () => {
    expect(alertState(alert(), facts([request({ selfJoin: { at: T + MIN } })]))).toBe('done');
  });

  it('review fix, one rule with the card and "Needs you": only an object block is a join request (a damaged object too)', () => {
    expect(alertState(alert(), facts([request({ selfJoin: {} })]))).toBe('done');
    // Truthy but not an object: not a join request, so the desk alert keeps waiting like the card and the count.
    expect(alertState(alert(), facts([request({ selfJoin: 'x' as never })]))).toBe('waiting');
    expect(alertState(alert(), facts([request({ selfJoin: [] as never })]))).toBe('waiting');
  });

  it('a request gone from the records counts as done only after the usual wait; unknown records keep it waiting', () => {
    expect(alertState(alert(), facts(null))).toBe('waiting');
    expect(alertState(alert(), facts([], { now: SEEN + 5 * MIN }))).toBe('waiting');
    expect(alertState(alert(), facts([], { now: SEEN + 11 * MIN }))).toBe('done');
  });

  it('other kinds still match the old way', () => {
    const e: EnquiryFact = { status: 'open', followUpOn: null, createdAt: T, updatedAt: T };
    expect(alertEnquiry({ at: T }, [e])).toBe(e);
    expect(alertEnquiry({ at: T, kind: 'online_join' }, [e])).toBe(e);
    expect(alertEnquiry({ at: T, kind: 'desk_ask' }, [e])).toBeNull();
  });
});

describe('3.3 "Needs you" counts open desk requests', () => {
  const rows = [
    { id: 'ask-1', status: 'open', deskAsk: { at: T, appMember: 'm1', name: 'Simran', oldRecord: null } },
    { id: 'ask-2', status: 'open', deskAsk: { at: T + 1, appMember: null, name: null, oldRecord: null } },
    { id: 'ask-3', status: 'lost', deskAsk: { at: T, appMember: 'm3', name: 'Kiran', oldRecord: null } },
    { id: 'ask-4', status: 'open', deskAsk: { at: T, appMember: 'm4', name: 'Ravi', oldRecord: null }, selfJoin: { at: T } },
    { id: 'enq-5', status: 'open' },
    { id: 'ask-6', status: 'open', deskAsk: { at: 'soon' } },
    { id: 'ask-7', status: 'open', deskAsk: null },
  ];

  it('only open ones with a readable block; one with a join request is left out (it shows under Joined online)', () => {
    expect(openDeskAskIds(rows)).toEqual(['ask-1', 'ask-2']);
    expect(openDeskAskIds(null)).toEqual([]);
    expect(openDeskAskIds(undefined)).toEqual([]);
  });

  it('a line that opens Today at the section, singular and plural', () => {
    const one = needsLines(needsItems({ planRequests: [], phoneLinks: [], shopOrders: [], deskAsks: ['ask-1'] }));
    expect(one).toMatchObject([{ kind: 'desk-ask', count: 1, text: '1 member not on your list asked to be added', to: '#needs-desk-asks', one: 'ask-1' }]);
    const two = needsLines(needsItems({ planRequests: [], phoneLinks: ['l1'], shopOrders: [], deskAsks: ['ask-1', 'ask-2'] }));
    expect(two.map((l) => l.kind)).toEqual(['phone-link', 'desk-ask']);
    expect(two[1].text).toBe('2 members not on your list asked to be added');
    expect(needsLines(needsItems({ planRequests: [], phoneLinks: [], shopOrders: [] }))).toEqual([]);
  });

  it('a new request rings with its own words', () => {
    expect(arrivalLine([{ kind: 'desk-ask', id: 'ask-1' }])).toBe(
      'Someone asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request.',
    );
  });

  it('NeedsYou feeds the open requests from the gym records into the count', () => {
    const ui = readFileSync(join(__dirname, '../../src/crm/ui/NeedsYou.tsx'), 'utf8');
    expect(ui).toMatch(/openDeskAskIds\(snapshot\.enquiries\)/);
    expect(ui).toMatch(/\bdeskAsks,\r?\n\s*shopOrders: shopIds/);
  });

  it('the line points at the Today section id', () => {
    expect(src('logic/needsYou.ts')).toMatch(/'#needs-desk-asks'/);
  });
});

describe('3.5 the demo gym has one waiting desk request', () => {
  const TODAY = '2026-11-14' as DateISO;
  const show = buildShowcase(TODAY);
  const enquiries = show.snapshot.enquiries ?? [];

  it('exactly one open request "Needs you" counts, made today, with no join request', () => {
    const ids = openDeskAskIds(enquiries);
    expect(ids).toHaveLength(1);
    const row = enquiries.find((e) => e.id === ids[0])!;
    expect(row.status).toBe('open');
    expect(row.selfJoin ?? null).toBeNull();
    expect(row.followUpOn).toBe(TODAY);
    expect(row.deskAsk?.at).toBe(row.createdAt);
    expect(row.deskAsk?.oldRecord).toBeNull();
    expect(row.name).toBe('Simran Kachhawa');
  });

  it('her number is on nobody else, member or enquiry (so she is truly not on the list)', () => {
    const row = enquiries.find((e) => e.deskAsk)!;
    expect(show.snapshot.members.some((m) => m.phone === row.phone)).toBe(false);
    expect(enquiries.filter((e) => e.phone === row.phone)).toHaveLength(1);
  });

  it('is built the same every time (fixed id, number and time)', () => {
    const again = (buildShowcase(TODAY).snapshot.enquiries ?? []).find((e) => e.deskAsk);
    expect(again).toEqual(enquiries.find((e) => e.deskAsk));
  });
});
