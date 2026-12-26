/** R-1244: a member under 18 at the desk: when the box shows, when it must be filled, and what the record keeps. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { HINGLISH } from '../../src/crm/lang/hinglish';
import { birthDateNeedsYes, GUARDIAN_WORDS, guardianName, guardianPatch, guardianState, isUnder18 } from '../../src/crm/logic/guardian';

const TODAY = '2026-12-24';
const CHILD = '2010-05-10';
const ADULT = '1990-05-10';
const YES = { name: 'Sunita Rao', on: '2026-12-01', by: 'Meera' };
const state = (o: { dob: string; name?: string; old?: { dob: string | null; guardian: typeof YES | null } | null; today?: string }) =>
  guardianState({ dob: o.dob, old: o.old ?? null, name: o.name ?? '', today: o.today ?? TODAY, by: 'Desk Two' });

describe('isUnder18', () => {
  it('17 years and 364 days: yes. On the 18th birthday: no', () => {
    expect(isUnder18('2008-12-25', TODAY)).toBe(true);
    expect(isUnder18('2008-12-24', TODAY)).toBe(false);
    expect(isUnder18('2008-12-23', TODAY)).toBe(false);
  });

  it('born on 29 February: 18 on 1 March', () => {
    expect(isUnder18('2008-02-29', '2026-02-28')).toBe(true);
    expect(isUnder18('2008-02-29', '2026-03-01')).toBe(false);
  });

  it('no date, a wrong date or a future date: no', () => {
    for (const d of ['', null, undefined, '2010-02-30', '10/05/2010', '2027-01-01']) expect(isUnder18(d, TODAY), String(d)).toBe(false);
  });
});

describe('guardianName', () => {
  it('needs two letters, in any script; keeps 80 at most', () => {
    expect(guardianName('  Sunita   Rao ')).toBe('Sunita Rao');
    expect(guardianName('सुनीता')).toBe('सुनीता');
    for (const n of ['', ' ', '.', 'S', '12', '- -']) expect(guardianName(n), n).toBe('');
    expect(guardianName('a'.repeat(200))).toHaveLength(80);
  });
});

describe('a new member', () => {
  it('18 or over, or no birth date: no box, nothing kept', () => {
    for (const dob of ['', ADULT]) expect(state({ dob, name: 'Sunita Rao' })).toEqual({ show: false, required: false, value: null, wrong: false });
  });

  it('under 18 with a name: the name, the day and who asked', () => {
    expect(state({ dob: CHILD, name: ' Sunita  Rao ' })).toEqual({
      show: true, required: true, value: { name: 'Sunita Rao', on: TODAY, by: 'Desk Two' }, wrong: false,
    });
  });

  it('under 18 with an empty box, or "." as a name: the save stops', () => {
    for (const name of ['', '.', 'S']) expect(state({ dob: CHILD, name })).toEqual({ show: true, required: true, value: null, wrong: true });
  });
});

describe('an edit', () => {
  const withYes = { dob: CHILD, guardian: YES };
  const noYes = { dob: CHILD, guardian: null };

  it('under 18 before and now, the name not changed: the old yes, also after the date moved to another one under 18', () => {
    expect(state({ dob: CHILD, name: YES.name, old: withYes })).toEqual({ show: true, required: false, value: YES, wrong: false });
    expect(state({ dob: '2010-05-11', name: YES.name, old: withYes }).value).toEqual(YES);
  });

  it('a new name: a new yes', () => {
    expect(state({ dob: CHILD, name: 'Anil Rao', old: withYes }).value).toEqual({ name: 'Anil Rao', on: TODAY, by: 'Desk Two' });
  });

  it('the box emptied: no yes, and the save goes on', () => {
    expect(state({ dob: CHILD, name: '', old: withYes })).toEqual({ show: true, required: false, value: null, wrong: false });
  });

  it('still works: an old member under 18 with nobody asked is saved with an empty box', () => {
    expect(state({ dob: CHILD, old: noYes })).toEqual({ show: true, required: false, value: null, wrong: false });
  });

  it('"." is no name: the same error, never a quiet save', () => {
    expect(state({ dob: CHILD, name: '.', old: withYes })).toMatchObject({ value: null, wrong: true });
  });

  it('no date or an adult date before, under 18 now: the name must be typed', () => {
    for (const dob of [null, ADULT]) {
      expect(state({ dob: CHILD, old: { dob, guardian: null } })).toEqual({ show: true, required: true, value: null, wrong: true });
      expect(state({ dob: CHILD, name: 'Anil Rao', old: { dob, guardian: null } }).value).toEqual({ name: 'Anil Rao', on: TODAY, by: 'Desk Two' });
    }
    // An old yes with the same name stays as it is.
    expect(state({ dob: CHILD, name: YES.name, old: { dob: null, guardian: YES } })).toMatchObject({ required: true, value: YES, wrong: false });
  });

  it('the same date, now 18 by age: no box, the yes stays', () => {
    expect(state({ dob: CHILD, name: YES.name, old: withYes, today: '2029-01-01' })).toEqual({ show: false, required: false, value: YES, wrong: false });
  });

  it('the date corrected by one day at 19: the yes stays, they were under 18 on its day', () => {
    expect(state({ dob: '2010-05-11', name: YES.name, old: withYes, today: '2029-06-01' }).value).toEqual(YES);
  });

  it('the date changed to an adult one: the box goes and no yes is kept', () => {
    expect(state({ dob: ADULT, name: YES.name, old: withYes })).toEqual({ show: false, required: false, value: null, wrong: false });
  });

  it('the date emptied: the yes stays', () => {
    expect(state({ dob: '', name: YES.name, old: withYes }).value).toEqual(YES);
  });
});

describe('guardianPatch: what an edit sends', () => {
  it('two desks with the same form open: the second one changed only the number and sends no guardian, so the yes stays', () => {
    const opened = { dob: CHILD, name: '', guardian: null };
    const second = guardianPatch(opened, { dob: CHILD, name: '', value: null });
    expect('guardian' in second).toBe(false);
    expect({ guardian: YES, ...second }).toEqual({ guardian: YES });
  });

  it('the name or the birth date changed: it sends what is kept now, also "none"', () => {
    expect(guardianPatch({ dob: CHILD, name: '', guardian: null }, { dob: CHILD, name: YES.name, value: YES })).toEqual({ guardian: YES });
    expect(guardianPatch({ dob: CHILD, name: YES.name, guardian: YES }, { dob: CHILD, name: '', value: null })).toEqual({ guardian: null });
    expect(guardianPatch({ dob: CHILD, name: YES.name, guardian: YES }, { dob: ADULT, name: YES.name, value: null })).toEqual({ guardian: null });
  });

  it('an old form that opened with no yes and changed only the birth date sends no guardian: the yes of the other desk stays', () => {
    const sent = guardianPatch({ dob: CHILD, name: '', guardian: null }, { dob: '2011-01-02', name: '', value: null });
    expect('guardian' in sent).toBe(false);
  });

  it('the birth date changed and the yes is the same one: no guardian key', () => {
    expect(guardianPatch({ dob: CHILD, name: YES.name, guardian: YES }, { dob: '2011-01-02', name: YES.name, value: YES })).toEqual({});
  });
});

describe('the words and the form', () => {
  it('every line has its Hinglish', () => {
    expect(Object.values(GUARDIAN_WORDS).filter((w) => !(w in HINGLISH))).toEqual([]);
  });

  it('the rule is in the form only: a stop in validateMember or in the store would stop a whole import', () => {
    const read = (p: string) => readFileSync(fileURLToPath(new URL(`../../src/crm/${p}`, import.meta.url)), 'utf8');
    expect(read('ui/forms/MemberFormSheet.tsx')).toContain('guardianState(');
    for (const p of ['logic/members.ts', 'data/local.ts', 'data/cloud.ts']) expect(read(p), p).not.toMatch(/guardianState|isUnder18/);
  });
});

describe('birthDateNeedsYes: "Same person" with a typed birth date', () => {
  const yes = { name: 'Sunita Rao', on: '2026-10-17', by: 'Ramesh Sharma' };
  it('under 18 and no yes in the record: not saved', () => {
    expect(birthDateNeedsYes({ guardian: null }, '2010-05-10', '2026-10-17')).toBe(true);
    expect(birthDateNeedsYes({}, '2010-05-10', '2026-10-17')).toBe(true);
  });
  it('an adult date, no date, or a yes in the record: saved as before', () => {
    expect(birthDateNeedsYes({}, '1990-05-10', '2026-10-17')).toBe(false);
    expect(birthDateNeedsYes({}, null, '2026-10-17')).toBe(false);
    expect(birthDateNeedsYes({ guardian: yes }, '2010-05-10', '2026-10-17')).toBe(false);
  });
});
