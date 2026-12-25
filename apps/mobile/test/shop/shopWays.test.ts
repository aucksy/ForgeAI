/**
 * R-1159 (F435): the Gym tab opens on "My gym". The shop's own pages (My orders, the bag, a product) still lead to
 * "Shop": they ask for it, only while the shop is on, and always by the member's id.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { shopPartOn } from '@/shop/gymTab';

const SRC = join(__dirname, '..', '..', 'src');
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8').replace(/\r\n/g, '\n');

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const f = join(dir, n);
    return statSync(f).isDirectory() ? filesUnder(f) : /\.tsx?$/.test(n) ? [f] : [];
  });
}

describe('the shop part is on only with a gym that lists something', () => {
  const link = { memberId: 'm1', memberKey: 'k', gymName: 'Iron House' } as never;
  it('a link and 1 product: on; 0 products or no link: off', () => {
    expect(shopPartOn(link, 1)).toBe(true);
    expect(shopPartOn(link, 0)).toBe(false);
    expect(shopPartOn(null, 1)).toBe(false);
  });
});

describe('My orders asks for Shop', () => {
  const orders = read('shop/OrdersScreen.tsx');
  it('after the saved gym is read, one time for each visit, only with the shop on', () => {
    expect(orders).toContain('if (!hydrated || !link || askedShop.current) return;');
    expect(orders).toContain("if (shopOn) requestGymSection('shop', link.memberId);");
    expect(orders).toContain('[hydrated, link, shopOn]');
  });
  it('no file asks for Shop without a member id', () => {
    for (const f of filesUnder(SRC)) expect(readFileSync(f, 'utf8'), f).not.toMatch(/requestGymSection\('shop'\)/);
  });
});

describe('the ways back from the shop pages', () => {
  it('the bag, a product and My orders go back to Shop, not to the first part', () => {
    for (const f of ['BagScreen.tsx', 'ProductScreen.tsx', 'OrdersScreen.tsx']) {
      const s = read(`shop/${f}`);
      expect(s, f).not.toContain("leave(router, '/shop')");
      expect(s, f).toContain('leaveToShop(router)');
    }
  });
  it('both "Browse the shop" buttons open Shop', () => {
    for (const [f, id] of [['BagScreen.tsx', 'bag-browse-shop'], ['OrdersScreen.tsx', 'orders-browse-shop']]) {
      expect(read(`shop/${f}`), f).toContain(`<GhostButton label="Browse the shop" onPress={() => browseShop(router)} testID="${id}" />`);
    }
  });
  it('the rows of the Gym tab have a hidden name for phone tests', () => {
    const tab = read('shop/ShopScreen.tsx');
    for (const id of ['gym-check-in', 'gym-diet-plan']) expect(tab, id).toContain(`testID="${id}"`);
    expect(tab.match(/<MyOrdersRow count=\{orderCount\} [^\n]*testID="gym-my-orders"/g)).toHaveLength(2);
  });
  it('each way asks before it moves', () => {
    const parts = read('shop/ShopParts.tsx');
    expect(parts).toMatch(/askShopPart\(\);\n\s*router\.replace\('\/shop'\);/);
    expect(parts).toMatch(/askShopPart\(\);\n\s*leave\(router, '\/shop'\);/);
    expect(parts).toContain("if (link && shopPartOn(link, products.length)) requestGymSection('shop', link.memberId);");
  });
});
