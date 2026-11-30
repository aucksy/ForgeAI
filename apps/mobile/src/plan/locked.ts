/**
 * F56 MettleUp Plus (R-461): what happens when a paid feature is tapped on the free part: one calm pop-up
 * (the feature's line, "your workouts, history and routines stay free", and "See MettleUp Plus"). Shared by
 * every locked place (charts, own exercises, calculators, suggested weights, the watch).
 * R-716: on iPhone the only lock is a gym plan that ended (no App Store purchase yet), so the pop-up is a notice
 * naming the gym plan with one Close button; it never leads to the Plus page.
 */
import type { PaidFeature } from '@forgeai/theme';

import { askConfirm } from '@/components/ui/confirmStore';
import { onIphone } from '@/lib/onIphone';

import { canUseNow, memberAccessNow } from './memberPlanStore';
import { CLOSE, lockedSheet, NOT_NOW, SEE_PLUS } from './planWords';

/** The gym whose plan ended, for the iPhone notice (null = no name, the words still read). */
function endedGymName(): string | null {
  const a = memberAccessNow();
  return !a.all && a.why === 'free' && a.gymEnded ? a.gymEnded.gymName : null;
}

/**
 * Explain why the feature is closed; on "See MettleUp Plus" call `openPlus` (Android only). `have` (own exercises
 * only, R-708): the member's real count for the heading.
 */
export async function explainLocked(feature: PaidFeature, openPlus: () => void, have?: number | null): Promise<void> {
  const iphone = onIphone();
  const s = lockedSheet(feature, iphone, iphone ? endedGymName() : null, have);
  if (!s.seePlus) {
    await askConfirm({ title: s.title, body: s.body, confirmLabel: CLOSE, notice: true });
    return;
  }
  const yes = await askConfirm({ title: s.title, body: s.body, confirmLabel: SEE_PLUS, cancelLabel: NOT_NOW });
  if (yes) openPlus();
}

/** True when the feature may be used now; else explains (never blocks on anything slow). */
export function allowOrExplain(feature: PaidFeature, openPlus: () => void): boolean {
  if (canUseNow(feature)) return true;
  void explainLocked(feature, openPlus);
  return false;
}
