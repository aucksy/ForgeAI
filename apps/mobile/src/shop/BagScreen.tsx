/**
 * The bag: each line with its picture, price and quantity; remove; the total.
 *  - Joined (S2): priced against the gym's live list (fetched again when the bag opens), and
 *    "Place order" sends it to the gym (member_place_order). Nothing is charged: pay at the desk.
 *  - Sample shop (S1): "Place demo order" makes a pretend order kept on the phone.
 */
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { EmptyState, GhostButton, IconButton, PrimaryButton, Screen } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { color, radius, space, type } from '@/theme/tokens';

import { placeGymOrder, refreshProducts } from './gymActions';
import { placeOrderTap } from './orderTap';
import { displayName, itemsText, priceBag, rupees, type PricedLine } from './money';
import { ProductPicture } from './ProductPicture';
import { DEMO_ORDER_LINE, DemoNote, PAY_AT_DESK_LINE, QtyStepper, QuietLine } from './ShopParts';
import { browseShop, leaveShopPage } from './shopPart';
import { GymOnly } from './GymOnly';
import { useShopSource } from './shopSource';
import { useShop } from './shopStore';
import { BubbleRoom } from '@/components/BubbleRoom';

/** R-77: only with a gym joined (GymOnly). */
export function BagScreen() {
  return (
    <GymOnly>
      <BagPage />
    </GymOnly>
  );
}

function BagPage() {
  const router = useRouter();
  const source = useShopSource();
  const gym = source.mode === 'gym';
  const bag = source.bag;
  const priced = priceBag(bag, source.products);
  const placeDemo = useShop((s) => s.placeOrder);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [stale, setStale] = useState<string | null>(null);

  // R-784 (F294): a ref, not state, so two fast taps send one order; `here` is false once the member left the bag.
  const placing = useRef(false);
  const here = useRef(true);

  // The gym's list may have moved since the shop was opened: price the bag against today's.
  useFocusEffect(
    useCallback(() => {
      here.current = true;
      if (!gym) {
        return () => {
          here.current = false;
        };
      }
      let live = true;
      void refreshProducts().then((words) => {
        if (live) setStale(words);
      });
      return () => {
        live = false;
        here.current = false;
      };
    }, [gym]),
  );

  const onPlace = () => {
    if (!gym) {
      setProblem(null);
      if (placeDemo()) router.replace('/shop/orders');
      return;
    }
    // A failure stops the spinner, says so in one line, is logged, and frees the button (orderTap.ts).
    void placeOrderTap(placing, {
      place: placeGymOrder,
      setBusy,
      // An order that lands after the member left the bag does not pull them away; My orders shows it.
      onPlaced: () => {
        if (!here.current) return false;
        router.replace('/shop/orders');
        return true;
      },
      onProblem: setProblem,
    });
  };

  return (
    <Screen title="Bag" subtitle={bag.length > 0 ? itemsText(priced.count) : undefined} onBack={() => leaveShopPage(router)}>
      {bag.length === 0 ? (
        <View>
          {problem ? (
            <View style={{ marginBottom: space.md }}>
              <InlineError message={problem} />
            </View>
          ) : null}
          <EmptyState icon="list" title="Your bag is empty" body="Add something from the shop and it shows here." />
          <GhostButton label="Browse the shop" onPress={() => browseShop(router)} testID="bag-browse-the-shop" />
        </View>
      ) : (
        <View style={{ gap: space.md }}>
          {gym ? <QuietLine text={stale} /> : null}
          {priced.lines.map((l) => (
            <BagRow key={l.key} line={l} onQty={(q) => source.setQty(l.key, q)} onRemove={() => source.remove(l.key)} />
          ))}

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              gap: space.sm,
              marginTop: space.md,
              paddingTop: space.md,
              borderTopWidth: 1,
              borderTopColor: color.border,
            }}
          >
            <Text style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>Total</Text>
            <Text style={{ fontFamily: type.monoBold, fontSize: type.size.h2, color: color.ink }}>{rupees(priced.totalP)}</Text>
          </View>

          {/* Review fix (S1): no "pay at the desk" on a demo order — a member could walk to the
              desk for an order the gym never got. The gym's own orders do reach the desk. */}
          <DemoNote text={gym ? PAY_AT_DESK_LINE : `${DEMO_ORDER_LINE}. Nothing is charged and nothing is kept for you yet.`} />
          <InlineError message={problem} />
          <PrimaryButton
            label={gym ? 'Place order' : 'Place demo order'}
            accessibilityLabel={gym ? `Place order, ${rupees(priced.totalP)}, pay at the desk` : undefined}
            onPress={onPlace}
            loading={busy}
            disabled={priced.count === 0}
            testID="bag-screen-place"
          />
          <GhostButton label="My orders" onPress={() => router.push('/shop/orders')} />
        </View>
      )}
      <BubbleRoom />
    </Screen>
  );
}

function BagRow({ line, onQty, onRemove }: { line: PricedLine; onQty: (q: number) => void; onRemove: () => void }) {
  const p = line.product;
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: space.md,
        padding: space.md,
        borderRadius: radius.lg,
        backgroundColor: color.surface,
        borderWidth: 1,
        borderColor: color.border,
      }}
    >
      {p ? <ProductPicture kind={p.art.kind} tint={p.options.find((o) => o.id === line.line.optionId)?.tint ?? p.art.tint} size={64} imageUrl={p.imageUrl} /> : null}
      <View style={{ flex: 1, gap: space.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
          <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{displayName(line.name)}</Text>
          <IconButton icon="trash" size={36} onPress={onRemove} accessibilityLabel={`Remove ${line.name} from bag`} tint={color.inkSecondary} testID="bag-screen-remove-from-bag" />
        </View>
        {line.available ? (
          <>
            <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>{`${rupees(line.unitPriceP)} each`}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginTop: space.xs }}>
              <QtyStepper qty={line.qty} max={line.max} onChange={onQty} what={line.name} />
              <Text style={{ fontFamily: type.monoBold, fontSize: type.size.body, color: color.ink }}>{rupees(line.lineTotalP)}</Text>
            </View>
          </>
        ) : (
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkMuted }}>
            {p ? 'Out of stock now — not in the total' : 'No longer sold — not in the total'}
          </Text>
        )}
      </View>
    </View>
  );
}
