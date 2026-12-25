# Review by a fresh critic, 24 Dec 2026 (R-1255)

About 320 texts went through the old and the new filter. The number came back right in the answer each time.
**Verdict: not ready to push.** Finds 1 to 5 are new faults of this change. Find 6 is older.
In the table, `⏎` is a line break.

| # | How serious | Exact text | What happens | What should happen |
|---|---|---|---|---|
| 1 | serious, new | `98765 63210⏎⏎98111 22233`; the same with two spaces, " - ", " – " or a Windows line break between the two mobiles; `98765 63210 - 75250 paid` | The end of one number joins with the start of the next: `98765 [PHONE_1] 22233`. Half of each mobile goes out. In the last text the amount is hidden too. The old filter hid these mobiles fully. It happens when the second half of the first mobile starts with 6 to 9. | `[PHONE_1]⏎⏎[PHONE_2]`; `[PHONE_1] - 75250 paid` |
| 2 | serious, new | `987 654 3210, 4999, 2499`; also with line breaks or " / "; `022-2345 6789⏎2499⏎4999` | `987 654 [ID_1]`: 6 digits of the mobile go out and both fees are hidden. The old filter was right. | `[PHONE_1], 4999, 2499` |
| 3 | serious, new | `Plans are 2499, 4999, 8999`; `2999/5499/7999 for 1/3/6 months`; `fees 2499 - 4999 - 8999`; `2499⏎4999⏎8999`; `7999, 5999, 3999`; `member ids 3012, 3013, 3014`; `fees २४९९, ४९९९, ८९९९` | The whole list becomes `[ID_1]`. Fees that end in 99 are the most usual ones in a gym. The AI cannot see one price. The old filter kept all of these. | Stay as written |
| 4 | serious, new | `2345–6789–0124⏎3456–7890–1235`; also with a comma or a space between the two numbers | Only the first Aadhaar is hidden. The second goes out in full, because the rule takes its first four digits as a possible fourth card group and does not look at them again. The old filter hid neither. | `[ID_1]⏎[ID_2]` |
| 5 | serious, new | `DEEPA 1499 a month`; `Deepa 1250 F`; `Happy 1999 a year`; `steps 7550 a day`; `Kalpa 2499 x 2`; `Deepa⏎4999⏎A` | A name and its fee are taken for a PAN: `[ID_1] month`. | Stay as written |
| 6 | serious, older than this change | `Fees: 100 101 102 ...` (short numbers with one space between them) | Very slow: 600 characters 0.3 s, 1,200 characters 2.5 s, 1,600 characters 5.8 s. Help accepts 2,000 characters, so one message can hold the server for many seconds. The old filter is as slow. | A few milliseconds |
| 7 | small, new | `collection 65230⏎⏎72450`; `income 85250⏎91340` with a Windows line break; `65230  72450` | Two amounts become one `[PHONE_1]`. The plan accepts this for a range with a dash, but not for two lines. | Stay as written |
| 8 | small, still missed | `098765–43210`; `987–654–3210`; `022–2345–6789`; `98765/43210`; `98765, 43210`; `98765⇥43210` (a tab); `+91 (98765) 43210`; `4500,98765–43210`; `98765–43210-3 months` | The number goes out as typed, as before. | `[PHONE_1]` |
| 9 | small, still missed | `2345–6789 0124`; `2345 6789–0124`; `2340–6780–0120`; `2017–6789–0124`; four spaces between the groups; `ABCPE 1200 F`; `ABCPE 2045 F`; `3782–822463–10005` (Amex card) | The number goes out as typed, as before. | `[ID_1]` |
| 10 | small, new | `4111–1111–1111–1112` (a card with one wrong digit); `5010–0123–4567–89` (an account) | `[ID_1]–1112`, `[ID_1]–89`: the last digits go out. | The whole number hidden |

## Speed, 100,000 characters, new filter

| Shape | Time |
|---|---|
| digits only | 38 ms |
| groups of 4 with one space, two spaces, long dashes | 78, 51, 87 ms |
| groups of 5 with one space | 53 ms |
| letters, dashes, spaces | 10, 5, 5 ms |
| mixed chat text | 76 ms |
| "1,1,1,..." | 121 ms |
| "1 1 1 ...", "500 500 ...", dates with one space | more than 6 s, stopped (find 6) |
| 9,000 different mobiles, one on each line | more than 6 s, stopped (20,000 characters: 0.4 s) |

The new patterns are fast, and the slow email rule is repaired: 60,000 letters took 8.8 s with the old file, and 100,000 take 10 ms now.

## Claims in the plan that the code does not keep

- Spec and design: "fees stay". Not when they end in 99 or 50 (find 3).
- Design D3: "nothing changes" for numbers with one plain space. It does (finds 1 and 2).
- Design: "Wrong decisions cost little". The person sees the original, but the AI answers without the price.
- Spec: hidden "in each usual way of writing". Finds 4, 8 and 9 are usual ways.
- Proposal, "the price": it names only a range of two amounts. Lists of three fees are not named.
- Proposal and tasks: "17 texts that stay". The test has 15.
- Task 1.1, "9 of 9 on the laptop": not confirmed. The test file does not start in this folder (the package `@anthropic-ai/sdk` is not installed).

## Suggested repair

1. Run the old digit rule first, and the two wide rules only on what is left. This is for finds 1 and 2.
2. No line break inside a wide gap. This is for the line-break cases in finds 1, 2, 3, 5 and 7.
3. For three groups of four, ask for the right Aadhaar check digit, as the import does (`verhoeffValid`). Then about 9 of 10 fee lists stay. The made-up numbers in the tests must then have a right check digit.
4. When the fourth group is not part of a card, look at it again as the start of the next number (find 4).
5. A PAN with gaps only in capitals, as in `importIds.ts`, and never when the last letter is a word such as "a". `DEEPA 1250 F` still needs a decision.
6. In `hideRun`, try at most 5 pieces from each start: no accepted shape with a mobile, an Aadhaar or a card of 16 digits is longer (find 6).
7. Put each text of finds 1 to 7 in the test.

## Answers, 24 Dec 2026 23:45 IST

| Find | Answer |
|---|---|
| 1, 2, 4, 7 | Repaired: no line break in a gap; the old digit rule runs before the mobiles with a wide gap; a number that touches another one with a dash is not cut. Test: 36 pairs side by side. |
| 3 | Repaired: the Aadhaar check digit, and fees that end in 99. 20,000 made-up lists of three fees: none hidden. |
| 5 | Repaired: capitals only, a list of names, and no DAY, WEEK, MONTH, YEAR after it. DECIDED: "DEEPA 1250 F" stays. |
| 6 | Repaired: at most 5 pieces for one number. The 9,000 mobiles are repaired too. |
| 8, 9 | Repaired for `098765–43210`, `987–654–3210`, `98765/43210`, the tab, `2345–6789 0124`, `2345 6789–0124`, `ABCPE 1200 F`, `ABCPE 2045 F`, `98765–43210-3 months`. The others stand in the design as not known. |
| 10 | Repaired for the card. The account of 14 digits with long dashes goes out as before; it is in the design. |

A random trial after the repair, 20,000 rounds: 1 mobile and 153 Aadhaar numbers with wide gaps looked like fees or years and stayed; none went out in part. The claims of the plan are corrected.
