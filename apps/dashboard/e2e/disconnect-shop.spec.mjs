// R-1365 (openspec disconnect-closes-the-shop, audit C-14): a gym kept in one browser that turned the shop on, then disconnects
// it. The shop must be closed on the server first; an open order stops it. On a phone (360 x 800, dark) and a computer.
// Made-up gym only. Pictures go to e2e/.results/uat/shop-off-*.png (CI keeps them as "dashboard-uat-pictures").
import { mkdirSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { NOW, Refusal, addMember, addPlan, browserOnlyGym, expectFitsPhone, openSettings, see, sell, sheet } from './support.mjs';

const DIR = 'e2e/.results/uat';
mkdirSync(DIR, { recursive: true });
test.describe.configure({ timeout: 180_000 });

const LOOKS = [
  { size: 'phone', width: 360, height: 800 },
  { size: 'computer', width: 1280, height: 900 },
];
const at = NOW.toISOString();
const order = (n, status) => ({
  order_id: `order-${n}`, order_no: n, member_name: 'Asha Verma', lines: [{ productId: 'p-1', optionId: null, name: 'Shaker bottle', qty: 1, unitPriceP: 45_000 }],
  total_p: 45_000, status, cancelled_by: null, created_at: at, updated_at: at,
});
const onSale = (server) => server.products.filter((p) => p.active).length;
/** The gym's own records in this browser: they must be the same before and after. */
const ownRecords = (page) =>
  page.evaluate(() => {
    const { members, plans, memberships, payments, visits } = JSON.parse(localStorage.getItem('forgeai-crm-v1')).snapshot;
    return { members, plans, memberships, payments, visits };
  });
const keyKept = (page) => page.evaluate(() => localStorage.getItem('forgeai.cloudGym.v1') !== null);

for (const look of LOOKS) {
  test(`R-1365 ${look.size}: disconnect waits for an open order, then closes the shop on the server`, async ({ page }) => {
    const server = await browserOnlyGym(page);
    await addPlan(page, { name: 'Monthly', price: '1500' });
    await addMember(page, { name: 'Asha Verma', phone: '98290 11111' });
    await sell(page, { received: '500' });
    await page.getByRole('main').getByRole('button', { name: 'Check in', exact: true }).first().tap();
    await expect.poll(async () => (await ownRecords(page)).visits.length).toBe(1);
    const before = await ownRecords(page);
    expect([before.members.length, before.memberships.length, before.payments.length]).toEqual([1, 1, 1]);
    expect(before.plans.map((p) => p.name)).toContain('Monthly');
    let cut = true;
    let orders = [order(1, 'ordered'), order(2, 'collected')];
    const base = server.answer.bind(server);
    server.answer = (fn, args) => {
      if (fn === 'owner_orders') return orders;
      if (fn === 'owner_set_product_active' && cut && args.p_product !== server.products[0].product_id) throw new Refusal('Failed to fetch');
      return base(fn, args);
    };
    await openSettings(page, 'Member app');
    await page.getByRole('button', { name: 'Turn on the shop' }).click();
    await see(page.getByLabel('Gym code Q A 0 0 0 1'));
    const shot = async (name) => {
      await expectFitsPhone(page, `(${name})`);
      await page.screenshot({ path: `${DIR}/shop-off-${look.size}-${name}.png`, animations: 'disabled' });
    };

    // The internet goes after the first product: a part is done, the shop is still connected, and the box says both.
    const all = onSale(server);
    expect(all).toBeGreaterThan(1);
    await openSettings(page, 'Sign-in & data');
    await page.setViewportSize({ width: look.width, height: look.height });
    await page.getByRole('button', { name: 'Disconnect the shop' }).click();
    const box = sheet(page, 'Disconnect the shop?');
    await expect(box).toContainText('After you disconnect, members can’t order from this shop.');
    await shot('ask');
    await box.getByTestId('settings-confirm-yes').click();
    await expect(box.getByRole('alert')).toHaveText(
      'Can’t reach the internet. Check the connection and try again. Some products are off sale already. Tap “Disconnect” again to finish, or put them back on sale in Shop.',
    );
    expect(onSale(server)).toBe(all - 1);
    expect(await keyKept(page)).toBe(true);
    await shot('half');

    // Internet again, and an order is open: all products are off sale, and the shop stays connected.
    cut = false;
    await box.getByTestId('settings-confirm-yes').click();
    await expect(box.getByRole('alert')).toHaveText(
      'Your products are off sale now, so no new order can come in. 1 order is still open. Hand it over or cancel it in Shop, then tap “Disconnect the shop” again. To keep the shop, put the products back on sale in Shop.',
    );
    expect(onSale(server)).toBe(0);
    expect(await keyKept(page)).toBe(true);
    await shot('open-order');

    // Handed over: now the browser forgets the shop.
    orders = [order(1, 'collected'), order(2, 'collected')];
    await box.getByTestId('settings-confirm-yes').click();
    await see(page.getByText('Shop disconnected. Members can’t order from it. Your members and payments are still here.'));
    expect(await keyKept(page)).toBe(false);
    await expect(page.getByRole('button', { name: 'Disconnect the shop' })).toHaveCount(0);
    expect(await ownRecords(page), 'the members, plans, payments and visits are the same').toEqual(before);
    await shot('done');
  });
}
