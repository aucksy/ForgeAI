/**
 * R-1097 (owner, 19 Dec 2026): the add-member form's plan and price rules, for EVERY way in (Members > Add member,
 * the quick "New member" button, a person from "Joined in the app" or its bell card, an enquiry, a desk request from
 * the app, and a "Become a member" request).
 *  - A plan is picked for them ONLY when the member picked one themselves (a "Become a member" request with a plan
 *    the gym still sells). Every other way in opens the Plan step with no plan picked. Before this fix the form
 *    picked the gym's first plan, so the bill showed that plan's price and joining fee (e.g. 1,200 + 500 = 1,700)
 *    for a plan nobody chose.
 *  - The bill's money part (plan price, joining fee, total) shows from the Plan step on, never on the Number and
 *    Name steps, and its numbers only once a plan is picked.
 * PURE.
 */

/** The add-member form's steps (the same keys as ui/forms/MemberSteps.tsx StepKey). */
export type MemberFormStep = 'number' | 'name' | 'plan' | 'payment' | 'check';

/**
 * The plan the Plan step opens on. `initialPlanId`: the plan the member picked (a "Become a member" request).
 * `pickFirst`: Sell membership on a member's page keeps its old start (the first plan); the add-member form passes
 * false, so no plan is picked unless the member picked one. '' = none picked. PURE.
 */
export function initialPlanFor(
  initialPlanId: string | null | undefined,
  activePlans: readonly { id: string }[],
  pickFirst: boolean,
): string {
  if (initialPlanId && activePlans.some((p) => p.id === initialPlanId)) return initialPlanId;
  return pickFirst ? (activePlans[0]?.id ?? '') : '';
}

/**
 * What the bill's money box shows on this step: 'none' (the Number and Name steps: no money box at all), 'pick'
 * (no plan picked yet, or nothing is sold here: the box shows its note, no numbers) or 'numbers' (plan price,
 * joining fee and total of the plan really picked). PURE.
 */
export function billMoneyFor(step: MemberFormStep, o: { withSale: boolean; planPicked: boolean }): 'none' | 'pick' | 'numbers' {
  if (step === 'number' || step === 'name') return 'none';
  return o.withSale && o.planPicked ? 'numbers' : 'pick';
}
