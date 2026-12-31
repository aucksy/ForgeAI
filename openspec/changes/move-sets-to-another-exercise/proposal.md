# F676: Move sets to another exercise

## Owner summary

**What you asked:** you did incline barbell and logged it on incline dumbbell. You want to move the sets, not type them again.

**My view:** build it. It is your second report of this mistake. The outline cannot stop it: after a tick on the wrong exercise, it goes there too.

**What the member sees**

1. In the menu of the wrong exercise: "Move sets to another exercise".
2. All done sets are chosen. The member can take one out.
3. The most alike exercise of this workout stands first.
4. One tap on "Move 3 sets". The right exercise has the 3 sets, with weight, reps and marks. The wrong one is open again.
5. "Undo" shows for a few seconds, until something else changes.

It also works in a finished workout: "Edit workout", move, "Save changes".

**The one rule for all numbers:** after the move everything is as if the sets had been logged on the right exercise from the start. The build logs the same workout both ways, in 21 cases, and all numbers must be equal.

- A wrong record goes, and a badge from it.
- A true record comes with its medal, but without a pop-up.
- The total of the workout can change, because two dumbbells count double and a bar does not.
- In a gym challenge that counts kg and still runs, the member's kg can change too, so free days can be won or lost. A challenge that is over stays as it is.

**Price:** free for everybody. The suggested weight stays part of Plus.

**Two faults that members have today are repaired first.**

- After a member corrects or deletes a workout, some old strength records are missing or wrong in the strength trend. The record pages are right. Phones that have this already are repaired once.
- When a workout has the same exercise twice, for example heavy and light, an edit puts both together. The next workout then shows the wrong previous numbers for the light one.

**What stays the same:** "Swap exercise", your routine, gym visits, the workout count. Nothing is removed.

**NOT in this plan:** moving sets on the watch, moving sets to another workout, and a warning before a wrong tick.

**Size:** a large change, 33 tasks. Your look at the pictures comes before anything lands.

**Your decisions**

1. **Watches.** The Android watch has no exercise menu. A: the repair is on the phone, and the watch shows the new state. B: a menu on the watch too, a much bigger change. My pick: A.
2. **The two faults.** A: repair them now, before this feature. B: together with it. My pick: A.

| Who sees what | |
|---|---|
| Member | The new menu line, when a set is done |
| Trainer, gym owner, staff | The right exercise after the next share |
| HQ | No change |

| Other side | How they learn it | How fast |
|---|---|---|
| The member's watch and notification | Through the phone | 1 second on the phone |
| Trainer, gym mates, leaderboard | The share after Finish or "Save changes", no new message | As today |

## Mentor view

**Right problem?** Yes. Look-alike exercises stand beside each other in many routines, and typing 3 sets again between two sets is slow. How many members do it is not known; no count was made.

**Better than your idea?** Your idea is right. Two additions: the wrong exercise opens again, because the member still has to do it, and it works after Finish, because many see it later.

**What I would not build:** a question before a tick. It stops everybody to help a few. One small optional idea is in design.md: "Chest · Barbell" under the name.

**Risk:** the numbers. So the move changes only the open workout, and the present Finish and Save do the rest. No formula is written twice.

## Root cause of the two faults

What the code shows is proven by reading. Why the stage missed it is my suspicion; the old plans were not read.

- **Record log.** The header of the repair names only one aim: the highest record must be right (`prRebuild.ts:1-18`). The strength trend reads the whole log. Suspected stage: impact map. Type: a repair that was tested only for the top value.
- **Second card.** Finish and history use the card number, the editor does not (`editDraft.ts:43-106`). Suspected stage: impact map. Type: a new field with one reader left out. The repair of the stage: every new column names all its readers, as calculations.md does.
- **Already hit phones.** My own first plan repaired only later edits. The comparison with the separate lists brought up task 1.8.

## Agreed-behaviour lock

- Row F676, his words, 31 Dec 2026, 12:37: "I There is a feature we need to build. It's a real issue that I face, and I think many people face it too. Even though we have this outline to mark the active workout, I still end up logging my workout to the wrong exercise, which may be similar looking. Today I did incline barbell. What the fuck? looking. So today I did incline barbell chest, and I logged the exercises in the dumbbell. So I feel like now I have to manually undo everything there. I feel like we need to plan a feature to fix this, maybe in the hamburger menu or button to move these sets to another exercise, something like that. Can you plan that, please?"
- His order for this plan, 31 Dec 2026 (passed on by the main chat): "Ask the helper to plan it properly, verify the plan, because there's too much calculation going on in here. You move the sets, you're comparing it with the previous sets, and then the whole strength calculation and whole higher reps calculation. Like there's too much code in there to compare. So plan it very carefully."
- THE ONE RULE (from that order): after a move, every number in the app is the same as if the member had logged those sets on the right exercise from the start, and the wrong exercise is the same as if they were never logged there. A place that cannot reach this is named openly with the reason.
- Only a plan is asked. There is no yes to build.

## Roles and surfaces

Member app on Android and iPhone, the same shared code. The watches and the notification follow the phone. One help article, and three present help texts get shorter to make room for it. Panel, HQ, website, server: no change.

Free for everybody, on Basic and on Plus. The move is part of the workout log, and we promise that the log is free: "your workout log, your history and your backup stay free" (website, `apps/dashboard/public/member-site/index.html:419`) and "Basic: workouts, history, ..." (help article `mettleup-plus`). The suggested weight stays part of Plus, as today (D32).

## Gate

- Lane: Full (workout logging)
- Chat: bf17a1e8-61a8-4354-99ef-6f9a0fb49e74 (the plan; the build gets a fresh chat)
- Source: his test
- Critic review: goldfish-critic, 31 Dec 2026, 2 runs, 32 findings (7 serious), all answered: 30 repaired, 2 named as exceptions. numbers-coach, 31 Dec 2026, 16 rows, 2 marked: 1 repaired, 1 kept by the owner's own rule. goldfish-promises, 31 Dec 2026, 10 findings (1 serious), all repaired in the plan. See review.md
- Preview: yes: a new menu line, a new sheet and moved sets in the Android app
- Design: a new sheet; real pictures come from lab/f676-design (task 5.1)
- Card: F676
- Owner yes: "And yes, all three, yes, the features that I've already said yes to, yes again." (31 Dec 2026, 15:07 IST; answer to "Build yes / Build later": phone only, the watch shows the result, F677 first)
