/**
 * R-1145: a payment that could not be read is not "nothing to pay". `apiPayMine` tells a read that got no answer
 * ('missed': what shows stays) apart from payments that are off (null: hidden), and `apiPayShop` says why "Pay for this
 * order" did not start. The other calls keep the null of today. The web server is a stand-in: `answer` is its next one.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ why: 'noAnswer' as 'offline' | 'noAnswer', asked: 0 }));

vi.mock('@/lib/noAnswer', () => ({
  whyNoAnswer: async () => {
    h.asked += 1;
    return h.why;
  },
}));

import { mergePayAnswer, requestFromJson, type MemberPayRequest, type PayKnown } from '@/shop/memberPay';
import { apiPayCheck, apiPayMine, apiPayRenew, apiPayShop, apiRenewCheck, apiRenewInfo, apiRenewSaid } from '@/shop/memberPayApi';

const KEY = 'member-key';
let answer: () => Promise<Response>;

const json = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status });
const page = (status: number) => async () => new Response('<html>not found</html>', { status });
const lost = async (): Promise<Response> => {
  throw new TypeError('Network request failed');
};
/** What fetchWithTimeout throws when the time is up. */
const late = async (): Promise<Response> => {
  throw Object.assign(new Error('aborted: no answer in time'), { name: 'AbortError' });
};

const row = { id: 'pr_1', kind: 'shop', ref: 'o-1', amountP: 120000, label: 'Order 7', status: 'open', upiId: 'gym@okbank', payee: 'QA Gym' };
const fee = { ...row, id: 'pr_2', kind: 'fee', ref: null };

beforeEach(() => {
  h.why = 'noAnswer';
  h.asked = 0;
  vi.stubGlobal('fetch', async () => answer());
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the fees and order payments of a member', () => {
  it('an answer gives the fees', async () => {
    answer = json(200, { on: true, requests: [fee], gymUpi: null });
    const a = await apiPayMine(KEY);
    expect(a).not.toBe('missed');
    expect((a as { requests: MemberPayRequest[] }).requests.map((r) => r.id)).toEqual(['pr_2']);
  });

  it('payments off, a server without this part and a key that is not known: hidden, as before', async () => {
    for (const next of [json(200, { on: false, why: 'NOT_READY' }), page(404), json(404, { error: 'Not found' }), json(401, { error: 'BAD_KEY' })]) {
      answer = next;
      expect(await apiPayMine(KEY)).toBeNull();
    }
  });

  it('a server fault, a busy server, a timeout and an answer that is no JSON: missed', async () => {
    for (const next of [json(500, { error: 'x' }), page(503), json(429, { error: 'SLOW_DOWN' }), late, lost, page(200)]) {
      answer = next;
      expect(await apiPayMine(KEY)).toBe('missed');
    }
  });
});

describe('Pay for this order', () => {
  it('the button starts the payment, and an answer with a problem keeps the button there', () => {
    const src = readFileSync(join(__dirname, '../../src/shop/PayPanel.tsx'), 'utf8');
    expect(src).toMatch(/problem === 'offline' \? W\.orderOffline : W\.orderNoAnswer/);
    expect(src).toMatch(/onPress=\{\(\) => void start\(\)\} testID="pay-panel-order-pay"/);
  });

  it('an answer gives the payment', async () => {
    answer = json(200, { on: true, request: row });
    expect(await apiPayShop(KEY, 'o-1')).toMatchObject({ id: 'pr_1', status: 'open' });
  });

  it('payments off, or an older server: null, so the line says that it is not set up', async () => {
    for (const next of [json(200, { on: false }), json(404, { error: 'Not found' }), page(404)]) {
      answer = next;
      expect(await apiPayShop(KEY, 'o-1')).toBeNull();
    }
  });

  it('an order that is gone, a key that is not known and a call that is not right: refused', async () => {
    for (const next of [json(404, { error: 'NOT_FOUND' }), json(401, { error: 'BAD_KEY' }), json(400, { error: 'BAD_REQUEST' })]) {
      answer = next;
      expect(await apiPayShop(KEY, 'o-1')).toEqual({ problem: 'refused' });
    }
    expect(h.asked).toBe(0);
  });

  it('a server fault: no answer, without asking the phone about its internet', async () => {
    answer = page(503);
    expect(await apiPayShop(KEY, 'o-1')).toEqual({ problem: 'noAnswer' });
    expect(h.asked).toBe(0);
  });

  it('nothing came back: the phone says if it has internet', async () => {
    answer = lost;
    h.why = 'offline';
    expect(await apiPayShop(KEY, 'o-1')).toEqual({ problem: 'offline' });
    answer = late;
    h.why = 'noAnswer';
    expect(await apiPayShop(KEY, 'o-1')).toEqual({ problem: 'noAnswer' });
  });
});

describe('still works', () => {
  it('the other calls give for a server fault what they gave before', async () => {
    answer = page(503);
    expect(await apiPayCheck(KEY, 'pr_1')).toBeNull();
    expect(await apiRenewInfo(KEY)).toBeNull();
    expect(await apiPayRenew(KEY, 'rq_1')).toEqual({ why: 'OFFLINE' });
    expect(await apiRenewCheck(KEY, 'rp_1')).toBeNull();
    expect(await apiRenewSaid(KEY, 'rp_1')).toBeNull();
  });

  it('a paid order stays paid when the next read fails', async () => {
    const paid = requestFromJson({ ...row, status: 'paid', paidP: 120000 }) as MemberPayRequest;
    const known: PayKnown = { reached: true, full: false, at: 1, requests: [paid] };
    answer = page(503);
    const next = await apiPayMine(KEY);
    expect(mergePayAnswer(known, next === 'missed' ? null : next)).toEqual(known);
  });
});
