# The first set of a new exercise can be logged on the watch

## Owner summary

**What was asked:** part 2 of the watch fixes (part 1 is `watch-and-phone-agree`, which lands first). Three things: a set with no numbers on the phone (row F510, card R-1164), a set that the phone reads late (card R-1164), and how often the rest screen draws (item 57, card R-1163).

**My view, in 3 lines:**
- Yes, build it, the first thing first. A brand-new member with a watch cannot log a single set on it today. That is the worst first day the watch can give.
- The late set and the drawing are small. They go along because they touch the same files and need the same test runs.
- Do not guess numbers for a new exercise. The watch keeps the boxes empty until he sets them.

**A brand-new member, before and after**

| Moment | Before | After |
|---|---|---|
| He starts his first workout with Bench Press. The watch shows two empty boxes. | "Set weight and reps first", and Done is grey | The same |
| He turns the crown to 60 kg and 8 reps | The line goes away, but Done stays grey, with no reason. He must take out his phone. | Done lights up |
| He taps Done | Nothing can happen | The phone saves set 1 with 60 kg and 8 reps, and the rest runs |
| The watch shows set 2 | Never on the watch alone | Set 2 with 60 kg and 8 reps already in the boxes, as on the phone |
| The phone is out of reach, and the watch says "Not saved" | Not possible | After OK his 60 kg and 8 reps are still in the boxes |
| Android closed MettleUp on his phone, and he logs sets 1, 2 and 3 on the watch | Not possible | All three are saved in order, each with its own time, when he opens the phone app |

This is not only for new members: it is the same for every exercise that a member does for the first time.

**The other fixes**

| What happened before | What happens now |
|---|---|
| Android closed MettleUp on the phone, and he rested more than an hour. He logged a set on the watch, and the watch said "Not saved". When he opened the phone app more than 10 minutes later, the phone threw the set away. | The phone keeps the set, starts the rest and names the next set, up to 3 hours after the set before. When it cannot do that, it still saves the set with the numbers and the time from the watch, up to 3 hours later. |
| He logged a plank on the watch and the phone read it 20 minutes later: "not saved". | The phone saves the seconds that he saw on the watch. |
| MettleUp was closed on the phone and the watch said "Not saved". He changed 60 kg to 62.5 kg and tapped Done again. The phone kept 60 kg, and the watch said "Saved". | The phone keeps 62.5 kg, when he taps Done again within 45 seconds. |
| On the bright rest screen the watch drew the picture about 5 times a second. | It draws once a second, when the digits change. The ring moves one step a second, together with the digits. |

**Who sees what**

| Who | What he sees | What he can do |
|---|---|---|
| Member, both apps updated | The tables above. For a timed or distance set with no numbers, the grey Done now has a reason: "Log this set on your phone". The watch uses this sentence today on "Not saved". | Log a first-time set on the watch |
| Member, new phone app and old watch app | Done lights up for a first-time set too, and the late set is saved. "Not saved" still empties the boxes. | Log a first-time set on the watch, before he updates the watch app |
| Member, old phone app and new watch app | The same as today, plus the line for a timed set, his numbers after "Not saved", and the drawing | The same as today |
| Member without MettleUp Plus (locked watch) | The same lock screen as today | The same as today |
| Member without a watch, or with an iPhone; gym owner, staff, trainer, HQ | Nothing new | The same as today |

**Other side**

| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member logs a first-time set on the watch, phone app open | His phone | The set is ticked with his numbers, the rest runs | Watch message | 2 seconds or less |
| The same, phone app closed by Android | His phone, later | The rest card at once; the ticked sets when he opens the app | Watch message, then the phone's own list | Rest: 2 seconds or less. Sets: 3 seconds or less after the workout is on the screen |
| The phone names the next set | His watch | The next set, with the numbers of the set above when it has none of its own | Phone item | 2 seconds or less |

The times are targets for a watch in reach of the phone. The gym panel and HQ are not told anything, because no gym fact changes.

**Before and after words:** no new sentence. One sentence that exists on the watch, "Log this set on your phone", now also stands over a grey Done for a timed or distance set with no numbers.

**Questions:** none. The choices are in design.md, "Choices".

## Mentor view

- **Right problem?** Yes. The first day decides if a member stays, and the watch is a MettleUp Plus part that he tries early. Today it stops at his first set and does not say why.
- **How often?** For a new member: every exercise of his first workout. For the others: each new exercise. We have no count of members with a watch.
- **Simpler way?** Yes, and we take it: the phone sends the set in the message that exists. Our first plan had a new message part, for a reason that was wrong. The simple way also helps members who have not updated the watch app.
- **What should we not build?** A suggested starting weight, or a faster way to reach 60 kg with the crown (24 clicks from an empty box). Both are ideas for later, not faults.
- **The late set is rare after this change.** Nearly every set goes to the phone's own list, which now works for 3 hours in place of one. The late rule is left for an app update in the middle of a workout and for a longer break. It is three tasks, so it stays in.
- **Cost and risk:** 27 tasks in three parts, one watch release and one phone release, the same as part 1. The risk is a set that is saved twice, in the wrong order or with another set's numbers, so the closed-app case is tested through every step of the real way, and once on a cloud phone.
- **Recommendation:** build it right after part 1.

## Which stage missed the first set

No member reported this. The phone's list of sets ahead was made (v0.37.1) when only the phone could tick a set, so it stopped at a set with no numbers. Watch logging came later (3 Nov 2026) and its tests used sets with numbers. The stage is the test plan. The gap type is "the empty history was not tried". Task 1.7 logs it.

The late set was a known hole: the plan of R-764 wrote "Later cards (C): a late Done tap logged from the watch" and stopped there. The gap type is "a known hole that was written in a plan and got no card".

## Agreed-behaviour lock

| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | The watch shows weight and reps, and Done logs what he sees | Owner's approved watch design, 3 Nov 2026 | First-set requirement |
| L2 | A grey Done says what is missing | R-674 e | "Log this set on your phone" for a set with no boxes |
| L3 | A weight and reps set is never saved without a weight; 0 kg is never made up | R-674 (Q1), TG-07 | F2, F5, K5, L29 |
| L4 | An empty set takes the numbers of the set above, never those of a warm-up | LW-04, C4-1 (`fillForSet`) | F11, F4 |
| L5 | The phone's own card has no "Complete set" button | Owner, 5 Dec 2026 | N10 |
| L6 | A late "Complete set" on the phone opens its set and says it was not saved | R-764 (D-46, 3 Dec 2026) | K6, only for a Done that carries no numbers. Since 5 Dec 2026 no phone card has this button, so a late Done comes only from the watch, and it is saved with the numbers that he saw there (K1, K8) |
| L7 | A tap on a forgotten workout days later saves nothing | C5-11 (16 Oct 2026, limit 60 minutes) | K4, F12: the limit is 3 hours |
| L8 | The dim rest counts every second | Owner, 5 Nov 2026, R-341 | T4 |
| L9 | The watch is a MettleUp Plus part | F56, R-461, R-730 | N14 |
| L10 | No large-text tests | MettleUp rules | No such test in the tasks |
| L11 | A Done for a set that is ticked already changes nothing | `watch-and-phone-agree`, its scenario L2 | F17. The limit that follows from it stands in design.md, "Known limits" |

## Who and what

- **Roles:** member only.
- **Surfaces:** the Wear OS watch app and the Android phone app. `livePlan.ts`, `restDone.ts` and `restDoneRun.ts` are shared with the iPhone app, but nothing there uses these parts: no watch app and no rest card with a Done.
- **iPhone:** the change `apple-watch-foundation` makes its own list of sets ahead with empty numbers. The new rules here stand in the shared spec, so that both watches do the same.

## Out of scope

- A new screen or layout, a suggested starting weight, a faster crown.
- Logging a timed or distance set with no numbers on the watch (it has no box for time or distance).
- Battery. The drawing part makes the watch draw less often, and we count the drawn pictures. It does not measure battery, and nobody may say that it saves battery.
- Everything in `watch-and-phone-agree`, `f378-watch-rest-screen` (it starts only after this change is on main) and `apple-watch-foundation`.
- Changing the numbers of a set that the phone app ticked already, from the watch (design.md, "Known limits").

## Removed or hidden

Nothing.

## Gate

- Lane: Full
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb (the Watch Apps chat; the app shows it as local_302b035d-4121-4984-8113-2dab74c5261a)
- Source: my find
- Critic review: goldfish-critic, round 1 on 23 Dec 2026: 16 finds, all answered in review.md; round 2 on 23 Dec 2026: 1 blocker, 5 fixes, 3 notes, all answered in review.md
- Preview: no: the preview build has no watch app
- No new design: the same screens; Done lights up where it was grey, and one sentence that exists stands in one more place
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
