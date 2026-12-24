// F484 / R-1181: the private link to one receipt, app.mettleup.fit/r#<48 hex> (plan: openspec/changes/
// receipt-link-on-whatsapp, design D7). Two parts:
//  - receiptPage(): GET /r gives the static page (apps/dashboard/receipt.html). The secret stands after "#", so it is
//    never in this request.
//  - handleReceipt(): POST /api/receipt {"t":"<48 hex>"}: asks the gym server (receipt_link_open, supabase 0177) and
//    passes on its answer. Every refusal is the same 404 ENDED, so nobody can tell a wrong link from an ended one.
// No limit on wrong links, on purpose: thousands of phones in India share one mobile address, and 192 random bits
// already stop every guess. Nothing is kept here (no D1).
// LOGS: result codes only. Never the secret, a name, a number, an amount, or the text of a server's or a program's error.

const TAG = '[receipt]';
const MAX_BYTES = 200;

/** On the page and on every answer. */
const HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

/** The page only: public/_headers sets this on every page of the panel, and the new header list below would lose it. */
const HSTS = 'max-age=31536000';

/** The page's own security policy: no visit counter, no crash report and no other site ever runs on it. */
export const RECEIPT_CSP =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https://hdxzqbdiokjklnypfisq.supabase.co; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function answer(status, body, more = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8', ...more } });
}

function refused(status, error, more) {
  console.warn(`${TAG} ${status} ${error}`);
  return answer(status, { error }, more);
}

/**
 * GET /r, /r/, /receipt, /receipt.html: the same page for everyone (also for WhatsApp's preview robot). The static files are asked
 * with a fresh request, so a browser's "not modified" question can never bring back a page with another policy, and the
 * headers are a NEW list with only their Content-Type: public/_headers sets a policy on every page, and exactly one
 * may go out.
 */
export async function receiptPage(request, env) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return refused(405, 'METHOD', { Allow: 'GET, HEAD' });
  const page = await env.ASSETS.fetch(new Request(new URL('/receipt', request.url)));
  return new Response(request.method === 'HEAD' ? null : page.body, {
    status: 200,
    headers: {
      ...HEADERS,
      'Strict-Transport-Security': HSTS,
      'Content-Type': page.headers.get('Content-Type') || 'text/html; charset=utf-8',
      'Content-Security-Policy': RECEIPT_CSP,
    },
  });
}

/** The 48 hex characters in the body, or null for anything else. */
function ticketIn(raw) {
  try {
    const t = JSON.parse(raw)?.t;
    return typeof t === 'string' && /^[0-9a-f]{48}$/.test(t) ? t : null;
  } catch {
    return null;
  }
}

/** POST /api/receipt. `rpc(fn, args)` -> {status, data} calls the gym server (worker.js). */
export async function handleReceipt(request, env, rpc) {
  if (request.method !== 'POST') return refused(405, 'METHOD', { Allow: 'POST' });
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BYTES) return refused(413, 'TOO_LONG');
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BYTES) return refused(413, 'TOO_LONG');
  const ticket = ticketIn(raw);
  if (!ticket) return refused(404, 'ENDED');
  let r;
  try {
    r = await rpc('receipt_link_open', { p_ticket: ticket });
  } catch {
    return refused(503, 'TRY_AGAIN');
  }
  const { status, data } = r;
  // A gym server without 0177 yet: PostgREST answers 404 with PGRST202.
  if (status === 404 || data?.code === 'PGRST202') return refused(503, 'NOT_READY');
  if (status === 200 && data?.ok === true && data.receipt) return answer(200, { ok: true, receipt: data.receipt });
  if (status === 200 && data?.error === 'ENDED') return refused(404, 'ENDED');
  return refused(503, 'TRY_AGAIN');
}
