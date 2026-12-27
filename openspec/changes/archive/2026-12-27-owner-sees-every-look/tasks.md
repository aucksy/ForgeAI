# Tasks (apps/dashboard, deploy/panel)

- [x] 1.1 `apps/dashboard/src/crm/auth/hqAccess.ts`: one list by time, the limit, the year and midnight. Test: `apps/dashboard/test/crm/hqAccess.test.ts`; `apps/dashboard/test/crm/trial.test.ts` has a fixed date.
- [x] 1.2 `apps/dashboard/src/crm/ui/ForgeAccessCard.tsx`: the words, "Loading…", "Try again". Test: `apps/dashboard/test/crm/accessWords.test.ts`.
- [x] 1.3 `apps/dashboard/src/crm/lang/hinglish.ts`. Test: `apps/dashboard/test/crm/hinglish.test.ts` holds every word of the card.
- [x] 1.4 `deploy/panel/helpArticles.js`: one line of "Change your gym details and admin settings". Test: `deploy/panel/helpArticles.test.mjs`.
- [x] 1.5 `apps/dashboard/e2e/forgeaccess.spec.mjs`: the empty words in J51a; J51c (a failed read, one list, Hinglish) and J51d (no support look, the limit) and J51e (a failed second read). `apps/dashboard/e2e/r449-uat.spec.mjs`: the empty words.
- [x] 1.6 `docs/changes/R-1250.json`, three rows of `docs/system-map/features.json`, `review.md`.
- [x] 1.7 A fresh reader read this smaller version; the finds are answered in `review.md`.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 1.8 Push to a land/ branch; GitHub Actions is green: 1.1 to 1.5 and the "still works" tests.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 1.9 The pictures r1250-01 to r1250-05 of `apps/dashboard/e2e/forgeaccess.spec.mjs` (360 wide; dark, light, Hinglish, no support look) are read.

## Live

- [x] (closed 27 Dec 2026, see "Live" in verify.md) 2.1 `apps/dashboard/src/crm/logic/whatsNew.ts`, before the panel deploy: this line goes into ADMIN_NEWS, with the button "Open Help and feedback" to /feedback. Test: `apps/dashboard/test/crm/whatsNew.test.ts`. The line:
  "Owners: “MettleUp access” now says exactly which looks at your records it lists, and which it does not."
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 2.2 `deploy/panel/wrangler.jsonc`: the panel deploy; nothing in the file changes. Proof: the card of a test gym read live, with date and time.

## Not in this change

- The data agreement (`apps/dashboard/public/data-agreement.html`), part 4, and the privacy notice (`apps/dashboard/public/privacy.html`) get their own change. A new version asks every owner to accept again, so it is joined with the other open legal words.
- The full list of reads and changes made without support access waits for R-1262 (`deploy/hq/readLog.js`).

## Open from build

None.
