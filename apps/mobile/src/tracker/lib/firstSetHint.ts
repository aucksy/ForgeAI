/**
 * F438 (part A, design D9): the one-time hint on the first set of a member's very first workout,
 * "Do your set, then tap this box.". PURE.
 */
export function showsFirstSetHint(i: { finishedTotal: number | null; correcting: boolean; anyTicked: boolean }): boolean {
  return i.finishedTotal === 0 && !i.correcting && !i.anyTicked;
}
