/** R-1402: is the page "Gym feed" there? One answer for each key, so the late answer of one branch never hides another's line. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const call = vi.hoisted(() => vi.fn());
vi.mock('../../src/crm/shop/api', () => ({ call }));

import { askFeedAccess, feedAccess } from '../../src/crm/shop/feedApi';

beforeEach(() => {
  call.mockReset();
});

describe('the menu line "Gym feed"', () => {
  it('a late "no" for one key leaves the answer of the other key alone', async () => {
    let late: (e: Error) => void = () => {};
    call.mockImplementation((_fn: string, a: { p_key: string }) =>
      a.p_key === 'trainer'
        ? new Promise((_ok, no) => {
            late = no;
          })
        : Promise.resolve({ on: true, posts: [] }),
    );
    const slow = askFeedAccess('trainer');
    await askFeedAccess('owner');
    expect(feedAccess('owner')).toBe('yes');
    late(new Error('NOT_ALLOWED'));
    await slow;
    expect([feedAccess('owner'), feedAccess('trainer')]).toEqual(['yes', 'no']);
  });

  it('no internet is no answer: the menu may ask again', async () => {
    call.mockRejectedValue(new Error('Failed to fetch'));
    await expect(askFeedAccess('desk')).rejects.toThrow();
    expect(feedAccess('desk')).toBe('unknown');
  });
});
