/**
 * R-1200 (D3): "Turn off on this device" is for the person who taps it, in the gym that is open, and it never stays
 * half done; and `alertsElsewhere`: does this device get the alerts of another branch? The browser and the gym server
 * are pretend ones; the order of the steps is read from one list, `did`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock('../../src/crm/shop/api', () => ({ call: server.call }));
vi.mock('../../src/lib/demoLock', () => ({ isDemoLocked: () => false }));

import { BRANCH_KEYS } from '../../src/crm/branches/logic';
import { alertsOffHere, deviceWants, gymOffHere, readPushMarker, rememberDevice, setAlertsOff, setPushMarker, PUSH_MARKER_KEY, PUSH_OFF_KEY } from '../../src/crm/logic/pushKeepAlive';
import { CLOUD_GYM_KEY } from '../../src/crm/shop/cloudGym';
import { alertsElsewhere, resetWebPushApiForTest, turnOffPush, turnOnPush } from '../../src/crm/shop/webPushApi';

const GYM = 'gym-b';
const KEY = 'session-key-of-branch-b-00000001';
const OTHER_GYM = 'gym-a';
const OTHER_KEY = 'session-key-of-branch-a-00000001';
const TRAINER_KEY = 'session-key-of-a-trainer-0000001';
const PHONE = '9000000001';
const EP = 'https://fcm.googleapis.com/fcm/send/this-browser-0001';
const WEB_KEY = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';

let did: string[] = [];
let kept: Map<string, string>;
let address: string | null = EP;
let permission = 'granted';
/** What owner_web_push_on answers for each key: true, false or an error. */
let onFor: Record<string, boolean | Error> = {};
let clearFails = false;

const sub = () => ({
  toJSON: () => ({ endpoint: address, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } }),
  unsubscribe: async () => {
    did.push('unsubscribe');
    address = null;
    return true;
  },
});

function signIn(gymId = GYM, key = KEY): void {
  const person = { staffId: 'staff-1', name: 'Asha', phone: PHONE, role: 'owner' };
  kept.set(CLOUD_GYM_KEY, JSON.stringify({ gymId, ownerKey: key, joinCode: 'ABC123', name: 'Example Gym', online: true, person }));
}

function keepBranchKey(): void {
  kept.set(BRANCH_KEYS, JSON.stringify({ phone: PHONE, keys: { [GYM]: KEY, [OTHER_GYM]: OTHER_KEY } }));
}

const calls = (fn: string) => server.call.mock.calls.filter((c) => c[0] === fn).map((c) => c[1] as Record<string, unknown>);

beforeEach(() => {
  did = [];
  kept = new Map();
  address = EP;
  permission = 'granted';
  onFor = {};
  clearFails = false;
  resetWebPushApiForTest();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  server.call.mockReset();
  server.call.mockImplementation(async (fn: string, args: { p_key: string }) => {
    if (fn === 'owner_web_push_on') {
      did.push('ask');
      const r = onFor[args.p_key] ?? false;
      if (r instanceof Error) throw r;
      return { ok: true, on: r };
    }
    if (fn === 'owner_clear_web_push') {
      did.push('clear on the server');
      if (clearFails) throw new Error('down');
    }
    return { ok: true };
  });
  const note = (name: string) => {
    if (name === PUSH_OFF_KEY) did.push('off is written');
    if (name === PUSH_MARKER_KEY) did.push('marker changes');
  };
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => {
      note(k);
      kept.set(k, v);
    },
    removeItem: (k: string) => {
      note(k);
      kept.delete(k);
    },
  });
  const reg = { pushManager: { getSubscription: async () => (address ? sub() : null), subscribe: async () => sub() } };
  vi.stubGlobal('navigator', { userAgent: 'Chrome', maxTouchPoints: 0, serviceWorker: { getRegistration: async () => reg, ready: Promise.resolve(reg) } });
  const notification = {
    get permission() {
      return permission;
    },
    requestPermission: async () => permission,
  };
  vi.stubGlobal('Notification', notification);
  vi.stubGlobal('window', { PushManager: {}, Notification: notification, setTimeout, matchMedia: () => ({ matches: false }) });
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ key: WEB_KEY }) }));
  signIn();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('R-1200 D3: turnOffPush', () => {
  it('his alerts: the page is quiet first, then the marker, the address and the server', async () => {
    setPushMarker(KEY, GYM, EP);
    rememberDevice(readPushMarker());
    did = [];
    await turnOffPush(KEY);
    expect(did).toEqual(['off is written', 'marker changes', 'unsubscribe', 'clear on the server']);
    expect(calls('owner_clear_web_push')).toEqual([{ p_key: KEY, p_endpoint: EP }]);
    expect(readPushMarker()).toBeNull();
    expect(alertsOffHere(GYM, KEY)).toBe(true);
    expect(deviceWants(GYM)).toBe(false);
  });

  it('the server does not answer while turning off: the device is off, and nothing is thrown', async () => {
    setPushMarker(KEY, GYM, EP);
    clearFails = true;
    await expect(turnOffPush(KEY)).resolves.toBe('off');
    expect(address).toBeNull();
    expect(readPushMarker()).toBeNull();
    expect(alertsOffHere(GYM, KEY)).toBe(true);
  });

  it('turning off in branch B: the marker of branch A, its address and its alerts stay', async () => {
    keepBranchKey();
    setPushMarker(OTHER_KEY, OTHER_GYM, EP);
    await turnOffPush(KEY);
    expect(address).toBe(EP);
    expect(readPushMarker()?.gym).toBe(OTHER_GYM);
    expect(calls('owner_clear_web_push')).toEqual([]);
    expect(alertsOffHere(GYM, KEY)).toBe(true);
    expect(gymOffHere(OTHER_GYM)).toBe(false);
  });

  it('no marker, and the server says these alerts are his: the address ends', async () => {
    keepBranchKey();
    onFor = { [KEY]: true };
    await turnOffPush(KEY);
    expect(address).toBeNull();
    expect(calls('owner_clear_web_push')).toHaveLength(1);
  });

  it('no marker, another branch key is kept, and the answer is no or an error: the address and the server stay', async () => {
    keepBranchKey();
    for (const answer of [false, new Error('down')]) {
      onFor = { [KEY]: answer };
      // An error is "not known", never "off": the alerts may be his.
      expect(await turnOffPush(KEY)).toBe(answer === false ? 'off' : 'unknown');
      expect(address).toBe(EP);
      expect(calls('owner_clear_web_push')).toEqual([]);
      expect(alertsOffHere(GYM, KEY)).toBe(true);
    }
    // He taps again, and now the server answers: his alerts end.
    onFor = { [KEY]: true };
    expect(await turnOffPush(KEY)).toBe('off');
    expect(address).toBeNull();
  });

  it('no marker, no other branch key, and the server gives an error: the address ends', async () => {
    onFor = { [KEY]: new Error('down') };
    clearFails = true;
    await turnOffPush(KEY);
    expect(address).toBeNull();
  });

  it('no gym on this device: only the old steps', async () => {
    kept.delete(CLOUD_GYM_KEY);
    await turnOffPush(KEY);
    expect(did).toEqual(['marker changes', 'unsubscribe', 'clear on the server']);
    expect(kept.has(PUSH_OFF_KEY)).toBe(false);
  });

  it('a trainer turned alerts off, then the owner signs in: the owner is not quiet', async () => {
    signIn(GYM, TRAINER_KEY);
    await turnOffPush(TRAINER_KEY);
    signIn();
    expect(alertsOffHere(GYM, TRAINER_KEY)).toBe(true);
    expect(alertsOffHere(GYM, KEY)).toBe(false);
  });
});

describe('R-1200 D3: the switch in Settings', () => {
  it('"not known" keeps the switch on and asks to try again (source text)', () => {
    const ui = readFileSync(join(__dirname, '../../src/crm/ui/AlertsCards.tsx'), 'utf8').replace(/\r\n/g, '\n');
    const off = ui.slice(ui.indexOf('const turnOff = async'), ui.indexOf('const rings ='));
    expect(off).toMatch(/if \(\(await turnOffPush\(apiKey\)\) === 'unknown' && on\) \{\s*setNotOff\(true\);\s*return;/);
    expect(off).toMatch(/catch \(e\) \{[\s\S]*setNotOff\(true\);/);
    expect(ui).toContain("{on && notOff ? <p style={body}>{t('Not saved. Check the internet and try again.')}</p> : null}");
  });
});

describe('R-1200 D1: a turn-on takes "off" away', () => {
  it('every entry of this gym goes, another gym keeps its own', async () => {
    setAlertsOff(GYM, KEY);
    setAlertsOff(GYM, TRAINER_KEY);
    setAlertsOff(OTHER_GYM, OTHER_KEY);
    expect(await turnOnPush(KEY)).toBe('on');
    expect(gymOffHere(GYM)).toBe(false);
    expect(gymOffHere(OTHER_GYM)).toBe(true);
    expect(readPushMarker()).toMatchObject({ gym: GYM, endpoint: EP });
  });

  it('the browser says no: "off" stays', async () => {
    permission = 'denied';
    setAlertsOff(GYM, KEY);
    expect(await turnOnPush(KEY)).toBe('blocked');
    expect(alertsOffHere(GYM, KEY)).toBe(true);
  });
});

describe('R-1200 D5: alertsElsewhere', () => {
  const allTrue = () => {
    keepBranchKey();
    setPushMarker(OTHER_KEY, OTHER_GYM, EP);
    onFor = { [OTHER_KEY]: true };
  };

  it('a marker of another gym, its kept key, the same address, and the server says yes: true', async () => {
    allTrue();
    expect(await alertsElsewhere(GYM)).toBe(true);
    expect(calls('owner_web_push_on')).toEqual([{ p_key: OTHER_KEY, p_endpoint: EP }]);
  });

  it('no marker, a marker of this gym, no address in it, or no kept key: false, and nothing is asked', async () => {
    const cases: (() => void)[] = [
      () => kept.delete(PUSH_MARKER_KEY),
      () => setPushMarker(KEY, GYM, EP),
      () => setPushMarker(OTHER_KEY, OTHER_GYM, ''),
      () => kept.delete(BRANCH_KEYS),
    ];
    for (const change of cases) {
      allTrue();
      change();
      expect(await alertsElsewhere(GYM)).toBe(false);
    }
    expect(server.call).not.toHaveBeenCalled();
  });

  it('another address, no address, a no, or an error: false', async () => {
    const cases: (() => void)[] = [
      () => (address = 'https://fcm.googleapis.com/fcm/send/this-browser-0002'),
      () => (address = null),
      () => (onFor = { [OTHER_KEY]: false }),
      () => (onFor = { [OTHER_KEY]: new Error('BAD_KEY') }),
    ];
    for (const change of cases) {
      address = EP;
      allTrue();
      change();
      expect(await alertsElsewhere(GYM)).toBe(false);
    }
  });
});
