# Design

A1. `apps/dashboard/src/crm/logic/importIds.ts`: digits of every common script count as 0-9 (one letter for one letter). Between the groups of four there can be up to three spaces, dashes of any length or marks that nobody sees. A dot, a slash, a comma or a low line counts when it is the same mark two times. A receipt of a year and fees stay (`receiptOrFees`): three round amounts; two years that follow each other at the start; with a mark, a year at the start, two round amounts, or three groups that end in 0. The check digit and the "91 + mobile" rule stay. PAN: also with a space or a dash between, then only in capitals and with the P of a person as 4th letter.
A2. Same file, `scrubIds`: when three groups are no Aadhaar number, it looks again from the next group ("1500 2345 6789 0124").
A3. `apps/dashboard/src/crm/logic/importMembers.ts`, `skippedRowsCsv`: "[ID number removed]" stands in the place of a number, in a cell, in a text and in the header row; a column that the screen calls "ID numbers" is not copied at all, so a number with a typing error does not slip out. A file like this, imported again, still has that column left out. All other cells stay as they were.
A4. Same file: the text next to the mobile is cleaned before it is split; the name of a kept column is cleaned too.
A5. `apps/dashboard/src/crm/logic/aiImport.ts` and `deploy/panel/aiMatch.js`: the PAN rule of A1 for what the AI is shown; a run of digits holds marks that nobody sees; three groups of four with commas, low lines or long dashes are hidden too, and a mobile with a long dash. Dates and fees with a long dash or commas stay.
A6. `skippedRowsCsv`: the reason is cleaned like a cell. PAN with a gap: dashes of any length, a dot or a slash; four digits that are an amount or a year ("STEPS 8000 A DAY", "DEEPA/1500/M") are no PAN.
B1. `apps/dashboard/src/crm/ui/DeskCameraSheet.tsx`, `apps/dashboard/src/crm/ui/forms/MemberFormSheet.tsx`: the photo words.
B2. `docs/legal/data-agreement.body.html` (page built with `python scripts/legal_pages.py`), `apps/dashboard/public/delete-account.html`, `branding/mettleup/store/listing-draft.txt`: the lines of the table in proposal.md. The agreement's version does not change.

## What the person at the import sees

| State | Words |
|---|---|
| A whole column of ID numbers, in any of these ways | "left out" on the screen, as today |
| One number inside a note, an address, a name | the row says "An Aadhaar or PAN number was left out. ID numbers are never imported.", as today |
| A row that is fixed on the screen, or the same file a second time | the same rule again |
| A long number that is no Aadhaar (a mobile, an amount, a date) | stays as it was typed |

About 1 in 10 of the other numbers written as 4-4-4 passes the check digit by chance. Then it is cut out too, and the row says so. That was so before; with dots and slashes, years and round amounts are left alone.

## Who sees what

| Who | Sees |
|---|---|
| Owner and desk, import | as in the table above |
| Owner and desk, photo | the new line under the camera and in the form |
| Member | the short notice only where the gym gives it to them |
| Trainer, HQ | no change |

## Other side

| One side | The other side |
|---|---|
| The gym imports its old list | our server gets no ID number that the rule knows; the AI step hid each Aadhaar number before too, and now also a PAN with a space |
| A gym copies the short notice | its members read where the backup copies are |

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| Import members from Excel | none for a file without ID numbers | still works: importing members from Excel (`apps/dashboard/test/crm/importFixtures.test.ts`) |
| Download skipped rows | none for a file without ID numbers | still works: the file of skipped rows (`apps/dashboard/test/crm/importMembers.test.ts`) |
| AI matches the columns | none | still works: AI matches the columns (`apps/dashboard/test/crm/aiImport.test.ts`) |
| Take a member's photo at the desk | none, only the line under the camera | still works: the photo at the desk (`apps/dashboard/test/crm/memberPhoto.test.ts`, `apps/dashboard/e2e/r1082-desk-ask.spec.mjs`) |
| Accept the data agreement | none, the version is the same | still works: the data agreement page (`apps/dashboard/test/crm/legalPages.test.ts`) |
