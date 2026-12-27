/**
 * R-1365 (audit C-14): "Disconnect the shop" of a gym that is kept in this browser only. Until 27 Dec 2026 it only forgot the
 * shop's key, so members could still order and nobody at the gym saw the order.
 *
 * Now the shop is closed on the server first, with the calls that exist: every product goes off sale (the server then refuses
 * each order, member_place_order GONE), and then the orders are read. An open order keeps the shop connected: only this
 * browser can hand it over or cancel it. Nothing is deleted. The caller forgets the key only after `closed: true`.
 */
import { errorCode, type Order, type Product } from './logic';

/** What it needs of the server, so a test can stand in for it. */
export interface CloseShopServer {
  listOrders(): Promise<Order[]>;
  listProducts(): Promise<Product[]>;
  takeOffSale(productId: string): Promise<unknown>;
}

export type CloseShopAnswer =
  | { closed: true }
  /** Every product is off sale; these orders are still to be handed over or cancelled. */
  | { closed: false; openOrders: number }
  /** A call failed. `offSale`: at least one product went off sale before that. */
  | { closed: false; error: unknown; offSale: boolean };

/** Orders that somebody at the gym must still hand over or cancel. PURE. */
export function openOrders(orders: readonly Pick<Order, 'status'>[]): number {
  return orders.filter((o) => o.status === 'ordered' || o.status === 'ready').length;
}

/** Another tab can put a product back on sale in between: the list is read again until nothing is on sale, this many times. */
const ROUNDS = 3;

/** Closes the shop on the server. Never throws: a failed call comes back as `error`, and the shop is still connected. */
export async function closeShop(server: CloseShopServer): Promise<CloseShopAnswer> {
  let offSale = false;
  try {
    for (let round = 0; ; round += 1) {
      const onSale = (await server.listProducts()).filter((p) => p.active);
      if (onSale.length === 0) break;
      if (round === ROUNDS) throw new Error('closeShop: products come back on sale');
      for (const p of onSale) {
        try {
          await server.takeOffSale(p.productId);
          offSale = true;
        } catch (e) {
          // Deleted a moment ago: it is off sale too.
          if (errorCode(e) !== 'GONE') throw e;
        }
      }
    }
    // An order holds its products while it is written, so an order that was on its way is in this list, and no later one can come.
    const open = openOrders(await server.listOrders());
    return open > 0 ? { closed: false, openOrders: open } : { closed: true };
  } catch (error) {
    // BAD_KEY: the server does not know this shop's key any more, so there is nothing that this browser could close.
    if (errorCode(error) === 'BAD_KEY') return { closed: true };
    return { closed: false, error, offSale };
  }
}

/** Why the shop is not disconnected yet, and what to do. PURE. */
export function stillOpenWords(n: number): string {
  return n === 1
    ? 'Your products are off sale now, so no new order can come in. 1 order is still open. Hand it over or cancel it in Shop, then tap “Disconnect the shop” again. To keep the shop, put the products back on sale in Shop.'
    : `Your products are off sale now, so no new order can come in. ${n} orders are still open. Hand them over or cancel them in Shop, then tap “Disconnect the shop” again. To keep the shop, put the products back on sale in Shop.`;
}

/** After the reason of a failed call, when part of the work is done. */
export const PART_OFF_SALE = 'Some products are off sale already. Tap “Disconnect” again to finish, or put them back on sale in Shop.';
