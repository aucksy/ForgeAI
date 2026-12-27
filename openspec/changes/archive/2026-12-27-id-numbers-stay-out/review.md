# Reviews

## Critic of the plan and the code (goldfish-critic, 24 Dec 2026, 07:41): HOLD, 9 finds, all answered

| # | Find | Answer |
|---|---|---|
| 1 | A PAN with a space, a dash or Hindi digits is saved, and the AI sees it | Repaired in the import and on both sides of the AI step; with a gap only in capitals and with the P of a person, so "BATCH 2024 B" stays |
| 2 | The header row is never cleaned: without column names, the first member's number is the top line of the file or the name of a detail | Both are cleaned |
| 3 | A number with a typing error in the ID column is copied into the skipped-rows file | The whole column is not copied |
| 4 | Real numbers are cut: "2025/2026/0124", "2345-6789 / 0124" | A dot or slash counts only two times the same, without a year or a round amount. The file says "[ID number removed]", not an empty box |
| 5 | A second number in the mobile box is split before it is cleaned | Cleaned first, and the row says so |
| 6 | Other ways of writing | Digits of every common script, dashes of any length, marks nobody sees. The rule no longer says "however it is written"; a wrong digit inside a note is named as not seen |
| 7 | The delete page is not fully true | It says "your full workout log", and lists what the app sent for the gym, with the times of the privacy notice |
| 8 | The member can see the photo on the card | One sentence more |
| 9 | Gaps in the plan | The 1 in 10 is in the owner summary; tests for the header row, the ID column, receipts and landlines |

The words have no Gemini pass: the key has no credit left (answer 402, 24 Dec).

## Fresh review of the built code (another helper, 24 Dec 2026, 20:43): 3 main finds and 3 wrong cuts, all repaired before the first deploy

| # | Find | Answer |
|---|---|---|
| 10 | The AI step saw "2345–6789–0124" and "ABCPE–1234–F" (long dashes) | Repaired in both copies (`aiImport.ts`, `aiMatch.js`), with tests |
| 11 | A PAN with a long dash, a dot or a slash was saved and copied | Repaired in `importIds.ts` |
| 12 | The reason in the file of skipped rows can quote a number from the branch column | The reason is cleaned |
| 13 | "2345/6789/1904" stayed: the rule for years was too wide | A year counts only as the first group |
| 14 | Good text was cut: "1000 2000 1000 1000", "2025 - 2026 - 0124", "STEPS 8000 A DAY" | Repaired, each is a test now |
| 15 | No test for three of the changed lines of words | `legalPages.test.ts`, "R-1241" |

A second fresh reader read the repair (24 Dec 2026, 21:00, each input run on the old and the new code; no crash, no slower than before, the two copies of the AI mask the same in 200,000 random texts):

| # | Find | Answer |
|---|---|---|
| 16 | The AI no longer saw dates and fees with a long dash ("01–04–2024", "1500–2500") | Repaired: with long dashes only a number of three groups of four, or a mobile, is hidden; tests in both files |
| 17 | Fee, paid and balance with commas or slashes ("3500/1250/2250") could be cut | Repaired: three groups that all end in 0 stay |
| 18 | Names with P as 4th letter and an amount ("DEEPA/1500/M") were cut | Repaired: with a gap, an amount or a year is no PAN |

Known limits, named and not repaired: a PAN with gaps whose four digits look like an amount or a year ("ABCPE 1500 F"); "234567 890124" and "+234567890124"; a PAN with a gap in small letters, or of a company; an old member id with the shape of a PAN (METTL1234A) is cut, as before this change; about 1 in 10 other numbers written as 4-4-4 passes the check digit and is cut, and the row says so. Numbers that were saved before this change are not touched. The owner's AI Assistant has its own filter (`packages/theme/src/aiPrivacy.ts`) that does not know a PAN with a gap: a row of its own.
