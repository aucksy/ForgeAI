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
 * while a payment waits, A10).
 * R-899 (iPhone, only with IPHONE_PAYMENTS_LIVE on; PlusPageGate keeps the page shut otherwise): Apple's in-app
 * purchase, the owner-approved board's words (plusWordsFor('apple')). The buy section comes BEFORE the gym card;
 * the buttons show only once Apple gave all three prices ("Loading prices from Apple...", then after 10 seconds
 * "Apple's prices did not load" with "Try again"), never our own numbers, and for a signed-in member only after
 * the server answered (8 second limit). Above them the free-month line in the free month; under them the renewal
 * line, Terms of Use and Privacy policy, and "Restore purchases". Ask to Buy says it waits for approval.
 * R-870 (openspec/changes/plus-buying-safe, D4): the Buy buttons show only when the check says "nothing is owned". No
 * answer, a payment with no clear end and a purchase of another MettleUp account each have their own line and button.
 */
import { MEMBER_PAYMENTS_LIVE, PLUS_OPTIONS, plusBuyShown, type PlusOption } from '@forgeai/theme';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Text, useWindowDimensions, View } from 'react-native';

import { Card, GhostButton, PrimaryButton, Screen, askConfirm, type GhostButtonProps } from '@/components/ui';
import { goBack } from '@/lib/goBack';
import { onIphone } from '@/lib/onIphone';
import { tell } from '@/lib/tell';
import { PlusPageGate } from '@/plan/PlusPageGate';
import { LifeCard, lifeCardHeight } from '@/plan/life/LifeCard';
import { useLifeCard } from '@/plan/life/useLifeCard';
import { planCards } from '@/plan/memberPlan';
import { planTodayNow, useMemberAccess } from '@/plan/memberPlanStore';
import { accessLine, buyLabel, connectCardWords, freeMonthEndsLine, PLAN_PAGE, plusGymCard, plusPaidLines, plusWordsFor } from '@/plan/planWords';
import {
  buy,
  buyingLiveHere,
  checkOwned,
  helpCode,
  onOwnedAnswer,
  OWNED_LIMIT_MS,
  playPrices,
  restore,
  shownPrices,
  storeKind,
  waitsElsewhere,
  withTimeout,
  type OwnedCheck,
} from '@/plan/playBilling';
import { PRIVACY_URL, TERMS_URL } from '@/shop/joinTerms';
import { useGymShop } from '@/shop/gymStore';
import { color, radius, space, type } from '@/theme/tokens';
import { BubbleRoom } from '@/components/BubbleRoom';

/** Buying shows only once payments are live (R-721: today Plus comes only from a gym). Android. */
const BUYING = plusBuyShown(MEMBER_PAYMENTS_LIVE);
/** R-899: how long the iPhone waits for Apple's prices before saying they did not load. */
const APPLE_PRICES_LIMIT_MS = 10_000;

/** R-1425: the member card is as wide as the cards under it. On a big screen it stops here. */
const KEPT_CARD_MAX = 440;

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
        {/* "Active" stands beside the name, not at the right edge: the round chat button floats there and covered it. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Text
            accessibilityRole="header"
            accessibilityLabel={active ? `${title}, ${PLAN_PAGE.active}` : title}
            style={{ flexShrink: 1, fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}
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

/** R-870: why there is no Buy button, and the one thing the member can do now. */
function NoBuying({ testID, words, button, buttonID, onPress }: { testID: string; words: string; button: string; buttonID: string; onPress: () => void }) {
  return (
    <View style={{ gap: space.sm }}>
      <Text testID={testID} style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink, lineHeight: 22 }}>
        {words}
      </Text>
      <NamedGhost testID={buttonID} label={button} onPress={onPress} />
    </View>
  );
}

/** R-899: a text link (Terms of Use, Privacy policy) that opens the page in the browser. */
/** R-899: GhostButton (a frozen file) takes no test name, so the name sits on a wrapper the test taps. */
function NamedGhost({ testID, ...rest }: GhostButtonProps & { testID: string }) {
  return (
    <View testID={testID}>
      <GhostButton {...rest} />
    </View>
  );
}

function LinkText({ label, url, testID }: { label: string; url: string; testID: string }) {
  return (
    <Text
      testID={testID}
      accessibilityRole="link"
      onPress={() => {
        Linking.openURL(url).catch((e: unknown) => console.warn('[plan] link did not open', url, e));
      }}
      style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent, textDecorationLine: 'underline', paddingVertical: space.xs }}
    >
      {label}
    </Text>
  );
}

/** F217: opens only while MettleUp Plus is switched on (iPhone: only with IPHONE_PAYMENTS_LIVE on; plan/PlusPageGate.tsx). */
export default function PlusScreenRoute() {
  return (
    <PlusPageGate page="The Plan page" kind="plus">
      <PlusScreen />
    </PlusPageGate>
  );
}

function KeptCard() {
  const card = useLifeCard();
  const width = Math.min(useWindowDimensions().width - space.screenX * 2, KEPT_CARD_MAX);
  return (
    <View style={{ alignItems: 'center', minHeight: lifeCardHeight(width) }}>
      {card.ready ? <LifeCard width={width} name={card.name} day={card.day} words={card.words} /> : null}
    </View>
  );
}

function PlusScreen() {
  const router = useRouter();
  const access = useMemberAccess();
  const today = planTodayNow();
  const iphone = onIphone();
  // R-899: the words for this phone's store; Android keeps today's words exactly.
  const W = plusWordsFor(iphone ? 'apple' : 'play');
  const buying = iphone ? buyingLiveHere() : BUYING;
  const [prices, setPrices] = useState<Partial<Record<PlusOption, string>>>({});
  // R-899 (iPhone): Apple's prices 'loading' -> 'loaded' (all three) or 'failed' (none in 10 seconds).
  const [applePrices, setApplePrices] = useState<'loading' | 'loaded' | 'failed'>('loading');
  const [busy, setBusy] = useState<PlusOption | 'restore' | null>(null);
  const store = storeKind();
  // R-633: a real store only: 'asking' until the "already owned" check answers or its time runs out.
  // R-870: only 'none' sells. The made-up store of a test build owns nothing; 'unclear' = a payment with no clear end.
  const [check, setCheck] = useState<OwnedCheck | 'asking' | 'unclear'>(() =>
    store === 'standIn' ? 'none' : buying && (store === 'play' || store === 'apple') ? 'asking' : 'unknown',
  );
  // The gym this phone joined with a code, if any: its membership may not be linked to the number yet.
  const gymName = useGymShop((s) => s.link?.gymName ?? null);

  const loadPrices = useCallback((): (() => void) => {
    let live = true;
    if (iphone) {
      setApplePrices('loading');
      void withTimeout(playPrices(), APPLE_PRICES_LIMIT_MS, {}).then((p) => {
        if (!live) return;
        const shown = shownPrices('apple', p);
        if (!shown) console.warn('[plan] Apple prices did not load (none, or not all three)');
        setPrices(shown ?? {});
        setApplePrices(shown ? 'loaded' : 'failed');
      });
    } else {
      void playPrices().then((p) => {
        if (live) setPrices(p);
      });
    }
    return () => {
      live = false;
    };
  }, [iphone]);

  useEffect(() => {
    // R-721: nothing is sold yet, so the page never asks the store anything.
    if (!buying) return;
    let live = true;
    const stopPrices = loadPrices();
    // R-870: a check in the background (a repeat after "no answer") changes the page with no tap.
    const stopOwned = onOwnedAnswer((c) => {
      // "No answer" takes the buttons away too: somebody else can be signed in now.
      if (live) setCheck((was) => (c !== 'unknown' ? c : was === 'none' ? 'unknown' : was));
    });
    if (store === 'play' || store === 'apple') {
      const real = checkOwned();
      void withTimeout(real, OWNED_LIMIT_MS, 'unknown' as const).then((c) => {
        if (c === 'unknown') console.warn('[plan] the "already owned" check did not answer in time; no Buy buttons');
        if (live) setCheck((was) => (was === 'asking' ? c : was));
      });
      // A late answer still counts (a payment waiting hides the buttons again); "unknown" changes nothing.
      void real.then((c) => {
        if (live && c !== 'unknown') setCheck(c);
      });
    }
    return () => {
      live = false;
      stopPrices();
      stopOwned();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);

  const owned = access.why === 'bought';
  // R-1405: Plus for life needs no gym and nothing to buy, so its page has no card either.
  const plusForFree = access.why === 'gym' || access.why === 'staff' || access.why === 'gift';
  const active = planCards(access).active;
  const renew = plusGymCard(access);
  // The way to Plus: renew at the gym that ended, link the membership at the gym joined with a code, or connect one.
  const way: { title: string; body: string; button: string | null } | null = plusForFree
    ? null
    : !renew.findGym
      ? { title: renew.title, body: renew.body, button: null }
      : gymName
        ? { title: PLAN_PAGE.linkTitle(gymName), body: PLAN_PAGE.linkBody, button: PLAN_PAGE.linkButton }
        : connectCardWords(access);

  /** R-870: "Try again" under a line that says we could not check. */
  const onCheckAgain = async (): Promise<void> => {
    if (busy) return;
    setCheck('asking');
    const real = checkOwned(true);
    // A late answer still counts: the page hears every check (onOwnedAnswer).
    const c = await withTimeout(real, OWNED_LIMIT_MS, 'unknown' as const);
    setCheck((was) => (was === 'asking' ? c : was));
  };
  const onWriteToUs = (): void => {
    const code = helpCode();
    router.push(code ? `/settings/feedback?plus=${code}` : '/settings/feedback');
  };

  const onBuy = async (option: PlusOption): Promise<void> => {
    if (busy) return;
    setBusy(option);
    try {
      const r = await buy(option, () =>
        askConfirm({ title: buyLabel(option, prices[option] ?? null), body: W.testBuild, confirmLabel: W.testBuyButton, cancelLabel: 'Cancel' }),
      );
      if (r === 'pending' || r === 'other') setCheck(r);
      else if (r === 'checking') setCheck('unclear');
      // R-899 G5 feel review: Apple's answer is in, so the button stops spinning before the note shows (a spinner
      // behind "Nothing was charged" read as still paying). iPhone only: Android keeps its timing in R-899.
      if (iphone) setBusy(null);
      if (r === 'bought') await tell(W.thanks);
      else if (r === 'owned') await tell(W.owned);
      else if (r === 'checking') await tell(W.unclear);
      else if (r === 'other') await tell(W.otherAccount);
      // R-899: on iPhone a waiting purchase is Ask to Buy (a parent approves in Family Sharing).
      else if (r === 'pending') await tell(W.askToBuy ?? W.pending);
      else if (r === 'failed') await tell(W.failed);
      else if (r === 'unavailable') await tell(W.noStore);
      else if (r === 'notLive') await tell(W.notLive);
      else await tell(W.cancelled);
    } finally {
      setBusy(null);
    }
  };

  // R-870: the payment can wait on another phone; then it is not "waiting at" this phone's store.
  const waitingLine = (): string => (waitsElsewhere() ? W.waitingElsewhere : iphone && W.askToBuy ? W.askToBuy : W.waiting);

  const onRestore = async (): Promise<void> => {
    if (busy) return;
    setBusy('restore');
    try {
      const r = await restore();
      if (r !== 'unavailable') setCheck(r === 'found' ? 'owned' : r);
      else setCheck((was) => (was === 'none' ? 'unknown' : was)); // R-870: now nothing is known, so nothing is sold
      await tell(r === 'found' ? W.restoreFound : r === 'pending' ? waitingLine() : r === 'other' ? W.otherAccount : r === 'none' ? W.restoreNone : W.noStore);
    } finally {
      setBusy(null);
    }
  };

  const gymCard = way ? (
    <View testID="plus-gym-card">
      <Card style={{ gap: space.sm }}>
        <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
          {way.title}
        </Text>
        <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }}>{way.body}</Text>
        {/* R-899: a member who pays Apple is told how not to pay twice once a gym gives Plus (a line is added, nothing removed). */}
        {iphone && owned && W.cancelAppleLine ? (
          <Text testID="plus-cancel-apple" style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }}>
            {W.cancelAppleLine}
          </Text>
        ) : null}
        {way.button ? <NamedGhost testID="plus-find-gym" label={way.button} onPress={() => router.push('/find-gym')} /> : null}
      </Card>
    </View>
  ) : null;

  // Android: as before. iPhone: no button until Apple's prices are in (never our own number).
  const appleReady = !iphone || applePrices === 'loaded';
  const buySection =
    buying && !owned && !plusForFree ? (
      <View style={{ gap: space.sm }}>
        <Text style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>{W.buyTitle}</Text>
        {store === 'standIn' ? (
          <Text testID="plus-test-build" style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>
            {W.testBuild}
          </Text>
        ) : null}
        {check === 'asking' ? (
          <Text testID="plus-checking" style={{ fontFamily: type.body, fontSize: type.size.body, color: color.inkSecondary, lineHeight: 22 }}>
            {W.checking}
          </Text>
        ) : check === 'pending' ? (
          <Text testID="plus-waiting" style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink, lineHeight: 22 }}>
            {waitingLine()}
          </Text>
        ) : check === 'other' ? (
          <NoBuying testID="plus-other-account" words={W.otherAccount} button={W.writeToUs} buttonID="plus-write-to-us" onPress={onWriteToUs} />
        ) : check !== 'none' ? (
          <NoBuying
            testID={check === 'unclear' ? 'plus-unclear' : 'plus-not-checked'}
            words={check === 'unclear' ? W.unclear : W.notChecked}
            button={W.tryAgain}
            buttonID="plus-check-again"
            onPress={() => void onCheckAgain()}
          />
        ) : iphone && applePrices === 'loading' ? (
          <Text testID="plus-prices-loading" style={{ fontFamily: type.body, fontSize: type.size.body, color: color.inkSecondary, lineHeight: 22 }}>
            {W.pricesLoading}
          </Text>
        ) : iphone && applePrices === 'failed' ? (
          <View style={{ gap: space.sm }}>
            <Text testID="plus-prices-failed" style={{ fontFamily: type.body, fontSize: type.size.body, color: color.ink, lineHeight: 22 }}>
              {W.pricesFailed}
            </Text>
            <NamedGhost testID="plus-prices-retry" label={W.tryAgain} onPress={() => void loadPrices()} />
          </View>
        ) : appleReady ? (
          <>
            {/* R-899 (Apple 3.1.1): the free month's end, above the buy buttons. */}
            {iphone && access.why === 'trial' ? (
              <Text testID="plus-free-month-ends" style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink, lineHeight: 22 }}>
                {freeMonthEndsLine(access.lastDay)}
              </Text>
            ) : null}
            {PLUS_OPTIONS.map((o) => (
              <PrimaryButton
                key={o}
                label={iphone ? (buyLabel(o, prices[o] ?? null, 'apple') ?? '') : buyLabel(o, prices[o] ?? null)}
                loading={busy === o}
                disabled={busy != null && busy !== o}
                onPress={() => void onBuy(o)}
                testID="plus-buy"
              />
            ))}
            <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }}>{W.payNote}</Text>
          </>
        ) : null}
        {iphone && W.termsLink && W.privacyLink ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.lg }}>
            <LinkText label={W.termsLink} url={TERMS_URL} testID="plus-terms" />
            <LinkText label={W.privacyLink} url={PRIVACY_URL} testID="plus-privacy" />
          </View>
        ) : null}
        <NamedGhost testID="plus-restore" label={busy === 'restore' ? W.checking : W.restore} onPress={() => void onRestore()} />
      </View>
    ) : null;

  return (
    <Screen title={PLAN_PAGE.title} onBack={() => goBack(router, '/settings')}>
      <View style={{ gap: space.lg, paddingBottom: space.xxl }} testID="plus-screen">
        {/* R-1425: the member card of Plus for life stays here. */}
        {access.why === 'gift' ? <KeptCard /> : null}
        <Text testID="plus-status" style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink, lineHeight: 22 }}>
          {accessLine(access, today)}
        </Text>

        <PlanCard title={W.freeTitle} lines={W.free} on active={active === 'basic'} testID="plan-basic" />
        <PlanCard title={W.paidTitle} lines={plusPaidLines(iphone)} on={access.all} active={active === 'plus'} testID="plan-plus" />

        {/* R-899: on iPhone the buy section comes first, so the gym card does not stand in front of Apple's purchase. */}
        {iphone ? (
          <>
            {buySection}
            {gymCard}
          </>
        ) : (
          <>
            {gymCard}
            {buySection}
          </>
        )}
      </View>
      <BubbleRoom />
    </Screen>
  );
}
