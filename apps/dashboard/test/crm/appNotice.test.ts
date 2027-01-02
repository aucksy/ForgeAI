/** F687 (openspec app-first-messages, D5 to D7): who gets a ready message in the app, who on WhatsApp, and who needs none. */
import { describe, expect, it } from 'vitest';

import {
  canStillWhatsApp,
  noticeMarkLine,
  reasonOf,
  sortPeople,
  warnCount,
  type NoticePerson,
  type NoticeReason,
  type NoticeState,
} from '../../src/crm/logic/appNotice';
import type { MessageKind } from '../../src/crm/logic/whatsapp';
import type { MemberView } from '../../src/crm/types';

const view = (id: string): MemberView => ({ member: { id, fullName: id } }) as unknown as MemberView;
/** One person through the rules: [group, why]. */
function place(state: NoticeState, o: { kind?: MessageKind; held?: boolean; auto?: MessageKind | null } = {}): [string, NoticeReason] {
  const [p] = sortPeople({ people: [{ id: 'a', state }] }, [view('a')], { kind: o.kind ?? 'fees', held: new Set(o.held ? ['a'] : []), autoToday: () => o.auto ?? null });
  return [p.group, p.why];
}

describe('sortPeople: for one person the first of the five steps that fits', () => {
  it('1. the server says that no message is needed', () => {
    for (const s of ['gone', 'paid', 'later', 'snoozed', 'renewed', 'not_now', 'told'] as const) expect(place(s), s).toEqual(['none', s]);
  });

  it('2. a payment that is not saved yet, only for a message about money or a plan', () => {
    for (const kind of ['fees', 'ending', 'ended'] as const) expect(place('app', { kind, held: true }), kind).toEqual(['none', 'held']);
    for (const kind of ['birthday', 'welcome', 'away', 'anniversary'] as const) expect(place('app', { kind, held: true }), kind).toEqual(['app', 'app']);
  });

  it('3. the app does not reach them: WhatsApp', () => {
    for (const s of ['archived', 'no_app', 'no_popup', 'not_seen'] as const) expect(place(s), s).toEqual(['whatsapp', s]);
  });

  it('4. their own phone sends this same message today', () => {
    expect(place('app', { auto: 'fees' })).toEqual(['none', 'auto']);
    // Birthday and fee on one day: the phone wishes, so the fee message of the desk goes out.
    expect(place('app', { auto: 'birthday' })).toEqual(['app', 'app']);
  });

  it('5. all the others: the app', () => {
    expect(place('app')).toEqual(['app', 'app']);
  });

  it('two steps fit: the earlier one wins', () => {
    expect(place('paid', { held: true, auto: 'fees' })).toEqual(['none', 'paid']);
    expect(place('no_app', { held: true })).toEqual(['none', 'held']);
    expect(place('app', { held: true, auto: 'fees' })).toEqual(['none', 'held']);
    // An app that the server cannot ring: WhatsApp, even when the phone may send its own reminder (D5, the limit that stays).
    expect(place('no_popup', { auto: 'fees' })).toEqual(['whatsapp', 'no_popup']);
  });

  it('keeps the order of the list, and never sends to somebody the server did not answer about', () => {
    const people: NoticePerson[] = [{ id: 'b', state: 'no_app' }, { id: 'a', state: 'app' }, { id: 'not-on-the-list', state: 'app' }];
    const sorted = sortPeople({ people }, [view('a'), view('b'), view('c')], { kind: 'away', held: new Set(), autoToday: () => null });
    expect(sorted.map((p) => [p.id, p.group, p.why])).toEqual([['a', 'app', 'app'], ['b', 'whatsapp', 'no_app'], ['c', 'none', 'gone']]);
  });
});

describe('warnCount: a warning from the second message of the day on, and no limit', () => {
  const count = (people: NoticePerson[], auto: MessageKind | null = null) =>
    warnCount(sortPeople({ people }, people.map((p) => view(p.id)), { kind: 'fees', held: new Set(), autoToday: () => auto }));

  it('1 message is fine, 2 and 3 are counted; an older answer without the number warns nobody', () => {
    expect(count([{ id: 'a', state: 'app', got: 1 }])).toBe(0);
    expect(count([{ id: 'a', state: 'app', got: 2 }])).toBe(1);
    expect(count([{ id: 'a', state: 'app', got: 1 }, { id: 'b', state: 'app', got: 2 }, { id: 'c', state: 'app', got: 3 }, { id: 'd', state: 'app' }])).toBe(2);
  });

  it('a person who is left out is not counted', () => {
    expect(count([{ id: 'a', state: 'app', got: 3 }], 'fees')).toBe(0);
    expect(count([{ id: 'a', state: 'told', got: 3 }])).toBe(0);
  });
});

describe('the words', () => {
  it('each reason', () => {
    const words: [NoticeReason, string | null][] = [
      ['app', null],
      ['auto', 'Automatic reminder today, if it is on'],
      ['no_app', 'No MettleUp app'],
      ['no_popup', 'Notifications are off, or it is an iPhone'],
      ['not_seen', 'App not opened for 7 days'],
      ['archived', 'Archived member'],
      ['told', 'Told in the app today'],
      ['paid', 'No fee is due'],
      ['renewed', 'Renewed already'],
      ['not_now', 'This message does not fit today'],
      ['held', 'Payment not saved yet'],
      ['gone', 'Not on the list any more'],
    ];
    for (const [why, said] of words) expect(reasonOf(why), why).toBe(said);
    expect(reasonOf('later', '2027-01-09')).toBe('Pays by 9 Jan');
    expect(reasonOf('snoozed', '2027-01-09')).toBe('You set a reminder for 9 Jan');
  });

  it('who of an open row can still be written to on WhatsApp', () => {
    for (const why of ['told', 'later', 'snoozed', 'auto', 'app'] as const) expect(canStillWhatsApp({ why }), why).toBe(true);
    for (const why of ['paid', 'renewed', 'not_now', 'gone', 'held'] as const) expect(canStillWhatsApp({ why }), why).toBe(false);
  });

  it('the line beside a member: who told them, which message and when, for 3 days', () => {
    const now = Date.parse('2027-01-02T12:00:00+05:30');
    const mark = { memberId: 'a', kind: 'ending' as const, at: Date.parse('2027-01-02T10:40:00+05:30'), byName: 'Meena' };
    expect(noticeMarkLine(mark, now)).toBe('Meena told them in the app: “Plan ending” (today, 10:40 am)');
    expect(noticeMarkLine({ ...mark, byName: null }, now)).toBe('Told in the app: “Plan ending” (today, 10:40 am)');
    expect(noticeMarkLine(mark, mark.at + 3 * 86_400_000)).toBeNull();
    expect(noticeMarkLine(null, now)).toBeNull();
  });
});
