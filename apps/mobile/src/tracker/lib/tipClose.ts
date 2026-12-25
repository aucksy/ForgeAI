/**
 * R-1154 (F352): a tip on the exercise card can be closed. A tip counts as the same tip by its key, never by its
 * words (design.md X3). PURE.
 */
import type { ProgressionTarget } from '../engine/progression';
import type { Why } from './kgTarget';

type TipTarget = Partial<Pick<ProgressionTarget, 'easy' | 'rule' | 'version'>> | null | undefined;

/** What makes a tip "the same tip". No default on purpose: a new kind of reason with no key fails the type check. PURE. */
export function tipKey(w: Why, t: TipTarget): string {
  switch (w.kind) {
    case 'break':
      return `break:${w.weeks}`;
    case 'said':
      return t?.easy ? 'easy' : `said:${t?.rule ?? ''}:${t?.version?.id ?? 'none'}`;
    case 'stepBack':
    case 'heavier':
    case 'notAbove':
    case 'cannotReach':
    case 'counting':
    case 'again':
    case 'extra':
    case 'held':
    case 'catchUp':
    case 'liftUp':
      return w.kind;
  }
}

/** The reasons whose key the member closed, and the others, each in their order. PURE. */
export function splitTips(why: readonly Why[], closed: readonly string[], t: TipTarget): { open: Why[]; closed: Why[] } {
  const shut = (w: Why): boolean => closed.includes(tipKey(w, t));
  return { open: why.filter((w) => !shut(w)), closed: why.filter(shut) };
}
