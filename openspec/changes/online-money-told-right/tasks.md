# Tasks: online-money-told-right (R-1381)

## 1. Tests first
- [x] 1.1 deploy/panel/payToldRight.test.mjs: two taps (desk, renewal, join), the UPI ID, 60 shop orders, the shop list, and each point of the fresh reader. Proof: 18 of 19 red on the old server text (the 19th guards the retry), 19 green on the new.
- [x] 1.2 apps/dashboard/test/crm/onlineMoneyTold.test.ts: the card's states, one gym key, the receipt line, a new UPI ID is told at once. Proof: the cloud run in verify.md.
- [x] 1.3 apps/dashboard/e2e/online-money-told.spec.mjs: the real screens, phone and computer, owner and staff. Proof: the cloud run in verify.md, 14 pictures read.

## 2. Build
- [x] 2.1 deploy/panel/pay.js, deploy/panel/joinPay.js (D1 to D3). Proof: 1.1, and the 7 old payment test files stay green.
- [x] 2.2 apps/dashboard/src/crm/pay/shopPaid.ts, apps/dashboard/src/crm/pay/paidOnlineJob.tsx, apps/dashboard/src/crm/pay/useDeskPay.ts, apps/dashboard/src/crm/pay/payApi.ts (D2, D3). Proof: 1.2.
- [x] 2.3 apps/dashboard/src/crm/shop/ShopScreen.tsx, apps/dashboard/src/crm/ui/NeedsYou.tsx, apps/dashboard/src/crm/logic/needsYou.ts (D4, D5). Proof: 1.3.
- [x] 2.4 apps/dashboard/src/crm/ui/forms/VoidPaymentSheet.tsx, apps/dashboard/src/crm/pay/payWords.ts, apps/dashboard/src/crm/pay/PaidOnline.tsx, apps/dashboard/src/crm/pay/CollectOnline.tsx, apps/dashboard/src/crm/lang/hinglish.ts (D6). Proof: 1.2, 1.3.

## 3. Check and land
- [x] 3.1 A fresh reader of this plan and the code, openspec/changes/online-money-told-right/review.md. Proof: each point answered there.
- [ ] 3.2 Cloud run and pictures read, then land/, openspec/changes/online-money-told-right/verify.md. Proof: run ids there.
- [ ] 3.3 One line in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md. Proof: the line.
- [ ] 3.4 With the switch of online payments (R-1113): news in apps/dashboard/src/crm/logic/whatsNew.ts and the article "online-payments" in deploy/panel/helpArticles.js. Proof: both in that change.

## Open from build
