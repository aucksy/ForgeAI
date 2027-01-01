# Review

goldfish-critic, 1 Jan 2027, plan version 1: 3 A, 8 B, 1 C. Every point was checked against the code.

| # | Point | Answer |
| --- | --- | --- |
| 1 A | The button goes away on a tab, a filter or a search of the same page | Repaired: table of addresses in D5, one test row each |
| 2 A | One more timer breaks the count of requests | Repaired: no timer any more; the panel asks at a page change |
| 3 A | The builder has no titles and no list of links | Repaired: titles and place of the links in D11; the other 14 are named |
| 4 B | The desk would see videos of work it may not do | Repaired: reminders and workout offer are owner only |
| 5 B | "Nothing moves" is not true for a long name and a small computer | Repaired: round button up to 1100 px; one exception is written down |
| 6 B | The proof for the demo gym could not fail | Repaired: the test looks for the refused line and the button |
| 7 B | Slow net: no button for 15 minutes | Repaired: 20 seconds, then again at each page change |
| 8 B | No names for three groups | Repaired: names in D9 |
| 9 B | The form "Add member" covers the button | Not repaired on purpose, said in D5: a button inside a form could lose typed words |
| 10 B | D1 and D2 did not agree on the name | Repaired: "Help videos" |
| 11 B | Seven lines that a weak reader misreads | Repaired in D10 |
| 12 C | One video, kept answers, the dot | Repaired: D9, D4, task 2.6 |

## Fresh proof round, 1 Jan 2027
A fresh helper proved the 29 scenarios on the build: 28 PASS, 0 FAIL, 1 waited for the whole round (verify.md). It found five weak points that no scenario named.

| # | Point | Answer |
| --- | --- | --- |
| 1 | "See all help videos" landed at the top of the page, with the card closed and far below | Repaired: `/feedback/videos` opens at the card, videos open; browser test at 360 and 1280 px |
| 2 | The AI Assistant page draws its own title, so it had no button | Repaired, browser test at 360 and 1280 px |
| 3 | The pill at 1101 to 1279 px could push the buttons of a page | Repaired: round up to 1279 px; "nothing moves" now also at 1180 px, and for a long name on a computer |
| 4 | One video, but "Help videos" | Repaired: words for one (D10) |
| 5 | The line about the Wi-Fi stands under a long list | Not repaired on purpose: a page has at most five videos, and the list scrolls |
| 6 | The check of the desk on Expenses could not fail | Repaired: the test now has a video for Expenses |
