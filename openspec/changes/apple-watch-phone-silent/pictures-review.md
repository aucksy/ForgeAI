# Pictures of R-1273, Apple Watch with a silent phone

Run 52045580366 on 54607f2d3 (branch `check/try/apple-watch-silent`), 27 Dec 2026. Jobs so far: `kit` green, `pictures` green: 68 of 68 pages on 46 mm and 68 of 68 on 40 mm.

## The comparison with the old pages (task 5.3)
Old run: 51688612333 on 01defe51c, the newest green picture run of the pages. No newer one exists.

1. As the plan says (`--changed W29,W37`, `--added W24,W70 to W78,D73`): exit 1. It names 7 more pages on both sizes, W12, W59, D12, W35, W41, W43, W44, and "W34 missing in the old run".
2. With these 7 also in `--changed` and W34 in `--added`: exit 0. So nothing else differs, not one pixel under the clock.

Why the 7 differ: the old run is older than 769220ccc (R-1167 task B.26, 25 Dec 05:58, "what a fresh reader of the pictures found"). That commit names each of them. This change (R-1273) did not touch them.

| Page | Old | New | Seen on 40 and 46 mm |
|---|---|---|---|
| W12, W59, D12 | four numbers on top, five under | five on top, four under, "Skip" higher | right, more room |
| W35 | "Set waiting on phone" | "Set not added" | right, says what is true |
| W41 | "Only one workout app can run on your watch." | "While you train, MettleUp stops other workout apps." | right |
| W43 | 6 long lines | 4 short lines | right |
| W44 | 3 lines under the title | 2 lines | right |
| W34 | no picture: the old check called the button under the glass empty | page that scrolls, picture there | right; on 40 mm the OK button comes with a scroll |

## The new pages (W24, W29, W37, W70 to W78, D73), both sizes
No find `cut`, `clash`, `small`, `gym` or `clock` in `report.md`. The finds of W71 are of the kind `calm`, as on W27. W70 has no new find on 40 mm.
Read by eye: the blue gym has no orange left (W72, W73, W74, W77, D73), the green gym neither (W75), a white gym has a black tick on a white Done button (W76), with no gym the page stays orange (W78).
W77 has also `balance` on 46 mm (34.5 points free over the page, 30.1 under it): the same page as W41 in another colour. Answer: stays, 4 points are not seen by eye.

The pictures ran again in 52072915374 (27 Dec 2026): every page is equal to the page of the morning's run; only the clock and the contact sheets differ. No new find.

## The talk test (job `pair`)
**Green: run 52108379874 on 206938980, 27 Dec 2026** (job 161125787222; `result.txt` and the log read, the pictures looked at). An iPhone and an Apple Watch, both simulated; no real watch was used.

| Part | Result | What was seen |
|---|---|---|
| 1 near | PASS | the set goes to the iPhone and the answer comes back |
| 2 closed | PASS | the iPhone app is closed, the watch logs a set; when the iPhone app opens, the row is ticked |
| 3 away | PASS | three sets wait on the watch; on the return their three rows come within 0.5 s |
| 4 both | PASS | 12 taps of the iPhone fell between the 20 sets of the watch; 20 of 20 answers; picture: "Waiting: 0, Answer: saved" |
| 5 rest | PASS | the rest moved by 15 s, then ended, on both sides |
| 6 gone | PASS | "Not saved / This workout is no longer on your phone. Your set was 20 kg × 8. / OK", also after a new start |
| 7 colour | PASS | log: gym #3473E1 for #0A1F44, and none without a gym |

The red runs before it (52045580366, 52072915374, 52084889544, 52099423223) were faults of the test, not of the app: rows TF-486, TF-502, TF-506 and TF-511. The facts: `apple-watch-foundation/design.md`, section 6.

## The fresh reader (task 5.4)
27 Dec 2026, a reader without the plan, all 13 pages on 40 and 46 mm. Nothing is cut. The two colour pictures of the pair test came later, in run 52108379874. The main chat looked at them, not the fresh reader: `7-colour-3473E1-watch.png` has a blue box edge, a blue Done button and a blue crown bar, and no orange; `7-colour-none-watch.png` is the same page in orange.

| Page | Wanted | What the reader would do | Result |
|---|---|---|---|
| W70 | open the app on my phone, my sets are safe | "Keep resting"; the line "gives no reason" | partly: "Saved on your watch" stands on this page for 2 seconds before it, and the picture cannot show that |
| W71 | the same | "Walk to the locker, or ignore it"; "2 sets are safe on the watch" | right |
| W29 | update the app on my phone | "Tap OK and update later"; "my sets are safe" | right |
| W37 | go on with the next set | "Lift, then tap the big tick" | right |
| W76 | Done can be tapped | "Lift, then tap the tick. The black tick is very clear" | right |

Gym colours: "Blue, green and white each match across their page", every coloured button can be read.

The finds, answered:
1. W77 "stops other workout apps" worries: it is true (Apple runs one workout app at a time), and hiding it would be worse. It belongs to R-1168, whose real pictures the owner still sees. There also: is a way to say no needed ("Not now")?
2. W71 "can I go on?": the page comes only after the final set, so there is no next set. Stays.
3. W70: one quiet line has room for five words (135.9 of 138 points on 40 mm). The reason stands there first, for 2 seconds. Stays.
4. W78, W37 "Saved" over the next set, two ticks: chosen in R-1167; small tick and word "Saved" are for the set before. Stays; to look at again after the first real use.
5. W24 has no exercise name: a small gap, only when both sides logged the same set. Not changed now.
6. W74 no exercise name: it is the same exercise as before the rest; the name comes only with another exercise (`apple-watch-screens/design.md`, "Rest over"). Stays.
7. W73, W75, W70 "Next" does not look like a button: it has an arrow and works as the approved rest page. Stays.
8. 40 mm, "Previous" without kg: planned (`apple-watch-screens/design.md`, line 223): it does not fit at 12 points, and "kg" stands beside the number of the next set. Stays.
9. W29 long text: four short lines, "safe" comes first. Stays.
10. Steps without a period, D73 faint when dimmed, white clock (Apple's): stays; steps are part of R-1168.
