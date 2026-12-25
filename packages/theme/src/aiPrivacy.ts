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
/** R-1255: it starts only where a word starts, so a very long text costs no extra time. */
const EMAIL = /(?<![\p{L}\p{Nd}._%+-])[\p{L}\p{Nd}._%+-]+@[\p{L}\p{Nd}.-]+\.\p{L}{2,}/gu;
/** Between two groups on one line: spaces, dashes, and marks that nobody sees. Never a line break: two lines are two numbers. */
const SP = String.raw`[^\S\r\n]`;
const HID = String.raw`[\u200b-\u200f\u2060]`;
const DASH = String.raw`[\-\u2010-\u2015\u2212]`;
const PAN_GAP = String.raw`(?:${SP}{0,2}(?:${DASH}|[./])${SP}{0,2}|${SP}{1,3}|${HID}{1,3})?`;
/**
 * A PAN: 5 letters, 4 digits, 1 letter. R-1255: also "ABCPE 1234 F", "ABCPE–1234–F" and Hindi digits. With a gap it is
 * only a PAN in capitals, with the P of a person as 4th letter, and not a known name or word ("DEEPA 1250 F",
 * "STEPS 7550 A DAY"); "Deepa 1250 F" and "BATCH 2024 B" stay too.
 */
const PAN = new RegExp(
  String.raw`(?<![\p{L}\p{Nd}])(?:[A-Za-z]{5}\p{Nd}{4}[A-Za-z]|(?!DEEP[AIU]|ROOPA|ANUPA|HAPPY|STEPS)[A-Z]{3}P[A-Z]${PAN_GAP}\p{Nd}{4}${PAN_GAP}[A-Z](?!${SP}+(?:DAY|WEEK|MONTH|YEAR)))(?![\p{L}\p{Nd}])`,
  'gu',
);
/**
 * R-1255: ways of writing that DIGIT_RUN does not hold together. A wide gap is a dash of any length with or without
 * spaces, a tab, two or three spaces, a slash, an underscore, a comma, or marks nobody sees.
 */
const WIDE_GAP = String.raw`(?:${SP}{0,2}${DASH}${SP}{0,2}|\t|${SP}{2,3}|${SP}?/${SP}?|[_,]|${HID}{1,3})`;
const FOUR = String.raw`\p{Nd}{4}`;
const ALONE_BEFORE = String.raw`(?<!\p{Nd}|\p{Nd}(?:[.,/_]|${DASH}))`;
const ALONE_AFTER = String.raw`(?!\p{Nd}|[.,/_]\p{Nd}|${DASH}\p{Nd}{4})`;
const WIDE_CARD = new RegExp(String.raw`${ALONE_BEFORE}${FOUR}(?:${WIDE_GAP}${FOUR}){3}${ALONE_AFTER}`, 'gu');
const WIDE_ID = new RegExp(String.raw`${ALONE_BEFORE}${FOUR}(?:${WIDE_GAP}${FOUR}){2}${ALONE_AFTER}`, 'gu');
/** One wide gap and one plain one: "2345–6789 0124". */
const MIXED_ID = new RegExp(String.raw`${ALONE_BEFORE}${FOUR}(?:${WIDE_GAP}${FOUR}[ .]|[ .]${FOUR}${WIDE_GAP})${FOUR}${ALONE_AFTER}`, 'gu');
/** A mobile as 5 and 5 with such a gap, or 3, 3 and 4 with dashes, after an optional 0 or +91. */
const PHONE_GAP = String.raw`(?:${SP}{0,2}${DASH}${SP}{0,2}|\t|${SP}{2,3}|/|${HID}{1,3})`;
const WIDE_PHONE = new RegExp(
  String.raw`${ALONE_BEFORE}(?:\+?91[ \-]?|0)?(?:(\p{Nd}{5})${PHONE_GAP}(\p{Nd}{5})|\p{Nd}{3}${DASH}\p{Nd}{3}${DASH}\p{Nd}{4})${ALONE_AFTER}`,
  'gu',
);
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

/** Aadhaar's check digit (Verhoeff, as in the panel's import, importIds.ts); 1 in 10 other numbers has it by chance. PURE. */
const V_D = ['0123456789', '1234067895', '2340178956', '3401289567', '4012395678', '5987604321', '6598710432', '7659821043', '8765932104', '9876543210'];
const V_P = ['0123456789', '1576283094', '5803796142', '8916043527', '9453126870', '4286573901', '2793806415', '7046913258'];
function verhoeff(digits: string): boolean {
  let c = 0;
  for (let i = 0; i < digits.length; i += 1) c = Number(V_D[c]?.[Number(V_P[i % 8]?.[Number(digits[digits.length - 1 - i])])]);
  return c === 0;
}

/** Groups of four that are fees or years, not one number: "2500 - 3000 - 3500", "2499/4999/8999", "2025/2026/0124". PURE. */
function feesOrYears(groups: string[]): boolean {
  return (
    /^20[0-3]/.test(groups[0] ?? '') || groups.every((g) => /(?:0|99)$/.test(g)) || groups.filter((g) => /(?:00|99)$/.test(g)).length >= 2
  );
}

/** The groups of digits in a match, as plain digits. PURE. */
const groupsOf = (m: string): string[] => [...m.matchAll(/\p{Nd}+/gu)].map((g) => asciiDigits(g[0]));

/** An Aadhaar in groups of four with a wide gap: only with the right check digit, so record numbers and fees stay. PURE. */
function wideAadhaar(m: string): boolean {
  const groups = groupsOf(m);
  const digits = groups.join('');
  return /^[2-9]/.test(digits) && !feesOrYears(groups) && verhoeff(digits);
}

/** A card in groups of four with wide gaps: the right check digit, or dashes and spaces and no fees or years. PURE. */
function wideCard(m: string): boolean {
  return luhn(asciiDigits(m)) || (!/[/,_]/.test(m) && !feesOrYears(groupsOf(m)));
}

/** A mobile with a wide gap. "65000 – 75000" is an amount from - to. PURE. */
function widePhone(m: string, x?: string, y?: string): boolean {
  const digits = asciiDigits(m).slice(-10);
  return /^[6-9]\d{9}$/.test(digits) && !(x && y && asciiDigits(x).endsWith('00') && asciiDigits(y).endsWith('00'));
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

/** The most pieces of one number: a card of 19 digits in groups of four. */
const MAX_PIECES = 5;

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
    // R-1255: no number has more than 5 pieces; a list of 1,000 short numbers cost seconds before.
    for (let j = Math.min(pieces.length - 1, i + MAX_PIECES - 1); j >= i; j -= 1) {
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
  const known = new Map(Object.entries(out).map(([k, v]) => [`${k.slice(0, k.indexOf('_') + 1)}${v}`, k]));
  const put = (kind: HideKind, original: string): string => {
    const found = known.get(`[${kind}_${original}`);
    if (found) return found;
    used[kind] += 1;
    const p = `[${kind}_${used[kind]}]`;
    out[p] = original;
    known.set(`[${kind}_${original}`, p);
    return p;
  };
  let t = src.replace(EMAIL, (m) => put('EMAIL', m));
  t = t.replace(PAN, (m) => put('ID', m));
  // Before DIGIT_RUN: "2345–6789–3124 2500 3000" must not lose only its end.
  t = t.replace(WIDE_CARD, (m) => (wideCard(m) ? put('ID', m) : m));
  t = t.replace(WIDE_ID, (m) => (wideAadhaar(m) ? put('ID', m) : m));
  t = t.replace(DIGIT_RUN, (m) => hideRun(m, put));
  // After it: two numbers it knows, side by side ("98765 43210 - 98111 22233"), are gone already and cannot join.
  t = t.replace(MIXED_ID, (m) => (wideAadhaar(m) ? put('ID', m) : m));
  t = t.replace(WIDE_PHONE, (m, x?: string, y?: string) => (widePhone(m, x, y) ? put('PHONE', m) : m));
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
