/**
 * One look of the Diet plan page at the gym (R-1136): the kept copy shows at once; with nothing kept the page says
 * "Loading…" until the gym answered or the ask ended, never "No diet plan yet" while it still asks. PURE but for `d`.
 */
import type { DietSync } from '@/tracker/services/gymBodySync';

import type { GymDietsCopy, GymProblem } from './gymBody';

export interface DietView {
  /** undefined = still asking with nothing kept ("Loading…"); null = there is no plan to show. */
  copy: GymDietsCopy | null | undefined;
  problem: GymProblem | null;
  /** The gym could not be asked, and nothing is kept: the page cannot say that there is no plan. */
  failed: boolean;
}

export const DIET_VIEW_START: DietView = { copy: undefined, problem: null, failed: false };

export async function dietRound(d: {
  read: () => Promise<GymDietsCopy | null>;
  ask: () => Promise<DietSync>;
  show: (next: (now: DietView) => DietView) => void;
}): Promise<void> {
  const kept = await d.read();
  if (kept) d.show((v) => (v.copy === undefined ? { ...v, copy: kept } : v));
  const r = await d.ask();
  if (r.kind === 'fresh') {
    d.show(() => ({ copy: r.copy, problem: null, failed: false }));
  } else if (r.kind === 'problem') {
    d.show((v) => ({ copy: v.copy ?? kept, problem: r.problem, failed: false }));
  } else {
    // Read again: another page may have kept a newer copy meanwhile.
    const copy = await d.read();
    d.show((v) => ({ copy, problem: v.problem, failed: copy === null && r.failed === true }));
  }
}
