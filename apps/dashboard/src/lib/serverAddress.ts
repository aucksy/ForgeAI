/**
 * The block-proof server address (owner R-40, built R-55, 22 Oct 2026). On our own site the panel
 * reaches the gym server at <our address>/sb (https://app.mettleup.fit/sb since MettleUp, R-105; the
 * old https://forgeai.aakashpahuja.in/sb stays for good; deploy/panel/proxy.js passes it
 * on to Supabase), so a block of supabase.co in India (24 Feb - 3 Mar 2026) cannot stop the desk.
 * Anywhere else (a laptop's dev server, the journeys, a preview) it keeps Supabase's own address.
 *
 * If a request through our address cannot even be sent (a network error, not an error answer),
 * the next ten minutes use the direct address. The failed request itself is NOT sent again: a
 * payment or a check-in must never be saved twice; the screen's own "try again" handles it.
 *
 * R-1264 (25 Dec 2026): all gyms share 100,000 free Cloudflare requests a day, and one open panel used about 700 an hour
 * to ask "anything new?". So what a panel asks again and again (LOOKS, only reads) goes to the direct address FIRST, and by
 * our address in the same look when the direct one does not answer. Saves, sign-in and the first whole load go by our
 * address, as before. One more exception: a request that Cloudflare itself refused (429 without our stamp) never reached the
 * gym server, so it goes one time to the direct address.
 *
 * R-1318 (26 Dec 2026): a sign-in that the gym server answered "too many" (429) was not done, so it is asked one time more at
 * the direct address. No answer there in DIRECT_WHOLE_MS: the first answer stands. Only sign-in calls, never a save, and
 * never a sign-out (its good answer is empty, so tryDirect would call it no answer).
 */
export const OUR_HOSTS: readonly string[] = ['app.mettleup.fit', 'forgeai.aakashpahuja.in'];
export const PROXY_PATH = '/sb';
/** How long the direct address is used after our address failed. */
export const FALLBACK_MS = 10 * 60_000;

/** The address the client is made with: ours on our site, else the direct one. PURE. */
export function serverBase(hostname: string | null | undefined, origin: string | null | undefined, direct: string): string {
  return hostname && OUR_HOSTS.includes(hostname) && origin ? `${origin}${PROXY_PATH}` : direct;
}

/**
 * supabase-js keeps the sign-in under a name made from its address. Keep the name the direct
 * address gives, so a desk signed in before the switch stays signed in. PURE.
 */
export function sessionKey(direct: string): string {
  return `sb-${new URL(direct).hostname.split('.')[0]}-auth-token`;
}

/** R-1264: what an open panel asks again and again. Only reads: sending one two times changes nothing. */
export const LOOKS: ReadonlySet<string> = new Set([
  'crm_pull', 'staff_new_pin_asks', 'staff_new_pin_state', 'owner_alert_list', 'owner_alerts', 'owner_alert_settings',
  'owner_orders', 'owner_offers', 'owner_plan_requests', 'owner_phone_links', 'owner_question_count', 'owner_talk_count',
  'owner_ai_wallet', 'owner_auto_reminders', 'owner_app_members', 'owner_products', 'owner_messages', 'desk_message_marks',
  'desk_notice_marks', 'owner_ai_questions', 'owner_questions', 'owner_web_push_on',
]);
/** The direct address has this long for the first sign of an answer, and this long for the whole answer. */
export const DIRECT_WAIT_MS = 4_000;
export const DIRECT_WHOLE_MS = 8_000;
/** After the second failure in a row the direct address is tried again only after this long (after the first: FALLBACK_MS). */
export const AGAIN_MS = 60 * 60_000;
/** A save that Cloudflare refused is sent again only this soon: later the screen has given up (shop/api.ts, 15 seconds). */
export const RESEND_WITHIN_MS = 5_000;
/** The name of the look, or null. `path` starts after the base. The first whole load (p_since 0) is no look: the gym's log keeps it. PURE. */
export function lookOf(path: string, body: unknown): string | null {
  const fn = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(path)?.[1];
  if (fn === undefined || !LOOKS.has(fn)) return null;
  if (fn === 'crm_pull' && !(typeof body === 'string' && /"p_since":\s*[1-9]/.test(body))) return null;
  return fn;
}

type Fetch = typeof fetch;

/** The header our Worker puts on every answer that really came from the gym server (proxy.js). */
export const STAMP = 'X-Forge-Proxy';

/**
 * Did our address fail with this answer? An answer without our Worker's stamp is Cloudflare's own
 * page (the free plan's daily limit, a Worker failure); "unreachable" is our Worker's 502. PURE.
 */
export function proxyFailed(res: { headers: { get(name: string): string | null } }): boolean {
  const stamp = res.headers.get(STAMP);
  return stamp === null || stamp === 'unreachable';
}

/**
 * The panel's way to the gym server (R-55, R-1264). A look: the direct address first, then ours. Everything else: ours, and
 * the direct one for 10 minutes after ours failed (no answer, or an answer that is not the gym server's). A request that is
 * not a look is never sent again when its answer is unknown (a payment or a check-in is never saved twice); only one that
 * Cloudflare refused with 429 before our code ran goes again, one time. Typed loosely inside, whatever the lib's `fetch`
 * type says.
 */
export function routedFetch(proxyBase: string, direct: string, base: Fetch, now: () => number = Date.now): Fetch {
  const call = base as unknown as (input: unknown, init?: RequestInit) => Promise<Response>;
  let directUntil = 0; // our address failed: the direct one until then (as today)
  let ourUntil = 0; // R-1264: the direct address failed: ours until then
  let fails = 0; // failures of the direct address in a row
  let proven = false; // a look came back the direct way since the last failure
  let recordsUntil = 0; // the records hung the direct way, though smaller answers pass: ours for them until then
  let trying = false; // after a failure one look at a time tries again
  const fail = (why: string, e?: unknown) => {
    if (now() < ourUntil) return void console.warn(`[server] our address failed (${why}); the direct one does not work here either`, e ?? '');
    directUntil = now() + FALLBACK_MS;
    console.warn(`[server] our address failed (${why}); the direct one for 10 minutes`, e ?? '');
  };
  /** The whole answer of the direct address, or null when the direct way did not work. Throws only when the caller cancelled. */
  const tryDirect = async (path: string, init?: RequestInit): Promise<Response | null> => {
    const stop = new AbortController();
    const given = init?.signal;
    const pass = () => stop.abort();
    if (given?.aborted) stop.abort();
    given?.addEventListener('abort', pass);
    const first = setTimeout(pass, DIRECT_WAIT_MS);
    const whole = setTimeout(pass, DIRECT_WHOLE_MS);
    try {
      const res = await call(direct + path, { ...init, signal: stop.signal });
      clearTimeout(first);
      const text = await res.text(); // the whole answer inside the time: a half-blocked network must not hold the desk
      if (!/json/i.test(res.headers.get('Content-Type') ?? '')) return null; // the gym server always answers a look in JSON
      return new Response(text, { status: res.status, statusText: res.statusText, headers: res.headers });
    } catch (e) {
      if (given?.aborted) throw e;
      return null;
    } finally {
      clearTimeout(first);
      clearTimeout(whole);
      given?.removeEventListener('abort', pass);
    }
  };
  return (async (input: unknown, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
    const ours = url.startsWith(proxyBase + '/') && (typeof input === 'string' || input instanceof URL);
    const path = ours ? url.slice(proxyBase.length) : '';
    const startedAt = now();
    const look = ours ? lookOf(path, init?.body) : null;
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    // 1. A look: the direct address first. The records (crm_pull) hold the desk's queue, so they never try a way that is not proven.
    if (look && online && now() >= ourUntil && (look === 'crm_pull' ? proven && now() >= recordsUntil : fails === 0 || !trying)) {
      trying = true;
      let res: Response | null;
      try {
        res = await tryDirect(path, init);
      } finally {
        trying = false;
      }
      if (res) {
        if (now() >= ourUntil) {
          proven = true;
          fails = 0;
        }
        return res;
      }
      // 2. The same look through our address, whatever `directUntil` says: the direct one just failed.
      proven = false;
      const second = await call(input, init); // no answer here too: the internet is gone, nothing is remembered
      if (proxyFailed(second)) throw new TypeError('Failed to fetch');
      // A network can let small answers through and hold the records: each new try of them would hold a save (R-1264 review).
      if (second.status < 500 && look === 'crm_pull') recordsUntil = now() + AGAIN_MS;
      if (second.status < 500 && now() >= ourUntil) {
        fails += 1;
        proven = false; // another look may have come back between the two asks (test j2)
        ourUntil = now() + (fails === 1 ? FALLBACK_MS : AGAIN_MS);
        directUntil = 0;
        console.warn('[server] the direct address did not answer; ours for a while');
      }
      return second;
    }
    // 3. Everything else: as before R-1264, and not the direct address while it is known not to work (but see `refused`).
    if (ours && now() < directUntil && now() >= ourUntil) return call(direct + path, init);
    const viaProxy = url.startsWith(proxyBase + '/');
    try {
      const res = await call(input, init);
      if (viaProxy && proxyFailed(res)) {
        // D3a: Cloudflare refused it before our code ran (the free requests of the day are used up), so the gym server never got
        // it. Our address stays shut until 05:30, so the direct one is used now, also when it failed before.
        const refused = ours && res.status === 429 && res.headers.get(STAMP) === null;
        if (refused) ourUntil = 0;
        fail(`answer ${res.status} without the gym server's stamp`);
        if (refused && now() - startedAt <= RESEND_WITHIN_MS) return call(direct + path, init);
      } else if (ours && res.status === 429 && path.startsWith('/auth/v1/') && !path.startsWith('/auth/v1/logout')) {
        return (await tryDirect(path, init)) ?? res; // R-1318: a busy sign-in gets one second try
      }
      return res;
    } catch (e) {
      if (viaProxy && !(e instanceof DOMException && e.name === 'AbortError')) fail('no answer', e);
      throw e;
    }
  }) as unknown as Fetch;
}
