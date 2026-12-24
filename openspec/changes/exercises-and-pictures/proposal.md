# exercises-and-pictures: 20 new exercises and pictures for 30 (tracker F597, F603; part 1 of 3)

## Owner summary

**What you asked.** "6A 7A 8A 9A" (24 Dec 2026, 09:52), where 8A = add the 20 most important missing exercises after the
Saturday repairs, and 9A = your T-bar row machine has no chest pad. And: "lets first add the exercise and ensure all
exercises have the current graphics image that is there for all".

**What a member gets**
- The app gets 20 new exercises, so it has 422 in place of 402. Number 1 is the machine at your gym:
  **Plate-Loaded T-Bar Row**. You stand on it, and it has no chest pad.
- 30 exercises get pictures: 21 that are in the app today without them, and 9 of the new ones. 17 of the 30 show a start and
  an end picture. The other 13 show one picture.
- Under that one picture, ten exercises that you do while moving (running, rope, bike and so on) say "During the exercise".
  Three real holds (Dead Hang, Copenhagen Plank, RKC Plank) say "Hold", like Plank today.
- Search finds machines by the words people use: "plate loaded", "t bar row machine", "smith rdl".
- A member who updates keeps every workout, routine and own exercise. They also keep their rest times, their hidden
  exercises and their "never give me" list.

**What this part does not finish.** You asked for a picture on every exercise. After this part, 64 of the 422 still have no
start and end picture. 25 of those 64 show the old grey line drawing, and the other 39 show written steps only. Part 2 draws
24 of the 64. Part 3 covers the other 40, which are older exercises. Swimming is one of the 40, and the tracker says it stays
with steps only.

| | Today | After part 1 |
|---|---|---|
| Exercises | 402 | 422 |
| With the current pictures (start and end, or one picture) | 328 | 358 |
| Without the current pictures | 74 | 64 |
| Of these: old grey line drawing and steps | 26 | 25 |
| Of these: written steps only | 48 | 39 |

**If the T-bar picture is not ready in time:** 19 exercises and 29 pictures ship, and the total is 421. The T-bar row comes
with its picture in the next part. 64 exercises are still without a current picture.

**The 20 new exercises, most important first:** Plate-Loaded T-Bar Row, Plate-Loaded Shoulder Press, Plate-Loaded Incline
Chest Press, V-Squat Machine, Single-Arm Machine Row, Smith Machine Romanian Deadlift, Smith Machine Reverse Lunge, Smith
Machine Bulgarian Split Squat, Single-Leg Lying Leg Curl, Single-Leg Seated Leg Curl, Behind-the-Neck Lat Pulldown,
High-to-Low Cable Fly, Single-Arm Rope Pushdown, Smith Machine Close-Grip Bench Press, Cable Side Bend, Single-Arm Machine
Shoulder Press, Pendulum Squat, EZ Bar Upright Row, Neutral-Grip Lat Pulldown, Plate-Loaded Decline Chest Press.

**Cost.** No money. The app grows by about 0.4 MB (an estimate). You try one test app before it goes further.

**What can go wrong**
- The update changes the exercise list that is saved on the phone. If that step fails, the phone keeps the old list and tries
  again at the next start. We test it with 500 workouts, on Android and iPhone. The check in the release run stops the
  release if the new exercises are missing after the update.
- A member may already have made an exercise with the same name as a new one. It stays theirs, with its history, and we do
  not add ours beside it. So they do not see our picture for it.
- A trainer can already type one of the 20 new names in a plan, for example "Pendulum Squat". A member on an old version then
  gets it as their own exercise. It does not get our picture, even after the member updates. This can happen at your own gym.
- Trainers cannot pick the 20 from the list in the gym panel yet. We add them there when at least 80% of active phones have
  the new version.
- 8 of the 20 exercises count the weight for both sides. If a member used one account on two phones, an old version can have
  saved such an exercise under a code name. The total weight of those sets then doubles after the update, to the right number.
- Behind-the-neck pulldowns are hard on the shoulder. Members can find the exercise by search, but the app never suggests it.

**When.** In the third release train or later, after the Saturday 26 December release.

**My view:** build it. The gap is real: you met it at your own gym. The 20 are useful even before every picture is drawn.

### Who sees what (short)

| Who | What they see |
|---|---|
| Member, new or updated | 422 exercises, 30 more with pictures, better search. 64 have no current picture: 25 show the old grey line drawing, 39 show steps only |
| Member on an older version | The same app as before, until they update |
| Trainer, owner, staff | The same exercise list in the gym panel as today. They can type a new name as the member's own exercise, as today |
| Website visitor | "422" in place of "402", after the release |

### Other side (short)

| When this happens | The other side sees |
|---|---|
| A member logs a new exercise | Their gym and gym mates see its name, as with any exercise |
| A trainer types a new exercise name in a plan | A member on the new version gets the library exercise. A member on an old version gets it as their own exercise, without our picture |

No question is open for you. There is no new screen, so there is no new design to approve.

## Mentor view

- **Right problem?** Yes. The owner stood at a common gym machine and could not log it. Plate-loaded and Smith machine
  exercises make up most of the 20.
- **A simpler way?** A member can make an own exercise today, but it has no steps, picture or place in swaps and muscle
  totals. Adding only the T-bar row would be quicker, but every library change needs the same update tests, so 20 cost
  nearly the same as 1.
- **What not to build now?** The other 67 missing exercises; 24 own drawings; pictures for the 40 older exercises; the
  trainers' list. They must not hold back these 20.
- **Risk.** The update of the saved list on each phone. One known fault must be fixed with it: a phone on an old version
  can save a new exercise under a raw code name, and the simple repair can block the whole update when names collide.
- **Where the ask is not met.** "All exercises have the graphics image" is true only after parts 2 and 3. The summary says so.
- **Recommendation:** build part 1 in the third train or later.

## Agreed-behaviour lock

| The owner's words | Where | Requirement |
|---|---|---|
| 8A of "6A 7A 8A 9A": add the 20 most important missing exercises after the Saturday repairs | chat, 24 Dec 2026 09:52 | The library has the 20 new exercises |
| 9A: the owner's machine has no chest pad | chat, 24 Dec 2026 09:52 | The T-bar row machine is first and has no chest pad |
| "lets first add the exercise and ensure all exercises have the current graphics image that is there for all" | brief for this change | Exercises get start and end pictures; parts 2 and 3 for the rest |
| "The T-bar row machine without a chest pad is number 1" | tracker F597 | The T-bar row machine is first and has no chest pad |
| "swimming stays with steps only" | tracker F603 | Named in part 3 |

Decided by the main manager, not by the owner: the lane, the train, the trainers' list rule (80%), Behind-the-Neck by search
only, and the T-bar fallback.

## Roles and surfaces

- Member: Android and iPhone app (same batch, shared code). Watches: no change; no exercise key lives in the watch code.
- Trainer, owner, staff: gym panel, no change in this part. Website: one number. HQ and database: no change.

## Out of scope

- Part 2: 24 own drawings (13 older exercises and 11 of the new ones).
- Part 3: the 40 older exercises that still have no current picture.
- The other 67 exercises of F597.
- The trainers' list and the "busy machines" count for the 20. One small later change, when at least 80% of active phones
  have the new version. The main manager decides from the version count.
- Nothing users see is removed or hidden.

## Known limits

- An own exercise with the same name stays separate on an update. On a new phone, a restore from the cloud copy or a new
  backup file joins it to the library exercise and keeps its history. A restore from an old-style backup file keeps it as the
  member's own, and the library one of that name is not added. All three are how the app works today.
- An old app that opens a plan or routine file with a new exercise makes an own exercise with that name. After the update it
  stays the member's own, without our picture. Old versions cannot be repaired.
- A trainer can cause this today: the gym panel offers "+ Add “Pendulum Squat” as your own exercise" for a typed name.
  Waiting for 80% with the trainers' list does not prevent it.
- 8 of the 20 count per side, which doubles the total weight. A set that an old phone saved under the raw code name counted
  once there, and counts for both sides after the name repair (design D2). Rare: one account on two phones.
- One account on two phones, one of them old: after an own "Pendulum Squat" joined the library one on the new phone, the old
  phone can move its 12 sets to the raw name. It can then show "Pendulum Squat" with 0 sets and "Pendulum Squat 2" with 12
  after its update. Suspected from the code, not seen. No set is lost.
- An exercise that the chat coach made has no muscles saved, so the app treats it like an imported one. With a new library
  name, the update turns it into the library exercise and keeps its history.
- The four new Smith machine exercises do not count in "busy machines" yet.

## Impact map (short; the full table is in design.md)

Exercise list and picker, exercise page, workout, history, share, routines, swaps, plan builder, quick workout, focus block,
"Go easy on", live workout card picture, In use screen, import with "Same as?", New exercise form, first set-up, app update, cloud copy and restore, gym plans, Android watch, gym panel plan view, website number.
Found by the scan of catalogSync, fit, copyLocal and ExercisePictures (24 Dec 2026). The pop-up file, the picture script and the website page were scanned the same day.

## Gate

- Lane: Full (changes the saved exercise list at an app update, and touches restore)
- Chat: a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217
- Source: new work
- Critic review: 24 Dec 2026, goldfish-critic, `review.md`: 10 serious and 9 small finds, repaired the same day
- Preview: yes: members see new exercises, pictures and captions in the Android app
- Owner yes: "6A 7A 8A 9A" (24 Dec 2026 09:52, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- No new design: the exercise page, lists and search keep their layout; only rows, pictures and two captions change
