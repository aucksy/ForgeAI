/**
 * R-780 (owner, 1 Dec 2026: the gym icon never appeared on his father's Realme phone). Android's "asked" only means
 * the app sent the request. Realme, Oppo, Vivo and Xiaomi phones block it silently while MettleUp's "Home screen
 * shortcuts" permission is off: no question shows. So after "asked" the app waits PIN_QUESTION_WAIT_MS. A real
 * question covers the app (it leaves the screen); none did and no icon is pinned = the phone blocked it. PURE.
 */

/** How long a slow phone may take to show Android's "Add to home screen" question. */
export const PIN_QUESTION_WAIT_MS = 2500;

/** shown: the member sees Android's question · pinned: added with no question · blocked: the phone stopped it. */
export type AfterAsk = 'shown' | 'pinned' | 'blocked';

/** What happened after "asked". appLeft = something covered the app within the wait. PURE. */
export function afterAsk(appLeft: boolean, pinned: boolean): AfterAsk {
  if (appLeft) return 'shown';
  return pinned ? 'pinned' : 'blocked';
}
