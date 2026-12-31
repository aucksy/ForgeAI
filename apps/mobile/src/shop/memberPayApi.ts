/**
 * F79 online payments (R-328): the MettleUp app's calls to MettleUp's web server (deploy/panel/pay.js).
 * An older server without /api/pay, payments not switched on yet, and a refusal read as null, and the screens hide
 * the payment parts. R-1145: a read that got no answer is not "nothing to pay": apiPayMine then says 'missed' (a fee
 * that shows stays) and apiPayShop says why, so "Pay for this order" can be tried again. The renewal calls keep null.
 * Only the member's own key is sent.
 */

import { fetchWithTimeout } from '@/lib/fetchTimeout';
import { whyNoAnswer } from '@/lib/noAnswer';

import { PAY_URL, mineFromJson, requestFromJson, type MemberPayRequest, type MinePayAnswer, type PayShopProblem } from './memberPay';
import { renewInfoFromJson, renewPayFromJson, renewStartFromJson, type RenewInfo, type RenewPay } from './renewPay';

/**
 * R-1145: what a call came back with. 'off' = a server without this payment part; 'refused' = the server said no (the
 * order was collected or cancelled, or the gym removed her); 'noAnswer' = the server is busy or has a fault;
 * 'unreached' = nothing came back in time, or nothing that can be read.
 */
type PostAnswer = { json: unknown } | { miss: 'off' | 'refused' | 'noAnswer' | 'unreached' };

/** The `error` word of a refusal, or null when its body is not ours. */
async function errorWord(res: Response): Promise<unknown> {
  try {
    return ((await res.json()) as { error?: unknown } | null)?.error ?? null;
  } catch {
    // quiet: a page that is not JSON has no word for us; the status alone decides.
    return null;
  }
}

async function post(path: string, body: Record<string, unknown>): Promise<PostAnswer> {
  try {
    const res = await fetchWithTimeout(
      `${PAY_URL}/${path}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) },
      12_000,
    );
    if (res.ok) return { json: (await res.json()) as unknown };
    // An older server answers 404 without our word NOT_FOUND; with it, the order or the request is gone.
    if (res.status === 404) return { miss: (await errorWord(res)) === 'NOT_FOUND' ? 'refused' : 'off' };
    if (res.status === 408 || res.status === 429 || res.status >= 500) return { miss: 'noAnswer' };
    return { miss: 'refused' };
  } catch (e) {
    console.warn('[pay] no answer', path, e instanceof Error ? e.name : 'error');
    return { miss: 'unreached' };
  }
}

/** The answer of the calls whose screens read every miss as "nothing new" (null). */
async function postOrNull(path: string, body: Record<string, unknown>): Promise<unknown> {
  const a = await post(path, body);
  return 'json' in a ? a.json : null;
}

/**
 * The fees the gym asked this member to pay, and their shop-order payments. Null = hide; 'missed' = no answer this
 * time, so what shows stays as it is.
 */
export async function apiPayMine(memberKey: string): Promise<MinePayAnswer | null | 'missed'> {
  const a = await post('mine', { memberKey });
  if ('json' in a) return mineFromJson(a.json);
  return a.miss === 'noAnswer' || a.miss === 'unreached' ? 'missed' : null;
}

/** Ask the payment company again (after the member came back from paying). */
export async function apiPayCheck(memberKey: string, id: string): Promise<MemberPayRequest | null> {
  const json = (await postOrNull('member-check', { memberKey, id })) as { request?: unknown } | null;
  return json ? requestFromJson(json.request) : null;
}

/**
 * Pay for my shop order: the amount is the order's own, read by the server. Null = online payment is off at this gym;
 * a `problem` = why it did not start this time.
 */
export async function apiPayShop(memberKey: string, orderId: string): Promise<MemberPayRequest | null | { problem: PayShopProblem }> {
  const a = await post('shop', { memberKey, orderId });
  if ('json' in a) return requestFromJson((a.json as { request?: unknown } | null)?.request);
  if (a.miss === 'off') return null;
  return { problem: a.miss === 'unreached' ? await whyNoAnswer() : a.miss };
}

// ------------------------------------------------------------------ R-950: "Renew my plan" with "Pay now"

/** What the renew sheet may offer (pay now or at the desk) and this member's renewal payments. Null = as before. */
export async function apiRenewInfo(memberKey: string): Promise<RenewInfo | null> {
  return renewInfoFromJson(await postOrNull('renew-info', { memberKey }));
}

/** Start paying for a renewal request just sent: the amount is the plan's price on the gym server, never sent from here. */
export async function apiPayRenew(memberKey: string, requestId: string): Promise<{ pay: RenewPay } | { why: string }> {
  return renewStartFromJson(await postOrNull('renew', { memberKey, requestId }));
}

/** Back from the payment page or the UPI app: ask again. */
export async function apiRenewCheck(memberKey: string, id: string): Promise<RenewPay | null> {
  const json = (await postOrNull('renew-check', { memberKey, id })) as { pay?: unknown } | null;
  return json ? renewPayFromJson(json.pay) : null;
}

/** "I have paid" for a plain UPI payment: the desk checks it. */
export async function apiRenewSaid(memberKey: string, id: string): Promise<RenewPay | null> {
  const json = (await postOrNull('renew-said', { memberKey, id })) as { pay?: unknown } | null;
  return json ? renewPayFromJson(json.pay) : null;
}

/** Taking a renewal request back: its open payment is closed first (a paid one stays for the desk). Best effort. */
export async function apiRenewCancel(memberKey: string, requestId: string): Promise<void> {
  await post('renew-cancel', { memberKey, requestId });
}
