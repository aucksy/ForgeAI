/**
 * R-1097 change 1b (desk-adds-missing-member), tasks 6.2 and 6.3 (design E22, E23; F434): the admin device keeps its
 * alert address, and "Needs you" says when a device that was on is now off. Cases (a)-(i) of task 6.2 run against
 * the pure keep-alive with a pretend browser and server; the wiring is checked by its source text (build answer D).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/crm/shop/api', () => ({ call: vi.fn() }));
vi.mock('../../src/lib/demoLock', () => ({ isDemoLocked: () => false }));

import {
  keepPushAlive,
  keyTag,
  markerFits,
  pushLostLine,
  readPushMarker,
  setPushMarker,
  clearPushMarker,
  PUSH_MARKER_KEY,
  type KeepAliveEnv,
  type PushSub,
} from '../../src/crm/logic/pushKeepAlive';
import { keyBytes } from '../../src/crm/logic/webPush';

const SIGN_IN = 'session-key-of-sunita-0000000001';
const GYM = 'gym-1';
const P256 = 'B'.repeat(87);
const AUTH = 'a'.repeat(22);
const OLD_EP = 'https://fcm.googleapis.com/fcm/send/old-address-0001';
const NEW_EP = 'https://fcm.googleapis.com/fcm/send/new-address-0002';
const WEB_KEY = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const OTHER_KEY = 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM';

function memStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

function sub(endpoint: string, key: string | null = WEB_KEY): PushSub & { unsubscribe: ReturnType<typeof vi.fn> } {
  return { toJSON: () => ({ endpoint, keys: { p256dh: P256, auth: AUTH } }), serverKey: key ? keyBytes(key) : null, unsubscribe: vi.fn(async () => true) };
}

function env(over: Partial<KeepAliveEnv> & { serverHas?: string | null; now?: PushSub | null; made?: PushSub } = {}) {
  const store = over.store ?? memStore();
  const e = {
    support: vi.fn(() => 'yes' as const),
    permission: vi.fn(() => 'granted'),
    webKey: vi.fn(async () => WEB_KEY),
    current: vi.fn(async () => (over.now === undefined ? sub(OLD_EP) : over.now)),
    subscribe: vi.fn(async () => over.made ?? sub(NEW_EP)),
    isOn: vi.fn(async (_k: string, ep: string) => ep === (over.serverHas === undefined ? OLD_EP : over.serverHas)),
    save: vi.fn(async () => undefined),
    store,
    ...over,
  };
  return e;
}

const marked = (store = memStore(), signIn = SIGN_IN, gym = GYM, endpoint = OLD_EP) => {
  setPushMarker(signIn, gym, endpoint, store);
  return store;
};

describe('6.2 E22: the keep-alive', () => {
  it('(a) marker, alerts allowed, the server has no row for this address -> one save', async () => {
    const e = env({ store: marked(), serverHas: null });
    expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, e)).toBe('saved');
    expect(e.save).toHaveBeenCalledTimes(1);
    expect(e.save).toHaveBeenCalledWith(SIGN_IN, { endpoint: OLD_EP, p256dh: P256, auth: AUTH });
    expect(e.subscribe).not.toHaveBeenCalled();
  });

  it('(b) marker, the same address on the server -> no save call, one owner_web_push_on read', async () => {
    const e = env({ store: marked() });
    expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, e)).toBe('kept');
    expect(e.save).not.toHaveBeenCalled();
    expect(e.isOn).toHaveBeenCalledTimes(1);
  });

  it('(c) the address changed -> one save, the marker updated', async () => {
    const store = marked();
    const e = env({ store, now: sub(NEW_EP), serverHas: OLD_EP });
    expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, e)).toBe('saved');
    expect(e.save).toHaveBeenCalledTimes(1);
    expect(readPushMarker(store)?.endpoint).toBe(NEW_EP);
  });

  it('(d) a subscription made with an old key -> unsubscribe, subscribe, save', async () => {
    const store = marked();
    const old = sub(OLD_EP, OTHER_KEY);
    const e = env({ store, now: old, made: sub(NEW_EP) });
    expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, e)).toBe('saved');
    expect(old.unsubscribe).toHaveBeenCalledTimes(1);
    expect(e.subscribe).toHaveBeenCalledWith(WEB_KEY);
    expect(e.save).toHaveBeenCalledTimes(1);
    expect(readPushMarker(store)?.endpoint).toBe(NEW_EP);
  });

  it('(d2) no subscription at all -> subscribe, save', async () => {
    const e = env({ store: marked(), now: null, made: sub(NEW_EP), serverHas: null });
    expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, e)).toBe('saved');
    expect(e.subscribe).toHaveBeenCalledTimes(1);
    expect(e.save).toHaveBeenCalledTimes(1);
  });

  it('(e) no marker (turned off, or never on) -> nothing', async () => {
    const e = env({ serverHas: null });
    expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, e)).toBe('skip');
    const off = marked();
    clearPushMarker(off);
    const e2 = env({ store: off, serverHas: null });
    expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, e2)).toBe('skip');
    for (const x of [e, e2]) {
      expect(x.current).not.toHaveBeenCalled();
      expect(x.isOn).not.toHaveBeenCalled();
      expect(x.save).not.toHaveBeenCalled();
    }
  });

  it('(f) a marker of another sign-in or another gym (branch switch) -> nothing', async () => {
    const other = env({ store: marked(memStore(), 'another-session-key-000000000002'), serverHas: null });
    expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, other)).toBe('skip');
    const branch = env({ store: marked(memStore(), SIGN_IN, 'gym-2'), serverHas: null });
    expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, branch)).toBe('skip');
    for (const x of [other, branch]) {
      expect(x.isOn).not.toHaveBeenCalled();
      expect(x.save).not.toHaveBeenCalled();
    }
  });

  it("(g) permission 'default' or 'denied' -> no save, no prompt", async () => {
    for (const perm of ['default', 'denied']) {
      const e = env({ store: marked(), serverHas: null, permission: vi.fn(() => perm) });
      expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, e)).toBe(perm === 'denied' ? 'blocked' : 'skip');
      expect(e.subscribe).not.toHaveBeenCalled();
      expect(e.save).not.toHaveBeenCalled();
    }
    // The keep-alive has no way to ask: it never calls Notification.requestPermission.
    const code = readFileSync(join(__dirname, '../../src/crm/logic/pushKeepAlive.ts'), 'utf8');
    expect(code).not.toMatch(/requestPermission/);
  });

  it("(h) browserPushSupport() not 'yes' -> nothing, no throw", async () => {
    for (const s of ['no', 'iphone-install'] as const) {
      const e = env({ store: marked(), support: vi.fn(() => s) });
      await expect(keepPushAlive({ key: SIGN_IN, gymId: GYM }, e)).resolves.toBe('skip');
      expect(e.current).not.toHaveBeenCalled();
    }
    const throws = env({ store: marked(), support: vi.fn(() => { throw new Error('no window'); }) });
    await expect(keepPushAlive({ key: SIGN_IN, gymId: GYM }, throws)).resolves.toBe('failed');
  });

  it('(i) the save fails -> no message, one save at the next start', async () => {
    const store = marked();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const first = env({ store, serverHas: null, save: vi.fn(async () => { throw new Error('offline'); }) });
    expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, first)).toBe('failed');
    expect(readPushMarker(store)?.fails).toBe(1);
    const next = env({ store, serverHas: null });
    expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, next)).toBe('saved');
    expect(next.save).toHaveBeenCalledTimes(1);
    expect(readPushMarker(store)?.fails).toBe(0);
    warn.mockRestore();
  });

  it('the marker keeps a tag of the key, never the key itself', () => {
    const store = marked();
    const raw = store.getItem(PUSH_MARKER_KEY) ?? '';
    expect(raw).not.toContain(SIGN_IN);
    expect(keyTag(SIGN_IN)).not.toBe(keyTag('another-session-key-000000000002'));
    expect(markerFits(readPushMarker(store), SIGN_IN, GYM)).toBe(true);
    expect(markerFits(readPushMarker(store), SIGN_IN, 'gym-2')).toBe(false);
  });
});

describe('6.2 E22 wiring (source text)', () => {
  const read = (p: string) => readFileSync(join(__dirname, '../../src/crm', p), 'utf8');

  it('CrmApp calls the hook once, with the online key and the gym (not in the demo)', () => {
    const app = read('CrmApp.tsx');
    expect(app.match(/usePushKeepAlive\(/g)).toHaveLength(1);
    expect(app).toMatch(/usePushKeepAlive\(session\?\.demo \? null : onlineKey, session\?\.gymId \?\? null\)/);
  });

  it('the hook runs on start and when the panel comes back to the front', () => {
    const code = read('logic/pushKeepAlive.ts');
    expect(code).toMatch(/run\(\);\s*\r?\n\s*const onFront/);
    expect(code).toMatch(/addEventListener\('visibilitychange', onFront\)/);
  });

  it('every turn-on sets the marker; "Turn off on this device" and sign-out remove it', () => {
    const api = read('shop/webPushApi.ts');
    expect(api).toMatch(/if \(gym\?\.ownerKey === key\) setPushMarker\(key, gym\.gymId, parts\.endpoint\)/);
    expect(api).toMatch(/export async function turnOffPush\(key: string\): Promise<void> \{\s*\r?\n\s*\/\/[^\n]*\r?\n\s*clearPushMarker\(\);/);
    const auth = read('auth/AuthProvider.tsx');
    const signOut = auth.slice(auth.indexOf('const signOut = useCallback'), auth.indexOf('const lost = useCallback'));
    expect(signOut).toMatch(/clearPushMarker\(\)/);
  });
});

describe('6.3 E23: "Needs you" says when a device that was on is now off', () => {
  const store = marked();
  const m = readPushMarker(store);
  const failing = { ...m!, fails: 2 };

  it("marker set and permission now 'denied' -> the blocked line", () => {
    expect(pushLostLine({ support: 'yes', marker: m, fits: true, permission: 'denied' })).toBe('blocked');
  });

  it('marker set and the save failed at 2 starts in a row -> the off line with the turn-on button', () => {
    expect(pushLostLine({ support: 'yes', marker: failing, fits: true, permission: 'granted' })).toBe('off');
    expect(pushLostLine({ support: 'yes', marker: { ...failing, fails: 1 }, fits: true, permission: 'granted' })).toBeNull();
  });

  it('alerts on (granted, saving fine) hides it; no marker hides it; another sign-in hides it; never asked stays as today', () => {
    expect(pushLostLine({ support: 'yes', marker: m, fits: true, permission: 'granted' })).toBeNull();
    expect(pushLostLine({ support: 'yes', marker: null, fits: false, permission: 'denied' })).toBeNull();
    expect(pushLostLine({ support: 'yes', marker: failing, fits: false, permission: 'granted' })).toBeNull();
    expect(pushLostLine({ support: 'yes', marker: failing, fits: true, permission: 'default' })).toBeNull();
    expect(pushLostLine({ support: 'no', marker: failing, fits: true, permission: 'denied' })).toBeNull();
  });

  it('two failed starts in a row reach the off line; a good start clears it', async () => {
    const s = marked();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const bad = () => env({ store: s, serverHas: null, save: vi.fn(async () => { throw new Error('down'); }) });
    await keepPushAlive({ key: SIGN_IN, gymId: GYM }, bad());
    await keepPushAlive({ key: SIGN_IN, gymId: GYM }, bad());
    expect(pushLostLine({ support: 'yes', marker: readPushMarker(s), fits: true, permission: 'granted' })).toBe('off');
    await keepPushAlive({ key: SIGN_IN, gymId: GYM }, env({ store: s, serverHas: null }));
    expect(pushLostLine({ support: 'yes', marker: readPushMarker(s), fits: true, permission: 'granted' })).toBeNull();
  });

  it('the card shows the line even when nothing else waits, with the existing words and a named button', () => {
    const ui = readFileSync(join(__dirname, '../../src/crm/ui/NeedsYou.tsx'), 'utf8');
    expect(ui).toMatch(/if \(lines\.length === 0 && !lost && !lostOn\) return null;/);
    expect(ui).toMatch(/usePushLost\(key, session\?\.gymId \?\? null\)/);
    expect(ui).toMatch(/lost === 'blocked' \?[\s\S]{0,200}PUSH_WORDS\.blocked/);
    expect(ui).toMatch(/lost === 'off' \?[\s\S]{0,300}PUSH_WORDS\.off[\s\S]{0,400}data-testid="needs-push-turn-on"[\s\S]{0,200}PUSH_WORDS\.turnOn/);
  });
});
