/**
 * R-1145: why a call got no answer (src/lib/noAnswer.ts). 'offline' only when the phone says so for sure.
 * The last case waits for the real limit of one second.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ fetch: (async () => ({ isConnected: true })) as () => Promise<unknown> }));
vi.mock('@react-native-community/netinfo', () => ({ default: { fetch: () => h.fetch() } }));

import { whyNoAnswer } from '@/lib/noAnswer';

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

describe('why a call got no answer', () => {
  it('the phone says that it has no internet: offline', async () => {
    h.fetch = async () => ({ isConnected: false, isInternetReachable: false });
    expect(await whyNoAnswer()).toBe('offline');
    h.fetch = async () => ({ isConnected: true, isInternetReachable: false });
    expect(await whyNoAnswer()).toBe('offline');
  });

  it('connected, or not known: no answer', async () => {
    h.fetch = async () => ({ isConnected: true, isInternetReachable: true });
    expect(await whyNoAnswer()).toBe('noAnswer');
    h.fetch = async () => ({ isConnected: null, isInternetReachable: null });
    expect(await whyNoAnswer()).toBe('noAnswer');
    expect(warn).not.toHaveBeenCalled();
  });

  it('after a long wait only "on no network" counts: a network with no internet is no answer', async () => {
    h.fetch = async () => ({ isConnected: false, isInternetReachable: false });
    expect(await whyNoAnswer(true)).toBe('offline');
    h.fetch = async () => ({ isConnected: true, isInternetReachable: false });
    expect(await whyNoAnswer(true)).toBe('noAnswer');
    h.fetch = async () => ({ isConnected: null, isInternetReachable: null });
    expect(await whyNoAnswer(true)).toBe('noAnswer');
    expect(warn).not.toHaveBeenCalled();
  });

  it('the phone cannot say it: no answer, with a log line, and no throw', async () => {
    h.fetch = async () => {
      throw new Error('no such part');
    };
    expect(await whyNoAnswer()).toBe('noAnswer');
    expect(warn).toHaveBeenCalledWith('[net] state not read', expect.any(Error));
  });

  it('the phone never says it: no answer after the limit', async () => {
    h.fetch = () => new Promise(() => undefined);
    const from = Date.now();
    expect(await whyNoAnswer()).toBe('noAnswer');
    // The limit is one second; the room above it is for a slow test computer.
    expect(Date.now() - from).toBeLessThan(10_000);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
