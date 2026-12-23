/**
 * R-1135 (desk-ask-photo D7): a JPEG with only the picture in it. A camera photo also carries notes: the place, the time
 * and the phone model (EXIF, XMP), sometimes a small second picture. This drops every note and keeps what the picture
 * needs (its size, its colours). The app draws a new small JPEG first, so there should be nothing to drop; this makes
 * sure of it on every phone. Works on base64 text, because that is how a file is read and sent here. PURE.
 */
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesOf(base64: string): Uint8Array | null {
  const text = base64.replace(/\s+/g, '').replace(/=+$/, '');
  if (text.length % 4 === 1) return null;
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let hold = 0;
  let bits = 0;
  let n = 0;
  for (const ch of text) {
    const v = CHARS.indexOf(ch);
    if (v < 0) return null;
    hold = ((hold << 6) | v) & 0xffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[n++] = (hold >> bits) & 0xff;
    }
  }
  return out;
}

function textOf(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const left = bytes.length - i;
    const v = (bytes[i] << 16) | ((left > 1 ? bytes[i + 1] : 0) << 8) | (left > 2 ? bytes[i + 2] : 0);
    parts.push(CHARS[v >> 18], CHARS[(v >> 12) & 63], left > 1 ? CHARS[(v >> 6) & 63] : '=', left > 2 ? CHARS[v & 63] : '=');
  }
  return parts.join('');
}

const startsWith = (b: Uint8Array, at: number, word: string): boolean => [...word].every((c, i) => b[at + i] === c.charCodeAt(0));

/** Is this part a note (dropped)? Kept: JFIF (the size), a colour profile, Adobe's colour flag, and all picture data. */
function isNote(marker: number, b: Uint8Array, body: number): boolean {
  if (marker === 0xfe) return true; // a comment
  if (marker < 0xe0 || marker > 0xef) return false;
  if (marker === 0xe0) return !startsWith(b, body, 'JFIF');
  if (marker === 0xe2) return !startsWith(b, body, 'ICC_PROFILE');
  if (marker === 0xee) return !startsWith(b, body, 'Adobe');
  return true;
}

/** The same picture with no notes, and its size in bytes; null when the text is not a whole JPEG. PURE. */
export function cleanJpeg(base64: string): { base64: string; bytes: number } | null {
  const b = bytesOf(base64);
  if (!b || b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const out = new Uint8Array(b.length);
  let n = 0;
  const keep = (from: number, to: number): void => {
    out.set(b.subarray(from, to), n);
    n += to - from;
  };
  keep(0, 2);
  let i = 2;
  while (i + 1 < b.length) {
    if (b[i] !== 0xff) return null;
    // Any number of 0xFF may come before a marker.
    if (b[i + 1] === 0xff) {
      i += 1;
      continue;
    }
    const marker = b[i + 1];
    if (marker === 0xd9) {
      // The end of the picture: whatever some phones write after it is dropped too.
      keep(i, i + 2);
      return { base64: textOf(out.subarray(0, n)), bytes: n };
    }
    if (i + 3 >= b.length) return null;
    const end = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
    if (end > b.length || end < i + 4) return null;
    if (!isNote(marker, b, i + 4)) keep(i, end);
    i = end;
    if (marker !== 0xda) continue;
    // The picture data runs to the next real marker (0xFF00 and 0xFFD0 to 0xFFD7 are part of the data).
    let k = i;
    while (k + 1 < b.length && !(b[k] === 0xff && b[k + 1] !== 0 && !(b[k + 1] >= 0xd0 && b[k + 1] <= 0xd7))) k += 1;
    keep(i, k);
    i = k;
  }
  return null; // no end: a broken file
}
