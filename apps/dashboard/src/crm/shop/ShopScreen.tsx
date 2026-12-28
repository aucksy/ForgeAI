/**
 * Shop — orders members placed in the MettleUp app, and the products they can buy.
 *
 * Orders is the default because it is the part that moves: a member orders on
 * their phone, the desk sees it here within five seconds, hands it over, and
 * marks it collected when the money is taken. Products is where the owner keeps
 * prices and stock true.
 */

import { countOf } from '../logic/plural';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { formatINR } from '../logic/money';
import {
  Button,
  Card,
  ChipToggle,
  EmptyState,
  ErrorBanner,
  Grid,
  PageHeader,
  Pill,
  Row,
  Sheet,
  TOUCH,
  color,
  font,
  radius,
  space,
  type Tone,
} from '../ui/kit';
import { navigate } from '../ui/router';
import * as api from './api';
import { onceAction, type OnceAction } from '../../lib/onceId';
import { JoinCodeCard } from './JoinCode';
import {
  ACTION_LABEL,
  ACTION_TARGET,
  actionsFor,
  canGoBackToReady,
  CATEGORIES,
  clockTime,
  countByStatus,
  errorCode,
  filterOrders,
  lineText,
  priceText,
  MutationGate,
  restockOptionId,
  STATUS_LABEL,
  stockLabel,
  timeAgo,
  type Order,
  type OrderAction,
  type OrderFilter,
  type OrderStatus,
  type Product,
} from './logic';
import { ProductPicture } from './ProductArt';
import { PhotoError, uploadProductPhoto } from './photoUpload';
import { useRole } from '../auth/AuthProvider';
import { shopTabFor, shopTabs } from '../auth/permissions';
import { SHOP_ORDERS_MAX } from '../logic/expenses';
import { ProductSheet } from './ProductSheet';
import { usePoll, useShop } from './ShopProvider';
import { CollectOnline } from '../pay/CollectOnline';
import { markGivenBack } from '../pay/payApi';
import { sweepSoon } from '../pay/paidOnlineJob';
import { mustGoBack, newlyPaidLine, orderMoney, readShopPaid, setShopPaid, useShopPaid, type OrderMoney } from '../pay/shopPaid';
import { useCloseShopLinks } from '../pay/useDeskPay';

export function ShopScreen({ section }: { section?: string }) {
  const { cloud, newCount } = useShop();
  // Staff (front desk) hands over orders; products and prices are the owner's (permissions.ts), so
  // Staff gets the Orders list with no tabs above it. Messages to members moved to their own page,
  // Messages & offers (22 Oct 2026).
  const role = useRole();
  const tab = shopTabFor(role, section);
  const tabs = shopTabs(role);

  return (
    <>
      <PageHeader
        title="Shop"
        subtitle={
          tabs.length > 1
            ? 'What members order in the MettleUp app, and what you sell'
            : 'What members order in the MettleUp app'
        }
      />

      {!cloud ? (
        <JoinCodeCard />
      ) : (
        <>
          {tabs.length > 1 && (
            <div style={{ marginBottom: space.lg }}>
              <ChipToggle
                variant="tabs"
                label="Shop section"
                value={tab}
                onChange={(v) => navigate(`/shop/${v}`)}
                options={[
                  {
                    value: 'orders',
                    label: newCount > 0 ? `Orders · ${newCount} new` : 'Orders',
                  },
                  { value: 'products', label: 'Products' },
                ]}
              />
            </div>
          )}
          {tab === 'orders' ? <OrdersSection /> : <ProductsSection />}
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- orders

const STATUS_TONE: Record<OrderStatus, Tone> = {
  ordered: 'accent',
  ready: 'good',
  collected: 'muted',
  cancelled: 'critical',
};

function OrdersSection() {
  const { cloud, orders, ordersLoaded, ordersError, now } = useShop();
  const [picked, setFilter] = useState<OrderFilter | 'money-back'>('ordered');
  const [cancelling, setCancelling] = useState<Order | null>(null);
  const [notCollected, setNotCollected] = useState<Order | null>(null);

  // Stable, because the sheet re-focuses itself whenever its onClose changes.
  const closeCancel = useCallback(() => setCancelling(null), []);
  const closeNotCollected = useCallback(() => setNotCollected(null), []);
  const counts = useMemo(() => countByStatus(orders), [orders]);
  const code = cloud?.joinCode ?? '';
  // R-1381: which orders are paid online. The panel asks every few minutes; opening this page asks at once.
  const paidList = useShopPaid(cloud?.ownerKey ?? null);
  useEffect(() => sweepSoon(0), []);
  const giveBack = useMemo(() => orders.filter((o) => mustGoBack(orderMoney(o, paidList))), [orders, paidList]);
  // The last one is marked: its list is gone, so the page shows all the orders.
  const filter = picked === 'money-back' && giveBack.length === 0 ? 'all' : picked;
  // "Show them" picks the first chip. On a phone the row may stand scrolled to its end, so it goes back to the start.
  const chips = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = chips.current?.querySelector('[role="group"]');
    if (filter === 'money-back' && row) row.scrollLeft = 0;
  }, [filter]);
  const rows = useMemo(() => (filter === 'money-back' ? giveBack : filterOrders(orders, filter)), [orders, filter, giveBack]);

  return (
    <>
      {ordersError && <ErrorBanner>{ordersError}</ErrorBanner>}
      {giveBack.length > 0 && filter !== 'money-back' && (
        <Card pad={space.lg} style={{ marginBottom: space.lg }}>
          <Row gap={space.md} align="center">
            <span style={{ flex: '1 1 200px', fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.warning }}>
              {giveBack.length === 1 ? '1 order has online money that must go back.' : `${giveBack.length} orders have online money that must go back.`}
            </span>
            <Button variant="ghost" onClick={() => setFilter('money-back')} data-testid="shop-give-back-open">
              {giveBack.length === 1 ? 'Show it' : 'Show them'}
            </Button>
          </Row>
        </Card>
      )}

      <div ref={chips} style={{ marginBottom: space.lg }}>
        <ChipToggle
          label="Show orders"
          value={filter}
          onChange={(v) => setFilter(v as OrderFilter | 'money-back')}
          options={[
            ...(giveBack.length > 0 ? [{ value: 'money-back', label: 'Money back', count: giveBack.length }] : []),
            { value: 'ordered', label: 'New', count: counts.ordered },
            { value: 'ready', label: 'Ready', count: counts.ready },
            { value: 'collected', label: 'Collected', count: counts.collected },
            { value: 'cancelled', label: 'Cancelled', count: counts.cancelled },
            { value: 'all', label: 'All', count: counts.all },
          ]}
        />
      </div>

      {!ordersLoaded && !ordersError ? (
        <Card>
          <EmptyState title="Loading orders…" />
        </Card>
      ) : orders.length === 0 ? (
        <Card>
          <EmptyState
            title="No orders yet"
            body={`Members order in the MettleUp app (Gym tab, then Shop) after joining with gym code ${code}.`}
          />
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            title={
              filter === 'ordered'
                ? 'No new orders right now'
                : filter === 'ready'
                  ? 'Nothing waiting to be picked up'
                  : `No ${STATUS_LABEL[filter as OrderStatus]?.toLowerCase() ?? ''} orders`
            }
            body={
              filter === 'ready'
                ? 'Orders you mark ready wait here until the member collects and pays.'
                : 'New orders show up here on their own in a few seconds.'
            }
          />
        </Card>
      ) : (
        <Grid min={320}>
          {rows.map((o) => (
            <OrderCard key={o.orderId} order={o} now={now} onCancel={() => setCancelling(o)} onNotCollected={() => setNotCollected(o)} />
          ))}
        </Grid>
      )}
      {/* R-1395: without this line an older order looks lost. */}
      {orders.length >= SHOP_ORDERS_MAX && (
        <p data-testid="orders-newest" style={{ margin: `${space.lg}px 0 0`, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
          {`This page shows all open orders and your newest ${SHOP_ORDERS_MAX} orders.`}
        </p>
      )}

      {cancelling && <CancelSheet order={cancelling} onClose={closeCancel} />}
      {notCollected && <NotCollectedSheet order={notCollected} onClose={closeNotCollected} />}
    </>
  );
}

function OrderCard({ order, now, onCancel, onNotCollected }: { order: Order; now: number; onCancel: () => void; onNotCollected: () => void }) {
  const owner = useRole() === 'owner';
  const { cloud, setOrderStatus, flash } = useShop();
  const [busy, setBusy] = useState<OrderAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = cloud?.ownerKey ?? null;
  const money = orderMoney(order, useShopPaid(key));
  // Review round 3 (R-550): closes this order's open online payment links before the desk takes the money.
  const closeLinks = useCloseShopLinks();

  const act = async (a: OrderAction) => {
    if (a === 'cancel') return onCancel();
    setBusy(a);
    setError(null);
    try {
      if (a === 'collected') {
        // A link for this order could still be paid after the desk takes cash. The server closes every open link
        // first; if it knows a payment that this desk did not (R-1381), the desk is told what to take (the order stays open).
        const { fresh } = await closeLinks(order.orderId);
        if (fresh.length > 0) {
          setError(newlyPaidLine(order, fresh, readShopPaid(key)));
          return;
        }
      }
      await setOrderStatus(order.orderId, ACTION_TARGET[a]);
      flash(
        a === 'ready'
          ? `Order ${order.orderNo} is ready. ${order.memberName} can see this in the app.`
          : a === 'collected'
            ? money.kind === 'paid' || money.kind === 'over'
              ? `Order ${order.orderNo} collected. It was paid online.`
              : `Order ${order.orderNo} collected. ${formatINR(money.kind === 'part' ? money.leftP : order.totalP)} taken.`
            : `Order ${order.orderNo} is back to new.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const actions = actionsFor(order.status);

  return (
    <Card pad={space.lg} style={{ display: 'flex', flexDirection: 'column' }}>
      <Row gap={space.sm} wrap={false} align="flex-start">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: font.display, fontSize: 18, fontWeight: 700, color: color.ink }}>
            Order {order.orderNo}
          </div>
          <div style={{ fontFamily: font.body, fontSize: 14, color: color.ink, marginTop: 2 }}>
            {order.memberName}
          </div>
          <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, marginTop: 2 }}>
            {timeAgo(order.createdAt, now)} · {clockTime(order.createdAt)}
          </div>
          {/* R-1390: "Mark as not collected" is there for 7 days from this moment, not from the order. */}
          {order.status === 'collected' && (
            <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, marginTop: 2 }}>{`Collected ${timeAgo(order.updatedAt, now)}`}</div>
          )}
        </div>
        <div style={{ display: 'grid', gap: space.xs, justifyItems: 'end' }}>
          <Pill tone={STATUS_TONE[order.status]}>
            {order.status === 'cancelled' && order.cancelledBy === 'member'
              ? 'Cancelled by member'
              : STATUS_LABEL[order.status]}
          </Pill>
          {(money.kind === 'paid' || money.kind === 'over') && <Pill tone="good">Paid online</Pill>}
        </div>
      </Row>

      <div
        style={{
          marginTop: space.md,
          paddingTop: space.md,
          borderTop: `1px solid ${color.border}`,
          display: 'grid',
          gap: 6,
        }}
      >
        {order.lines.map((l, i) => (
          <Row key={`${l.productId}-${l.optionId ?? ''}-${i}`} gap={space.sm} wrap={false} align="baseline">
            <span style={{ flex: 1, minWidth: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
              {lineText(l)}
            </span>
            <span style={{ fontFamily: font.mono, fontSize: 14, color: color.inkSecondary, whiteSpace: 'nowrap' }}>
              {formatINR(l.unitPriceP * l.qty)}
            </span>
          </Row>
        ))}
        <Row gap={space.sm} wrap={false} align="baseline">
          <span style={{ flex: 1, fontFamily: font.body, fontSize: 14, fontWeight: 700, color: color.ink }}>
            Total
          </span>
          <span style={{ fontFamily: font.mono, fontSize: 18, fontWeight: 700, color: color.ink }}>
            {formatINR(order.totalP)}
          </span>
        </Row>
        {money.kind === 'part' && (
          <div data-testid="shop-paid-part" style={{ fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.warning }}>
            {order.status === 'collected'
              ? `${formatINR(money.paidP)} of this was paid online.`
              : `${formatINR(money.paidP)} is paid online. Take the other ${formatINR(money.leftP)}.`}
          </div>
        )}
      </div>
      {(money.kind === 'give-back' || money.kind === 'given-back' || money.kind === 'over') && <MoneyBack order={order} money={money} payKey={key} />}

      {error && (
        <div style={{ marginTop: space.md }}>
          <ErrorBanner>{error}</ErrorBanner>
        </div>
      )}

      {/* F79 (R-328): the member pays for the order by UPI QR, or by a payment link when the gym
          connected a payment company. Hidden when the gym has neither. */}
      {(order.status === 'ordered' || order.status === 'ready') && money.kind !== 'paid' && money.kind !== 'over' && (
        <CollectOnline
          amountP={money.kind === 'part' ? money.leftP : order.totalP}
          totalP={order.totalP}
          kind="shop"
          payRef={order.orderId}
          label={`Order ${order.orderNo}`}
          note={`Order ${order.orderNo}`}
          memberName={order.memberName}
          quietWhenEmpty
        />
      )}

      {actions.length > 0 && (
        // Two equal buttons side by side (each takes a full row when the card is too
        // narrow for both), and Cancel as a full-width quiet line under them. It used
        // to wrap onto a row of its own, indented by its padding, under two buttons
        // of different widths. `marginTop: auto` pins the block to the card's bottom
        // so cards in one row keep their buttons on one line.
        <div style={{ marginTop: 'auto', paddingTop: space.md, display: 'grid', gap: space.xs }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm }}>
            {actions
              .filter((a) => a !== 'cancel')
              .map((a, i) => (
                <div key={a} style={{ flex: '1 1 0', minWidth: 'max-content' }}>
                  <Button
                    full
                    variant={i === 0 ? 'primary' : 'ghost'}
                    disabled={busy !== null}
                    onClick={() => void act(a)}
                    ariaLabel={`${ACTION_LABEL[a]}, order ${order.orderNo}`}
                  >
                    {busy === a ? 'Saving…' : ACTION_LABEL[a]}
                  </Button>
                </div>
              ))}
          </div>
          {actions.includes('cancel') && (
            <Button
              full
              variant="quiet"
              tone="danger"
              disabled={busy !== null}
              onClick={() => void act('cancel')}
              ariaLabel={`${ACTION_LABEL.cancel}, order ${order.orderNo}`}
            >
              {ACTION_LABEL.cancel}
            </Button>
          )}
        </div>
      )}
      {/* R-1390: "Collected" was final, so one wrong tap stayed in the takings. */}
      {canGoBackToReady(order, owner, money.kind === 'over', now) && (
        <div style={{ marginTop: 'auto', paddingTop: space.md }}>
          <Button full variant="ghost" onClick={onNotCollected} data-testid="shop-not-collected" ariaLabel={`Mark as not collected, order ${order.orderNo}`}>
            Mark as not collected
          </Button>
        </div>
      )}
    </Card>
  );
}

/** R-1381: online money that the gym still holds for a cancelled order, or too much of it: who gives it back, and where. */
function MoneyBack({ order, money, payKey }: { order: Order; money: Extract<OrderMoney, { kind: 'give-back' | 'given-back' | 'over' }>; payKey: string | null }) {
  const { flash } = useShop();
  const owner = useRole() === 'owner';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const line = { margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary } as const;
  if (money.kind === 'given-back') return <p style={{ ...line, marginTop: space.md }}>{`${formatINR(money.paidP)} was paid online and is given back.`}</p>;
  const id = money.id;
  const amount = formatINR(money.kind === 'over' ? money.extraP : money.paidP);
  const done = async () => {
    if (!payKey || !id) return;
    setBusy(true);
    setError(null);
    try {
      await markGivenBack(payKey, id);
      setShopPaid(payKey, (old) => old.map((x) => (x.id === id ? { ...x, settled: true } : x)));
      flash(`Order ${order.orderNo}: the money is marked as given back.`);
    } catch (e) {
      console.warn('[ForgeErr] shop: marking money as given back', e);
      setError('This was not saved. Check the internet and try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div data-testid="shop-give-back" style={{ marginTop: space.md, display: 'grid', gap: space.sm }}>
      <p style={{ ...line, color: color.warning, fontWeight: 600 }}>{money.kind === 'over'
          ? money.paidP - order.totalP === money.extraP
            ? `${order.memberName} paid ${formatINR(money.paidP)} online for this order of ${formatINR(order.totalP)}. ${amount} must go back.`
            : `${order.memberName} paid ${amount} too much online. This money must go back.`
          : `${amount} was paid online. This money must go back to ${order.memberName}.`}</p>
      <p style={line}>
        {!owner
          ? 'Tell the owner. Only the owner can send it back.'
          : `${money.by ? `Make a refund of ${amount} in your ${money.by} account.` : `Send ${amount} back by UPI or in cash.`}${id ? ' Then tap the button here.' : ''}`}
      </p>
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {owner && id && (
        <Button full variant="ghost" disabled={busy} onClick={() => void done()} data-testid="shop-given-back">
          {busy ? 'Saving…' : 'Mark as given back'}
        </Button>
      )}
    </div>
  );
}

/** R-1390: the owner takes "Collected" back. It asks first: the money leaves the takings, and it comes back on a later day. */
function NotCollectedSheet({ order, onClose }: { order: Order; onClose: () => void }) {
  const { cloud, setOrderStatus, flash } = useShop();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = cloud?.ownerKey ?? null;
  const money = orderMoney(order, useShopPaid(key));
  const closeLinks = useCloseShopLinks();
  const total = formatINR(order.totalP);
  const back = async () => {
    setBusy(true);
    setError(null);
    try {
      // The desk may not know an online payment yet (the list did not load). Money that came in after the hand-over must go
      // back first: that line hangs on "Collected", and it would be gone for ever.
      const { failed } = await closeLinks(order.orderId);
      const now = orderMoney(order, readShopPaid(key));
      if (failed || now.kind === 'over') {
        setError(
          now.kind === 'over'
            ? `${formatINR(now.extraP)} came in online for this order and must go back to ${order.memberName} first. Then try again.`
            : 'We could not check the online payments of this order. Check the internet and try again.',
        );
        setBusy(false);
        return;
      }
      await setOrderStatus(order.orderId, 'ready');
      flash(`Order ${order.orderNo} is back to Ready. ${total} no longer counts as shop money.`);
      onClose();
    } catch (e) {
      const cause = e instanceof Error ? e.cause : null;
      setError(
        errorCode(cause) === 'BAD_STEP'
          ? 'This order cannot go back to Ready now. We updated the list.'
          : e instanceof Error ? e.message : 'Something went wrong. Please try again.',
      );
      setBusy(false);
    }
  };
  return (
    <Sheet
      title={`Mark order ${order.orderNo} as not collected?`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep it
          </Button>
          <Button data-testid="shop-not-collected-yes" disabled={busy} onClick={() => void back()}>
            {busy ? 'Saving…' : 'Mark as not collected'}
          </Button>
        </>
      }
    >
      {error && <ErrorBanner>{error}</ErrorBanner>}
      <p style={{ margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
        {`Do this only if ${order.memberName} did not take the order. It goes back to Ready, and ${total} will no longer count as shop money. When you tap “${ACTION_LABEL.collected}” later, it counts on that day.`}
      </p>
      {(money.kind === 'paid' || money.kind === 'part') && (
        <p style={{ margin: `${space.md}px 0 0`, fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.ink }}>
          {`${formatINR(money.paidP)} was paid online and stays on this order. You do not take it again.`}
        </p>
      )}
    </Sheet>
  );
}

function CancelSheet({ order, onClose }: { order: Order; onClose: () => void }) {
  const { cloud, setOrderStatus, flash } = useShop();
  const owner = useRole() === 'owner';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = cloud?.ownerKey ?? null;
  const money = orderMoney(order, useShopPaid(key));
  const closeLinks = useCloseShopLinks();

  return (
    <Sheet
      title={`Cancel order ${order.orderNo}?`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep it
          </Button>
          <Button
            data-testid="shop-cancel-yes"
            tone="danger"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                // R-1381: the open payment link closes first, so nobody pays for a cancelled order. A payment that this page
                // did not say yet: it says it now, and the next tap cancels. No answer: the link can still be open.
                const { fresh, failed } = await closeLinks(order.orderId);
                if (fresh.length > 0) {
                  setBusy(false);
                  return;
                }
                if (failed) throw new Error('The payment link of this order could not be closed, so the order is not cancelled. Check the internet and try again.');
                await setOrderStatus(order.orderId, 'cancelled');
                flash(
                  money.kind === 'none'
                    ? `Order ${order.orderNo} cancelled. Stock is back.`
                    : `Order ${order.orderNo} cancelled. Stock is back. The online payment must go back too: see Money back.`,
                );
                onClose();
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
                setBusy(false);
              }
            }}
          >
            {busy ? 'Cancelling…' : 'Cancel order'}
          </Button>
        </>
      }
    >
      {error && <ErrorBanner>{error}</ErrorBanner>}
      <p style={{ margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
        {order.memberName}
        {'’s order for '}
        <strong style={{ color: color.ink }}>{formatINR(order.totalP)}</strong>
        {' will be cancelled. '}
        <strong style={{ color: color.ink }}>The items go back into stock</strong>
        {', and '}
        {order.memberName}
        {' sees “Cancelled” in the app. This cannot be undone.'}
      </p>
      {(money.kind === 'paid' || money.kind === 'part' || money.kind === 'over') && (
        <p data-testid="shop-cancel-paid" style={{ margin: `${space.md}px 0 0`, fontFamily: font.body, fontSize: 14, fontWeight: 600, color: color.warning }}>
          {`${order.memberName} paid ${formatINR(money.paidP)} online for this order. Cancelling the order does not send the money back. ${owner ? 'You must send it back. After you cancel, “Money back” in Shop shows how.' : 'The owner must send it back.'}`}
        </p>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------- products

function ProductsSection() {
  const { cloud, handleError, flash } = useShop();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // R-946: "Add 10" keeps one once-only id per product until it goes through, so a retry after a lost answer adds 10
  // once; the next tap after a success is a new action.
  const restockOnce = useRef(new Map<string, OnceAction>()).current;
  const [photoBusyId, setPhotoBusyId] = useState<string | null>(null);

  const key = cloud?.ownerKey ?? null;
  // Stable, because the sheet re-focuses itself whenever its onClose changes.
  const closeEditor = useCallback(() => setEditing(null), []);
  // A 15 s read already on its way must not paint over +10 / hide / save.
  const gate = useRef(new MutationGate()).current;

  const load = useCallback(async () => {
    if (!key) return;
    const stamp = gate.stamp();
    try {
      const list = await api.listProducts(key);
      if (!gate.fresh(stamp)) return;
      setProducts(list);
      setError(null);
    } catch (e) {
      setError(handleError(e));
    }
  }, [key, handleError, gate]);

  // Members buying changes stock, so the list keeps itself fresh while it is open.
  usePoll(load, 60_000, key !== null && editing === null); // R-522: was 15 s; in view only

  /** Re-read the list (the truth), THEN say what went wrong — a reload clears the banner. */
  const showAfterReload = async (message: string) => {
    await load();
    setError(message);
  };

  const quick = async (p: Product, kind: 'restock' | 'toggle') => {
    if (!key) return;
    setBusyId(p.productId);
    setError(null);
    const optionId = restockOptionId(p);
    let failed: string | null = null;
    await gate.run(async () => {
      try {
        // Both ask the cloud for a CHANGE (add 10, flip shown), never send the
        // whole product back — a member's order in between is never undone.
        const saved =
          kind === 'restock'
            ? await (async () => {
                const k = `${p.productId}|${optionId ?? ''}`;
                const act = restockOnce.get(k) ?? onceAction();
                restockOnce.set(k, act);
                const r = await api.addStock(key, p.productId, optionId, 10, act.id(JSON.stringify([p.productId, optionId, 10])));
                act.finished();
                return r;
              })()
            : await api.setProductActive(key, p.productId, !p.active);
        setProducts((prev) => prev?.map((x) => (x.productId === saved.productId ? saved : x)) ?? prev);
        const choice = optionId ? saved.options.find((o) => o.id === optionId)?.label : null;
        flash(
          kind === 'restock'
            ? `Added 10 to ${saved.name}${choice ? ` · ${choice}` : ''}. ${saved.stock} in stock now.`
            : saved.active
              ? `${saved.name} is shown in the app again.`
              : `${saved.name} is hidden from the app.`,
        );
      } catch (e) {
        failed = handleError(e);
      }
    });
    setBusyId(null);
    if (failed) await showAfterReload(failed);
  };

  /** "Add photo" on a card: upload, then point only the photo at it (no CHANGED risk). */
  const addPhoto = async (p: Product, file: File) => {
    if (!key) return;
    setBusyId(p.productId);
    setPhotoBusyId(p.productId);
    setError(null);
    let failed: string | null = null;
    await gate.run(async () => {
      try {
        const url = await uploadProductPhoto(key, file);
        const saved = await api.setProductPhoto(key, p.productId, url);
        setProducts((prev) => prev?.map((x) => (x.productId === saved.productId ? saved : x)) ?? prev);
        flash(`Photo added to ${saved.name}. Members see it in the app now.`);
      } catch (e) {
        failed = e instanceof PhotoError ? e.message : handleError(e);
      }
    });
    setBusyId(null);
    setPhotoBusyId(null);
    if (failed) await showAfterReload(failed);
  };

  const shown = products?.filter((p) => p.active).length ?? 0;

  return (
    <>
      <Row gap={space.md}>
        <div style={{ flex: 1, minWidth: 200, fontFamily: font.body, fontSize: 14, color: color.inkSecondary }}>
          {products
            ? `${countOf(products.length, 'product')} · ${shown} shown in the app`
            : 'Loading your products…'}
        </div>
        <Button onClick={() => setEditing('new')}>+ Add product</Button>
      </Row>

      <div style={{ height: space.lg }} />
      {error && <ErrorBanner>{error}</ErrorBanner>}

      {products && products.length === 0 ? (
        <Card>
          <EmptyState
            title="No products yet"
            body="Add what you sell at the desk, like protein, shakers and T-shirts. Members can then order them in the app."
            action={<Button onClick={() => setEditing('new')}>+ Add product</Button>}
          />
        </Card>
      ) : (
        <Grid min={290}>
          {(products ?? []).map((p) => (
            <ProductCard
              key={p.productId}
              product={p}
              busy={busyId === p.productId}
              uploading={photoBusyId === p.productId}
              onAddPhoto={(file) => void addPhoto(p, file)}
              onEdit={() => setEditing(p)}
              onRestock={() => void quick(p, 'restock')}
              onToggle={() => void quick(p, 'toggle')}
            />
          ))}
        </Grid>
      )}

      {editing && (
        <ProductSheet
          product={editing === 'new' ? null : editing}
          onClose={closeEditor}
          gate={gate}
          onReloaded={(list) => setProducts(list)}
          onSaved={(saved, verb) => {
            setProducts((prev) => {
              if (!prev) return [saved];
              if (verb === 'deleted') return prev.filter((x) => x.productId !== saved.productId);
              const exists = prev.some((x) => x.productId === saved.productId);
              return exists ? prev.map((x) => (x.productId === saved.productId ? saved : x)) : [...prev, saved];
            });
            flash(
              verb === 'deleted'
                ? `${saved.name} deleted.`
                : verb === 'added'
                  ? `${saved.name} added to the shop.`
                  : `${saved.name} saved.`,
            );
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function ProductCard({
  product: p,
  busy,
  uploading,
  onAddPhoto,
  onEdit,
  onRestock,
  onToggle,
}: {
  product: Product;
  busy: boolean;
  uploading: boolean;
  onAddPhoto: (file: File) => void;
  onEdit: () => void;
  onRestock: () => void;
  onToggle: () => void;
}) {
  const stock = stockLabel(p.stock);
  const fileRef = useRef<HTMLInputElement>(null);
  const category = CATEGORIES.find((c) => c.value === p.category)?.label ?? p.category;

  return (
    <Card pad={space.lg} style={{ opacity: p.active ? 1 : 0.72, display: 'flex', flexDirection: 'column' }}>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Edit ${p.name}`}
        style={{
          appearance: 'none',
          background: 'transparent',
          border: 'none',
          padding: 0,
          margin: 0,
          width: '100%',
          textAlign: 'left',
          cursor: 'pointer',
          color: 'inherit',
          display: 'flex',
          gap: space.md,
          alignItems: 'flex-start',
          minHeight: TOUCH,
        }}
      >
        <ProductPicture kind={p.artKind} tint={p.artTint} imageUrl={p.imageUrl} size={76} />
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Balanced, so a long name breaks into two even lines rather than leaving
              "g" alone on the second ("Creatine monohydrate 250 / g"). */}
          <div
            style={{
              fontFamily: font.body,
              fontSize: 15,
              fontWeight: 700,
              color: color.ink,
              lineHeight: 1.3,
              textWrap: 'balance',
            }}
          >
            {p.name}
          </div>
          <div style={{ fontFamily: font.body, fontSize: 12, color: color.inkMuted, marginTop: 2 }}>
            {category}
            {p.options.length > 0 && ` · ${p.options.length} ${(p.optionName ?? 'choices').toLowerCase()}s`}
          </div>
          <div style={{ fontFamily: font.mono, fontSize: 17, fontWeight: 700, color: color.ink, marginTop: 6 }}>
            {priceText(p)}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            <span
              style={{
                fontFamily: font.body,
                fontSize: 12,
                fontWeight: 700,
                color:
                  stock.tone === 'out' ? color.criticalText : stock.tone === 'low' ? color.warning : color.goodText,
              }}
            >
              {stock.text}
            </span>
            {!p.active && <Pill tone="warn">Hidden</Pill>}
          </div>
        </div>
      </button>

      {/* A 2-column grid of equal buttons pinned to the card's bottom. Wrapping
          buttons left "Edit" alone on a second row, and a card with a two-line name
          pushed its buttons below its neighbours'. With three buttons the last one
          spans the row, so the block is always a full rectangle. */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: space.sm,
          marginTop: 'auto',
          paddingTop: space.md,
        }}
      >
        <SmallButton onClick={onRestock} disabled={busy} label={`Add 10 to stock, ${p.name}`}>
          +10 stock
        </SmallButton>
        <SmallButton
          onClick={onToggle}
          disabled={busy}
          label={p.active ? `Hide ${p.name}` : `Show ${p.name}`}
        >
          {p.active ? 'Hide from app' : 'Show in app'}
        </SmallButton>
        {!p.imageUrl && (
          <SmallButton onClick={() => fileRef.current?.click()} disabled={busy} label={`Add a photo of ${p.name}`}>
            {uploading ? 'Uploading…' : 'Add photo'}
          </SmallButton>
        )}
        <SmallButton onClick={onEdit} disabled={busy} label={`Edit ${p.name}`} span={!p.imageUrl ? 1 : 2}>
          Edit
        </SmallButton>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          aria-hidden
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) onAddPhoto(file);
          }}
        />
      </div>
    </Card>
  );
}

function SmallButton({
  children,
  onClick,
  disabled,
  label,
  span = 1,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  label: string;
  span?: 1 | 2;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      style={{
        appearance: 'none',
        minHeight: TOUCH,
        padding: '6px 14px',
        borderRadius: radius.pill,
        border: `1px solid ${color.borderStrong}`,
        background: 'transparent',
        color: color.ink,
        fontFamily: font.body,
        fontSize: 13,
        fontWeight: 600,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        width: '100%',
        whiteSpace: 'nowrap',
        gridColumn: span === 2 ? '1 / -1' : undefined,
      }}
    >
      {children}
    </button>
  );
}
