# R-1154: a simpler exercise card: new words, an X and one switch (F357, F352, F376)

## Owner summary

**What you asked:** the exercise card must be "simpler, minimalistic, remove the clutter". A tip needs an X ("Need X button to remove these suggestions"). A day with a heavier weight must not look like a step back.

**What is already done:** half of your December decisions are in the app: the shorter card, the thin border, Finish at the end of the list, no marks on set numbers, no rule for fading sets, easy weeks off for new plans. This plan is the rest that changes no number, in 3 parts. Each part can ship alone.

| Part | You see now | You will see | Changes a number? |
|---|---|---|---|
| 1. The weight changes | "Previous 3,600 kg · Target 3,150 kg"; Profile says "450 kg less than previous" | "New weight 105 kg · Target 3,150 kg", or "Lighter weight 55 kg · Target 1,320 kg"; Profile says "The weight goes up on 1 exercise, so you do fewer reps." | No, only words |
| 2. An X on a tip | A long tip that you cannot close | The X closes it for this exercise. The "i" brings it back. A new, different tip shows again | No |
| 3. One switch in Settings | Suggestions are always on | "Suggest my next weight and reps". Off: your previous numbers, your previous total and its bar | Only for a member who turns it off |

**What a member wins:** good news on a day the weight goes up, fewer lines between two sets, and a way to turn suggestions off.

**What a member loses:** nothing. Every number stays, and a closed tip comes back with the "i".

**Two decisions I made, each with its reason**

- **This plan changes no number.** The new rule for the reps was part 4 here. A strength coach read its 74 examples on 24 December and called 27 of them wrong. So it is its own plan now (R-1155, `one-rule-best-of-three`), and the simpler card does not wait for it.
- **Until then, the tips of today stay.** The app has 12 kinds of tips. Each one gets an X, also the ones that R-1155 will remove later.

**My view:** build it, in this order. Part 1 is the smallest and repairs the line that reads as failing.

**Two questions for you**

1. **The previous total for members without Plus.** Part 3 makes a box with only "Previous 1,620 kg" and a bar. A member without Plus sees no box at all now, only the line that suggested weights belong to Plus. **A:** show that box to them too. It suggests nothing, the Plus line stays under it, and it costs nothing. **B:** keep it for Plus only. *My pick: A. It makes the free app better and shows what Plus adds.* Without your answer, B is built.
2. **Suggested weights on the page before a workout.** During a workout, suggested weights belong to Plus. On "See exercises", the page before the workout, a member without Plus can read them today (read in the code, not yet seen on a phone). This is an old gap, not part of this plan. **A:** leave it open as a taste of Plus. **B:** lock it, as in the workout. *My pick: A for now, because B takes something away from members who joined this week.* Without your answer, nothing changes there.

**Your yes to the look:** 25 December 2026, after the 14 real phone pictures. It goes in the release after the next one. The pictures showed 4 small faults; the build repairs them (design.md, "Four repairs from the pictures"). Question 1 has no answer yet, so B is built, and A stays one small change.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member with Plus, switch on (the default) | The numbers of today, the new words on a weight-change day, an X on every tip | Close a tip, bring it back, turn suggestions off |
| Member with Plus, switch off | Previous numbers, the previous total and its bar, no Target. "Weight step" and "Reps to aim for" stay in Settings | Turn suggestions on again, also in the middle of a workout |
| Member without Plus | As today; the switch in Settings opens the Plus page | As today |
| Trainer, gym owner, staff, HQ | No change | As today |

### Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| The member turns the switch off or on | His own watch, notification card and Profile | The same numbers as the phone card | Through the phone | Within 2 seconds |
| The member closes a tip | Nobody | The watch and the notification never show tips | Not needed | Not needed |
| The member finishes a workout | The trainer who gets shared workouts | The sets that were done, as today | The next share, as today | As today |

## Mentor view

**Is this the right problem?** Yes. Most of our members never used a tracker. Hevy and Strong show no coaching notes on the card at all. Apps that suggest numbers show a number, not a paragraph.

**Where I push back.**

- **The number rule must not hold up the card.** The words, the X and the switch are safe today. The rule changes what people lift, and the coach found faults in it.
- **The switch is the weakest part.** A beginner will not look for it. It is worth building only because it is small and because a Hevy user asks for it on day one. No second switch for tips (your decision D4).

**What not to build:** a switch for each kind of tip, a sum row under the columns, a pop-up that explains the rule.

**What it costs:** no money. One landing with one commit for each part. F350 lands first, because both changes touch the same workout file.

## What is already built, and what is missing

Read in the code on 24 December 2026 (`build/previous-newest`, commit 2562a14d7). Files are under `apps/mobile/src/tracker/`.

| Decision | State | Where |
|---|---|---|
| D2 weight up when every set reaches the top; two workouts under the range step back | Built (R-350, R-660, R-1024) | `engine/progression.ts` |
| D1, D1b, D8 to D15, D17: one rule for the reps | In the plan R-1155, not here | `one-rule-best-of-three` |
| D3 "New weight", "Lighter weight" | **Missing** | part 1 |
| D4 one switch | **Missing** | part 3 |
| D5 no fading-sets rule | Built (R-1024; R-952 is skipped) | `engine/progression.ts` |
| D6 easy weeks start off | Built (R-1046) | `plans/easyWeek.ts` |
| D7 no marks on set numbers | Built (R-1052). The "i" on the box stays (his word of 14 Dec) | `components/SetRow.tsx` |
| D16 RPE never changes numbers | Built (R-350, R-512) | `engine/progression.ts` |
| D18 totals stay in the top box | Built (R-516, R-1047) | `components/ExerciseLogCard.tsx` |
| D19 thin border | Built (R-1047, 1.5 dp) | `components/ExerciseLogCard.tsx` |
| D20 the highlight follows the tick | The rule is built and tested (R-951). His own case of 12 Dec was never repeated on a phone; R-1046 waits for his answer. Part 2's phone test repeats it | `services/liveCard.ts` |
| D21, D22 shorter card, D23 Finish at the end, D24 one sentence, D25 one rest row, D26 cards stay open, D27 feedback button | Built (R-1047) | `components/ExerciseLogCard.tsx`, `app/session/active.tsx` |
| D28 "Reps to aim for" stays | Built, and it stays | `components/WorkoutPrefsCard.tsx` |
| F352 an X on a tip | **Missing** | part 2 |

| Old slice | State |
|---|---|
| 0 undo the fading rule | Built (R-1024) |
| 1 delete the extra maths | In R-1155. The marks are gone; the "i" stays |
| 2 the switch and the new head | Missing: parts 1 and 3 |
| 3 easy weeks off | Built (R-1046) |
| 4 grey numbers look different | Not one of D1 to D28. The grey hint has its own colour today. Not in this plan |
| 5 thin border, 7 shorter card | Built (R-1047) |
| 6 the highlight | The rule is built. See D20 |

## Root cause

**What he saw.** 8 Dec: a tip of 5 lines that he could not close. 12 Dec: "Previous 840 kg · Target 675 kg" on a day he got stronger. 12 Dec: a card with about 20 kinds of notes.

**Why the notes and rules piled up.** Each complaint about one number got its own new rule (R-300 missed goals, R-304 catch-up, R-576 extra reps, F73 long rest, R-660 new range, R-952 fading sets). Each rule made a number that a member could not predict, so each rule needed a note, and then the "i" that hides the note. No step of the plan asked "which old rule goes out?".

**Stage that missed it:** the mentor view. **Gap type:** RULE-ADDED-WITHOUT-ONE-REMOVED. **Why no one saw it:** each change was tested alone, with its own examples. No test counted the notes a card can show.

**The repair of the stage:** a unit test counts the kinds of notes that a card can show (`test/tracker/r1154TipClose.test.ts`, "the card knows no more than 12 kinds", the number of today). A 13th kind turns the test red, and `docs/EXERCISE-CARD-DECISIONS.md` must be read and changed first. R-1155 lowers the number to seven. **Proof on the old plan:** the note "Sets 2 and 3 fell short" and each note after it was a new kind in `Why` (`kgTarget.ts`), so each of those changes would have turned the count red.

## What changes

1. **Part 1, words.** On a day the weight goes up or down, the head names the new weight, and the heading "TOTAL OF ALL SETS" moves to the line with what is done.
2. **Part 2, screen.** A tip has an X. The "i" brings it back. The "Switch to ..." button stands under its tip.
3. **Part 3, setting.** One switch. Off = previous numbers in every row, also after a set is ticked, the previous total and its bar. The phone widget shows the previous numbers alone.

**The order:** F350 first, then parts 1, 2 and 3. Each part is safe alone and can be taken back alone (table in design.md, "The three parts").

## Words that change

| Where | Before | After |
|---|---|---|
| Box, the weight goes up | "TOTAL OF ALL SETS: Previous 3,600 kg · Target 3,150 kg" | "New weight 105 kg · Target 3,150 kg" |
| Box, a step back | "TOTAL OF ALL SETS: Previous 760 kg · Target 840 kg" | "Lighter weight 35 kg · Target 840 kg" |
| Under it, on both days | "0 kg done · 3,150 kg to go" | "TOTAL OF ALL SETS: 0 kg done · 3,150 kg to go" |
| Tip, the weight goes up | "You reached 12 reps on every set, so you move up to 105 kg. Fewer reps at this weight lower the target total." | "You reached 12 reps on every set, so the weight goes up. It is normal to do fewer reps at a heavier weight." |
| Tip, a step back | "Reps fell under 8 in 2 workouts in a row, so a step back to 35 kg." | "You did under 8 reps in 2 workouts in a row, so the weight goes down." |
| Tip, one workout far under the range | "Your range is 12-20, so a step back to 45 kg." | "Your range is 12-20 reps, so the weight goes down." |
| Profile, the weight goes up | "450 kg less than previous (3,600 kg)." | "The weight goes up on 1 exercise, so you do fewer reps." |
| Settings (new) | none | "Suggest my next weight and reps" |

## Agreed-behaviour lock

- His five yeses, 12 Dec 2026: "And yes to all five of your recommendations."
- D3: "New weight X · Target Y" and "Lighter weight X · Target Y" (12 Dec 2026, F376).
- D4: one switch only, "Suggest my next weight and reps", on by default, Plus. No switch per kind of tip.
- 14 Dec 2026: "yes remove those i marks on set numbers". He named only the marks. The "i" on the box stays.
- F352, 8 Dec 2026: "Need X button to remove these suggestions".
- D18: "let's keep the original idea and discard what I said". The totals stay in the box at the top.
- D28: "Reps to aim for" stays as it is, and it stays visible with the switch off, like "Weight step". D16: RPE never changes the numbers.
- The words "Previous", "Next", "This workout"; never "Last" or "Today".

## Not in this change

| Left out | Why |
|---|---|
| Every number: the rule for the reps, the extra reps, the bounce-back line, "Previous 800 kg for 2 sets" with the switch on | Plan R-1155, `one-rule-best-of-three` |
| Suggested weights on "See exercises" for members without Plus | Question 2 |
| A new grey for suggested numbers | Not one of D1 to D28 |
| Timed holds (plank) | They have their own rule; R-1155 looks at it |
| "Fine for this workout" and other finished lines | They stay as they are |

**What goes away for members:** nothing in this plan. A closed tip comes back with the "i".

## Roles and surfaces

Member app on Android and iPhone, the same shared code. The watch, the notification card and the phone widget follow the phone. One help article changes. Panel, HQ, website, database: no change.

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: his test
- Tracker rows: F357, F352, F376
- Card: R-1154
- Critic review: done, 24 Dec 2026: review.md, 21 points, each checked in the code and answered. The points about the rule for the reps moved to R-1155
- Preview: yes: parts 1 to 3 change what a member sees and does in the Android app
- No new design: the look is the one he saw and approved on 25 December 2026 in 14 real phone pictures of the built app (run 51767855143, lab/r1154-design); the build copies it, with four small repairs of line breaks and words
- Design yes: "Yes, you can build it, but doesn't have to be part of the next release. I want the onboarding fixes and any other fixes which are ready to be released ASAP." (25 Dec 2026, about 16:30 IST, main chat), after the 14 real phone pictures of run 51767855143
- Owner yes: "Yes, you can build it, but doesn't have to be part of the next release. I want the onboarding fixes and any other fixes which are ready to be released ASAP." (25 Dec 2026, about 16:30 IST, main chat)
- Yes to start, before the pictures: "If most of the data issues and privacy issues and security issues, the serious ones are done, let's pick up the issues that I have shared from the backlog. Let's prioritize some of them too." (24 Dec 2026, about 20:10 IST, main chat; this is the yes to start, not the yes to the look)
