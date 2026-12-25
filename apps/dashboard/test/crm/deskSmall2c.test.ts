/**
 * R-1207 (openspec desk-small-2, part B), line 20: Diet plans and Workout plans say how many members have joined in the
 * app, and nothing about who sees a plan. The real pages: e2e/desk-small-2c.spec.mjs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { emptySnapshot, LocalCrmData, memoryStore } from '../../src/crm/data/local';
import { appReachWords } from '../../src/crm/logic/appReachWords';
import { lengthBetween } from '../../src/crm/logic/importTerms';

describe('R-1207, line 4: "Undo this import" after it brought somebody back', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-24T12:00:00+05:30'));
  });
  afterEach(() => vi.useRealTimers());

  it('takes the plan and the receipt away, and the person stays on the Members list with no plan', async () => {
    let clock = 1_000;
    const db = new LocalCrmData({ store: memoryStore(), now: () => (clock += 1), seed: () => emptySnapshot(0, 'Test Gym') });
    const made = await db.createMembers([
      {
        fullName: 'Ravi Kumar', phone: '+919829050001', email: null, gender: null, dateOfBirth: null, address: null, emergencyName: null, emergencyPhone: null,
        joinedOn: '2026-01-05', photoUri: null, notes: null, archived: false, batch: null,
      },
    ] as never);
    const ravi = made[0]!;
    await db.setMemberArchived(ravi.id, true);
    const startsOn = '2026-10-17';
    const endsOn = '2026-11-16';
    const term = { planName: 'Monthly', startsOn, endsOn, priceP: 150_000, paidP: 150_000, paidOn: startsOn, length: lengthBetween(startsOn, endsOn) };
    const saved = await db.importTerms([{ phone: ravi.phone, term }], 'import-abc');
    expect(saved.cameWithPlan?.map((m) => m.id)).toEqual([ravi.id]);
    await db.setMemberArchived(ravi.id, false); // what the import does next (logic/importSave.ts)

    expect(await db.undoImport('import-abc')).toMatchObject({ members: 0, memberships: 1, payments: 1, plans: 1, more: false });
    const after = await db.load();
    expect(after.members.map((m) => [m.id, m.archived])).toEqual([[ravi.id, false]]);
    expect(after.memberships).toEqual([]);
    expect(after.payments).toEqual([]);
  });
});

describe('R-1207, line 20: how many are in the app, on the pages for plans', () => {
  it('says the count and nothing more', () => {
    expect(appReachWords(5, false, true, true)).toBe('5 members have joined your gym in the MettleUp app.');
    expect(appReachWords(1, false, true, true)).toBe('1 member has joined your gym in the MettleUp app.');
  });
  it('says when nobody has joined, and nothing while the list is not known', () => {
    expect(appReachWords(0, false, true, true)).toBe(
      'Nobody has joined your gym in the MettleUp app yet, so nobody sees this now. To bring members in, open “Invite members” (on a phone, it is under More).',
    );
    expect(appReachWords(null, false, true, true)).toBeNull();
  });
  it('the other pages keep their words', () => {
    expect(appReachWords(5)).toBe('5 members have joined your gym in the MettleUp app. They can see this.');
  });
});
