/** R-1189 (design D5 and D7): who "Next request" offers after a save, and the words of slice 1b. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { HINGLISH } from '../../src/crm/lang/hinglish';
import { askResult, DESK_RESULT_WORDS } from '../../src/crm/logic/deskAsk';
import { NEXT_REQUEST_WORDS, nextRequest, nextRequestLine } from '../../src/crm/logic/nextRequest';
import type { Enquiry } from '../../src/crm/types';

const TODAY = '2026-10-17';
/** A moment in India time. */
const at = (time: string, day = TODAY) => Date.parse(`${day}T${time}:00+05:30`);
const src = (p: string) => readFileSync(join(__dirname, '../../src/crm', p), 'utf8');

const enquiry = (id: string, name: string, o: Record<string, unknown>) =>
  ({ id, gymId: 'g', name, phone: '+919000077005', interest: '', followUpOn: TODAY, status: 'open', memberId: null, source: null, createdAt: 1, updatedAt: 1, ...o }) as unknown as Enquiry;
const block = (ms: number, o: Record<string, unknown> = {}) => ({
  v: 1, name: 'x', gender: null, planId: 'p1', planName: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000, joiningFeeP: 0, totalP: 150000,
  startsOn: TODAY, pay: 'desk', paid: false, phoneChecked: true, lang: 'en', consents: { adultAt: ms, healthAt: ms, wording: '1' }, at: ms, ...o,
});
const joins = (id: string, name: string, ms: number, o: Record<string, unknown> = {}) => enquiry(id, name, { selfJoin: block(ms), ...o });
const asks = (id: string, name: string, ms: number, o: Record<string, unknown> = {}) => enquiry(id, name, { deskAsk: { at: ms, appMember: 'a', name, oldRecord: null }, ...o });

describe('nextRequest', () => {
  it('nobody waits: null', () => {
    expect(nextRequest([], TODAY)).toBeNull();
    expect(nextRequest(null, TODAY)).toBeNull();
    expect(nextRequest([joins('a', 'Asha Rao', at('09:00'), { status: 'joined' }), asks('b', 'Ravi', at('09:00'), { status: 'lost' })], TODAY)).toBeNull();
    expect(nextRequest([enquiry('typed', 'Walk In', {})], TODAY)).toBeNull();
  });
  it('the newest of this day is first, of both kinds, and all of this day are counted', () => {
    const list = [joins('a', 'Neha Singh', at('08:00')), asks('b', 'Asha Rao', at('09:30')), joins('c', 'Ravi Kumar', at('09:00'))];
    expect(nextRequest(list, TODAY)).toEqual({ kind: 'desk-ask', id: 'b', first: 'Asha', waiting: 3 });
    expect(nextRequest([list[0]!, list[2]!], TODAY)).toEqual({ kind: 'online-join', id: 'c', first: 'Ravi', waiting: 2 });
  });
  it('a request of yesterday is not offered and not counted, also when it is the only one', () => {
    const old = joins('old', 'Old Person', at('18:00', '2026-10-16'));
    expect(nextRequest([old], TODAY)).toBeNull();
    expect(nextRequest([old, asks('b', 'Asha Rao', at('09:30'))], TODAY)).toMatchObject({ id: 'b', waiting: 1 });
  });
  it('the day is the day in India: 23:59 yesterday is out, 00:01 today is in', () => {
    const late = joins('late', 'Late', at('23:59', '2026-10-16'));
    const early = joins('early', 'Early', at('00:01'));
    expect(nextRequest([late], TODAY)).toBeNull();
    expect(nextRequest([late, early], TODAY)).toMatchObject({ id: 'early', waiting: 1 });
  });
  it('two at the same time: the smaller id', () => {
    const pair = [joins('b', 'Bina', at('09:00')), asks('a', 'Asha', at('09:00'))];
    expect(nextRequest(pair, TODAY)).toMatchObject({ id: 'a', kind: 'desk-ask', waiting: 2 });
    expect(nextRequest([...pair].reverse(), TODAY)).toMatchObject({ id: 'a' });
  });
  it('a running trial and a request with a later follow-up day are left out', () => {
    const ms = at('09:00');
    const trial = joins('t', 'Tina', ms, { selfJoin: block(ms, { planId: '', planName: '', priceP: 0, totalP: 0, trial: { days: 3, endsOn: '2026-10-19', feeP: 0 } }) });
    expect(nextRequest([trial, joins('later', 'Ravi', ms, { followUpOn: '2026-10-25' })], TODAY)).toBeNull();
  });
  it('a desk request that also has a join form counts one time, as the join request', () => {
    const both = joins('both', 'Asha Rao', at('09:00'), { deskAsk: { at: at('09:10'), appMember: 'a', name: 'Asha', oldRecord: null } });
    expect(nextRequest([both], TODAY)).toEqual({ kind: 'online-join', id: 'both', first: 'Asha', waiting: 1 });
  });
  it('no name: an empty first name ("App member" is the server\'s word for none)', () => {
    expect(nextRequest([asks('n', 'App member', at('09:00'))], TODAY)).toMatchObject({ first: '', waiting: 1 });
    expect(nextRequest([asks('n', '  ', at('09:00'))], TODAY)).toMatchObject({ first: '' });
  });
});

describe('the words of slice 1b', () => {
  const next = (first: string, waiting: number) => nextRequestLine({ kind: 'desk-ask', id: 'x', first, waiting });
  it('the button: one, more, and no name', () => {
    expect(next('Asha', 1)).toEqual({ words: 'Next request: {first}', values: { first: 'Asha' } });
    expect(next('Asha', 3)).toEqual({ words: 'Next request: {first} ({n} asked today)', values: { first: 'Asha', n: 3 } });
    expect(next('', 1).words).toBe('Next request');
    expect(next('', 3).words).toBe('Next request');
  });
  it('after an answer of the desk, by first name', () => {
    expect(askResult('changed', 'Asha Rao')).toEqual({ words: '{first} can now use the app as your member. We changed the number on the record.', values: { first: 'Asha' } });
    expect(askResult('closed', 'Asha Rao')).toEqual({ words: "You closed {first}'s request. They see it in their MettleUp app.", values: { first: 'Asha' } });
    expect(askResult('closed', 'App member').words).toBe('You closed this request. They see it in their MettleUp app.');
  });
  it('each has its Hinglish twin', () => {
    for (const w of [...Object.values(NEXT_REQUEST_WORDS), ...Object.values(DESK_RESULT_WORDS)]) expect(HINGLISH[w], w).toBeTruthy();
  });
});

describe('the button (source text)', () => {
  it('stands directly after the WhatsApp link of the Saved screen, and after the lines of the note', () => {
    const ui = src('ui/JoinedNote.tsx');
    // F484: the link is its own part now (SendReceipt); look="saved" is the button of the Saved screen.
    expect(ui).toMatch(/\{v\.receipt && <SendReceipt done=\{done\} note=\{note\} look="saved" \/>\}\s*<NextRequestButton \/>/);
    expect(ui).toMatch(/<\/span>\s*\)\)\}\s*<\/span>\s*<NextRequestButton \/>/);
  });
  it('opens Today and asks for that row, which reads fresh records first', () => {
    const ui = src('ui/NextRequestButton.tsx');
    expect(ui).toMatch(/navigate\('\/'\);\s*askRow\(next\.kind, next\.id\);/);
    expect(ui).toContain('data-testid="next-request"');
  });
});
