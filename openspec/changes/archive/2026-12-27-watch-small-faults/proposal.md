# Small faults of the Android watch app

## Owner summary
**What you asked (23 Dec 2026, 17:23):** repair the faults of the audit list. This is row 56 (card R-822) and the small faults that the checks of the last watch changes left behind.

| Moment | Before | After |
|---|---|---|
| "How hard was it?" on the watch | 8 choices, no 9.5 | The 9 choices of the phone, with 9.5: four on the first line as today, five on the second. The buttons 8 to 10 move a little; Skip and all other parts stay where they are |
| You tap "-15" with 15 seconds or less left | The watch buzzes, and often a second time about a second later | One buzz |
| The watch app is ended by the system in the 4 seconds of "How hard was it?" (an app update, a crash) | The set is lost: the phone never hears of it | When MettleUp opens on the watch again within 10 minutes, the set goes to the phone, without an effort |
| You start a workout, and a watch set of an older, closed workout still waits on the phone | An old note stands in place of the workout card on your phone, for up to 10 minutes | The note goes when the new workout starts |

**My view:** repair these four. The old design for row 56 (R-822) is much too big for what is left of it, so this plan replaces it.

**Looked at and left alone:** five points where the repair costs more than the fault, or the fault is gone. The list with the reasons is under "Out of scope".

**Cost:** 7 small build tasks, 3 watch runs in the cloud, no phone round, no database, no money. No new word on any screen.

This is a small screen change that the Watch lane chat decides itself (one more button in a style that exists; COMMON-RULES part 1). A picture of the new page goes on the owner's morning list.

## Mentor view
- **Right problem?** 9.5 yes: it is asked after each set when "Rate how hard each set felt" is on, and a member who rates 9.5 on the phone cannot do it on the watch. The other three are rare, but a lost set and a wrong buzz cost trust.
- **Simpler way for 9.5:** R-822 sends the whole rule book from the phone in each message. We only make the two lists the same, and a test compares them for good.
- **What we do not build:** a page that scrolls, colours, a longer time to answer (4 seconds stay).
- **Risk:** the five buttons of the second line are a little narrower (32 dp wide instead of 35 on the smallest watch) and 8 to 10 move. A tap by habit on the old middle of "9" now falls between 9 and 9.5. Each line of five has this, because its middle button stands in the middle of the glass; five on the first line would be worse (the old place of 9 would save 9.5).

## Root cause
| Fault | Priority | What went wrong | Stage that missed it, and why | Gap type |
|---|---|---|---|---|
| No 9.5 | P2, normal day | The watch has its own copy of the list; the phone got 9.5 on 5 Oct 2026 | Impact map (Nov 2026): it named the files that import the phone's list, and the watch is Kotlin and imports nothing | COPY-WITH-NO-GUARD |
| Second buzz after "-15" | P3, sometimes | Each side sets the end to "a second from now" by itself; the phone's answer comes after the watch has buzzed | Test plan: the test of "-15" stops at "one second left" and never lets the phone answer | ANSWER-AFTER-THE-END |
| Lost set | P4, rare | The kept set lives only in the memory of the app | User states: "app killed mid-step" was read as "the screen closes" (D11 of `watch-and-phone-agree`) | STATE-NAMED-NOT-TRIED |
| Old note hides the card | P4, rare | The phone looks for a waiting set only at its start and when it comes to the front | Fresh review of `watch-first-sets` found it; it went to this batch | KNOWN-HOLE-WITH-A-CARD |
| The cloud check says "service gone" when the watch gives no answer | P4, test only | An empty answer has no word "WorkoutService" in it | Test review: the same hole was closed for the notice, not for the service | FIX-NOT-FOR-THE-FAMILY |

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | The effort is asked after Done, not for a warm-up, for 4 seconds; "Skip" saves without it | His watch design, 3 Nov 2026 | still works: the effort question |
| L2 | "-15" never ends the rest sooner than one second from now | R8 of `watch-and-phone-agree` | X3 |
| L3 | A set is saved once, in its own workout, with the numbers that he saw | R-1160, R-1164 | X5, X6 |
| L4 | A watch set waits with the phone while no workout is open, and never goes into another one | K9, K10 of `watch-first-sets` | X7 |

## Who and what
- **Roles:** member only. **Surfaces:** the Wear OS watch app; on the Android phone only the old note. Gym, staff, trainer and HQ see nothing.
- **iPhone:** there is no Apple Watch app yet (docs/ios/PARITY.yaml watch-app). The shared phone code of X7 does nothing there: no watch set can wait on an iPhone.
- **Removed or hidden:** nothing.

## Out of scope
- **What is left of R-822.** Repaired already: Done is grey with a reason when a number is missing (R-674, `watch-first-sets`), "Log this set on your phone" for a timed set, his numbers come back after "Not saved", and a set with the app closed is moved on only when it can be saved. Left out for good: the rule book in each message and the phone's reason in "Not saved" (Done is grey before such a set can go, so there is nothing left to refuse), and 6 seconds for the effort (nobody asked). Not repaired, for the main list: the weight box says only "kg" on an assisted exercise (new words, P4).
- **"Saved" for a set that the phone refused (item 3): leave it.** The phone sends a refusal only for a message that it cannot read. A set that needs a number keeps its row, so the watch says "Not saved" after 10 seconds, also when the screen was away. "Saved" is wrong only for a set that he deletes on the phone in the same seconds, and then nothing is left to save.
- **The late first answer when the phone opens the watch app: leave it.** It needs a workout that is closed before the watch has answered, and it only opens a calm screen. The check there could stop the normal opening.
- **A corrected set and the length of the rest: leave it.** Since the new rest screen (F378) the way back to the boxes ends the rest on both sides first, or the rest is over. Then the watch counts from the corrected Done, and one tap ends it.
- **"Workout started" that stays after the workout: gone.** The item that closes the workout takes the card away and stops one that is still due (R-1161, WatchState.kt:410, WorkoutStarted.kt:101). With the phone out of reach it goes by itself after 30 minutes.
- **The drop set after the effort (row 54, F248, O-04): not here.** It works already: no rest starts before a drop set, so its weight and reps show right after the effort (N15 of `watch-first-sets`, picture L47).

## Gate
- Lane: Full
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb
- Source: new work (audit row 56, card R-822) and my find (the reviews of `watch-and-phone-agree` and `watch-first-sets`)
- Critic review: goldfish-critic, 24 Dec 2026: 0 P0 or P1, 1 P2, 4 P3, 4 P4, all answered in review.md
- Preview: no: the preview build has no watch app
- No new design: one more button in the grid of "How hard was it?", in the style of the other eight; 8 to 10 move a little, everything else on the page keeps its place
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
