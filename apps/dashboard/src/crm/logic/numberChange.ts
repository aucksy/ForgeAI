/**
 * R-1200 (D7): the MettleUp app knows a member of a gym by the verified mobile number. When the desk saves another
 * number, the plan and its alerts stop in the member's app until the member verifies the new number there. "Edit
 * member" says so before saving (ui/NumberStopsLine.tsx). PURE.
 */

/** Drawn with t(NUMBER_STOPS, { name }): the first word of the saved name. */
export const NUMBER_STOPS =
  '{name} uses the MettleUp app with the old number. After you save, their plan and its alerts stop in the app until they verify the new number there.';

/**
 * Each number is E.164 or null. `appPhone`: the number the member verified in the app (null: none, or not known);
 * `before`: the saved number; `after`: the whole valid number in the box (null: not whole yet).
 */
export function appNumberStops(p: { appPhone: string | null; before: string | null; after: string | null }): boolean {
  return p.appPhone !== null && p.appPhone === p.before && p.after !== null && p.after !== p.before;
}
