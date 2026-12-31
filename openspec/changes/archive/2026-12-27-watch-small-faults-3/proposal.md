# Small faults of the Android watch app, part 3

## Owner summary
**What you asked (23 Dec 2026, 17:23):** repair the faults of the audit list. This is card R-1274: the small faults of the watch that were left, four things that a fresh eye saw in the pictures of the part before, and one fault that the builder of the Apple Watch app found in the code.

| Moment | Before | After |
|---|---|---|
| You said "Not now" to heart rate, rest alerts or steps, or you switched one off later | The watch never offers it again. Without rest alerts you see only the phone's copy of the rest card, and nothing when the phone is away; nothing says why | With no workout open, the page "Start a workout on your phone" has one quiet button, for example "Turn on rest alerts". It opens the same question again, or the watch's settings when Android does not ask any more. Never in a workout, never by itself. Say "Not now" again to heart rate or steps, and that button rests for 30 days; the one for rest alerts is back at the next opening |
| You tap Done on the watch right after MettleUp started on the phone, and the plan says "no help" for an assisted pull-up | 5 kg of help from the workout before can be saved, although the watch showed an empty box | No help is saved, as the watch showed |
| You turn the reps or the weight of the next set on the watch, then you open MettleUp on the phone | The phone puts its own number over yours, although you typed nothing there | Your number stays until that set is done. A number that you type on the phone for that set after that still wins |
| Third question of the first day | "Rest alerts" with a bell, the same as the second question | "Alerts on time" with a clock |
| "Allow" and "Not now" | Each is 22 dp high, and their finger areas lie over each other | Each has its own finger area of 48 dp, and the two do not overlap. The buttons are drawn a little higher (24 dp) |
| Done, and no rest follows | "Saved" stands over the numbers of the next set, as if that set was done | "Saved · Next set" |
| Long exercise name in the rest | "Single-Arm Overhead Dumbbell Exten…" | The whole name, in two lines |
| Rest card on the watch face | Three buttons with the same MettleUp picture | A tick, a plus and a skip picture; the middle one says "+15s", as on the rest page |
| "New exercise" on the dim screen | As faint as "Previous workout" | As bright as "Drop set" |

**My view:** build all of it. The wrong weight and the lost number come first, because they are saved. The way back after "Not now" is worth the most in the gym: one wrong tap on the first day costs the rest alerts for ever.

**Who sees what** and **Other side:** the two tables stand in design.md; in short, only the member sees a change, on their watch and in the saved numbers of a set.

**Cost:** 22 tasks, 2 watch builds, 2 code runs and 1 run on the cloud watch. No database, no money. New words: the four buttons, "Alerts on time" with its line, "Saved · Next set", and one sentence in the help article "Watch, widgets and health apps".

**Not here:** the one second between the rest page and the rest card (I could not prove it, see design 1.7), and the watch's failure report (you took it out).

## Mentor view
- **Right problem?** Yes. "Not now" is a fair answer on the first day, before a member knows what a rest alert is. An answer for ever is not what they gave.
- **Why a button on the calm page, and not a settings page on the watch:** a settings page is a new screen with one use. The calm page is empty, it is read with no set in hand, and "Get MettleUp on your phone" already has a button in that place.
- **Why one button and not a list:** one line at most was the wish. The order is what it costs the member in a rest: rest alerts, heart rate, alerts on time, steps. "Not now" shows the next one, so a member who does not want alerts still reaches heart rate. A second "Not now" to heart rate or steps is respected for 30 days; the rest alerts are offered at each opening, because a rest with no alert is the biggest loss.
- **Why no question to the owner about the look:** it is the outlined button that "Not now" got in part 2, on a page with free room. No new style, no new screen, nothing goes away. It goes into the morning list with a picture.
- **Also thought of:** the phone could say "Rest alerts are off on your watch". The phone does not know it, and cannot change it. Not built.
- **What we do not build:** a reminder, a badge or a second try by itself. That would be nagging.
- **Risk:** the button could stand where the first set opens, and a tap could hit it. It shows only after the waiting time of the questions (up to 15 seconds after the phone opened the watch), a workout takes the page away at once, and for half a second after that no touch counts (V5).
- **Risk:** the repair of the empty box could turn a real weight into none. It counts only when the watch got the numbers with the set (V14 and its negative tests).
- **Risk:** a number that they type on the phone could be taken for one that the phone made by itself. The watch compares it with the grey hint that the phone sends along (V19 and its tests).

## Root cause
Found by our own audit (Nov 2026), by the review of part 2, by the fresh eye on its pictures and by the builder of the Apple Watch app, not in use.

| Fault | Priority | What went wrong | Stage that missed it, and why | Gap type |
|---|---|---|---|---|
| "Not now" is for ever | P2 | Each answer is saved for good, and no other page leads to the question | User states: "said no and wants it now" was never a row, only "said no" | NO-WAY-BACK |
| An empty box is filled with the weight of the workout before | P2: a wrong weight is saved | The hint of now stands in for a number that the watch showed as empty | Review of R-1164: the late path got the rule "only what the watch showed", the path under 10 minutes did not | FIXED-ONE-PATH-ONLY |
| A number that they turned on the watch is replaced when the phone app opens | P2: wrong reps or a wrong weight can be saved | R-689 took each new number from the phone for a number that was typed there; the phone also sends new numbers by itself | User states: "the phone app opens after the turn" was never a row | TWO-CAUSES-ONE-SIGNAL |
| "Saved" reads as "this set is done" | P2 | One word was moved to a page whose numbers belong to the next set | Words: the word was read alone, not with the numbers under it | WORD-NOT-READ-ON-ITS-PAGE |
| Two finger areas lie over each other | P2 | The space was measured between the drawings, not between the finger areas | Test cases: the test measures the pills only | TAP-AREA-NOT-MEASURED |
| Third question looks like the second | P3 | The third page borrowed the title and the bell of the second | Picture review: each page was read alone, not one after the other | PAGES-NOT-READ-IN-ORDER |
| Long name ends in "…" in the rest | P3, 5 of 401 names of the library, and own names | One line of 280 px, not smaller than 16 px | Test cases: the test allows the cut (`mayCut`) | TEST-ALLOWS-THE-FAULT |
| Three buttons with one picture, "+15 s" | P3 | The logo was put where Android wants a picture for the action | Screen review: the card on the watch face was never in a picture round | SCREEN-NOT-IN-THE-ROUND |
| "New exercise" is faint when dim | P3 | It got the grey of "Previous" | Picture review: read on the bright page | DIM-NOT-COMPARED |
| The restart and the two empty checks have no test | P3 | The rule stands in Android code with no test beside it | Test cases: only the functions behind it were tested | WIRING-NOT-TESTED |

## Agreed-behaviour lock
There are no watch specs in `openspec/specs`; the locks come from the older watch changes.

| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | The watch never says which set it is ("remove the phrase set x of x") | Owner, 24 Dec 2026, R-1177 | still works: "Saved · Next set" has no number |
| L2 | Rest page: its 6 lines, no Skip button, the clock and the name keep their space, countdown and −15s/+15s keep size and place | Owner, F378, R-368 | V9 and still works: the rest page |
| L3 | "a long exercise name must never be cut off" | Owner, 5 Nov 2026, R-368 | V9: now also in the rest |
| L4 | The rest shows the exercise name | Owner, 5 Nov 2026, R-343 | V9 |
| L5 | The rest card on the watch face keeps its Skip | Owner, F378 | V13 and still works: what the buttons of the rest card do |
| L6 | No question while a workout is open; "Workout saved" first; a true number; nothing after a locked workout | R-1171 | V5 and still works: the first questions |
| L7 | A question comes by itself one time only | R-1171 | still works: the first questions. New: the member can open it again (V1, V2) |
| L8 | "Not now" on "Rest alerts" answers "Alarms & reminders" too | R-1171 | V2: also on the page that they open again |
| L9 | "Not now" has an outline and at least 9.5 dp of free space over it | R-1179 | V8 and still works: "Not now" as a button |
| L10 | "Saving…", then the chip for 2 seconds; nothing moves; Done sleeps for the first second | R-1177, R-1179 | V10 and still works: Done with no rest |
| L11 | "New exercise" says that the exercise changed | R-873 | V11, V12 |
| L12 | A set is saved once, with the numbers that the member saw, for up to 3 hours | R-1160, R-1164, R-1179 | V14 and still works: a weight that the watch showed |
| L13 | Pages are calm and symmetrical | Owner | V1, V6 |
| L14 | No large-text tests; the owner's own text size stays tested | Owner's rule | V9, V10 |
| L15 | A number that was typed on the phone shows on the watch; the other box keeps what they set there | R-689 (F245, F246) | V19 and still works: a number that they did not touch. New: a number that the phone makes by itself does not replace a turned one (V18) |

## Who and what
- **Roles:** member only. **Surfaces:** the Wear OS watch app; on the Android phone the saved numbers of a watch set. Gym, staff, trainer and HQ see nothing.
- **iPhone:** there is no Apple Watch app yet (docs/ios/PARITY.yaml, watch-app). The repair of the empty box is in shared code, so a later Apple Watch gets it too. "Saved · Next set" goes into its plan (R-1273). It already keeps a turned number; one state of it should be looked at there: the phone sends the numbers of the workout before and a moment later the targets, and only the first of the two is known as "not typed".
- **Removed or hidden:** nothing. Replaced words: "Saved" on the set page, the title and the line of the third question, "+15 s" on the watch's own card, and shorter sentences in the help article (it was full: 120 of 120 words).

## Out of scope
- **The one second** between the rest page and the rest card (FN-B-truth-watch-app-b-01): our code does not show where it is lost, so nothing is changed (design 1.7).
- **The watch's failure report** (FN-L14-watch-app-01): the owner removed the watch log.
- **The battery of the dim rest.**
- **"Phone not connected" and "Get MettleUp on your phone":** they show no offer. Each has its own one thing to do first.
- **Sets that are already saved** with the wrong help: they stay as they are. The app cannot know which of them the member chose.
- **A way for the phone app to see what is off on the watch:** a new message between the two apps, its own row.

## Gate
- Lane: Full (a saved weight, and watch sync). The pages alone would be Standard
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb
- Source: new work (audit finds FN-L9-watch-app-05, FN-B-alerts-watch-app-a-02, FN-B-words-watch-app-01, FN-B-words-watch-app-05, FN-A8-watch-app-1-01, FN-A8-watch-app-2-06 in part) and my find (point J: a turned number is replaced, seen in the code on 25 Dec 2026; find 4 of the code review of `watch-small-faults-2`, finds 1, 2, 10 and 12 of `openspec/changes/watch-no-set-number/pictures-review.md`, which stands in the newest papers of R-1177 and is not in this branch)
- Critic review: goldfish-critic, 25 Dec 2026: 15 points, nothing blocks, each answered in review.md ("Second round"), with point J of the main chat
- Preview: no: the preview build has no watch app, and the only change on the phone is a saved number of a watch set
- No new design: a button in the style of "Not now" on a page with free room, and words, sizes and pictures of parts that exist; before and after are in the owner summary
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
