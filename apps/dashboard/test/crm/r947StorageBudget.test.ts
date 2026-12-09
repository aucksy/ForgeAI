/**
 * R-947 (family D-14): the desk browser reads how much room it has left BEFORE anything is lost.
 * Readings only: the desk banner's words wait for the owner's yes on a Claude Design picture.
 */
import { describe, expect, it } from 'vitest';

import { BROWSER_FREE_WARN_BYTES, LOCAL_GYM_WARN_CHARS, browserFreeLevel, localGymLevel, readBrowserFree } from '../../src/crm/data/storageBudget';

const MB = 1024 * 1024;

describe('R-947: free space on the desk browser', () => {
  it('measures free DISK (allowance minus what is used), warns under 200 MB', () => {
    expect(BROWSER_FREE_WARN_BYTES).toBe(200 * MB);
    expect(browserFreeLevel({ quota: 2000 * MB, usage: 100 * MB })).toBe('ok');
    expect(browserFreeLevel({ quota: 1000 * MB, usage: 850 * MB })).toBe('warn');
    // A big allowance mostly used is still fine while 200 MB or more is left.
    expect(browserFreeLevel({ quota: 10000 * MB, usage: 9000 * MB })).toBe('ok');
  });

  it('an answer it cannot trust is "unknown", never a false warning', () => {
    expect(browserFreeLevel(null)).toBe('unknown');
    expect(browserFreeLevel({ quota: undefined, usage: 5 })).toBe('unknown');
    expect(browserFreeLevel({ quota: 0, usage: 0 })).toBe('unknown');
  });

  it('reads the browser, and a browser without the reading answers null', async () => {
    expect(await readBrowserFree({ estimate: async () => ({ quota: 500 * MB, usage: 400 * MB }) })).toEqual({ quota: 500 * MB, usage: 400 * MB });
    expect(await readBrowserFree(undefined)).toBeNull();
    expect(
      await readBrowserFree({
        estimate: async () => {
          throw new Error('blocked');
        },
      }),
    ).toBeNull();
  });
});

describe("R-947: a browser-only gym's 5 MB store is measured by its own size", () => {
  it('warns at 4 MB of the 5 MB', () => {
    expect(LOCAL_GYM_WARN_CHARS).toBe(4_000_000);
    expect(localGymLevel(1_000_000)).toBe('ok');
    expect(localGymLevel(4_000_000)).toBe('warn');
    expect(localGymLevel(null)).toBe('unknown');
  });
});
