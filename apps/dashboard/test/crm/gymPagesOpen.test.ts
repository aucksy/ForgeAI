/**
 * F207 (coordinator, 14 Nov 2026, "show a feature only when it is on"): the admin app's web page parts follow the
 * Worker's GYM_PAGES switch, read from GET /api/switches (gympage/pagesOpen.ts). The screens themselves are proved in
 * e2e/webpage-uat.spec.mjs (WEBPAGE-0); the Worker's side in deploy/panel/switches.test.mjs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { chargedView, type AiWallet } from '../../src/crm/assistant/api';
import { ALL_OFF, CHECK_GAP_MS, checkPagesOpen, joinPayHeldNow, LOOK_MS, onSwitches, pagesOpenFrom, pagesOpenNow, setSwitchesForTests, startPagesLook, switchesFrom, switchesNow } from '../../src/crm/gympage/pagesOpen';
import type { PollHost } from '../../src/crm/logic/visiblePoll';

const answer = (body: unknown, type = 'application/json') =>
  (async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 200, headers: { 'Content-Type': type } })) as unknown as typeof fetch;

afterEach(() => setSwitchesForTests(undefined));

describe('gym web pages switch (pagesOpen.ts)', () => {
  it('is on only for exactly { gymPages: true }', () => {
    expect(pagesOpenFrom({ gymPages: true })).toBe(true);
    for (const raw of [null, undefined, 'live', [], {}, { gymPages: 'true' }, { gymPages: 1 }, { gymPages: false }]) expect(pagesOpenFrom(raw)).toBe(false);
  });

  it('is unknown until asked, then follows the Worker both ways, with no reload', async () => {
    expect(pagesOpenNow()).toBeUndefined();
    await checkPagesOpen(answer({ gymPages: false }));
    expect(pagesOpenNow()).toBe(false);
    await checkPagesOpen(answer({ gymPages: true }));
    expect(pagesOpenNow()).toBe(true);
    await checkPagesOpen(answer({ gymPages: false }));
    expect(pagesOpenNow()).toBe(false);
  });

  it('an older Worker or a page that is not JSON is off', async () => {
    await checkPagesOpen(answer('<!doctype html>', 'text/html'));
    expect(pagesOpenNow()).toBe(false);
  });

  it('cannot ask at first: off; a failed re-ask keeps what was known', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const fail = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    await checkPagesOpen(fail);
    expect(pagesOpenNow()).toBe(false);
    await checkPagesOpen(answer({ gymPages: true }));
    await checkPagesOpen(fail);
    expect(pagesOpenNow()).toBe(true);
    expect(info).toHaveBeenCalled();
    info.mockRestore();
  });
});

// R-555: join payments (JOIN_PAY, held by the owner) and AI credits charging (AI_CREDITS_CHARGE) come in the same
// answer; each is off until the Worker says exactly true, and each is told apart from the others.
describe('the other Worker switches (R-555)', () => {
  it('reads each switch on its own, on only for exactly true', () => {
    expect(switchesFrom({ gymPages: false, joinPay: true, aiCharge: false })).toEqual({ gymPages: false, joinPay: true, aiCharge: false, pageAi: false, newApp: false });
    // F208: the chat only with the pages themselves.
    expect(switchesFrom({ gymPages: true, pageAi: true }).pageAi).toBe(true);
    expect(switchesFrom({ gymPages: false, pageAi: true }).pageAi).toBe(false);
    expect(switchesFrom({ gymPages: true, pageAi: 'true' }).pageAi).toBe(false);
    // R-1424: the new member app is out.
    expect(switchesFrom({ newApp: true })).toEqual({ ...ALL_OFF, newApp: true });
    expect(switchesFrom({ newApp: 'true' }).newApp).toBe(false);
    expect(switchesFrom({ gymPages: true, joinPay: false, aiCharge: true })).toEqual({ gymPages: true, joinPay: false, aiCharge: true, pageAi: false, newApp: false });
    for (const raw of [null, undefined, 'live', [], {}, { joinPay: 'true', aiCharge: 1 }, { gymPages: true }]) {
      const s = switchesFrom(raw);
      expect(s.joinPay).toBe(false);
      expect(s.aiCharge).toBe(false);
    }
    // An older Worker that only knows gymPages: the new switches are off.
    expect(switchesFrom({ gymPages: true })).toEqual({ gymPages: true, joinPay: false, aiCharge: false, pageAi: false, newApp: false });
  });

  it('follows the Worker both ways; an answer that is not JSON turns them all off', async () => {
    expect(switchesNow()).toBeUndefined();
    await checkPagesOpen(answer({ gymPages: false, joinPay: false, aiCharge: true }));
    expect(switchesNow()).toEqual({ gymPages: false, joinPay: false, aiCharge: true, pageAi: false, newApp: false });
    expect(pagesOpenNow()).toBe(false);
    await checkPagesOpen(answer({ gymPages: false, joinPay: true, aiCharge: false }));
    expect(switchesNow()).toEqual({ gymPages: false, joinPay: true, aiCharge: false, pageAi: false, newApp: false });
    await checkPagesOpen(answer('<!doctype html>', 'text/html'));
    expect(switchesNow()).toEqual(ALL_OFF);
    setSwitchesForTests({ aiCharge: true });
    expect(switchesNow()).toEqual({ ...ALL_OFF, aiCharge: true });
  });

  it('R-1424: a change of only the new member app is heard', async () => {
    let heard = 0;
    onSwitches(() => (heard += 1));
    await checkPagesOpen(answer({ newApp: false }));
    const first = heard;
    await checkPagesOpen(answer({ newApp: false }));
    expect(heard).toBe(first);
    await checkPagesOpen(answer({ newApp: true }));
    expect(heard).toBe(first + 1);
    expect(switchesNow()?.newApp).toBe(true);
  });

  it('R-1360: join payments are held until a real answer says live; then this device remembers it for a bad network', async () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const fail = (async () => {
      throw new Error('no net');
    }) as unknown as typeof fetch;
    try {
      expect(joinPayHeldNow()).toBe(true);
      await checkPagesOpen(fail);
      expect(joinPayHeldNow(), 'never answered: as every gym was').toBe(true);
      await checkPagesOpen(answer({ joinPay: true }));
      expect(joinPayHeldNow()).toBe(false);
      setSwitchesForTests(undefined); // the panel is opened again
      expect(joinPayHeldNow()).toBe(false);
      await checkPagesOpen(fail);
      expect(joinPayHeldNow()).toBe(false);
      // A real "on", then a Wi-Fi sign-in page in place of the answer: that says nothing about the switch.
      await checkPagesOpen(answer({ joinPay: true }));
      await checkPagesOpen(answer('<html>Sign in to the Wi-Fi</html>', 'text/html'));
      expect(joinPayHeldNow()).toBe(false);
      await checkPagesOpen(answer({ joinPay: false }));
      expect(joinPayHeldNow()).toBe(true);
      setSwitchesForTests(undefined);
      expect(joinPayHeldNow()).toBe(true);
    } finally {
      info.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('with charging off the wallet shows nothing about counted questions; with it on, the same wallet', () => {
    const q = { month: '2026-11', perCredit: 20, memberDay: 10, visitorDay: 3, lowAt: 10, owner: 1, staff: 0, members: 36, visitors: 0, credits: 4, memberAi: null };
    const w = { balance: 8, monthlyFree: 0, freeLeft: 0, month: '2026-11', packs: [], lowAt: 5, recent: [], questions: q } as unknown as AiWallet;
    expect(chargedView(w, true)).toBe(w);
    expect(chargedView(w, false)?.questions).toBeNull();
    expect(chargedView(w, false)?.balance).toBe(8);
    expect(chargedView(null, false)).toBeNull();
    const plain = { ...w, questions: null } as AiWallet;
    expect(chargedView(plain, false)).toBe(plain);
  });
});

// R-1264 (D2b, D2c): the switches change only with a deploy, so an open panel asks at most once an hour, and only in view.
describe('R-1264: how often an open panel asks', () => {
  const MIN = 60_000;
  const START = Date.parse('2026-12-25T10:00:00+05:30');
  let asks = 0;
  let answers: () => Response;
  let shown = true;
  const heard: (() => void)[] = [];
  const host: PollHost = {
    visible: () => shown,
    onVisibility: (fn) => {
      heard.push(fn);
      return () => undefined;
    },
    onFocus: () => () => undefined,
    now: () => Date.now(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
  };
  const comeBack = async () => {
    for (const f of heard) f();
    await vi.advanceTimersByTimeAsync(0);
  };
  let stop = () => undefined as void;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    asks = 0;
    shown = true;
    heard.length = 0;
    answers = () => new Response(JSON.stringify({ gymPages: true }), { headers: { 'Content-Type': 'application/json' } });
    vi.stubGlobal('fetch', async () => {
      asks += 1;
      return answers();
    });
  });
  afterEach(() => {
    stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('5 minutes after an answer it asks nothing, 61 minutes after it asks again', async () => {
    stop = startPagesLook(host);
    await vi.advanceTimersByTimeAsync(0);
    expect(asks).toBe(1);
    expect(pagesOpenNow()).toBe(true);
    vi.setSystemTime(START + 5 * MIN);
    await comeBack();
    expect(asks).toBe(1);
    vi.setSystemTime(START + 61 * MIN);
    await comeBack();
    expect(asks).toBe(2);
  });

  it('a page that stays in view: a feature that is switched on shows within 75 minutes, with one question an hour', async () => {
    answers = () => new Response(JSON.stringify({ gymPages: false }), { headers: { 'Content-Type': 'application/json' } });
    stop = startPagesLook(host);
    await vi.advanceTimersByTimeAsync(MIN);
    answers = () => new Response(JSON.stringify({ gymPages: true }), { headers: { 'Content-Type': 'application/json' } });
    await vi.advanceTimersByTimeAsync(CHECK_GAP_MS + LOOK_MS);
    expect(pagesOpenNow()).toBe(true);
    expect(CHECK_GAP_MS + LOOK_MS).toBe(75 * MIN);
    expect(asks).toBe(2);
  });

  it('a hidden page asks nothing', async () => {
    shown = false;
    stop = startPagesLook(host);
    await vi.advanceTimersByTimeAsync(5 * 60 * MIN);
    await comeBack();
    expect(asks).toBe(0);
  });

  it('an error of our server is no answer: what was known stays, and the next look asks again', async () => {
    stop = startPagesLook(host);
    await vi.advanceTimersByTimeAsync(0);
    for (const status of [429, 500, 503]) {
      answers = () => new Response('error code: 1027', { status, headers: { 'Content-Type': 'text/html' } });
      await checkPagesOpen();
      expect(pagesOpenNow(), String(status)).toBe(true);
    }
    setSwitchesForTests(undefined);
    asks = 0;
    await vi.advanceTimersByTimeAsync(2 * LOOK_MS);
    expect(asks).toBe(2);
    expect(pagesOpenNow()).toBe(false);
  });
});
