/**
 * R-1281 (TF-318, run 51687092379): a phone part that starts just before midnight reads two different days, so the
 * runner waits for the new day first. This runs the runner's own sum in bash, and checks that every part asks it.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const sh = readFileSync(join(__dirname, '../../qa/run-device-qa.sh'), 'utf8').replace(/\r\n/g, '\n');
const body = (name: string): string => {
  const from = sh.indexOf(`\n${name}() {`);
  return from < 0 ? '' : sh.slice(from + 1, sh.indexOf('\n}\n', from) + 3);
};
const wait = (clock: string): string =>
  spawnSync('bash', ['-c', `${body('midnight_wait_secs')}midnight_wait_secs "$1"`, 'sum', clock], { encoding: 'utf8' }).stdout.trim();

describe('a phone part never crosses midnight', () => {
  it('waits when the phone has less than 10 minutes of its day left', () => {
    expect(wait('23 59 50')).toBe('30');
    expect(wait('23 50 01')).toBe('619');
  });
  it('starts at once at every other time, also with a leading zero', () => {
    expect(wait('23 50 00')).toBe('0');
    expect(wait('00 00 00')).toBe('0');
    expect(wait('08 09 09')).toBe('0');
  });
  it('starts at once when the phone gives no time', () => {
    expect(wait('')).toBe('0');
    expect(wait('error: no devices')).toBe('0');
  });
  it('both kinds of part ask before they start', () => {
    expect(body('oldpart_begin')).toMatch(/\n {2}qa_midnight_wait\n/);
    const upart = body('upart');
    expect(upart.indexOf('qa_midnight_wait')).toBeGreaterThan(0);
    expect(upart.indexOf('qa_midnight_wait')).toBeLessThan(upart.indexOf('gate part'));
  });
});
