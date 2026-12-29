/**
 * F79 online payments (R-328): the admin app's pure rules and words. The server half (keys sealed,
 * signatures, idempotent mark-paid, late and failed payments, revoked connections) is tested in
 * deploy/panel/pay.test.mjs.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { upiBalanceNote, upiPayLink, validUpiId } from '../../src/crm/logic/upiPay';
import { paidDay, stuckWhy, sweepPaid, type SweepApi } from '../../src/crm/pay/PaidOnline';
import { qrPath } from '../../src/crm/pay/PayQr';
import { offWords, oauthBackWords, readFailed } from '../../src/crm/pay/PaymentsScreen';
import { PayRefused, deskPay, settleForDesk, tenDigits, type PayConnection, type PayRequest } from '../../src/crm/pay/payApi';
import { OFFERED_PROVIDERS, connectProblem, connectionLine, faultCode, justPaidOnline, linkProblem, onlineReference, payCaption, receiptMethod, requestLine, shownProviders, upiPlanNote } from '../../src/crm/pay/payWords';
import { activeProvider } from '../../src/crm/pay/useDeskPay';

const req = (o: Partial<PayRequest> = {}): PayRequest => ({
  id: 'pr_0123456789abcdef0123',
  kind: 'fee',
  memberId: 'm1',
  ref: 'ms1',
  amountP: 150000,
  label: 'Monthly',
  note: 'Receipt 2026-27-0042',
  upiId: 'irontemple@okhdfc',
  payee: 'Iron Temple',
  provider: 'razorpay',
  providerName: 'Razorpay',
  testMode: true,
  url: 'https://rzp.io/i/abc',
  status: 'open',
  failed: false,
  paidP: 0,
  method: null,
  paymentId: null,
  paidAt: null,
  late: false,
  receiptNo: null,
  recorded: false,
  createdAt: '2026-11-04T10:00:00.000Z',
  expiresAt: null,
  ...o,
});

const conn = (o: Partial<PayConnection> = {}): PayConnection => ({
  provider: 'razorpay',
  mode: 'test',
  testMode: true,
  via: 'keys',
  hint: '3456',
  on: true,
  offReason: '',
  connectedAt: '2026-11-04T10:00:00.000Z',
  ...o,
});

describe('UPI QR', () => {
  it('the QR carries the UPI ID, the payee, the exact amount and who pays for what', () => {
    const link = upiPayLink({ upiId: 'irontemple@okhdfc', payee: 'Iron Temple', amountP: 150000, note: upiPlanNote('Rahul Sharma', 'Gold') });
    expect(link).toBe('upi://pay?pa=irontemple@okhdfc&pn=Iron%20Temple&am=1500.00&cu=INR&tn=Rahul%2C%20Gold');
  });

  it('R-1207: the note is the first name and the plan, only with letters that UPI apps keep', () => {
    expect(upiPlanNote('Rahul Sharma', 'Gold')).toBe('Rahul, Gold');
    expect(upiPlanNote('Dr. Asha Verma', '3 Months / PT')).toBe('Asha, 3 Months PT');
    expect(upiPlanNote('राहुल शर्मा', 'Gold')).toBe('Gold');
    expect(upiPlanNote('Rahul Sharma', undefined)).toBe('Rahul');
    expect(upiPlanNote('Rahul Sharma', '  ')).toBe('Rahul');
    expect(upiPlanNote(null, null)).toBe('');
    expect(upiPayLink({ upiId: 'iron@okhdfc', payee: 'Iron Temple', amountP: 70_000, note: upiPlanNote('', '') })).not.toContain('tn=');
    // A long name with a long plan: at most 50 letters, and all of them are in the link.
    const long = upiPlanNote('Venkatanarasimharajuvaripeta Rao', 'Twelve Months Premium With Personal Training');
    expect(long).toBe('Venkatanarasimharaju, Twelve Months Premium With P');
    expect(long.length).toBeLessThanOrEqual(50);
    expect(upiPayLink({ upiId: 'iron@okhdfc', payee: 'Iron Temple', amountP: 70_000, note: long }).endsWith(`&tn=${encodeURIComponent(long)}`)).toBe(true);
  });

  it('R-1207: neither desk form guesses the next receipt number', () => {
    for (const name of ['CollectPaymentSheet', 'SellMembershipSheet']) {
      const text = readFileSync(fileURLToPath(new URL(`../../src/crm/ui/forms/${name}.tsx`, import.meta.url)), 'utf8');
      expect(text, name).toContain('upiPlanNote(');
      expect(text, name).not.toContain('nextReceiptNo');
    }
  });

  it('F484: the note of a payment from a receipt page names the receipt whose balance it pays, and is empty without a number', () => {
    expect(upiBalanceNote('2026-27/0042')).toBe('Balance of 2026-27-0042');
    expect(upiBalanceNote('A/2026-27/0042')).toBe('Balance of A-2026-27-0042');
    expect(upiBalanceNote(null)).toBe('');
    expect(upiBalanceNote('  ')).toBe('');
    // Every letter of it survives in the UPI link.
    expect(upiPayLink({ upiId: 'iron@okhdfc', payee: 'Iron Temple', amountP: 70_000, note: upiBalanceNote('2026-27/0042') })).toBe(
      'upi://pay?pa=iron@okhdfc&pn=Iron%20Temple&am=700.00&cu=INR&tn=Balance%20of%202026-27-0042',
    );
  });

  it('only a name@handle UPI ID makes a QR', () => {
    expect(validUpiId('irontemple@okhdfc')).toBe('irontemple@okhdfc');
    expect(validUpiId('9829012345@ybl')).toBe('9829012345@ybl');
    expect(validUpiId('irontemple')).toBeNull();
    expect(validUpiId('@okhdfc')).toBeNull();
    expect(validUpiId('')).toBeNull();
  });

  it('draws a square QR with a quiet zone, and a longer text makes a bigger code', () => {
    const small = qrPath('upi://pay?pa=a@b&am=1.00&cu=INR');
    const big = qrPath(`upi://pay?pa=irontemple@okhdfc&pn=${'Iron%20Temple%20'.repeat(8)}&am=1500.00&cu=INR`);
    expect(small.size).toBeGreaterThanOrEqual(21 + 8);
    expect(big.size).toBeGreaterThan(small.size);
    expect(small.d.startsWith('M')).toBe(true);
    expect(qrPath('x', 0).size).toBe(21);
  });

  it('the caption names the amount and the gym', () => {
    expect(payCaption(150000, 'Iron Temple')).toBe('Pay ₹1,500 to Iron Temple');
    expect(payCaption(150000, '')).toBe('Pay ₹1,500 to the gym');
  });
});

describe('phone numbers for the payment company', () => {
  it('keeps a 10-digit Indian mobile, from any common way of writing it', () => {
    expect(tenDigits('+91 98290 12345')).toBe('9829012345');
    expect(tenDigits('09829012345')).toBe('9829012345');
    expect(tenDigits('9829012345')).toBe('9829012345');
    expect(tenDigits('12345')).toBeNull();
    expect(tenDigits('1829012345')).toBeNull();
    expect(tenDigits(null)).toBeNull();
  });
});

describe('Settings -> Payments words', () => {
  it('says how a company is connected and never shows more than the last 4 letters', () => {
    expect(connectionLine('Razorpay', null)).toBe('Not connected.');
    expect(connectionLine('Razorpay', conn())).toBe('Connected with the key ending 3456.');
    expect(connectionLine('Razorpay', conn({ via: 'oauth' }))).toBe('Connected to your Razorpay account.');
    expect(connectionLine('Razorpay', conn({ on: false, offReason: 'revoked' }))).toMatch(/stopped this connection/);
    expect(connectionLine('Razorpay', conn({ on: false, offReason: 'bad_keys' }))).toMatch(/stopped accepting these keys/);
    expect(connectionLine('Razorpay', conn({ on: false, offReason: 'disconnected' }))).toBe('Not connected.');
  });

  it('a refused connect is said in plain words', () => {
    expect(connectProblem('BAD_KEYS', null, 'Cashfree')).toBe('Cashfree did not accept these keys. Check them and try again.');
    expect(connectProblem('CHECK', 'Use your test key (rzp_test_...).', 'Razorpay')).toBe('Use your test key (rzp_test_...).');
    expect(connectProblem('OWNER_ONLY', null, 'PayU')).toBe('Only the gym owner can connect a payment company.');
    expect(connectProblem('NO_MASTER_KEY', null, 'PayU')).toBe('Online payments are not switched on yet.');
    expect(connectProblem('WHAT', null, 'PayU')).toBe('Could not connect. Try again.');
    // Review round 4 (R4-15): the company did not answer the "same account?" check; nothing was saved.
    expect(connectProblem('CHECK_FAILED', null, 'Razorpay')).toBe('Could not check with Razorpay. Try again.');
  });

  it('with the server part off, the screen says "not switched on yet" (no buttons, no crash)', () => {
    const notYet = 'Online payments are not switched on yet. Until then, members can pay by the UPI QR above.';
    expect(offWords({ on: false, why: 'NOT_READY' })).toBe(notYet);
    expect(offWords({ on: false, why: 'NO_MASTER_KEY' })).toBe(notYet);
    expect(offWords({ on: true, connectOn: false, testMode: true, canManage: true, providers: [] })).toBe(notYet);
    expect(offWords({ on: true, connectOn: true, testMode: true, canManage: true, providers: [] })).toBeNull();
    expect(offWords(null)).toBeNull();
  });

  it('R-1398: a fault or no answer is never "not switched on yet"', () => {
    const fault = { on: false as const, why: 'FAILED' as const };
    const noAnswer = { on: false as const, why: 'OFFLINE' as const };
    expect(offWords(fault, true)).toBe('Could not read your online payments just now. Tap “Try again”.');
    expect(offWords(noAnswer, true)).toBe('Could not reach MettleUp. Check the internet, then tap “Try again”.');
    expect(offWords(noAnswer, false)).toBe('Turn on the member app and sign in to connect a payment company.');
    expect([readFailed(fault, true), readFailed(noAnswer, true), readFailed(noAnswer, false), readFailed({ on: false, why: 'NOT_READY' }, true), readFailed(null, true)]).toEqual([true, true, false, false, false]);

    expect(linkProblem(new Error('OFFLINE'))).toBe('No internet. Try again.');
    expect(linkProblem(new PayRefused('NOT_READY'))).toBe('Online payments are not switched on yet.');
    // The server says OFFLINE itself when the gym's database does not answer: that is not the internet of the desk.
    for (const e of [new PayRefused('HTTP_500'), new PayRefused('OFFLINE'), new Error('x'), 'x']) expect(linkProblem(e)).toBe('Could not make the payment link. Try again.');
    expect(linkProblem(new PayRefused('OFFLINE'), true)).toBe('Could not send it to their app. Try again.');
    expect(linkProblem(new PayRefused('BAD_KEY'))).toBe('You have been signed out. Sign in again.');
    expect([new Error('OFFLINE'), new PayRefused('OFFLINE'), new PayRefused('CHECK'), new Error('x'), null].map(faultCode)).toEqual(['OFFLINE', 'SERVER', 'CHECK', 'ERROR', 'ERROR']);
    expect(connectProblem(faultCode(new PayRefused('OFFLINE')), null, 'Razorpay')).toBe('Could not connect. Try again.');
  });

  it('the sign-in-with-the-company page coming back', () => {
    expect(oauthBackWords('connected')?.ok).toBe(true);
    expect(oauthBackWords('cancelled')).toEqual({ ok: false, text: 'Not connected: the sign-in was cancelled.' });
    expect(oauthBackWords('bad_state')?.ok).toBe(false);
    expect(oauthBackWords(null)).toBeNull();
  });

  it('payment links use the first connected company, and none while connecting is off', () => {
    const providers = [
      { id: 'razorpay' as const, name: 'Razorpay', fields: [], oauth: false, connection: conn({ on: false, offReason: 'disconnected' }) },
      { id: 'cashfree' as const, name: 'Cashfree', fields: [], oauth: false, connection: conn({ provider: 'cashfree' }) },
    ];
    expect(activeProvider({ on: true, connectOn: true, testMode: true, canManage: true, providers })?.id).toBe('cashfree');
    expect(activeProvider({ on: true, connectOn: false, testMode: true, canManage: true, providers })).toBeNull();
    expect(activeProvider({ on: false, why: 'NOT_READY' })).toBeNull();
  });

  it('R-547: the picker offers exactly Razorpay and Cashfree; a gym already on PayU or PhonePe still sees it', () => {
    const card = (id: 'razorpay' | 'cashfree' | 'payu' | 'phonepe', name: string, connection: PayConnection | null = null) => ({ id, name, fields: [], oauth: false, connection });
    const all = [card('razorpay', 'Razorpay'), card('cashfree', 'Cashfree'), card('payu', 'PayU'), card('phonepe', 'PhonePe')];
    expect(OFFERED_PROVIDERS).toEqual(['razorpay', 'cashfree']);
    expect(shownProviders(all).map((p) => p.id)).toEqual(['razorpay', 'cashfree']);
    // Already connected (on, or switched off by the company or by bad keys): still shown, so it works and can be disconnected.
    const onPayU = [all[0], all[1], card('payu', 'PayU', conn({ provider: 'payu' })), card('phonepe', 'PhonePe', conn({ provider: 'phonepe', on: false, offReason: 'bad_keys' }))];
    expect(shownProviders(onPayU).map((p) => p.id)).toEqual(['razorpay', 'cashfree', 'payu', 'phonepe']);
    // Once the gym disconnects it, it is gone.
    const gone = [all[0], all[1], card('payu', 'PayU', conn({ provider: 'payu', on: false, offReason: 'disconnected' }))];
    expect(shownProviders(gone).map((p) => p.id)).toEqual(['razorpay', 'cashfree']);
  });
});

describe('a payment link on the desk', () => {
  it('says waiting, paid (with how), late, failed, run out', () => {
    expect(requestLine(req())).toBe('Waiting for the payment…');
    expect(requestLine(req({ status: 'paid', paidP: 150000, method: 'card' }))).toBe('Paid ₹1,500 by card.');
    expect(requestLine(req({ status: 'paid', paidP: 150000, method: 'upi', late: true }))).toBe('Paid ₹1,500 by UPI, after the link was closed.');
    expect(requestLine(req({ failed: true }))).toBe('The last try did not go through. They can try again.');
    expect(requestLine(req({ status: 'expired' }))).toBe('This link has run out. Make a new one.');
    expect(requestLine(req({ status: 'cancelled' }))).toBe('This link was cancelled.');
  });

  it('the receipt carries the company and its payment id, and the right method', () => {
    expect(onlineReference(req({ paymentId: 'pay_ABC123' }))).toBe('Razorpay pay_ABC123');
    expect(receiptMethod(req({ method: 'bank' }))).toBe('bank');
    expect(receiptMethod(req())).toBe('upi');
  });
});

describe('payments that came in with no sheet open', () => {
  const memberships = [{ id: 'ms1', memberId: 'm1', priceP: 150000, joiningFeeP: 0 }];

  it('becomes a receipt by itself only when the plan is there and the amount is not more than due', () => {
    const live = { testMode: false };
    expect(stuckWhy(req({ status: 'paid', paidP: 150000, ...live }), memberships, () => 150000)).toBeNull();
    expect(stuckWhy(req({ status: 'paid', paidP: 150000, ...live }), memberships, () => 50000)).toBe('MORE_THAN_DUE');
    expect(stuckWhy(req({ status: 'paid', paidP: 150000, ref: 'gone', ...live }), memberships, () => 150000)).toBe('NO_MEMBERSHIP');
    expect(stuckWhy(req({ status: 'paid', paidP: 150000, memberId: 'm2', ...live }), memberships, () => 150000)).toBe('NO_MEMBERSHIP');
  });

  // Payment sweep (R-542, matrix D-04): anyone can "pay" a test link with a test card, so a test payment is never a
  // receipt, even when everything else fits.
  it('D-04 a TEST-mode payment never becomes a receipt by itself', () => {
    expect(stuckWhy(req({ status: 'paid', paidP: 150000, testMode: true }), memberships, () => 150000)).toBe('TEST_MODE');
  });

  // Review round 4 (R4-16): the automatic receipts for online fee payments ask the company once more first, as Approve
  // does: a payment refunded since never becomes a receipt; no answer = the receipt is made as before.
  it('R4-16 a refunded online fee never becomes a receipt by itself; the desk sees it', async () => {
    const saved: unknown[] = [];
    const recorded: string[] = [];
    const api = (refunded: boolean | 'down'): SweepApi => ({
      claim: (async (_k: string, id: string) => ({ token: `t-${id}`, request: req({ id }) })) as SweepApi['claim'],
      recorded: (async (_k: string, id: string) => {
        recorded.push(id);
        return req({ id });
      }) as SweepApi['recorded'],
      recheck: (async () => {
        if (refunded === 'down') throw new Error('OFFLINE');
        return { request: null, refunded };
      }) as SweepApi['recheck'],
    });
    const ctx = {
      snap: { memberships, payments: [], enquiries: [] } as never,
      unpaid: () => 150000,
      day: '2026-11-14',
      taker: { id: null, name: null },
      save: async (input: unknown) => {
        saved.push(input);
        return { receiptNo: 'R-1' };
      },
    };
    const paid = req({ status: 'paid', paidP: 150000, testMode: false, paymentId: 'pay_A1' });
    expect(await sweepPaid('k1', [paid], ctx, api(true))).toEqual([{ r: paid, why: 'REFUNDED' }]);
    expect([saved.length, recorded.length]).toEqual([0, 0]);
    expect(await sweepPaid('k1', [paid], ctx, api(false))).toEqual([]);
    expect([saved.length, recorded]).toEqual([1, [paid.id]]);
    expect(await sweepPaid('k1', [paid], ctx, api('down'))).toEqual([]);
    expect(saved.length).toBe(2);
  });

  it('the receipt is dated the day it was paid in India, never in the future', () => {
    // 4 Nov 2026, 11:30 pm in India is still 4 Nov there (6 pm UTC).
    expect(paidDay('2026-11-04T18:00:00.000Z', '2026-11-06')).toBe('2026-11-04');
    // 19:00 UTC is 12:30 am on 5 Nov in India.
    expect(paidDay('2026-11-04T19:00:00.000Z', '2026-11-06')).toBe('2026-11-05');
    expect(paidDay('2026-11-09T10:00:00.000Z', '2026-11-06')).toBe('2026-11-06');
    expect(paidDay(null, '2026-11-06')).toBe('2026-11-06');
    expect(paidDay('nonsense', '2026-11-06')).toBe('2026-11-06');
  });
});

// Review round 3 (R-550, matrix rows 71-72).
describe('desk money and the gym UPI ID', () => {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  const answerWith = (json: unknown) => {
    sent.length = 0;
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: { body: string }) => {
        sent.push({ url, body: JSON.parse(init.body) as Record<string, unknown> });
        return new Response(JSON.stringify(json), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }),
    );
  };
  afterEach(() => vi.unstubAllGlobals());

  it('R3-6 a staff login never sends the gym UPI ID; the owner still does', async () => {
    answerWith({ connectOn: false, testMode: true, canManage: false, providers: [] });
    await deskPay('k1', { upiId: 'someone@okaxis', name: 'Iron Temple', owner: false });
    expect(sent[0].url).toBe('/api/pay/desk');
    expect(sent[0].body).toEqual({ key: 'k1' });
    await deskPay('k1', { upiId: 'irontemple@okhdfc', name: 'Iron Temple', owner: true });
    expect(sent[1].body).toEqual({ key: 'k1', upiId: 'irontemple@okhdfc', payee: 'Iron Temple' });
  });

  it('R3-5 before the desk takes cash, the open links for that due are closed, and a payment just made comes back', async () => {
    answerWith({ paidOnline: req({ status: 'paid', paidP: 150000, testMode: false }), closed: 0 });
    const paid = await settleForDesk('k1', 'fee', 'ms1');
    expect(sent[0]).toEqual({ url: '/api/pay/settle', body: { key: 'k1', kind: 'fee', ref: 'ms1' } });
    expect(paid?.status).toBe('paid');
    answerWith({ paidOnline: null, closed: 2 });
    expect(await settleForDesk('k1', 'shop', 'o1')).toBeNull();
  });

  it('R4-14 the desk taking the rest of a due part paid online sends the amount it saves and what is due', async () => {
    answerWith({ paidOnline: null, closed: 0, onlineP: 50000 });
    expect(await settleForDesk('k1', 'fee', 'ms1', { amountP: 150000, dueP: 200000 })).toBeNull();
    expect(sent[0].body).toEqual({ key: 'k1', kind: 'fee', ref: 'ms1', amountP: 150000, dueP: 200000 });
  });

  it('R3-5 the desk is told plainly why the cash was not saved', () => {
    const r = req({ status: 'paid', paidP: 150000 });
    expect(justPaidOnline('fee', 'Ravi Kumar', r)).toBe(
      'Ravi Kumar has just paid ₹1,500 online, so this payment was not saved. The receipt for their online payment is made by itself in a few minutes.',
    );
    expect(justPaidOnline('shop', 'Ravi Kumar', r)).toBe(
      'Ravi Kumar has just paid ₹1,500 online for this order, so do not take money for it. Tap "Collected (paid)" again to hand it over.',
    );
    expect(justPaidOnline('fee', ' ', r).startsWith('This member has just paid')).toBe(true);
  });
});
