# Tasks: disconnect-closes-the-shop (R-1365)

## 1. Tests first
- [x] 1.1 apps/dashboard/test/crm/closeShop.test.ts: the order of the steps, an open order, an order at the same moment, a deleted product, no internet, the words, the key last. Proof: red with the old code (no closeShop.ts; `disconnectShop` clears the key first).
- [x] 1.2 apps/dashboard/e2e/disconnect-shop.spec.mjs and `owner_set_product_active` in apps/dashboard/e2e/support.mjs: phone and computer, an open order, a cut in the middle, the end; the other scenarios stand in 1.1, and a refused order in supabase/tests of 0020. Proof: green in the cloud, 4 pictures for each size.

## 2. Build
- [x] 2.1 apps/dashboard/src/crm/shop/closeShop.ts (D1). Proof: 1.1.
- [x] 2.2 apps/dashboard/src/crm/shop/ShopProvider.tsx `disconnectShop` (D2). Proof: 1.1, 1.2.
- [x] 2.3 apps/dashboard/src/crm/ui/screens/Settings.tsx (D3, Words). Proof: 1.2 and its pictures.

## 3. Check and land
- [x] 3.1 Card docs/changes/R-1365.json and row F637 in docs/OWNER-INBOX.md. Proof: scripts/ci/card_check.py, 0 problems.
- [x] 3.2 A fresh critic reads this plan and the code. Proof: review.md.
- [ ] 3.3 Cloud run, pictures read, then land/ together with the next small repairs. Proof: run ids in verify.md.
- [x] 3.4 One line in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md. No live look: no test gym is kept in one browser. Proof: the line.

## Open from build
