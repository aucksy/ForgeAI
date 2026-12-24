# Tasks (apps/dashboard, deploy/panel)

- [x] 1.1 `apps/dashboard/public/member-site/index.html`: nine places, English and Hindi. Proof: `apps/dashboard/test/crm/accessWords.test.ts`, block R-1246.
- [x] 1.2 `apps/dashboard/public/home/index.html`: the mark "Pro" at two items of the list. Proof: the same test.
- [x] 1.3 `deploy/panel/paperVisits.js` and one call in `deploy/panel/worker.js`. Proof: `deploy/panel/paperVisits.test.mjs`, 5 tests.
- [x] 1.4 `apps/dashboard/e2e/gyms-site-uat.spec.mjs`: test G7, 360 wide, English and Hindi. Proof: pictures r1246-*, read by me.
- [x] 1.5 `docs/changes/R-1246.json`.
- [x] 1.6 A fresh reader looks at the words and the code; the finds are answered in `review.md`.

## Live (his yes of 24 Dec 2026, 14:18 IST)

- [x] 2.1 `deploy/panel/wrangler.jsonc`: the panel deploy of `deploy/panel/worker.js` and the two pages of 1.1 and 1.2, from the live commit 3358059ff plus this change only; nothing in the file changes. Proof: both live pages read, one counted visit read as a total.

## Open from build

None.
