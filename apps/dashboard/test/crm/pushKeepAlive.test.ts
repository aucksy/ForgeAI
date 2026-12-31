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
  alertsOffHere,
  clearAlertsOff,
  countedFail,
  deviceWants,
  forgetDevice,
  gymOffHere,
  personOffHere,
  keepAliveRun,
  keepPushAlive,
  keyTag,
  markerFits,
  pushFirstRunDone,
  pushLostLine,
  pushStateVersion,
  readPushMarker,
  releaseAlertsOf,
  rememberDevice,
  setAlertsOff,
  setPushMarker,
  startsAgainHere,
  clearPushMarker,
  PUSH_DEVICE_KEY,
  PUSH_MARKER_KEY,
  PUSH_OFF_KEY,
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
    // R-1200: the browser's address may be looked at now (alerts from before the marker existed); nothing is saved.
    for (const x of [e, e2]) {
      expect(x.subscribe).not.toHaveBeenCalled();
      expect(x.save).not.toHaveBeenCalled();
    }
    expect(readPushMarker(e.store)).toBeNull();
    expect(readPushMarker(off)).toBeNull();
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

const OTHER_SIGN_IN = 'another-session-key-000000000002';
const BRANCH_A = 'gym-a';
const KEY_A = 'session-key-of-branch-a-00000001';
const KEY_C = 'session-key-of-branch-c-00000001';

/** A pretend store that shows everything it holds, to prove that nothing was written. */
function openStore() {
  const m = new Map<string, string>();
  return { ...memStoreOf(m), all: () => Object.fromEntries(m) };
}
function memStoreOf(m: Map<string, string>) {
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}
const BLOCKED = {
  getItem: () => { throw new Error('blocked'); },
  setItem: () => { throw new Error('blocked'); },
  removeItem: () => { throw new Error('blocked'); },
};

describe('R-1200 D1: what the device remembers', () => {
  it('rememberDevice keeps the gym of a marker with an address; an empty address or no marker keeps nothing', () => {
    const s = openStore();
    rememberDevice(null, s);
    rememberDevice({ key: 'k', gym: GYM, endpoint: '', fails: 1 }, s);
    expect(s.all()).toEqual({});
    rememberDevice({ key: 'k', gym: GYM, endpoint: OLD_EP, fails: 0 }, s);
    expect(deviceWants(GYM, s)).toBe(true);
    expect(deviceWants('gym-2', s)).toBe(false);
    forgetDevice(GYM, s);
    expect(deviceWants(GYM, s)).toBe(false);
  });

  it('at most 10 gyms, the newest last, each gym once', () => {
    const s = openStore();
    for (let i = 0; i < 12; i += 1) rememberDevice({ key: 'k', gym: `g${i}`, endpoint: OLD_EP, fails: 0 }, s);
    rememberDevice({ key: 'k', gym: 'g5', endpoint: OLD_EP, fails: 0 }, s);
    expect(JSON.parse(s.getItem(PUSH_DEVICE_KEY) ?? '')).toEqual(['g2', 'g3', 'g4', 'g6', 'g7', 'g8', 'g9', 'g10', 'g11', 'g5']);
    for (let i = 0; i < 12; i += 1) setAlertsOff(`g${i}`, SIGN_IN, null, s);
    expect(JSON.parse(s.getItem(PUSH_OFF_KEY) ?? '')).toHaveLength(10);
    expect(gymOffHere('g1', s)).toBe(false);
    expect(gymOffHere('g11', s)).toBe(true);
  });

  it('a turn-on takes the gym out of the device list', () => {
    const s = openStore();
    rememberDevice({ key: 'k', gym: GYM, endpoint: OLD_EP, fails: 0 }, s);
    rememberDevice({ key: 'k', gym: 'gym-2', endpoint: OLD_EP, fails: 0 }, s);
    setPushMarker(SIGN_IN, GYM, OLD_EP, s);
    expect(deviceWants(GYM, s)).toBe(false);
    expect(deviceWants('gym-2', s)).toBe(true);
  });

  it('"Turn off" counts for the sign-in that tapped; the gym knows that somebody tapped', () => {
    const s = openStore();
    setAlertsOff(GYM, SIGN_IN, null, s);
    setAlertsOff(GYM, SIGN_IN, null, s);
    expect(JSON.parse(s.getItem(PUSH_OFF_KEY) ?? '')).toEqual([{ gym: GYM, key: keyTag(SIGN_IN) }]);
    expect(s.getItem(PUSH_OFF_KEY)).not.toContain(SIGN_IN);
    expect(alertsOffHere(GYM, SIGN_IN, s)).toBe(true);
    expect(alertsOffHere(GYM, OTHER_SIGN_IN, s)).toBe(false);
    expect(alertsOffHere('gym-2', SIGN_IN, s)).toBe(false);
    expect(gymOffHere(GYM, s)).toBe(true);
    expect(gymOffHere('gym-2', s)).toBe(false);
    setAlertsOff(GYM, OTHER_SIGN_IN, null, s);
    setAlertsOff('gym-2', SIGN_IN, null, s);
    clearAlertsOff(GYM, SIGN_IN, null, s);
    expect(gymOffHere(GYM, s)).toBe(false);
    expect(alertsOffHere(GYM, OTHER_SIGN_IN, s)).toBe(false);
    expect(gymOffHere('gym-2', s)).toBe(true);
  });

  it('R-1315: "off" is for the person: a colleague who turns alerts on leaves it, and it counts at the next sign-in', () => {
    const s = openStore();
    setAlertsOff(GYM, SIGN_IN, 'ravi', s);
    setAlertsOff(GYM, OTHER_SIGN_IN, 'asha', s);
    clearAlertsOff(GYM, OTHER_SIGN_IN, 'asha', s);
    expect(personOffHere(GYM, OTHER_SIGN_IN, 'asha', s)).toBe(false);
    expect(personOffHere(GYM, 'ravis-new-sign-in-key', 'ravi', s)).toBe(true);
    expect(personOffHere('gym-2', SIGN_IN, 'ravi', s)).toBe(false);
    // Off again at the new sign-in: one entry for the person. On again there: it is gone.
    setAlertsOff(GYM, 'ravis-new-sign-in-key', 'ravi', s);
    expect(JSON.parse(s.getItem(PUSH_OFF_KEY) ?? '')).toHaveLength(1);
    clearAlertsOff(GYM, 'ravis-third-key', 'ravi', s);
    expect(gymOffHere(GYM, s)).toBe(false);
    // An entry that does not say whose it is (an old one) counts for everybody, until somebody turns alerts on.
    setAlertsOff(GYM, SIGN_IN, null, s);
    expect(personOffHere(GYM, OTHER_SIGN_IN, 'asha', s)).toBe(true);
    clearAlertsOff(GYM, OTHER_SIGN_IN, 'asha', s);
    expect(personOffHere(GYM, OTHER_SIGN_IN, 'asha', s)).toBe(false);
  });

  it('a damaged value gives false, and the next write repairs it', () => {
    for (const bad of ['{', 'null', '7', '"gym-1"', '{"gym":"gym-1"}', '[null,5,{"gym":5,"key":"x"},{"gym":"gym-1"}]']) {
      const s = openStore();
      s.setItem(PUSH_DEVICE_KEY, bad);
      s.setItem(PUSH_OFF_KEY, bad);
      expect(deviceWants(GYM, s), bad).toBe(false);
      expect(gymOffHere(GYM, s), bad).toBe(false);
      expect(alertsOffHere(GYM, SIGN_IN, s), bad).toBe(false);
      setAlertsOff(GYM, SIGN_IN, null, s);
      rememberDevice({ key: 'k', gym: GYM, endpoint: OLD_EP, fails: 0 }, s);
      expect(alertsOffHere(GYM, SIGN_IN, s), bad).toBe(true);
      expect(deviceWants(GYM, s), bad).toBe(true);
    }
  });

  it('a blocked store: every answer is false and nothing throws', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    rememberDevice({ key: 'k', gym: GYM, endpoint: OLD_EP, fails: 0 }, BLOCKED);
    forgetDevice(GYM, BLOCKED);
    setAlertsOff(GYM, SIGN_IN, null, BLOCKED);
    clearAlertsOff(GYM, SIGN_IN, null, BLOCKED);
    releaseAlertsOf(SIGN_IN, BLOCKED);
    expect(deviceWants(GYM, BLOCKED)).toBe(false);
    expect(gymOffHere(GYM, BLOCKED)).toBe(false);
    expect(alertsOffHere(GYM, SIGN_IN, BLOCKED)).toBe(false);
    expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, env({ store: BLOCKED, serverHas: null }))).toBe('skip');
    warn.mockRestore();
  });

  it('releaseAlertsOf clears the marker of its own sign-in only', () => {
    const s = marked();
    releaseAlertsOf(OTHER_SIGN_IN, s);
    expect(markerFits(readPushMarker(s), SIGN_IN, GYM)).toBe(true);
    releaseAlertsOf(SIGN_IN, s);
    expect(readPushMarker(s)).toBeNull();
  });
});

describe('R-1200 D1: a browser with an address and no marker', () => {
  const run = (e: KeepAliveEnv) => keepPushAlive({ key: SIGN_IN, gymId: GYM }, e);

  it('alerts of this sign-in from before the marker -> marker written, "kept", no save', async () => {
    const s = openStore();
    const e = env({ store: s });
    expect(await run(e)).toBe('kept');
    expect(readPushMarker(s)).toEqual({ key: keyTag(SIGN_IN), gym: GYM, endpoint: OLD_EP, fails: 0 });
    expect(e.save).not.toHaveBeenCalled();
    expect(e.subscribe).not.toHaveBeenCalled();
  });

  it('the server says no, and no branch key is kept -> "skip", nothing written', async () => {
    const s = openStore();
    const e = env({ store: s, serverHas: null });
    expect(await run(e)).toBe('skip');
    expect(e.isOn).toHaveBeenCalledTimes(1);
    expect(s.all()).toEqual({});
  });

  it('two branches: no for the open branch, yes for the kept key of the other -> the marker of the other', async () => {
    const s = openStore();
    const e = env({ store: s, isOn: vi.fn(async (k: string) => k === KEY_A), otherSignIns: () => [{ gymId: BRANCH_A, key: KEY_A }] });
    expect(await run(e)).toBe('skip');
    expect(readPushMarker(s)).toEqual({ key: keyTag(KEY_A), gym: BRANCH_A, endpoint: OLD_EP, fails: 0 });
    expect(e.save).not.toHaveBeenCalled();
    expect(e.subscribe).not.toHaveBeenCalled();
  });

  it('the first kept key is refused, the second says yes', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const s = openStore();
    const isOn = vi.fn(async (k: string) => {
      if (k === KEY_A) throw new Error('BAD_KEY');
      return k === KEY_C;
    });
    const e = env({ store: s, isOn, otherSignIns: () => [{ gymId: BRANCH_A, key: KEY_A }, { gymId: 'gym-c', key: KEY_C }] });
    expect(await run(e)).toBe('skip');
    expect(readPushMarker(s)).toMatchObject({ gym: 'gym-c', key: keyTag(KEY_C) });
    expect(isOn.mock.calls.map((c) => c[0])).toEqual([SIGN_IN, KEY_A, KEY_C]);
    warn.mockRestore();
  });

  it('no key says yes -> nothing written', async () => {
    const s = openStore();
    const e = env({ store: s, serverHas: null, otherSignIns: () => [{ gymId: BRANCH_A, key: KEY_A }] });
    expect(await run(e)).toBe('skip');
    expect(e.isOn).toHaveBeenCalledTimes(2);
    expect(s.all()).toEqual({});
  });

  it('this sign-in turned alerts off: the open branch is not asked, the kept keys are', async () => {
    const s = openStore();
    setAlertsOff(GYM, SIGN_IN, null, s);
    const e = env({ store: s, otherSignIns: () => [{ gymId: BRANCH_A, key: KEY_A }] });
    expect(await run(e)).toBe('skip');
    expect(e.isOn).toHaveBeenCalledTimes(1);
    expect(e.isOn).toHaveBeenCalledWith(KEY_A, OLD_EP);
    expect(readPushMarker(s)?.gym).toBe(BRANCH_A);
  });

  it('the server does not answer for the open branch -> "failed", nothing written or counted', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const s = openStore();
    const e = env({ store: s, isOn: vi.fn(async () => { throw new Error('down'); }), otherSignIns: () => [{ gymId: BRANCH_A, key: KEY_A }] });
    expect(await run(e)).toBe('failed');
    expect(e.isOn).toHaveBeenCalledTimes(1);
    expect(s.all()).toEqual({});
    warn.mockRestore();
  });

  it("no address, or permission 'default' or 'denied' -> 'skip', no question to the browser or the server", async () => {
    const none = env({ now: null });
    expect(await run(none)).toBe('skip');
    expect(none.subscribe).not.toHaveBeenCalled();
    expect(none.isOn).not.toHaveBeenCalled();
    for (const perm of ['default', 'denied']) {
      const e = env({ permission: vi.fn(() => perm) });
      expect(await run(e)).toBe('skip');
      expect(e.current).not.toHaveBeenCalled();
      expect(e.subscribe).not.toHaveBeenCalled();
    }
  });

  it('a marker of another branch, or of another sign-in of this gym -> "skip", nothing asked, nothing changed', async () => {
    for (const s of [marked(memStore(), KEY_A, BRANCH_A), marked(memStore(), OTHER_SIGN_IN)]) {
      const before = s.getItem(PUSH_MARKER_KEY);
      const e = env({ store: s, otherSignIns: () => [{ gymId: BRANCH_A, key: KEY_A }] });
      expect(await run(e)).toBe('skip');
      expect(e.isOn).not.toHaveBeenCalled();
      expect(s.getItem(PUSH_MARKER_KEY)).toBe(before);
    }
  });

  it('"Turn off" in a tab of the old version (only the marker is cleared), then a new load -> "skip"', async () => {
    const s = marked();
    clearPushMarker(s);
    const e = env({ store: s, serverHas: null });
    expect(await run(e)).toBe('skip');
    expect(e.save).not.toHaveBeenCalled();
    expect(readPushMarker(s)).toBeNull();
  });
});

describe('R-1200 D1: the sign-in ends while a check runs', () => {
  const run = (e: KeepAliveEnv) => keepPushAlive({ key: SIGN_IN, gymId: GYM }, e);

  it('already gone at the start -> "skip", no call at all', async () => {
    const e = env({ store: marked(), stillIn: () => false });
    expect(await run(e)).toBe('skip');
    for (const f of [e.webKey, e.current, e.subscribe, e.isOn, e.save]) expect(f).not.toHaveBeenCalled();
  });

  /** The sign-in ends inside the named call: sign-out clears the marker, then the call answers. */
  function endsIn(name: 'webKey' | 'isOn' | 'save', over: Parameters<typeof env>[0] = {}, fails = 0) {
    const s = openStore();
    setPushMarker(SIGN_IN, GYM, OLD_EP, s);
    if (fails) s.setItem(PUSH_MARKER_KEY, JSON.stringify({ ...readPushMarker(s), fails }));
    rememberDevice({ key: 'k', gym: 'gym-2', endpoint: OLD_EP, fails: 0 }, s);
    let inside = true;
    const e = env({ store: s, serverHas: null, ...over, stillIn: () => inside });
    const answer = e[name] as unknown as (...a: unknown[]) => Promise<unknown>;
    const wrapped = vi.fn(async (...a: unknown[]) => {
      inside = false;
      clearPushMarker(s);
      rememberDevice({ key: 'k', gym: GYM, endpoint: OLD_EP, fails: 0 }, s);
      return answer(...a);
    });
    (e as unknown as Record<string, unknown>)[name] = wrapped;
    return { e, s };
  }
  const afterSignOut = { [PUSH_DEVICE_KEY]: JSON.stringify(['gym-2', GYM]) };

  it('while webKey waits -> "skip", no save, no new address, the store stays', async () => {
    for (const now of [null, sub(OLD_EP), sub(OLD_EP, OTHER_KEY)]) {
      const { e, s } = endsIn('webKey', { now });
      expect(await run(e)).toBe('skip');
      expect(e.subscribe).not.toHaveBeenCalled();
      expect(e.save).not.toHaveBeenCalled();
      expect(s.all()).toEqual(afterSignOut);
    }
  });

  it('while isOn waits -> "skip", no save; also when the answer is yes and a failure stood in the marker', async () => {
    for (const [serverHas, fails] of [[null, 0], [OLD_EP, 0], [OLD_EP, 2]] as const) {
      const { e, s } = endsIn('isOn', { serverHas }, fails);
      expect(await run(e)).toBe('skip');
      expect(e.save).not.toHaveBeenCalled();
      expect(s.all()).toEqual(afterSignOut);
    }
  });

  it('while save waits, and before a save that throws -> "skip", the store stays', async () => {
    const good = endsIn('save');
    expect(await run(good.e)).toBe('skip');
    expect(good.s.all()).toEqual(afterSignOut);
    const bad = endsIn('save', { save: vi.fn(async () => { throw new Error('BAD_KEY'); }) });
    expect(await run(bad.e)).toBe('skip');
    expect(bad.s.all()).toEqual(afterSignOut);
  });

  it('with no marker, while the open branch or a kept key is asked -> no marker', async () => {
    for (const yes of [SIGN_IN, KEY_A]) {
      const s = openStore();
      let inside = true;
      const isOn = vi.fn(async (k: string) => {
        if (k === yes) inside = false;
        return k === yes;
      });
      const e = env({ store: s, isOn, stillIn: () => inside, otherSignIns: () => [{ gymId: BRANCH_A, key: KEY_A }] });
      expect(await run(e)).toBe('skip');
      expect(s.all()).toEqual({});
    }
  });

  it('a good save takes the gym out of the device list', async () => {
    const s = marked();
    rememberDevice({ key: 'k', gym: GYM, endpoint: OLD_EP, fails: 0 }, s);
    expect(await run(env({ store: s, serverHas: null, stillIn: () => true }))).toBe('saved');
    expect(deviceWants(GYM, s)).toBe(false);
  });
});

describe('R-1200 D1: alerts are turned off while a check runs', () => {
  const run = (e: KeepAliveEnv) => keepPushAlive({ key: SIGN_IN, gymId: GYM }, e);
  const turnedOff = { [PUSH_OFF_KEY]: JSON.stringify([{ gym: GYM, key: keyTag(SIGN_IN) }]) };
  /** Inside the named call the person taps "Turn off on this device" (still signed in); then the call answers. */
  function offIn(name: 'webKey' | 'isOn' | 'save', s: ReturnType<typeof openStore>, over: Parameters<typeof env>[0] = {}) {
    const e = env({ store: s, serverHas: null, stillIn: () => true, ...over });
    const answer = e[name] as unknown as (...a: unknown[]) => Promise<unknown>;
    (e as unknown as Record<string, unknown>)[name] = vi.fn(async (...a: unknown[]) => {
      setAlertsOff(GYM, SIGN_IN, null, s);
      clearPushMarker(s);
      return answer(...a);
    });
    return e;
  }
  const on = (fails = 0) => {
    const s = openStore();
    setPushMarker(SIGN_IN, GYM, OLD_EP, s);
    if (fails) s.setItem(PUSH_MARKER_KEY, JSON.stringify({ ...readPushMarker(s), fails }));
    return s;
  };

  it('during webKey: no new address, no save, no marker', async () => {
    for (const now of [null, sub(OLD_EP), sub(OLD_EP, OTHER_KEY)]) {
      const s = on();
      const e = offIn('webKey', s, { now });
      expect(await run(e)).toBe('skip');
      expect(e.subscribe).not.toHaveBeenCalled();
      expect(e.save).not.toHaveBeenCalled();
      expect(s.all()).toEqual(turnedOff);
    }
  });

  it('during isOn: no save, no marker, whatever the server answers', async () => {
    for (const [serverHas, fails] of [[null, 0], [OLD_EP, 0], [OLD_EP, 2]] as const) {
      const s = on(fails);
      const e = offIn('isOn', s, { serverHas });
      expect(await run(e)).toBe('skip');
      expect(e.save).not.toHaveBeenCalled();
      expect(s.all()).toEqual(turnedOff);
    }
  });

  it('during save, and before a call that fails: the marker does not come back', async () => {
    const down = vi.fn(async () => { throw new Error('down'); });
    for (const [name, over] of [['save', {}], ['save', { save: down }], ['isOn', { isOn: down }], ['webKey', { webKey: down }]] as const) {
      const s = on();
      expect(await run(offIn(name, s, over))).toBe('skip');
      expect(s.all()).toEqual(turnedOff);
    }
  });

  it('only the marker is cleared (a tab of the old version): the check stops too', async () => {
    const s = on();
    const e = env({ store: s, isOn: vi.fn(async () => { clearPushMarker(s); return false; }) });
    expect(await run(e)).toBe('skip');
    expect(e.save).not.toHaveBeenCalled();
    expect(s.all()).toEqual({});
  });

  it('turned off and on again during isOn: the marker with the new address stays', async () => {
    const s = on();
    const e = env({ store: s, isOn: vi.fn(async () => { setPushMarker(SIGN_IN, GYM, NEW_EP, s); return false; }) });
    expect(await run(e)).toBe('skip');
    expect(e.save).not.toHaveBeenCalled();
    expect(readPushMarker(s)?.endpoint).toBe(NEW_EP);
  });

  it('with no marker, turned off while the open branch is asked: no marker', async () => {
    const s = openStore();
    expect(await run(offIn('isOn', s, { serverHas: OLD_EP }))).toBe('skip');
    expect(s.all()).toEqual(turnedOff);
  });

  it('with no marker, turned on here while a kept branch key is asked: the new marker stays', async () => {
    const s = openStore();
    const isOn = vi.fn(async (k: string) => {
      if (k === KEY_A) setPushMarker(SIGN_IN, GYM, OLD_EP, s);
      return k === KEY_A;
    });
    expect(await run(env({ store: s, isOn, otherSignIns: () => [{ gymId: BRANCH_A, key: KEY_A }] }))).toBe('skip');
    expect(readPushMarker(s)?.gym).toBe(GYM);
  });
});

describe('R-1315: alerts start again for the next person of the same gym', () => {
  const NEXT = 'session-key-of-ravi-000000000002';
  const run = (e: KeepAliveEnv, key = NEXT) => keepPushAlive({ key, gymId: GYM }, e);
  /** Alerts were on here for `gym`; then its person signed out (AuthProvider: read, clear, remember). */
  const left = (s = openStore(), gym = GYM) => {
    setPushMarker(SIGN_IN, gym, OLD_EP, s);
    const was = readPushMarker(s);
    clearPushMarker(s);
    rememberDevice(was, s);
    return s;
  };

  it('the reported case: the browser still has its address -> one save for the next person, and the wish is used up', async () => {
    const s = left();
    const e = env({ store: s, serverHas: null });
    expect(await run(e)).toBe('saved');
    expect(e.save).toHaveBeenCalledTimes(1);
    expect(e.save).toHaveBeenCalledWith(NEXT, { endpoint: OLD_EP, p256dh: P256, auth: AUTH });
    expect(e.subscribe).not.toHaveBeenCalled();
    expect(readPushMarker(s)).toEqual({ key: keyTag(NEXT), gym: GYM, endpoint: OLD_EP, fails: 0 });
    expect(deviceWants(GYM, s)).toBe(false);
  });

  it('the browser lost its address -> a new one, saved for the next person', async () => {
    const s = left();
    const e = env({ store: s, now: null, serverHas: null });
    expect(await run(e)).toBe('saved');
    expect(e.subscribe).toHaveBeenCalledTimes(1);
    expect(readPushMarker(s)?.endpoint).toBe(NEW_EP);
  });

  it('a sign-in that ended by itself left its marker -> the next person takes over', async () => {
    const s = left();
    s.setItem(PUSH_MARKER_KEY, JSON.stringify({ key: keyTag(SIGN_IN), gym: GYM, endpoint: OLD_EP, fails: 0 }));
    expect(await run(env({ store: s }))).toBe('saved');
    expect(readPushMarker(s)?.key).toBe(keyTag(NEXT));
  });

  it('nobody had alerts here -> "skip", nothing written', async () => {
    const s = openStore();
    const e = env({ store: s, now: null });
    expect(await run(e)).toBe('skip');
    expect(e.subscribe).not.toHaveBeenCalled();
    expect(s.all()).toEqual({});
  });

  it('somebody of the gym turned alerts off here -> "skip"; the wish of another gym does not count', async () => {
    const off = left();
    setAlertsOff(GYM, SIGN_IN, null, off);
    for (const s of [off, left(openStore(), 'gym-2')]) {
      const e = env({ store: s, serverHas: null });
      expect(await run(e)).toBe('skip');
      expect(e.save).not.toHaveBeenCalled();
      expect(readPushMarker(s)).toBeNull();
    }
  });

  it('two gyms in turn on one device: each one starts for its own people', async () => {
    const s = left(left(), 'gym-2');
    expect(await run(env({ store: s, serverHas: null }))).toBe('saved');
    expect(deviceWants('gym-2', s)).toBe(true);
    expect(readPushMarker(s)?.gym).toBe(GYM);
  });

  it("the marker is another gym's -> 'skip', it stays", async () => {
    const s = left();
    setPushMarker(KEY_A, BRANCH_A, OLD_EP, s);
    const e = env({ store: s });
    expect(await run(e)).toBe('skip');
    expect(e.save).not.toHaveBeenCalled();
    expect(readPushMarker(s)?.gym).toBe(BRANCH_A);
  });

  it("the browser asks first, or blocks alerts -> 'skip', and the wish stays", async () => {
    for (const perm of ['default', 'denied']) {
      const s = left();
      const e = env({ store: s, permission: vi.fn(() => perm) });
      expect(await run(e)).toBe('skip');
      expect(e.subscribe).not.toHaveBeenCalled();
      expect(deviceWants(GYM, s)).toBe(true);
    }
  });

  it('the server refuses once -> Today says "off" at once, the wish stays; the next good save puts it right', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const s = left();
    expect(await run(env({ store: s, serverHas: null, save: vi.fn(async () => { throw new Error('busy'); }) }))).toBe('failed');
    const m = readPushMarker(s);
    expect(m).toMatchObject({ endpoint: '', fails: 2 });
    expect(pushLostLine({ support: 'yes', marker: m, fits: markerFits(m, NEXT, GYM), permission: 'granted' })).toBe('off');
    expect(deviceWants(GYM, s)).toBe(true);
    // He signs out before it worked: the device still knows it for the person after him.
    clearPushMarker(s);
    rememberDevice(m, s);
    expect(deviceWants(GYM, s)).toBe(true);
    expect(await run(env({ store: s, serverHas: null }))).toBe('saved');
    expect(readPushMarker(s)?.fails).toBe(0);
    warn.mockRestore();
  });

  it('no internet at that moment -> not counted, no "off" line; it starts at the next return to the front', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const s = left();
    expect(await run(env({ store: s, serverHas: null, save: vi.fn(async () => { throw new TypeError('Failed to fetch'); }) }))).toBe('failed');
    expect(readPushMarker(s)?.fails).toBe(1);
    expect(pushLostLine({ support: 'yes', marker: readPushMarker(s), fits: true, permission: 'granted' })).toBeNull();
    expect(await run(env({ store: s, serverHas: null }))).toBe('saved');
    warn.mockRestore();
  });

  it('he signs out while the save waits -> "skip", and the wish stays', async () => {
    const s = left();
    let inside = true;
    const save = vi.fn(async () => {
      inside = false;
      clearPushMarker(s);
    });
    expect(await run(env({ store: s, serverHas: null, save, stillIn: () => inside }))).toBe('skip');
    expect(readPushMarker(s)).toBeNull();
    expect(deviceWants(GYM, s)).toBe(true);
  });

  it('the sign-out question says so only when it is true', () => {
    const says = (s: ReturnType<typeof openStore>, over: Partial<KeepAliveEnv> = {}, key = SIGN_IN, gym = GYM) => startsAgainHere(key, gym, env({ store: s, ...over }));
    const on = () => {
      const s = openStore();
      setPushMarker(SIGN_IN, GYM, OLD_EP, s);
      return s;
    };
    expect(says(on())).toBe(true);
    expect(says(openStore()), 'alerts are not on here').toBe(false);
    expect(says(on(), {}, NEXT), 'the alerts of another sign-in').toBe(false);
    expect(says(on(), {}, SIGN_IN, 'gym-2')).toBe(false);
    expect(says(on(), { permission: () => 'denied' })).toBe(false);
    expect(says(on(), { support: () => 'no' as const })).toBe(false);
    const off = on();
    setAlertsOff(GYM, OTHER_SIGN_IN, null, off);
    expect(says(off), 'somebody turned them off here').toBe(false);
    // A start that did not work yet: only while the device remembers the wish.
    const waits = left();
    waits.setItem(PUSH_MARKER_KEY, JSON.stringify({ key: keyTag(NEXT), gym: GYM, endpoint: '', fails: 1 }));
    expect(says(waits, {}, NEXT)).toBe(true);
    forgetDevice(GYM, waits);
    expect(says(waits, {}, NEXT)).toBe(false);
  });
});

describe('R-1200 D1: one counted failure for each page load', () => {
  it('a failure with no marker, or with no internet, is not a counted one; a failure of kept alerts is', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const down = vi.fn(async () => { throw new Error('down'); });
    for (const [store, online, counted] of [[memStore(), true, false], [marked(), false, false], [marked(), true, true]] as const) {
      const before = readPushMarker(store);
      expect(await keepPushAlive({ key: SIGN_IN, gymId: GYM }, env({ store, isOn: down, online: () => online }))).toBe('failed');
      expect(countedFail(before, readPushMarker(store))).toBe(counted);
    }
    warn.mockRestore();
  });
});

describe('R-1200 D1: pushFirstRunDone', () => {
  it('true after the first run of a sign-in, whatever it answered; the end of that run is told once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const cases = {
      skip: env({ now: null }),
      blocked: env({ store: marked(memStore(), 'first-run-key-blocked-000000001'), permission: vi.fn(() => 'denied') }),
      kept: env({ store: marked(memStore(), 'first-run-key-kept-000000001') }),
      saved: env({ store: marked(memStore(), 'first-run-key-saved-000000001'), serverHas: null }),
      failed: env({ store: marked(memStore(), 'first-run-key-failed-000000001'), isOn: vi.fn(async () => { throw new Error('down'); }) }),
    };
    for (const [answer, e] of Object.entries(cases)) {
      const key = `first-run-key-${answer}-000000001`;
      expect(pushFirstRunDone(key)).toBe(false);
      const run = keepAliveRun({ key, gymId: GYM }, e);
      expect(pushFirstRunDone(key)).toBe(false);
      const before = pushStateVersion();
      expect(await run).toBe(answer);
      expect(pushFirstRunDone(key)).toBe(true);
      expect(pushStateVersion()).toBeGreaterThan(before);
    }
    const quiet = pushStateVersion();
    expect(await keepAliveRun({ key: 'first-run-key-skip-000000001', gymId: GYM }, env({ now: null }))).toBe('skip');
    expect(pushStateVersion()).toBe(quiet);
    warn.mockRestore();
  });

  it('a late run of the old sign-in does not undo the new one', async () => {
    let end: () => void = () => undefined;
    const slow = env({ current: vi.fn(() => new Promise<null>((done) => { end = () => done(null); })) });
    const old = keepAliveRun({ key: 'late-run-old-key-000000001', gymId: GYM }, slow);
    await keepAliveRun({ key: 'late-run-new-key-000000001', gymId: GYM }, env({ now: null }));
    end();
    await old;
    expect(pushFirstRunDone('late-run-new-key-000000001')).toBe(true);
    expect(pushFirstRunDone('late-run-old-key-000000001')).toBe(true);
  });

  it('the hook counts failures afresh for a new sign-in (source text)', () => {
    const code = readFileSync(join(__dirname, '../../src/crm/logic/pushKeepAlive.ts'), 'utf8');
    expect(code).toMatch(/if \(countedSignIn !== signInKey\) \{\s*countedSignIn = signInKey;\s*failCountedThisLoad = false;/);
    expect(code).toMatch(/r === 'failed' && countedSignIn === signInKey && countedFail\(before, readPushMarker\(\)\)\) failCountedThisLoad = true/);
    expect(code).toMatch(/stillIn: \(signInKey\) => readCloudGym\(\)\?\.ownerKey === signInKey/);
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
    // R-1200: this person's "off" is written first, then the marker goes, then the address.
    const off = api.slice(api.indexOf('export async function turnOffPush'));
    const steps = ['setAlertsOff(', 'forgetDevice(', 'clearPushMarker();', '.unsubscribe()'].map((w) => off.indexOf(w));
    expect(steps[0]).toBeGreaterThan(0);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    const auth = read('auth/AuthProvider.tsx');
    const signOut = auth.slice(auth.indexOf('const signOut = useCallback'), auth.indexOf('const lost = useCallback'));
    expect(signOut).toMatch(/clearPushMarker\(\)/);
    // R-1200: the marker is read after the wait for the server, and remembered only when the sign-in is gone.
    expect(signOut).toMatch(/await authApi\.signOut\(key\);[\s\S]*const was = readPushMarker\(\);\r?\n\s*clearPushMarker\(\);/);
    expect(signOut).toMatch(/clearCloudGym\(\);\r?\n\s*rememberDevice\(was\);/);
    const lost = auth.slice(auth.indexOf('const lost = useCallback'), auth.indexOf('const value = useMemo'));
    expect(lost).toMatch(/const was = readPushMarker\(\);\r?\n\s*clearCloudGym\(\);\r?\n\s*rememberDevice\(was\);/);
    expect(lost).toMatch(/if \(status === 'removed' \|\| status === 'signed_out'\) releaseAlertsOf\(key\);/);
    expect(lost.match(/releaseAlertsOf\(/g)).toHaveLength(1);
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
    // F658: the row is its own part now; "Needs you" shows it below its lines, also when it has no line.
    const ui = readFileSync(join(__dirname, '../../src/crm/ui/AlertsHere.tsx'), 'utf8');
    expect(ui).toMatch(/if \(words === null && !here\.soundBlocked\) return null;/);
    expect(ui).toMatch(/usePushLost\(key, session\?\.gymId \?\? null\)/);
    expect(ui).toMatch(/lost === 'blocked'\s*\?[\s\S]{0,200}PUSH_WORDS\.blocked/);
    expect(ui).toMatch(/again = here\.lost === 'off';[\s\S]{0,400}again\s*\?\s*t\(PUSH_WORDS\.off\)/);
    expect(ui).toMatch(/data-testid="needs-push-turn-on"[\s\S]{0,200}PUSH_WORDS\.turnOn/);
  });
});
