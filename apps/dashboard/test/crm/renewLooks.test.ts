/**
 * R-1264 (D2a): how often Today asks for renewals that were paid online (logic/renewLooks.ts). The card itself, with a paid
 * renewal in a gym that takes no online payments any more, is in e2e/r950-renewpay-uat.spec.mjs (this lane draws no page).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asksRenewsAgain, hasPayCompany, startRenewLooks, takesRenewPays } from '../../src/crm/logic/renewLooks';
import type { PollHost } from '../../src/crm/logic/visiblePoll';
import type { DeskPay } from '../../src/crm/pay/payApi';

const MIN = 60_000;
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

beforeEach(() => {
  vi.useFakeTimers();
  shown = true;
  heard.length = 0;
});
afterEach(() => vi.useRealTimers());

describe('R-1264: the look for renewals paid online', () => {
  it('no online payments: one time in an hour, also when the page comes back to the front', async () => {
    const ask = vi.fn(async () => true);
    const stop = startRenewLooks(ask, false, undefined, host);
    await vi.advanceTimersByTimeAsync(30 * MIN);
    for (const f of heard) f();
    await vi.advanceTimersByTimeAsync(30 * MIN);
    expect(ask).toHaveBeenCalledTimes(1);
    stop();
  });

  it('online payments on: at once, then every 5 minutes', async () => {
    const ask = vi.fn(async () => true);
    const stop = startRenewLooks(ask, true, undefined, host);
    await vi.advanceTimersByTimeAsync(0);
    expect(ask).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(59 * MIN);
    expect(ask).toHaveBeenCalledTimes(12);
    stop();
    await vi.advanceTimersByTimeAsync(60 * MIN);
    expect(ask).toHaveBeenCalledTimes(12);
  });

  it('no online payments and no answer the first time: asked again until one comes, so a paid renewal is not lost', async () => {
    const answers = [false, false, true];
    const ask = vi.fn(async () => answers.shift() ?? true);
    const stop = startRenewLooks(ask, false, undefined, host);
    await vi.advanceTimersByTimeAsync(60 * MIN);
    expect(ask).toHaveBeenCalledTimes(3);
    stop();
  });

  it('a page that opens hidden asks when it is seen', async () => {
    shown = false;
    const ask = vi.fn(async () => true);
    const stop = startRenewLooks(ask, false, undefined, host);
    await vi.advanceTimersByTimeAsync(20 * MIN);
    expect(ask).not.toHaveBeenCalled();
    shown = true;
    for (const f of heard) f();
    await vi.advanceTimersByTimeAsync(0);
    expect(ask).toHaveBeenCalledTimes(1);
    stop();
  });

  it('who is asked again and again: only a gym whose members can start a renewal payment now (as renewPay.js renewOffer)', () => {
    const on = (more: object = {}): DeskPay => ({ on: true, connectOn: true, testMode: false, canManage: true, providers: [], switches: { ready: true, app: true, web: true }, ...more });
    const company = [{ id: 'razorpay', connection: { on: true } }];
    // Our server says `on` to every gym: that alone is not a gym that takes online payments.
    expect(takesRenewPays(on(), true, null)).toBe(false);
    expect(takesRenewPays(on(), true, 'gym@upi')).toBe(true);
    expect(takesRenewPays(on({ providers: company }), true, null)).toBe(true);
    expect(takesRenewPays(on({ providers: company }), false, 'gym@upi')).toBe(false);
    expect(takesRenewPays(on({ providers: company, switches: { ready: true, app: false, web: true } }), true, 'gym@upi')).toBe(false);
    expect(takesRenewPays(on({ switches: undefined }), true, 'gym@upi')).toBe(false);
    expect(takesRenewPays({ on: false, why: 'OFFLINE' }, true, 'gym@upi')).toBe(false);
    expect(takesRenewPays(null, true, 'gym@upi')).toBe(false);
  });

  it('nobody knows the payment state (no internet, a server error): it goes on, but not while join payments are held', () => {
    for (const why of ['OFFLINE', 'FAILED'] as const) {
      expect(asksRenewsAgain({ on: false, why }, true, null), why).toBe(true);
      expect(asksRenewsAgain({ on: false, why }, false, null), why).toBe(false);
    }
    expect(asksRenewsAgain({ on: false, why: 'NOT_READY' }, true, 'gym@upi')).toBe(false);
    expect(asksRenewsAgain(null, true, 'gym@upi')).toBe(false); // not read yet: the first question is asked anyway
  });

  it('the receipts job: again and again only in a gym that has, or had, a payment company', () => {
    const state = (connection: object | null) => ({ on: true, connectOn: true, testMode: false, canManage: true, providers: [{ id: 'razorpay', connection }] }) as unknown as DeskPay;
    expect(hasPayCompany(state(null))).toBe(false);
    expect(hasPayCompany(state({ on: true }))).toBe(true);
    expect(hasPayCompany(state({ on: false, offReason: 'disconnected' })), 'a late payment can come after a disconnect').toBe(true);
    expect(hasPayCompany({ on: false, why: 'NOT_READY' })).toBe(false);
    expect(hasPayCompany(null)).toBe(false);
    const job = readFileSync(join(__dirname, '../../src/crm/pay/paidOnlineJob.tsx'), 'utf8');
    expect(job).toContain('startRenewLooks(sweep, hasCompany)');
  });

  it('the joined-online card: again and again while join payments are live or a payment is open; not the owner\'s own switch', () => {
    const card = readFileSync(join(__dirname, '../../src/crm/ui/JoinedOnlineCard.tsx'), 'utf8');
    expect(card).toContain("const askAgain = joinPay || pays.some((p) => p.status === 'open');");
    expect(card).toContain('startRenewLooks(async () => (await load()) !== null, askAgain, EVERY_MS)');
  });

  it('the card uses it, with the true state of the payments', () => {
    const card = readFileSync(join(__dirname, '../../src/crm/ui/PlanRequestsCard.tsx'), 'utf8');
    expect(card).toContain('startRenewLooks(loadPays, payOn)');
    expect(card).toContain('asksRenewsAgain(useDeskPay().state, useJoinPayOn(), snapshot.gym.upiId)');
    expect(card).not.toContain('startVisiblePoll');
  });
});
