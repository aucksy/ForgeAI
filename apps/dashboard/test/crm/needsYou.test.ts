/** R-319 item 8a: "Needs you" on the gym admin panel (logic/needsYou.ts). */
import { describe, expect, it } from 'vitest';

import { arrivalLine, callLine, callsToday, countIds, itemKeys, joinChosen, needsItems, moneyBackLine, needsLines, newArrivals, NEEDS_ACTION, NEEDS_WORDS, titleWithCount } from '../../src/crm/logic/needsYou';
import { HINGLISH } from '../../src/crm/lang/hinglish';
import type { Enquiry } from '../../src/crm/types';

describe('Needs you', () => {
  const items = needsItems({ planRequests: ['p1', 'p2'], phoneLinks: ['l1'], shopOrders: ['o1'] });

  it('one count, one line per kind that has something, each opening its place', () => {
    expect(items).toHaveLength(4);
    expect(needsLines(items)).toMatchObject([
      { kind: 'plan-request', count: 2, text: '2 requests to answer', to: '#needs-plan-requests', one: null },
      { kind: 'shop-order', count: 1, text: '1 new shop order to get ready', to: '/shop', one: null },
      { kind: 'phone-link', count: 1, text: '1 check-in number to confirm', to: '#needs-phone-links', one: 'l1' },
    ]);
    // F658: the English line and its values, for the panel in Hindi.
    expect(needsLines(items)[2].say).toEqual({ key: '{n} check-in number to confirm', vars: { n: 1 } });
    expect(needsLines([])).toEqual([]);
    // R-506: the questions (0053) and member messages (0069) waiting for a reply show and ring too.
    const talk = needsItems({ planRequests: [], phoneLinks: [], shopOrders: [], questions: countIds('q', 2), messages: countIds('m', 1) });
    expect(needsLines(talk)).toMatchObject([
      { kind: 'member-message', count: 1, text: '1 member message to reply to', to: '/member-messages', one: null },
      { kind: 'trainer-question', count: 2, text: '2 member questions to answer', to: '/questions', one: null },
    ]);
    // A count that goes up is a new item, so it rings once.
    const more = needsItems({ planRequests: [], phoneLinks: [], shopOrders: [], questions: countIds('q', 2), messages: countIds('m', 2) });
    expect(newArrivals(itemKeys(talk), more)).toEqual([{ kind: 'member-message', id: 'm:2' }]);
    expect(arrivalLine([{ kind: 'member-message', id: 'm:2' }])).toBe('A member sent your gym a message. Open Member messages to reply.');
    expect(arrivalLine([{ kind: 'trainer-question', id: 'q:1' }])).toBe('A member asked a workout question. Open Member questions to reply.');
    expect(countIds('q', 0)).toEqual([]);
    expect(countIds('q', Number.NaN)).toEqual([]);
    expect(countIds('q', 9999)).toHaveLength(500);
  });

  // Owner, 29 Dec 2026: "the latest actions that the user will be doing is like approving a member or adding someone to the database".
  it('F658: a new person stands first, a number typed at the poster last; one request starts with the name', () => {
    const one = needsItems({ planRequests: ['p1'], onlineJoins: ['e1'], phoneLinks: ['l1'], deskAsks: ['d1'], shopOrders: ['o1'], questions: countIds('q', 1), messages: countIds('m', 1) });
    const plans = [{ id: 'p1', kind: 'freeze' as const, memberName: 'Priya Menon' }];
    const askers = [{ id: 'e1', name: 'Neha Singh' }, { id: 'd1', name: 'Om Prakash' }, { id: 'l1', name: 'Ritika Jain' }, { id: 'o1', name: 'Amit $& Rao' }, { id: 'x', name: 'Nobody' }];
    expect(needsLines(one, plans, askers).map((l) => l.text)).toEqual([
      'Om Prakash asks to be added',
      'Neha Singh wants to join',
      'Priya Menon asks to pause their plan',
      '1 member message to reply to',
      '1 member question to answer',
      'Amit $& Rao ordered from your shop',
      'Ritika Jain needs their number confirmed',
    ]);
    // Several, or a name that is not known: the number.
    const text = (o: Partial<Parameters<typeof needsItems>[0]>) => needsLines(needsItems({ planRequests: [], phoneLinks: [], shopOrders: [], ...o }), [], askers).map((l) => l.text);
    expect(text({ onlineJoins: ['e1', 'e2', 'e3'], deskAsks: ['d1', 'd2'] })).toEqual(['2 people ask to be added', '3 people want to join']);
    expect(text({ onlineJoins: ['e9'], deskAsks: ['d9'] })).toEqual(['1 person asks to be added', '1 person wants to join']);
    // Each name has its words in the Hinglish panel.
    for (const l of needsLines(one, plans, askers)) expect(HINGLISH[l.say!.key], l.text).toBeTruthy();
  });

  it('F658: under one join request: the plan they chose and its price, or that their free trial is over', () => {
    const block = { v: 1, name: 'Neha Singh', gender: null, planId: 'p', planName: '3 Months', durationUnit: 'month', durationCount: 3, priceP: 600_000, joiningFeeP: 0, totalP: 600_000, startsOn: '2026-10-17', pay: 'desk', paid: false, phoneChecked: true, lang: 'en', consents: { adultAt: 1, healthAt: 1, wording: '2026-11-14' }, at: 1 } as const;
    const chosen = (selfJoin: unknown) => joinChosen({ selfJoin } as Pick<Enquiry, 'selfJoin'>, '2026-10-20');
    expect(chosen(block)).toEqual({ key: '{plan} · {total}', vars: { plan: '3 Months', total: '₹6,000' } });
    expect(chosen({ ...block, planId: '', planName: '', priceP: 0, totalP: 0, trial: { days: 3, endsOn: '2026-10-19', feeP: 0 } })).toEqual({ key: 'Their free trial ended on {date}', vars: { date: '19 Oct 2026' } });
    expect(chosen(null)).toBeNull();
  });

  it('F658: no line and no button stands in English in the Hinglish panel, for one and for several', () => {
    const plans = [{ id: 'p1', kind: 'freeze' as const, memberName: 'Ravi Kumar' }, { id: 'p2', kind: 'renew' as const, memberName: 'Asha Rao' }];
    for (const n of [1, 2]) {
      const two = (p: string) => countIds(p, n);
      const input = { planRequests: ['p1', 'p2'].slice(0, n), onlineJoins: two('e'), phoneLinks: two('l'), deskAsks: two('d'), shopOrders: two('o'), questions: two('q'), messages: two('m') };
      const all = [...needsLines(needsItems(input), plans), ...needsLines(needsItems({ planRequests: ['p2'], phoneLinks: [], shopOrders: [] }), plans), callLine(n), moneyBackLine(n)];
      expect(all).toHaveLength(10);
      for (const l of all) {
        expect(HINGLISH[l!.say?.key ?? l!.text], l!.text).toBeTruthy();
        expect(HINGLISH[l!.say?.key ?? l!.text], l!.text).not.toBe(l!.say?.key ?? l!.text);
        expect(HINGLISH[NEEDS_ACTION[l!.kind][n - 1]], `the button of: ${l!.text}`).toBeTruthy();
      }
    }
  });

  // F478 (join-answer-fixes D5): a tap on a line opens the request when exactly one waits.
  it('a line names its request when exactly one of that kind waits on Today; with two it names nobody', () => {
    const of = (o: Partial<Parameters<typeof needsItems>[0]>) =>
      Object.fromEntries(needsLines(needsItems({ planRequests: [], phoneLinks: [], shopOrders: [], ...o })).map((l) => [l.kind, l.one]));
    expect(of({ planRequests: ['p1'], onlineJoins: ['e1'], phoneLinks: ['l1'], deskAsks: ['d1'] })).toEqual({
      'plan-request': 'p1', 'online-join': 'e1', 'phone-link': 'l1', 'desk-ask': 'd1',
    });
    expect(of({ planRequests: ['p1', 'p2'], onlineJoins: ['e1', 'e2'], phoneLinks: ['l1', 'l2'], deskAsks: ['d1', 'd2'] })).toEqual({
      'plan-request': null, 'online-join': null, 'phone-link': null, 'desk-ask': null,
    });
    // One person of each of two kinds: each line keeps its own.
    expect(of({ onlineJoins: ['e1', 'e2'], deskAsks: ['d1'] })).toEqual({ 'online-join': null, 'desk-ask': 'd1' });
    // The other kinds have a page of their own, also when one waits.
    expect(of({ shopOrders: ['o1'], questions: countIds('q', 1), messages: countIds('m', 1) })).toEqual({
      'shop-order': null, 'trainer-question': null, 'member-message': null,
    });
  });

  // F402: the line says what the request is and who asks.
  it('a plan request line names its kind and its member; several are counted by kind', () => {
    const row = (id: string, kind: 'freeze' | 'renew', memberName: string): { id: string; kind: 'freeze' | 'renew'; memberName: string; first?: boolean } => ({ id, kind, memberName });
    const text = (ids: string[], plans?: ReturnType<typeof row>[]) =>
      needsLines(needsItems({ planRequests: ids, phoneLinks: [], shopOrders: [] }), plans).map((l) => l.text);
    const ravi = row('p1', 'freeze', 'Ravi Kumar');
    const asha = row('p2', 'renew', 'Asha Rao');
    const meena = row('p3', 'freeze', 'Meena Gupta');
    const kabir = row('p4', 'freeze', 'Kabir Shah');
    expect(text(['p1'], [ravi, asha])).toEqual(['Ravi Kumar asks to pause their plan']);
    expect(text(['p2'], [ravi, asha])).toEqual(['Asha Rao asks to renew their plan']);
    // Never had a plan here: "Become a member" on the app's "No plan yet" card.
    expect(text(['p2'], [{ ...asha, first: true }])).toEqual(['Asha Rao asks for a plan']);
    expect(HINGLISH['{name} asks for a plan']).toBeTruthy();
    expect(text(['p1', 'p2', 'p3'], [ravi, asha, meena])).toEqual(['3 requests to answer']);
    expect(text(['p1', 'p3', 'p4'], [ravi, meena, kabir])).toEqual(['3 requests to answer']);
    expect(text(['p2', 'p5'], [asha, row('p5', 'renew', 'Ravi Kumar')])).toEqual(['2 requests to answer']);
    // Not in the list that was read: the general words, with no guess.
    expect(text(['p9'], [ravi])).toEqual(['1 request to answer']);
    expect(text(['p1', 'p9'], [ravi])).toEqual(['2 requests to answer']);
    expect(text(['p1'])).toEqual(['1 request to answer']);
    // The gym's list has no name for the member.
    expect(text(['p1'], [row('p1', 'freeze', 'A member')])).toEqual(['1 request to answer']);
    // F658: the words for the panel in Hindi, with the name or the number apart.
    const say = (ids: string[]) => needsLines(needsItems({ planRequests: ids, phoneLinks: [], shopOrders: [] }), [ravi, asha, meena])[0].say;
    expect(say(['p1'])).toEqual({ key: '{name} asks to pause their plan', vars: { name: 'Ravi Kumar' } });
    expect(say(['p1', 'p3'])).toEqual({ key: '{n} requests to answer', vars: { n: 2 } });
    // The place and the one request stay as they were.
    expect(needsLines(needsItems({ planRequests: ['p1'], phoneLinks: [], shopOrders: [] }), [ravi])[0]).toMatchObject({ count: 1, to: '#needs-plan-requests', one: 'p1' });
  });

  it('the tab title carries the count', () => {
    expect(titleWithCount('MettleUp for Gyms', 3)).toBe('(3) MettleUp for Gyms');
    expect(titleWithCount('MettleUp for Gyms', 0)).toBe('MettleUp for Gyms');
    expect(titleWithCount('MettleUp for Gyms', 120)).toBe('(99+) MettleUp for Gyms');
  });

  it('only what is new rings; the first look never does', () => {
    expect(newArrivals(null, items)).toEqual([]);
    const before = itemKeys(items);
    const now = needsItems({ planRequests: ['p2'], phoneLinks: ['l1'], shopOrders: ['o1', 'o2'] });
    expect(newArrivals(before, now)).toEqual([{ kind: 'shop-order', id: 'o2' }]);
    expect(arrivalLine([{ kind: 'shop-order', id: 'o2' }])).toBe('A new shop order came in.');
    expect(arrivalLine(now)).toMatch(/^4 new things need you/);
  });

  // F592: the people to call today: only a line, never an item, so it is in no count and never rings.
  it('people to call today: due today or late, open, with a number, and without the requests that have their own line', () => {
    const today = '2026-12-25';
    const e = (id: string, over: Record<string, unknown> = {}) => ({ id, name: id, phone: '+919000077001', status: 'open', followUpOn: today, ...over }) as unknown as Enquiry;
    const join = { v: 1, name: 'Neha', gender: 'female', planId: 'p', planName: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 1, joiningFeeP: 0, totalP: 1, startsOn: today, pay: 'desk', paid: false, phoneChecked: true, lang: 'en', consents: { adultAt: 1, healthAt: 1, wording: 'x' }, at: 1 };
    const list = [
      e('due'), e('late', { followUpOn: '2026-12-01' }),
      e('later', { followUpOn: '2026-12-26' }), e('no-day', { followUpOn: null }), e('joined', { status: 'joined' }), e('lost', { status: 'lost' }),
      e('no-number', { phone: '' }), e('join', { selfJoin: join }), e('ask', { deskAsk: { at: 1 } }),
    ];
    expect(callsToday(list, today)).toBe(2);
    expect(callsToday(null, today)).toBe(0);
    expect(callLine(0)).toBeNull();
    expect(callLine(1)).toMatchObject({ kind: 'call-today', count: 1, text: '1 person to call today', to: '/enquiries', one: null });
    expect(callLine(2)!.text).toBe('2 people to call today');
    // Everything that can wait for the desk, all at once: the people to call are never one of the items, so they add nothing.
    expect(items.length).toBeGreaterThan(0);
    expect(items.map((i) => String(i.kind))).not.toContain('call-today');
    expect(needsLines(items).map((l) => String(l.kind))).not.toContain('call-today');
  });

  it('plain words', () => {
    for (const w of [...Object.values(NEEDS_WORDS), ...needsLines(items).map((l) => l.text)]) {
      expect(w).not.toMatch(/\b(volume|PR|session)\b/i);
    }
  });
});
