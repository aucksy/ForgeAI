/**
 * F217 (0.78.0 review, R-560): the MettleUp Plus page and the "Find my gym" page open only while MettleUp Plus is
 * switched on. A link (mettleup://plus or mettleup://find-gym, from another app, a web page or a QR code) could
 * open them in a store build where Plus is off: the page then leaves at once, back to where the member was, or to
 * the Workout tab when the link opened the app on this page. Nothing is drawn meanwhile, so no price, Buy button
 * or "every feature free" line ever shows. QA builds with the 'memberPlan' stand-in keep both pages open
 * (plusPagesOpen). Shared code: Android and iPhone alike.
 * R-715 (30 Nov 2026): on iPhone, Find my gym never opens.
 * R-721 (owner, 30 Nov 2026): the Plus page is now the Plan page (Settings, "Plan": Basic and MettleUp Plus). On
 * iPhone every feature is open and no Plus words show, so neither page ever opens there (plusPageOpen), whatever
 * the saved plan says: nothing to wait for.
 * R-899: iPhone opens both pages only with IPHONE_PAYMENTS_LIVE on (plusPageOpen reads planOnThisPhone, the one
 * family check), and then exactly as Android.
 */
import { Redirect, useRouter } from 'expo-router';
import { useEffect, type ReactNode } from 'react';

import { onIphone } from '@/lib/onIphone';

import { iphonePaymentsLiveHere, plusPageOpen } from './memberPlan';
import { isQaPlanBuild, useMemberAccess } from './memberPlanStore';

export function PlusPageGate({ page, kind, children }: { page: string; kind: 'plus' | 'find-gym'; children: ReactNode }) {
  const router = useRouter();
  const { why } = useMemberAccess();
  const open = plusPageOpen({ page: kind, qaBuild: isQaPlanBuild(), iphone: onIphone(), why, iphonePaymentsLive: iphonePaymentsLiveHere() });
  const behind = !open && router.canGoBack();
  useEffect(() => {
    if (open) return;
    console.warn(`[plan] ${page} was opened while MettleUp Plus is off here; leaving it`);
    if (behind) router.back();
  }, [open, behind, page, router]);
  if (open) return <>{children}</>;
  // Opened alone (the link started the app here): nothing to go back to, so the Workout tab.
  return behind ? null : <Redirect href="/workout" />;
}
