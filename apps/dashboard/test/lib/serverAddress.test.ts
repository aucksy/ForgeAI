import { createClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isLogoUrl, logoPath } from '../../src/crm/brand/brandLogic';
import { isPhotoUrl, photoPath } from '../../src/crm/shop/photo';
import { isNetworkFailure } from '../../src/crm/data/savedCopy';
import { savedPictureUrl } from '../../src/lib/supabase';
import { AGAIN_MS, DIRECT_WAIT_MS, DIRECT_WHOLE_MS, FALLBACK_MS, LOOKS, lookOf, RESEND_WITHIN_MS, routedFetch, serverBase, sessionKey, STAMP } from '../../src/lib/serverAddress';

const DIRECT = 'https://hdxzqbdiokjklnypfisq.supabase.co';
const PROXY = 'https://forgeai.aakashpahuja.in/sb';
const served = (body = 'ok', status = 200) => new Response(body, { status, headers: { [STAMP]: '1' } });

describe('R-55: the block-proof server address (admin app)', () => {
  it('our own site uses our address; anywhere else keeps the direct one', () => {
    expect(serverBase('forgeai.aakashpahuja.in', 'https://forgeai.aakashpahuja.in', DIRECT)).toBe(PROXY);
    // MettleUp (R-105): the new address uses its own /sb too.
    expect(serverBase('app.mettleup.fit', 'https://app.mettleup.fit', DIRECT)).toBe('https://app.mettleup.fit/sb');
    expect(serverBase('mettleup.fit', 'https://mettleup.fit', DIRECT)).toBe(DIRECT);
    expect(serverBase('localhost', 'http://localhost:4181', DIRECT)).toBe(DIRECT);
    expect(serverBase(null, null, DIRECT)).toBe(DIRECT);
  });

  it('the sign-in is kept under the name the direct address gives (no desk is signed out)', () => {
    expect(sessionKey(DIRECT)).toBe('sb-hdxzqbdiokjklnypfisq-auth-token');
  });

  it("review MUST-FIX: a logo or photo is SAVED with Supabase's own address, which the server accepts", () => {
    const ticket = 'a'.repeat(48);
    expect(isLogoUrl(savedPictureUrl('gym-logos', logoPath(ticket, 'logo-1.png')))).toBe(true);
    expect(isPhotoUrl(savedPictureUrl('product-photos', photoPath(ticket, 'p-1.jpg')))).toBe(true);
  });

  it('our address failing to answer: the request is NOT sent again, the next ones go direct for 10 minutes', async () => {
    let t = 1_000;
    const calls: string[] = [];
    const base = vi.fn(async (input: RequestInfo | URL) => {
      const u = String(input instanceof Request ? input.url : input);
      calls.push(u);
      if (u.startsWith(PROXY)) throw new TypeError('Failed to fetch');
      return new Response('ok');
    });
    const f = routedFetch(PROXY, DIRECT, base as unknown as typeof fetch, () => t);
    await expect(f(`${PROXY}/rest/v1/rpc/take_payment`, { method: 'POST' })).rejects.toThrow('Failed to fetch');
    expect(calls).toEqual([`${PROXY}/rest/v1/rpc/take_payment`]); // once: a payment is never saved twice
    await f(`${PROXY}/rest/v1/members?select=*`);
    expect(calls[1]).toBe(`${DIRECT}/rest/v1/members?select=*`);
    t += FALLBACK_MS + 1;
    await expect(f(`${PROXY}/rest/v1/members`)).rejects.toThrow();
    expect(calls[2]).toBe(`${PROXY}/rest/v1/members`); // back to ours after the 10 minutes
  });

  it("an answer without the gym server's stamp (Cloudflare's own page) switches; a real error answer does not", async () => {
    const calls: string[] = [];
    let n = 0;
    const base = vi.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input));
      n += 1;
      if (n === 1) return served('{"message":"no"}', 401); // the server's own refusal: stay
      if (n === 2) return new Response('error code: 1027', { status: 429 }); // Cloudflare's page: switch
      return served();
    });
    const f = routedFetch(PROXY, DIRECT, base as unknown as typeof fetch);
    expect((await f(`${PROXY}/auth/v1/token`)).status).toBe(401);
    // Changed by R-1264 (D3a): Cloudflare's own 429 comes before our code runs, so the gym server never got this request.
    // It is now sent one time on the direct address; before, the 429 came back to the screen.
    expect((await f(`${PROXY}/rest/v1/x`)).status).toBe(200);
    await f(`${PROXY}/rest/v1/y`);
    expect(calls).toEqual([`${PROXY}/auth/v1/token`, `${PROXY}/rest/v1/x`, `${DIRECT}/rest/v1/x`, `${DIRECT}/rest/v1/y`]);
  });

  it('a cancelled request (the screen closed) is not a failure of our address', async () => {
    const calls: string[] = [];
    const base = vi.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input));
      if (calls.length === 1) throw new DOMException('aborted', 'AbortError');
      return served();
    });
    const f = routedFetch(PROXY, DIRECT, base as unknown as typeof fetch);
    await expect(f(`${PROXY}/rest/v1/a`)).rejects.toThrow();
    await f(`${PROXY}/rest/v1/b`);
    expect(calls[1]).toBe(`${PROXY}/rest/v1/b`);
  });
});

// ------------------------------------------------------------------ R-1264: an open desk asks our own server much less

type Send = (url: string, init?: RequestInit) => Response | Promise<Response>;

const json = (body: unknown, status = 200, more: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...more } });
const oursSays = (body: unknown, status = 200) => json(body, status, { [STAMP]: '1' });
const noAnswer: Send = () => Promise.reject(new TypeError('Failed to fetch'));
/** Nothing ever comes; only the caller's stop ends it. */
const hangs: Send = (_url, init) =>
  new Promise<Response>((_, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
  });
/** The headers and the first letters come at once, the rest never. */
const halfAnswer: Send = (_url, init) =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode('[{"id":'));
        init?.signal?.addEventListener('abort', () => c.error(new DOMException('aborted', 'AbortError')));
      },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );

/** Two pretend addresses. `calls` says 'direct owner_orders' or 'ours crm_push', in order. */
function network(direct: Send, ours: Send) {
  const at = { direct, ours };
  const calls: string[] = [];
  const bodies: unknown[] = [];
  const base = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input instanceof Request ? input.url : input);
    const way = url.startsWith(DIRECT) ? 'direct' : 'ours';
    calls.push(`${way} ${url.split('/').pop() ?? ''}`);
    bodies.push(init?.body);
    return at[way](url, init);
  };
  const f = routedFetch(PROXY, DIRECT, base as unknown as typeof fetch);
  const ask = (fn: string, args: Record<string, unknown> = { p_key: 'k' }, init: RequestInit = {}) => f(`${PROXY}/rest/v1/rpc/${fn}`, { method: 'POST', body: JSON.stringify(args), ...init });
  return { at, calls, bodies, f, ask };
}
const records = { p_key: 'k', p_since: 12 };

describe('R-1264: what is a look', () => {
  it('each of the 22 names, and nothing that saves, signs in or stores', () => {
    const names = [
      'crm_pull', 'staff_new_pin_asks', 'staff_new_pin_state', 'owner_alert_list', 'owner_alerts', 'owner_alert_settings',
      'owner_orders', 'owner_offers', 'owner_plan_requests', 'owner_phone_links', 'owner_question_count', 'owner_talk_count',
      'owner_ai_wallet', 'owner_auto_reminders', 'owner_app_members', 'owner_products', 'owner_messages', 'desk_message_marks', 'desk_notice_marks',
      'owner_ai_questions', 'owner_questions', 'owner_web_push_on',
    ];
    expect([...LOOKS].sort()).toEqual([...names].sort());
    for (const n of names) expect(lookOf(`/rest/v1/rpc/${n}`, JSON.stringify(records)), n).toBe(n);
    for (const p of ['/rest/v1/rpc/owner_send_message', '/rest/v1/rpc/crm_push', '/rest/v1/rpc/staff_sign_in', '/auth/v1/token', '/storage/v1/object/x']) {
      expect(lookOf(p, JSON.stringify(records)), p).toBeNull();
    }
  });

  it('the first whole load is none: the log of the gym keeps it', () => {
    const path = '/rest/v1/rpc/crm_pull';
    expect(lookOf(path, '{"p_key":"k","p_since":0}')).toBeNull();
    expect(lookOf(path, '{"p_key":"k","p_since":12}')).toBe('crm_pull');
    expect(lookOf(path, undefined)).toBeNull();
  });
});

describe('R-1264: a look goes to the gym server directly, and by our address when that does not work', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('(a) the direct address answers: ours is never asked', async () => {
    const n = network(() => json([1]), () => oursSays([2]));
    expect(await (await n.ask('owner_orders')).json()).toEqual([1]);
    expect(n.calls).toEqual(['direct owner_orders']);
  });

  it('(b) refused: the same question by our address; ours for 10 minutes, then the direct one again', async () => {
    const n = network(noAnswer, () => oursSays([2]));
    expect(await (await n.ask('owner_orders')).json()).toEqual([2]);
    expect(n.calls).toEqual(['direct owner_orders', 'ours owner_orders']);
    expect(n.bodies[1]).toBe(n.bodies[0]);
    vi.advanceTimersByTime(FALLBACK_MS - 1);
    await n.ask('owner_alert_list');
    expect(n.calls.slice(2)).toEqual(['ours owner_alert_list']);
    vi.advanceTimersByTime(1);
    n.at.direct = () => json([1]);
    await n.ask('owner_orders');
    expect(n.calls.slice(3)).toEqual(['direct owner_orders']);
  });

  it('(c) no sign of an answer: our address is asked after 4 seconds', async () => {
    const n = network(hangs, () => oursSays([2]));
    const answer = n.ask('owner_orders');
    await vi.advanceTimersByTimeAsync(DIRECT_WAIT_MS - 1);
    expect(n.calls).toEqual(['direct owner_orders']);
    await vi.advanceTimersByTimeAsync(1);
    expect(await (await answer).json()).toEqual([2]);
    expect(n.calls).toEqual(['direct owner_orders', 'ours owner_orders']);
    expect(DIRECT_WAIT_MS).toBe(4_000);
  });

  it('(d) no internet: a network error, and the next look tries the direct address again', async () => {
    const n = network(noAnswer, noAnswer);
    await expect(n.ask('owner_orders')).rejects.toThrow('Failed to fetch');
    await expect(n.ask('owner_orders')).rejects.toThrow('Failed to fetch');
    expect(n.calls).toEqual(['direct owner_orders', 'ours owner_orders', 'direct owner_orders', 'ours owner_orders']);
  });

  it('(e) the gym server says no: that is the answer', async () => {
    const n = network(() => json({ message: 'BAD_KEY' }, 400), () => oursSays([2]));
    const res = await n.ask('owner_orders');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ message: 'BAD_KEY' });
    expect(n.calls).toEqual(['direct owner_orders']);
  });

  it('(f) the caller cancels: nothing else is sent, and the direct address stays first', async () => {
    const n = network(hangs, () => oursSays([2]));
    const stop = new AbortController();
    const answer = n.ask('owner_orders', { p_key: 'k' }, { signal: stop.signal });
    const said = expect(answer).rejects.toMatchObject({ name: 'AbortError' });
    await vi.advanceTimersByTimeAsync(1_000);
    stop.abort();
    await said;
    expect(n.calls).toEqual(['direct owner_orders']);
    n.at.direct = () => json([1]);
    await n.ask('owner_orders');
    expect(n.calls.slice(1)).toEqual(['direct owner_orders']);
  });

  it('(g) the browser says that there is no internet: only our address is asked', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    const n = network(() => json([1]), noAnswer);
    await expect(n.ask('owner_orders')).rejects.toThrow('Failed to fetch');
    expect(n.calls).toEqual(['ours owner_orders']);
  });

  it('(h) a half-blocked network: our address is asked after 8 seconds', async () => {
    const n = network(halfAnswer, () => oursSays([2]));
    const answer = n.ask('owner_orders');
    await vi.advanceTimersByTimeAsync(DIRECT_WHOLE_MS - 1);
    expect(n.calls).toEqual(['direct owner_orders']);
    await vi.advanceTimersByTimeAsync(1);
    expect(await (await answer).json()).toEqual([2]);
    expect(n.calls).toEqual(['direct owner_orders', 'ours owner_orders']);
    expect(DIRECT_WHOLE_MS).toBe(8_000);
  });

  it('(i) the page of a filter is no answer of the gym server', async () => {
    const n = network(() => new Response('<html>Sign in to this wifi</html>', { headers: { 'Content-Type': 'text/html' } }), () => oursSays([2]));
    expect(await (await n.ask('owner_orders')).json()).toEqual([2]);
    expect(n.calls).toEqual(['direct owner_orders', 'ours owner_orders']);
  });

  it('(j) the records stand in the queue of the saves: they take only a way that another look has proven', async () => {
    const n = network(() => json([1]), () => oursSays([2]));
    await n.ask('crm_pull', records);
    await n.ask('owner_orders');
    await n.ask('crm_pull', records);
    expect(n.calls).toEqual(['ours crm_pull', 'direct owner_orders', 'direct crm_pull']);
    n.at.direct = noAnswer;
    await n.ask('owner_orders');
    n.at.direct = () => json([1]);
    vi.advanceTimersByTime(FALLBACK_MS);
    n.calls.length = 0;
    await n.ask('crm_pull', records);
    await n.ask('owner_orders');
    await n.ask('crm_pull', records);
    expect(n.calls).toEqual(['ours crm_pull', 'direct owner_orders', 'direct crm_pull']);
  });

  it('(j2) one look failed and one worked at the same time: the way is not proven, also after 10 minutes', async () => {
    let direct = 0;
    let letOurs: (r: Response) => void = () => undefined;
    const n = network(
      () => (++direct === 1 ? Promise.reject(new TypeError('Failed to fetch')) : json([1])),
      () => new Promise<Response>((r) => (letOurs = r)),
    );
    const failed = n.ask('owner_orders');
    await vi.advanceTimersByTimeAsync(0);
    await n.ask('owner_alert_list'); // came back the direct way while the first one still waits for our address
    letOurs(oursSays([2]));
    await failed;
    vi.advanceTimersByTime(FALLBACK_MS);
    n.at.ours = () => oursSays([2]);
    n.calls.length = 0;
    await n.ask('crm_pull', records);
    expect(n.calls).toEqual(['ours crm_pull']);
  });

  it('(j3) small answers pass and the records hang: they hold the queue one time, not again every 10 minutes', async () => {
    const n = network((url, init) => (url.endsWith('crm_pull') ? halfAnswer(url, init) : json([1])), () => oursSays([2]));
    await n.ask('owner_orders');
    const first = n.ask('crm_pull', records);
    await vi.advanceTimersByTimeAsync(DIRECT_WHOLE_MS);
    await first;
    for (const wait of [FALLBACK_MS, FALLBACK_MS, FALLBACK_MS]) {
      vi.advanceTimersByTime(wait);
      await n.ask('owner_orders'); // small answers prove the way again
      n.calls.length = 0;
      await n.ask('crm_pull', records);
      expect(n.calls).toEqual(['ours crm_pull']);
    }
    vi.advanceTimersByTime(AGAIN_MS);
    await n.ask('owner_orders');
    n.at.direct = () => json([1]);
    n.calls.length = 0;
    await n.ask('crm_pull', records);
    expect(n.calls).toEqual(['direct crm_pull']);
  });

  it('(k) five looks fail together: one failure; after 10 minutes ONE look tries; then once an hour', async () => {
    const n = network(noAnswer, () => oursSays([2]));
    const five = ['owner_orders', 'owner_alert_list', 'owner_offers', 'owner_talk_count', 'owner_ai_wallet'];
    const tries = async () => {
      n.calls.length = 0;
      await Promise.all(five.map((fn) => n.ask(fn)));
      return n.calls.filter((c) => c.startsWith('direct ')).length;
    };
    expect(await tries()).toBe(5);
    vi.advanceTimersByTime(FALLBACK_MS - 1);
    expect(await tries()).toBe(0);
    vi.advanceTimersByTime(1);
    expect(await tries()).toBe(1);
    vi.advanceTimersByTime(AGAIN_MS - 1);
    expect(await tries()).toBe(0);
    vi.advanceTimersByTime(1);
    expect(await tries()).toBe(1);
    expect(AGAIN_MS).toBe(3_600_000);
  });

  it('(l) a short fault of our address while the direct one does not work: the next request goes to ours again', async () => {
    const n = network(noAnswer, () => oursSays([2]));
    await n.ask('owner_orders');
    n.at.ours = noAnswer;
    n.calls.length = 0;
    await expect(n.ask('crm_push')).rejects.toThrow('Failed to fetch');
    n.at.ours = () => oursSays(13);
    await n.ask('crm_push');
    await n.ask('owner_orders');
    expect(n.calls).toEqual(['ours crm_push', 'ours crm_push', 'ours owner_orders']);
  });

  it('(m) our address was marked as failed, then the direct one fails: ours works again for the next save', async () => {
    const n = network(noAnswer, noAnswer);
    await expect(n.ask('crm_push')).rejects.toThrow('Failed to fetch');
    n.at.ours = () => oursSays([2]);
    expect(await (await n.ask('owner_orders')).json()).toEqual([2]);
    await n.ask('crm_push');
    expect(n.calls).toEqual(['ours crm_push', 'direct owner_orders', 'ours owner_orders', 'ours crm_push']);
  });

  it('(n) the gym server itself is ill on both ways: its answer comes back and nothing is remembered', async () => {
    const n = network(noAnswer, () => oursSays({ message: 'busy' }, 503));
    expect((await n.ask('owner_orders')).status).toBe(503);
    await n.ask('owner_orders');
    expect(n.calls).toEqual(['direct owner_orders', 'ours owner_orders', 'direct owner_orders', 'ours owner_orders']);
  });

  it('(o) the real client: each address one time, and the desk knows that the internet is gone', async () => {
    vi.useRealTimers();
    const n = network(noAnswer, noAnswer);
    const client = createClient(PROXY, 'k', {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { transport: class {} as never }, // Node 20 has no WebSocket
      global: { fetch: n.f },
    });
    const { error } = await client.rpc('owner_orders', { p_key: 'k' });
    expect(n.calls).toEqual(['direct owner_orders', 'ours owner_orders']);
    expect(isNetworkFailure(error)).toBe(true);
  });
});

describe('R-1264: a save is sent again only when Cloudflare refused it before our code ran', () => {
  const limit = () => new Response('error code: 1027', { status: 429 });
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('(a) 429 without the stamp: one time on the direct address, with the same body', async () => {
    const n = network(() => json(13), limit);
    expect(await (await n.ask('crm_push')).json()).toBe(13);
    expect(n.calls).toEqual(['ours crm_push', 'direct crm_push']);
    expect(n.bodies[1]).toBe(n.bodies[0]);
  });

  it('(a2) and when the direct one gives no answer then, it is not sent a third time', async () => {
    const n = network(noAnswer, limit);
    await expect(n.ask('owner_talk_reply')).rejects.toThrow('Failed to fetch');
    expect(n.calls).toEqual(['ours owner_talk_reply', 'direct owner_talk_reply']);
  });

  it('(b) 429 of the gym server itself: given back', async () => {
    const n = network(() => json(13), () => oursSays({ message: 'too many' }, 429));
    expect((await n.ask('crm_push')).status).toBe(429);
    expect(n.calls).toEqual(['ours crm_push']);
  });

  it('(c, d) another error page, our own "unreachable", or no answer: never sent again (as before)', async () => {
    for (const ours of [() => new Response('error', { status: 500 }), () => json({ message: 'no' }, 502, { [STAMP]: 'unreachable' })]) {
      const n = network(() => json(13), ours);
      expect((await n.ask('crm_push')).ok).toBe(false);
      expect(n.calls).toEqual(['ours crm_push']);
    }
    const n = network(() => json(13), noAnswer);
    await expect(n.ask('crm_push')).rejects.toThrow('Failed to fetch');
    expect(n.calls).toEqual(['ours crm_push']);
  });

  it('(e) a 429 that comes 6 seconds later: the screen may have given up, so it is not sent again', async () => {
    const n = network(() => json(13), () => new Promise<Response>((r) => setTimeout(() => r(limit()), RESEND_WITHIN_MS + 1_000)));
    const answer = n.ask('crm_push');
    await vi.advanceTimersByTimeAsync(RESEND_WITHIN_MS + 1_000);
    expect((await answer).status).toBe(429);
    expect(n.calls).toEqual(['ours crm_push']);
  });

  it('(f) 429 while the direct address rests after two failures: it is tried now, and it stays the way', async () => {
    const n = network(noAnswer, () => oursSays([2]));
    await n.ask('owner_orders');
    vi.advanceTimersByTime(FALLBACK_MS);
    await n.ask('owner_orders'); // the second failure: the direct address would rest for an hour
    n.at.ours = limit;
    n.at.direct = () => json(13);
    n.calls.length = 0;
    expect(await (await n.ask('crm_push')).json()).toBe(13);
    await n.ask('crm_push');
    await n.ask('crm_pull', records);
    expect(n.calls).toEqual(['ours crm_push', 'direct crm_push', 'direct crm_push', 'direct crm_pull']);
  });
  it('(f2) and when the direct address still does not work, the save is sent there one time and its error is shown', async () => {
    const n = network(noAnswer, () => oursSays([2]));
    await n.ask('owner_orders');
    n.at.ours = limit;
    n.calls.length = 0;
    await expect(n.ask('owner_talk_reply')).rejects.toThrow('Failed to fetch');
    expect(n.calls).toEqual(['ours owner_talk_reply', 'direct owner_talk_reply']);
  });
});

describe('R-1318: a busy answer to a sign-in gets one second try', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const busy = (status = 429) => () => oursSays({ message: 'busy' }, status);
  const REFRESH = '/auth/v1/token?grant_type=refresh_token';
  const send = (n: ReturnType<typeof network>, path: string, init: RequestInit = {}) => n.f(`${PROXY}${path}`, { method: 'POST', body: '{"a":1}', ...init });

  it('(a) the second try goes to the direct address, one time, with the same body, and its answer counts', async () => {
    const n = network(() => json({ access_token: 'new' }), busy());
    const res = await send(n, REFRESH);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ access_token: 'new' });
    expect(n.calls).toEqual(['ours token?grant_type=refresh_token', 'direct token?grant_type=refresh_token']);
    expect(n.bodies[1]).toBe(n.bodies[0]);
  });

  it('(b) busy there too: that is the answer, there is no third try, and our address stays the first one', async () => {
    const n = network(() => json({ message: 'busy' }, 429), busy());
    expect((await send(n, REFRESH)).status).toBe(429);
    expect(n.calls).toHaveLength(2);
    await n.ask('crm_push');
    expect(n.calls[2]).toBe('ours crm_push');
  });

  it('(c) no answer there, or silence for 8 seconds: the first answer stands', async () => {
    const n = network(noAnswer, busy());
    expect((await send(n, REFRESH)).status).toBe(429);
    expect(n.calls).toHaveLength(2);
    const quiet = network(hangs, busy());
    const waits = send(quiet, REFRESH);
    await vi.advanceTimersByTimeAsync(DIRECT_WHOLE_MS + 1);
    expect((await waits).status).toBe(429);
    expect(quiet.calls).toHaveLength(2);
  });

  it('(d) negative: a wrong sign-in is never sent again', async () => {
    for (const status of [400, 401, 422, 500]) {
      const n = network(() => json({}), busy(status));
      expect((await send(n, REFRESH)).status).toBe(status);
      expect(n.calls).toHaveLength(1);
    }
  });

  it('(e) negative: a save, a file, a function and a sign-out that are answered "too many" are never sent again', async () => {
    for (const path of ['/rest/v1/rpc/crm_push', '/functions/v1/send', '/storage/v1/object/a', '/rest/v1/auth/v1/x', '/auth/v1/logout?scope=local']) {
      const n = network(() => json({}), busy());
      expect((await send(n, path)).status).toBe(429);
      expect(n.calls).toHaveLength(1);
    }
  });
});
