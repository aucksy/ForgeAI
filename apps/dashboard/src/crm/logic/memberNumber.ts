/**
 * The member's number on the card: 8 digits read from the member's id ("4821 0937"). There is no
 * saved sequential number, and inventing one would mean changing saved records, so it is DERIVED:
 * the same member always gets the same number, on every device, with nothing stored. Two members
 * share a number about once in 200 gyms of 1,000 members; the QR carries the full id, so the scan
 * at the desk is never mixed up. PURE.
 */
export function memberNumber(id: string): string {
  // FNV-1a, 32-bit: small, stable everywhere, no library.
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  const n = String(h % 100_000_000).padStart(8, '0');
  return `${n.slice(0, 4)} ${n.slice(4)}`;
}
