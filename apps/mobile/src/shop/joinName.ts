/**
 * R-782 item 4 (owner, 2 Dec 2026: "asking their name and phone ... just too many"): the gym join screen does not ask
 * for the name again when the app already knows it (the gym's link or the member's profile). It shows
 * "Joining as <name>" with "Change"; "Change" opens the usual name box.
 */
export const JOIN_NAME = {
  joiningAs: (name: string): string => `Joining as ${name}`,
  change: 'Change',
  changeHint: 'Opens the name box, so you can change the name the gym sees.',
} as const;

/** Show "Joining as <name>" instead of the name box? PURE. */
export function showJoiningAs(i: { name: string; editing: boolean }): boolean {
  return !i.editing && i.name.trim().length > 0;
}
