# Tasks (docs/legal, apps/dashboard, deploy/panel, supabase)

## 1. Words, version and tests

- [x] 1.1 `docs/legal/data-agreement.body.html`: version 2026-12-24; sections 2, 3, 4, 6, 8, 9, 10, 14 and "What changed". Serves "an owner reads section 4", "an owner reads how to get the data out".
- [x] 1.2 `docs/legal/terms.body.html`: part B, sections 5 and 9, and "What changed".
- [x] 1.3 `docs/legal/privacy.body.html` and `docs/legal/privacy-hi.body.html`: sections 4E, 6 and 10, and the dated line of 27 December 2026 (one line for R-1244 and R-1252). `docs/legal/data-flows.json`: the row `call-me-requests`, and the row `hq-direct-read-log`. Serves "a person reads section 4E of the notice".
- [x] 1.4 `python scripts/legal_pages.py` wrote the pages in `apps/dashboard/public`; `--check` says "same" for each.
- [x] 1.5 `apps/dashboard/src/crm/auth/terms.ts`: `TERMS_VERSION` and the words of the card.
- [x] 1.6 `supabase/migrations/0200_terms_version_2026_12_24.sql`, `supabase/tests/0200_terms_version.sql`; `supabase/tests/0157_terms_version.sql` reads the first 3 versions of the list.
- [x] 1.7 Tests with the new words: `apps/dashboard/test/crm/terms.test.ts`, `apps/dashboard/test/crm/accessWords.test.ts`, `apps/dashboard/e2e/terms.spec.mjs`, `apps/dashboard/e2e/r861-uat.spec.mjs`. `deploy/panel/helpArticles.js`: "an Excel file of your main records". `docs/system-map/features.json`: F-server-506. `docs/changes/R-1252.json`.
- [x] 1.8 A fresh critic read the change; `review.md` holds the 14 finds and their answers.
- [x] 1.9 The download words in each other place: `docs/legal/refund.body.html`, `docs/legal/about.body.html`, `apps/dashboard/public/home/index.html`, `apps/dashboard/src/crm/ui/GymDataActions.tsx`, `apps/dashboard/src/crm/logic/gymExport.ts`, `docs/launch/GYM-DELETE.md`, `docs/launch/WEBSITE-COPY-2026-10-24.md`; the tests that read them: `apps/dashboard/e2e/gymdata.spec.mjs`, `apps/dashboard/e2e/launch-uat.spec.mjs`, `apps/dashboard/e2e/r447-uat.spec.mjs`, `apps/dashboard/e2e/gyms-site-uat.spec.mjs`, `apps/dashboard/test/crm/legalPages.test.ts`.
- [x] 1.10 The hand routine `docs/launch/send-a-gym-its-records.md`.
- [ ] 1.11 Push to a land/ branch; GitHub Actions is green for: the tests of 1.7 and 1.9, `apps/dashboard/test/crm/gymExport.test.ts`, `apps/dashboard/test/crm/privacyDeleteWords.test.ts`, `apps/dashboard/test/legal/dataFlows.test.ts`, `apps/mobile/test/shop/termsReask.test.ts`, `apps/mobile/test/shop/joinSharing.test.ts`, `deploy/panel/helpArticles.test.mjs`, `deploy/hq/english.test.mjs`, and the database tests 0033, 0067, 0157 and 0200.
- [ ] 1.12 The picture `r861-terms-card-after.png` of `apps/dashboard/e2e/r861-uat.spec.mjs` (phone width) is read: the whole card, the tick box and both buttons fit.

## 2. Live (each step waits for the owner's own yes)

- [ ] 2.0 R-1254 (`docs/changes/R-1254.json`) is live first, or goes live together with this change: section 9 of the agreement says that payments to MettleUp are kept after a gym is deleted. Proof: its own dated live read.
- [ ] 2.1 `apps/dashboard/src/crm/logic/whatsNew.ts`, in the commit of the panel deploy: this line goes into ADMIN_NEWS. Test: `apps/dashboard/test/crm/whatsNew.test.ts`. The line:
  "Owners: the terms and the data agreement for gyms have a new version of 24 Dec 2026. It says who can reach your gym's records for work on our servers, and which records you can download. One owner accepts it once for the whole business. Your staff are not asked."
- [ ] 2.2 The database step `supabase/migrations/0200_terms_version_2026_12_24.sql` goes live, before the panel. Proof: a dated live read of the list with 2026-12-24 as its last entry. Then `docs/release/live-db.json` names 0200 with his words.
- [ ] 2.3 `deploy/panel/wrangler.jsonc`: the panel deploy; nothing in the file changes. Proof, with date and time: https://mettleup.fit/data-agreement, https://mettleup.fit/terms and https://mettleup.fit/privacy read live.
- [ ] 2.4 `apps/dashboard/src/crm/auth/TermsGate.tsx` on the live test gym Crispy Curves: the owner sees the card once, accepts, and Settings shows version 2026-12-24; a desk person is not asked. Proof: dated pictures of the card, of Settings and of the desk sign-in.
- [ ] 2.5 `docs/launch/send-a-gym-its-records.md`: the routine is tried once on the test gym Crispy Curves, before 2.3. Proof: the date and the list of files in `verify.md`, without any record in it.
- [ ] 2.6 A fresh agent writes `verify.md`, one row for each scenario. Then the change is archived.

## 3. When the version date is another day

The date must not be later than the live day: the server refuses a later date. An earlier date works. To move it, change all of these together; `python scripts/legal_pages.py` then writes the pages.

| Place | What changes | The test that goes red when it is forgotten |
|---|---|---|
| `apps/dashboard/src/crm/auth/terms.ts` | `TERMS_VERSION`; the card and the tests `terms.test.ts`, `terms.spec.mjs` and `r861-uat.spec.mjs` follow it | `terms.test.ts` |
| `docs/legal/data-agreement.body.html` | "Version", and "Last updated" at the end | `legalPages.test.ts` for "Version"; "Last updated" is read by eye |
| `docs/legal/terms.body.html` | "Last updated" at the top and at the end | none; read by eye |
| `supabase/migrations/0200_terms_version_2026_12_24.sql` | the list, the comments and the file name | `terms.test.ts` for the list |
| `supabase/tests/0200_terms_version.sql` | the list and the new version | the database job |
| The line of 2.1 | the date in the words | none; read by eye |
| `docs/system-map/features.json`, F-server-506 | the date in the name and the file | none; read by eye |

Dates of the pages, not of the version; they move only if the words must carry the live day: the dated line of the notice (`docs/legal/privacy.body.html`, `docs/legal/privacy-hi.body.html`, each at the top and in section 13), "Last updated" in `docs/legal/refund.body.html` and `docs/legal/about.body.html` with `legalPages.test.ts` and `gyms-site-uat.spec.mjs`, and "updated" in `docs/legal/data-flows.json`. "Last updated: 21 Dec 2026" of the notice never moves here.

## Open from build
