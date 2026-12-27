# A set from the watch stays until the phone has saved it

## Owner summary
**What you asked (23 Dec 2026, 17:23):** repair the faults of the audit list and the open data problems. This is one rare data fault (F515), row 57 (card R-824), and two small faults that the checks of the watch left behind.

| Moment | Before | After |
|---|---|---|
| You log sets on the watch, and the phone app is ended in the short moment in which it takes them over (a crash, an update, you swipe it away) | These sets can be lost, and nobody tells you | The phone keeps each set until its app has saved it. The next start saves it, once |
| You untick a set that came from the watch, and the app is ended | It stays unticked | The same, also with the new rule |
| The heart number on the watch stays the same, for example 128 | The watch works out its screen again for each reading, about once a second | Only when the number changes |
| You open MettleUp on the watch a second time while a new workout is on its way | A question ("Allow alerts", heart rate) can show for a moment, then the set | The question waits 3 seconds, so the set comes first |

**Looked at and already repaired:** the bright countdown and the count-up of the watch wake once a second since the last watch changes. The old "Done" that hid the card of your next workout is let go when the new workout starts. Nothing to build there.

**My view:** build it. The first part is a hole in the training record, so it is worth its care. The other two parts are a few lines each.

**Cost:** 8 build tasks, 1 watch run, 1 phone run and 2 test runs in the cloud. No database, no money. No new screen, word or setting.

### Who sees what
| Who | What they see | What they can do |
|---|---|---|
| Member with a watch | A set from the watch is there after the phone app ended in the wrong moment | Nothing to do |
| Member with an old watch app | The same: this part is on the phone | The same as today |
| Member without a watch, iPhone member, gym, HQ | Nothing new | The same as today |

### Other side
| Who acts | Who must know | What the other screen shows | How fast |
|---|---|---|---|
| Member taps Done on the watch, the phone app ends before its save | His phone | The set ticked, at the next start | 2 seconds after the start |
| Member unticks a set on the phone | His watch | That set again, as today | 2 seconds |
| Member starts a workout on the phone while MettleUp opens on the watch | His watch | The set, no question before it | 2 seconds |

## Mentor view
- **Right problem?** Yes for the lost set: it is wrong data about a member's training, it gives no sign, and real members use the app since 23 Dec 2026. It is rare (P3): the app must end within a fraction of a second, or while the phone cannot save.
- **Simpler way?** We looked at three. (1) Let the one waiting place of the phone keep its set until the save: then the next set of the watch finds that place full and is lost. (2) A second list only for sets on their way: two lists that can say different things. (3) The list that exists already, and a set leaves it after the save. We take the third.
- **What we do not build:** a message about it, a rest for a set that is saved at the next start, a battery meter.
- **Risk:** a set could come back after they unticked it. So the phone forgets a set at the moment of the untick, before the untick itself is saved. This has its own tests.
- **Risk 2 (found by the critic):** a set that stays in the list could stop the second Done after "Not saved", or stop each start of the app when it goes wrong. So a new Done takes its place and starts the rest as today, and one bad set never stops the others.
- **The heart line** saves little, and we do not know how much. It is 15 lines and closes the last watch loop of row 57 that draws for nothing.

## Root cause
| Fault | Priority | What went wrong | Stage that missed it, and why | Gap type |
|---|---|---|---|---|
| A set can be lost when the phone app ends | P3, rare | The phone deletes its copy before the app has its own | User states: "app killed mid-step" was tried between two steps, never inside the hand-over from the phone to its app | STATE-NAMED-NOT-TRIED |
| Heart line | P4, every workout with a watch | The time of a reading stands in the part that draws the screen | Test plan: no test counted how often the screen is worked out; the design of R-824 found it and then waited | KNOWN-HOLE-WITH-A-CARD |
| A question shows for a moment | P4, rare | "The items were read" stays true for a kept screen | User states: the second opening was read in the code, not planned (verify.md of `watch-questions-wait`, beside row 8) | STATE-NAMED-NOT-TRIED |

Proof that the repaired stage works: the table "moment by moment" in design.md names each moment between two writes. On the old plan its second line ("the app ends before the tick or before its save") has the answer "lost".

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | A set from the watch is saved once, in its own workout, with the numbers that they saw | R-1160, R-1164 | S1, S2, S3, S6 |
| L2 | A watch set waits with the phone while no workout is open, up to 3 hours after Done | K1 to K10 of `watch-first-sets` | still works: a Done with the phone app open |
| L3 | A set that was unticked can be logged on the watch again | F-list of `watch-first-sets` (`forgetTaken`) | S5 |
| L4 | A new workout lets an old waiting set go, and its card shows | X7 of `watch-small-faults` | S6 |
| L5 | The dim screen shows the real countdown, second by second | His words, 5 Nov 2026 (R-341) | still works: the rest screen and its buzz |
| L6 | The heart number also shows on the dim screen | His words, 28 Nov 2026 (R-636) | H1, still works: the heart line |
| L7 | A question never stands over a workout, and each one is asked once | `watch-questions-wait` | Q1, still works: the questions on a new watch |
| L8 | After "Not saved" on the watch they tap Done again: the set is saved, the rest starts, the next set shows | How the app works today (R-1164) | S7, still works: a second Done for a set that waits already |

## Who and what
- **Roles:** member only. **Surfaces:** the Android phone app (part 1) and the Wear OS watch app (parts 2 and 4). Gym, staff, trainer and HQ see nothing.
- **iPhone:** no watch app yet (docs/ios/PARITY.yaml watch-app), and no list of waiting sets. Nothing changes there.
- **For the Apple Watch plan, one line each:** part 1: a set from the watch stays in the phone's list until the app has saved it, and an untick takes it out before the untick is saved. Heart line: draw only when the number changes. Question: 3 seconds at a second opening.
- **Removed or hidden:** nothing.

## Out of scope
- **A kept "Done" of a closed workout that hides the next card: repaired already** (R-1170, X7, `letOldGo` in restDoneRun.ts:203 and :217). Its cloud proof belongs to R-1170.
- **The countdown and the count-up of row 57: repaired already** (MainActivity.kt:448 and :497, R-1161 and R-1163).
- **What stays open of R-824:** the phone's switch that keeps the screen on (needs the owner), a battery meter, the two timers on the phone, and the watch's check for the phone every 3 seconds (it draws nothing, and the watch is awake then).
- **A set that the app reads while it is in the background and that has a missing weight:** as today.
- **`takeQueuedTicks` in restCard.ts:** nothing calls it any more. The team that owns the file can delete it.

## Gate
- Lane: Full
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb
- Source: new work (audit row 57, card R-824) and my find (F515; the reviews of `watch-numbers-carry` and `watch-questions-wait`)
- Critic review: goldfish-critic, 24 Dec 2026, 2 P2, 5 P3 and 1 P4, all answered in the plan (review.md)
- Preview: no: the preview build has no watch app, and nothing looks different on the phone
- No new design: no screen, word or button changes
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
