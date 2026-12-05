import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  APP_UNCONFIRMED_LINE,
  appLine,
  nameKey,
  sameNameOnList,
  splitAppMembers,
  type AppMember,
  type RosterForApp,
} from '../../src/crm/shop/logic';

// R-916 (owner approved the board Sat 5 Dec 2026 ~17:40 IST: "Yes, build it"). An app member with no confirmed number
// can be added to the list from their row, and then shows as ONE person. The desk's note never reaches the app.
const app = (o: Partial<AppMember> & { memberId: string; name: string }): AppMember => ({
  phone: null,
  rosterId: null,
  joinedAt: 1_000,
  lastSeen: 2_000,
  orders: 0,
  spentP: 0 as AppMember['spentP'],
  ...o,
});
const person = (o: Partial<RosterForApp> & { id: string }): RosterForApp => ({
  phone: '+919800000000',
  archived: false,
  fullName: 'Someone Else',
  createdAt: 100,
  ...o,
});

describe('R-916: the desk note shows an unconfirmed app entry as one person', () => {
  it('an app entry with no confirmed number shows as the list person the desk added it as', () => {
    const s = splitAppMembers(
      [app({ memberId: 'a1', name: 'Seeta Pahuja' })],
      [person({ id: 'r1', phone: '+919811155210', fullName: 'Seeta Pahuja', appMemberId: 'a1' })],
    );
    expect(s.byRosterId.get('r1')?.memberId).toBe('a1');
    expect(s.appOnly).toEqual([]);
    expect(s.unconfirmed.has('r1')).toBe(true);
    expect(s.rosterOf.get('a1')).toBe('r1');
  });

  it('an archived list person keeps the note, so the app row does not come back (R3c)', () => {
    const s = splitAppMembers([app({ memberId: 'a1', name: 'Seeta' })], [person({ id: 'r1', archived: true, appMemberId: 'a1' })]);
    expect(s.appOnly).toEqual([]);
    expect(s.rosterOf.get('a1')).toBe('r1');
  });

  it('two list people holding the same note: the oldest shows it', () => {
    const s = splitAppMembers(
      [app({ memberId: 'a1', name: 'Seeta' })],
      [person({ id: 'new', createdAt: 500, appMemberId: 'a1' }), person({ id: 'old', createdAt: 50, phone: '+919811111111', appMemberId: 'a1' })],
    );
    expect(s.rosterOf.get('a1')).toBe('old');
    expect(s.byRosterId.has('new')).toBe(false);
  });

  it('a confirmed number that matches: joined as before, not "number not confirmed"', () => {
    const s = splitAppMembers(
      [app({ memberId: 'a1', name: 'Seeta', phone: '+919811155210' })],
      [person({ id: 'r1', phone: '+919811155210', appMemberId: 'a1' })],
    );
    expect(s.rosterOf.get('a1')).toBe('r1');
    expect(s.unconfirmed.size).toBe(0);
  });

  it('a confirmed number that differs from the noted person: back on its own row, and the row asks (R3b)', () => {
    const s = splitAppMembers(
      [app({ memberId: 'a1', name: 'Seeta Pahuja', phone: '+919811155201' })],
      [person({ id: 'r1', phone: '+919811155210', fullName: 'Seeta Pahuja', appMemberId: 'a1' })],
    );
    expect(s.appOnly.map((m) => m.memberId)).toEqual(['a1']);
    expect(s.ask.get('a1')).toEqual({ kind: 'other-number', rosterId: 'r1' });
    expect(s.byRosterId.has('r1')).toBe(false);
  });

  it('a confirmed different number never asks about an ARCHIVED noted person (review C2)', () => {
    const s = splitAppMembers(
      [app({ memberId: 'a1', name: 'Seeta Pahuja', phone: '+919811155201' })],
      [person({ id: 'r1', phone: '+919811155210', fullName: 'Seeta Pahuja', archived: true, appMemberId: 'a1' })],
    );
    expect(s.ask.size).toBe(0);
    expect(s.appOnly.map((m) => m.memberId)).toEqual(['a1']);
  });

  it('a real match wins: the noted list person already matched another app entry by number', () => {
    const s = splitAppMembers(
      [app({ memberId: 'real', name: 'Seeta', phone: '+919811155210' }), app({ memberId: 'a1', name: 'Seeta' })],
      [person({ id: 'r1', phone: '+919811155210', appMemberId: 'a1' })],
    );
    expect(s.byRosterId.get('r1')?.memberId).toBe('real');
    expect(s.appOnly.map((m) => m.memberId)).toEqual(['a1']);
    expect(s.unconfirmed.size).toBe(0);
  });

  it('the App column says "In the app · number not confirmed" for that one row', () => {
    expect(APP_UNCONFIRMED_LINE).toBe('In the app · number not confirmed');
    expect(appLine(app({ memberId: 'a', name: 'x' }), 3_000, true)).toBe(APP_UNCONFIRMED_LINE);
    expect(appLine(app({ memberId: 'a', name: 'x', lastSeen: 0 }), 3_000)).toBe('In the app');
  });
});

describe('R-916 (F322): same full name on the list', () => {
  const roster = [
    person({ id: 'd1', fullName: 'Digvijay Singh', phone: '+919811118608' }),
    person({ id: 'k1', fullName: 'Kiran Rao', phone: '+919811100001' }),
    person({ id: 'k2', fullName: 'kiran  rao', phone: '+919811100002' }),
    person({ id: 'x1', fullName: 'Asha Verma', phone: '+919811100003', archived: true }),
  ];

  it('ONE live list person with the same full name: the row asks, ignoring case and extra spaces', () => {
    const s = splitAppMembers([app({ memberId: 'a1', name: '  digvijay   SINGH ' })], roster);
    expect(s.ask.get('a1')).toEqual({ kind: 'same-name', rosterId: 'd1' });
    expect(s.appOnly.map((m) => m.memberId)).toEqual(['a1']);
  });

  it('never asks for two matches, a first name only, an archived person, or a confirmed number', () => {
    const s = splitAppMembers(
      [
        app({ memberId: 'two', name: 'Kiran Rao' }),
        app({ memberId: 'first', name: 'Digvijay' }),
        app({ memberId: 'arch', name: 'Asha Verma' }),
        app({ memberId: 'proven', name: 'Digvijay Singh', phone: '+919899999999' }),
      ],
      roster,
    );
    expect(s.ask.size).toBe(0);
  });

  it('never asks again after "Not the same person", nor for a list person who already has an app entry', () => {
    const marked = splitAppMembers([app({ memberId: 'a1', name: 'Digvijay Singh' })], [person({ id: 'd1', fullName: 'Digvijay Singh', notSameAppMembers: ['a1'] })]);
    expect(marked.ask.size).toBe(0);
    const taken = splitAppMembers(
      [app({ memberId: 'a1', name: 'Digvijay Singh' }), app({ memberId: 'a2', name: 'D', phone: '+919811118608' })],
      [person({ id: 'd1', fullName: 'Digvijay Singh', phone: '+919811118608' })],
    );
    expect(taken.ask.size).toBe(0);
    const noted = splitAppMembers([app({ memberId: 'a1', name: 'Digvijay Singh' })], [person({ id: 'd1', fullName: 'Digvijay Singh', appMemberId: 'other' })]);
    expect(noted.ask.size).toBe(0);
  });

  it('the add form check (R2b) finds the one live person with that name', () => {
    expect(sameNameOnList('Digvijay singh', roster)?.id).toBe('d1');
    expect(sameNameOnList('Kiran Rao', roster)).toBeNull();
    expect(sameNameOnList('', roster)).toBeNull();
    expect(nameKey('  A   b ')).toBe('a b');
  });
});

describe('R-916: the screens use it (source checks)', () => {
  const read = (p: string) => readFileSync(join(__dirname, '../../src/crm', p), 'utf8');

  it('no loop: a tap on an app entry with no confirmed number opens "Add member" with the name and the app entry', () => {
    const members = read('ui/screens/Members.tsx');
    expect(members).not.toMatch(/navigate\(`\/members\/app\/find\//);
    expect(members).toMatch(/prefillNextAdd\(\{ fullName: m\.name, fromAppMember: m\.memberId \}\)/);
    const tab = read('shop/AppMembers.tsx');
    expect(tab).not.toMatch(/if \(unchecked\) return navigate\('\/members'\)/);
    expect(tab).toMatch(/splitAppMembers\(/);
    expect(tab).not.toMatch(/APP_MEMBER_WORDS/);
  });

  it('the add form stores the app entry on the new list person, and says what to do (W2, W18-W20)', () => {
    const form = read('ui/forms/MemberFormSheet.tsx');
    expect(form).toMatch(/appMemberId: initial\?\.fromAppMember/);
    expect(form).toContain('joined in the MettleUp app but has not confirmed their mobile number. Ask them for their number and type it here. When you save, they show as one person in your member list.');
    expect(form).toContain('Someone named {name} is already on your list.');
    expect(form).toContain('Their number on your list is {phone}. If this is the same person, open their page instead of adding them again.');
  });

  it('the row questions and the member page note carry the approved words', () => {
    const all = read('ui/AppMemberNote.tsx');
    for (const w of [
      'Is this the {name} on your list?',
      'The person on your list has the mobile number {phone}. Check with them at the desk before you tap “Yes, same person”.',
      'Yes, same person',
      'Not the same person',
      '{name} now shows as one person in your member list. Their plan shows in their MettleUp app after they confirm their number at the desk.',
      'This person confirmed {app} in their app, but your list has {list} for that name. Ask them at the desk which number is theirs.',
      'Use the app’s number',
      'Number not confirmed in the app',
      '{name}’s plan will show in their MettleUp app only after they confirm this mobile number. To do this now, ask them to scan your gym’s check-in QR code in their app and type this number. Then tap “Yes, it’s theirs” under “Numbers to confirm”.',
      'Remind on WhatsApp',
      'Not the same person? Separate them',
      'Separate {name} from the app entry?',
    ]) expect(all).toContain(w);
  });

  it('the member type keeps both notes inside the member record (no database change)', () => {
    const types = read('types.ts');
    expect(types).toMatch(/appMemberId\?: string \| null;/);
    expect(types).toMatch(/notSameAppMembers\?: string\[\] \| null;/);
  });
});
