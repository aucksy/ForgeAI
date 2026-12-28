# Design: disconnect-closes-the-shop

**D1. Order of the steps** (`closeShop`): each product that is on sale goes off sale with `owner_set_product_active(false)`; GONE counts as done. The list is read again until nothing is on sale (at most 3 rounds, because another tab can put one back). Then the orders are read; an open one (`ordered` or `ready`) keeps the shop connected.
- Why the orders come last: `member_place_order` holds its products (row lock) until the order is written, and `owner_set_product_active` waits for that lock. So an order that was on its way is written and stands in the list, and a later one is refused with GONE.
- Not one step on the server: a cut in the middle leaves some products off sale and the shop connected. The box says so, and the next tap does the rest.

**D2. The key is forgotten last**, and only after `closed: true`. BAD_KEY (the server does not know this key) counts as closed: this browser can close nothing then. The gym's own record loses the old code (`joinCode: ''`), so the check-in poster page does not show it.

**D3. The box stays open while it works.** Both buttons rest, the cross does nothing, the red button says "Closing the shop…". A problem shows in the box, not behind it.

**Words** (exact):
- Box: "After you disconnect, members can’t order from this shop. You can’t undo this: if you turn the shop on again, you get a new gym code and a new shop. Your members, plans, payments and check-ins stay in this browser. Take down the QR poster with gym code {code}, because it still leads to the old shop."
- Open orders: "Your products are off sale now, so no new order can come in. 1 order is still open. Hand it over or cancel it in Shop, then tap “Disconnect the shop” again." (many: "{n} orders are still open. Hand them over or cancel them in Shop, …")
- A failed call: the known reason, and after it, when a part is done: "Some products are off sale already. Tap “Disconnect” again to finish, or put them back on sale in Shop."
- Done: "Shop disconnected. Members can’t order from it. Your members and payments are still here."

**Traps.** `cloudRef.current` can be null: then nothing happens. `refreshOrders` after a stop, so the order shows in Shop at once.
