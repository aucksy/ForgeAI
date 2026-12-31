// R-1196 (24 Dec 2026): mail to contact@mettleup.fit. Cloudflare keeps no copy of an email: when Gmail says "not now", only the
// sender's server can try again, and that took up to 19 hours. So this Worker first saves who wrote and the subject for HQ, then
// passes the email on to Gmail as before, and then reads the text. Plan: openspec/changes/contact-mail-in-hq/design.md.
//
// One email = one row of D1 `forgeai-web`, table `feedback`: source 'email', open status 'mail'. HQ (deploy/hq/web.js) shows it.
// The heavy part (the text) comes last: a run that is stopped there has lost nothing. This Worker never answers and never refuses
// an email. When the forward fails, the run ends with an error, so that the sender's server tries again.
// The log holds one word, never an address, a subject or a word of the email.

import { cut, readMail, words } from './reader.js';

/** Where contact@ went before this Worker (the owner's Gmail). */
export const FORWARD_TO = 'simpleapps108@gmail.com';
const SCREEN = 'mail/contact';
const WAIT_MS = 5000;
const MAX_BYTES = 65536;
const MAX_LETTERS = 4000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** After a limit: this long the database counts nothing for that sender. */
const REMEMBER_MS = 10 * 60 * 1000;
/** Many people share these, so the limit of one domain leaves them out. */
const PUBLIC = ['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in', 'yahoo.in', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'me.com', 'rediffmail.com'];
const ROBOTS = ['mailer-daemon', 'postmaster', 'no-reply', 'noreply', 'do-not-reply', 'donotreply'];

/** All mail rows, and which of them are in the group of this email: persons (?5 = 'person'), or robots and doubtful senders together. */
const ROWS = "FROM feedback WHERE ip_hash >= 'mail:' AND ip_hash < 'mail;'";
const SAME = "(input = 'person') = (?5 = 'person')";
/** All that HQ keeps, closed ones too: the letters keep the nightly copy of the database under its 25 MB (deploy/hq/backup.js). The same numbers stand in deploy/hq/web.js. */
const KEPT = 'COUNT(*) < 3000 AND COALESCE(SUM(length(text)), 0) < 4000000';
/**
 * Count and save in one step, so two emails at one moment cannot both take the last place, and one email never makes two rows.
 * ?1 at, ?2 text, ?3 envelope sender, ?4 'mail:' + key, ?5 kind, ?6 24 hours before, ?7 '@' + own domain or ''.
 */
export const SAVE_SQL = `INSERT INTO feedback (at, source, text, app, device, screen, status, ip_hash, input)
SELECT ?1, 'email', ?2, 'copy waits', ?3, '${SCREEN}', 'mail', ?4, ?5
WHERE NOT EXISTS (SELECT 1 FROM feedback WHERE ip_hash = ?4)
  AND (SELECT ${KEPT}
         AND COALESCE(SUM(${SAME} AND status = 'mail'), 0) < IIF(?5 = 'person', 400, 200)
         AND COALESCE(SUM(${SAME} AND at > ?6), 0) < IIF(?5 = 'person', 200, 50)
         AND COALESCE(SUM(${SAME} AND at > ?6 AND device = ?3), 0) < 10
         AND (?7 = '' OR COALESCE(SUM(${SAME} AND at > ?6 AND substr(device, -length(?7)) = ?7), 0) < 20)
       ${ROWS})`;
/** Which limit it was, to remember it. ?3, ?5, ?6 as above. */
const WHICH_SQL = `SELECT NOT (${KEPT}) OR COALESCE(SUM(${SAME} AND status = 'mail'), 0) >= IIF(?5 = 'person', 400, 200)
    OR COALESCE(SUM(${SAME} AND at > ?6), 0) >= IIF(?5 = 'person', 200, 50) AS everybody,
  COALESCE(SUM(${SAME} AND at > ?6 AND device = ?3), 0) >= 10 AS address ${ROWS}`;

/** env.WEB -> Map of 'person all' | 'person asha@example.com' | 'person @example.com' (or 'other ...') -> until when (ms). */
const full = new WeakMap();

/** The database's answer, or an error after 5 seconds: the email never waits longer for it. */
function within(answer) {
  let timer;
  const late = new Promise((_, no) => {
    timer = setTimeout(() => no(new Error('no answer')), WAIT_MS);
  });
  return Promise.race([answer, late]).finally(() => clearTimeout(timer));
}

async function sha256(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A header value without its (comments) and "quoted words" (`quotes`: they stay), read one time from start to end. What never closes runs to the end. PURE. */
function bare(s, quotes = false) {
  let out = '';
  let quoted = false;
  let deep = 0;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (c === '\\' && (quoted || deep)) {
      i += 1; // the next letter is only a letter
      if (quoted && quotes) out += c + (s[i] ?? '');
    } else if (c === '"' && !deep) {
      quoted = !quoted;
      if (quotes) out += c;
    } else if (c === '(' && !quoted) deep += 1;
    else if (c === ')' && deep) deep -= 1;
    else if (!deep && (!quoted || quotes)) out += c;
  }
  return out;
}

/** The address of a From or Reply-To header: the last <...>, never one that stands inside the "name" or in a (comment). PURE. */
function addressOf(v) {
  const s = bare(String(v ?? '').slice(0, 2000));
  const angle = [...s.matchAll(/<([^<>]*)>/g)].at(-1);
  return words(angle ? angle[1] : s.split(/[\s<>,;]+/).find((x) => /.@./.test(x)));
}
const nameOf = (v) => {
  const s = bare(String(v ?? '').slice(0, 2000), true);
  return s.includes('<') ? words(s.slice(0, s.lastIndexOf('<')).replace(/\\(.)/g, '$1').replace(/"/g, '')) : '';
};
/** Does this From header hold one address only? Two different ones: nobody can say which one was checked. PURE. */
const oneAddress = (v) => v.length <= 2000 && new Set(bare(v).toLowerCase().split(/[\s<>,;:]+/).filter((x) => x.includes('@'))).size === 1;

/** Cloudflare's result for one check ('dmarc', 'spf', 'dkim'), the first one, and the domain it was for. What a person typed ("..." or (...)) does not count. PURE. */
function resultOf(auth, check) {
  if (!/^\s*mx\.cloudflare\.net\s*;/i.test(auth)) return { result: '', domain: '' };
  const [, result = '', rest = ''] = new RegExp(`;\\s*${check}=([a-z]+)([^;]*)`, 'i').exec(bare(auth.slice(0, 5000))) || [];
  return { result: result.toLowerCase(), domain: (/\sheader\.from=(\S+)/i.exec(rest) || [])[1]?.toLowerCase() ?? '' };
}

/** Proven: Cloudflare's dmarc=pass was for the domain of the one address that HQ shows. PURE. */
function provenBy(auth, m) {
  const { result, domain } = resultOf(auth, 'dmarc');
  return m.one && result === 'pass' && domain !== '' && /^[^\s@]+@([^\s@]+)$/.exec(m.address)?.[1].toLowerCase() === domain;
}

/** 'robot' | 'doubt' | 'person', from the headers, so it is there also when the text cannot be read. PURE. */
function kindOf(sender, address, get) {
  const local = (a) => a.toLowerCase().split('@')[0];
  if (!sender || ROBOTS.includes(local(sender)) || ROBOTS.includes(local(address))
    || !/^(no)?\s*(;|$)/i.test(get('Auto-Submitted').trim()) || /^(bulk|list|junk)$/i.test(get('Precedence').trim())
    || get('List-Id') || get('List-Unsubscribe') || /^multipart\/report/i.test(get('Content-Type').trim())) return 'robot';
  const auth = get('Authentication-Results'); // all of them joined: good enough to take the ring away, never to call a sender proven
  if (!/^\s*mx\.cloudflare\.net/i.test(auth)) return 'person';
  return resultOf(auth, 'dmarc').result === 'fail' || !['dmarc', 'spf', 'dkim'].some((c) => resultOf(auth, c).result === 'pass') ? 'doubt' : 'person';
}

/** The row's text. Each value is one line (words()), so a typed subject makes no line of its own. PURE. */
const rowText = (m, proven, text) =>
  `From: ${m.name}\nAddress: ${m.address}\nAnswer to: ${m.answerTo}\nSubject: ${m.subject}\nProven: ${proven ? 'yes' : 'no'}\n\n${text}`;

/** The headers as HQ keeps them. */
async function headersOf(message) {
  const get = (name) => message.headers.get(name) ?? '';
  const envelope = String(message.from ?? '').trim().toLowerCase();
  const sender = cut(envelope === '<>' ? '' : envelope, 200);
  const address = addressOf(get('From'));
  const domain = sender.slice(sender.lastIndexOf('@') + 1);
  return {
    sender,
    address,
    one: oneAddress(get('From')),
    name: nameOf(get('From')),
    answerTo: addressOf(get('Reply-To')) || address,
    subject: words(get('Subject')),
    kind: kindOf(sender, address, get),
    domain: sender.includes('@') && !PUBLIC.includes(domain) ? `@${domain}` : '',
    // The values as they came: the same email gives the same key, also when a new version reads them in another way.
    key: `mail:${await sha256(JSON.stringify([message.to ?? '', get('Message-ID'), get('From'), get('Date'), get('Subject')]))}`,
  };
}

/** Saves the headers: { state: 'saved' | 'again' | 'limit', sent, hasText }. Throws when the database does not answer. */
async function save(db, m, now) {
  const group = m.kind === 'person' ? 'person' : 'other';
  const limits = [`${group} all`, `${group} ${m.sender}`, ...(m.domain ? [`${group} ${m.domain}`] : [])];
  const kept = full.get(db) ?? new Map();
  full.set(db, kept);
  const remembered = limits.some((l) => kept.get(l) > now);
  const dayBefore = new Date(now - DAY_MS).toISOString();
  if (!remembered) {
    const r = await within(db.prepare(SAVE_SQL).bind(new Date(now).toISOString(), rowText(m, false, ''), m.sender, m.key, m.kind, dayBefore, m.domain).run());
    if (r.meta.changes) return { state: 'saved', sent: false, hasText: false };
  }
  // Also after a remembered limit: an email that is saved already comes again, and Gmail must not get it two times.
  const row = await within(db.prepare('SELECT app, text FROM feedback WHERE ip_hash = ?').bind(m.key).first());
  if (row) return { state: 'again', sent: row.app === 'copy sent', hasText: !row.text.endsWith('\n\n') };
  if (remembered) return { state: 'limit' };
  const w = await within(db.prepare(WHICH_SQL).bind(null, null, m.sender, null, m.kind, dayBefore).first());
  if (kept.size > 1000) kept.clear(); // a flood of made-up addresses must not fill the memory
  kept.set(w.everybody ? limits[0] : w.address || !m.domain ? limits[1] : limits[2], now + REMEMBER_MS);
  return { state: 'limit' };
}

/** The first 64 KB of the email. The rest (files) is never read. */
async function firstBytes(stream) {
  const reader = stream.getReader();
  const out = new Uint8Array(MAX_BYTES);
  let n = 0;
  while (n < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    const bit = value.subarray(0, MAX_BYTES - n);
    out.set(bit, n);
    n += bit.length;
  }
  await reader.cancel().catch(() => {}); // quiet: the words are read already
  return out.subarray(0, n);
}

export default {
  async email(message, env) {
    const tryOut = String(message.to ?? '').toLowerCase().startsWith('hq-check@') ? env.MAIL_TEST : ''; // task 5.3, 5.4; never for contact@
    let m = null;
    let saved = { state: 'not saved' };
    // 1. Who wrote, and the subject.
    try {
      m = await headersOf(message);
      saved = await save(env.WEB, m, Date.now());
    } catch {
      // quiet: "not saved" stands in the log below; the error could hold a word of the email
    }
    console.log(saved.state);
    if (saved.sent) return; // the sender's server tries again, but Gmail has the copy

    // 2. The whole email to Gmail, as before.
    let refused = false;
    try {
      if (tryOut === 'stop-forward') throw new Error('stopped by MAIL_TEST');
      await message.forward(FORWARD_TO);
    } catch {
      refused = true; // quiet: the words of the error are not ours, and could hold an address
      console.log('not forwarded');
    }
    const inHq = saved.state === 'saved' || saved.state === 'again';
    if (!refused && m && saved.state !== 'limit') {
      try {
        // Also after "not saved": a late answer of the database can have made the row.
        await within(env.WEB.prepare("UPDATE feedback SET app = 'copy sent' WHERE ip_hash = ?").bind(m.key).run());
      } catch {
        if (inHq) console.log('not saved');
      }
    }
    if (tryOut === 'stop-read' && !refused) for (;;); // until Cloudflare stops this run

    // 3. The text.
    if (inHq && !saved.hasText) {
      try {
        const { auth, text } = readMail(await firstBytes(message.raw));
        const kept = cut(text, MAX_LETTERS).trim();
        await within(env.WEB.prepare('UPDATE feedback SET text = ? WHERE ip_hash = ?').bind(rowText(m, provenBy(auth, m), kept), m.key).run());
      } catch {
        console.log('no text');
      }
    }
    // 4. Gmail did not take it: an error makes the sender's server try again. Cloudflare can write it in its log, so it has our own words.
    if (refused) throw new Error('not forwarded');
  },
};
