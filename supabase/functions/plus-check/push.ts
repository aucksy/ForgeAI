// R-870 (openspec/changes/plus-buying-safe, design D7): is this notice from Google? Google Pub/Sub signs each push with a
// token (OpenID Connect, RS256) in the header "Authorization: Bearer …". It must be for our address and our sender.
// PURE on purpose: no imports, no Deno APIs, no clock and no network of its own, only WebCrypto
// (test: apps/mobile/test/plan/r870-push.test.ts). ./index.ts reads Google's keys and gives them in.

export type PushCheck = { ok: true } | { ok: false; reason: 'token' | 'key' | 'signature' | 'issuer' | 'audience' | 'sender' | 'time' };
export type PushRules = { nowMs: number; audience: string; email: string; keys: readonly unknown[] };

const MAX_TOKEN = 4096;
const LATE_S = 60; // clocks differ: a token counts 60 seconds after its end
const EARLY_S = 300;
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const no = (reason: Exclude<PushCheck, { ok: true }>['reason']): PushCheck => ({ ok: false, reason });

function bytes(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

function readPart(s: string): Record<string, unknown> | null {
  try {
    const j: unknown = JSON.parse(new TextDecoder().decode(bytes(s)));
    return isObj(j) ? j : null;
  } catch {
    return null;
  }
}

/** Google's signed token of one push. The signature is checked before any of its words count. */
export async function verifyPush(header: string | null, o: PushRules): Promise<PushCheck> {
  const m = /^Bearer\s+([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/i.exec(header ?? '');
  if (!m || (header ?? '').length > MAX_TOKEN) return no('token');
  const head = readPart(m[1]);
  const claims = readPart(m[2]);
  if (!head || !claims || head.alg !== 'RS256') return no('token');

  const jwk = o.keys.find((k): k is Record<string, unknown> => isObj(k) && k.kid === head.kid && k.kty === 'RSA');
  if (!jwk || typeof head.kid !== 'string') return no('key');
  let signed = false;
  try {
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: 'RSA', n: String(jwk.n), e: String(jwk.e) },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    signed = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(m[3]), new TextEncoder().encode(`${m[1]}.${m[2]}`));
  } catch {
    signed = false;
  }
  if (!signed) return no('signature');

  if (typeof claims.iss !== 'string' || !ISSUERS.includes(claims.iss)) return no('issuer');
  if (!o.audience || claims.aud !== o.audience) return no('audience');
  if (!o.email || claims.email !== o.email || claims.email_verified !== true) return no('sender');
  const now = o.nowMs / 1000;
  if (typeof claims.exp !== 'number' || claims.exp + LATE_S < now) return no('time');
  if (typeof claims.iat === 'number' && claims.iat - EARLY_S > now) return no('time');
  return { ok: true };
}
