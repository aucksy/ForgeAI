# The next set on the watch takes the weight they really used, also with the phone app closed

## Owner summary
**What you asked (23 Dec 2026, 17:23):** repair every fault of the audit list and the other open issues. The first fault here is of the same family as your find of 23 Dec 2026, 22:39: "if the app or the logic that we have increased the weight in the suggested weight range, then the watch app stopped giving me the option to select the weight and rep."

| Moment | Before | After |
|---|---|---|
| Phone app closed. The watch suggests 60 kg x 8, they lift 62.5 kg x 8 and tap Done | The next set shows 60 kg again, and Done saves 60 kg if they do not look | The next set shows 62.5 kg x 8, as with the phone app open |
| The same, but they stay at 60 kg x 10 on a day when the app suggests 62.5 kg x 6 | The next set shows 62.5 kg x 6 | The next set shows 60 kg x 10 |
| Two drop sets in a row in a new exercise, phone app closed | The second drop set starts empty | It takes the numbers of the first drop set |
| Two messages leave the phone in the same moment | In rare cases the watch keeps the older one | The newer one always wins |
| They tap "-15" and at once end the rest on the watch | The ended rest can come back for a moment | It stays ended |

**Is it in the live app?** Yes. The first row happens on a normal day. The others are rare. All were found by reading the code; no member told us.

**What stays different with the phone app closed:** the weight is the one of the open app, except in a pyramid, where each set keeps its planned weight. The reps can be 1 or 2 lower than the open app would suggest (57.5 kg x 8 where the open app says x 9), because the open app adds reps to still reach the day's target. In one rare case the difference is larger: a move without weight, with far fewer reps than planned (then the watch keeps the planned reps). When the phone app opens, the watch gets its numbers within 2 seconds.

**Cost:** 14 small tasks, 2 watch runs and 2 phone runs in the cloud, no database, no money. No new screen and no new words.

**My view:** build it. A wrong weight that is saved without a word is the worst kind of fault for a training log.

## Mentor view
- **Right problem?** Yes. Android closes the phone app in a pocket on most phones, and members change the weight often. The set then needs the crown again for each next set, or a wrong weight is saved.
- **Simpler way?** Clearing the boxes after a changed set is simpler, but then they set two numbers for each set. Waking the whole phone app for each set takes seconds and Android does not always allow it. So the phone app works out a few small facts for each row before it closes, and the native part uses them.
- **What we do not build:** the whole set of rules a second time in the native part. It knows a few facts for a row and one short rule. One table of cases runs through both sides, so they cannot drift apart.
- **Risk:** the row for the next set changes in a part that each closed-app set uses. When a fact is missing (a plan from before the update), everything stays as today.

## Root cause
| Fault | Priority | What went wrong | Stage that missed it, and why | Gap type |
|---|---|---|---|---|
| The old weight comes back (F513) | P2, a normal day, live | The plan of the rows ahead is made as if each set is done as planned; the repair of 23 Dec copied numbers only into empty rows | Test plan: each closed-app test did the set with the planned numbers, or began with an empty row. The state "known exercise, other numbers" was in no list | HAPPY-NUMBERS-ONLY |
| The second drop set starts empty (F513) | P3 | The copy refuses each drop set, not only the first one | User states of `watch-first-sets`: "drop set" was one state, not "first" and "second" | STATE-NAMED-NOT-TRIED |
| An older message wins (F514) | P3, rare | The message is taken first and gets its number later | Fresh review of the counter (R-1161): it looked at the clock and the restart, not at two threads | TWO-THREADS-NOT-TRIED |
| The ended rest comes back (F512) | P4, rare | The watch knows only which rest ran out, not which rest they ended | Fix of R-1170 covered the rest that ends by itself, not the one they end | FIX-NOT-FOR-THE-FAMILY |

**Fix of the stage:** the closed-app test list now has one table of cases, "planned and really done" (design.md 8). A plan that touches the rows ahead adds its cases there. Run against the old plan `watch-first-sets`, the table shows C1 (60 planned, 62.5 done) as red. The four lines go to the gap register with the report (this helper does not write there).

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | They can always choose the weight and the reps on the watch, also when the app suggests a higher weight | His words, 23 Dec 2026, 22:39 | N1, N2, still works: a set as planned |
| L2 | The weight typed or done above in this exercise leads the next set; a set asks for its own goal, not more reps than just done at that weight | Per-set goals, Oct 2026 (`fillForSet`) | N1, N4 |
| L3 | "Never suggesting less than before": not fewer reps than their own set had at that weight | R-454, 12 Nov 2026 | N3 |
| L4 | A set with no Target follows its own set of the previous workout | R-439, 10 Nov 2026 | N5 |
| L5 | A pyramid and a back-off set keep their own plan | R-698, 5 Dec 2026; C3-4 | N6; design.md 8, C16 to C22 |
| L6 | A drop set never takes the weight of a normal set | C1-7, 16 Oct 2026 | N7 |
| L8 | A rest that they end is over on both sides | R8 of `watch-and-phone-agree` | M2, M3 |

## Who and what
- **Roles:** member only. **Surfaces:** the Android phone app and the Wear OS watch app. Gym, staff, trainer and HQ see nothing new; the saved sets are more often right.
- **iPhone:** there is no Apple Watch app yet (docs/ios/PARITY.yaml watch-app). The rows ahead are made on Android only. **One line for the Apple Watch plan** (`src/tracker/appleWatch/rowsAhead.ts`, field `from`; not on the branch build/apple-watch-phone yet on 24 Dec 2026): send `from.carry` for a row with numbers too, and run its Swift rule through `test/fixtures/numbers-carry.json`.
- **Removed or hidden:** nothing. "Complete set" in the watch's rest notification stays and now saves the new numbers.

## Out of scope
- **The effort of a plank (F511): left out, it stays a P3 row.** It is not a small change: the watch must ask again and send a set with only an effort, and on the phone four places take a set without numbers as "no numbers" (`WearWire.watchLog`, `parseWatchLog`, `OfflinePlan.canSave` with `place`, `fixLog`).
- **The extra reps of the open app** to still reach the day's target, for the exact number. It needs the sums of the whole exercise in the native part (R-576), for one rep.
- **A set stays with the phone until the app has saved it (F515): its own change, card R-1175.** Its three points: forget a set at once unless the answer is "tick" or "already"; no hold in `letOldGo` and on the way of an old workout; `decideQueuedTick` checks no hint and no age.
- **The wrong hint in a pyramid down with the phone app open** (100 kg x 6 for each lighter set, in place of 90 kg x 8 and 80 kg x 10): tracker row F516 (it comes from the owner's own rule of 5 Dec, R-698, so it is a question for him).
- **The order of two calls that make the watch's item** (before the message is put away): the live card already has one lock for it.

## Gate
- Lane: Full
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb
- Source: my find (a second reader of the watch code, 24 Dec 2026, 07:48; tracker rows F512 to F514)
- Critic review: goldfish-critic, 24 Dec 2026: 1 P1, 3 P2, 4 P3, 2 P4 and one part too big, all answered in review.md
- Preview: no: the preview build has no watch app, and the change shows only with a watch
- No new design: only the numbers in boxes that exist change
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
