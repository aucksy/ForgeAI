/** F658 (R-1415): the rules of the calm Today page (src/crm/logic/todayCalm.ts). */
import { describe, expect, it } from 'vitest';

import { firstLines, namesLine, quietJoins, slotOfAnchor, SLOT_ANCHOR, SLOTS, stoppedWords } from '../../src/crm/logic/todayCalm';
import type { AttendanceProfile, RiskBand } from '../../src/crm/logic/attendance';

const lines = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `l${i + 1}` }));
const ids = (x: { shown: { id: string }[] }) => x.shown.map((l) => l.id);

describe('firstLines: 3 lines first, so "Stopped coming" is on the first phone screen', () => {
  it('shows all when there are 4 or fewer: "Show 1 more" would cost the room of the line', () => {
    expect(firstLines(lines(4), false, null)).toMatchObject({ more: 0 });
    expect(ids(firstLines(lines(4), false, null))).toHaveLength(4);
    expect(ids(firstLines(lines(5), false, null))).toHaveLength(3);
  });
  it('shows 3 of 7, and says how many more', () => {
    const r = firstLines(lines(7), false, null);
    expect(ids(r)).toEqual(['l1', 'l2', 'l3']);
    expect(r.more).toBe(4);
  });
  it('a line that is open shows also from behind "Show more" (an alert opened it)', () => {
    const r = firstLines(lines(7), false, 'l6');
    expect(ids(r)).toEqual(['l1', 'l2', 'l3', 'l6']);
    expect(r.more).toBe(3);
  });
  it('"Show more" shows them all', () => {
    expect(firstLines(lines(7), true, null).more).toBe(0);
    expect(ids(firstLines(lines(7), true, null))).toHaveLength(7);
  });
});

describe('namesLine: the people behind a line', () => {
  it('one: the full name', () => expect(namesLine(['Asha Verma'])).toEqual({ key: '{name}', vars: { name: 'Asha Verma' } }));
  it('two: first names, or full names when they are the same', () => {
    expect(namesLine(['Asha Verma', 'Om Rao'])).toEqual({ key: '{a} and {b}', vars: { a: 'Asha', b: 'Om' } });
    expect(namesLine(['Asha Verma', 'Asha Rao'])).toEqual({ key: '{a} and {b}', vars: { a: 'Asha Verma', b: 'Asha Rao' } });
  });
  it('more: two names and the number', () => expect(namesLine(['Asha Verma', 'Om Rao', 'Ravi K', 'Neha S'])).toEqual({ key: '{names} and {n} more', vars: { names: 'Asha, Om', n: 2 } }));
  it('says nothing when a name is not known: a wrong number of names is worse than none', () => {
    expect(namesLine([])).toBeNull();
    expect(namesLine(['Asha', ''])).toBeNull();
    expect(namesLine(['Asha', null])).toBeNull();
  });
});

const profile = (p: Partial<AttendanceProfile>): AttendanceProfile =>
  ({ daysSinceVisit: null, medianGapDays: null, totalVisitsN: 0, tenureDays: 100, ...p }) as AttendanceProfile;
const words = (band: RiskBand, p: Partial<AttendanceProfile>) => stoppedWords({ band, profile: profile(p) });

describe('stoppedWords: days away and what is usual', () => {
  it('Meera, 8 days, usually every 2 days', () =>
    expect(words('slipping', { daysSinceVisit: 8, medianGapDays: 2, totalVisitsN: 40 })).toEqual({ isNew: false, say: { key: '{n} days away. Usually comes every {gap} days.', vars: { n: 8, gap: 2 } } }));
  it('a daily member', () =>
    expect(words('slipping', { daysSinceVisit: 7, medianGapDays: 1, totalVisitsN: 40 }).say).toEqual({ key: '{n} days away. Usually comes every day.', vars: { n: 7 } }));
  it('no habit known', () => expect(words('gone_quiet', { daysSinceVisit: 37, totalVisitsN: 2 }).say).toEqual({ key: '{n} days away.', vars: { n: 37 } }));
  it('never checked in, joined long ago: not new', () =>
    expect(words('gone_quiet', { tenureDays: 45 })).toEqual({ isNew: false, say: { key: 'Joined {n} days ago. Never checked in.', vars: { n: 45 } } }));
  it('a new member did not stop: "New", with their visits', () => {
    expect(words('settling_in', { tenureDays: 12 })).toEqual({ isNew: true, say: { key: 'Joined {n} days ago. No visit yet.', vars: { n: 12 } } });
    expect(words('settling_in', { tenureDays: 21, totalVisitsN: 1, daysSinceVisit: 9 })).toEqual({ isNew: true, say: { key: 'Only 1 visit in {n} days.', vars: { n: 21 } } });
    expect(words('settling_in', { tenureDays: 21, totalVisitsN: 2, daysSinceVisit: 9 }).say).toEqual({ key: 'Only {v} visits in {n} days.', vars: { v: 2, n: 21 } });
  });
});

describe('the places of the request cards', () => {
  it('each place is found again by its id', () => {
    for (const k of SLOTS) expect(slotOfAnchor(SLOT_ANCHOR[k])).toBe(k);
    expect(slotOfAnchor('needs-something')).toBeNull();
  });
  it('no enquiries: no quiet line', () => expect(quietJoins(null, '2026-12-29')).toEqual({ trials: 0, later: 0 }));
});
