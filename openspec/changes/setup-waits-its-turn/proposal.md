# setup-waits-its-turn: a big save of the app waits for a small one, and does not fail (R-1407; F650)

## Owner summary

**Your words (23 Dec 2026, 17:23 IST):** "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)

**My view:** must be done before the next public version. A new member who did everything right gets two pages of questions and a sentence that something went wrong. That is a bad first minute.

| # | Today | After |
|---|---|---|
| 1 | A new member joins and is verified. Now and then the app then asks "Kilograms or pounds?" and says "You joined your gym. We could not finish setting up the app, so answer a few quick questions." | The app opens on the Workout tab, as it should |
| 2 | An import, a restore, "Erase all data" or "Remove demo data" can stop for the same reason and ask her to try again | It waits for a moment and goes on |

| Who | Sees | Can do |
|---|---|---|
| New member | her Workout tab, and no extra question | start a workout |
| Member who restores, imports or erases | the same pages as now, with no needless stop | as now |
| Gym, trainer, HQ | nothing new | as now |

**Questions for you:** none. No page and no word changes.

## Mentor view

- Right problem: yes. The first look at the join found one save that got in the way, and removed it. The second look found another. The real fault is that a big save cannot wait.
- Simpler way: put each small save in the one queue of the app. There are about 60 of them, and the next new one brings the fault back. Not chosen.
- Other way: run the whole big save again after the fault. Not chosen: one big save adds to a list outside the database, and that list would hold everything two times.
- Let small saves wait too: built, then taken out after the review. A small note of the old person could wait and land after "Erase all data". A small save that meets a big one is refused at once, as now; the note about the agreement is sent again at the next look.
- Cost: no money. No server change. Risk: it is the save of all member data, so Full lane.

## What changes

Member app, Android and iPhone, shared code. No page, no word, no server call.

Goes away for users: nothing.

Out of scope: the watch, the panel, the size of the saves, the queue of the app, the small saves (they stay as they are).

## Root cause

What: the app has two links to its database. A big save opens its own link and says "I begin", but the database gives it the write place only at its first change. A small save of the app that lands before that moment breaks the big save at once with "database is locked". The library never waits.

How we know: phone run 52367956364, 29 Dec 2026, 01:39:00, phone log: "[gym-first] the app could not be set up after the verify ... database is locked". The new test shows the same words with two real links to one file, and it is green with the repair.

Which small save it was: not written in the log. The most likely one is the note "the gym has her agreement" (shop/termsTickRun.ts, sendPendingTick). The app sends it right after the join, and it saves outside the queue when the server answers. In the test the join and the verification are one second apart. For a real person they are farther apart, so there it is less often.

Stage that should have caught it: the repairs of TF-210 and F438. Each took away the one save that had collided, and did not ask why a collision breaks the setup. Type: ONE-COLLISION-REPAIRED, NOT THE CAUSE. Repair for the type: one way for all big saves, and a test that refuses a new big save outside it.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | A verified new member goes straight to the Workout tab, with no question | R-1099 F445 | A new member is set up while the app saves something else |
| L2 | A failed big save changes nothing | DS-04, DS-05 | The database stays busy |
| L3 | Setup never deletes what is on the phone | W1 | still works |
| L4 | After an erase no slow job writes anything | R-1132 | A small save comes during an erase |

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: phone run 52367956364; order of the main manager, 29 Dec 2026, 01:55 IST
- Critic review: see review.md
- Preview: no: no page and no word changes
- No new design: nothing new to see
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
