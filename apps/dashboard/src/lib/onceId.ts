/**
 * R-946 (docs/designs/R-946.md, "Revised slice after G2"): once-only ids for writes.
 *
 * A screen makes one ACTION id when the person starts an action, and sends `action-hash(content)` with every try of
 * that save. Same action and same content = same id, so a retry after a lost answer is recognised by the server
 * (supabase 0139 once_keys, panel once.js) and saves nothing twice. Changed content = a new id (a new save). After a
 * success the screen calls finished(), so the next save is a new action.
 *
 * Every app keeps its own small copy of this file; all copies must match scripts/ci/once_id_vectors.json.
 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** FNV-1a 32-bit over the UTF-8 bytes of `content`, as 8 lower-case hex digits. PURE. */
export function onceHash(content: string): string {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(content)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** The id sent with a save: the action id, a dash, the content hash. PURE. */
export function onceIdOf(action: string, content: string): string {
  return `${action}-${onceHash(content)}`;
}

/** A fresh random action id: 16 letters or digits. */
export function newOnceAction(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  let s = '';
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return s;
}

export interface OnceAction {
  /** The id for this content in the current action (the same for every retry of the same content). */
  id(content: string): string;
  /** The save went through: the next save is a new action. */
  finished(): void;
}

export function onceAction(): OnceAction {
  let action = newOnceAction();
  return {
    id: (content) => onceIdOf(action, content),
    finished: () => {
      action = newOnceAction();
    },
  };
}
