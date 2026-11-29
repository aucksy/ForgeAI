/**
 * R-634: the QA-only read failure (lib/qaFault.ts). A store build (no 'readFail' stand-in) can never be
 * made to fail by the link; a QA build fails the armed place exactly as many times as asked, then reads.
 */
import { describe, expect, it, vi } from 'vitest';

const extra = vi.hoisted((): { qaStandIns?: string[] } => ({}));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra } } }));

import { armQaFaults, hasFaultStandIn, parseFaults, qaRead } from '../../src/lib/qaFault';

describe('qaFault', () => {
  it('reads the link list', () => {
    expect(parseFaults('calendar/day-read, add-measures/history*2,,')).toEqual([
      ['calendar/day-read', 1],
      ['add-measures/history', 2],
    ]);
    expect(parseFaults('')).toEqual([]);
  });

  it('a store build ignores the link and always reads', async () => {
    delete extra.qaStandIns;
    expect(hasFaultStandIn()).toBe(false);
    armQaFaults('profile/read');
    await expect(qaRead('profile/read', async () => 'read')).resolves.toBe('read');
  });

  it('a QA build fails the armed place as often as asked, then reads; empty clears', async () => {
    extra.qaStandIns = ['readFail'];
    armQaFaults('add-measures/history*2,calendar/day-read');
    const read = vi.fn(async () => 'read');
    await expect(qaRead('add-measures/history', read)).rejects.toThrow('QA stand-in: add-measures/history failed on purpose');
    await expect(qaRead('add-measures/history', read)).rejects.toThrow('failed on purpose');
    await expect(qaRead('add-measures/history', read)).resolves.toBe('read');
    await expect(qaRead('body/photos-read', read)).resolves.toBe('read');
    armQaFaults('');
    await expect(qaRead('calendar/day-read', read)).resolves.toBe('read');
    expect(read).toHaveBeenCalledTimes(3);
  });

  // R-691: a screen now tries a read 4 times before it shows a failure, so a test phone flow arms
  // 4 to see a failure, 8 for a Try again that fails again, and 16 for a failure that lasts through
  // Home-and-back and two Try agains. The cap was 9; it is 20 now (QA builds only).
  it('R-691: a place can be armed up to 20 times; more is cut to 20', () => {
    expect(parseFaults('profile/read*16,profile/details-read*20')).toEqual([
      ['profile/read', 16],
      ['profile/details-read', 20],
    ]);
    expect(parseFaults('add-measures/history*21')).toEqual([['add-measures/history', 20]]);
  });
});
