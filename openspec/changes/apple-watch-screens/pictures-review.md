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
link. The 37 older pages are the same; their repairs above come with the first build step. I read them myself; no fresh reader yet.

| # | Page | Find | P | Decision |
|---|---|---|---|---|
| 19 | W41, 40 mm | Both buttons are cut by 1.9 points at the bottom (found by the check in the pictures) | P2 | Repair: on 40 mm the second text gets one line less room: smaller gap above the heading first, then the text one step smaller. Never cut a button |
| 20 | W43, W31, 40 mm | One word alone on a line ("rest.", "away.", "Plus.", "phone.") | P4 | Repair with 18 |
| 21 | W24, 40 mm | The round corner takes bright points away | none | The "OK" button is whole; the check counts the tick. The builder looks at it once more |
| 22 | W13, 49 mm | "Next: set 3 of 4, 62.5 kg × 8 ›" almost touches the ring at both sides | P4 | Repair with 12 |
