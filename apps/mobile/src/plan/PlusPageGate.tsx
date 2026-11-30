/**
 * F217 (0.78.0 review, R-560): the MettleUp Plus page and the "Find my gym" page open only while MettleUp Plus is
 * switched on. A link (mettleup://plus or mettleup://find-gym, from another app, a web page or a QR code) could
 * open them in a store build where Plus is off: the page then leaves at once, back to where the member was, or to
 * the Workout tab when the link opened the app on this page. Nothing is drawn meanwhile, so no price, Buy button
 * or "every feature free" line ever shows. QA builds with the 'memberPlan' stand-in keep both pages open
 * (plusPagesOpen). Shared code: Android and iPhone alike.
 * R-715 (30 Nov 2026): on iPhone, Find my gym never opens and the Plus page opens only for Plus a gym or a staff
 * role gives (plusPageOpen): there is no App Store purchase yet.
 */
import { Redirect, useRouter } from 'expo-router';
import { useEffect, type ReactNode } from 'react';

import { onIphone } from '@/lib/onIphone';

import { plusPageOpen } from './memberPlan';
import { isQaPlanBuild, useMemberAccess, useMemberPlan } from './memberPlanStore';

export function PlusPageGate({ page, kind, children }: { page: string; kind: 'plus' | 'find-gym'; children: ReactNode }) {
  const router = useRouter();
  const { why } = useMemberAccess();
  const iphone = onIphone();
  // R-715 review: on iPhone the answer depends on the saved plan (a gym's or staff Plus), so a link that opens the
  // app straight onto this page waits for it to load instead of leaving with the empty plan. Android never waits.
  const waiting = iphone && !useMemberPlan.persist.hasHydrated();
  const open = plusPageOpen({ page: kind, qaBuild: isQaPlanBuild(), iphone, why });
  const behind = !open && router.canGoBack();
  useEffect(() => {
    if (open || waiting) return;
    console.warn(`[plan] ${page} was opened while MettleUp Plus is off here; leaving it`);
    if (behind) router.back();
  }, [open, waiting, behind, page, router]);
  if (open) return <>{children}</>;
  if (waiting) return null;
  // Opened alone (the link started the app here): nothing to go back to, so the Workout tab.
  return behind ? null : <Redirect href="/workout" />;
}
