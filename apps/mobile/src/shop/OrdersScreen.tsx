/**
 * My orders, newest first, each with its items, total, status and when it was placed.
 *  - Joined (S2): the gym's own record (member_orders), fetched when the page opens, on pull, and
 *    every 10 s while it is open — so Ready ("Collect it at the desk") arrives while the member
 *    looks. The pill says the state; the sentence under it only adds what the pill does not. Cancel only while Ordered (the server's rule); after that it is the desk's call.
 *  - No gym joined: Workout (GymOnly, R-77; the sample shop and its pretend orders are gone).
 */
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, RefreshControl, ScrollView, Text, View } from 'react-native';

import { EmptyState, GhostButton, Screen, askConfirm } from '@/components/ui';
import { Badge } from '@/components/LookBadge';
import { InlineError } from '@/components/ui/InlineError';
import { useAnnounce } from '@/components/ui/useAnnounce';
import { color, radius, space, type } from '@/theme/tokens';

import { canCancelOrder, gymStatusText, orderPayLine, orderPayState, orderPill, orderPillSpoken, showOrderPay, visibleFlash } from './gym';
import { cancelGymOrder, refreshOrders } from './gymActions';
import { cancelOrderTap } from './orderTap';
import { GymOnly } from './GymOnly';
import { requestGymSection } from './gymSectionRequest';
import { useGymShop } from './gymStore';
import { displayName, itemsText, orderTimeText, rupees } from './money';
import { QuietLine, browseShop, leaveToShop, useShopPartOn } from './ShopParts';
import { useGymHydrated } from './shopSource';
import { apiPayCheck, apiPayMine } from './memberPayApi';
import { PAY_UNKNOWN, mergePayAnswer, shopRequestsFor, withPayRequest, type MemberPayRequest, type PayKnown } from './memberPay';
import { OrderPay } from './PayPanel';
import type { GymOrder, Order, OrderLine } from './types';
import { BubbleRoom } from '@/components/BubbleRoom';

const STATUS_TONE: Record<Order['status'], 'accent' | 'good' | 'neutral'> = {
  ordered: 'accent',
  ready: 'good',
  collected: 'neutral',
  cancelled: 'neutral',
};

/** How often an open My orders asks the gym for news (ms). */
const POLL_MS = 10000;

/** R-669: how often an open My orders asks the payment server again while an order is still Ordered or Ready (ms). */
const PAY_POLL_MS = 30000;

/** R-77: only with a gym joined (GymOnly): no gym, no orders page (the sample shop is gone). */
export function OrdersScreen() {
  return (
    <GymOnly>
      <GymOrders />
    </GymOnly>
  );
}

// ------------------------------------------------------------------ the gym's own orders

function GymOrders() {
  const router = useRouter();
  const navigation = useNavigation();
  const orders = useGymShop((s) => s.orders);
  // R-1159: My orders belongs to "Shop", so the Gym tab shows that part next. GymOnly draws this page before the saved
  // gym is read (an alert from a closed app), so it waits for the read, and asks one time for each visit.
  const hydrated = useGymHydrated();
  const link = useGymShop((s) => s.link);
  const shopOn = useShopPartOn();
  const askedShop = useRef(false);
  useEffect(() => {
    if (!hydrated || !link || askedShop.current) return;
    askedShop.current = true;
    if (shopOn) requestGymSection('shop', link.memberId);
  }, [hydrated, link, shopOn]);
  // F79 (R-328): "Pay for this order" only when the gym's server has online payments on.
  // R-669 (F234): the same answers say whether each order is paid ("Collected · Paid"). A failed call keeps the last
  // answer and a Paid never goes back within a visit (memberPay.ts mergePayAnswer).
  const memberKey = useGymShop((s) => s.link?.memberKey ?? null);
  const [pay, setPay] = useState<PayKnown>(PAY_UNKNOWN);
  const payRef = useRef(pay);
  payRef.current = pay;
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  // Counts the single-request news (pay started, checked again). A list answer asked before such news is dropped, so
  // it cannot take away the QR the member just opened; the next ask (at most 30 s) reads the list again (G5 review).
  const payNews = useRef(0);
  const loadPay = useCallback(async () => {
    if (!memberKey) return;
    const asked = payNews.current;
    const a = await apiPayMine(memberKey);
    if (mounted.current && asked === payNews.current) setPay((old) => mergePayAnswer(old, a === 'missed' ? null : a));
  }, [memberKey]);
  const onPayChange = useCallback((r: MemberPayRequest) => {
    payNews.current += 1;
    setPay((old) => withPayRequest(old, r));
  }, []);
  // On open, then every 30 s while an order is still Ordered or Ready (the desk may record a payment meanwhile).
  // Back from the UPI app or the payment page: ask again, so "Paid" shows without a refresh (as My membership does);
  // only while My orders is the page on screen.
  useFocusEffect(
    useCallback(() => {
      void loadPay();
      const t = setInterval(() => {
        if (ordersRef.current.some((o) => o.status === 'ordered' || o.status === 'ready')) void loadPay();
      }, PAY_POLL_MS);
      const sub = AppState.addEventListener('change', (st) => {
        if (st !== 'active' || !memberKey) return;
        void loadPay();
        const open = payRef.current.requests.filter((r) => r.kind === 'shop' && r.status === 'open' && r.url);
        for (const r of open) {
          void apiPayCheck(memberKey, r.id).then((fresh) => {
            if (fresh && mounted.current) onPayChange(fresh);
          });
        }
      });
      return () => {
        clearInterval(t);
        sub.remove();
      };
    }, [loadPay, memberKey, onPayChange]),
  );
  // "Order 12 placed…" is said once, on the My orders the bag opened: read it here, clear it in
  // the store (state, not a cleanup, so React's double effect run in development keeps it).
  const [flash, setFlash] = useState(() => useGymShop.getState().flash);
  useEffect(() => {
    useGymShop.getState().setFlash(null);
  }, []);
  // It goes once the member leaves this page, and as soon as that order is no longer Ordered (a
  // green "placed" over a Cancelled card contradicts it).
  useEffect(() => navigation.addListener('blur', () => setFlash(null)), [navigation]);
  const flashText = visibleFlash(flash, orders);
  // A line that is on screen when the page opens is not read by a live region: say it.
  useAnnounce(flash?.text ?? null);
  const [pulling, setPulling] = useState(false);
  const [stale, setStale] = useState<string | null>(null);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [cancelling, setCancelling] = useState<string | null>(null);
  const running = useRef(false);

  const refresh = useCallback(async (byPull: boolean) => {
    if (running.current) return;
    running.current = true;
    // R-784: always ends, so one error never leaves the pull spinner on or stops the 10 s updates for good.
    try {
      if (byPull) setPulling(true);
      if (byPull) void loadPay();
      setStale(await refreshOrders());
    } catch (e) {
      console.warn('[ForgeErr] shop/orders refresh:', e instanceof Error ? e.message : String(e));
    } finally {
      running.current = false;
      setPulling(false);
    }
  }, [loadPay]);

  // On open, then every 10 s while this page is the one on screen.
  useFocusEffect(
    useCallback(() => {
      void refresh(false);
      const t = setInterval(() => void refresh(false), POLL_MS);
      return () => clearInterval(t);
    }, [refresh]),
  );

  // R-784 (F294 family): a ref guard, and "Cancelling…" always ends; an error says so and frees Cancel (orderTap.ts).
  const cancelGuard = useRef(false);
  const onCancel = (o: GymOrder) =>
    cancelOrderTap(cancelGuard, {
      confirm: () =>
        askConfirm({
          title: 'Cancel this order?',
          body: `Order ${o.orderNo} · ${itemsText(o.lines.reduce((s, l) => s + l.qty, 0))} · ${rupees(o.totalP)}`,
          confirmLabel: 'Cancel order',
          cancelLabel: 'Keep order',
          destructive: true,
        }),
      cancel: () => cancelGymOrder(o.id),
      setCancelling: (on) => setCancelling(on ? o.id : null),
      onWords: (words) =>
        setProblems((p) => {
          const next = { ...p };
          if (words) next[o.id] = words;
          else delete next[o.id];
          return next;
        }),
    });

  return (
    <Screen title="My orders" onBack={() => leaveToShop(router)} scroll={false} noPad>
      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: space.screenX, paddingBottom: space.xxl, gap: space.md }}
        refreshControl={
          <RefreshControl refreshing={pulling} onRefresh={() => void refresh(true)} colors={[color.accent]} tintColor={color.accent} progressBackgroundColor={color.surfaceRaised} />
        }
      >
        {flashText ? (
          <View
            style={{ padding: space.md, borderRadius: radius.md, backgroundColor: 'rgba(61, 203, 108, 0.12)', borderWidth: 1, borderColor: 'rgba(61, 203, 108, 0.35)' }}
          >
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.goodText, lineHeight: 22 }}>{flashText}</Text>
          </View>
        ) : null}
        <QuietLine text={stale} />
        {orders.length === 0 ? (
          <View>
            <EmptyState icon="list" title="No orders yet" body="Orders you place in your gym's shop show here." />
            <GhostButton label="Browse the shop" onPress={() => browseShop(router)} testID="orders-browse-shop" />
          </View>
        ) : (
          orders.map((o) => {
            const reqs = shopRequestsFor(pay, o.id);
            const ps = orderPayState(o, reqs, pay);
            // The open request the pay part shows (the server sends the newest first).
            const openReq = reqs.find((r) => r.status === 'open') ?? null;
            return (
            <OrderCard
              key={o.id}
              title={`Order ${o.orderNo}`}
              when={orderTimeText(o.createdAt)}
              badge={orderPill(o, ps)}
              badgeSpoken={orderPillSpoken(o, ps)}
              tone={STATUS_TONE[o.status]}
              sentence={gymStatusText(o)}
              lines={o.lines}
              totalP={o.totalP}
              cancelled={o.status === 'cancelled'}
              foot={orderPayLine(o, ps)}
            >
              <InlineError message={problems[o.id] ?? null} />
              {memberKey && showOrderPay(o, ps, pay) ? (
                <OrderPay memberKey={memberKey} orderId={o.id} known={openReq} onChange={onPayChange} />
              ) : null}
              {canCancelOrder(o, ps) ? (
                <GhostButton
                  label={cancelling === o.id ? 'Cancelling…' : 'Cancel order'}
                  accessibilityLabel={cancelling === o.id ? `Cancelling order ${o.orderNo}` : `Cancel order ${o.orderNo}`}
                  onPress={() => {
                    if (cancelling == null) void onCancel(o);
                  }}
                />
              ) : null}
            </OrderCard>
            );
          })
        )}
        <BubbleRoom />
      </ScrollView>
    </Screen>
  );
}


// ------------------------------------------------------------------ one order card

function OrderCard({
  title,
  when,
  badge,
  badgeSpoken,
  tone,
  sentence,
  demoLine = null,
  lines,
  totalP,
  cancelled,
  foot,
  children,
}: {
  title: string | null;
  when: string;
  badge: string;
  /** What a screen reader says for the pill ("Ready, paid"), without the dot. */
  badgeSpoken?: string;
  tone: 'accent' | 'good' | 'neutral';
  sentence: string | null;
  demoLine?: string | null;
  lines: OrderLine[];
  totalP: number;
  cancelled: boolean;
  foot: string | null;
  children?: ReactNode;
}) {
  return (
    <View
      style={{
        padding: space.lg,
        borderRadius: radius.lg,
        backgroundColor: color.surface,
        borderWidth: 1,
        borderColor: color.border,
        gap: space.sm,
      }}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
        <View style={{ flexShrink: 1, gap: 2 }}>
          {title ? <Text style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>{title}</Text> : null}
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary }}>{when}</Text>
        </View>
        <View accessible accessibilityLabel={badgeSpoken ?? badge}>
          <Badge label={badge} tone={tone} />
        </View>
      </View>
      {sentence ? (
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: tone === 'good' ? color.goodText : tone === 'accent' ? color.accentBright : color.inkSecondary, lineHeight: 22 }}>
          {sentence}
        </Text>
      ) : null}
      {demoLine ? <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted }}>{demoLine}</Text> : null}
      <View style={{ gap: 6, marginTop: space.xs }}>
        {lines.map((l, i) => (
          <View key={`${l.productId}::${l.optionId ?? ''}::${i}`} style={{ flexDirection: 'row', gap: space.sm }}>
            <Text style={{ flex: 1, fontFamily: type.body, fontSize: type.size.body, color: cancelled ? color.inkMuted : color.ink }}>{`${l.qty} × ${displayName(l.name)}`}</Text>
            <Text style={{ fontFamily: type.mono, fontSize: type.size.body, color: color.inkSecondary }}>{rupees(l.unitPriceP * l.qty)}</Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: space.sm, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: color.border }}>
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>Total</Text>
        <Text style={{ fontFamily: type.monoBold, fontSize: type.size.h3, color: color.ink }}>{rupees(totalP)}</Text>
      </View>
      {foot ? <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>{foot}</Text> : null}
      {children}
    </View>
  );
}
