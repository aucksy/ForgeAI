/** R-1287: `noticeForVisit` as hooks (the rules stand in workoutNotices.ts and firstView.ts). */
import { useEffect, useRef, useState } from 'react';

import { useHolds } from './useHeldValue';
import { noticeForVisit, type NoticeKind } from './workoutNotices';

/**
 * Does the top of the tab stand still? From this visit's first picture on; and with a workout in hand from the moment
 * its card "Resume workout" is on screen, which is before the rest of the page. False at the start of each visit, so a
 * notice that waited can come in with it.
 */
export function useVisitOpen(o: { visit: number; drawn: boolean; inHand: boolean }): boolean {
  const visit = useRef(o.visit);
  // The first focus (0 -> 1) is the visit that the open workout's card already belongs to.
  const began = visit.current !== o.visit && visit.current > 0;
  visit.current = o.visit;
  // One more draw right after the first one of a visit: what is known then is the visit's, a later change is late.
  const [, settle] = useState(o.visit);
  useEffect(() => settle(o.visit), [o.visit]);
  return !began && (o.drawn || o.inHand);
}

/** The one notice of this visit. `wants` = which notice cards have something to say now. */
export function useNoticeForVisit(o: { picked: NoticeKind | null; wants: Partial<Record<NoticeKind, boolean>>; open: boolean }): NoticeKind | null {
  const held = useRef<NoticeKind | null>(null);
  held.current = noticeForVisit({
    picked: o.picked,
    held: held.current,
    open: useHolds(o.open),
    heldStillWants: held.current != null && o.wants[held.current] === true,
  });
  return held.current;
}
