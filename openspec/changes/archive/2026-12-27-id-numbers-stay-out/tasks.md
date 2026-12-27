# Tasks (apps/dashboard)

- [x] 1.1 `apps/dashboard/src/crm/logic/importIds.ts`, `apps/dashboard/test/crm/aiImport.test.ts`: design A1, A2. Proof: the test in the cloud (20 examples run on the laptop, all right).
- [x] 1.2 `apps/dashboard/src/crm/logic/importMembers.ts`, `apps/dashboard/src/crm/logic/aiImport.ts`, `deploy/panel/aiMatch.js`, `apps/dashboard/test/crm/importMembers.test.ts`, `deploy/panel/aiMatch.test.mjs`: design A3 to A5. Proof: the test in the cloud.
- [x] 1.3 `apps/dashboard/src/crm/ui/DeskCameraSheet.tsx`, `apps/dashboard/src/crm/ui/forms/MemberFormSheet.tsx`, `docs/legal/data-agreement.body.html`, `apps/dashboard/public/delete-account.html`, `branding/mettleup/store/listing-draft.txt`: the words of design B1 and B2. Proof: `python scripts/legal_pages.py --check` says "same" for each page; pictures of the photo sheet and of the delete page read.
- [x] 1.4 `apps/dashboard/src/crm/logic/whatsNew.ts` (waiting list, `pending-import-id-numbers`), `apps/dashboard/test/crm/whatsNew.test.ts` and `deploy/panel/helpArticles.js` ("Bring in members from Excel or old gym software"). Proof: their tests in the cloud.
- [x] 1.5 `docs/changes/R-1241.json`, `docs/system-map/features.json`. Proof: `python scripts/ci/card_check.py` with 0 problems.
- [x] 1.6 The repairs of the fresh review (`review.md`, 10 to 18): `apps/dashboard/src/crm/logic/importIds.ts`, `apps/dashboard/src/crm/logic/aiImport.ts`, `apps/dashboard/src/crm/logic/importMembers.ts`, `deploy/panel/aiMatch.js`. Proof: `apps/dashboard/test/crm/aiImport.test.ts`, `importMembers.test.ts`, `legalPages.test.ts`, `deploy/panel/aiMatch.test.mjs`.
- [x] 1.7 `apps/dashboard/src/crm/logic/whatsNew.ts`: the line moves into the entry 2026-12-24c. Proof: `apps/dashboard/test/crm/whatsNew.test.ts`.

## Live (his yes: "1A 2A", 24 Dec 2026, 20:44 IST, with a panel deploy)

- [x] (closed 27 Dec 2026, see "Live" in verify.md) 2.1 `apps/dashboard/src/crm/ui/screens/ImportMembers.tsx` on the live panel. Proof: in the test gym a file with an Aadhaar number in Hindi digits (a made-up one) is imported; the member's note says "[ID number removed]".

## Open from build

None.

No change in `.github`, `apps/hq` or `supabase`.
