/** F687 (openspec app-first-messages, D5, D7, D8): which page a list shows, who stands where, and who goes to WhatsApp. */
import { describe, expect, it } from 'vitest';

import type { NoticeLook, NoticePerson, NoticeState } from '../../src/crm/logic/appNotice';
import { gotIt, leftOutLine, noticePage, notSentLine, rowWhatsAppName, sendName, sentLine, toldLine, tomorrowLine, warnLine, whatsAppName, type NoticePage, type PageFacts } from '../../src/crm/logic/noticePage';
import type { MemberView } from '../../src/crm/types';

const view = (id: string): MemberView => ({ member: { id, fullName: id } }) as unknown as MemberView;
type Who = Record<string, NoticeState | Partial<NoticePerson>>;
const person = (id: string, w: NoticeState | Partial<NoticePerson>): NoticePerson => ({ id, state: 'app', ...(typeof w === 'string' ? { state: w } : w) });
const look = (who: Who, full = false): NoticeLook => ({ ok: true, title: 'Your gym fee is due', full, people: Object.entries(who).map(([id, w]) => person(id, w)) });
/** A list with these people, as the server answered about them. */
const page = (who: Who, o: Partial<PageFacts> & { full?: boolean } = {}): NoticePage =>
  noticePage({ kind: 'fees', views: Object.keys(who).map(view), end: 'ok', look: look(who, o.full), auto: () => null, held: new Set(), sent: null, stopped: false, most: 1000, ...o });
const ids = (people: readonly { id: string }[]) => people.map((p) => p.id).join(' ');
const auto = (...who: string[]) => (v: MemberView) => (who.includes(v.member.id) ? ('fees' as const) : null);
const button = (p: NoticePage) => whatsAppName(p.whatsapp.word, p.whatsapp.people.length);

describe('before the send', () => {
  it('grey until the server and the reminder settings answered', () => {
    expect(page({ a: 'app' }, { end: 'waiting', look: null }).page).toBe('waiting');
    expect(page({ a: 'app' }, { auto: 'waiting' }).page).toBe('waiting');
    expect(page({ a: 'app' }, { end: 'failed', look: null, auto: 'waiting' }).page).toBe('waiting');
  });

  it('the app first: only group app is sent, and WhatsApp has only the ones the app does not reach', () => {
    const p = page({ a: 'app', b: 'no_app', c: 'paid', d: 'app', e: 'app', f: 'told', g: 'not_seen' }, { auto: auto('d') });
    expect([p.page, ids(p.app.people), p.app.line]).toEqual(['ready', 'a e', 'before']);
    expect(p.part).toEqual({ ids: ['a', 'e'], more: false });
    expect(sendName(p.part)).toBe('Send to 2 in the app');
    expect([ids(p.whatsapp.people), button(p)]).toEqual(['b g', 'WhatsApp the other 2, one by one']);
    // Told before stands under "No message needed" while somebody is left for the app; so does today's reminder.
    expect(p.none.map((x) => [x.id, x.why])).toEqual([['c', 'paid'], ['d', 'auto'], ['f', 'told']]);
  });

  it('the warning counts only who gets it with this tap', () => {
    const p = page({ a: { got: 2 }, b: { got: 1 }, c: { got: 5 }, d: { got: 3 } }, { auto: auto('d') });
    expect([p.page, p.warn]).toEqual(['ready', 2]);
    expect(page({ a: { got: 1 } }).warn).toBe(0);
    expect(page({ a: { got: 2 }, b: { got: 2 }, c: { got: 2 } }, { most: 2 }).warn).toBe(2);
    expect(page({ a: { got: 2 } }, { full: true }).warn).toBe(0);
  });

  it('more people than one send: the first part, and after it the rest', () => {
    const who = { a: 'app', b: 'app', c: 'app' } as const;
    const p = page(who, { most: 2 });
    expect(p.part).toEqual({ ids: ['a', 'b'], more: true });
    expect(ids(p.app.people)).toBe('a b c');
    const rest = page({ a: 'told', b: 'told', c: 'app' }, { most: 2, sent: { ids: ['a', 'b'], count: 2, notSent: [] } });
    expect([rest.page, rest.part.ids.join(), rest.part.more, ids(rest.none)]).toEqual(['ready', 'c', false, 'a b']);
    const end = page({ a: 'told', b: 'told', c: 'app' }, { most: 2, sent: { ids: ['c'], count: 1, notSent: [] } });
    expect([end.page, ids(end.app.people), ids(end.none)]).toEqual(['sent', 'c', 'a b']);
  });
});

describe('nobody is left for the app', () => {
  it('nobody has the app: all on WhatsApp', () => {
    const p = page({ a: 'no_app', b: 'no_popup', c: 'archived' });
    expect([p.page, p.noApp, ids(p.whatsapp.people), button(p)]).toEqual(['whatsapp', true, 'a b c', 'WhatsApp all 3, one by one']);
  });

  it('with somebody under "No message needed": these; and it never says "nobody has the app" when somebody has', () => {
    const paid = page({ a: 'no_app', b: 'no_app', c: 'paid' });
    expect([paid.page, paid.noApp, button(paid)]).toEqual(['whatsapp', true, 'WhatsApp these 2, one by one']);
    expect(page({ a: 'no_app', b: 'no_app', c: 'app' }, { auto: auto('c') }).noApp).toBe(false);
  });

  it('told an hour ago: they stand in row 1, and WhatsApp names the others', () => {
    const p = page({ a: 'told', b: 'told', c: 'no_app', d: 'no_app', e: 'paid' });
    expect([p.page, p.told, ids(p.app.people), p.app.line, ids(p.none), p.noApp]).toEqual(['whatsapp', 2, 'a b', 'today', 'e', false]);
    expect(button(p)).toBe('WhatsApp the other 2, one by one');
  });

  it('nobody needs it', () => {
    const p = page({ a: 'paid', b: 'app' }, { auto: auto('b') });
    expect([p.page, p.part.ids.length, p.whatsapp.people.length, ids(p.none)]).toEqual(['nobody', 0, 0, 'a b']);
    expect(page({ a: 'paid', b: 'told' }).page).toBe('nobody');
  });

  it('a payment that is not saved yet: no message on any way', () => {
    const p = page({ a: 'app', b: 'no_app' }, { held: new Set(['a', 'b']) });
    expect([p.page, p.none.map((x) => x.why)]).toEqual(['nobody', ['held', 'held']]);
    expect(page({ a: 'app' }, { kind: 'birthday', held: new Set(['a']) }).page).toBe('ready');
  });
});

describe('the safety stop', () => {
  const who = { a: 'app', b: 'no_app', c: 'paid', d: 'app' } as const;
  it('no app button, and WhatsApp has the ones the app does not reach and then the others', () => {
    for (const p of [page(who, { full: true }), page(who, { stopped: true })]) {
      expect([p.page, p.part.ids.length, ids(p.whatsapp.people), button(p)]).toEqual(['stop', 0, 'b a d', 'WhatsApp these 3, one by one']);
    }
  });
  it('does not show when nobody is left for the app', () => {
    expect(page({ a: 'no_app' }, { full: true }).page).toBe('whatsapp');
  });
});

describe('after the send', () => {
  const who = { a: 'app', b: 'app', c: 'no_app', d: 'told', e: 'app' } as const;
  it('row 1 has the ones who got it, and WhatsApp the others', () => {
    const p = page(who, { auto: auto('e'), sent: { ids: ['a', 'b'], count: 2, notSent: [] } });
    expect([p.page, ids(p.app.people), p.app.line, ids(p.whatsapp.people), ids(p.none)]).toEqual(['sent', 'a b', 'now', 'c', 'd e']);
    expect(button(p)).toBe('WhatsApp the other member');
  });

  it('who did not get it moves to the row of the new state', () => {
    const sent = { ids: ['a', 'b', 'e'], count: 1, notSent: [{ id: 'b', state: 'paid' }, { id: 'e', state: 'no_popup' }] } as const;
    const p = page(who, { sent });
    expect(gotIt(sent)).toEqual(['a']);
    expect([p.page, ids(p.app.people), ids(p.whatsapp.people), ids(p.none)]).toEqual(['sent', 'a', 'c e', 'b d']);
  });

  it('the settings fail to load later: the page stays', () => {
    expect(page(who, { stopped: true, auto: auto('e'), sent: { ids: ['a', 'b'], count: 2, notSent: [] } }).page).toBe('sent');
  });
});

describe('no answer about who has the app (D8)', () => {
  const who = { a: 'app', b: 'app', c: 'app', d: 'app' } as const;
  const failed = { end: 'failed', look: null } as const;
  it('WhatsApp without today’s reminders and without money that is not saved, each with its number', () => {
    const p = page(who, { ...failed, auto: auto('a', 'b'), held: new Set(['b', 'c']) });
    expect([p.page, ids(p.whatsapp.people), p.leftOut]).toEqual(['failed', 'd', [{ why: 'auto', n: 1 }, { why: 'held', n: 2 }]]);
    expect(button(page(who, { ...failed, auto: auto('a') }))).toBe('WhatsApp these 3, one by one');
    expect(button(page(who, failed))).toBe('WhatsApp all 4, one by one');
  });
  it('asks the reminder rule only about members whose app was seen', () => {
    const asked: unknown[] = [];
    page({ a: 'app' }, { ...failed, auto: (_v, reached) => {
      asked.push(reached);
      return null;
    } });
    expect(asked).toEqual([true]);
  });
  it('the reminder settings were not read: nothing goes in the app, also with an answer of the server', () => {
    const p = page(who, { auto: 'failed', held: new Set(['a']) });
    expect([p.page, p.part.ids.length, ids(p.whatsapp.people)]).toEqual(['failed', 0, 'b c d']);
  });
  it('the reminder settings were not read: nobody who paid, renewed or pays later is offered on WhatsApp', () => {
    const p = page({ a: 'app', b: 'paid', c: { state: 'later', payBy: '2027-01-15' }, d: { state: 'snoozed', payBy: '2027-01-15' }, e: 'renewed', f: 'no_app', g: 'told' }, { auto: 'failed' });
    expect([p.page, ids(p.whatsapp.people), button(p)]).toEqual(['failed', 'a f', 'WhatsApp these 2, one by one']);
    expect(p.leftOut).toEqual([{ why: 'told', n: 1 }, { why: 'paid', n: 1 }, { why: 'later', n: 2 }, { why: 'renewed', n: 1 }]);
    expect(p.leftOut.map(leftOutLine)).toContain('2 members are left out. Reason: Pays on a later day.');
    expect(p.leftOut.map(leftOutLine)).toContain('1 member is left out. Reason: No fee is due.');
  });
  it('everybody is left out: no WhatsApp button', () => {
    expect(page(who, { ...failed, held: new Set(['a', 'b', 'c', 'd']) }).whatsapp.people).toEqual([]);
  });
  it('never again to somebody who got it in this opening', () => {
    const p = page(who, { ...failed, sent: { ids: ['a', 'b'], count: 1, notSent: [{ id: 'b', state: 'no_app' }] } });
    expect([ids(p.whatsapp.people), p.leftOut]).toEqual(['b c d', [{ why: 'told', n: 1 }]]);
  });
});

it('a server without 0242: the WhatsApp list of before, with everybody, and nobody waits for the settings', () => {
  const p = page({ a: 'app', b: 'paid' }, { end: 'old', look: null, auto: 'waiting' });
  expect([p.page, ids(p.whatsapp.people)]).toEqual(['old', 'a b']);
});

it('the words with a number, for one and for many', () => {
  const part = (n: number, more = false) => ({ ids: Array.from({ length: n }, String), more });
  expect(sendName(part(1))).toBe('Send to 1 member in the app');
  expect(sendName(part(1000, true))).toBe('Send to the first 1,000 in the app');
  expect(whatsAppName('all', 1)).toBe('Send to this member on WhatsApp');
  expect([rowWhatsAppName(1), rowWhatsAppName(18)]).toEqual(['Send to this member on WhatsApp', 'Send to these 18 on WhatsApp']);
  expect([rowWhatsAppName(1, true), rowWhatsAppName(18, true)]).toEqual(['WhatsApp this member instead', 'WhatsApp these 18 instead']);
  expect([sentLine(1), sentLine(18)]).toEqual(['Sent to 1 member in the app.', 'Sent to 18 members in the app.']);
  expect([toldLine(1), toldLine(18)]).toEqual(['1 member already got it in the app today.', '18 members already got it in the app today.']);
  expect([notSentLine(1, 'Asha Verma'), notSentLine(2, 'Asha Verma')]).toEqual(['Asha Verma did not get it. See the reason below.', '2 members did not get it. See the reasons below.']);
  expect(tomorrowLine(1)).toBe('Send it on WhatsApp now. 1 of these members can get it in the app tomorrow.');
  expect(leftOutLine({ why: 'auto', n: 2 })).toBe('2 members are left out. Reason: Automatic reminder today, if it is on.');
  expect(leftOutLine({ why: 'held', n: 1 })).toBe('1 member is left out. Reason: Payment not saved yet.');
  expect(warnLine(5, null)).toBe('5 of these members already got 2 or more messages from your gym today.');
  expect(warnLine(1, null)).toBe('1 of these members already got 2 or more messages from your gym today.');
  expect(warnLine(1, 'Asha Verma')).toBe('Asha Verma already got 2 or more messages from your gym today.');
});
