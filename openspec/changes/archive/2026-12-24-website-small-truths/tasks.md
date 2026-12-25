# Tasks (apps/dashboard, apps/hq, deploy/panel, deploy/hq, docs/legal)

- [x] 1.1 `docs/legal/terms.body.html` and `apps/dashboard/public/terms.html`: section 3 points to section 3a; the date and the line "What changed". Proof: `apps/dashboard/test/crm/accessWords.test.ts`.
- [x] 1.2 `apps/dashboard/public/home/index.html`: the link preview says "Pro adds your shop".
- [x] 1.3 `apps/dashboard/public/home/home.js`, `deploy/panel/leads.js`, `apps/hq/public/logic.js`, `apps/hq/public/app.js`: the pamphlet in a demo request. Proof: `apps/dashboard/e2e/landing-lead.spec.mjs` L6 (6 cases), `deploy/panel/leads.test.mjs`, `apps/hq/test/logic.test.mjs`.
- [x] 1.4 `deploy/panel/helpArticles.js`: 7 articles come out of hiding, with checked words. Proof: `deploy/panel/helpArticles.test.mjs`.
- [x] 1.5 `deploy/panel/helpArticles.test.mjs`: the lock on hidden articles. `deploy/hq/english.test.mjs`: the limit 9,500.
- [x] 1.6 `docs/changes/R-1248.json`; a fresh reader; the finds are answered in `review.md`.

- [x] 1.9 `scripts/ci/ci_scope.py`: a push that changes only `docs/release/live-db.json` runs the help test too. `docs/ios/PARITY.yaml`: the Android-only call `installReferrerAnswer` stands in the list. Proof: `scripts/ci/ci_scope.py --guard` and `scripts/ci/test_ios_parity.py` green.

## Live (waits for his own yes)

- [x] 2.1 `deploy/panel/wrangler.jsonc` and `deploy/hq/wrangler.jsonc`: one panel deploy and one HQ deploy; nothing in the files changes. Before it, read by function name only that 0070 and 0167 are live. Proof: 24 Dec 2026, 23:50 IST: the live terms point to section 3a and name the watch app; the live preview line ends with "Pro adds your shop."; the 7 help articles are in the live panel, version 551671e4-f404-4f1f-af62-d79510a303a4 from commit e2bd76001 (read in the commit, because the help has no page to open and a question would write a row). HQ: version dffaea52-c7e0-4155-b694-072eea0829c1, 23:28.

## Open from build

None.
