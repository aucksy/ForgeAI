# The watch and the phone always agree

## Owner summary

**What was asked:** fix the open audit items about the watch (tracker items 57, 58, 59, 220 and 271). No new screen. This is part 1 of 2: items 58, 59 and 220, with their tests. Part 2 is the change `watch-first-sets`: a first-time exercise on the watch, a set that the phone reads late, and the drawing (57). Part 1 lands first; both go in the same release.

**My view, in 3 lines:**
- Yes, build it. One of these faults writes a set into the workout that nobody lifted. That one is fixed first.
- All of them have one cause: the watch and the phone each keep their own copy of a fact and have no rule for who is right. So this change writes one rule book for the link, and both sides follow it.
- Do not add a new screen or a new setting now. The Apple Watch app will use the same rule book later.

**What changes for each role**
- Member with a Wear OS watch: the list below.
- Member without a watch, iPhone member, gym owner, staff, trainer, HQ: nothing.

| What happened before | What happens now |
|---|---|
| He tapped Done on the watch, and ticked the same set on the phone while the watch asked "How hard was it?". The watch then saved the NEXT set as done. | The watch sends the set he finished. The next set stays open. |
| He tapped Done and closed MettleUp on the watch, or let his arm down, before he answered "How hard was it?". The set was lost, or it reached the phone only when he raised his wrist again. | The set goes at once, or 4 seconds after Done, without an effort. |
| He threw a workout away and started a new one while the watch asked "How hard was it?". The first set of the new workout was saved as done. | Nothing is saved in the new workout. The question closes. |
| "Open MettleUp on my watch" was off, but the watch still opened or buzzed at each start. | Off means off: no opening, no pop-up, no buzz at the start. |
| "Ring through Do Not Disturb" was on, but a rest that started on the watch ended without that buzz. | The buzz follows the switch for every rest. |
| He threw away a wrong workout and started another one within 10 minutes. The watch did not open. | The watch opens once for each workout. |
| "Rest over" stayed on the watch for up to 2 minutes after he ticked the set on the phone. | The card goes when the set is ticked. |
| He removed MettleUp from the phone. The watch still said "Start a workout on your phone". | The watch says "Get MettleUp on your phone". This screen exists today. |
| The phone's date was moved back. The watch ignored the phone until the old time came again. | The watch follows the next thing the phone sends. |
| The watch restarted a moment after a rest ended. The rest stayed on the watch and never buzzed. | One buzz, then the rest is gone. |

**Who sees what**

| Who | What he sees | What he can do |
|---|---|---|
| Member, both apps updated | The table above. Every screen looks the same as today. | Everything he can do today |
| Member, new phone app and old watch app | The same as today | The same as today |
| Member, old phone app and new watch app | The same as today, plus the Done fix, the "Rest over" fix and the restart fix, because these need only the watch | The same as today |
| Member with a watch that is locked (no MettleUp Plus) | The same lock screen as today. The watch does not open by itself. | The same as today |
| Member without a watch, or with an iPhone | Nothing new | The same as today |

**Other side**

| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member taps Done on the watch | His phone | The set is ticked and the rest runs | Watch message | 2 seconds or less |
| Member ticks the set on the phone | His watch | The next set. "Rest over" goes. | Phone item | 2 seconds or less |
| Member changes one of the two switches on the phone | His watch | Nothing to see. The next start or buzz follows the switch. | Phone item, sent at once while a workout is open, else with the next workout | 2 seconds or less while a workout is open |
| Member starts a workout on the phone | His watch | MettleUp opens, or "Workout started" pops up. Nothing with the switch off. | Phone item and phone message | 5 seconds or less |

The times are targets for a watch in reach of the phone. The gym panel and HQ are not told anything, because no gym fact changes.

**Before and after words:** no word on any screen changes.

**Questions, with my pick (none of them stops the build)**
1. Where do the new log lines go? The support log ("Add my watch's screen log") is promised in the privacy notice as screen on, off and dim times plus the Battery Saver and screen settings, and nothing more. New lines about buzzes and pop-ups in that log would break this sentence. He also ordered that log to be removed (27 Nov 2026, R-695, not built yet). **My pick:** the lines go in the watch's own system log, which stays on the watch and is never sent. Our cloud checks read it there.
2. If the workout is finished or thrown away on the phone while the watch asks "How hard was it?", what does the watch send? **My pick:** nothing, as today. The workout is closed, and the phone would only show a confusing note. The question closes, and no "Not saved" waits for the next workout.

## Mentor view

- **Right problem?** Yes. A wrong set in the training record is wrong data about a member's body. He may never see it, and the next workout's targets follow from it. Real members use the app since 23 Dec 2026.
- **How often?** The wrong set needs three things: a watch, "Track RPE" on, and a tick on the phone inside 4 seconds. That is rare. The switch that does not work ("Open MettleUp on my watch" off) hits its members at every workout. We have no count of members with a watch.
- **Simpler way?** One is to send the set at Done and the effort later. That needs a new message that an old phone app cannot read, so the effort would be lost for those members. Keeping the set from the moment of Done needs no new message.
- **What should we not build?** The old plan R-825 also wanted a list of old phones and a rule about the watch clock running ahead. Today's code does not need either one (see "Old plan claims that are wrong today").
- **Cost and risk:** 31 small tasks, one watch release and one phone release. Each half works alone. The risk is a watch that opens too often or never, so each start case has a test for the wrong thing too.
- **Recommendation:** build it now, the wrong set first.

## Which stage missed the wrong set

No member reported this, so there is no "Root cause" block. For our own learning: R-674 already kept the TIME of Done, because the effort question takes a few seconds. Its plan did not ask "what if the phone acts while the watch waits?". The stage is the plan's list of user states. The gap type is "two devices act on the same thing at the same moment". Task 4.5 logs it.

## Agreed-behaviour lock

| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | "Watch opens when a workout starts", with a switch, on by default | Owner's plan, 29 Oct 2026; card title and comments in the start code | Start requirement |
| L2 | One buzz and a card that pops up when the watch did not open | R-237, 31 Oct 2026 | Start requirement; neighbour K-start |
| L3 | "in the dim mode, it's not showing the real counter": the dim rest counts every second | Owner, 5 Nov 2026, R-341 | Still works: the dim rest counts down |
| L4 | The rest after a watch Done starts at the moment of Done, not after the effort question | R-674, in v0.81.0 | Done requirement |
| L5 | A change typed on the phone shows on the watch; a number set on the watch stays | R-689, F245, F246 | Still works: a number typed on the phone |
| L6 | The watch is a MettleUp Plus part; a locked watch does no workout work | F56, R-461, R-730 | Still works: the locked watch |
| L7 | "we need to remove that watch screen log switch" | Owner, 27 Nov 2026, R-695 (moved to a later release) | Nothing new goes in that log |
| L8 | Effort is asked for 4 seconds, then the set goes without it | Owner's approved design, 3 Nov 2026 | Done requirement; the choices do not change |
| L9 | The phone owns the workout data | Same design | Link requirement: the phone decides if a set is saved |
| L10 | No large-text tests | MettleUp rules | No such test in the tasks |

## Old plan claims that are wrong today (R-825, R-824, both 2 Dec 2026)

1. "A phone reinstall makes the watch ignore every update." Not by itself. The counter starts from the phone's clock, so it is higher after a normal reinstall. It fails only when the phone's clock was also moved back.
2. "A set done on the watch is dropped when the watch clock is over 60 seconds ahead." Wrong. The phone stamps the tap with its own clock when it arrives (RestCard.kt, the `PendingDone` it builds). So the phone's set rules need no change for the clock. A test keeps it so.
3. "Exclude a new settings file in three backup files." Not needed. A file in Android's no-backup folder does the same without a change to those files.
4. "Accept a new install id only when it arrives as a new delivery." This would leave a freshly installed watch app empty in the middle of a workout. The rule in design.md section 3 allows it.
5. "Build only after R-730, R-674 and R-689 land." Their code is on main now. Nothing waits for them.
6. "R-695 removes the screen log, so S6 is closed." R-695 was not built. The log is still there.
7. All line numbers are old.

## Who and what

- **Roles:** member only. Owner, staff, trainer and HQ see no change.
- **Surfaces:** the Wear OS watch app and the watch part of the Android phone app. The iPhone app, the gym panel, HQ, the website, the server and the database do not change.
- **iPhone:** there is no Apple Watch app yet (parity list, `watch-app`). The new spec `watch-phone-link` is the rule book that the Apple Watch app must follow. The change `apple-watch-foundation` reads it.

## Out of scope

- A new screen, a changed layout or changed words.
- The rest screen (F378), the effort choices (R-822), the "Exercise done" screen (R-873), steps on the watch (R-821).
- Everything in the change `watch-first-sets`: a set with no numbers on the phone, a set that the phone reads more than 10 minutes late, and how often the rest screen draws.
- Battery. Nothing here is measured, and nobody may say that it saves battery.
- The other parts of R-824: the heart line, the phone check every 3 seconds, the phone's own rest bar, the "keep screen on" switch.
- Apple Watch code.

## Removed or hidden

Nothing that a member uses goes away. With "Open MettleUp on my watch" off, the start pop-up stops. That is what the switch promises today, so it is a fault that is fixed, not a removal.

## Gate

- Lane: Full
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb (the Watch Apps chat; the app shows it as local_302b035d-4121-4984-8113-2dab74c5261a)
- Source: my find
- Critic review: goldfish-critic, 23 Dec 2026, round 1, 11 finds, all answered in review.md; the plan was split and changed after it
- Preview: no: the preview build has no watch app
- No new design: no screen changes its look, only when screens and buzzes come
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
