/**
 * R-946 (docs/designs/R-946.md, "Revised slice after G2"): once-only ids for writes, the phone app's copy.
 *
 * A save sends `action-hash(content)`. The same action and the same content give the same id, so a retry after a
 * lost answer is recognised by the server (supabase 0139/0142 once_keys) and saves nothing twice. Changed content =
 * a new id. After a success the action is finished, so the next save is new.
 *
 * Every app keeps its own small copy of this file; all copies must match scripts/ci/once_id_vectors.json
 * (deploy/panel/onceIdCopies.test.mjs). No imports: Hermes has no TextEncoder, so UTF-8 is made here.
 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** UTF-8 bytes of a string (surrogate pairs joined). PURE. */
function utf8(s: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
        i++;
      }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

/**
 * R-946: what a screen shows when the gym server says the first try of this same once-only id is still running
 * (STILL_SAVING). Owner-approved words, 9 Dec 2026 (docs/CLAUDE-NOTES.md R-944); never the general error.
 */
export const ONCE_STILL_SAVING_WORDS = 'Still saving. Wait a moment, then check before sending again.';

/** FNV-1a 32-bit over the UTF-8 bytes of `content`, as 8 lower-case hex digits. PURE. */
export function onceHash(content: string): string {
  let h = 0x811c9dc5;
  for (const b of utf8(content)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** The id sent with a save: the action id, a dash, the content hash. PURE. */
export function onceIdOf(action: string, content: string): string {
  return `${action}-${onceHash(content)}`;
}

/** A fresh action id: 16 letters or digits (the platform's random bytes when it has them). */
export function newOnceAction(): string {
  const bytes = new Uint8Array(16);
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  let s = '';
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return s;
}

/**
 * Ids for sends that have no screen of their own to keep them: one action per content until it goes through. The
 * same content sent again before a success (a retry after a lost answer, a second tap) gets the same id; after done()
 * the same words are a new message.
 */
export class OnceBook {
  private readonly open = new Map<string, string>();

  id(content: string): string {
    let a = this.open.get(content);
    if (!a) {
      a = newOnceAction();
      this.open.set(content, a);
    }
    return onceIdOf(a, content);
  }

  done(content: string): void {
    this.open.delete(content);
  }
}
