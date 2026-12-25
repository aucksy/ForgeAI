# Design: more ways of writing in the one AI filter (R-1255)

One file changes: `packages/theme/src/aiPrivacy.ts`. The order in `hideForAi` is: emails, PAN, cards and Aadhaar numbers in groups of four with wide gaps only (`WIDE_CARD`, `WIDE_ID`), the digit runs as before, an Aadhaar with one wide and one plain gap (`MIXED_ID`), mobiles with a wide gap (`WIDE_PHONE`).

A wide gap is a dash of any length with or without spaces, a tab, two or three spaces, a slash, an underscore, a comma, or marks nobody sees. A line break is never a gap: two lines are two numbers.

## Decisions

- D1. PAN: with a gap only in capitals, only when the 4th letter is P (a person), and not for DEEPA, DEEPU, DEEPI, ROOPA, ANUPA, HAPPY and STEPS, or before DAY, WEEK, MONTH and YEAR. So "DEEPA 1250 F" stays and "ABCPE 1200 F" goes.
- D2. An Aadhaar with a wide gap is hidden only with the right check digit (the same sum as in the import, `importIds.ts`). The table stands in this file again, because this file has no imports: the servers and the tests load it directly.
- D3. A card in groups of four with wide gaps: the right card check digit, or dashes or spaces between the groups and no fees or years. So no card with one wrong digit shows its last part.
- D4. The old rule for plain spaces, dashes and dots is the same, but it runs before the mobiles with a wide gap. So two mobiles side by side cannot join.
- D5. Kept as written: the first group is a year (2000 to 2039); all groups end in 0 or 99; two groups end in 00 or 99.
- D6. Mobiles: 5 and 5 with a wide gap, or 3, 3 and 4 with dashes, after an optional 0 or +91. Kept when both halves end in 00 ("65000 – 75000").
- D7. Speed: the email rule starts only at the start of a word; a number has at most 5 pieces; the marks are found in a list, not by a search. A list of 5,000 short numbers and 5,000 mobiles take less than half a second together.

Not known, as before: "+91 (98765) 43210", "98765, 43210", a landline with long dashes, an Amex card with long dashes, four spaces between the groups, an account number of 14 digits with long dashes.

## Impact map

| Touched part | Also used by | Still works | Proof |
|---|---|---|---|
| `packages/theme/src/aiPrivacy.ts` | AI Assistant, Help, the chat on a gym's page, the import's AI step, HQ's English helper | still works: amounts, dates and normal numbers; still works: the number comes back in the answer | `deploy/panel/aiPrivacy.test.mjs` (P1 to P5) |

## Who sees what

| State | What happens |
|---|---|
| A number in the old way of writing | hidden, as before |
| A number with long dashes, wide gaps, slashes or commas | hidden now |
| Fees, years, prices, dates | stay, but two 5-digit amounts from 6 to 9 with a dash and no 00 at the end are hidden |
| The same number two times | one mark for both |
| Offline | no AI request goes out |

## Other side

| Action | Who must know | How and how fast |
|---|---|---|
| A person sends an AI request | nobody | nothing is told; the filter works in the server before the request goes out |
