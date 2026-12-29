# The plates you switch off count for machines too (F657, R-1414)

## Owner summary

**What you told us (29 Dec 2026, 12:59 IST):** "a new user installs the app. I demo the concept of previous and next
workout. Next workout is showing them 22.5 weight for a machine that has 5 kg plates. I go to the settings, I disable 1.5 and
2.5, and I come back, discard the workout, start again. It's still showing 22.5. So that bug has to be fixed."

**My view:** you are right, and the page misled you. The page "Plates and bars" has two parts. The plates counted only for a
barbell. Machines and cables had their own line on top, "Machine and cable steps: Automatic", and that line did not look at the
plates. Nobody can guess that.

| What you do | Before | After |
|---|---|---|
| You switch the 1.25 kg and 2.5 kg plates off | A barbell follows. A machine still goes 20 kg, then 22.5 kg | A machine and a cable go 20 kg, then 25 kg |
| You have a workout open | The same 22.5 kg | It says 25 kg when you come back. No discard needed |
| You use the + and − buttons, warm-up sets, or the watch | 2.5 kg steps | 5 kg steps |
| You look at the line "Machine and cable steps" | "The app learns each machine's steps..." | "5 kg at a time, because your smaller plates are off." |
| You pick 2.5 kg or 5 kg on that line | Your pick counts | The same: your pick wins |

**Nothing is removed.** Nothing changes for a member who never touched the plates.
**Questions for you:** none.

## Mentor view

Right problem, small change, no data. What not to do: make 5 kg the first setting for everybody. Many cables go up 2.5 kg, and a
new member with light weights would get jumps that are too big. The switch is the member's own word about the gym, so it counts.

## Agreed-behaviour lock

- R-352 (F194), 5 Nov 2026: three choices, Automatic first; a pick of 2.5 kg or 5 kg wins. Kept.
- R-310, 3 Nov 2026: Automatic learns the steps from the weights that you log. Kept while a small plate is on.
- R-1143: buttons, warm-up sets and the watch use the same step as the next weight. Kept.
- R-1145: in pounds the next weight of a machine follows the weights you log; the words on the page say so. Kept.
- Oct 2026: with no change on the page, plates never change a suggested weight. Kept.

## Out of scope

The first setting of a machine in the exercise list. A plate setting for each machine. The gym panel, HQ, the server.

## Removed or hidden

None.

## Impact map

| Journey | What can break | Still works, proven by |
|---|---|---|
| Next weight of a machine or cable | A stack with its own steps (12, 19, 26 kg) gets a false 5 kg grid | test r1414PlatesForMachines "a stack with steps of its own" |
| Next weight of a barbell and dumbbells | They change by accident | tests targetSettingsReal, r1414 "dumbbells and a bar" |
| Machine and cable steps, the three choices | A pick loses against the plates | tests f194MachineSteps, r1414 "the pick wins"; phone part u194 |
| Smith machine | Weight that needs a plate that is off | r1414 "a Smith machine is a bar with plates on both sides" |
| Open workout, + and −, warm-up sets, watch dial | Old step until a new start | tests targetSettingsReal, r1143Step, r1414 |
| Plate calculator | Nothing: same plates as before | test plateSetup, plateMath |
| iPhone and both watches | The step comes from the same shared code | same code |
| Gym panel, HQ, server | Nothing | no code there |

## Who sees what

| Who | Sees |
|---|---|
| Member with the small plates off | the table above |
| Member who never opened the page | no change |
| Member in pounds | 10 lb steps on the buttons, as the line on the page says; the next weight as before |
| Gym owner, trainer, HQ | no change |

## Other side

Nothing goes to the gym or to HQ. Nobody is told.

## Gate

Lane: Standard
Chat: a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217
Source: new work
Owner yes: "So that bug has to be fixed." (29 Dec 2026, 12:59 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
No new design: one line of words changes on a page that exists; no new screen, no new button
Critic review: goldfish-critic, 29 Dec 2026, answered in review.md
Preview: no: a clear bug; he tests it on Google's internal track with the version of 30 December
