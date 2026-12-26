/**
 * F314: the family discount. The owner sets one number for all gym plans (Plans); the front desk gives it when it sells
 * a plan and picks the family member from the gym's own list. The panel never guesses who is family. PURE.
 */

import { t } from '../lang/lang';
import type { DateISO, Member, Membership, MemberView, Paise, Plan } from '../types';
import { matchesQuery } from './members';
import { formatINR, parseCount, parseRupeeInput } from './money';
import { gymPlansOnly, isPtPlan } from './pt';
import { discountPaise } from './selling';

/** The gym's one family discount: a whole percent, or whole rupees (in paise). */
export type FamilyDiscount = { percent: number } | { amountP: Paise };

/** The most in rupees, ₹10,00,000: the ready message's own limit (messageTemplates.ts), so it can always say the number. */
const MAX_AMOUNT_P: Paise = 10_00_000 * 100;

/** The most people the search shows. */
const MAX_HITS = 5;

function percentOk(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 100;
}

function amountOk(v: unknown): v is Paise {
  return typeof v === 'number' && Number.isInteger(v) && v % 100 === 0 && v >= 100 && v <= MAX_AMOUNT_P;
}

/** The setting on the gym's record, or null when it is off or cannot be used. PURE. */
export function familyDiscountOf(gym: { familyDiscount?: unknown } | null | undefined): FamilyDiscount | null {
  const d = gym?.familyDiscount;
  if (d === null || typeof d !== 'object') return null;
  const { percent, amountP } = d as { percent?: unknown; amountP?: unknown };
  if (percentOk(percent)) return { percent };
  if (percent === undefined && amountOk(amountP)) return { amountP };
  return null;
}

/** What the owner picked and typed on Plans, read for saving. 'off' is null. PURE. */
export function checkFamilyDiscount(
  unit: 'off' | '%' | '₹',
  text: string,
): { ok: true; value: FamilyDiscount | null } | { ok: false; message: string } {
  if (unit === 'off') return { ok: true, value: null };
  if (unit === '%') {
    const percent = parseCount(text, 1, 100);
    return percent === null ? { ok: false, message: t('Type a whole number from 1 to 100.') } : { ok: true, value: { percent } };
  }
  const amountP = parseRupeeInput(text);
  return amountOk(amountP) ? { ok: true, value: { amountP } } : { ok: false, message: t('Type whole rupees, from ₹1 to ₹10,00,000.') };
}

/** "10%" or "₹200". PURE. */
export function familyRateWords(d: FamilyDiscount): string {
  return 'percent' in d ? `${d.percent}%` : formatINR(d.amountP);
}

/** What goes in the discount box of a sale. PURE. */
export function familyBox(d: FamilyDiscount): { percent: boolean; text: string } {
  return 'percent' in d ? { percent: true, text: String(d.percent) } : { percent: false, text: String(d.amountP / 100) };
}

/** Does it fit this plan price? 'zero' = it rounds down to nothing; 'above' = it is more than the price. PURE. */
export function familyFit(d: FamilyDiscount, baseP: Paise): 'ok' | 'zero' | 'above' {
  const offP = 'percent' in d ? discountPaise(baseP, d.percent * 100, true) : d.amountP;
  if (offP <= 0) return 'zero';
  return offP > baseP ? 'above' : 'ok';
}

/** The gym plans for sale that cost less than a discount in rupees: the desk cannot use it for them. PURE. */
export function plansBelow(d: FamilyDiscount | null, plans: readonly Plan[]): Plan[] {
  if (d === null || 'percent' in d) return [];
  return plans.filter((p) => p.active && !isPtPlan(p) && p.priceP > 0 && p.priceP < d.amountP);
}

/** The first gym plan for sale that the discount fits, with its price before and after: the owner's example. PURE. */
export function familyExample(d: FamilyDiscount | null, plans: readonly Plan[]): { plan: string; fromP: Paise; toP: Paise } | null {
  if (d === null) return null;
  const p = plans.find((x) => x.active && !isPtPlan(x) && familyFit(d, x.priceP) === 'ok');
  if (!p) return null;
  const offP = 'percent' in d ? discountPaise(p.priceP, d.percent * 100, true) : d.amountP;
  return { plan: p.name, fromP: p.priceP, toP: p.priceP - offP };
}

/** The boxes of the ready message "Couple and family" that the setting fills in. PURE. */
export function familySlots(d: FamilyDiscount): Record<string, string> {
  const box = familyBox(d);
  return { discount: box.text, 'discount.unit': box.percent ? '%' : '₹' };
}

/** A member of the gym now: on the list, and not somebody who comes with a pass. */
function canBeFamily(v: MemberView): boolean {
  return !v.member.archived && v.state !== 'pass';
}

/** Who the desk can pick for what it typed: people with a running plan first, then by name, at most 5. PURE. */
export function familyCandidates(views: readonly MemberView[], buyerId: string | null, query: string): MemberView[] {
  if (query.trim().length < 2) return [];
  return views
    .filter((v) => canBeFamily(v) && v.member.id !== buyerId && matchesQuery(v.member, query))
    .sort(
      (a, b) =>
        Number(b.coversUntil !== null) - Number(a.coversUntil !== null) || a.member.fullName.localeCompare(b.member.fullName),
    )
    .slice(0, MAX_HITS);
}

export type FamilyStatus = { kind: 'till'; day: DateISO } | { kind: 'starts'; day: DateISO } | { kind: 'none' };

/** The small line under a person: plan till a day, plan starts on a day, or no plan now. PURE. */
export function familyStatus(view: MemberView): FamilyStatus {
  if (view.coversUntil !== null) return { kind: 'till', day: view.coversUntil };
  if (view.state === 'upcoming' && view.current) return { kind: 'starts', day: view.current.startsOn };
  return { kind: 'none' };
}

/**
 * Who the family discount is offered with again. Only each person's newest gym plan (not cancelled) counts, so a renewal
 * without the family discount ends the offer: first the person named on the buyer's, then the people whose own names the
 * buyer, the latest sale first. Only somebody with a plan that runs or is booked. PURE.
 */
export function familyAgain(
  memberId: Member['id'] | null,
  memberships: readonly Membership[],
  views: readonly MemberView[],
): MemberView | null {
  if (memberId === null) return null;
  const newest = new Map<string, Membership>();
  for (const m of gymPlansOnly(memberships)) {
    if (m.cancelled) continue;
    const seen = newest.get(m.memberId);
    if (!seen || m.createdAt >= seen.createdAt) newest.set(m.memberId, m);
  }
  const named = newest.get(memberId)?.familyWith;
  const namedBy = [...newest.values()]
    .filter((m) => m.familyWith === memberId)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((m) => m.memberId);
  for (const id of named ? [named, ...namedBy] : namedBy) {
    if (id === memberId) continue;
    const v = views.find((x) => x.member.id === id);
    if (v && canBeFamily(v) && familyStatus(v).kind !== 'none') return v;
  }
  return null;
}

/** In how many sold plans, not cancelled, this person was named as the family member. PURE. */
export function familyNamedCount(memberId: string, memberships: readonly Membership[]): number {
  return memberships.filter((m) => !m.cancelled && m.familyWith === memberId).length;
}
