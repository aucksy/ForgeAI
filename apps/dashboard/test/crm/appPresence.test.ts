import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { appLine, splitAppMembers, type AppMember } from '../../src/crm/shop/logic';

// R-779 (owner, 1 Dec 2026): "if there are people who have joined the app, but not the member, I want to show that
// under the status ... and then a column to show whether they are connected in the app or not."
const app = (o: Partial<AppMember> & { memberId: string; name: string }): AppMember => ({
  phone: null,
  rosterId: null,
  joinedAt: 1_000,
  lastSeen: 2_000,
  orders: 0,
  spentP: 0 as AppMember['spentP'],
  ...o,
});

const roster = [
  { id: 'r1', phone: '+919876543210', archived: false },
  { id: 'r2', phone: '+919811111111', archived: false },
  { id: 'r3', phone: '+919822222222', archived: true },
];

describe('splitAppMembers', () => {
  it('links an app member to the list person by mobile number or by the server match', () => {
    const s = splitAppMembers(
      [app({ memberId: 'a1', name: 'Ravi', phone: '9876543210' }), app({ memberId: 'a2', name: 'Meena', rosterId: 'r2' })],
      roster,
    );
    expect(s.byRosterId.get('r1')?.memberId).toBe('a1');
    expect(s.byRosterId.get('r2')?.memberId).toBe('a2');
    expect(s.appOnly).toEqual([]);
  });

  it('keeps app members nobody on the list matches as "only in the app", newest joiner first', () => {
    const s = splitAppMembers(
      [
        app({ memberId: 'a1', name: 'Old', phone: '9000000001', joinedAt: 10 }),
        app({ memberId: 'a2', name: 'New', phone: '9000000002', joinedAt: 50 }),
        app({ memberId: 'a3', name: 'No number', joinedAt: 30 }),
      ],
      roster,
    );
    expect(s.appOnly.map((m) => m.name)).toEqual(['New', 'No number', 'Old']);
    expect(s.byRosterId.size).toBe(0);
  });

  it('a server match to a record that is not on this list does not hide the person', () => {
    const s = splitAppMembers([app({ memberId: 'a1', name: 'Gone', rosterId: 'deleted' })], roster);
    expect(s.appOnly.map((m) => m.memberId)).toEqual(['a1']);
  });

  it('gives nothing when the app list is not loaded or empty', () => {
    // R-916: the split also carries rosterOf, unconfirmed and ask; all empty here.
    for (const s of [splitAppMembers(null, roster), splitAppMembers([], [])]) {
      expect(s.byRosterId.size + s.appOnly.length + s.rosterOf.size + s.unconfirmed.size + s.ask.size).toBe(0);
    }
  });
});

describe('appLine', () => {
  const now = 2_000 + 3 * 3600_000;
  it('says when a linked person was last seen in the app', () => {
    expect(appLine(app({ memberId: 'a', name: 'x', lastSeen: 2_000 }), now)).toBe('In the app · seen 3 hours ago');
  });
  it('says "Not in the app" for a list person with no app match', () => {
    expect(appLine(undefined, now)).toBe('Not in the app');
  });
  it('says only "In the app" when the app gave no last-seen time', () => {
    expect(appLine(app({ memberId: 'a', name: 'x', lastSeen: 0 }), now)).toBe('In the app');
  });
});

// G5 review, 2 Dec 2026: an app-only row with no join date showed "Joined " and nothing after it.
describe('app-only rows: the join date', () => {
  it('shows "Joined ..." only when the app gave a join date', () => {
    const src = readFileSync(join(__dirname, '../../src/crm/ui/screens/Members.tsx'), 'utf8');
    expect(src.match(/m\.joinedAt \? t\('Joined \{when\}'/g)?.length).toBe(2);
    expect(src).not.toMatch(/\{t\('Joined \{when\}', \{ when: timeAgo\(m\.joinedAt, now\) \}\)\}/);
  });
});
