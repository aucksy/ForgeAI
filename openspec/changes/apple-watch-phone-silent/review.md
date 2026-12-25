# Review: apple-watch-phone-silent

## Fresh reader
The main chat asks for this reader after the commit of the plan (task 1.1). The finds and their answers stand here before any code.

| # | Grade | Find | Answer |
|---|---|---|---|

## What three earlier rounds found on these parts (in R-1168, `apple-watch-health-and-testflight/review.md`)
| From | Find | Where it stands here |
|---|---|---|
| Round 2, 4 | He comes back from the locker: the words must not jump at him | `nearSince`; scenario "he comes back from the locker" |
| Round 2, 13 | A very dark gym colour has a contrast of 3 on the dim screen | `dim` goes through `readable` again; the table of design.md section 4 |
| Round 2, 14 | A very bright colour on "Rest over" | Accepted: 5 seconds, as on Android |
| Round 2, 16 | The iPhone app is open and still gives no answer | Accepted, told in "What it cannot do" |
| Round 3, 12 | The words can jump at him when he raises the arm | Changed again here: 5 seconds only before the first time, after that the words stay (question 3 below) |

## Hard questions of the writer, 25 Dec 2026 (code of 769220ccc read, sums run on the laptop, nothing built)
"Changed" = the old plan was wrong or silent there, and this plan is different.

| # | Question | Answer |
|---|---|---|
| 1 | Can the words cover a set? | No. The page stands after "next set" in the order, and in a rest only the quiet line and, for 2 seconds, the name change |
| 2 | Can they stay after the answer? | No. The list of unanswered sets is read at each drawing, and each message draws |
| 3 | Do they blink at each raise of the arm? | **Changed.** With the old 5 seconds they went and came back at every raise. Now `isSaying` holds them until the answer |
| 4 | Does the minute begin again at each raise of the arm? | **Changed.** `isReachable` may go off when our app sleeps and on when it wakes. The old `nearSince` would have begun the minute again each time, and the words would never come. Now only a set that was done with the iPhone away begins it again |
| 5 | A slow iPhone app (10 to 50 seconds)? | Nothing shows |
| 6 | The set was saved and only the answer got lost? | **Changed.** The extra sending comes at 45 seconds, before the words, not together with them. The iPhone answers again, and he never reads a false alarm |
| 7 | Can one more sending tick a set two times? | No. One id gives one answer; `testALostAnswerIsGivenAgain` holds it |
| 8 | Can the watch and the iPhone write to each other without an end? | No. One time for each newest set; an answer takes the set out |
| 9 | A member with no rest timer sees nothing before his final set? | **Changed.** Each new set says "Saved on your watch" while the iPhone is silent: the approved words of picture W38 |
| 10 | Two sets, one answered? | Each set has its own minute; the number in the text is the number of sets that wait |
| 11 | An answer that the watch does not know? | It is an answer: no words |
| 12 | The workout was finished on the iPhone? | "Workout saved" first, 4 seconds; the page only when a set still has no answer after its minute |
| 13 | Does the old line fit? | **Changed.** "Open MettleUp on iPhone" in semibold is 11.0 points on 40 mm, under the limit of the picture check. In medium it is 11.5 and 137.1 of 138 wide |
| 14 | "Open MettleUp on your iPhone" also in the rest? | Does not fit on 40 mm (156 of 138 at 11 points). On the page of its own it does, in 2 lines |
| 15 | When does the watch draw to show it? | The 45 and 60 seconds stand in `nextChange` and `dimMoments`. The test helper `live` draws only at these moments, so a forgotten one makes the tests red |
| 16 | `page(now:)` is called more times than it draws. Can that send more or count more? | No. The sending and the pill remember the set and the rest; the tip remembers the exercise |
| 17 | A gym colour that is black, white, broken, or that changes in a workout? | White; white; orange; the next message. The colour is in no face, so his numbers stay |
| 18 | A gym colour that is nearly grey? | **Changed.** The old limit (saturation under 0.08) let `#101214` through as the grey `#6B7885`. Now the largest and the smallest channel must be 40 apart |
| 19 | How do we see a page that forgot the colour? | **Changed.** The picture check looks for orange on each `gym-` picture, not for a contrast that the sum already holds |
| 20 | How do we prove "the same pictures"? | **Changed.** The clock on each picture changes, so two files are never equal. `same` compares the facts and all pixels under the clock |
| 21 | The tip on a set with one box, a hold, dim, while a box is picked? | Shows; not; not; "Turn the crown". And it counts only when he can see it |
| 22 | The 10th exercise: does the tip go away while he reads it? | **Changed.** On Android the 10th showing ends the tip in the same moment. Here the 10th keeps it for its first set |
| 23 | "Saved · Next set" with the longest page of the 40 mm watch? | 107.9 of 148 wide; it takes the row of the line that it covers, so no height changes (design.md section 3) |
| 24 | "Saved on your watch · Next set"? | 176 of 148: does not fit; the words stay |

**Not proven until a real watch shows it:** a closed iPhone app that takes a set by itself; whether `isReachable` goes off while our app sleeps; how late a dim page draws.
