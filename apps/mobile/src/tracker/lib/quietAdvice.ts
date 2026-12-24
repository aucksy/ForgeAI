/**
 * R-1143: one answer about a muscle counts on Up next (muscle tips) and on Charts (Balance check). The one
 * list of put-away groups is the muscle tips store; this file says what it means in each place. PURE.
 */
import type { Muscle } from '../catalog/muscles';
import { BALANCE_ORDER, musclesOfGroup, type BalanceGroup } from '../engine/muscleBalance';

/** The smallest tip group with this muscle: rear_delts -> rear_shoulders, lats -> back, quads -> quads. PURE. */
export function groupOfMuscle(m: Muscle): BalanceGroup | null {
  const small = BALANCE_ORDER.filter((g) => g !== 'legs' && g !== 'shoulders');
  return small.find((g) => musclesOfGroup(g).includes(m)) ?? (musclesOfGroup('shoulders').includes(m) ? 'shoulders' : null);
}

const LEG_PARTS: readonly BalanceGroup[] = ['quads', 'hamstrings', 'glutes'];
const SHOULDER_PARTS: readonly BalanceGroup[] = ['side_shoulders', 'rear_shoulders'];

/**
 * What the member put away, for each place. A group is also quiet when all its muscles are put away ("legs"
 * quiets quads, hamstrings and glutes), and a bigger group is quiet when one of its parts is. PURE.
 */
export function quietAdvice(put: ReadonlySet<BalanceGroup>): { groups: Set<BalanceGroup>; muscles: Set<Muscle> } {
  const muscles = new Set<Muscle>([...put].flatMap((g) => [...musclesOfGroup(g)]));
  const groups = new Set<BalanceGroup>(BALANCE_ORDER.filter((g) => put.has(g) || musclesOfGroup(g).every((m) => muscles.has(m))));
  if (LEG_PARTS.some((g) => put.has(g))) groups.add('legs');
  if (SHOULDER_PARTS.some((g) => put.has(g))) groups.add('shoulders');
  return { groups, muscles };
}
