/**
 * R-721 (owner, 30 Nov 2026): the Plan page, Settings -> "Plan" ("in the settings we have a dedicated plan option
 * basic and plus ... which one is active"). Was the MettleUp Plus page (F56, R-461); also opened from every locked
 * pop-up, the free-month pop-ups and the PLUS pill on the Workout tab. It says where the member stands, then the
 * two plans, Basic and MettleUp Plus, with "Active" on the one they have (planCards: the free month is Plus), then
 * the way to Plus: "Connect your gym membership" (Find my gym), "Link your membership at <gym>" for a member who
 * joined with a code, or "Renew at <gym>" after a gym plan ended.
 * Plus comes only from a gym: no price, Buy button or "I already paid" shows while payments are not live
 * (plusBuyShown(MEMBER_PAYMENTS_LIVE)), in every build. The buying code below stays for the day they are:
 * Google Play, R-633 (Buy only once the "already owned" check answered or after its 8 second limit, A5; never
 * while a payment waits, A10). Android only: on iPhone the page never opens (PlusPageGate).
 */
import { MEMBER_PAYMENTS_LIVE, PLUS_OPTIONS, plusBuyShown, type PlusOption } from '@forgeai/theme';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { Card, GhostButton, PrimaryButton, Screen, askConfirm } from '@/components/ui';
import { goBack } from '@/lib/goBack';
import { onIphone } from '@/lib/onIphone';
import { tell } from '@/lib/tell';
import { PlusPageGate } from '@/plan/PlusPageGate';
import { planCards } from '@/plan/memberPlan';
import { planTodayNow, useMemberAccess } from '@/plan/memberPlanStore';
import { accessLine, buyLabel, connectCardWords, PLAN_PAGE, plusGymCard, plusPaidLines, PLUS_WORDS } from '@/plan/planWords';
import { buy, checkOwned, OWNED_LIMIT_MS, playPrices, restore, storeKind, withTimeout, type OwnedCheck } from '@/plan/playBilling';
import { useGymShop } from '@/shop/gymStore';
import { color, radius, space, type } from '@/theme/tokens';
import { BubbleRoom } from '@/components/BubbleRoom';

/** Buying shows only once payments are live (R-721: today Plus comes only from a gym). */
const BUYING = plusBuyShown(MEMBER_PAYMENTS_LIVE);

function Line({ text, on }: { text: string; on: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: on ? color.goodText : color.accent, width: 18 }}>{on ? '✓' : '+'}</Text>
      <Text style={{ flex: 1, fontFamily: type.body, fontSize: type.size.body, color: color.ink, lineHeight: 22 }}>{text}</Text>
    </View>
  );
}

/** One plan: its name, "Active" when it is the member's, and what it has. */
function PlanCard({ title, lines, on, active, testID }: { title: string; lines: readonly string[]; on: boolean; active: boolean; testID: string }) {
  return (
    // Card (frozen ui kit) takes no testID, so a plain View carries it.
    <View testID={testID}>
      <Card style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
          <Text
            accessibilityRole="header"
            accessibilityLabel={active ? `${title}, ${PLAN_PAGE.active}` : title}
            style={{ flex: 1, fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}
          >
            {title}
          </Text>
          {active ? (
            <View
              testID={`${testID}-active`}
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
              style={{ paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: color.accentSoft, borderWidth: 1, borderColor: color.accent }}
            >
              <Text style={{ fontFamily: type.bodyBold, fontSize: type.size.caption, color: color.accent }}>{PLAN_PAGE.active}</Text>
            </View>
          ) : null}
        </View>
        {lines.map((t) => (
          <Line key={t} text={t} on={on} />
        ))}
      </Card>
    </View>
  );
}

/** F217: opens only while MettleUp Plus is switched on, and never on iPhone (plan/PlusPageGate.tsx). */
export default function PlusScreenRoute() {
  return (
    <PlusPageGate page="The Plan page" kind="plus">
      <PlusScreen />
    </PlusPageGate>
  );
}

function PlusScreen() {
  const router = useRouter();
  const access = useMemberAccess();
  const today = planTodayNow();
  const [prices, setPrices] = useState<Partial<Record<PlusOption, string>>>({});
  const [busy, setBusy] = useState<PlusOption | 'restore' | null>(null);
  const store = storeKind();
  // R-633: Google Play only: 'asking' until the "already owned" check answers or its time runs out.
  const [check, setCheck] = useState<OwnedCheck | 'asking'>(() => (BUYING && store === 'play' ? 'asking' : 'unknown'));
  // The gym this phone joined with a code, if any: its membership may not be linked to the number yet.
  const gymName = useGymShop((s) => s.link?.gymName ?? null);

  useEffect(() => {
    // R-721: nothing is sold yet, so the page never asks Google Play anything.
    if (!BUYING) return;
    let live = true;
    void playPrices().then((p) => {
      if (live) setPrices(p);
    });
    if (store === 'play') {
      const real = checkOwned();
      void withTimeout(real, OWNED_LIMIT_MS, 'unknown' as const).then((c) => {
        if (c === 'unknown') console.warn('[plan] the "already owned" check did not answer in time; showing the Buy buttons');
        if (live) setCheck((was) => (was === 'asking' ? c : was));
      });
      // A late answer still counts (a payment waiting hides the buttons again); "unknown" changes nothing.
      void real.then((c) => {
        if (live && c !== 'unknown') setCheck(c);
      });
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);

  const owned = access.why === 'bought';
  const gymOrStaff = access.why === 'gym' || access.why === 'staff';
  const active = planCards(access).active;
  const renew = plusGymCard(access);
  // The way to Plus: renew at the gym that ended, link the membership at the gym joined with a code, or connect one.
  const way: { title: string; body: string; button: string | null } | null = gymOrStaff
    ? null
    : !renew.findGym
      ? { title: renew.title, body: renew.body, button: null }
      : gymName
        ? { title: PLAN_PAGE.linkTitle(gymName), body: PLAN_PAGE.linkBody, button: PLAN_PAGE.linkButton }
        : connectCardWords(access);

  const onBuy = async (option: PlusOption): Promise<void> => {
    if (busy) return;
    setBusy(option);
    try {
      const r = await buy(option, () =>
        askConfirm({ title: buyLabel(option, prices[option] ?? null), body: PLUS_WORDS.testBuild, confirmLabel: PLUS_WORDS.testBuyButton, cancelLabel: 'Cancel' }),
      );
      if (r === 'pending') setCheck('pending');
      if (r === 'bought') await tell(PLUS_WORDS.thanks);
      else if (r === 'owned') await tell(PLUS_WORDS.owned);
      else if (r === 'checking') await tell(PLUS_WORDS.unclear);
      else if (r === 'pending') await tell(PLUS_WORDS.pending);
      else if (r === 'failed') await tell(PLUS_WORDS.failed);
      else if (r === 'unavailable') await tell(PLUS_WORDS.noStore);
      else if (r === 'notLive') await tell(PLUS_WORDS.notLive);
      else await tell(PLUS_WORDS.cancelled);
    } finally {
      setBusy(null);
    }
  };

  const onRestore = async (): Promise<void> => {
    if (busy) return;
    setBusy('restore');
    try {
      const r = await restore();
      if (r !== 'unavailable') setCheck(r === 'found' ? 'owned' : 'none');
      await tell(r === 'found' ? PLUS_WORDS.restoreFound : r === 'none' ? PLUS_WORDS.restoreNone : PLUS_WORDS.noStore);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen title={PLAN_PAGE.title} onBack={() => goBack(router, '/settings')}>
      <View style={{ gap: space.lg, paddingBottom: space.xxl }} testID="plus-screen">
        <Text testID="plus-status" style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink, lineHeight: 22 }}>
          {accessLine(access, today)}
        </Text>

        <PlanCard title={PLUS_WORDS.freeTitle} lines={PLUS_WORDS.free} on active={active === 'basic'} testID="plan-basic" />
        <PlanCard title={PLUS_WORDS.paidTitle} lines={plusPaidLines(onIphone())} on={access.all} active={active === 'plus'} testID="plan-plus" />

        {way ? (
          <View testID="plus-gym-card">
            <Card style={{ gap: space.sm }}>
              <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
                {way.title}
              </Text>
              <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }}>{way.body}</Text>
              {way.button ? <GhostButton label={way.button} onPress={() => router.push('/find-gym')} /> : null}
            </Card>
          </View>
        ) : null}

        {BUYING && !owned && !gymOrStaff ? (
          <View style={{ gap: space.sm }}>
            <Text style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>{PLUS_WORDS.buyTitle}</Text>
            {store === 'standIn' ? (
              <Text testID="plus-test-build" style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>
                {PLUS_WORDS.testBuild}
              </Text>
            ) : null}
            {check === 'asking' ? (
              <Text testID="plus-checking" style={{ fontFamily: type.body, fontSize: type.size.body, color: color.inkSecondary, lineHeight: 22 }}>
                {PLUS_WORDS.checking}
              </Text>
            ) : check === 'pending' ? (
              <Text testID="plus-waiting" style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink, lineHeight: 22 }}>
                {PLUS_WORDS.waiting}
              </Text>
            ) : (
              <>
                {PLUS_OPTIONS.map((o) => (
                  <PrimaryButton key={o} label={buyLabel(o, prices[o] ?? null)} loading={busy === o} disabled={busy != null && busy !== o} onPress={() => void onBuy(o)} testID="plus-buy" />
                ))}
                <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }}>{PLUS_WORDS.payNote}</Text>
              </>
            )}
            <GhostButton label={PLUS_WORDS.restore} onPress={() => void onRestore()} />
          </View>
        ) : null}
      </View>
      <BubbleRoom />
    </Screen>
  );
}
