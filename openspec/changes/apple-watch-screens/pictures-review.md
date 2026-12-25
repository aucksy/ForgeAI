# First real pictures: what a fresh reader found, and what I decided

Pictures: run 51440164358 (Mac, 24 Dec 2026, 05:42 to 06:03, commit 93c4f3715): 37 pages on 40, 46 and 49 mm = 111 pictures, green.
The check in the pictures found 1 fault by itself (W33 on 40 mm) and it caught the page that is wrong on purpose (X01).
Fresh reader (24 Dec 2026, saw only the pictures): 22 points; "Ready to show to the owner: no. Fix 1 and 2 first".
No app code before the owner has seen the pictures (main manager, 24 Dec, 04:32). So these are decisions for the next build step.

| # | Page | Find | P | Decision |
|---|---|---|---|---|
| 1 | W33, 40 mm | The done button is cut at the bottom; the gap above it is almost nothing | P2 | Repair: when the lines above are too tall, the number boxes get one step smaller (48c to 40c), never the gap (owner rule for sizes, 23 Dec). W06 on 40 mm gets the same |
| 2 | W21, D21 Rest over | The old numbers stand between "Set 3 of 4" and the next numbers; no exercise name after a change of exercise | P2 | Repair on both watches together: "Next: set 3 of 4", the numbers, then "Previous workout ..."; the exercise name on top when the exercise changes. On the morning list with a picture, because the owner knows this page |
| 3 | W13 to W18 | "Next: ... ›" does not say that a tap ends the rest | P4 | Stays: the owner chose this lower part (choice A of F378) and took Skip away himself |
| 4 | D13 | The ring and the countdown do not agree | none | Test data only: the pictures stop the ring at 83 of 120 s, and the watch counts on. The next pictures set both from one moment |
| 5 | W05, W06, W33 | "New exercise" beside "Previous workout" | P4 | Stays: the same words as on the Android watch (F585) |
| 6 | W33, 46 and 49 mm | The warm-up pill touches the crown bar | P4 | Repair with 1: the pill stops 4c before the bar |
| 7 | W02, W09, W10 | "Turn the crown" hides the previous numbers | P3 | Repair in R-1168: the hint shows until the crown was turned 3 times, then "Previous workout" stays |
| 8 | W08 | "45 s" has no label | P3 | Repair on both watches: one small word above it; words through the member-words skill |
| 9 | W12 | No 9.5 in the effort numbers | known | On the morning list already |
| 10 | W12 | The grey ring has no label | none | It is the rest that runs already; the same as on the Android watch |
| 11 | W13 to W20 | "−15s" and "+15s" look switched off | P4 | Repair: the text in the lighter grey of the numbers' units, the same place and size |
| 12 | W13 to W18, 46 and 49 mm | The "Next" line almost touches the ring | P4 | Repair: two lines, as on 40 mm, when less than 8 points stay free at a side |
| 13 | D13, 40 mm | One line when dim, two when bright | P4 | Repair: the dim page keeps the lines of the bright page |
| 14 | W15 | "Check strap" stands too near to the steps | P4 | Repair: 12c between the two halves |
| 15 | W18 | "Saved on your watch" does not say what comes next | P4 | Stays: the set goes to the phone by itself |
| 16 | W20 | Two next steps | P4 | Stays: the same as on the Android watch |
| 17 | W24 | "We kept 60 kg × 8" is not clear | P3 | New words for both watches through the member-words skill |
| 18 | W31, W29, W23, W27 | One word alone on a line; body text of two sizes | P4 | Repair: the message text has one size per watch size; no line with one word |

Rest page, choice a or b: the fresh reader takes a (only Apple's clock). In b the time stands there two times.
What must stay: the big countdown, the one wide orange button, the full orange "Rest over".

## Second run: the 4 new pages (24 Dec 2026, 09:11)

Pictures: run 51500423088, commit 9bdadbac5: 41 pages on 3 sizes = 123 pictures, green. New: W41 question, W42 tip, W43 news, W44 nothing open, with a
link. The 37 older pages are the same; their repairs above come with the first build step. I read them myself; a fresh reader (24 Dec 2026, 09:27) gave 23 to 34.

| # | Page | Find | P | Decision |
|---|---|---|---|---|
| 19 | W41, 40 mm | Both buttons are cut by 1.9 points at the bottom (found by the check in the pictures) | P2 | Repair: on 40 mm the second text gets one line less room: smaller gap above the heading first, then the text one step smaller. Never cut a button |
| 20 | W43, W31, 40 mm | One word alone on a line ("rest.", "away.", "Plus.", "phone.") | P4 | Repair with 18 |
| 21 | W24, 40 mm | The round corner takes bright points away | none | The "OK" button is whole; the check counts the tick. The builder looks at it once more |
| 22 | W13, 49 mm | "Next: set 3 of 4, 62.5 kg × 8 ›" almost touches the ring at both sides | P4 | Repair with 12 |
| 23 | W41, all sizes | "Allow" and "Not now" stand before Apple's own page. Apple's design guide for private data wants one button with a word like "Continue" there, and never "Allow"; a developer reports an app that App Review refused for "Not now" | P2 | Repair: one wide orange button "Continue". This also ends 19 (no second button). The rules behind it are changed in R-1168 (design.md 5) |
| 24 | W41 | It does not say that Apple's page comes next | P3 | Repair, new words: "See your heart rate and steps while you rest. Apple will ask you next." |
| 25 | W41 | "MettleUp stays on screen" gives no benefit | P3 | Repair, new words: "MettleUp stays open during your workout." |
| 26 | W41 | "Stops other workout apps" does not say why | P3 | Repair, new words: "Your watch runs one workout app at a time." |
| 27 | W41, 46 and 49 mm | The second text is a little smaller than the first | P4 | Repair: one size, when it fits |
| 28 | W42 | The tip takes the place of "Previous", which helps to choose a weight | none | Agreed on purpose: 3 times at most, as on the Android watch |
| 29 | W42 | The boxes stand lower than on W01 | P3 | Repair: the tip gets the height of the "Previous" line and one line more above the tick; the boxes keep their place. When 40 mm has no room: the boxes may move there only |
| 30 | W42 | The tip is orange like the lines that he can tap | P3 | Repair: white text |
| 31 | W43 | "Your sets stay on the watch when your phone is away" can sound as if they never reach the phone | P3 | Repair, new words: "Phone away? The watch keeps your sets and sends them later." |
| 32 | W43 | "Shows heart rate" is not true for a member who said no | P3 | Repair, new words: "can show" |
| 33 | W43 | White text, grey on W31, W41, W44 | P4 | Repair: the same grey |
| 34 | W44 | The link says "Show", but it turns something on, and it is thin text | P3 | Repair: "Turn on heart rate and steps", as a dark button like "OK" on W24 |

## The calm look, first pictures (24 Dec 2026, run 51534128512, 40 and 46 mm)

Two fresh critics (a screen critic; a design director with the impeccable critique) and the builder looked at 11 pages, old beside new. Marks out of 10 (critic 1 calm and quick / critic 2):

| Page | Marks | Would he refuse it again? | Repair |
|---|---|---|---|
| Next set | 8, 8 / 7 | No | Done 38 pt |
| New exercise, short name | - / 6 | No | Version B |
| New exercise, long name, warm-up | 3, 4 / 4 | **Yes**: four lines on one heap | Version B; "reps" away from the line |
| Rest A | 6, 7 / 5 | **One says yes**: the countdown row | Countdown 45, 9 free at both sides |
| Rest B | 7, 9 / 7 | No | Dots beside the countdown, buttons 38 pt |
| Rest B, second page | 8, 7 / 8 | No | Small countdown clear of the edge line |
| Rest over | 7, 7 / 7 | No | "Rest over" smaller |
| How hard was it? | 4, 5 / 6 | **One says yes**: the grid | One grey, 6 pt between, version B |
| Dim pages | - / 8 and 7 | No | They follow |

Both critics pick rest B. Repairs: design.md 4a, "Repair round". New pictures: run 51566415937 (24 Dec 2026, 16:03 to 16:11, commit 39f2e9765, green, 16 pages on 40 and 46 mm).

## The calm look after the first repair (run 51566415937)

Two new critics (a screen critic; a design director), who did not know which version is my pick. Marks out of 10, calm and quick, 40 mm (critic 1 / critic 2):

| Page | Old | A | B |
|---|---|---|---|
| Next set | 4, 6 | 8, 8 / 8, 8 | the same page |
| New exercise, warm-up | 2, 4 | 5, 6 / 6, 6 | 8, 8 / 8, 8 |
| Long name, warm-up | 1, 3 | **3, 4 / 3, 4: he would refuse it** | 6, 7 / 6, 7 |
| Rest | 3, 5 | **5, 6 / 4, 6: he would refuse it** | 8, 9 / 7, 9 |
| Rest, long name | - | 3, 5 / 2, 5 | 5, 7 / 5, 7 |
| Rest, second page | - | - | 8, 6 / 9, 8 |
| Rest over | 4, 5 | 8, 9 / 8, 9 | the same page |
| How hard was it? | 3, 5 | 5, 6 / 5, 6 | 7, 7 / 7, 8 |

"Ready to show him: no" from both: first repair B. The finds and what I did with each: design.md 4a, "Second repair round". Eight pictures more, which both critics missed: D14 and D47 (dim pages of B), W52 rest before another exercise, W53 a warm-up comes next with a long name, W54 "Check strap", W55 all sets done, W56 drop set, W57 rest over with a long name. New pictures: run 51576118822 (24 Dec 2026, 17:03 to 17:13, commit 9882867fc, green, 24 pages on 40 and 46 mm).

## Version B after the second repair (run 51576118822)

Two new critics (a screen critic; a design director) saw only version B beside the old page. Marks out of 10, calm and quick, 40 mm (critic 1 / critic 2):

| Page | Marks | Would he refuse it again? | Repair |
|---|---|---|---|
| Next set | 9, 9 / 8, 8 | No | None |
| New exercise, warm-up | 8, 8 / 8, 8 | No | None |
| Drop set | 9, 9 / 8, 8 | No | None |
| Long name, warm-up | 6, 7 / 6, 6 | No | Lower boxes, more air over Done |
| Rest | 8, 9 / 7, 9 | No | None |
| Rest, second page | 9, 7 / 8, 7 | No | "Rest 1:23" white |
| Rest, long name | 6, 8 / 6, 8 | No | None |
| Rest, new exercise next | 7, 6 / 7, 6 | No | The name in the accent |
| Rest, "Check strap" | 6, 8 / 6, 8 | No | No heart sign where the room is short; else an empty grey one |
| Rest, warm-up next | **4, 5 / 4, 5** | **Yes** | One orange line, the countdown large again |
| Rest, all sets done | **3, 5 / 3, 4** | **Yes** | "Tap Finish on your phone" goes to the second page and to the page after the rest |
| Rest over | 9, 9 / 8, 9 | No | Stands higher |
| Rest over, new exercise, long name | 7, 8 and 5, 7 / 7, 8 and 6, 7 | No | Stands higher |
| How hard was it? | 7, 7 / 6, 6 | No | None: the tap areas fill the gaps already |
| Dim pages | 9, 8 / 8, 8 | No | None |

The five key pages are ready; "Ready to show him: no" stands for two rare states of the rest page. The finds and answers: design.md 4a, "Third repair round". The machine missed the words beside Apple's clock; it checks them now. No new pictures were made: he refused look B on 24 Dec 2026, about 17:40 (design.md 4b).

## Round 3 (24 Dec 2026), look: his first pages with more air

Runs 51590994971 (82 of 82) and 51607566257 (104 of 104), 40 and 46 mm. One critic read the first run with his words in hand (BRIEF.md); the second run was read by the chat only.

| Page | Critic, run 51590994971 | After the repair, run 51607566257 |
|---|---|---|
| Next set; new exercise with warm-up; rest; rest before a warm-up; all sets done; How hard was it? | yes on both sizes | no find of `balance` |
| Long name with warm-up | no on 40 mm, "yes, just" on 46 mm | boxes not wider than Done, 33 / 44 high; no find |
| Rest, "Saved on your watch" | no | pill lower and higher up; no find |
| Rest over | no: "why you're leaving so much space above" | in the middle of the whole glass; no find |
| Not saved | no: 42 points over, 24 under on 40 mm | in the middle from the clock digits down; no find of `balance` |

Left: the longest rest page has 6 lines (at most 5) and 11.0 letters on 40 mm; "Rest over" with 137.5 lb has 10.5 letters on 40 mm. The message pages keep finds of `calm` (their texts have many lines).

## Round 4 (25 Dec 2026): nine numbers, the notices, the question, the tip

Run 51688612333 on 01defe51c, 40 and 46 mm: 112 of 114 pictures. The missing one, W34 "3 sets not saved" (both sizes), is a page that scrolls: its OK button stands under the glass, and the check called that text empty. The check knows it now (`no_ink`, with a test); the page itself is drawn right (`rejected-W34-…png` of the run). The next run gives the picture.

Decision, 25 Dec 05:45: "How hard was it?" keeps its lines of 4 and 5, as on the Android watch. Three lines of 3 give buttons 42 wide but only about 25 high on 40 mm, so the finger gets no more room (29 × 44 now, 48 × 28 then).

Changed, 25 Dec 05:55, after a fresh reader of all pictures (25 finds): the two lines change places, **5 on top (6 to 8), 4 under them (8.5 to 10)**. A hard set is the usual one, so the numbers he taps most get the wide buttons. On 40 mm the buttons are 34 high in place of 38, and Skip 28 in place of 24: 2 points more air over and under the page.

What else was taken from that reader (tasks.md B.26): "Set not added" for a set whose row he deleted on the phone; "These were your sets:" over the list, and no symbol there; plainer words for "MettleUp stops other workout apps"; one sentence in place of two over the button "Turn on heart rate and steps"; shorter news lines. "Saved" over the numbers of the next set becomes "Saved · Next set" in the next small change, on both watches (R-1273, R-1274).

Not taken, and why: no line leaves a page that Aakash said yes to; the lock text comes from the phone; "Check strap" is the word of the Android watch.
