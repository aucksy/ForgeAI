// R-1196: the words of one email, without a library: a name or subject (`words`), and the text of the raw email (`readMail`).
// Plan: openspec/changes/contact-mail-in-hq/design.md. No file and no HTML ever leaves this file. An odd email may give no text;
// the copy in Gmail has it. A stranger writes the input: each loop goes through it once (no search that starts again and again).

/** HQ keeps 4,000 letters; reading stops well after them. */
const ENOUGH = 20_000;
/** Control characters and the marks that turn the direction of a line. */
const MARKS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;
/** At most n letters, never half a letter (an emoji is two). */
export const cut = (s, n) => (s.length > n ? s.slice(0, n).replace(/[\ud800-\udbff]$/, '') : s);

function toBytes(s) {
  const out = new Uint8Array(s.length); // a plain loop: Uint8Array.from is many times slower, and a run has 10 ms
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
  return out;
}
const unQ = (s) => s.replace(/=([0-9a-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16)));
function unB(s) {
  const b = s.split('=')[0].replace(/[^a-z0-9+/]/gi, '');
  return atob(b.length % 4 === 1 ? b.slice(0, -1) : b); // a cut email ends anywhere
}
function letters(raw, code) {
  let reader;
  try {
    reader = new TextDecoder(code || 'utf-8');
  } catch {
    reader = new TextDecoder(); // quiet: a letter code that nobody knows is read as UTF-8
  }
  return reader.decode(toBytes(raw));
}

/** One header value as people read it: coded words decoded, one line, at most 200 letters. PURE. */
export function words(v) {
  const s = String(v ?? '').slice(0, 5000).replace(/(\?=)\s+(?==\?)/g, '$1');
  const run = /(?:=\?[^?\s]{1,40}\?[bq]\?[^?\s]*\?=)+/gi;
  const plain = s.replace(run, (all) => {
    const bits = []; // pieces of one letter code are joined before they are read: a letter can be cut between two
    for (const [, code, kind, raw] of all.matchAll(/=\?([^?*]+)[^?]*\?([bq])\?([^?]*)\?=/gi)) {
      const bytes = kind.toLowerCase() === 'b' ? unB(raw) : unQ(raw.replace(/_/g, ' '));
      if (bits.at(-1)?.code === code) bits.at(-1).bytes += bytes;
      else bits.push({ code, bytes });
    }
    return bits.map((b) => letters(b.bytes, b.code)).join('');
  });
  return cut(plain.replace(/\s+/g, ' ').replace(MARKS, '').trim(), 200);
}

/** One part: its headers (small letters, the first of each name counts) and its body. */
function part(raw) {
  const gap = /^\r?\n|\r?\n\r?\n/.exec(raw);
  const head = {};
  for (const line of raw.slice(0, gap ? gap.index : raw.length).replace(/\r?\n[ \t]+/g, ' ').split('\n')) {
    const at = line.indexOf(':');
    if (at > 0) head[line.slice(0, at).trim().toLowerCase()] ??= line.slice(at + 1).trim();
  }
  return { head, body: gap ? raw.slice(gap.index + gap[0].length) : '' };
}
const setting = (v, name) => (new RegExp(`;\\s*${name}="?([^";]{1,100})`, 'i').exec(v) || [])[1]?.trim() ?? '';

const SIGNS = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function sign(all, s) {
  if (s[0] !== '#') return SIGNS[s.toLowerCase()] ?? all;
  const n = /^#x/i.test(s) ? parseInt(s.slice(2), 16) : Number(s.slice(1));
  return n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff) ? '' : String.fromCodePoint(n);
}
function strip(html) {
  let out = '';
  let noHeadEnd = false;
  for (let i = 0; i < html.length && out.length < ENOUGH;) {
    const at = html.indexOf('<', i);
    out += html.slice(i, at < 0 ? undefined : at).replace(/\s+/g, ' ');
    if (at < 0) break;
    const name = (/^<\/?([a-z][a-z0-9]*|!--|[!?])/i.exec(html.slice(at, at + 20)) || [])[1]?.toLowerCase();
    let end = name ? html.indexOf(name === '!--' ? '-->' : '>', at) : at;
    if (name === 'script' || name === 'style' || (name === 'head' && !noHeadEnd)) {
      const close = new RegExp(`</${name}\\b`, 'gi');
      close.lastIndex = at + 1;
      const hit = html[at + 1] === '/' ? null : close.exec(html);
      if (hit) end = html.indexOf('>', hit.index);
      else if (name === 'head') noHeadEnd = true;
      else if (html[at + 1] !== '/') break;
    }
    if (end < 0) break; // it never ends: the email was cut here
    if (!name) out += '<';
    else if (/^(br|p|div|li|tr)$/.test(name)) out += '\n';
    i = end + (name === '!--' ? 3 : 1);
  }
  return out.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, sign);
}

/** The first 64 KB of a raw email -> { auth: its first Authentication-Results, text }. PURE. */
export function readMail(bytes) {
  let raw = '';
  for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const found = { plain: '', html: '' };
  let left = 50;
  const look = (p, depth) => {
    const type = p.head['content-type'] || 'text/plain';
    const kind = type.split(';')[0].trim().toLowerCase();
    if (kind.startsWith('multipart/')) {
      const mark = setting(type, 'boundary').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!mark || depth >= 5) return;
      const bits = `\n${p.body}`.split(new RegExp(`\\r?\\n--${mark}(--)?[ \\t]*\\r?(?=\\n|$)`));
      for (let i = 2; i < bits.length && !bits[i - 1] && left > 0 && !found.plain; i += 2, left -= 1) look(part(bits[i].slice(1)), depth + 1);
      return;
    }
    const slot = { 'text/plain': 'plain', 'text/html': 'html' }[kind];
    if (!slot || found[slot] || /^attachment|filename/i.test(p.head['content-disposition'] || '')) return;
    const how = (p.head['content-transfer-encoding'] || '').toLowerCase();
    const body = how === 'base64' ? unB(p.body) : how === 'quoted-printable' ? unQ(p.body.replace(/=[ \t]*\r?\n/g, '')) : p.body;
    const t = letters(body, setting(type, 'charset')).replace(/\ufffd$/, '');
    found[slot] = (slot === 'html' ? strip(t) : t.slice(0, ENOUGH)).replace(/\r\n?/g, '\n').replace(MARKS, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  };
  const top = part(raw);
  look(top, 0);
  return { auth: top.head['authentication-results'] || '', text: found.plain || found.html };
}
