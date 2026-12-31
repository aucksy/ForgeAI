/**
 * F153 Gym feed: the picture of a post is the body with the muscles of that workout lit. PURE.
 * The drawing's brightest step is a main muscle, a middle one a muscle that also worked.
 */
import { BODY_VIEWS, type BodyFigure } from '@/tracker/catalog/bodyMapPaths';
import type { Muscle } from '@/tracker/catalog/muscles';
import { regionLevel, type MapLevel } from '@/tracker/engine/bodyMap';

import type { FeedMuscles } from './feedTypes';

export function litLevels(muscles: FeedMuscles): Map<Muscle, MapLevel> {
  return new Map([...muscles].map(([m, v]): [Muscle, MapLevel] => [m, v === 2 ? 4 : 2]));
}

/** The side of the body that shows more of the trained muscles; the front when both are equal. */
export function postSide(levels: ReadonlyMap<Muscle, MapLevel>, figure: BodyFigure): 'front' | 'back' {
  const lit = (side: 'front' | 'back'): number => {
    const regions = new Set(BODY_VIEWS[figure][side].parts.map((p) => p.region));
    let n = 0;
    for (const r of regions) if (r !== 'body') n += regionLevel(r, levels);
    return n;
  };
  return lit('back') > lit('front') ? 'back' : 'front';
}
