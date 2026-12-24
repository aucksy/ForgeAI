# Tasks

## 1. Admin panel (apps/dashboard)
- [x] 1.1 The X and the "Undo" bar in `src/crm/ui/NeedsYou.tsx`; `CrossMark` exported from `src/crm/ui/BellInbox.tsx`. Proof: test/crm/alertInbox.test.ts (the rules) and e2e/bell-inbox-uat.spec.mjs (the X itself)
- [x] 1.2 `e2e/bell-inbox-uat.spec.mjs`: two tests (phone 360, computer 1280), pictures f588-*.png. Proof: the file
- [x] 1.2a `keepHere`, `canRemoveOnToday` in `src/crm/logic/alertInbox.ts`; `freshInbox`, `setRemoved` in `src/crm/ui/NeedsYou.tsx`. Proof: test/crm/alertInbox.test.ts
- [x] 1.2b The help article `today-page` in `deploy/panel/helpArticles.js` names the X. Proof: `deploy/panel/helpArticles.test.mjs`
- [x] 1.2c `deploy/hq/english.js` `namesFor()`: a name that an article title already says (alone, or in brackets or quotes) is not said again, so the list stays under 9,000 letters with the new help sentence. Proof: `deploy/hq/english.test.mjs`
- [x] 1.3 What's new line `pending-news-line-close`. Proof: test/crm/whatsNew.test.ts

## 2. Proof
- [x] 2.1 Critic; review.md. Proof: review.md
- [x] 2.2 (done in the landing run 51443093033, green; pictures read) Run `.github/workflows/ci.yml` on lab/news-line-close; read the pictures f588-*.png of `e2e/bell-inbox-uat.spec.mjs`. Proof: the run id in `docs/changes/R-1191.json`
- [x] 2.3 (done: on main 2c902beac, 24 Dec 2026) land/ push; the yes line for the live deploy. Proof: the line in READY-FOR-MY-YES.md

## Open from build
