/**
 * R-1360 (F631): the check before "Make member" for a person who joined online (pay/joinMoneyStep.ts). The screens are in
 * e2e/paid-or-not-known.spec.mjs; the server's half is deploy/panel/payNoAnswer.test.mjs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { closeAfterAll, heldMoneyStep, joinMoneyStep, WAIT_MS, type JoinMoneyAnswer } from '../../src/crm/pay/joinMoneyStep';
import type { JoinPay } from '../../src/crm/pay/payApi';

const EID = 'join-1';
const pay = (o: Partial<JoinPay> = {}) => ({ id: 'pr_1', kind: 'join', ref: EID, status: 'open', provider: 'razorpay', testMode: false, said: false, amountP: 150000, paidP: 0, ...o }) as JoinPay;
const cancelled = async () => ({ status: 'cancelled' as const, testMode: false });
const step = (list: JoinPay[] | null, close: Parameters<typeof joinMoneyStep>[0]['close'] = cancelled) => joinMoneyStep({ enquiryId: EID, load: async () => list, close });

beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => undefined));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('people can pay when they join: read, then close', () => {
  it('nothing paid: go on; paid: stop; they say so: ask; not read: nobody knows', async () => {
    expect(await step([])).toBe('go');
    expect(await step([pay({ status: 'paid', paidP: 150000 })])).toBe('paid');
    expect(await step([pay({ provider: null, said: true })])).toBe('says');
    expect(await step(null)).toBe('unsure');
    expect(await joinMoneyStep({ enquiryId: EID, load: async () => Promise.reject(new Error('down')), close: cancelled })).toBe('unsure');
  });

  it('an open payment is closed first, only this person\'s', async () => {
    const close = vi.fn(cancelled);
    expect(await step([pay(), pay({ id: 'pr_2', ref: 'join-2' })], close)).toBe('go');
    expect(close.mock.calls).toEqual([['pr_1']]);
  });

  it('paid while it was closed: paid; in test mode: no real money; no answer or not closed: nobody knows', async () => {
    expect(await step([pay()], async () => ({ status: 'paid', testMode: false }))).toBe('paid');
    expect(await step([pay({ testMode: true })], async () => ({ status: 'paid', testMode: true }))).toBe('test');
    expect(await step([pay()], async () => ({ status: 'cancelled', testMode: false, asked: false }))).toBe('unsure');
    expect(await step([pay()], async () => Promise.reject(new Error('down')))).toBe('unsure');
    expect(await step([pay(), pay({ id: 'pr_0', status: 'cancelled', unsure: true })])).toBe('unsure');
  });

  it('6 seconds at most; the later answer is told once, and only then', async () => {
    vi.useFakeTimers();
    const late: JoinMoneyAnswer[] = [];
    let answer: (list: JoinPay[]) => void = () => undefined;
    const asked = joinMoneyStep({ enquiryId: EID, load: () => new Promise((r) => (answer = r)), close: cancelled, late: (x) => late.push(x) });
    await vi.advanceTimersByTimeAsync(WAIT_MS);
    expect(await asked).toBe('unsure');
    expect(late).toEqual([]);
    answer([pay({ status: 'paid', paidP: 150000 })]);
    await vi.advanceTimersByTimeAsync(1);
    expect(late).toEqual(['paid']);
    const quick = joinMoneyStep({ enquiryId: EID, load: async () => [], close: cancelled, late: (x) => late.push(x) });
    expect(await quick).toBe('go');
    await vi.advanceTimersByTimeAsync(WAIT_MS * 2);
    expect(late).toEqual(['paid']);
  });
});

describe('still works: join payments are held (all gyms today)', () => {
  it('the list on the screen decides, without a new question; only a person with an old online payment that nobody could check gets the question', async () => {
    const close = vi.fn(cancelled);
    expect(await heldMoneyStep(EID, [], close)).toBe('go');
    expect(await heldMoneyStep(EID, [pay({ status: 'cancelled', unsure: true })], close)).toBe('unsure');
    expect(await heldMoneyStep(EID, [pay({ status: 'cancelled', unsure: true, ref: 'join-other' })], close)).toBe('go');
    expect(close).not.toHaveBeenCalled();
  });

  it('an open payment from earlier is closed first, as before; when that fails the desk hears it', async () => {
    expect(await heldMoneyStep(EID, [pay()], cancelled)).toBe('go');
    expect(await heldMoneyStep(EID, [pay()], async () => ({ status: 'cancelled', testMode: false, asked: false }))).toBe('unsure');
    expect(await heldMoneyStep(EID, [pay()], async () => ({ status: 'paid', testMode: false }))).toBe('paid');
    expect(await heldMoneyStep(EID, [pay()], async () => Promise.reject(new Error('down')))).toBe('failed');
  });
});

describe('the desk went on without an answer', () => {
  it('after the save an open payment is closed; a list that cannot be read stops nothing', async () => {
    const close = vi.fn(cancelled);
    await closeAfterAll(EID, async () => [pay(), pay({ id: 'pr_2', status: 'cancelled' })], close);
    expect(close.mock.calls).toEqual([['pr_1']]);
    await closeAfterAll(EID, async () => null, close);
    await closeAfterAll(EID, async () => [pay()], async () => Promise.reject(new Error('down')));
    expect(close).toHaveBeenCalledTimes(1);
  });
});
