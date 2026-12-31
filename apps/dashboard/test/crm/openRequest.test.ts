/**
 * R-1124 (F469, owner, 22 Dec 2026): "clicking on see request does not open their own card to start actioning. It just
 * goes to the today page". The rules that find one request behind an alert and say what opening it may do
 * (logic/openRequest.ts), the family rule over every verb of the bell, the "Needs you" line, and the wiring by its
 * source text. The taps themselves: e2e/r1124-see-request.spec.mjs.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HINGLISH } from '../../src/crm/lang/hinglish';
import { cardRoute, type InboxAlert } from '../../src/crm/logic/alertInbox';
import { BELL_VERB } from '../../src/crm/logic/bellGroups';
import type { GymAlertKind } from '../../src/crm/logic/gymAlerts';
import { arrivalLine, joinsToReviewIds, needsItems, needsLines } from '../../src/crm/logic/needsYou';
import { quietJoins } from '../../src/crm/logic/todayCalm';
import { deskOpenStep, donePage, findRequest, findRow, finishedLine, joinOpenStep, REQUEST_KINDS, REQUEST_WORDS, requestIdOf, requestRoute, type RequestFacts } from '../../src/crm/logic/openRequest';
import { deskPay, type JoinPay } from '../../src/crm/pay/payApi';
import type { DateISO, Enquiry } from '../../src/crm/types';
import { formIsOpen, pinPromptIsOpen } from '../../src/crm/ui/openRequest';

const T = Date.UTC(2026, 9, 17, 4, 30, 0);
const MIN = 60_000;
const HOUR = 60 * MIN;
const TODAY = '2026-10-17' as DateISO;

// The clock stands at the test's own day (TF-097: a fixed date never meets the real clock).
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T);
});
afterEach(() => {
  vi.useRealTimers();
});

const src = (p: string) => readFileSync(join(__dirname, '../../src/crm', p), 'utf8');

function alert(kind: GymAlertKind, at: number, line: string, extra: Partial<InboxAlert> = {}): InboxAlert {
  return { id: `a-${at}`, kind, line, route: '/', urgent: true, at, needs: 'action', read: false, ...extra } as InboxAlert;
}
const joinLine = (first: string) => `${first} asked to join your gym online (Monthly, from 20 Oct). Make them a member on Today.`;
const askLine = (first: string) => `${first} asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request.`;
// F479: the text before 0175, on alerts already sent.
const askLineBefore = (first: string) => `${first} says they are a member, but their number is not on your list. Open "Today" to see the request.`;

function person(id: string, name: string, createdAt: number, o: Record<string, unknown> = {}): Enquiry {
  return { id, gymId: 'g', name, phone: '+919000000000', interest: '', followUpOn: TODAY, status: 'open', memberId: null, source: null, createdAt, updatedAt: createdAt, ...o } as unknown as Enquiry;
}
const block = (at: number, o: Record<string, unknown> = {}) => ({
  v: 1, name: 'x', gender: 'female', planId: 'p', planName: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000,
  joiningFeeP: 0, totalP: 150000, startsOn: '2026-10-20', pay: 'desk', paid: false, phoneChecked: true, lang: 'en',
  consents: { adultAt: at, healthAt: at, wording: '' }, at, ...o,
});
const joiner = (id: string, name: string, first: number, last = first, o: Record<string, unknown> = {}) => person(id, name, first, { selfJoin: block(last), ...o });
const asker = (id: string, name: string, first: number, last = first, o: Record<string, unknown> = {}) =>
  person(id, name, first, { deskAsk: { at: last, appMember: `app-${id}`, name, oldRecord: null }, ...o });
const facts = (alerts: InboxAlert[], enquiries: Enquiry[], o: Partial<RequestFacts> = {}): RequestFacts => ({ alerts, enquiries, links: null, plans: null, ...o });

describe('every verb of the bell that opens Today opens its own request', () => {
  // The server's page for each kind with a verb (supabase migrations; the kinds whose alert opens "/").
  const OPENS_TODAY: GymAlertKind[] = ['online_join', 'desk_ask', 'phone_link', 'plan_request'];

  it('the four kinds whose page is Today are the four request kinds, and each has a verb', () => {
    expect([...REQUEST_KINDS].sort()).toEqual([...OPENS_TODAY].sort());
    for (const k of REQUEST_KINDS) expect(BELL_VERB[k]).toBeTruthy();
  });

  it('their waiting card goes to the request; every other verb, news and a finished card keep their page', () => {
    for (const kind of Object.keys(BELL_VERB) as GymAlertKind[]) {
      const own = requestRoute({ id: 'a1', kind }, '/');
      expect(own, kind).toBe(OPENS_TODAY.includes(kind) ? '/request/a1' : '/');
      expect(requestRoute({ id: 'a1', kind }, '/shop'), kind).toBe('/shop');
    }
    const done = alert('online_join', T, joinLine('Neha'), { done: true });
    expect(requestRoute(done, cardRoute(done, '/'))).toMatch(/^\/enquiries/);
  });

  it('reads the id back from the address, and refuses a bad one', () => {
    const id = '0b8c1c1e-5790-4222-8333-000000001124';
    expect(requestIdOf(`/request/${id}`)).toBe(id);
    for (const bad of ['/', '/request/', '/request/a/b', '/request/<x>', '/requests/a']) expect(requestIdOf(bad)).toBeNull();
  });

  it('the bell, the older list, "Latest from your members" and the pop-up all use it', () => {
    expect(src('ui/WhatsNew.tsx')).toMatch(/openCardPage\(requestRoute\(a, route\)\)/);
    expect(src('ui/WhatsNew.tsx')).toMatch(/onGo\(requestRoute\(a, cardRoute\(a, shown\.route\)\)\)/);
    expect(src('ui/NeedsYou.tsx')).toMatch(/openPanelRoute\(oneRoute\(a, shown\.route\)\)/);
    expect(src('ui/NeedsYou.tsx')).toMatch(/fresh\.length === 1 \? oneRoute\(fresh\[0\], n\.route\) : n\.route/);
    // F482: a person who joined opens in Members using the app, at them; every other kind as before.
    expect(src('ui/NeedsYou.tsx')).toMatch(/a\.kind === 'member_joined' \? cardRoute\(a, route\) : requestRoute\(a, route\)/);
    for (const f of ['JoinedOnlineCard', 'DeskAskCard', 'PhoneLinksCard', 'PlanRequestsCard']) {
      expect(src(`ui/${f}.tsx`), f).toMatch(/data-request-row=\{[a-z.]+\} tabIndex=\{-1\}/);
    }
  });
});

describe('findRequest: the person behind the alert', () => {
  it('several join requests wait: the tapped one', () => {
    const neha = alert('online_join', T, joinLine('Neha'));
    const ravi = alert('online_join', T + HOUR, joinLine('Ravi'));
    const list = [joiner('e-ravi', 'Ravi Kumar', T + HOUR), joiner('e-neha', 'Neha Singh', T)];
    expect(findRequest(neha.id, facts([neha, ravi], list))).toEqual({ state: 'open', rowId: 'e-neha', join: true });
    expect(findRequest(ravi.id, facts([neha, ravi], list))).toEqual({ state: 'open', rowId: 'e-ravi', join: true });
  });

  it('two sent in the same moment and nothing tells them apart: never a guess, the section', () => {
    const a = alert('online_join', T, joinLine('Neha'));
    expect(findRequest(a.id, facts([a], [joiner('e1', 'Neha Singh', T), joiner('e2', 'Neha Rao', T)]))).toEqual({ state: 'list', anchor: 'needs-online-joins' });
  });

  it('two people within 2 seconds, and the first sends again: never the other person (code review B1)', () => {
    const neha = alert('online_join', T, joinLine('Neha'));
    const list = [joiner('e-neha', 'Neha Singh', T, T + HOUR), joiner('e-ravi', 'Ravi Kumar', T + 1_000)];
    expect(findRequest(neha.id, facts([neha], list))).toEqual({ state: 'open', rowId: 'e-neha', join: true });
    // Her enquiry is gone: his is still not hers.
    expect(findRequest(neha.id, facts([neha], [list[1]!]))).toEqual({ state: 'list', anchor: 'needs-online-joins' });
  });

  it('the server says it is gone: another person with the same first name is not opened (code review B2)', () => {
    const gone = alert('online_join', T + HOUR, joinLine('Neha'), { done: true, doneHow: 'gone' });
    expect(findRequest(gone.id, facts([gone], [joiner('e-rao', 'Neha Rao', T, T + 3 * HOUR)]))).toMatchObject({ state: 'done', how: 'gone' });
  });

  it('two check-in numbers typed in the same moment: the section, not a guess', () => {
    const num = alert('phone_link', T, 'Meena typed their number at the check-in poster. Confirm it on Today.');
    const links = [{ id: 'l1', status: 'pending', createdAt: T }, { id: 'l2', status: 'pending', createdAt: T }];
    expect(findRequest(num.id, facts([num], [], { links }))).toEqual({ state: 'list', anchor: 'needs-phone-links' });
  });

  it('an enquiry only changed at that time is not the one', () => {
    const a = alert('online_join', T, joinLine('Neha'));
    const other = joiner('e1', 'Ravi Kumar', T - HOUR, T - HOUR, { updatedAt: T });
    expect(findRequest(a.id, facts([a], [other]))).toEqual({ state: 'list', anchor: 'needs-online-joins' });
  });

  it('sent again: the older alert still opens the same person (critic finding 4)', () => {
    const old = alert('online_join', T + HOUR, joinLine('Neha'));
    const list = [joiner('e-neha', 'Neha Singh', T, T + 3 * HOUR), joiner('e-ravi', 'Ravi Kumar', T, T + 4 * HOUR)];
    expect(findRequest(old.id, facts([old], list))).toEqual({ state: 'open', rowId: 'e-neha', join: true });
  });

  it('two people asked the desk twice: each alert opens its own person (critic finding 2)', () => {
    const rahul = alert('desk_ask', T, askLine('Rahul'));
    const mohan = alert('desk_ask', T + HOUR, askLine('Mohan'));
    const list = [asker('q-rahul', 'Rahul Jain', T, T + 24 * HOUR), asker('q-mohan', 'Mohan Das', T + HOUR, T + 25 * HOUR)];
    expect(findRequest(rahul.id, facts([rahul, mohan], list))).toEqual({ state: 'open', rowId: 'q-rahul', join: false, desk: true });
    expect(findRequest(mohan.id, facts([rahul, mohan], list))).toEqual({ state: 'open', rowId: 'q-mohan', join: false, desk: true });
    // Someone else's name between the two sends is never them.
    const sita = alert('desk_ask', T + 2 * HOUR, askLine('Sita'));
    expect(findRequest(sita.id, facts([sita], list))).toEqual({ state: 'list', anchor: 'needs-desk-asks' });
  });

  it('F479: an alert with the text before the new words still opens its own person', () => {
    const mohan = alert('desk_ask', T, askLineBefore('Mohan'));
    const list = [asker('q-rahul', 'Rahul Jain', T), asker('q-mohan', 'Mohan Das', T)];
    expect(findRequest(mohan.id, facts([mohan], list))).toEqual({ state: 'open', rowId: 'q-mohan', join: false, desk: true });
  });

  it('a desk request from someone who also sent "Become a member" opens the join request', () => {
    const a = alert('desk_ask', T, askLine('Neha'));
    const e = joiner('e1', 'Neha Singh', T - HOUR, T + HOUR, { deskAsk: { at: T, appMember: 'x', name: 'Neha Singh', oldRecord: null } });
    expect(findRequest(a.id, facts([a], [e]))).toEqual({ state: 'open', rowId: 'e1', join: true });
  });

  it('finished: made a member, or declined; and by whom when the server says it', () => {
    const a = alert('online_join', T, joinLine('Neha'));
    expect(findRequest(a.id, facts([a], [joiner('e1', 'Neha Singh', T, T, { status: 'joined' })]))).toMatchObject({ state: 'done', how: 'joined', by: null });
    expect(findRequest(a.id, facts([a], [joiner('e1', 'Neha Singh', T, T, { status: 'lost' })]))).toMatchObject({ state: 'done', how: 'not_interested' });
    const told = { ...a, done: true, left: 'done', doneHow: 'gone', doneBy: 'Sunita' } as InboxAlert;
    expect(findRequest(told.id, facts([told], []))).toMatchObject({ state: 'done', how: 'gone', by: 'Sunita' });
  });

  it('a row that still waits wins over an alert marked done ("called later"); one removed with the X is not done', () => {
    const later = alert('online_join', T, joinLine('Neha'), { done: true, doneHow: 'called' } as Partial<InboxAlert>);
    expect(findRequest(later.id, facts([later], [joiner('e1', 'Neha Singh', T)]))).toEqual({ state: 'open', rowId: 'e1', join: true });
    const removed = alert('online_join', T, joinLine('Neha'), { left: 'removed', done: false } as Partial<InboxAlert>);
    expect(findRequest(removed.id, facts([removed], []))).toEqual({ state: 'none' });
  });

  it('a check-in number and a plan request: their own row; answered ones are finished', () => {
    const num = alert('phone_link', T, 'Meena typed their number at the check-in poster. Confirm it on Today.');
    const plan = alert('plan_request', T + MIN, 'Asha asked to pause their plan.');
    const rows = (status: string) => [{ id: 'far', status: 'pending', createdAt: T - HOUR }, { id: 'l1', status, createdAt: T + 400 }];
    expect(findRequest(num.id, facts([num], [], { links: rows('pending') }))).toEqual({ state: 'open', rowId: 'l1', join: false });
    expect(findRequest(num.id, facts([num], [], { links: rows('approved') }))).toMatchObject({ state: 'done' });
    expect(findRequest(plan.id, facts([plan], [], { plans: [{ id: 'p1', status: 'pending', createdAt: T + MIN }] }))).toEqual({ state: 'open', rowId: 'p1', join: false });
    expect(findRequest(plan.id, facts([plan], [], { plans: null }))).toEqual({ state: 'none' });
  });

  it('an unknown alert, and an alert whose page is Today itself', () => {
    expect(findRequest('nope', facts([], []))).toEqual({ state: 'none' });
    const news = alert('report_sent', T, 'Your report was sent.');
    expect(findRequest(news.id, facts([news], []))).toEqual({ state: 'today' });
  });
});

// F478 (join-answer-fixes D5): a line of "Needs you" names its one row itself; no alert and no time to match.
describe('findRow: the one request a line of "Needs you" names', () => {
  const rows = (status: string) => [{ id: 'r1', status, createdAt: T }, { id: 'r2', status: 'pending', createdAt: T }];

  it('it waits: its own row; a join says so, a desk request says so', () => {
    const list = [joiner('e-neha', 'Neha Singh', T), asker('q-mohan', 'Mohan Das', T)];
    expect(findRow({ kind: 'online-join', id: 'e-neha' }, facts([], list))).toEqual({ state: 'open', rowId: 'e-neha', join: true });
    expect(findRow({ kind: 'desk-ask', id: 'q-mohan' }, facts([], list))).toEqual({ state: 'open', rowId: 'q-mohan', join: false, desk: true });
    expect(findRow({ kind: 'phone-link', id: 'r1' }, facts([], [], { links: rows('pending') }))).toEqual({ state: 'open', rowId: 'r1', join: false });
    expect(findRow({ kind: 'plan-request', id: 'r1' }, facts([], [], { plans: rows('pending') }))).toEqual({ state: 'open', rowId: 'r1', join: false });
  });

  it('finished on another device, gone or not read: not found, and never another person who waits', () => {
    const done = [asker('q-mohan', 'Mohan Das', T, T, { status: 'joined' }), asker('q-sita', 'Sita Rao', T)];
    expect(findRow({ kind: 'desk-ask', id: 'q-mohan' }, facts([], done))).toEqual({ state: 'none' });
    expect(findRow({ kind: 'online-join', id: 'e1' }, facts([], [joiner('e1', 'Neha Singh', T, T, { status: 'lost' })]))).toEqual({ state: 'none' });
    expect(findRow({ kind: 'desk-ask', id: 'gone' }, facts([], done))).toEqual({ state: 'none' });
    expect(findRow({ kind: 'phone-link', id: 'r1' }, facts([], [], { links: rows('approved') }))).toEqual({ state: 'none' });
    expect(findRow({ kind: 'plan-request', id: 'r1' }, facts([], [], { plans: null }))).toEqual({ state: 'none' });
    expect(findRow({ kind: 'shop-order', id: 'o1' }, facts([], []))).toEqual({ state: 'none' });
  });

  it('a desk request that became a "Become a member" request in between opens the join row', () => {
    const e = joiner('e1', 'Neha Singh', T, T, { deskAsk: { at: T, appMember: 'x', name: 'Neha Singh', oldRecord: null } });
    expect(findRow({ kind: 'desk-ask', id: 'e1' }, facts([], [e]))).toEqual({ state: 'open', rowId: 'e1', join: true });
  });
});

describe('deskOpenStep: the Add member form opens by itself only for a clean request', () => {
  it('clean: the form; an old record, a same name or no internet: only the row', () => {
    const clean = { showAdd: true, sameName: false, offline: false };
    expect(deskOpenStep(clean)).toBe('add');
    expect(deskOpenStep({ ...clean, showAdd: false })).toBe('row');
    expect(deskOpenStep({ ...clean, sameName: true })).toBe('row');
    expect(deskOpenStep({ ...clean, offline: true })).toBe('row');
  });
});

// The taps themselves run in a browser (e2e/join-answer-bell.spec.mjs); here the wiring, by its source text.
describe('F478 wiring: a line opens its one request', () => {
  it('the line asks for its one row; a page kind opens its page; F658: a request kind opens under its line', () => {
    const ui = src('ui/TodayNeeds.tsx');
    expect(ui).toContain('if (!isSlot(l.kind)) return navigate(l.to);');
    expect(ui).toContain('if (opening && l.one) askRow(l.kind, l.one);');
  });

  it('"Try again" asks for the same row again, and a desk row opens under the conditions of a join', () => {
    const ui = src('ui/RequestLander.tsx');
    expect(ui).toMatch(/asked\.row \? askRow\(asked\.row\.kind, asked\.row\.id\) : askRequest\(asked\.id\)/);
    expect(ui).toMatch(/if \(rowId && !waited && !quiet && sureRef\.current\) \{\s*if \(join\) live\.current\.onJoin\([^\n]+\n\s*else if \(desk\) live\.current\.onDesk\(/);
    expect(src('ui/screens/Today.tsx')).toMatch(/onDesk=\{setDeskToOpen\}/);
    expect(src('ui/screens/Today.tsx')).toContain('desk: deskToOpen');
    expect(src('ui/TodayNeeds.tsx')).toContain('<DeskAskCard open={asked.desk} />');
  });

  it('the desk card opens its form by the row\'s own view, never over a form, and saves nothing', () => {
    const ui = src('ui/DeskAskCard.tsx');
    const from = ui.indexOf('// F478: the request a tap');
    const effect = ui.slice(from, ui.indexOf('}, [open]);', from));
    expect(effect).toMatch(/formIsOpen\(\)/);
    expect(effect).toMatch(/deskOpenStep\(\{ showAdd: v\.showAdd, sameName: v\.sameName\.length > 0, offline \}\) === 'add'/);
    expect(effect).not.toMatch(/updateEnquiry|updateMember|changeNumberOnRecord|closeAsNotMember/);
  });
});

describe('R-1189 (D6): how long a tap waits for fresh records', () => {
  it('8 seconds for a request to join or a desk request; 3 for a check-in number, a pause or a renewal', () => {
    const ui = src('ui/RequestLander.tsx');
    expect(ui).toContain('const FRESH_MS = 3_000;');
    expect(ui).toContain('const JOIN_MS = 8_000;');
    expect(ui).toContain('window.setTimeout(() => setEarly(asked), FRESH_MS)');
    expect(ui).toMatch(/\{ ask: asked, sure: false \}\)\), JOIN_MS\)/);
    expect(ui).toMatch(/const mayLand = offline \|\| \(settled !== null && settled\.ask === asked\) \|\| \(early !== null && early === asked && inLists\.current\);/);
  });
});

describe('donePage: the button of a finished request names the page its words name', () => {
  it('every way out of the card ends the ask at the tap, so a quick Back never shows the old card', () => {
    const card = src('ui/RequestLander.tsx');
    expect(card).toMatch(/navigate\(to\);\s+endRequest\(asked\);/);
    expect(card.match(/data-testid="request-card-go" onClick=\{\(\) => leave\(/g)).toHaveLength(3); // F478: also a row that another device answered
  });


  it('a person made a member opens in Members, at them; the rest as the bell opens a finished card', () => {
    expect(donePage(alert('online_join', T, joinLine('Neha')), 'joined')).toBe('/members/find/Neha');
    expect(donePage(alert('desk_ask', T, askLine('Ravi')), 'joined')).toBe('/members/find/Ravi');
    for (const how of ['not_interested', 'removed', null]) {
      expect(donePage(alert('online_join', T, joinLine('Neha')), how), String(how)).toBe('/enquiries/find/Neha');
    }
    expect(donePage(alert('phone_link', T, 'Meena typed their number at the check-in poster. Confirm it on Today.'), 'decided')).toMatch(/^\/members/);
    expect(donePage(alert('plan_request', T, 'Asha asked to pause their plan.'), 'decided')).toBe('/members');
  });
});

describe('joinOpenStep: a form opens by itself only when that is safe', () => {
  const base = { enquiryId: 'e1', trial: null, paid: false, pay: 'on' as const, pays: [] as JoinPay[], offline: false };
  const pay = (o: Partial<JoinPay>) => ({ id: 'pr_1', ref: 'e1', kind: 'join', status: 'open', failed: false, said: false, amountP: 150000, paidP: 0, testMode: false, provider: 'razorpay', recorded: false, createdAt: '2026-10-17T04:00:00.000Z', ...o }) as unknown as JoinPay;

  it('pays at the desk, or the gym takes no online payments: Make member', () => {
    expect(joinOpenStep(base)).toBe('make');
    expect(joinOpenStep({ ...base, pay: 'off', pays: null })).toBe('make');
  });

  it('paid online: Approve', () => {
    expect(joinOpenStep({ ...base, pays: [pay({ status: 'paid', paidP: 150000 })] })).toBe('approve');
  });

  it('an online payment still open: only the row (Make member closes that payment)', () => {
    expect(joinOpenStep({ ...base, pays: [pay({})] })).toBe('row');
  });

  it('R-1360: the payment company was silent about a closed payment: only the row', () => {
    expect(joinOpenStep({ ...base, pays: [pay({ status: 'cancelled', unsure: true })] })).toBe('row');
    expect(joinOpenStep({ ...base, pays: [pay({ status: 'cancelled' })] })).toBe('make');
  });

  it('the pay state not known, the payments not read, or no internet: only the row, never "not paid yet" (critic finding 1)', () => {
    expect(joinOpenStep({ ...base, pay: 'unknown', pays: null })).toBe('row');
    expect(joinOpenStep({ ...base, pays: null })).toBe('row');
    expect(joinOpenStep({ ...base, offline: true })).toBe('row');
  });

  it('a free trial that has not ended: only the row; one that ended: Make member', () => {
    expect(joinOpenStep({ ...base, trial: 'on' })).toBe('row');
    expect(joinOpenStep({ ...base, trial: 'soon' })).toBe('row');
    expect(joinOpenStep({ ...base, trial: 'ended' })).toBe('make');
  });

  it('R-1415: on the list with a plan already: only the row ("Close the request"), never a second plan; who paid is approved', () => {
    expect(joinOpenStep({ ...base, listed: true })).toBe('row');
    expect(joinOpenStep({ ...base, listed: false })).toBe('make');
    expect(joinOpenStep({ ...base, listed: true, pays: [pay({ status: 'paid', paidP: 150000 })] })).toBe('approve');
  });

  it('a server error on the pay state is not "payments are off" (code review A1)', async () => {
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    const answer = (status: number, body: unknown) => {
      vi.stubGlobal('fetch', async () => new Response(JSON.stringify(body), { status }));
      return deskPay('k1', { upiId: null, name: 'Gym', owner: false });
    };
    try {
      expect(await answer(500, { error: 'FAILED' })).toEqual({ on: false, why: 'FAILED' });
      expect(await answer(503, { error: 'OFFLINE' })).toEqual({ on: false, why: 'FAILED' });
      expect(await answer(200, { on: false, why: 'NO_MASTER_KEY' })).toEqual({ on: false, why: 'NO_MASTER_KEY' });
      expect(await answer(404, {})).toEqual({ on: false, why: 'NOT_READY' });
    } finally {
      vi.unstubAllGlobals();
    }
    expect(src('ui/JoinedOnlineCard.tsx')).toMatch(/state\.why === 'OFFLINE' \|\| state\.why === 'FAILED'\)\) \|\| !key \? 'unknown'/);
  });

  it('opening never uses the path that closes a payment', () => {
    const ui = src('ui/JoinedOnlineCard.tsx');
    const from = ui.indexOf('// R-1124: open the form of the request');
    const effect = ui.slice(from, ui.indexOf('}, [open]);', from));
    expect(effect).toMatch(/joinOpenStep\(/);
    expect(effect).not.toMatch(/makeMember\(|cancelRequest\(|approve\(|claimReceipt\(/);
  });
});

describe('"Needs you" counts online join requests', () => {
  const lines = (n: number) => needsLines(needsItems({ planRequests: [], phoneLinks: ['l1'], shopOrders: [], onlineJoins: Array.from({ length: n }, (_, i) => `e${i}`) }));

  it('one and several, before the check-in numbers (F658), to "Joined online"; none: no line', () => {
    expect(lines(1)[0]).toMatchObject({ kind: 'online-join', count: 1, text: '1 person wants to join', to: '#needs-online-joins', one: 'e0' });
    expect(lines(3)[0]!.text).toBe('3 people want to join');
    expect(lines(0).map((l) => l.kind)).toEqual(['phone-link']);
    expect(arrivalLine([{ kind: 'online-join', id: 'e1' }])).toBe('Someone sent the form to join your gym online. Open Today to see their request.');
  });

  it('leaves out a running trial, a later day and a closed request, so the number can go down', () => {
    const trial = (endsOn: string, startsOn: string) => person(`t-${endsOn}`, 'Tina', T, { selfJoin: block(T, { startsOn, planId: '', planName: '', priceP: 0, totalP: 0, trial: { days: 3, endsOn, feeP: 0 } }) });
    const list = [
      joiner('due', 'Neha Singh', T),
      joiner('later', 'Ravi Kumar', T, T, { followUpOn: '2026-10-25' }),
      joiner('closed', 'Asha Rao', T, T, { status: 'lost' }),
      // Paid, with a later day: the desk must see the money today (F592, F658).
      person('paid-later', 'Pooja Nair', T, { followUpOn: '2026-10-25', selfJoin: block(T, { paid: true }) }),
      trial('2026-10-18', '2026-10-16'),
      trial('2026-10-16', '2026-10-14'),
    ];
    expect(joinsToReviewIds(list, TODAY).sort()).toEqual(['due', 'paid-later', 't-2026-10-16']);
    expect(quietJoins(list, TODAY)).toEqual({ trials: 1, later: 1 });
    expect(joinsToReviewIds(null, TODAY)).toEqual([]);
  });
});

describe('the words', () => {
  it('each has its Hinglish twin, and no word a gym owner does not use', () => {
    for (const w of Object.values(REQUEST_WORDS)) {
      expect(HINGLISH[w as keyof typeof HINGLISH], w).toBeTruthy();
      expect(w).not.toMatch(/\b(sync|route|enquiry id|error)\b/i);
    }
  });
});

// R-1189 (design D3b): after a sign-in with a one-time code the panel asks for a PIN. That sheet is not the desk's own
// work, so the request's form still opens after it.
describe('the PIN question after a sign-in is not an open form of the desk', () => {
  /** A page with one sheet, inside the mark of the PIN question or not. */
  const withSheet = (marked: boolean) => {
    const found = new Set(['[aria-modal="true"]', ...(marked ? ['[data-pin-prompt] [aria-modal="true"]'] : [])]);
    vi.stubGlobal('document', { querySelector: (selector: string) => (found.has(selector) ? {} : null) });
  };
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it('a sheet inside the mark is the PIN question; the same sheet without it is a form', () => {
    withSheet(true);
    expect([formIsOpen(), pinPromptIsOpen()]).toEqual([true, true]);
    withSheet(false);
    expect([formIsOpen(), pinPromptIsOpen()]).toEqual([true, false]);
  });
  it('only the question after a sign-in has the mark; the lander waits for it and does not count its taps', () => {
    const pin = src('auth/PinForms.tsx');
    expect(pin.match(/data-pin-prompt/g)).toHaveLength(1);
    expect(pin.slice(pin.indexOf('export function PinPrompt'))).toContain('<div data-pin-prompt');
    const lander = src('ui/RequestLander.tsx');
    expect(lander).toContain('if (!pinPromptIsOpen()) waited = true;');
    expect(lander).toContain(`closest('[data-pin-prompt], [aria-modal="true"]')`); // work inside an open form is no touch of the page
  });
});

describe('the finished card says whose request it was (design check, 24 Dec 2026)', () => {
  it('by first name; with no real name, the line without one', () => {
    expect(finishedLine('Ravi  Kumar')).toEqual({ words: REQUEST_WORDS.doneNamed, values: { name: 'Ravi' } });
    for (const none of ['App member', '  ', '', null, undefined]) expect(finishedLine(none)).toEqual({ words: REQUEST_WORDS.done });
    for (const w of [REQUEST_WORDS.done, REQUEST_WORDS.doneNamed]) expect(HINGLISH[w]).toBeTruthy();
  });
});

describe('R-1415: a form that opens is always in an open card (TF-625 and its family)', () => {
  it('every sheet says to the part of the page around it that it is open and that it is gone', () => {
    const kit = src('ui/kit.tsx');
    expect(kit.match(/^ +aria-modal="true"/gm)).toHaveLength(1); // one kind of sheet, so one place to say it
    expect(kit).toMatch(/home\?\.\(true\);\s+return \(\) => home\?\.\(false\);/);
    expect(kit).toContain("if (openSheets === 0) document.body.style.overflow = pageOverflow;");
  });

  it('each request card of Today listens, and is never hidden while a sheet is open in it', () => {
    const today = src('ui/TodayNeeds.tsx');
    expect(today).toContain('<SheetHomeContext.Provider value={home}>');
    expect(today).toContain('shown={j === null || isOpen === true || holdsForm(id)}');
    expect(today).toContain("j && at < 0 && !holdsForm(id) ? { display: 'none' }");
    expect(today).toContain('!SLOTS.some(holdsForm)');
    // An answer in words that comes late opens its card as well.
    expect(today).toContain('<AnswerHomeContext.Provider value={answer}>');
    expect(src('ui/kit.tsx')).toMatch(/seen\.current = words;\s+home\?\.\(\);/);
  });

  it('the newest alert wins, and a form that waited for the payments never covers another form', () => {
    const lander = src('ui/RequestLander.tsx');
    expect(lander).toMatch(/live\.current\.onJoin\(null\);\s+live\.current\.onDesk\(null\);/);
    const card = src('ui/JoinedOnlineCard.tsx');
    expect(card).toContain('openIfFree(() => setLater(enquiry))');
    expect(card).toContain('openIfFree(() => setDeclining(row))');
    expect(card).toContain('openIfFree(() => void closeRequest(row, closable))');
    expect(src('pay/useJoinMoneyCheck.tsx')).toContain('return busyElsewhere ? undefined : go(undefined);');
  });

  it('"Nobody is waiting for you" needs a good read of the records and of the lists', () => {
    expect(src('ui/TodayNeeds.tsx')).toContain("lastLookFailed('needs') || lastLookFailed('records')");
    expect(src('store.tsx').match(/markFailed\('records'\)/g)).toHaveLength(3); // the look every 15 seconds, Refresh, and a fresh read before a form
  });
});
