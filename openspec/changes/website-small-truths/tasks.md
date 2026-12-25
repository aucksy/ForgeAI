# Tasks (apps/dashboard, apps/hq, deploy/panel, deploy/hq, docs/legal)

- [x] 1.1 `docs/legal/terms.body.html` and `apps/dashboard/public/terms.html`: section 3 points to section 3a; the date and the line "What changed". Proof: `apps/dashboard/test/crm/accessWords.test.ts`.
- [x] 1.2 `apps/dashboard/public/home/index.html`: the link preview says "Pro adds your shop".
- [x] 1.3 `apps/dashboard/public/home/home.js`, `deploy/panel/leads.js`, `apps/hq/public/logic.js`, `apps/hq/public/app.js`: the pamphlet in a demo request. Proof: `apps/dashboard/e2e/landing-lead.spec.mjs` L6 (6 cases), `deploy/panel/leads.test.mjs`, `apps/hq/test/logic.test.mjs`.
- [x] 1.4 `deploy/panel/helpArticles.js`: 7 articles come out of hiding, with checked words. Proof: `deploy/panel/helpArticles.test.mjs`.
- [x] 1.5 `deploy/panel/helpArticles.test.mjs`: the lock on hidden articles. `deploy/hq/english.test.mjs`: the limit 9,500.
- [x] 1.6 `docs/changes/R-1248.json`; a fresh reader; the finds are answered in `review.md`.

- [x] 1.9 `scripts/ci/ci_scope.py`: a push that changes only `docs/release/live-db.json` runs the help test too. `docs/ios/PARITY.yaml`: the Android-only call `installReferrerAnswer` stands in the list. Proof: `scripts/ci/ci_scope.py --guard` and `scripts/ci/test_ios_parity.py` green.

## Live (waits for his own yes)

- [ ] 2.1 `deploy/panel/wrangler.jsonc` and `deploy/hq/wrangler.jsonc`: one panel deploy and one HQ deploy; nothing in the files changes. Before it, read by function name only that 0070 and 0167 are live. Proof: the live terms, the live preview line and one live help article read.

## Open from build

None.
