# Tasks: folded-news (R-1393)

## 1. Tests first
- [x] 1.1 apps/dashboard/e2e/folded-news.spec.mjs: each scenario of the spec, at 360 dark and 1280, with pictures. Proof: red on the old code by its words, green in the try-out.
- [x] 1.2 apps/dashboard/e2e/whatsnew.spec.mjs: J148 and J149 follow (a dot, not a number; the line opens first). Proof: the try-out.

## 2. Build
- [x] 2.1 apps/dashboard/src/crm/ui/WhatsNew.tsx (D1 to D4). Proof: 1.1.
- [x] 2.2 apps/dashboard/src/crm/logic/whatsNew.ts, apps/dashboard/test/crm/whatsNew.test.ts: the count of all updates, and one waiting news line (the last one of its entry). Proof: the unit test (red on the old code: 3, not 5).
- [x] 2.3 deploy/panel/helpArticles.js, apps/dashboard/src/crm/ui/WhatsNew.tsx: the bell's article names the line and its dot. Proof: deploy/panel/helpArticles.test.mjs.

## 3. Check and land
- [x] 3.1 A fresh reader of this plan, openspec/changes/folded-news/review.md. Proof: each point answered there.
- [x] 3.2 Pictures before and after, read with the skills impeccable and ui-ux-pro-max, openspec/changes/folded-news/verify.md. Proof: the list there.
- [x] 3.3 Whole cloud run together with R-1392, openspec/changes/folded-news/verify.md. Proof: run ids there. Done: run 52248669621, green (28 Dec 2026).

## Open from build
