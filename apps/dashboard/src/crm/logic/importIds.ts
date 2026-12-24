/**
 * Aadhaar and PAN numbers in an old file are never imported (Project Tracker #47, decided with option
 * A, 23 Oct 2026; DPDP data minimisation). PURE, no imports, so both the import (importMembers.ts) and
 * the AI step (aiImport.ts) use it.
 *
 *  - A whole column of them (by its name, or because most of its cells are one) is left out, and the
 *    screen says so.
 *  - One inside a cell that IS imported (notes, address, an extra detail) is cut out of the text, and
 *    the row says so.
 *
 * An Aadhaar number is 12 digits, never starting 0 or 1, with a Verhoeff check digit (UIDAI): the
 * check is what stops a 12-digit amount or a +91 mobile from being taken for one.
 */

const D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
] as const;
const P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
] as const;

/** The Verhoeff check over a string of digits (the last one is the check digit). */
export function verhoeffValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let c = 0;
  const rev = digits.split('').reverse();
  for (let i = 0; i < rev.length; i += 1) c = D[c]![P[i % 8]![Number(rev[i])]!]!;
  return c === 0;
}

/** The zero of each common digit script (Arabic, Urdu, Devanagari, Bengali … full-width); the same list as in aiImport.ts. */
const DIGIT_ZEROS = [0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0x1040, 0xff10];

/** R-1241: "२३४५" -> "2345". One letter for one letter, so a place in the result is the same place in the text. */
function plainDigits(text: string): string {
  return text.replace(/(?![0-9])\p{Nd}/gu, (ch) => {
    const zero = DIGIT_ZEROS.find((z) => ch.charCodeAt(0) >= z && ch.charCodeAt(0) <= z + 9);
    return zero === undefined ? ch : String(ch.charCodeAt(0) - zero);
  });
}

/** Between two groups of four: nothing, or up to three spaces, dashes of any length or marks that nobody sees (" - "). */
const GAP = '[\\s\\-\\u2010-\\u2015\\u2212\\u200b-\\u200f\\u2060]{0,3}';
const FOUR_FOUR_FOUR = `\\d{4}${GAP}\\d{4}${GAP}\\d{4}`;
/** "2345/6789/0124", "2345 . 6789 . 0124", "2345,6789,0124": the same mark two times. */
const MARKED = '\\d{4}\\s{0,2}(?<mark>[.,/_])\\s{0,2}\\d{4}\\s{0,2}\\k<mark>\\s{0,2}\\d{4}';
const HIDDEN = `[xX*]{4}${GAP}[xX*]{4}${GAP}\\d{4}`;
const WHOLE_NUMBER = new RegExp(`^(?:${FOUR_FOUR_FOUR}|${MARKED})$`);

/**
 * R-1241: three groups of four that gyms write for something else: a receipt of a year ("2025 - 2026 - 0124",
 * "2025/2026/0124") or fees ("2000 1000 1000", "2500/3000/2500"). About 1 in 10 of them has a right check digit by chance.
 * With a mark between the groups the first year is enough, or two round amounts, or three that end in 0 ("3500/1250/2250").
 * PURE.
 */
function receiptOrFees(t: string): boolean {
  const groups = t.match(/\d{4}/g) ?? [];
  if (groups.length !== 3 || /^\d+$/.test(t)) return false;
  const [a, b] = [Number(groups[0]), Number(groups[1])];
  const year = (n: number) => n >= 1900 && n <= 2099;
  const round = groups.filter((g) => g.endsWith('00')).length;
  const marked = /[.,/_]/.test(t);
  return round === 3 || (marked && (round === 2 || groups.every((g) => g.endsWith('0')))) || (year(a) && (marked || b === a || b === a + 1));
}

/** 12 digits in groups of four (see above), in any script, not starting 0 or 1, check digit right. */
export function isAadhaar(text: string): boolean {
  const t = plainDigits(text).trim();
  if (!WHOLE_NUMBER.test(t) || receiptOrFees(t)) return false;
  const digits = t.replace(/\D/g, '');
  // Review of #47: "91" + a 10-digit mobile written as one number is a mobile, not an Aadhaar
  // (about 1 in 10 of them pass the check digit by chance). Written 4-4-4 it is still an Aadhaar.
  if (/^91[6-9]\d{9}$/.test(t)) return false;
  return /^[2-9]/.test(digits) && verhoeffValid(digits);
}

/** A masked Aadhaar as UIDAI prints it: XXXX XXXX 1234. */
const MASKED_AADHAAR = new RegExp(`^${HIDDEN}$`);
/**
 * PAN: five letters, four digits, one letter (ABCDE1234F). R-1241: also with a space, a dash of any length, a dot or a slash
 * between, but then only in capitals, with the P of a person as 4th letter ("ABCPE 1234 F"), and with no amount or year in
 * it: "BATCH 2024 B", "STEPS 8000 A DAY" and "DEEPA/1500/M" are no PAN.
 */
const PAN_GAP = '[\\s\\-./\\u2010-\\u2015\\u2212\\u200b-\\u200f\\u2060]{0,3}';
const PAN_SHAPE = `(?:[A-Za-z]{5}\\d{4}[A-Za-z]|[A-Z]{3}P[A-Z]${PAN_GAP}(?!\\d\\d00|20\\d\\d)\\d{4}${PAN_GAP}[A-Z])`;
const PAN = new RegExp(`^${PAN_SHAPE}$`);

/** What stands in the place of a number that was cut out. */
export const ID_REMOVED = '[ID number removed]';

export type IdKind = 'aadhaar' | 'pan';

/** Is this whole cell an ID number? PURE. */
export function idNumberKind(text: string): IdKind | null {
  const t = plainDigits(text).trim();
  // R-1241: the skipped-rows file has our own words in such a cell; imported again, that column is still left out.
  if (t === ID_REMOVED || isAadhaar(t) || MASKED_AADHAAR.test(t)) return 'aadhaar';
  if (PAN.test(t)) return 'pan';
  return null;
}

/** A column NAME that says it holds ID numbers (English, Hinglish, Hindi), already lower case. */
const ID_HEADER = /(^|[^\p{L}])(aadhaar|aadhar|adhaar|adhar|aadhar card|uid|uidai|pan|pan card|pan no|pancard|आधार|पैन)([^\p{L}]|$)/u;

export function isIdHeader(header: string): boolean {
  return ID_HEADER.test(header.toLowerCase());
}

/**
 * Is this column ID numbers? Only by what is IN it: 60% of its filled cells are an Aadhaar or a PAN.
 * Review of #47: a NAME alone ("Name as per Aadhaar", "Aadhaar linked mobile", "Member UID") is not
 * enough; such a column only gets a note (`isIdHeader`), and any ID number in it is cut out anyway.
 * PURE.
 */
export function idColumnKind(cells: readonly string[]): IdKind | null {
  const filled = cells.map((c) => c.trim()).filter(Boolean);
  if (filled.length === 0) return null;
  const kinds = filled.map(idNumberKind);
  const aadhaar = kinds.filter((k) => k === 'aadhaar').length;
  const pan = kinds.filter((k) => k === 'pan').length;
  if (aadhaar / filled.length >= 0.6) return 'aadhaar';
  if (pan / filled.length >= 0.6) return 'pan';
  return null;
}

const AADHAAR_IN_TEXT = new RegExp(`(?<![\\d+])(?:${FOUR_FOUR_FOUR}|${MARKED}|${HIDDEN})(?!\\d)`, 'g');
const PAN_IN_TEXT = new RegExp(`(?<![A-Za-z0-9])${PAN_SHAPE}(?![A-Za-z0-9])`, 'g');

/** Cut each match that `isId` says yes to. Matched on the plain digits, cut from the text as it was typed. */
function cutOut(text: string, shape: RegExp, isId: (found: string) => boolean): string {
  const plain = plainDigits(text);
  let out = '';
  let from = 0;
  shape.lastIndex = 0;
  for (let m = shape.exec(plain); m; m = shape.exec(plain)) {
    if (!isId(m[0])) {
      // "1500 2345 6789 0124": the first three groups are no Aadhaar, the last three are. Look again from the next one.
      shape.lastIndex = m.index + 1;
      continue;
    }
    out += text.slice(from, m.index) + ID_REMOVED;
    from = m.index + m[0].length;
  }
  return out + text.slice(from);
}

/**
 * Cut any Aadhaar or PAN number out of a piece of text (a note, an address, an extra detail).
 * `removed` says whether anything was cut. PURE.
 */
export function scrubIds(text: string): { text: string; removed: boolean } {
  const out = cutOut(cutOut(text, AADHAAR_IN_TEXT, (m) => isAadhaar(m) || MASKED_AADHAAR.test(m)), PAN_IN_TEXT, () => true);
  return { text: out, removed: out !== text };
}
