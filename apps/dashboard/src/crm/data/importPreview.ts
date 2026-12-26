/**
 * What an import will really save as receipts, before the owner taps Add (UAT U-A10, 17 Oct 2026).
 *
 * The "Plans and payments" line used to add up the paid column of every row. A payments list that
 * keeps a running "paid so far" (2,000, then 4,500) said ₹6,500 for that member, while the import
 * rightly saves ₹2,000 + ₹2,500 = ₹4,500: the owner was told more money than the receipts hold.
 * Rather than a second copy of the import's rules (running totals, a balance column, a row copied
 * twice, a plan already here), this runs the import itself on a scratch copy of the gym, in memory,
 * and reads back what it made. Nothing is saved.
 *
 * R-1065: the dues it would add come from the same copy, so the page never says a due the save won't make.
 */

import type { DateISO } from '../logic/dates';
import { MARKED_PAID_NOTE } from '../logic/importTerms';
import { isBooked, isChased, unpaidForMembership } from '../logic/membership';
import { sumPaise, type Paise } from '../logic/money';
import type { DurationUnit, MemberDraft, Payment } from '../types';
import type { CrmSnapshot, ImportTermItem } from './adapter';
import { LocalCrmData, memoryStore, SCHEMA_VERSION } from './local';

export interface ImportMoneyPreview {
  /** Receipts the import would make. */
  receipts: number;
  /** What the file itself says was paid. */
  paidP: Paise;
  /** What the owner's answer marks as paid ("Yes, they have paid"). */
  markedPaidP: Paise;
  /** Members whose new plan has a price and nothing about paying: the owner answers for them. */
  askMembers: number;
  /** What this import adds to "Fees due" (plans that have started). */
  duesP: Paise;
  /** How many members those dues are for. */
  duesMembers: number;
  /** What it adds for plans that have not started yet. */
  bookedP: Paise;
  /** Who owes more after this import, plan by plan, in file order. */
  owing: ImportOwing[];
  /** The plans the import would make, in the order it makes them (a plan the gym already has is not one of them). */
  plans: { name: string; unit: DurationUnit; count: number }[];
}

export interface ImportOwing {
  name: string;
  plan: string;
  amountP: Paise;
  /** The plan has not started yet. */
  booked: boolean;
}

const PREVIEW_ID = 'import-preview';

/** Every plan of the gym that owes more after the import than before it, and by how much. PURE. */
function owingAdded(before: CrmSnapshot, after: CrmSnapshot, today: DateISO): (ImportOwing & { memberId: string })[] {
  const owedBy = (s: CrmSnapshot) => {
    const paid = new Map<string, Payment[]>();
    for (const p of s.payments) {
      if (!p.membershipId) continue;
      const list = paid.get(p.membershipId);
      if (list) list.push(p);
      else paid.set(p.membershipId, [p]);
    }
    return new Map(s.memberships.filter(isChased).map((m) => [m.id, unpaidForMembership(m, paid.get(m.id) ?? [])]));
  };
  const was = owedBy(before);
  const now = owedBy(after);
  const names = new Map(after.members.map((m) => [m.id, m.fullName]));
  return after.memberships.flatMap((m) => {
    const amountP = (now.get(m.id) ?? 0) - (was.get(m.id) ?? 0);
    return amountP > 0 ? [{ memberId: m.memberId, name: names.get(m.memberId) ?? '', plan: m.planName, amountP, booked: isBooked(m, today) }] : [];
  });
}

/**
 * Run the import's two saves (the new members, then every plan and payment row, in file order) on a
 * copy of `snapshot`. Null when the copy refuses them (the import itself will say why).
 */
export async function previewImportMoney(
  snapshot: CrmSnapshot,
  adds: readonly MemberDraft[],
  terms: readonly ImportTermItem[],
  today: DateISO,
): Promise<ImportMoneyPreview | null> {
  try {
    const copy = new LocalCrmData({
      store: memoryStore(JSON.stringify({ version: SCHEMA_VERSION, snapshot })),
      today: () => today,
    });
    if (adds.length > 0) await copy.createMembers(adds.map((d) => ({ ...d, importId: PREVIEW_ID })));
    const saved = await copy.importTerms(terms, PREVIEW_ID);
    const after = await copy.load();
    const made = after.payments.filter((p) => p.importId === PREVIEW_ID);
    const markedPaidP = sumPaise(made.filter((p) => p.note === MARKED_PAID_NOTE).map((p) => p.amountP));
    const added = owingAdded(snapshot, after, today);
    const owing = added.map(({ memberId: _, ...o }) => o);
    return {
      receipts: made.length,
      paidP: sumPaise(made.map((p) => p.amountP)) - markedPaidP,
      markedPaidP,
      askMembers: saved.priceOnlyMemberIds?.length ?? 0,
      duesP: sumPaise(owing.filter((o) => !o.booked).map((o) => o.amountP)),
      duesMembers: new Set(added.filter((o) => !o.booked).map((o) => o.memberId)).size,
      bookedP: sumPaise(owing.filter((o) => o.booked).map((o) => o.amountP)),
      owing,
      plans: after.plans
        .filter((p) => p.importId === PREVIEW_ID)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((p) => ({ name: p.name, unit: p.durationUnit, count: p.durationCount })),
    };
  } catch (e) {
    // The import itself says why when the owner taps Add; the line just leaves the money out.
    console.warn('[ForgeErr] import preview:', e);
    return null;
  }
}
