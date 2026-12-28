/**
 * R-1287: what stands in the place of "My membership" while the gym is asked, so "Check in" under it does not move,
 * and what a copy kept on the phone may never do: hide its age, or offer to pay.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { keptLine } from '@/shop/membership';
import { AGE_LINE_MS, ageRoom, membershipPanels, membershipPlace, type PlaceIn } from '@/shop/membershipPlace';

const at = (i: Partial<PlaceIn>) =>
  membershipPlace({ shown: 'nothing', answered: false, gateOpen: true, sinceAskMs: 0, offline: false, freshCopy: true, lineKept: false, buttonsKept: false, ...i });

describe('nothing kept', () => {
  it('the gym has not answered when the page shows: a grey card holds the place', () => {
    expect(at({})).toEqual({ card: 'grey', ageLine: 'none' });
    expect(at({ sinceAskMs: 20_000 })).toEqual({ card: 'grey', ageLine: 'none' });
  });
  it('before the page shows there is no grey card: "Loading your gym…" stands alone', () => {
    expect(at({ gateOpen: false }).card).toBe('none');
  });
  it('the read failed, or the gym has no card for her: the place goes', () => {
    expect(at({ answered: true }).card).toBe('none');
    expect(at({ answered: true, offline: true }).card).toBe('none');
  });
  it('the gym answered: the real card, with no age line and no empty line', () => {
    expect(at({ shown: 'fresh', answered: true })).toEqual({ card: 'real', ageLine: 'none' });
  });
});

describe('a kept answer', () => {
  it('online: the card at once, the line has its place but no words yet', () => {
    expect(at({ shown: 'kept' })).toEqual({ card: 'real', ageLine: 'empty' });
    expect(at({ shown: 'kept', sinceAskMs: AGE_LINE_MS - 1 }).ageLine).toBe('empty');
  });
  it('the gym has not answered for 4 seconds: the words come', () => {
    expect(AGE_LINE_MS).toBe(4000);
    expect(at({ shown: 'kept', sinceAskMs: AGE_LINE_MS }).ageLine).toBe('words');
  });
  it('no internet: the words come at once', () => {
    expect(at({ shown: 'kept', answered: true, offline: true }).ageLine).toBe('words');
  });
  it('a copy older than 48 hours never stands there without its words', () => {
    expect(at({ shown: 'kept', freshCopy: false }).ageLine).toBe('words');
  });
  it('the gym answered: the words go and their place stays, so nothing under it moves', () => {
    expect(at({ shown: 'fresh', answered: true, lineKept: true })).toEqual({ card: 'real', ageLine: 'empty' });
    // Negative: a fresh answer never says "No internet", also when the read before it had none.
    for (const offline of [true, false]) expect(at({ shown: 'fresh', offline, sinceAskMs: 9000, freshCopy: false, lineKept: true }).ageLine).toBe('empty');
  });
  it('the place of the plan buttons is kept: no empty line above them, and the words stand in that place', () => {
    // Film of 28 Dec 2026: the empty line stood above "Pause my plan" for the whole visit, as a wide gap.
    expect(at({ shown: 'kept', buttonsKept: true })).toEqual({ card: 'real', ageLine: 'none' });
    expect(at({ shown: 'fresh', answered: true, lineKept: true, buttonsKept: true }).ageLine).toBe('none');
    expect(at({ shown: 'kept', buttonsKept: true, answered: true, offline: true }).ageLine).toBe('inButtons');
    expect(at({ shown: 'kept', buttonsKept: true, sinceAskMs: AGE_LINE_MS }).ageLine).toBe('inButtons');
    // Negative: an old copy never stands there without its age.
    expect(at({ shown: 'kept', buttonsKept: true, freshCopy: false }).ageLine).toBe('inButtons');
  });
  it('the empty place is as high as the words: two lines for the long one', () => {
    const now = 1_766_000_000_000;
    const clock = () => '10:42 pm';
    expect(ageRoom(keptLine(now, now, clock)).split('\n')).toHaveLength(1);
    expect(ageRoom(keptLine(now - 2 * 86_400_000, now, clock)).split('\n')).toHaveLength(2);
    expect(ageRoom(keptLine(now, now, clock)).trim()).toBe('');
  });
});

describe('the parts that act: pause and renew, the report, the payment', () => {
  it('never on a kept copy, whatever its age', () => {
    for (const pass of [true, false]) expect(membershipPanels({ shown: 'kept', member: true, pass })).toEqual({ plan: false, report: false, pay: false });
  });
  it('on the answer of the gym: all three; a pass has no plan to renew; no member, no part', () => {
    expect(membershipPanels({ shown: 'fresh', member: true, pass: false })).toEqual({ plan: true, report: true, pay: true });
    expect(membershipPanels({ shown: 'fresh', member: true, pass: true })).toEqual({ plan: false, report: true, pay: true });
    expect(membershipPanels({ shown: 'fresh', member: false, pass: false })).toEqual({ plan: false, report: false, pay: false });
    expect(membershipPanels({ shown: 'nothing', member: false, pass: false })).toEqual({ plan: false, report: false, pay: false });
  });
  it('the card draws each of them only when that rule says so', () => {
    const c = readFileSync(path.resolve(__dirname, '../../src/shop/MembershipCard.tsx'), 'utf8');
    for (const [part, tag] of [['plan', 'PlanRequestPanel'], ['report', 'GymReportPanel'], ['pay', 'MembershipPayPanel']]) {
      expect(c.split(`<${tag}`), tag).toHaveLength(2);
      expect(c, tag).toMatch(new RegExp(`\\{shown\\.answer\\.ok && panels\\.${part} \\? <${tag}`));
    }
    expect(c).toMatch(/const shownKind = shown == null \? 'nothing' : shown\.keptAt != null \? 'kept' : 'fresh';/);
  });
});
