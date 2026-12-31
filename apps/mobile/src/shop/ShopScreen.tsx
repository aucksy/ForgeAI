/**
 * The Gym tab (Release A, docs/ux/MEMBER-APP-MAP.md §3.1–3.2, A1–A4). Always there, always "Gym".
 *  - No gym joined: one "Join your gym" screen (`JoinGymDoor`, R-1060 prototype e2): the remembered gym's card
 *    (if any), Verify with my phone number, the scan and the code box, what a gym in the app gives you, and
 *    "No gym? Everything else works without one." with "Recommend MettleUp to my gym". No locked rows.
 *  - A gym joined: the gym's home, most-used first: My membership, Check in (the phone's camera reads
 *    the poster), the gym's workout offer, My orders when there are any, and the gym's shop once it
 *    lists something (category chips, a 2-column grid, the bag top right). The bell (gym messages)
 *    stays top right. The last good product list is kept, so the tab opens at once and reads offline.
 *    Leaving the gym lives in Settings → Your gym only (A4).
 *  - R-225 (30 Oct 2026): the joined page has its own tabs: Shop (first and opened first when the gym's
 *    shop is on: My orders and the products), My gym (the rest above), Leaderboard.
 */
import { useFocusEffect, useIsFocused, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Share, Text, View, useWindowDimensions } from 'react-native';

import { HelpVideoRow } from '@/components/HelpVideoRow';
import { JoinGymCard } from '@/components/settings/JoinGymCard';
import { StaffDoorCard } from '@/shop/StaffDoorCard';
import { STAFF_DOOR_ON } from '@/shop/staffDoor';
import { GymAddedYouCard } from '@/shop/GymAddedYouCard';
import { runGymAddedCheck, useGymAddedYou } from '@/shop/gymAddedYouApi';
import { LinkRow } from '@/components/stats/parts';
import { Card, Chip, GhostButton, Icon, PrimaryButton, Screen, type IconName } from '@/components/ui';
import { useTypingRoom } from '@/components/ui/useTypingRoom';
import { GYM_DOOR } from '@/onboarding/connectGym';
import { doorParts, pendingGymPath, pendingGymWords, readPendingGym, type PendingGym } from '@/onboarding/pendingGym';
import { TextLink } from '@/onboarding/components/WelcomeParts';
import { InlineError } from '@/components/ui/InlineError';
import { CHIP_TOUCH_SLOP } from '@/components/ui/Chip';
import { PressScale } from '@/components/ui/PressScale';
import { BrandCorner } from '@/components/brand/BrandCorner';
import { dismissHint, hintDue, HINT_TEXT } from '@/lib/layoutHints';
import { shareOnce } from '@/lib/shareOnce';
import { useGymTheme } from '@/theme/gymTheme';
import { color, radius, space, type } from '@/theme/tokens';
import { hasFeature, isBranded } from '@forgeai/theme';

import { SHOP_CATEGORIES } from './catalog';
import { listAgeText } from './gym';
import { refreshGymNow, refreshOrders, refreshProducts } from './gymActions';
import { useGymShop } from './gymStore';
import { dietRowWords, type GymDietPlan } from './gymBody';
import { readGymDiets, syncGymDiets, syncGymMeasures } from '@/tracker/services/gymBodySync';
import { clearGymSectionRequest, useGymSectionRequest } from './gymSectionRequest';
import { useRenewRequest } from './renewRequest';
import { GYM_SECTION_LABELS, gymSectionShown, gymSections, gymShopOn, openingSection, requestOpens, type GymSection } from './gymTab';
import { GYM_TABS_HEIGHT, GymTabsRow, useStickyTabs } from './GymTabsRow';
import { GymHeaderMark } from './GymHeaderMark';
import { GymReadyGate, ReportReady } from './gymSectionReady';
import { GymHoursRow } from './GymHoursRow';
import { GymBusyCard } from './GymBusyCard';
import { GymTalkRow } from './GymTalkRow';
import { BringFriendCard } from './BringFriendCard';
import { MachineTipCard } from './MachineTipCard';
import * as recommendGym from './recommendGym';
import { ChallengeCard } from './ChallengeCard';
import { feedTab, useFeedNow } from './feed/feedNow';
import { feedVisited } from './feed/feedLive';
import { FeedTab } from './feed/FeedTab';
import { useFeedAsk, useFeedShown } from './feed/useFeedAsk';
import { readGymHours, syncGymHours } from './gymTimingsSync';
import type { GymHours } from '@forgeai/theme';
import { bagBadgeCount, cardPriceText, displayName, isOutOfStock } from './money';
import { MembershipCard } from './MembershipCard';
import { NotByLocation } from './NotByLocation';
import { OfferCard } from './OfferCard';
import { ProductPicture } from './ProductPicture';
import { BagButton, BellButton, DemoNote, MyOrdersRow, QuietLine } from './ShopParts';
import { unreadCount } from './inbox';
import { inboxFor, useGymInbox } from './inboxStore';
import { useGymHydrated } from './shopSource';
import { peekCodeBoxAsk } from './scanPoster';
import type { GymLink, Product, ShopCategory } from './types';
import { BubbleRoom } from '@/components/BubbleRoom';
import { usePageFill } from '@/components/ui/PageFill';

type Filter = 'all' | ShopCategory;

export function ShopScreen() {
  const hydrated = useGymHydrated();
  // F153: the tab that opens hangs on the kept feed.
  const feedShown = useFeedShown();
  const link = useGymShop((s) => s.link);
  if (!hydrated || (link && !feedShown)) return <Screen key="wait" title="Gym" />;
  if (link) return <GymShop key={`gym-${link.memberId}`} link={link} />;
  return <JoinGymDoor key="door" />;
}

/** C6-4: "Couldn't refresh — showing the last list. Prices and stock as of Mon 13 Oct, 7:10 pm." */
function withListAge(problem: string, age: string | null): string {
  return age ? `${problem} ${age}` : problem;
}

// ------------------------------------------------------------------ no gym: the one join screen

/** What a gym in the app gives a member: only what the app does today (R-1060: the prototype's three lines). */
const PERK_ICONS: readonly IconName[] = ['dumbbell', 'calendar', 'chat'];

function JoinGymDoor() {
  // Why this phone is in no gym, when the gym let it go (gymActions.ts → unlink(UNLINKED_TEXT)).
  const notice = useGymShop((s) => s.notice);
  // F239 (R-629): the Gym tab with no gym asks again whether a gym added this number (at most once an hour).
  useFocusEffect(
    useCallback(() => {
      void runGymAddedCheck('gymTab');
    }, []),
  );
  // R-1060 (D1): the gym she chose to "Verify later" for, read on every focus (cleared once she joins or signs out).
  const [remembered, setRemembered] = useState<PendingGym | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void readPendingGym(false).then((p) => {
        if (live) setRemembered(p);
      });
      return () => {
        live = false;
      };
    }, []),
  );
  // onboarding-signup-fixes D10 (F437): with a remembered gym, only its card and "Join a different gym" show; the
  // link opens the rest. "Gym added you" stays above it whenever a gym added this number (the one exception).
  const [otherOpen, setOtherOpen] = useState(false);
  const openOther = useCallback(() => setOtherOpen(true), []);
  // join-one-journey B1: "Type a gym code" on Find my gym opens the code box, also with a remembered gym (its card hides
  // the join card). The remembered gym is read a moment later, so the join card can be here first and take the ask: it
  // then calls openOther itself (onCodeBox).
  useFocusEffect(
    useCallback(() => {
      if (peekCodeBoxAsk()) openOther();
    }, [openOther]),
  );
  const addedYou = useGymAddedYou((s) => s.shown.length > 0);
  const parts = doorParts({ remembered: remembered != null, otherOpen, addedYou });
  return (
    <Screen title="Gym" right={<BrandCorner />}>
      <View style={{ gap: space.lg, paddingBottom: space.xl }}>
        {parts.notice && notice ? <DemoNote text={notice} /> : null}
        {/* F239 (R-629): "Iron Gym added you as a member." Join and Not now, above the remembered gym and the code box. */}
        {parts.addedYou ? <GymAddedYouCard /> : null}
        {/* R-1060 (D1): "Join <gym>" + "Verify with WhatsApp" for the remembered gym; D10: then "Join a different gym". */}
        {parts.pending && remembered ? <PendingGymCard gym={remembered} /> : null}
        {parts.otherLink && remembered ? (
          <TextLink label={pendingGymWords(remembered.gymName).otherGym} onPress={openOther} testID="gym-door-other-gym" />
        ) : null}
        {/* R-782 (owner, 2 Dec 2026: "One way in"): the join card is the only way in here. The R-721 "Connect your gym
            membership" card is gone; Find my gym still opens from the Plan page and the verify pop-up. */}
        {parts.joinCard ? <JoinGymCard scan onCodeBox={openOther} /> : null}
        {/* R-1334: how to join, in Hindi: under the way in. */}
        <HelpVideoRow kind="join" spot="door" />
        {parts.perks ? (
          <View style={{ gap: space.md }}>
            <Text accessibilityRole="header" style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
              {GYM_DOOR.perksTitle}
            </Text>
            {GYM_DOOR.perks.map((text, i) => (
              <View key={text} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
                <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: color.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={PERK_ICONS[i] ?? 'check'} size={16} color={color.accent} />
                </View>
                <Text style={{ flex: 1, fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary, paddingTop: 6 }}>{text}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {/* R-1060 (prototype e2, D24): the no-gym line, then "Recommend MettleUp to my gym" (share sheet). */}
        {parts.recommend ? (
          <View style={{ gap: space.sm }}>
            <Text style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkMuted }}>{GYM_DOOR.noGym}</Text>
            <RecommendGymButton />
          </View>
        ) : null}
        {/* R-458: the gym's owner or desk person opens their own gym with their admin sign-in. Hidden (R-493, owner
            14 Nov 2026): a phone-number sign-in will replace it. */}
        {STAFF_DOOR_ON ? <StaffDoorCard /> : null}
      </View>
      <BubbleRoom />
    </Screen>
  );
}

/** R-1060 (D1): the remembered gym's card. "Verify with WhatsApp" opens that gym's join screen (it verifies, then joins). */
function PendingGymCard({ gym }: { gym: PendingGym }) {
  const router = useRouter();
  const w = pendingGymWords(gym.gymName);
  return (
    <Card style={{ gap: space.md, backgroundColor: color.surface }}>
      <View style={{ gap: space.xs }}>
        <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
          {w.title}
        </Text>
        <Text style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary }}>{w.body}</Text>
      </View>
      <PrimaryButton label={w.button} onPress={() => router.push(pendingGymPath(gym) as never)} testID="gym-door-pending-verify" />
    </Card>
  );
}

/** R-263: a share of the gym-owner page (?from=member) to their gym. */
function RecommendGymButton() {
  const recommend = (): void => {
    shareOnce(() => Share.share({ message: recommendGym.recommendMessage() })).catch((e: unknown) => {
      console.warn('[gym] recommend share did not open', e);
    });
  };
  return <GhostButton label={recommendGym.RECOMMEND_BUTTON} icon="send" onPress={recommend} testID="gym-door-recommend" />;
}

// ------------------------------------------------------------------ joined: the gym's home and shop

function GymShop({ link }: { link: GymLink }) {
  const router = useRouter();
  const products = useGymShop((s) => s.products);
  const hasList = useGymShop((s) => s.productsAt != null);
  // R-77: the shop shows once the gym lists something (its owner turned it on in the admin app).
  // T66: the shop is Pro (always allowed while PLAN_GATE_ON is off).
  const noShop = useFeedNow((s) => s.noShop);
  const shopOn = gymShopOn(true, products.length) && hasFeature(link, 'shop') && !noShop;
  const plansOn = hasFeature(link, 'trainerPlans');
  const productsAt = useGymShop((s) => s.productsAt);
  const bag = useGymShop((s) => s.bag);
  const orderCount = useGymShop((s) => s.orders.length);
  const unread = useGymInbox((s) => unreadCount(inboxFor(s, link.memberId)));
  const [filter, setFilter] = useState<Filter>('all');
  // F153 (owner, 31 Dec 2026): Feed · Shop · My gym. The tab to open is decided once in each start of the app; then only a tap
  // or a link changes it.
  const [open, setOpen] = useState<GymSection>(() => {
    const s = useFeedNow.getState();
    return openingSection(feedTab(s.view), s.visited);
  });
  const feed = useFeedNow((s) => feedTab(s.view));
  const feedSeen = useFeedNow((s) => s.visited);
  const challenge = useFeedNow((s) => s.challenge);
  const section = gymSectionShown(open, shopOn, feed);
  const sections = gymSections(shopOn, feed);
  // Seen = the switch, the posts or why it is closed; not a wait or a fault.
  const feedKnown = useFeedNow((s) => s.view?.kind === 'on' || s.view?.kind === 'off' || s.view?.kind === 'closed');
  useEffect(() => {
    if (section === 'feed' && feedKnown && !feedSeen) feedVisited();
  }, [section, feedKnown, feedSeen]);
  // No Feed tab: Feed is asked here, so that the tab comes when the gym gets it.
  useFeedAsk(feed === 'none');
  // Its tab went while it was open: a tab that comes back later does not open by itself.
  useEffect(() => {
    if (feed === 'none' && open === 'feed') setOpen('gym');
  }, [feed, open]);
  // F671: the tabs stay under the title; another tab starts at its own top (GymTabsRow.tsx).
  const sticky = useStickyTabs();
  const [startAt, setStartAt] = useState({ x: 0, y: 0 });
  const openTab = (id: GymSection): void => {
    if (id !== section) setStartAt({ x: 0, y: sticky.start() });
    setOpen(id);
  };
  const pageRef = useRef<View>(null);
  // From the top of the screen, as the ground is drawn. measureInWindow leaves out the status bar on Android (seen 31 Dec 2026).
  const [groundY, setGroundY] = useState(0);
  // A reminder tap or a What's new button asked for one part (also when the tab is already open). It is answered one time,
  // while this tab is in front.
  const asked = useGymSectionRequest((s) => s.n);
  const inFront = useIsFocused();
  useEffect(() => {
    const want = useGymSectionRequest.getState().want;
    if (!want || !inFront) return;
    clearGymSectionRequest();
    const to = requestOpens(want, feedTab(useFeedNow.getState().view), hasFeature(link, 'challenge'));
    if (to === 'ranking') router.push('/shop/feed/ranking');
    else openTab(to);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new request moves the tab
  }, [asked, inFront]);
  // R-505: "Renew my plan" under a locked "Ask a trainer": back to the top, where "My membership" is.
  const scrollRef = useRef<ScrollView>(null);
  const typing = useTypingRoom(scrollRef, sections.length > 1 ? GYM_TABS_HEIGHT : 0);
  const pageFill = usePageFill(); // R-1410: this list runs to the bottom; the round Help button steps aside for it
  const renewAsked = useRenewRequest((s) => s.at);
  useEffect(() => {
    if (renewAsked != null) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [renewAsked]);
  const [loading, setLoading] = useState(false);
  const [pulling, setPulling] = useState(false);
  // R-163: each pull to refresh asks the busy card again at once.
  const [pulls, setPulls] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const running = useRef(false);
  // R-120: the trainer's diet plans (the row shows once one has come; the kept copy works offline).
  const [diets, setDiets] = useState<GymDietPlan[] | null>(null);
  // R-124: the gym's opening hours (the row shows once the gym has set them; kept for offline).
  const [hours, setHours] = useState<GymHours | null>(null);
  // D9: the hours and diet reads have answered (a sync done, even with nothing set), for the Gym part's one wait.
  const [hoursRead, setHoursRead] = useState(false);
  const [dietRead, setDietRead] = useState(false);
  useEffect(() => {
    let live = true;
    void readGymDiets(link).then((c) => {
      if (live) setDiets(c?.plans ?? null);
    });
    void readGymHours(link).then((c) => {
      if (live) setHours(c?.hours ?? null);
    });
    return () => {
      live = false;
    };
  }, [link]);
  // A1: once, for a member whose tab used to say "Shop" (lib/layoutHints.ts).
  const [shopHint, setShopHint] = useState(false);
  useEffect(() => {
    let live = true;
    void hintDue('shopInGym').then((due) => {
      if (live) setShopHint(due);
    });
    return () => {
      live = false;
    };
  }, []);

  const refresh = useCallback(async (byPull: boolean) => {
    if (running.current) return;
    running.current = true;
    if (byPull) {
      setPulling(true);
      setPulls((n) => n + 1);
    } else setLoading(true);
    // Gym branding: the gym's name and look as they are now ride along (quiet on failure).
    // Gym messages: refreshGymNow also refreshes the inbox (the bell's count).
    const [words, , diet, , , gymHours] = await Promise.all([
      refreshProducts(),
      refreshOrders(),
      // R-120: the trainer's diet plans and measurements come by themselves (at most every 10 minutes).
      syncGymDiets(link, { force: byPull }).finally(() => setDietRead(true)),
      refreshGymNow().catch((e: unknown) => console.warn('[gym] refreshing the gym failed', e)),
      syncGymMeasures(link, { force: byPull }),
      // R-124: the gym's opening hours (at most every 10 minutes; a pull asks at once).
      syncGymHours(link, { force: byPull }).finally(() => setHoursRead(true)),
    ]);
    if (diet.kind === 'fresh') setDiets(diet.copy.plans);
    if (gymHours) setHours(gymHours.hours);
    running.current = false;
    setProblem(words);
    setPulling(false);
    setLoading(false);
  }, [link]);

  useFocusEffect(
    useCallback(() => {
      void refresh(false);
    }, [refresh]),
  );

  // Gym branding: a branded gym's page is "Gym" under the gym's own logo and name (as the Workout
  // and Profile tabs); an unbranded gym keeps its name as the title. Read from the look the app is
  // painted in (it can wait for a safe moment), so the title and the header mark agree.
  const look = useGymTheme((s) => s.look);
  const branded = look?.gymId === link.gymId && isBranded(look.brand);
  // UAT A-03 (30 Oct 2026): "shop" was said three times on one screen (this line, the tab, a heading).
  const tagline = shopOn ? 'Pay at the desk' : 'Your gym';

  // Over each part: the gym (it moves away) and the tabs (they stay). The feed is a list of its own and takes both.
  const head = (
    <View onLayout={sticky.onHead} collapsable={false}>
      {/* R-517 (owner, 14 Nov 2026): the gym's logo and name, bigger; the logo opens full size. */}
      {branded ? (
        <View style={{ marginBottom: space.md }}>
          <GymHeaderMark tagline={tagline} />
        </View>
      ) : null}
      {!hasList && loading ? (
        <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.lg }}>
          <ActivityIndicator color={color.accent} />
          <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.body, color: color.inkSecondary }}>Loading…</Text>
        </View>
      ) : null}
      {!hasList && !loading && problem ? (
        <View style={{ gap: space.md, paddingVertical: space.lg }}>
          <InlineError message={problem} />
          <GhostButton label="Try again" onPress={() => void refresh(false)} testID="gym-tab-try-again" />
        </View>
      ) : null}
      {hasList && problem ? <QuietLine text={withListAge(problem, listAgeText(productsAt, Date.now()))} /> : null}
    </View>
  );
  // One part only: no row of parts.
  const tabs = sections.length > 1 ? <GymTabsRow tabs={sections.map((id) => ({ id, label: GYM_SECTION_LABELS[id], dot: id === 'feed' && !feedSeen }))} value={section} onChange={openTab} stuck={sticky.stuck} groundY={groundY} /> : null;

  return (
    <Screen
      title={branded ? 'Gym' : link.gymName}
      subtitle={branded ? undefined : tagline}
      scroll={false}
      noPad
      right={
        // R-264 (1 Nov 2026, owner): no MettleUp logo here. The bell and the bag own this corner, and the
        // logo squeezed in above them looked bad. Same row as before R-259; the logo stays on the no-gym screen.
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <BellButton count={unread} onPress={() => router.push('/shop/inbox')} />
          {shopOn ? <BagButton count={bagBadgeCount(bag, products)} onPress={() => router.push('/shop/bag')} /> : null}
        </View>
      }
    >
      <View ref={pageRef} style={{ flex: 1 }} collapsable={false} onLayout={() => pageRef.current?.measure?.((_x, _y, _w, _h, _pageX, pageY) => setGroundY(pageY))}>
      {section === 'feed' ? (
        <FeedTab frame={{ head, tabs, onScroll: sticky.onScroll, startAt }} pulling={pulling} onPull={() => void refresh(true)} />
      ) : (
      <ScrollView
        // Each tab is a page of its own, so it starts where `startAt` says.
        key={section}
        contentOffset={startAt}
        // The first child is always the head, the second the tabs.
        stickyHeaderIndices={tabs ? [1] : undefined}
        ref={scrollRef}
        // R-1156: the first tap on "Next" under the gym code box sends the code; it does not only close the keyboard.
        keyboardShouldPersistTaps="handled"
        // R-1156: iPhone: room for the keyboard, and the box with the cursor stays above it (ui/useTypingRoom.ts).
        {...typing}
        onScroll={(e) => {
          sticky.onScroll(e);
          typing.onScroll?.(e);
          pageFill.onScroll(e);
        }}
        scrollEventThrottle={pageFill.scrollEventThrottle}
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: space.screenX, paddingBottom: space.xxl }}
        refreshControl={
          <RefreshControl refreshing={pulling} onRefresh={() => void refresh(true)} colors={[color.accent]} tintColor={color.accent} progressBackgroundColor={color.surfaceRaised} />
        }
      >
        {head}
        {tabs}
        {tabs ? <View style={{ height: space.lg }} /> : null}
        {section === 'gym' ? (
          // D9 (F433): one "Loading your gym…" row until every part below has its first answer (or 4 seconds), then
          // all at once. Keyed by the gym: a new gym starts a new wait; a pull to refresh never hides them again.
          <GymReadyGate key={link.joinCode} gymCode={link.joinCode}>
            {/* A4: My membership lives here only (not in Settings any more). First: the most used. */}
            {/* R-966 (F359): each pull re-reads the plan too (and links a number the desk just added). */}
            <MembershipCard link={link} refreshKey={pulls} />
            {/* F153: the gym's challenge, which stood over the leaderboard. */}
            <ChallengeCard challenge={challenge} />
            {/* R-124: open or closed now, in India time (only once the gym has set its hours). */}
            <GymHoursRow hours={hours} />
            <ReportReady part="hours" ready={hours != null || hoursRead} />
            {/* R-163: how busy the gym is now and its quiet hours (hidden until 0039 is live and the gym has enough check-ins). */}
            <GymBusyCard link={link} hours={hours} refreshKey={pulls} />
            {/* F137: "Leg day is quieter on Tuesday" (hidden until 0049 is live, switched on, and its guesses proven). */}
            <MachineTipCard link={link} hours={hours} />
            {/* A3 + R-228: Check in from the app: MettleUp's own scanner reads the poster at the desk. R-1208: a gym with
                check-in by location has no such row; there the saved workout is the visit. */}
            <NotByLocation>
              <View style={{ marginTop: space.md }}>
                <LinkRow
                  title="Check in"
                  sub="Scan the gym's check-in QR at the desk to mark today's visit"
                  leading={
                    <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: color.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="camera" size={16} color={color.accent} />
                    </View>
                  }
                  onPress={() => router.push('/scan')}
                  testID="gym-check-in"
                />
              </View>
            </NotByLocation>
            {/* R-549 (owner, 14 Nov 2026): ONE "Message your gym" row: to the gym (0069) or a trainer (0053, R-505 paid plan only). */}
            <GymTalkRow link={link} refreshKey={pulls} />
            {/* R-120: the diet plan the trainer sent (only once one has come). Plans switched off: nothing to wait for. */}
            <ReportReady part="diet" ready={!plansOn || (diets != null && diets.length > 0) || dietRead} />
            {plansOn && diets && diets.length > 0 ? (
              <View style={{ marginTop: space.md }}>
                <LinkRow
                  title="Diet plan"
                  sub={dietRowWords(diets)}
                  leading={
                    <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: color.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="meal" size={16} color={color.accent} />
                    </View>
                  }
                  onPress={() => router.push('/shop/diet')}
                />
              </View>
            ) : null}
            {/* #49 step 2: the gym's workout offer (hidden when there is none, or the server has none yet). */}
            <OfferCard link={link} />
            {/* F147: invite a friend to the gym (hidden until the gym's server has 0056). */}
            <BringFriendCard link={link} refreshKey={pulls} />
            {/* Review: with the shop off there is no Shop part, so past orders show here. */}
            {!shopOn && orderCount > 0 ? <MyOrdersRow count={orderCount} onPress={() => router.push('/shop/orders')} /> : null}
          </GymReadyGate>
        ) : null}
        {section === 'shop' ? (
          <>
            {/* R-77: the home-screen icon is offered in a pop-up right after joining (GymIconOffer.tsx). */}
            {shopOn ? <MyOrdersRow count={orderCount} onPress={() => router.push('/shop/orders')} /> : null}
            {shopOn ? (
              <>
                {shopHint ? (
                  <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.sm }}>
                    <Text style={{ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 19, color: color.inkSecondary }}>{HINT_TEXT.shopInGym}</Text>
                    <Pressable
                      onPress={() => {
                        setShopHint(false);
                        dismissHint('shopInGym').catch((e: unknown) => console.warn('[gym] could not save the hint', e));
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Got it. Hide this note"
                      style={{ minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' }}
                      testID="shop-screen-got-it-hide-this-note"
                    >
                      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>Got it</Text>
                    </Pressable>
                  </Card>
                ) : null}
                <ProductGrid products={products} filter={filter} onFilter={setFilter} onOpen={(id) => router.push({ pathname: '/shop/[id]', params: { id } })} emptyText="Your gym has nothing in its shop yet." />
              </>
            ) : null}
          </>
        ) : null}
        <BubbleRoom />
      </ScrollView>
      )}
      </View>
    </Screen>
  );
}

// ------------------------------------------------------------------ shared: chips and grid

function ProductGrid({
  products,
  filter,
  onFilter,
  onOpen,
  emptyText,
}: {
  products: readonly Product[];
  filter: Filter;
  onFilter: (f: Filter) => void;
  onOpen: (id: string) => void;
  emptyText: string;
}) {
  const { width } = useWindowDimensions();
  const gap = space.md;
  const cardW = Math.floor((width - space.screenX * 2 - gap) / 2);
  // Only the categories this shop sells (the gym may not stock every kind).
  const chips = useMemo(() => SHOP_CATEGORIES.filter((c) => products.some((p) => p.category === c.id)), [products]);
  // A chip whose last product went away (hidden by the gym) must not leave an empty grid behind.
  const active: Filter = filter !== 'all' && chips.length > 1 && chips.some((c) => c.id === filter) ? filter : 'all';
  const shown = useMemo(() => (active === 'all' ? products : products.filter((p) => p.category === active)), [products, active]);
  const rows: Product[][] = [];
  for (let i = 0; i < shown.length; i += 2) rows.push(shown.slice(i, i + 2));

  return (
    <>
      {chips.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="radiogroup"
          style={{ marginTop: space.lg, marginHorizontal: -space.screenX }}
          contentContainerStyle={{ paddingHorizontal: space.screenX, gap: space.sm, paddingVertical: CHIP_TOUCH_SLOP }}
        >
          {[{ id: 'all' as const, label: 'All' }, ...chips].map((c) => (
            <Chip key={c.id} role="radio" label={c.label} selected={active === c.id} onPress={() => onFilter(c.id)} />
          ))}
        </ScrollView>
      ) : null}

      <View style={{ marginTop: chips.length > 1 ? space.md - CHIP_TOUCH_SLOP : space.lg, gap }}>
        {rows.map((row) => {
          // A row with a sold-out card keeps the stock line's room in both, so the prices line up.
          const stockLine = row.some(isOutOfStock);
          return (
            <View key={row.map((p) => p.id).join('|')} style={{ flexDirection: 'row', gap, alignItems: 'stretch' }}>
              {row.map((p) => (
                <ProductCard key={p.id} product={p} width={cardW} stockLine={stockLine} onPress={() => onOpen(p.id)} />
              ))}
            </View>
          );
        })}
        {shown.length === 0 ? (
          <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: color.inkMuted, textAlign: 'center', marginTop: space.xl }}>{emptyText}</Text>
        ) : null}
      </View>
    </>
  );
}

/**
 * One card of the grid. Both cards in a row are the row's height (the row stretches them; the
 * card's surface grows to fill — PressScale puts the style on its inner view, so it needs the
 * flexGrow), the name sits under the picture and the price is pinned to the card's foot, so two
 * cards side by side line up at any font size even when one name takes two lines.
 */
function ProductCard({ product, width, stockLine, onPress }: { product: Product; width: number; stockLine: boolean; onPress: () => void }) {
  const out = isOutOfStock(product);
  const price = cardPriceText(product);
  return (
    <PressScale
      onPress={onPress}
      scaleTo={0.97}
      accessibilityRole="button"
      accessibilityLabel={`${product.name}, ${price}${out ? ', out of stock' : ''}`}
      style={{
        flexGrow: 1,
        width,
        borderRadius: radius.lg,
        backgroundColor: color.surface,
        borderWidth: 1,
        borderColor: color.border,
        padding: space.sm,
      }}
    >
      <View style={{ opacity: out ? 0.55 : 1 }}>
        <ProductPicture kind={product.art.kind} tint={product.art.tint} size={width - space.sm * 2} imageUrl={product.imageUrl} />
      </View>
      <View style={{ flexGrow: 1, paddingHorizontal: space.xs, paddingTop: space.sm, paddingBottom: space.xs, gap: 4 }}>
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.ink }}>{displayName(product.name)}</Text>
        <View style={{ marginTop: 'auto', gap: 4 }}>
          <Text style={{ fontFamily: type.monoBold, fontSize: type.size.body, color: out ? color.inkMuted : color.ink }}>{price}</Text>
          {stockLine ? (
            // Kept (empty) on the in-stock card beside a sold-out one: same height, prices level.
            <Text
              accessibilityElementsHidden={!out}
              importantForAccessibility={out ? 'auto' : 'no-hide-descendants'}
              style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.inkMuted }}
            >
              {out ? 'Out of stock' : ' '}
            </Text>
          ) : null}
        </View>
      </View>
    </PressScale>
  );
}
