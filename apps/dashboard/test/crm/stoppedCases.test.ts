/**
 * F658: the rule of the list "Stopped coming" and the rule of the daily alert (supabase/migrations/0230) stay equal.
 * This test holds supabase/tests/stopped-coming-cases.json equal to the admin app's rule; supabase/tests/0230 holds the
 * database equal to the same file. When you change the rule: change 0230's `_stopped_members` in a new migration too, then
 * take the new file from apps/dashboard/test/.out (CI keeps it as "stopped-coming-cases").
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { allCases, answer, asFile, FEW, madeUpGyms, NAMED } from './stoppedCases';

const FILE = join(__dirname, '../../../../supabase/tests/stopped-coming-cases.json');
const OUT = join(__dirname, '../.out');

describe('the gyms that hold the list and the daily alert equal', () => {
  it.each(NAMED)('%s', (name, members, onTheList) => {
    expect(answer({ name, members }).stopped.includes('m')).toBe(onTheList);
  });

  it.each(FEW)('%s', (name, members, ids) => {
    expect(answer({ name, members }).stopped).toEqual(ids);
  });

  it('the made-up gyms have both answers, many times', () => {
    const all = madeUpGyms(200).map(answer);
    const named = all.filter((c) => c.stopped.length > 0).length;
    expect(named).toBeGreaterThan(60);
    expect(all.length - named).toBeGreaterThan(30);
  });

  it('the file of the database test is the answer of the rule today', () => {
    const now = asFile(allCases());
    let saved = '';
    try {
      saved = readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');
    } catch {
      // No file yet: the text below says what to do.
    }
    if (saved !== now) {
      mkdirSync(OUT, { recursive: true });
      writeFileSync(join(OUT, 'stopped-coming-cases.json'), now);
    }
    expect(
      saved === now,
      'The rule of "Stopped coming" gives another answer than supabase/tests/stopped-coming-cases.json. Change the database rule (_stopped_members) in the same way, then take the new file from apps/dashboard/test/.out.',
    ).toBe(true);
  });
});
