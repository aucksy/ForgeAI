import { describe, expect, it } from 'vitest';

import { errorText, sameNameTwice, twinErrorWords, twinWords, type AppMember, type RosterForApp } from '../../src/crm/shop/logic';

// R-914 slice 1 (owner, 5 Dec 2026 "Yes, both"; started 9 Dec 2026): a member who reinstalled the app shows twice in
// "Joined in the app". With no proof they are one person, the OLDER entry carries "Possible duplicate" with "Remove
// older one" and "Keep both". The rule (docs/designs/R-914.md, "G2 round 1 and slice 1") is the server's rule too
// (supabase/migrations/0146_possible_duplicate.sql), so the button never offers what the server refuses.

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 9, 6, 30); // 9 Dec 2026, 12:00 IST
const app = (o: Partial<AppMember> & { memberId: string }): AppMember => ({
  name: 'Ravi Kumar',
  phone: null,
  rosterId: null,
  joinedAt: NOW - 8 * DAY,
  lastSeen: NOW - 7 * DAY - 3 * 60_000,
  orders: 0,
  spentP: 0 as AppMember['spentP'],
  notTwinOf: [],
  ...o,
});
// The owner's case: the old install went quiet 3 minutes before the new one joined, a week ago.
const older = app({ memberId: 'old' });
const newer = app({ memberId: 'new', name: ' ravi   KUMAR', joinedAt: NOW - 7 * DAY, lastSeen: NOW });

describe('R-914: the older of two same-name app entries is a possible duplicate', () => {
  it('tags the older entry, pointing at the newer one, and never the newer one', () => {
    const t = sameNameTwice([newer, older], NOW);
    expect(t.get('old')?.memberId).toBe('new');
    expect(t.has('new')).toBe(false);
    expect(t.size).toBe(1);
  });

  it('no tag while the older one opened the app in the last 3 days', () => {
    expect(sameNameTwice([newer, { ...older, lastSeen: NOW - 2 * DAY, joinedAt: NOW - 8 * DAY }], NOW).size).toBe(0);
    // ...but at 3 days it shows
    const quiet = { ...older, joinedAt: NOW - 10 * DAY, lastSeen: NOW - 3 * DAY };
    expect(sameNameTwice([{ ...newer, joinedAt: NOW - 4 * DAY }, quiet], NOW).size).toBe(1);
  });

  it('no tag when the older one kept using the app days after the newer one joined', () => {
    const o = { ...older, joinedAt: NOW - 20 * DAY, lastSeen: NOW - 5 * DAY };
    expect(sameNameTwice([{ ...newer, joinedAt: NOW - 15 * DAY }, o], NOW).size).toBe(0);
  });

  it('no tag for two people proven different: two numbers, or two list people', () => {
    expect(sameNameTwice([{ ...newer, phone: '+919000146002' }, { ...older, phone: '+919000146001' }], NOW).size).toBe(0);
    expect(sameNameTwice([{ ...newer, rosterId: 'r2' }, { ...older, rosterId: 'r1' }], NOW).size).toBe(0);
    const rosterOf = new Map([['old', 'r1'], ['new', 'r2']]);
    expect(sameNameTwice([newer, older], NOW, { rosterOf }).size).toBe(0);
    // one number only (the other never proved one): still possible
    expect(sameNameTwice([{ ...newer, phone: '+919000146002' }, older], NOW).size).toBe(1);
  });

  it('no tag when the desk said "Not the same person" for the newer entry', () => {
    const roster: RosterForApp[] = [{ id: 'r1', phone: '+919000146021', fullName: 'Ravi Kumar', appMemberId: 'old', notSameAppMembers: ['new'] }];
    expect(sameNameTwice([newer, older], NOW, { roster, rosterOf: new Map([['old', 'r1']]) }).size).toBe(0);
  });

  it('"Keep both" is kept for the pair only: a later third entry is still checked', () => {
    expect(sameNameTwice([newer, { ...older, notTwinOf: ['new'] }], NOW).size).toBe(0);
    const third = app({ memberId: 'third', joinedAt: NOW - 4 * DAY, lastSeen: NOW });
    const o = { ...older, notTwinOf: ['new'] };
    expect(sameNameTwice([newer, o, third], NOW).get('old')?.memberId).toBe('third');
  });

  it('names match after trimming, squeezing spaces and lower case only', () => {
    expect(sameNameTwice([{ ...newer, name: 'Ravi K.' }, older], NOW).size).toBe(0);
    expect(sameNameTwice([{ ...newer, name: '' }, { ...older, name: '' }], NOW).size).toBe(0);
  });

  it('three with one name: each older one pairs with the newest', () => {
    const a = app({ memberId: 'a', joinedAt: NOW - 12 * DAY, lastSeen: NOW - 11 * DAY });
    const b = app({ memberId: 'b', joinedAt: NOW - 11 * DAY, lastSeen: NOW - 10 * DAY });
    const c = app({ memberId: 'c', joinedAt: NOW - 10 * DAY, lastSeen: NOW });
    const t = sameNameTwice([c, b, a], NOW);
    expect(t.get('a')?.memberId).toBe('c');
    expect(t.get('b')?.memberId).toBe('c');
    expect(t.has('c')).toBe(false);
  });

  it('an older server (no not_twin_of) shows no tag at all, and no list shows none', () => {
    const strip = (m: AppMember): AppMember => {
      const c = { ...m };
      delete c.notTwinOf;
      return c;
    };
    expect(sameNameTwice([strip(newer), strip(older)], NOW).size).toBe(0);
    expect(sameNameTwice(null, NOW).size).toBe(0);
  });

  it('the words name the person and both dates', () => {
    const w = twinWords(older, newer);
    expect(w.tag).toBe('Possible duplicate');
    expect(w.line).toBe(
      'Ravi Kumar joined again on 2 Dec, maybe after getting the app again. This older one has not opened the app since 2 Dec. If they are the same person, you can remove this older one.',
    );
    expect(w.title).toBe('Remove the older Ravi Kumar?');
    expect(w.body1).toBe(
      'This removes the Ravi Kumar who joined on 1 Dec and has not opened the app since 2 Dec. The newer Ravi Kumar, who joined on 2 Dec, stays on your list.',
    );
    expect(w.body2).toBe('Only do this if both are the same person. Ask them first. You cannot undo it. If you remove the wrong person, they need to join again with your gym code.');
    expect(w.done).toBe('We removed the older one. Ravi Kumar now shows once.');
    expect(w.kept).toBe('We kept both, and we will not ask you about these two again.');
  });

  it('each refusal from the server has its own words', () => {
    const w = twinWords(older, newer);
    expect(twinErrorWords('NOT_QUIET', w)).toBe(
      'We could not remove this older Ravi Kumar, because they opened the app in the last 3 days. If they are two different people with the same name, tap "Keep both".',
    );
    expect(twinErrorWords('DIFFERENT', w)).toBe(w.different);
    expect(twinErrorWords('GONE', w)).toBe('This member already left or changed. The list is up to date now.');
    expect(twinErrorWords('NOT_A_REPEAT', w)).toBe(w.changed);
    expect(twinErrorWords('OWNER_ONLY', w)).toBe('Only the gym owner can remove it.');
    expect(twinErrorWords('Failed to fetch', w)).toBe(w.offline);
  });

  // R-914 UAT (CI 48473132254): the server's refusal reaches the screen as the plain object supabase-js returns, not an
  // Error. Read with String() it was "[object Object]", so a refused remove said "You are offline".
  // R-914 feel review A (10 Dec): the front desk cannot remove, so its line never says "you can remove".
  // Screen critic A (10 Dec): after a refusal the list reads again and offers no "Keep both", so the top line
  // tells the outcome instead of pointing at a button that is gone.
  it('the line after a "they opened the app" refusal names the outcome, no button', () => {
    const w = twinWords(older, newer);
    expect(w.notQuietDone).toBe('We did not remove the older Ravi Kumar: they opened the app in the last 3 days, so both stay on your list.');
    expect(w.notQuietDone).not.toContain('Keep both');
  });

  it('the front desk line says the owner can remove it', () => {
    const w = twinWords(older, newer);
    expect(w.lineDesk).toBe(w.line.replace('you can remove this older one.', 'the gym owner can remove this older one.'));
    expect(w.lineDesk).not.toContain('you can remove');
  });

  it('a refusal shaped like supabase-js gives the right words, never "offline"', () => {
    const w = twinWords(older, newer);
    const refusal = { message: 'NOT_QUIET', code: 'P0001', details: null, hint: null };
    expect(String(refusal)).toBe('[object Object]');
    expect(twinErrorWords(errorText(refusal), w)).toBe(w.notQuiet);
    expect(twinErrorWords(errorText({ message: 'GONE', code: 'P0001' }), w)).toBe(w.changed);
    expect(twinErrorWords(errorText(new TypeError('Failed to fetch')), w)).toBe(w.offline);
  });
});
