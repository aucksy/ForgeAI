import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { endsSignIn, FALLBACK_MS, HANG_MS, NAME_LIMIT_MS, SIGN_IN_LIMIT_MS, resetAddressSwitch, routedFetch, sessionKey, STAMP, usingDirect, viaOurAddress } from '@/cloud/address';

const DIRECT = 'https://hdxzqbdiokjklnypfisq.supabase.co';
const PROXY = 'https://forgeai.aakashpahuja.in/sb';

/** An answer that really came from the gym server through our Worker (proxy.js stamps it). */
const served = (body = '[]', status = 200) => new Response(body, { status, headers: { [STAMP]: '1' } });

describe('R-55: the block-proof server address (member app)', () => {
  beforeEach(() => resetAddressSwitch());

  it('what the app kept under the direct address stays readable', () => {
    expect(sessionKey(DIRECT)).toBe('sb-hdxzqbdiokjklnypfisq-auth-token');
  });

  it('our address failing to answer: that request is NOT sent again; the next ones go direct for 10 minutes', async () => {
    let t = 5_000;
    const calls: string[] = [];
    const base = vi.fn(async (input: RequestInfo | URL) => {
      const u = String(input);
      calls.push(u);
      if (u.startsWith(PROXY)) throw new TypeError('Network request failed');
      return new Response('[]');
    });
    const f = routedFetch(PROXY, DIRECT, base as unknown as typeof fetch, () => t);
    await expect(f(`${PROXY}/rest/v1/rpc/member_check_in`, { method: 'POST' })).rejects.toThrow('Network request failed');
    expect(calls).toEqual([`${PROXY}/rest/v1/rpc/member_check_in`]); // a check-in is never made twice
    await f(`${PROXY}/rest/v1/rpc/member_me`, { method: 'POST' });
    expect(calls[1]).toBe(`${DIRECT}/rest/v1/rpc/member_me`);
    t += FALLBACK_MS + 1;
    await expect(f(`${PROXY}/rest/v1/rpc/member_me`)).rejects.toThrow();
    expect(calls[2]).toBe(`${PROXY}/rest/v1/rpc/member_me`);
  });

  it("an answer without the gym server's stamp (Cloudflare's own page) is handed back, then the direct address", async () => {
    let t = 1_000;
    const calls: string[] = [];
    const base = vi.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return calls.length === 1 ? new Response('error code: 1027', { status: 429 }) : served();
    });
    const f = routedFetch(PROXY, DIRECT, base as unknown as typeof fetch, () => t);
    expect((await f(`${PROXY}/rest/v1/rpc/member_me`)).status).toBe(429); // never sent again
    expect(usingDirect(t)).toBe(true);
    await f(`${PROXY}/rest/v1/rpc/member_me`);
    expect(calls).toEqual([`${PROXY}/rest/v1/rpc/member_me`, `${DIRECT}/rest/v1/rpc/member_me`]);
    t += 1;
  });

  it('our own 502 ("unreachable") switches too; a real error answer from the server does not', async () => {
    const f1 = routedFetch(PROXY, DIRECT, (async () => new Response('{}', { status: 502, headers: { [STAMP]: 'unreachable' } })) as unknown as typeof fetch);
    await f1(`${PROXY}/rest/v1/x`);
    expect(usingDirect()).toBe(true);
    resetAddressSwitch();
    const f2 = routedFetch(PROXY, DIRECT, (async () => served('{"message":"INVALID_CODE"}', 400)) as unknown as typeof fetch);
    expect((await f2(`${PROXY}/rest/v1/rpc/join`)).status).toBe(400);
    expect(usingDirect()).toBe(false);
  });

  it('a request cancelled quickly keeps our address; one cancelled after 10 s of silence switches', async () => {
    let t = 0;
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    const quick = routedFetch(PROXY, DIRECT, (async () => {
      t += 2_000;
      throw abort;
    }) as unknown as typeof fetch, () => t);
    await expect(quick(`${PROXY}/rest/v1/a`)).rejects.toThrow('aborted');
    expect(usingDirect(t)).toBe(false);
    const hung = routedFetch(PROXY, DIRECT, (async () => {
      t += HANG_MS;
      throw abort;
    }) as unknown as typeof fetch, () => t);
    await expect(hung(`${PROXY}/rest/v1/a`)).rejects.toThrow('aborted');
    expect(usingDirect(t)).toBe(true);
  });

  it('R-1142: a stopped call of Expo (another name than AbortError) counts as stopped by us too', async () => {
    let t = 0;
    const slow = (ms: number) => {
      const ac = new AbortController();
      const base = (async () => {
        t += ms;
        ac.abort();
        throw new Error('Fetch request has been canceled');
      }) as unknown as typeof fetch;
      return routedFetch(PROXY, DIRECT, base, () => t)(`${PROXY}/rest/v1/a`, { signal: ac.signal });
    };
    await expect(slow(2_000)).rejects.toThrow('canceled');
    expect(usingDirect(t)).toBe(false);
    await expect(slow(HANG_MS)).rejects.toThrow('canceled');
    expect(usingDirect(t)).toBe(true);
  });

  it("a logo or shop photo saved with Supabase's address loads through ours; anything else is left alone", () => {
    const logo = `${DIRECT}/storage/v1/object/public/gym-logos/${'a'.repeat(48)}/logo.png`;
    expect(viaOurAddress(logo, DIRECT, PROXY)).toBe(`${PROXY}/storage/v1/object/public/gym-logos/${'a'.repeat(48)}/logo.png`);
    expect(viaOurAddress('https://example.com/p.jpg', DIRECT, PROXY)).toBe('https://example.com/p.jpg');
    expect(viaOurAddress(null, DIRECT, PROXY)).toBeNull();
    expect(viaOurAddress(logo, DIRECT, '')).toBe(logo); // no address of ours in this build: as saved
  });
});

describe('R-1298: the sign-in request has an end', () => {
  afterEach(() => vi.useRealTimers());
  const TOKEN = `${PROXY}/auth/v1/token?grant_type=id_token`;
  /** A server that never answers; only its cancel ends it. */
  const never = (input: unknown, init?: RequestInit) =>
    new Promise<Response>((_, no) => {
      init?.signal?.addEventListener('abort', () => no(Object.assign(new Error('Aborted'), { name: 'AbortError' })));
    });

  it('no answer in 30 seconds: the request ends, so "Try again" can start a new one', async () => {
    vi.useFakeTimers();
    let ended = '';
    void endsSignIn(never as unknown as typeof fetch)(TOKEN, { method: 'POST' }).then(
      () => { ended = 'answer'; },
      (e: Error) => { ended = e.name; },
    );
    await vi.advanceTimersByTimeAsync(SIGN_IN_LIMIT_MS - 1);
    expect(ended).toBe('');
    await vi.advanceTimersByTimeAsync(1);
    expect(ended).toBe('AbortError');
  });

  it('the answer came but its text hangs: it ends too, also for the WhatsApp sign-in; the name of Apple ends sooner', async () => {
    vi.useFakeTimers();
    // The text never ends, and a stop does not end it either (fetchTimeout.ts).
    const base = (async () => new Response(new ReadableStream({ start: () => undefined }), { status: 200, headers: { [STAMP]: '1' } })) as unknown as typeof fetch;
    for (const [url, method, ms] of [[TOKEN, 'POST', SIGN_IN_LIMIT_MS], [`${PROXY}/auth/v1/verify`, 'POST', SIGN_IN_LIMIT_MS], [`${PROXY}/auth/v1/user`, 'PUT', NAME_LIMIT_MS]] as const) {
      let ended = '';
      void endsSignIn(base)(url, { method }).then(
        () => { ended = 'answer'; },
        (e: Error) => { ended = e.name; },
      );
      await vi.advanceTimersByTimeAsync(ms - 1);
      expect(ended).toBe('');
      await vi.advanceTimersByTimeAsync(1);
      expect(ended).toBe('AbortError');
    }
  });

  it('negative: every other request is passed on as it is, and a quick answer is handed back', async () => {
    const seen: (AbortSignal | null | undefined)[] = [];
    const base = (async (_: unknown, init?: RequestInit) => {
      seen.push(init?.signal);
      return served('ok');
    }) as unknown as typeof fetch;
    await endsSignIn(base)(`${PROXY}/rest/v1/rpc/member_check_in`, { method: 'POST' });
    await endsSignIn(base)(`${PROXY}/auth/v1/token?grant_type=refresh_token`, { method: 'POST' });
    await endsSignIn(base)(`${PROXY}/auth/v1/user`, { method: 'GET' });
    expect(seen).toEqual([undefined, undefined, undefined]);
    expect(await (await endsSignIn(base)(TOKEN, { method: 'POST' })).text()).toBe('ok');
  });
});

describe('R-1298: a busy answer to a sign-in gets one second try', () => {
  beforeEach(() => resetAddressSwitch());
  const run = async (path: string, second: () => Promise<Response>, status = 429) => {
    const calls: string[] = [];
    const base = (async (input: unknown) => {
      calls.push(String(input));
      return String(input).startsWith(PROXY) ? served('busy', status) : second();
    }) as unknown as typeof fetch;
    const res = await routedFetch(PROXY, DIRECT, base, () => 1_000)(`${PROXY}${path}`, { method: 'POST', body: '{}' });
    return { calls, status: res.status, direct: usingDirect(1_000) };
  };
  const ok = async () => new Response('{}', { status: 200 });

  it('the second try goes to the own address of Supabase, one time, and its answer counts', async () => {
    const r = await run('/auth/v1/token?grant_type=id_token', ok);
    expect(r.calls).toEqual([`${PROXY}/auth/v1/token?grant_type=id_token`, `${DIRECT}/auth/v1/token?grant_type=id_token`]);
    expect(r.status).toBe(200);
    expect(r.direct).toBe(false); // our address works: it stays in use
  });

  it('no answer there: the first answer stands', async () => {
    const r = await run('/auth/v1/token?grant_type=refresh_token', async () => {
      throw new TypeError('Network request failed');
    });
    expect(r.calls).toHaveLength(2);
    expect(r.status).toBe(429);
  });

  it('no answer in 10 seconds there: the second try ends, and the first answer stands', async () => {
    vi.useFakeTimers();
    try {
      let status = 0;
      let calls = 0;
      const base = ((input: unknown, init?: RequestInit) => {
        calls += 1;
        if (String(input).startsWith(PROXY)) return Promise.resolve(served('busy', 429));
        return new Promise<Response>((_, no) => {
          init?.signal?.addEventListener('abort', () => no(Object.assign(new Error('Aborted'), { name: 'AbortError' })));
        });
      }) as unknown as typeof fetch;
      void routedFetch(PROXY, DIRECT, base, () => 1_000)(`${PROXY}/auth/v1/token?grant_type=id_token`, { method: 'POST', body: '{}' }).then((r) => {
        status = r.status;
      });
      await vi.advanceTimersByTimeAsync(9_999);
      expect(calls).toBe(2);
      expect(status).toBe(0);
      await vi.advanceTimersByTimeAsync(1);
      expect(status).toBe(429);
      expect(calls).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('negative: a wrong sign-in, and every request that is no sign-in, is never sent again', async () => {
    expect((await run('/auth/v1/token?grant_type=id_token', ok, 400)).calls).toHaveLength(1);
    expect((await run('/auth/v1/token?grant_type=id_token', ok, 200)).calls).toHaveLength(1);
    expect((await run('/rest/v1/rpc/member_check_in', ok)).calls).toHaveLength(1);
  });

  it('negative: the direct address is in use already: a busy answer there is handed back', async () => {
    const calls: string[] = [];
    const base = (async (input: unknown) => {
      calls.push(String(input));
      if (String(input).startsWith(PROXY)) throw new TypeError('Network request failed');
      return new Response('busy', { status: 429 });
    }) as unknown as typeof fetch;
    const f = routedFetch(PROXY, DIRECT, base, () => 1_000);
    await expect(f(`${PROXY}/auth/v1/token?grant_type=id_token`)).rejects.toThrow('Network request failed');
    expect((await f(`${PROXY}/auth/v1/token?grant_type=id_token`)).status).toBe(429);
    expect(calls).toHaveLength(2);
  });
});
