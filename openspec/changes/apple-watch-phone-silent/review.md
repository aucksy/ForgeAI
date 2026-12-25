# Review: apple-watch-phone-silent

## Fresh reader
Goldfish-critic, 25 Dec 2026, on the plan of 58399a016 with the code of 769220ccc. The main chat settled each point the same day; its decisions are final. Point 1 came with the grade "blocks"; the others came with no grade ("repair").

| # | Grade | Find | Answer |
|---|---|---|---|
| 1 | blocks | The words could start on the dim page. A message of the iPhone does not wake the watch, so they could stand there for minutes after the iPhone had answered | **Changed.** While the arm is down (`isAsleep`) the words never start and nothing is sent. They stay when they stood there before. After the raise the 5 seconds count. `dimMoments` stays as it is in the code. Design.md section 2 (code, points 4, 6, 8); scenario "with the arm down" is new; `testTheMinuteEndsWithTheArmDown` reads the words of the page, not only the moments |
| 2 | repair | The pill was used up on the dim page, where nobody sees it | **Changed.** `saidIn` and the pill are set only with the arm up. The same test: the minute ends with the arm down, `woke`, 5 seconds later the words and the pill come together |
| 3 | repair | The gym's colour can be dead in the real app while every check is green: the pictures take it from the picture app | **Changed.** A proof for each step (table in design.md section 4): the iPhone fills `accent` (new test, task 2.8), `testTheGymColourFollowsTheMessages` (follows, changes in a workout, goes to "", stays after `restart()`), a check that `WatchRoot` hands it over and that all seven pages use it (task 4.1), and part 7 of the pair test: accent `#0A1F44`, the real app says `gym #3473E1`, and its picture is looked at |
| 4 | repair | One set done while he was away began the minute of all older sets again | **Changed.** Only the sets that were done while he was away start at the return (`leftWithoutPhone(id)`, `starts`). Set 1 is 40 seconds old, away for 1 second: the words at its own 60 seconds. With a set 1 of 50 seconds its minute ends 9 seconds after the return, and point 5 holds the words until 15 seconds: 66 seconds, not 111. `testOneSetBeforeAndOneWhileAway` holds both |
| 5 | repair | 5 seconds after "in range again" are too short: the link needs up to 10 | **Changed.** `returnMs` 15 000 after a return, `raiseMs` 5 000 only after a raise of the arm. `testBackWithAnOlderSet`: an answer 9 seconds after the return, no words. What stays open for a real watch: when "in range" goes off with our app at each lowered arm, each raise is a return and takes 15 seconds (real-watch.md, point 2) |
| 6 | repair | The scenario "the answer comes" promised "Saved" also on the pages 7b and 9b, where no pill exists | **Changed.** "Saved" is for the rest only. After 7b and 9b the next page is the answer: "All sets done. Tap Finish on your phone." or "Start a workout on your phone". Two scenarios in the place of one, a line in "Other side", no new pill |
| 7 | repair | Some new tests are green on the stubs, and one could pass without the words ever showing | **Changed.** `testTheWordsGoWithTheAnswer` first reads the words at 60 seconds. Every test in 2.3 to 2.7 has its name, and those that are green on the stubs say (guard). Task 2.1 names what each stub gives: `parse` nil, `times` its input, `toHsl` (0, 0, 0), `fromHsl` 0 |
| 8 | repair | `same` was silent about a picture that one of the runs does not have; W24 was not in `ONLY` | **Changed.** `same` prints each name that is missing in one of the runs and ends with 1. W24 joins `ONLY`, so the run takes all 68 names. The old run has no W24: it stands with the new names in `--added` and is read by eye (task 5.4) |
| 9 | repair | The stubs would not compile for the pictures, and each Swift step waited for a Mac | **Changed.** The line in `project.yml` is in task 2.1. The Swift tests run on Linux by `check/try/apple-watch-kit` (4 pushes of about 5 minutes); the builder names the topic, the commit and the tests that must be red, the main chat pushes. The Mac jobs run one time at the end. The time in design.md and proposal.md is new |
| 10 | repair | The watch said "phone" on its other pages and "iPhone" in three texts | **Changed.** Always "phone": "Open MettleUp on phone" in the rest (135.9 of 138 on 40 mm in the usual weight, so the special weight for this line is gone), "Open MettleUp on your phone" on the page, and the text of "Update your phone app". W29 changes on purpose. `testThePhoneHasOneName` holds it |
| 11 | repair | "No line of this change" in a normal iPhone build is not true: the podspec compiles each file of `LINK` into it | **Changed.** The scenario says "it holds no watch app, and the link stays asleep". `ForgeRestWatch.podspec` stands in the impact map |
| 12 | repair | A new start of the watch app in the 10th exercise took the tip away | **Changed.** `countedFor` is in `tip.json`. Scenario "a restart in the 10th exercise", `testARestartInTheTenthExercise` |
| 13 | repair | Nobody knows if the watch app starts anew between two sets; then the minute begins again each time | A 4th point in real-watch.md. No code for it now |
| 14 | repair | A member with a screen reader does not hear that the words came | **Changed.** One announcement with the words of the page when they come for the first time and the arm is up. Scenario "a screen reader says the words one time", `testTheWordsAreSpokenOneTime`, a 5th point in real-watch.md |
| 15 | P2, from the main chat, by reading | A number that they turned for the next set is replaced when the iPhone app opens and sends other numbers that nobody typed. The same fault as on the Android watch (R-1274, point J) | **Changed.** It can happen on the iPhone: `fromPhone` takes each new number, and the targets come a moment after the numbers of the workout before. New design.md section 9: marks for a turned box, and the same rule and scenario words as R-1274. The message could not tell a typed number (`values` holds typed numbers too), so the row gets one optional field, `typed`; the link version stays 1. Tests: `testATurnedNumberStaysWhenThePhoneSendsAnother`, `testANumberTypedOnThePhoneWins`, `testATurnedNumberIsSentAfterTheAppOpened`, `testTheTypedNumberOfThePhoneShows`, `testTheTypedMarkIsOptional`, one in `phoneState.test.ts` |

**Seen by the writer while repairing (25 Dec 2026):** the iPhone app hands the gym's colour over as its own pages show it, so it may differ a little from the one that the gym typed in; the spec now says "the colour that the phone hands over". No test held that the iPhone sends a colour at all: task 2.8. The writer thought that a weight typed on the phone for set 2 is replaced when set 1 is done with another weight while the phone is away. That was wrong, and the main chat found it: `aboveOf` in `livePlan.ts` gives such a row no set above. It is a "still works" scenario now, with no code. Two old tests in `LogRulesTests.swift` get the mark that says that their number was typed (task 2.9).

## What three earlier rounds found on these parts (in R-1168, `apple-watch-health-and-testflight/review.md`)
| From | Find | Where it stands here |
|---|---|---|
| Round 2, 4 | He comes back from the locker: the words must not jump at him | `starts` and `returnMs`; scenarios "he comes back from the locker" and "he comes back and an older set waits" |
| Round 2, 13 | A very dark gym colour has a contrast of 3 on the dim screen | `dim` goes through `readable` again; the table of design.md section 4 |
| Round 2, 14 | A very bright colour on "Rest over" | Accepted: 5 seconds, as on Android |
| Round 2, 16 | The iPhone app is open and still gives no answer | Accepted, told in "What it cannot do" |
| Round 3, 12 | The words can jump at him when he raises the arm | Changed again here: 5 seconds only before the first time, after that the words stay (question 3 below); with the arm down they never start (point 1 above) |

## Hard questions of the writer, 25 Dec 2026 (code of 769220ccc read, sums run on the laptop, nothing built)
"Changed" = the old plan was wrong or silent there, and this plan is different. The answers are those after the 14 points above.

| # | Question | Answer |
|---|---|---|
| 1 | Can the words cover a set? | No. The page stands after "next set" in the order, and in a rest only the quiet line and, for 2 seconds, the name change |
| 2 | Can they stay after the answer? | Not on a bright page: the list of unanswered sets is read at each drawing, and each message draws. On a dim page only when they stood there before, and until the raise at the latest |
| 3 | Do they blink at each raise of the arm? | **Changed.** With the old 5 seconds they went and came back at every raise. Now `isSaying` holds them until the answer |
| 4 | Does the minute begin again at each raise of the arm? | **Changed.** `isReachable` may go off when our app sleeps and on when it wakes. The old plan would have begun the minute again each time, and the words would never come. Now only a set that was done with the iPhone away gets a new start, and only that set |
| 5 | A slow iPhone app (10 to 50 seconds)? | Nothing shows |
| 6 | The set was saved and only the answer got lost? | **Changed.** The extra sending comes at 45 seconds, before the words, not together with them. The iPhone answers again, and he never reads a false alarm |
| 7 | Can one more sending tick a set two times? | No. One id gives one answer; `testALostAnswerIsGivenAgain` holds it |
| 8 | Can the watch and the iPhone write to each other without an end? | No. One time for each newest set; an answer takes the set out |
| 9 | A member with no rest timer sees nothing before his final set? | **Changed.** Each new set says "Saved on your watch" while the iPhone is silent: the approved words of picture W38 |
| 10 | Two sets, one answered? | Each set has its own minute; the number in the text is the number of sets that wait |
| 11 | An answer that the watch does not know? | It is an answer: no words |
| 12 | The workout was finished on the iPhone? | "Workout saved" first, 4 seconds; the page only when a set still has no answer after its minute |
| 13 | Does the line fit? | **Changed.** "Open MettleUp on phone" in the usual weight is 11.5 points and 135.9 of 138 wide on 40 mm. With "iPhone" it was 11.0 points, under the limit of the picture check |
| 14 | "Open MettleUp on your phone" also in the rest? | Does not fit on 40 mm (148.7 of 138 at 10.5 points). On the page of its own it does, in 2 lines |
| 15 | When does the watch draw to show it? | The 45 and 60 seconds and the end of the 5 or 15 seconds stand in `nextChange`; `dimMoments` needs none, because nothing starts with the arm down. The test helper `live` draws only at these moments, so a forgotten one makes the tests red |
| 16 | `page(now:)` is called more times than it draws. Can that send more or count more? | No. The sending and the pill remember the set and the rest; the tip and the announcement remember what they did |
| 17 | A gym colour that is black, white, broken, or that changes in a workout? | White; white; orange; the next message. The colour is in no face, so his numbers stay |
| 18 | A gym colour that is nearly grey? | **Changed.** The old limit (saturation under 0.08) let `#101214` through as the grey `#6B7885`. Now the largest and the smallest channel must be 40 apart |
| 19 | How do we see a page that forgot the colour? | **Changed.** The picture check looks for orange on each `gym-` picture, not for a contrast that the sum already holds |
| 20 | How do we prove "the same pictures"? | **Changed.** The clock on each picture changes, so two files are never equal. `same` compares the facts and all pixels under the clock |
| 21 | The tip on a set with one box, a hold, dim, while a box is picked? | Shows; not; not; "Turn the crown". And it counts only when he can see it |
| 22 | The 10th exercise: does the tip go away while he reads it? | **Changed.** On Android the 10th showing ends the tip in the same moment. Here the 10th keeps it for its first set |
| 23 | "Saved · Next set" with the longest page of the 40 mm watch? | 107.9 of 148 wide; it takes the row of the line that it covers, so no height changes (design.md section 3) |
| 24 | "Saved on your watch · Next set"? | 176 of 148: does not fit; the words stay |

**Not proven until a real watch shows it:** a closed iPhone app that takes a set by itself; whether `isReachable` goes off while our app sleeps; how late a dim page draws.

**Words (task 1.2), 25 Dec 2026:** the builder read the six new texts and the two spoken ones with the rules of the member-words skill; the second reader (Gemini) was left out on the order of the main chat. Result: all stay as in design.md section 3. Each names one action or says that the sets are safe, no inside word, always "phone". "Open MettleUp on phone" leaves out "your" only because the full words are 148.7 wide of 138 on 40 mm; the page and the text beside it say "on your phone".
