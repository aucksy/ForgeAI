# Verify: id-numbers-stay-out (R-1241)

24 Dec 2026, evening. Each named test was opened and read. Not live yet: task 2.1 is the look on the live panel.

Short names for the proof:

- **AI** = `apps/dashboard/test/crm/aiImport.test.ts`
- **IM** = `apps/dashboard/test/crm/importMembers.test.ts`
- **FX** = `apps/dashboard/test/crm/importFixtures.test.ts`
- **LP** = `apps/dashboard/test/crm/legalPages.test.ts`
- **AM** = `deploy/panel/aiMatch.test.mjs`
- **CI**: these tests are part of ci.yml. This page came to main through `land/id-numbers-2`, and the robot lets a commit onto main only when its own CI run is green. The first build of this change was green in run 51594363023 (main, ef4910616).

## Scenarios

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | Hindi digits | apps/dashboard/test/crm/aiImport.test.ts "R-1241 an Aadhaar number written with %s is an ID number too" (Hindi digits, and in one piece) and "the import never brings an ID number in, whatever column it was pointed at" (the row says so) | PASS |
| 2 | dots or slashes | apps/dashboard/test/crm/aiImport.test.ts "R-1241 an Aadhaar number written with %s is an ID number too" (dots, slashes, slashes with spaces, a last group like a year) | PASS |
| 3 | long dashes, commas or low lines | apps/dashboard/test/crm/aiImport.test.ts "R-1241 the AI never sees an ID number with long dashes, commas or low lines; dates with a long dash stay" and "R-1241 a PAN with spaces, a dash or Hindi digits is cut out too, and the AI never sees it"; deploy/panel/aiMatch.test.mjs for the copy on the server | PASS |
| 4 | right after another number | apps/dashboard/test/crm/aiImport.test.ts "R-1241 an ID number right after another number is found; other numbers stay as they were typed" | PASS |
| 5 | a row that was fixed on the screen | apps/dashboard/test/crm/aiImport.test.ts "R-1241 a row that was fixed on the screen, and the same file a second time, bring no ID number in" | PASS |
| 6 | the file of skipped rows | apps/dashboard/test/crm/importMembers.test.ts "R-1241 never copies an ID number: not from a cell, not from a text, not from the header row, and an ID column not at all" (with the reason that quotes a number) | PASS |
| 7 | a column of ID numbers with a typing error in it | apps/dashboard/test/crm/importMembers.test.ts, the same test, number 2345 6789 0125 | PASS |
| 8 | PAN with a space | apps/dashboard/test/crm/aiImport.test.ts "R-1241 a PAN with spaces, a dash or Hindi digits is cut out too, and the AI never sees it" | PASS |
| 9 | a receipt number or fees that look alike | apps/dashboard/test/crm/aiImport.test.ts "R-1241 an ID number right after another number is found; other numbers stay as they were typed", the list `keep` | PASS |
| 10 | other long numbers | apps/dashboard/test/crm/aiImport.test.ts, the same list `keep`: mobiles, dates, amounts | PASS |
| 11 | still works: importing members from Excel | apps/dashboard/test/crm/importFixtures.test.ts, all example files | PASS |
| 12 | still works: AI matches the columns | apps/dashboard/test/crm/aiImport.test.ts "masks mobiles, Aadhaar, emails and PAN; keeps dates, money and names"; deploy/panel/aiMatch.test.mjs, the test of the same name | PASS |
| 13 | still works: the photo at the desk | apps/dashboard/test/crm/memberPhoto.test.ts; the change touched only one line of words on that sheet | PASS |
| 14 | still works: the data agreement page | apps/dashboard/test/crm/legalPages.test.ts and apps/dashboard/e2e/terms.spec.mjs J74, J75: the version of the agreement is the same, so nobody is asked again | PASS |
| 15 | still works: the file of skipped rows | apps/dashboard/test/crm/importMembers.test.ts: the first line starts with "Row,Why skipped,Name,Mobile" | PASS |
| 16 | the photo at the desk | apps/dashboard/test/crm/legalPages.test.ts "R-1241: the desk photo, the delete page and the short notice say where records are kept and who sees a photo" | PASS |
| 17 | a person who never signed in | apps/dashboard/test/crm/legalPages.test.ts, the same test | PASS |
| 18 | the short notice for members | apps/dashboard/test/crm/legalPages.test.ts, the same test | PASS |

18 PASS. After the panel deploy: task 2.1, one import in the test gym with a made-up number.

## Live

24 Dec 2026, 23:16 IST, in the test gym with a made-up file: the ID column is not taken, and each of 3 rows says that an ID number was left out. Nothing was saved, so the words in the saved note were not seen live; the tests prove them.
