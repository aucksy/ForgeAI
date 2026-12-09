/**
 * R-947 (family D-14, G2 critic 1 and 19): the server watches the desk. A browser can lose its
 * waiting list with no device left to warn anyone (the desk PC's history cleared, Safari's 7-day
 * rule, a lost or broken device). Each desk numbers the receipts it takes offline as its own series
 * (2026-27/D1-0001, logic/receipts.ts), so a number that never reached the server shows as a GAP
 * once a later number of the same desk has arrived. This reads the gym's receipts as the server holds
 * them, so the owner's panel on ANY device can say so, not only the desk that lost them.
 *
 * A gap counts only when the later receipt reached the server over a day ago (`GAP_AFTER_MS`): a desk
 * still sending its list, or two tabs, may fill it in meanwhile. The numbers after the last one that
 * arrived cannot be seen from here (nothing later proves they were used).
 */
import { parseOfflineReceiptNo } from '../logic/receipts';

export const GAP_AFTER_MS = 24 * 3600_000;

export interface DeskGap {
  deskNo: number;
  /** Short financial year, "26-27". */
  fy: string;
  /** The missing receipt numbers, spelt like the desk's own receipts. */
  missing: string[];
}

/** Every desk series with numbers that never arrived, oldest desk and year first. PURE. */
export function offlineReceiptGaps(
  payments: readonly { receiptNo: string; createdAt: number }[],
  now: number,
  prefix?: string | null,
): DeskGap[] {
  const series = new Map<string, { deskNo: number; fy: string; got: Map<number, { receiptNo: string; createdAt: number }> }>();
  for (const p of payments) {
    const r = parseOfflineReceiptNo(p.receiptNo, prefix);
    if (!r) continue;
    const key = `${r.deskNo}|${r.fy}`;
    const s = series.get(key) ?? { deskNo: r.deskNo, fy: r.fy, got: new Map() };
    s.got.set(r.seq, p);
    series.set(key, s);
  }
  const out: DeskGap[] = [];
  for (const s of series.values()) {
    const seqs = [...s.got.keys()].sort((a, b) => a - b);
    const missing: string[] = [];
    let next = 1;
    for (const seq of seqs) {
      const later = s.got.get(seq)!;
      if (seq > next && now - later.createdAt >= GAP_AFTER_MS) {
        // Spelt like the receipt that proves the gap (same prefix, year spelling and width).
        for (let n = next; n < seq; n += 1) missing.push(later.receiptNo.trim().replace(/-\d+$/, `-${String(n).padStart(4, '0')}`));
      }
      next = seq + 1;
    }
    if (missing.length > 0) out.push({ deskNo: s.deskNo, fy: s.fy, missing });
  }
  return out.sort((a, b) => a.fy.localeCompare(b.fy) || a.deskNo - b.deskNo);
}
