/**
 * R-861 (B-08 + A-21, owner 11 Dec 2026 night: "fixing the AI requests concern whether the personal data can go into AI
 * request"): ONE filter for personal details in everything MettleUp sends to an AI company.
 *
 * Before this file each AI call hid phone numbers its own way or not at all (the assistant did, Help, the gym page chat
 * and HQ's English helper did not), and the copies drifted. Now every AI request body passes `guardAiRequest` right
 * before it is sent: in every user and assistant turn (`messages` for Claude, `contents` for Gemini), mobile and other
 * phone numbers, emails, Aadhaar numbers, PAN numbers and card or account numbers become placeholders ([PHONE_1],
 * [EMAIL_1], [ID_1]); `putBack` restores them in the answer, so the person still sees their own number.
 *
 * Kept as written: amounts ("4500", "1500 2000 3000", "500 1000 1500 2000"), dates and date ranges
 * ("15-08-2026 15-11-2026"), times, and the import's already-masked digits ("98XXXXXX45").
 * The fixed instructions (Claude's `system` and `tools`, Gemini's system part) are ours and are not walked, so the cached prompt part
 * keeps the same bytes for every request.
 *
 * Used by the Workers (deploy/panel, deploy/hq), which import this file directly like untrustedText.ts. Not exported
 * from the package index: the phone app does not send personal data to any AI (its coach is off, A-33).
 * Tests and the build check that every AI call uses it: deploy/panel/aiPrivacy.test.mjs.
 */

export type HideMap = Record<string, string>;
export type HideKind = 'PHONE' | 'EMAIL' | 'ID';

const KINDS: readonly HideKind[] = ['PHONE', 'EMAIL', 'ID'];
const PLACEHOLDER = /\[(PHONE|EMAIL|ID)_(\d+)\]/g;
const EMAIL = /[\p{L}\p{Nd}._%+-]+@[\p{L}\p{Nd}.-]+\.\p{L}{2,}/gu;
const PAN = /(?<![\p{L}\p{Nd}])[A-Za-z]{5}\d{4}[A-Za-z](?![\p{L}\p{Nd}])/gu;
/** A run of digits in any script, with single spaces, dashes or dots between them, and an optional + first. */
const DIGIT_RUN = /\+?\p{Nd}(?:[ \-.]?\p{Nd})*/gu;
/** The zero of each common digit script (ASCII, Arabic-Indic, Devanagari, Bengali ... full-width). */
const DIGIT_ZEROS = [0x30, 0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0x1040, 0xff10];

/** "९८७६" -> "9876" (digits of any common script to ASCII); other characters dropped. PURE. */
export function asciiDigits(text: string): string {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    const zero = DIGIT_ZEROS.find((z) => cp >= z && cp <= z + 9);
    if (zero !== undefined) out += String(cp - zero);
  }
  return out;
}

/** d-m-y, m/d/y or y-m-d with a real month and day. PURE. */
function isDate(part: string): boolean {
  const m = /^(\p{Nd}{1,4})[-./](\p{Nd}{1,2})[-./](\p{Nd}{1,4})$/u.exec(part);
  if (!m) return false;
  const [, p1 = '', p2 = '', p3 = ''] = m;
  const [a, b, c] = [p1, p2, p3].map((x) => Number(asciiDigits(x))) as [number, number, number];
  const ok = (y: number, mo: number, d: number) => y >= 1900 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31;
  if (p1.length === 4) return ok(a, b, c);
  const y = p3.length === 2 ? 2000 + c : c;
  return ok(y, b, a) || ok(y, a, b);
}

/**
 * What a run of digits is: 'PHONE', 'ID' or null (keep it). PURE.
 *  - a phone: exactly 10 digits; 11 from 0; 12 from 91 (in another script any 11 or 12, to be safe);
 *  - an ID: 12 digits starting 2-9 (Aadhaar's shape); 13 or more digits (a card or account number), unless the run is
 *    a list of amounts (a group shorter than 4 digits: "500 1000 1500 2000");
 *  - kept: shorter runs (amounts, times), real dates and date ranges.
 */
export function digitKind(run: string): HideKind | null {
  const trimmed = run.trim();
  const parts = trimmed.replace(/^\+/, '').split(' ').filter(Boolean);
  if (parts.length > 0 && parts.every(isDate)) return null;
  const digits = asciiDigits(trimmed);
  const n = digits.length;
  const ascii = /^\+?[0-9 .-]+$/.test(trimmed);
  if (n === 10) return 'PHONE';
  if (n === 11) return !ascii || digits.startsWith('0') ? 'PHONE' : null;
  if (n === 12) {
    if (!ascii || digits.startsWith('91')) return 'PHONE';
    return /^[2-9]/.test(digits) ? 'ID' : null;
  }
  if (n >= 13) {
    const groups = trimmed.replace(/^\+/, '').split(/[ \-.]/).filter(Boolean);
    if (groups.length > 1 && groups.some((g) => asciiDigits(g).length < 4)) return null;
    return 'ID';
  }
  return null;
}

/** Card numbers carry a Luhn check digit; a list of prices almost never does. PURE. */
function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

/** How a mobile is written after an optional +91 / 91 / 0 part: 98765 43210, 987 654 3210, 9876 543 210. */
const PHONE_SPLITS = new Set(['10', '5,5', '3,3,4', '4,3,3']);

/**
 * R-861 G5 review (12 Dec 2026, finding A1): what a few space-separated pieces of a longer digit run are, when the
 * whole run is kept. "9876543210 3 months" or "9876543210 500 cash" ran into one 11- or 13-digit run that looked like
 * an amount list, so the mobile went out as typed. Only strict shapes count here, so amount lists stay as written:
 *  - a mobile: 10 digits from 6-9, written as one piece or 5+5, 3+3+4, 4+3+3, after an optional +91 / 91 / 0 piece;
 *  - an Aadhaar: 12 digits from 2-9, as one piece or 4+4+4;
 *  - a card: 13 to 19 digits, one piece or groups of 4, with a valid Luhn check digit.
 * A piece that is a date never counts. PURE.
 */
function piecesKind(pieces: string[]): HideKind | null {
  if (pieces.length === 0 || pieces.some((p) => isDate(p))) return null;
  const lens = pieces.map((p) => asciiDigits(p).length);
  const d = asciiDigits(pieces.join(''));
  if (pieces.length === 1 && /^(?:0|91)?[6-9]\d{9}$/.test(d)) return 'PHONE';
  const lead = asciiDigits(pieces[0] ?? '');
  const local = pieces.length > 1 && (lead === '0' || lead === '91') ? lens.slice(1) : lens;
  const localDigits = local === lens ? d : d.slice(lead.length);
  if (/^[6-9]\d{9}$/.test(localDigits) && PHONE_SPLITS.has(local.join(','))) return 'PHONE';
  if (/^[2-9]\d{11}$/.test(d) && (lens.join(',') === '12' || lens.join(',') === '4,4,4')) return 'ID';
  if (/^\d{13,19}$/.test(d) && (lens.length === 1 || lens.every((l) => l === 4)) && luhn(d)) return 'ID';
  return null;
}

/**
 * One digit run with every personal number in it hidden: the whole run by digitKind first; when the whole run is kept,
 * the longest strict piece-window from the left (piecesKind), then on after it. PURE.
 */
function hideRun(run: string, put: (kind: HideKind, original: string) => string): string {
  const whole = digitKind(run);
  if (whole) return put(whole, run.trim());
  const pieces = [...run.matchAll(/\S+/g)].map((m) => ({ s: m[0], at: m.index ?? 0 }));
  if (pieces.length < 2) return run;
  let out = '';
  let pos = 0;
  let i = 0;
  while (i < pieces.length) {
    let hit = -1;
    let kind: HideKind | null = null;
    for (let j = pieces.length - 1; j >= i; j -= 1) {
      if (i === 0 && j === pieces.length - 1) continue; // the whole run: judged above
      kind = piecesKind(pieces.slice(i, j + 1).map((p) => p.s));
      if (kind) {
        hit = j;
        break;
      }
    }
    const first = pieces[i];
    const last = pieces[hit];
    if (kind && first && last) {
      const end = last.at + last.s.length;
      out += run.slice(pos, first.at) + put(kind, run.slice(first.at, end));
      pos = end;
      i = hit + 1;
    } else {
      i += 1;
    }
  }
  return out + run.slice(pos);
}

/** The highest number already used for each kind, in the text and the map. PURE. */
function usedNumbers(text: string, map: HideMap): Record<HideKind, number> {
  const used: Record<HideKind, number> = { PHONE: 0, EMAIL: 0, ID: 0 };
  const note = (s: string) => {
    for (const m of s.matchAll(PLACEHOLDER)) {
      const kind = m[1] as HideKind;
      used[kind] = Math.max(used[kind], Number(m[2]));
    }
  };
  note(text);
  for (const k of Object.keys(map)) note(k);
  return used;
}

/**
 * Every phone number, email, Aadhaar, PAN and card or account number in `text` becomes [PHONE_n] / [EMAIL_n] / [ID_n],
 * numbered after any already in the text or `map` (the browser may have hidden some first). The same original gets the
 * same placeholder. -> { text, map: { placeholder: original } } (map holds the old entries too). PURE.
 */
export function hideForAi(text: string, map: HideMap = {}): { text: string; map: HideMap } {
  const src = String(text ?? '');
  const used = usedNumbers(src, map);
  const out: HideMap = { ...map };
  const put = (kind: HideKind, original: string): string => {
    const found = Object.keys(out).find((k) => out[k] === original && k.startsWith(`[${kind}_`));
    if (found) return found;
    used[kind] += 1;
    const p = `[${kind}_${used[kind]}]`;
    out[p] = original;
    return p;
  };
  let t = src.replace(EMAIL, (m) => put('EMAIL', m));
  t = t.replace(PAN, (m) => put('ID', m));
  t = t.replace(DIGIT_RUN, (m) => hideRun(m, put));
  return { text: t, map: out };
}

/** Every string inside `value` with our placeholders put back; an unknown placeholder stays as it is. PURE. */
export function putBack<T>(value: T, map: HideMap): T {
  const keys = Object.keys(map ?? {});
  if (!keys.length) return value;
  const one = (s: string) => s.replace(PLACEHOLDER, (whole) => (Object.hasOwn(map, whole) ? (map[whole] ?? whole) : whole));
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return one(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(value) as T;
}

/** Keys of a request whose string values are protocol words, never text a person wrote. */
const NOT_TEXT = new Set(['role', 'type', 'id', 'name', 'tool_use_id', 'media_type', 'mimeType', 'mime_type', 'ttl', 'cache_control']);

/**
 * THE gate for every AI request: hides personal details in every user and assistant turn of the request body
 * (`messages` for Claude, `contents` for Gemini). The fixed instructions are not touched. `map` carries placeholders an
 * earlier step already made (numbering goes on from them). -> { payload (a copy), map, hidden: how many new ones }.
 * Throws when the body has no turns: a request shape this guard does not know must not slip past it. PURE.
 */
export function guardAiRequest<T extends Record<string, unknown>>(payload: T, map: HideMap = {}): { payload: T; map: HideMap; hidden: number } {
  const key = Array.isArray(payload?.messages) ? 'messages' : Array.isArray(payload?.contents) ? 'contents' : '';
  if (!key) throw new Error('guardAiRequest: a request with no messages or contents');
  let current: HideMap = { ...map };
  const before = Object.keys(current).length;
  const walk = (v: unknown, k = ''): unknown => {
    if (typeof v === 'string') {
      if (NOT_TEXT.has(k)) return v;
      const h = hideForAi(v, current);
      current = h.map;
      return h.text;
    }
    if (Array.isArray(v)) return v.map((x) => walk(x, k));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([kk, x]) => [kk, walk(x, kk)]));
    return v;
  };
  const turns = walk(payload[key]);
  return { payload: { ...payload, [key]: turns } as T, map: current, hidden: Object.keys(current).length - before };
}

/** Each personal detail still in `text` that the filter would hide (a check for tests and logs). PURE. */
export function personalDetailsIn(text: string): string[] {
  const h = hideForAi(String(text ?? ''));
  return Object.values(h.map);
}

export const AI_HIDE_KINDS = KINDS;
