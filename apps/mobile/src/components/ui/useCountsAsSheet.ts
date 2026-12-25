/**
 * R-1208: one line in every sheet and pop-up that draws a Modal of its own. While it shows, it counts as an open sheet;
 * when it hides, or is taken off the screen while it shows, the closing time is noted (sheetClock.ts).
 * A layout effect: React runs its closing before ConfirmHost (a normal effect) looks at the clock in the same update.
 */
import { useLayoutEffect } from 'react';

import { countSheet } from './sheetClock';

export function useCountsAsSheet(visible: boolean): void {
  useLayoutEffect(() => countSheet(visible), [visible]);
}
