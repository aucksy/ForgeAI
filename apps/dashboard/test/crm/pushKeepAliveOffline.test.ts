/**
 * R-1097 1b review fix (finding 3): an offline open, or a network error, must not count toward E23's "2 starts in a
 * row", so two offline opens never show "Alerts are off for this device." A real failure still counts.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/crm/shop/api', () => ({ call: vi.fn() }));
vi.mock('../../src/lib/demoLock', () => ({ isDemoLocked: () => false }));

import { isNetworkError, keepPushAlive, pushLostLine, readPushMarker, setPushMarker, type KeepAliveEnv } from '../../src/crm/logic/pushKeepAlive';

const SIGN_IN = 'session-key-of-sunita-0000000001';
const GYM = 'gym-1';
const EP = 'https://fcm.googleapis.com/fcm/send/old-address-0001';

function memStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

function env(store: ReturnType<typeof memStore>, over: Partial<KeepAliveEnv>): KeepAliveEnv {
  return {
    support: () => 'yes',
    permission: () => 'granted',
    webKey: async () => {
      throw new TypeError('Failed to fetch');
    },
    current: async () => null,
    subscribe: async () => {
      throw new Error('not reached');
    },
    isOn: async () => false,
    save: async () => undefined,
    store,
    ...over,
  };
}

const lostLine = (store: ReturnType<typeof memStore>) =>
  pushLostLine({ support: 'yes', marker: readPushMarker(store), fits: true, permission: 'granted' });

describe('the keep-alive does not count offline opens', () => {
  it('two opens while the browser says offline: no fail counted, no "Alerts are off" line', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const store = memStore();
    setPushMarker(SIGN_IN, GYM, EP, store);
    const e = env(store, { online: () => false, webKey: async () => { throw new Error('the server said no'); } });
    expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, e)).toBe('failed');
    expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, e)).toBe('failed');
    expect(readPushMarker(store)?.fails).toBe(0);
    expect(lostLine(store)).toBeNull();
    warn.mockRestore();
  });

  it('two network errors (fetch TypeError "Failed to fetch") while navigator says online: not counted', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const store = memStore();
    setPushMarker(SIGN_IN, GYM, EP, store);
    const e = env(store, { online: () => true });
    await keepPushAlive({ key: SIGN_IN, gymId: GYM }, e);
    await keepPushAlive({ key: SIGN_IN, gymId: GYM }, e);
    expect(readPushMarker(store)?.fails).toBe(0);
    expect(lostLine(store)).toBeNull();
    warn.mockRestore();
  });

  it('a real failure while online still counts, and two show the line', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const store = memStore();
    setPushMarker(SIGN_IN, GYM, EP, store);
    const e = env(store, { online: () => true, webKey: async () => { throw new Error('the server said no'); } });
    await keepPushAlive({ key: SIGN_IN, gymId: GYM }, e);
    await keepPushAlive({ key: SIGN_IN, gymId: GYM }, e);
    expect(readPushMarker(store)?.fails).toBe(2);
    expect(lostLine(store)).toBe('off');
    warn.mockRestore();
  });

  it('isNetworkError: the browsers\' network words, not a code bug', () => {
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkError(new TypeError('NetworkError when attempting to fetch resource.'))).toBe(true);
    expect(isNetworkError(new TypeError('Load failed'))).toBe(true);
    expect(isNetworkError({ message: 'TypeError: Failed to fetch' })).toBe(true);
    expect(isNetworkError(new TypeError("Cannot read properties of undefined (reading 'load')"))).toBe(false);
    expect(isNetworkError(new Error('offline'))).toBe(false);
    expect(isNetworkError(null)).toBe(false);
  });
});
