// R-844 (9 Dec 2026): HQ writes the nightly backup into Cloudflare R2 in a SECOND, separate Cloudflare account
// (owner's pick 1B, 2 Dec 2026: a lost, locked or hacked main account no longer takes the backups with it).
// A Worker can only bind stores of its own account, so HQ talks to the other account's R2 through R2's S3-style
// web address (https://<account>.r2.cloudflarestorage.com/<bucket>/<key>) with an access key made in THAT account,
// limited to one bucket (Object Read & Write).
//   - every request is signed with AWS Signature version 4 (region "auto", service "s3");
//   - the body is never hashed: "UNSIGNED-PAYLOAD" (R2 accepts it), so a 20 MB part costs almost no CPU
//     (the free plan gives a run 10 ms of CPU);
//   - only put, get, list and delete: nothing else is needed.
// Values (deploy/hq/wrangler.jsonc): vars BACKUP_R2_ACCOUNT, BACKUP_R2_BUCKET; secrets BACKUP_R2_KEY_ID,
// BACKUP_R2_SECRET. All four set = R2 is on (r2Config); any missing = off, and the backup keeps using KV.

const enc = new TextEncoder();

/** The four values, or null when any is missing (then R2 is off). PURE. */
export function r2Config(env) {
  const accountId = String(env.BACKUP_R2_ACCOUNT || '').trim();
  const bucket = String(env.BACKUP_R2_BUCKET || '').trim();
  const keyId = String(env.BACKUP_R2_KEY_ID || '').trim();
  const secret = String(env.BACKUP_R2_SECRET || '').trim();
  if (!accountId || !bucket || !keyId || !secret) return null;
  return { accountId, bucket, keyId, secret, host: `${accountId}.r2.cloudflarestorage.com`, region: 'auto' };
}

/** S3's URI encoding: every byte except A-Z a-z 0-9 - _ . ~ as %XX (upper case); "/" kept when `keepSlash`. PURE. */
export function s3Encode(s, keepSlash = false) {
  let out = '';
  for (const b of enc.encode(String(s))) {
    const c = String.fromCharCode(b);
    if (/[A-Za-z0-9\-_.~]/.test(c) || (keepSlash && c === '/')) out += c;
    else out += `%${b.toString(16).toUpperCase().padStart(2, '0')}`;
  }
  return out;
}

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function sha256Hex(text) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}
async function hmac(key, text) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, enc.encode(text));
}

/** "20261209T213000Z" for a moment. PURE. */
export function amzDate(now) {
  return now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/**
 * The Authorization header for one request (AWS Signature version 4).
 * req: { method, host, path (already encoded), query: {k: v}, headers: {name: value} (host and x-amz-* included),
 *        payloadHash, amzDate, region, service, keyId, secret }
 */
export async function signV4(req) {
  const date = req.amzDate.slice(0, 8);
  const scope = `${date}/${req.region}/${req.service}/aws4_request`;
  const query = Object.keys(req.query || {})
    .map((k) => [s3Encode(k), s3Encode(req.query[k])])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  const names = Object.keys(req.headers).map((h) => h.toLowerCase()).sort();
  const lower = Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k.toLowerCase(), String(v).trim().replace(/\s+/g, ' ')]));
  const canonHeaders = names.map((h) => `${h}:${lower[h]}\n`).join('');
  const signed = names.join(';');
  const canonical = [req.method, req.path, query, canonHeaders, signed, req.payloadHash].join('\n');
  const toSign = ['AWS4-HMAC-SHA256', req.amzDate, scope, await sha256Hex(canonical)].join('\n');
  let k = await hmac(`AWS4${req.secret}`, date);
  k = await hmac(k, req.region);
  k = await hmac(k, req.service);
  k = await hmac(k, 'aws4_request');
  const sig = hex(await hmac(k, toSign));
  return `AWS4-HMAC-SHA256 Credential=${req.keyId}/${scope}, SignedHeaders=${signed}, Signature=${sig}`;
}

/** One signed request to the bucket. -> Response. */
async function call(cfg, fetchImpl, now, method, key, { query = {}, body, contentType } = {}) {
  const path = `/${s3Encode(cfg.bucket)}${key ? `/${s3Encode(key, true)}` : ''}`;
  const headers = { host: cfg.host, 'x-amz-content-sha256': 'UNSIGNED-PAYLOAD', 'x-amz-date': amzDate(now()) };
  const auth = await signV4({ method, host: cfg.host, path, query, headers, payloadHash: 'UNSIGNED-PAYLOAD', amzDate: headers['x-amz-date'],
    region: cfg.region, service: 's3', keyId: cfg.keyId, secret: cfg.secret });
  const qs = Object.keys(query).length ? `?${Object.entries(query).map(([k, v]) => `${s3Encode(k)}=${s3Encode(v)}`).join('&')}` : '';
  const send = { Authorization: auth, 'x-amz-content-sha256': 'UNSIGNED-PAYLOAD', 'x-amz-date': headers['x-amz-date'] };
  if (contentType) send['Content-Type'] = contentType;
  return fetchImpl(`https://${cfg.host}${path}${qs}`, { method, headers: send, body });
}

/** Read the plain words of a refusal without its body growing a log line. */
async function why(res) {
  const text = (await res.text().catch(() => '')).slice(0, 300);
  const code = /<Code>([^<]+)<\/Code>/.exec(text);
  return `R2 answered ${res.status}${code ? ` ${code[1]}` : ''}`;
}

/** The store over the other account's bucket: put, get, list, del. Every method throws with plain words on a refusal. */
export function r2Store(cfg, { fetchImpl = fetch, now = () => new Date() } = {}) {
  return {
    kind: 'r2',
    async put(key, bytes, contentType = 'application/octet-stream') {
      const res = await call(cfg, fetchImpl, now, 'PUT', key, { body: bytes, contentType });
      if (!res.ok) throw new Error(await why(res));
      await res.body?.cancel?.();
    },
    async get(key) {
      const res = await call(cfg, fetchImpl, now, 'GET', key);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(await why(res));
      return new Uint8Array(await res.arrayBuffer());
    },
    /** Every key under `prefix` (follows continuation pages, at most `maxPages`). */
    async list(prefix, maxPages = 5) {
      const keys = [];
      let token = '';
      for (let page = 0; page < maxPages; page++) {
        const query = { 'list-type': '2', prefix };
        if (token) query['continuation-token'] = token;
        const res = await call(cfg, fetchImpl, now, 'GET', '', { query });
        if (!res.ok) throw new Error(await why(res));
        const xml = await res.text();
        for (const m of xml.matchAll(/<Key>([^<]*)<\/Key>/g)) keys.push(unxml(m[1]));
        const next = /<NextContinuationToken>([^<]*)<\/NextContinuationToken>/.exec(xml);
        if (!/<IsTruncated>true<\/IsTruncated>/.test(xml) || !next) break;
        token = unxml(next[1]);
      }
      return keys;
    },
    async del(key) {
      const res = await call(cfg, fetchImpl, now, 'DELETE', key);
      if (!res.ok && res.status !== 404) throw new Error(await why(res));
      await res.body?.cancel?.();
    },
  };
}

function unxml(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
