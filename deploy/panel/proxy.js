// The block-proof server address (owner R-40, built R-55, 22 Oct 2026). Both apps reach the gym server
// at https://forgeai.aakashpahuja.in/sb/... and this Worker passes each request on to Supabase's own
// address. From 24 Feb to 3 Mar 2026 Indian networks blocked supabase.co (a Section 69A order about
// someone else's project); our own address on Cloudflare keeps working through such a block.
//
// Passed through as it is: method, path after /sb, query, body (streamed), apikey and
// Authorization. Dropped: cookies (ours, never Supabase's business) and Cloudflare's own headers.
// Added (F550, R-1221): x-mu-caller, the caller's address signed by us, on calls to the gym server's
// functions and tables (/sb/rest/). Without it the gym server sees this Worker's address for every gym.
// No caching here: answers carry Supabase's own Cache-Control. The apps fall back to the direct
// address by themselves if this one ever fails (mobile cloud/address.ts, panel lib/supabase.ts).

import { hmacHex } from './phoneCode.js';

export const SUPABASE = 'https://hdxzqbdiokjklnypfisq.supabase.co';
export const PREFIX = '/sb';
/**
 * Review of R-55: an answer the apps can trust carries this header. Cloudflare's own error pages
 * (the free plan's daily limit, a Worker failure) do not, and our 502 says "unreachable"; the apps
 * then use Supabase's own address for a while (never sending the same request twice).
 */
export const STAMP = 'X-Forge-Proxy';

/** Is this one of ours? `/sb` and `/sb/...` only (never `/sbx`). PURE. */
export function isProxyPath(pathname) {
  return pathname === PREFIX || pathname.startsWith(PREFIX + '/');
}

/** Supabase's address for a request to `/sb/...`. PURE. */
export function targetUrl(url) {
  const path = url.pathname.slice(PREFIX.length) || '/';
  return SUPABASE + path + url.search;
}

/** F550: "v1|<ip>|<unix seconds>|<sig>". The gym server reads it in _caller_ip (supabase 0178). */
const CALLER = 'x-mu-caller';

// CALLER is dropped too: one that a caller typed in never goes on.
const DROP = ['host', 'cookie', 'cf-connecting-ip', 'cf-ipcountry', 'cf-ray', 'cf-visitor', 'cf-worker', 'x-forwarded-proto', 'x-real-ip', CALLER];

/** The headers sent on to Supabase. PURE (a new Headers). */
export function forwardHeaders(h) {
  const out = new Headers(h);
  for (const k of DROP) out.delete(k);
  return out;
}

/**
 * F550: the caller's address (as Cloudflare saw it) with our signature, or null. The secret is the one that
 * migration 0061 already shares with the gym server (phone_code_settings); nobody else can make this header.
 * Never throws: without it the call goes on and counts as before. The warning never holds the address.
 */
async function signedCaller(request, env) {
  try {
    const secret = env && env.PHONE_CODE_SECRET;
    const ip = (request.headers.get('CF-Connecting-IP') || '').trim();
    if (!secret || !ip) {
      console.warn(`[sb proxy] caller address not signed: ${secret ? 'no address' : 'no PHONE_CODE_SECRET'}`);
      return null;
    }
    const at = Math.floor(Date.now() / 1000);
    return `v1|${ip}|${at}|${await hmacHex(secret, `caller|${ip}|${at}`)}`;
  } catch (e) {
    console.warn('[sb proxy] caller address not signed:', e instanceof Error ? e.name : 'error');
    return null;
  }
}

export async function handleProxy(request, url, env, fetchImpl = fetch) {
  const target = targetUrl(url);
  const headers = forwardHeaders(request.headers);
  if (url.pathname.startsWith(`${PREFIX}/rest/`)) {
    const caller = await signedCaller(request, env);
    if (caller) headers.set(CALLER, caller);
  }
  // A WebSocket (Supabase realtime; neither app uses it today) goes through as the same request, with the same headers
  // as every other call.
  if ((request.headers.get('Upgrade') || '').toLowerCase() === 'websocket') return fetchImpl(new Request(target, { method: request.method, headers }));
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  try {
    const res = await fetchImpl(target, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: 'manual',
    });
    const out = new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });
    out.headers.set(STAMP, '1');
    // Whatever the gym server answers must never act as a page on the admin app's own address (where the
    // desks' keys live): no type sniffing, and a sandbox that runs nothing (security review, 24 Oct).
    out.headers.set('X-Content-Type-Options', 'nosniff');
    out.headers.set('Content-Security-Policy', "sandbox; default-src 'none'");
    return out;
  } catch (e) {
    console.error('[sb proxy] Supabase did not answer', request.method, url.pathname, e);
    return new Response(JSON.stringify({ message: 'The gym server could not be reached. Try again.' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', [STAMP]: 'unreachable' },
    });
  }
}

/**
 * R-153 step 2: the admin app's calls that make something for members' phones. After one of them
 * succeeds, the HQ Worker (service binding HQ_PUSH, deploy/hq/push.js) is told to send the pop-ups now
 * instead of at its next minute. PURE.
 */
// R-533: 'owner_answer_question' too, so a reply from the gym reaches the member's phone at once (it waited for HQ's
// next minute before).
// R-1251: 'owner_confirm_challenge_reward' too: giving a prize sends the winner a message.
// F402: and every desk call whose note a member waits for. `owner_save_challenge` is left out on purpose: one save can
// write 3,000 notes and nobody waits for them, so they go with HQ's next minute.
export const PUSH_RPCS = [
  'owner_send_message', 'owner_save_offer', 'owner_answer_question', 'owner_confirm_challenge_reward',
  'owner_decide_plan_request', 'owner_request_report', 'owner_set_order_status', 'owner_talk_reply',
  'owner_save_diet_plan', 'owner_save_measurement', 'desk_notice_send',
];
export function wantsPush(request, url, status) {
  if (request.method !== 'POST' || status < 200 || status >= 300) return false;
  const m = /^\/sb\/rest\/v1\/rpc\/([a-z_]+)\/?$/.exec(url.pathname);
  return Boolean(m && PUSH_RPCS.includes(m[1]));
}

/** The proxy's answer, unchanged; tells HQ to send (in the background) when wantsPush. Never throws. */
export function pushAfter(request, url, env, ctx, response) {
  try {
    if (env && env.HQ_PUSH && ctx && wantsPush(request, url, response.status)) {
      ctx.waitUntil(
        env.HQ_PUSH.fetch('https://hq.mettleup.fit/push/run', { method: 'POST' })
          .then((r) => r.body?.cancel())
          .catch((e) => console.warn('[sb proxy] could not tell HQ to send the pop-ups', e instanceof Error ? e.message : 'error')),
      );
    }
  } catch (e) {
    console.warn('[sb proxy] push kick', e instanceof Error ? e.message : 'error');
  }
  return response;
}
