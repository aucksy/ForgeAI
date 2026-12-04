// R-899 (No Gaps, Full lane; design note docs/designs/R-899.md sections 6 and 12): MettleUp Plus bought on iPhone.
// The server's rules for what Apple says about ONE purchase. PURE on purpose, like ./verdict.ts: no Deno APIs, no
// clock of its own, WebCrypto only, so the member app's vitest lane runs them (apps/mobile/test/plan/
// r899-server.test.ts) and the Edge Function (./index.ts) uses the very same rules.
//
// Apple signs every transaction, renewal info and server notification as a compact JWS (ES256) whose header carries
// the certificate chain (x5c = [leaf, intermediate, root]). We trust it only when:
//   - the chain is exactly leaf -> intermediate -> a trusted root (default: Apple Root CA - G3, pinned below by the
//     SHA-256 of its DER, fetched from apple.com/certificateauthority and checked on 4 Dec 2026),
//   - every certificate's signature holds and every certificate is in date at nowMs,
//   - the intermediate carries Apple's marker 1.2.840.113635.100.6.2.1 (and is a CA), the leaf carries
//     1.2.840.113635.100.6.11.1,
//   - the JWS itself is signed by the leaf's key (ES256).
// Xcode's local StoreKit test store signs with its own self-signed certificate: it never passes, and a transaction
// whose environment is not Production or Sandbox opens nothing.
import { istDay, type PlusOption, type Verdict } from './verdict.ts';

/** Hex SHA-256 of Apple Root CA - G3 (DER), https://www.apple.com/certificateauthority/AppleRootCA-G3.cer */
export const APPLE_ROOT_CA_G3_SHA256 = '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179';
// The certificate itself (public, no key). Checked against the pin above before first use.
const APPLE_ROOT_CA_G3_B64 =
  'MIICQzCCAcmgAwIBAgIILcX8iNLFS5UwCgYIKoZIzj0EAwMwZzEbMBkGA1UEAwwSQXBwbGUgUm9vdCBDQSAtIEczMSYwJAYDVQQLDB1BcHBsZSBDZXJ0aWZpY2F0aW9uIEF1dGhvcml0eTETMBEGA1UECgwKQXBwbGUgSW5jLjELMAkGA1UEBhMCVVMwHhcNMTQwNDMwMTgxOTA2WhcNMzkwNDMwMTgxOTA2WjBnMRswGQYDVQQDDBJBcHBsZSBSb290IENBIC0gRzMxJjAkBgNVBAsMHUFwcGxlIENlcnRpZmljYXRpb24gQXV0aG9yaXR5MRMwEQYDVQQKDApBcHBsZSBJbmMuMQswCQYDVQQGEwJVUzB2MBAGByqGSM49AgEGBSuBBAAiA2IABJjpLz1AcqTtkyJygRMc3RCV8cWjTnHcFBbZDuWmBSp3ZHtfTjjTuxxEtX/1H7YyYl3J6YRbTzBPEVoA/VhYDKX1DyxNB0cTddqXl5dvMVztK517IDvYuVTZXpmkOlEKMaNCMEAwHQYDVR0OBBYEFLuw3qFYM4iapIqZ3r6966/ayySrMA8GA1UdEwEB/wQFMAMBAf8wDgYDVR0PAQH/BAQDAgEGMAoGCCqGSM49BAMDA2gAMGUCMQCD6cHEFl4aXTQY2e3v9GwOAEZLuN+yRhHFD/3meoyhpmvOwgPUnPWTxnS4at+qIxUCMG1mihDK1A3UT82NQz60imOlM27jbdoXt2QfyFMm+YhidDkLF1vLUagM6BgD56KyKA==';

export const APPLE_BUNDLE_ID = 'com.mettleup.app';
/** The App Store Connect products of MettleUp Plus (packages/theme memberPlan.ts names the same ones). */
export const APPLE_PRODUCTS: Readonly<Record<string, PlusOption>> = {
  mettleup_plus_monthly: 'monthly',
  mettleup_plus_yearly: 'yearly',
  mettleup_plus_lifetime: 'lifetime',
};
/** A notice carries three JWS inside one; a single transaction is a few thousand characters. */
const MAX_JWS = 100_000;

const MARK_INTERMEDIATE = '1.2.840.113635.100.6.2.1';
const MARK_LEAF = '1.2.840.113635.100.6.11.1';
const HASHES: Record<string, string> = {
  '1.2.840.10045.4.3.2': 'SHA-256',
  '1.2.840.10045.4.3.3': 'SHA-384',
  '1.2.840.10045.4.3.4': 'SHA-512',
};
const CURVES: Record<string, { name: string; size: number }> = {
  '1.2.840.10045.3.1.7': { name: 'P-256', size: 32 },
  '1.3.132.0.34': { name: 'P-384', size: 48 },
  '1.3.132.0.35': { name: 'P-521', size: 66 },
};

export type AppleCheck = { ok: true; payload: Record<string, unknown> } | { ok: false; reason: string };
export type AppleTrust = { nowMs: number; roots?: readonly Uint8Array[] };

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

// ------------------------------------------------------------------ bytes
function b64Bytes(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function b64urlBytes(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('b64url');
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  return b64Bytes(t + '='.repeat((4 - (t.length % 4)) % 4));
}
function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
async function sha256Hex(b: Uint8Array): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', b as unknown as ArrayBuffer));
  return Array.from(d, (x) => x.toString(16).padStart(2, '0')).join('');
}

// ------------------------------------------------------------------ a small DER reader (X.509 only)
type Node = { tag: number; start: number; body: number; end: number };

function readNode(b: Uint8Array, pos: number, limit: number): Node {
  if (pos + 2 > limit) throw new Error('der');
  const tag = b[pos];
  let len = b[pos + 1];
  let body = pos + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4 || body + n > limit) throw new Error('der');
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + b[body + i];
    body += n;
  }
  const end = body + len;
  if (end > limit) throw new Error('der');
  return { tag, start: pos, body, end };
}
function children(b: Uint8Array, n: Node): Node[] {
  const out: Node[] = [];
  for (let p = n.body; p < n.end; ) {
    const c = readNode(b, p, n.end);
    out.push(c);
    p = c.end;
  }
  return out;
}
function oidOf(b: Uint8Array, n: Node): string {
  if (n.tag !== 0x06 || n.end <= n.body) throw new Error('oid');
  const parts: number[] = [];
  const first = b[n.body];
  parts.push(first < 80 ? Math.floor(first / 40) : 2, first < 80 ? first % 40 : first - 80);
  let v = 0;
  for (let i = n.body + 1; i < n.end; i++) {
    v = v * 128 + (b[i] & 0x7f);
    if (!(b[i] & 0x80)) {
      parts.push(v);
      v = 0;
    }
  }
  return parts.join('.');
}
function timeOf(b: Uint8Array, n: Node): number {
  const s = new TextDecoder().decode(b.subarray(n.body, n.end));
  let m: RegExpExecArray | null;
  if (n.tag === 0x17 && (m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(s))) {
    const yy = Number(m[1]);
    return Date.UTC(yy < 50 ? 2000 + yy : 1900 + yy, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
  }
  if (n.tag === 0x18 && (m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(s))) {
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
  }
  throw new Error('time');
}

type Cert = {
  tbs: Uint8Array;
  sigHash: string;
  sig: Uint8Array; // DER ECDSA-Sig-Value
  notBefore: number;
  notAfter: number;
  spki: Uint8Array;
  curve: { name: string; size: number };
  exts: Set<string>;
  ca: boolean;
};

function parseCert(der: Uint8Array): Cert {
  const top = readNode(der, 0, der.length);
  if (top.tag !== 0x30 || top.end !== der.length) throw new Error('cert');
  const [tbs, alg, sigVal] = children(der, top);
  if (!tbs || tbs.tag !== 0x30 || !alg || alg.tag !== 0x30 || !sigVal || sigVal.tag !== 0x03) throw new Error('cert');
  const sigHash = HASHES[oidOf(der, children(der, alg)[0])];
  if (!sigHash) throw new Error('alg');
  if (der[sigVal.body] !== 0) throw new Error('bits');
  const f = children(der, tbs);
  let i = f[0]?.tag === 0xa0 ? 1 : 0; // version
  i += 2; // serial, signature algorithm
  i += 1; // issuer
  const validity = f[i++];
  i += 1; // subject
  const spkiNode = f[i++];
  if (!validity || validity.tag !== 0x30 || !spkiNode || spkiNode.tag !== 0x30) throw new Error('cert');
  const [nb, na] = children(der, validity);
  if (!nb || !na) throw new Error('validity');
  const spkiAlg = children(der, spkiNode)[0];
  const algParts = spkiAlg ? children(der, spkiAlg) : [];
  if (algParts.length < 2 || oidOf(der, algParts[0]) !== '1.2.840.10045.2.1') throw new Error('key');
  const curve = CURVES[oidOf(der, algParts[1])];
  if (!curve) throw new Error('curve');

  const exts = new Set<string>();
  let ca = false;
  const extWrap = f.slice(i).find((n) => n.tag === 0xa3);
  if (extWrap) {
    const list = children(der, extWrap)[0];
    if (!list || list.tag !== 0x30) throw new Error('ext');
    for (const e of children(der, list)) {
      const parts = children(der, e);
      const id = oidOf(der, parts[0]);
      exts.add(id);
      const value = parts[parts.length - 1];
      if (id === '2.5.29.19' && value?.tag === 0x04) {
        const bc = readNode(der, value.body, value.end);
        const first = children(der, bc)[0];
        ca = !!first && first.tag === 0x01 && der[first.body] !== 0;
      }
    }
  }
  return {
    tbs: der.slice(tbs.start, tbs.end),
    sigHash,
    sig: der.slice(sigVal.body + 1, sigVal.end),
    notBefore: timeOf(der, nb),
    notAfter: timeOf(der, na),
    spki: der.slice(spkiNode.start, spkiNode.end),
    curve,
    exts,
    ca,
  };
}

/** DER ECDSA-Sig-Value -> the raw r||s WebCrypto wants. */
function rawSig(der: Uint8Array, size: number): Uint8Array {
  const s = readNode(der, 0, der.length);
  if (s.tag !== 0x30 || s.end !== der.length) throw new Error('sig');
  const ints = children(der, s);
  if (ints.length !== 2) throw new Error('sig');
  const out = new Uint8Array(size * 2);
  ints.forEach((n, k) => {
    if (n.tag !== 0x02) throw new Error('sig');
    let v = der.subarray(n.body, n.end);
    while (v.length > 0 && v[0] === 0) v = v.subarray(1);
    if (v.length > size) throw new Error('sig');
    out.set(v, k * size + (size - v.length));
  });
  return out;
}

async function keyOf(c: Cert): Promise<CryptoKey> {
  return crypto.subtle.importKey('spki', c.spki as unknown as ArrayBuffer, { name: 'ECDSA', namedCurve: c.curve.name }, false, ['verify']);
}

/** `child` was signed by `parent`'s key. */
async function signedBy(child: Cert, parent: Cert): Promise<boolean> {
  try {
    return await crypto.subtle.verify(
      { name: 'ECDSA', hash: child.sigHash },
      await keyOf(parent),
      rawSig(child.sig, parent.curve.size) as unknown as ArrayBuffer,
      child.tbs as unknown as ArrayBuffer,
    );
  } catch {
    return false;
  }
}

let defaultRoot: Uint8Array | null = null;
async function appleRoot(): Promise<Uint8Array | null> {
  if (defaultRoot) return defaultRoot;
  const der = b64Bytes(APPLE_ROOT_CA_G3_B64);
  if ((await sha256Hex(der)) !== APPLE_ROOT_CA_G3_SHA256) return null; // never trust a root that is not the pin
  defaultRoot = der;
  return der;
}

// ------------------------------------------------------------------ the JWS
/** Apple's signed JWS -> its payload, only when every rule at the top of this file holds. Never throws. */
export async function verifyAppleJws(jws: unknown, trust: AppleTrust): Promise<AppleCheck> {
  const no = (reason: string): AppleCheck => ({ ok: false, reason });
  try {
    if (typeof jws !== 'string' || jws.length === 0 || jws.length > MAX_JWS) return no('size');
    const parts = jws.split('.');
    if (parts.length !== 3 || parts.some((p) => p.length === 0)) return no('shape');
    const head = JSON.parse(new TextDecoder().decode(b64urlBytes(parts[0]))) as unknown;
    if (!isObj(head) || head.alg !== 'ES256' || !Array.isArray(head.x5c)) return no('header');
    const x5c = head.x5c as unknown[];
    if (x5c.length !== 3 || !x5c.every((c) => typeof c === 'string' && c.length < 20_000)) return no('chain length');
    const ders = (x5c as string[]).map(b64Bytes);

    const roots = trust.roots ?? [await appleRoot()].filter((r): r is Uint8Array => r !== null);
    const root = roots.find((r) => sameBytes(r, ders[2]));
    if (!root) return no('not a trusted root');

    const [leaf, inter, top] = [parseCert(ders[0]), parseCert(ders[1]), parseCert(root)];
    const now = trust.nowMs;
    for (const c of [leaf, inter, top]) if (!(c.notBefore <= now && now <= c.notAfter)) return no('certificate out of date');
    if (!inter.exts.has(MARK_INTERMEDIATE) || !inter.ca) return no('intermediate marker');
    if (!leaf.exts.has(MARK_LEAF)) return no('leaf marker');
    if (!(await signedBy(inter, top))) return no('intermediate signature');
    if (!(await signedBy(leaf, inter))) return no('leaf signature');
    if (leaf.curve.name !== 'P-256') return no('leaf key');

    const sig = b64urlBytes(parts[2]);
    if (sig.length !== 64) return no('signature size');
    const good = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      await keyOf(leaf),
      sig as unknown as ArrayBuffer,
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`) as unknown as ArrayBuffer,
    );
    if (!good) return no('signature');
    const payload = JSON.parse(new TextDecoder().decode(b64urlBytes(parts[1]))) as unknown;
    if (!isObj(payload)) return no('payload');
    return { ok: true, payload };
  } catch {
    return no('unreadable');
  }
}

// ------------------------------------------------------------------ what one transaction opens
const msOf = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/** Plus option of an Apple product id, or null (the Google Play id mettleup_plus is not an Apple product). */
export function appleOption(productId: unknown): PlusOption | null {
  return typeof productId === 'string' && Object.prototype.hasOwnProperty.call(APPLE_PRODUCTS, productId) ? APPLE_PRODUCTS[productId] : null;
}

/** Apple test purchases (Sandbox: Apple's reviewer, TestFlight) give Plus, saved as a test; anything else is not ours. */
export function appleTest(environment: unknown): boolean | null {
  if (environment === 'Production') return false;
  if (environment === 'Sandbox') return true;
  return null;
}

/**
 * The paid-up end this transaction stands for (Apple's own end, or Apple's billing grace when it is later), as ms;
 * null for lifetime or when Apple gave none.
 */
export function applePaidUpEnd(t: Record<string, unknown>, renewal?: Record<string, unknown> | null): number | null {
  const end = msOf(t.expiresDate);
  const grace = renewal ? msOf(renewal.gracePeriodExpiresDate) : null;
  if (end === null) return grace;
  return grace !== null && grace > end ? grace : end;
}

/**
 * One verified Apple transaction (and its renewal info, if any) -> the verdict at nowMs, or null when it is not ours
 * (another app, a product that is not Plus, an environment that is not Production or Sandbox).
 * No extra days of our own: only Apple's end and Apple's billing grace count.
 */
export function appleVerdict(t: unknown, nowMs: number, renewal?: Record<string, unknown> | null): Verdict | null {
  if (!isObj(t) || t.bundleId !== APPLE_BUNDLE_ID) return null;
  const option = appleOption(t.productId);
  const test = appleTest(t.environment);
  if (option === null || test === null) return null;
  const base = { known: true, needsAck: false, test, replaces: null };
  if (msOf(t.revocationDate) !== null) return { ...base, owned: null, until: null, state: 'refunded' };
  if (option === 'lifetime') return { ...base, owned: 'lifetime', until: null, state: 'active' };
  const end = applePaidUpEnd(t, renewal);
  if (end === null) return { ...base, owned: null, known: false, until: null, state: 'unknown' };
  const until = istDay(end);
  if (end > nowMs) return { ...base, owned: option, until, state: 'active' };
  return { ...base, owned: null, until, state: 'ended' };
}

// ------------------------------------------------------------------ App Store Server Notifications V2
export type AppleNotice = {
  status: 200 | 400;
  reason?: string;
  type?: string;
  subtype?: string;
  verdict?: Verdict | null;
  transaction?: Record<string, unknown>;
  /** The signed transaction itself (what the server keeps). */
  transactionJws?: string;
  renewal?: Record<string, unknown>;
};

/**
 * Apple's notice body ({ signedPayload }) -> 200 with what it means, or 400 for anything that cannot be verified (the
 * notice itself, or a signed transaction or renewal inside it), so Apple retries and nothing is lost in silence.
 * A verified notice that names another app, or carries no transaction (TEST, summaries), is 200 with no verdict.
 */
export async function readAppleNotice(body: unknown, trust: AppleTrust): Promise<AppleNotice> {
  const bad = (reason: string): AppleNotice => ({ status: 400, reason });
  if (!isObj(body) || typeof body.signedPayload !== 'string') return bad('no signedPayload');
  const n = await verifyAppleJws(body.signedPayload, trust);
  if (!n.ok) return bad(`notice: ${n.reason}`);
  const type = n.payload.notificationType;
  if (typeof type !== 'string' || !type) return bad('no notificationType');
  const subtype = typeof n.payload.subtype === 'string' ? n.payload.subtype : undefined;
  const data = isObj(n.payload.data) ? n.payload.data : null;
  if (!data || data.bundleId !== APPLE_BUNDLE_ID || typeof data.signedTransactionInfo !== 'string') {
    return { status: 200, type, subtype, verdict: null };
  }
  const transactionJws: string = data.signedTransactionInfo;
  const t = await verifyAppleJws(transactionJws, trust);
  if (!t.ok) return bad(`transaction: ${t.reason}`);
  let renewal: Record<string, unknown> | undefined;
  if (data.signedRenewalInfo !== undefined) {
    const r = await verifyAppleJws(data.signedRenewalInfo, trust);
    if (!r.ok) return bad(`renewal: ${r.reason}`);
    renewal = r.payload;
  }
  return {
    status: 200,
    type,
    subtype,
    verdict: appleVerdict(t.payload, trust.nowMs, renewal),
    transaction: t.payload,
    transactionJws,
    renewal,
  };
}
