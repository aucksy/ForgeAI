/**
 * R-1365 (audit C-14): "Disconnect the shop" closes the shop on the server before this browser forgets it. The old code only
 * forgot the key: members could still order, and nobody at the gym saw the order.
 */
import { describe, expect, it } from 'vitest';

import { closeShop, openOrders, stillOpenWords, type CloseShopServer } from '../../src/crm/shop/closeShop';
import type { Order, OrderStatus, Product } from '../../src/crm/shop/logic';

const order = (n: number, status: OrderStatus) => ({ orderId: `o${n}`, status }) as unknown as Order;
const product = (n: number, active = true) => ({ productId: `p${n}`, active }) as unknown as Product;

/** A shop on the server. `during`: what happens after a product went off sale (another tab, a member's order). */
function shop(products: Product[], orders: Order[], o: { fail?: (id: string) => Error | null; during?: (id: string) => void } = {}) {
  const calls: string[] = [];
  const server: CloseShopServer = {
    listOrders: () => {
      calls.push('orders');
      return Promise.resolve(orders);
    },
    listProducts: () => {
      calls.push('products');
      return Promise.resolve(products.map((p) => ({ ...p })));
    },
    takeOffSale: (id) => {
      calls.push(`off ${id}`);
      const e = o.fail?.(id);
      if (e) return Promise.reject(e);
      const p = products.find((x) => x.productId === id);
      if (p) p.active = false;
      o.during?.(id);
      return Promise.resolve();
    },
  };
  return { server, calls };
}

describe('R-1365: the shop is closed on the server first', () => {
  it('no open order: every product that is on sale goes off sale, and the orders are read after that', async () => {
    const { server, calls } = shop([product(1), product(2, false), product(3)], [order(1, 'collected'), order(2, 'cancelled')]);
    expect(await closeShop(server)).toEqual({ closed: true });
    expect(calls).toEqual(['products', 'off p1', 'off p3', 'products', 'orders']);
  });

  it('open orders keep the shop connected, also one that came in while the products went off sale', async () => {
    const orders = [order(1, 'ready'), order(3, 'collected')];
    const { server } = shop([product(1)], orders, { during: () => orders.push(order(9, 'ordered')) });
    expect(await closeShop(server)).toEqual({ closed: false, openOrders: 2 });
  });

  it('a product that another tab puts back on sale goes off sale too; when it never stops, the shop stays connected', async () => {
    const products = [product(1), product(2)];
    let again = 1;
    const two = shop(products, [], { during: (id) => id === 'p2' && again-- > 0 && (products[0]!.active = true) });
    expect(await closeShop(two.server)).toEqual({ closed: true });
    expect(two.calls.filter((c) => c === 'off p1')).toHaveLength(2);
    const loop = [product(1)];
    expect(await closeShop(shop(loop, [], { during: () => (loop[0]!.active = true) }).server)).toMatchObject({ closed: false, offSale: true });
  });

  it('a cut in the middle says that a part is done, and the next try finishes it', async () => {
    let cut = true;
    const { server } = shop([product(1), product(2)], [], { fail: (id) => (cut && id === 'p2' ? new Error('Failed to fetch') : null) });
    expect(await closeShop(server)).toMatchObject({ closed: false, offSale: true });
    cut = false;
    expect(await closeShop(server)).toEqual({ closed: true });
  });

  it('nothing done yet: offSale is false; a deleted product and an unknown key do not stop it', async () => {
    expect(await closeShop(shop([product(1)], [], { fail: () => new Error('Failed to fetch') }).server)).toMatchObject({ closed: false, offSale: false });
    const products = [product(1), product(2)];
    const gone = shop(products, [], {
      fail: (id) => {
        if (id !== 'p1') return null;
        products.shift();
        return new Error('GONE');
      },
    });
    expect(await closeShop(gone.server)).toEqual({ closed: true });
    expect(await closeShop(shop([product(1)], [], { fail: () => new Error('BAD_KEY') }).server)).toEqual({ closed: true });
  });

  it('the words say how many orders are open and what to do', () => {
    expect(openOrders([{ status: 'ordered' }, { status: 'ready' }, { status: 'collected' }, { status: 'cancelled' }])).toBe(2);
    expect(stillOpenWords(1)).toContain('1 order is still open. Hand it over or cancel it in Shop');
    expect(stillOpenWords(3)).toContain('3 orders are still open. Hand them over or cancel them in Shop');
  });
});
