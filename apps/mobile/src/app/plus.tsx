/**
 * F56 MettleUp Plus (R-461): the one screen about the free and paid parts. Opened from every locked pop-up,
 * the free-month pop-ups and Settings -> "MettleUp Plus". It says where the member stands (free month, gym,
 * staff, bought, free), what stays free, what is paid, the three prices, and "Find my gym" (members of a
 * MettleUp gym get everything free).
 * Buying: Google Play, TEST MODE until the owner's "payments live" (playBilling.ts); a QA build uses a stand-in
 * store that says no money is taken. Shared code: Android and iPhone (iPhone has no store yet: "not available").
 * R-633: with Google Play, the Buy buttons show only once the "already owned" check has answered (or after its
 * 8 second limit, A5), and never while a payment is still waiting (A10), so nobody pays twice.
 */
import { PLUS_OPTIONS, type PlusOption } from '@forgeai/theme';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { Card, GhostButton, PrimaryButton, Screen, askConfirm } from '@/components/ui';
import { goBack } from '@/lib/goBack';
import { onIphone } from '@/lib/onIphone';
import { tell } from '@/lib/tell';
import { PlusPageGate } from '@/plan/PlusPageGate';
import { planTodayNow, useMemberAccess } from '@/plan/memberPlanStore';
import { accessLine, buyLabel, plusGymCard, plusPaidLines, PLUS_WORDS } from '@/plan/planWords';
import { buy, checkOwned, OWNED_LIMIT_MS, playPrices, restore, storeKind, withTimeout, type OwnedCheck } from '@/plan/playBilling';
import { useGymShop } from '@/shop/gymStore';
import { color, space, type } from '@/theme/tokens';

function Line({ text, on }: { text: string; on: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: on ? color.goodText : color.accent, width: 18 }}>{on ? '✓' : '+'}</Text>
      <Text style={{ flex: 1, fontFamily: type.body, fontSize: type.size.body, color: color.ink, lineHeight: 22 }}>{text}</Text>
    </View>
  );
}

/** F217: opens only while MettleUp Plus is switched on (QA builds: always), see plan/PlusPageGate.tsx. */
export default function PlusScreenRoute() {
  return (
    <PlusPageGate page="The MettleUp Plus page" kind="plus">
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
  const [check, setCheck] = useState<OwnedCheck | 'asking'>(() => (store === 'play' ? 'asking' : 'unknown'));
  // No gym yet: "Find my gym" looks the member up by number; with a gym, it opens the Gym tab.
  const linked = useGymShop((s) => s.link != null);

  useEffect(() => {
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
  const gymCard = plusGymCard(access);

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
    <Screen title={PLUS_WORDS.title} onBack={() => goBack(router, '/settings')}>
      <View style={{ gap: space.lg, paddingBottom: space.xxl }} testID="plus-screen">
        <Text testID="plus-status" style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink, lineHeight: 22 }}>
          {accessLine(access, today)}
        </Text>

        <Card style={{ gap: space.sm }}>
          <Text style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>{PLUS_WORDS.freeTitle}</Text>
          {PLUS_WORDS.free.map((t) => (
            <Line key={t} text={t} on />
          ))}
        </Card>

        <Card style={{ gap: space.sm }}>
          <Text style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>{PLUS_WORDS.paidTitle}</Text>
          {plusPaidLines(onIphone()).map((t) => (
            <Line key={t} text={t} on={access.all} />
          ))}
        </Card>

        {!gymOrStaff ? (
          // Card (frozen ui kit) takes no testID, so a plain View carries it.
          <View testID="plus-gym-card">
            <Card style={{ gap: space.sm }}>
              <Text style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>{gymCard.title}</Text>
              <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }}>{gymCard.body}</Text>
              {gymCard.findGym ? <GhostButton label={PLUS_WORDS.gymButton} onPress={() => router.push(linked ? '/shop' : '/find-gym')} /> : null}
            </Card>
          </View>
        ) : null}

        {!owned && !gymOrStaff ? (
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
                  <PrimaryButton key={o} label={buyLabel(o, prices[o] ?? null)} loading={busy === o} disabled={busy != null && busy !== o} onPress={() => void onBuy(o)} />
                ))}
                <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }}>{PLUS_WORDS.payNote}</Text>
              </>
            )}
            <GhostButton label={PLUS_WORDS.restore} onPress={() => void onRestore()} />
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
