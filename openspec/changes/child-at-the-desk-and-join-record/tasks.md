# Tasks (webapp, database, docs)

- [ ] 1.1 `apps/dashboard/src/crm/logic/guardian.ts`, `apps/dashboard/src/crm/types.ts`, `apps/dashboard/test/crm/guardian.test.ts`: A1 and A3. Test first: 17 years 364 days, the 18th birthday, 29 Feb, no date, a wrong date, each row of the table in A1. Proof: red, then green.
- [ ] 1.2 `apps/dashboard/src/crm/ui/forms/MemberFormSheet.tsx`, `apps/dashboard/src/crm/lang/hinglish.ts`, `apps/dashboard/e2e/r978-uat.spec.mjs`: A2 and A4. The browser test: a child without a name is not saved, the box is marked, and a wrong mobile number is marked at the same time; with a name it is saved with name, day and staff name; the date changed to an adult one: the box goes; an old child is edited and saved with an empty box; "Same person": no box; 360 wide, both languages. Pictures `r1244-01` to `r1244-04`.
- [ ] 1.3 `apps/dashboard/src/crm/logic/importMembers.ts`, `apps/dashboard/src/crm/ui/screens/ImportMembers.tsx`, `apps/dashboard/test/crm/importMembers.test.ts`: A5. Proof: 0, 1 and 3 children; a child on two rows counts once; an old member whose empty date is filled counts; no row is refused for age.
- [ ] 1.4 `apps/dashboard/src/crm/logic/gymExport.ts`, `apps/dashboard/src/crm/ui/screens/MemberDetail.tsx`, `apps/dashboard/test/crm/gymExport.test.ts`: A6 and A7. The line on the member's page is in picture `r1244-04`.
- [ ] 1.5 `supabase/migrations/0194_join_record_12_months.sql`, `supabase/tests/0194_join_record_12_months.sql`: B1 and B2. Proof: the "database" job says RESULT PASS; the test is red without the file.
- [ ] 1.6 `docs/legal/privacy.body.html`, `docs/legal/privacy-hi.body.html`, `docs/legal/data-agreement.body.html`, `docs/legal/data-flows.json`, `apps/dashboard/public/privacy.html`, `apps/dashboard/public/data-agreement.html` (both built by `python scripts/legal_pages.py`): C1 to C11. Proof: `python scripts/legal_pages.py --check`, `apps/dashboard/test/crm/legalPages.test.ts`, `apps/dashboard/test/crm/privacyDeleteWords.test.ts`, `apps/dashboard/test/legal/dataFlows.test.ts`, `apps/mobile/test/shop/termsReask.test.ts`.
- [ ] 1.7 `apps/dashboard/src/crm/logic/whatsNew.ts` (pending entry), `deploy/panel/helpArticles.js`: "How to add a member under 18", 3 sentences. Proof: `node scripts/ci/help_coverage.mjs` and `apps/dashboard/test/crm/whatsNew.test.ts`.
- [ ] 1.8 `docs/changes/R-1244.json`, `docs/system-map/features.json`: the card and the map row of "Add member". Proof: `python scripts/ci/card_check.py` and `python scripts/ci/system_map.py`.
- [ ] 2.1 `docs/release/live-db.json`: 0194 live after the owner's yes that names it; read back the function, its rights and the rule row. Then the panel deploy. Proof: the read-back in `docs/qa/live-db-changes.txt` and the version page.

No change in `.github`, `scripts`, `apps/hq` or `apps/mobile`.

## Open from build

None.
