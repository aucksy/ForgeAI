# Verify: first-workout-to-routine (F438 part B), 19 Dec 2026

The fresh Preview-proof checker read the pictures below. The checker did not build this change.
Built app: preview/onboarding-1a-1b at 0ecd1d57f (F438 head 245860da3 merged as b22b1dfb0), run on lab/f438-proof
(28d76d29f; the flows changed, the app did not). Phone: the cloud emulator, owner profile (360 dp wide, font 1.3, Asia/Kolkata).
Runs: 50460965042 (round 1: test faults, see docs/TIME-LOST/other-time-lost.md) and 50468503074 (round 2: every
flow passed; the run is red only from the crash scan line "[ForgeErr] the exercise list was empty at start-up",
which comes from the 1b build and not from F438).
Pictures: qa-out artifact of run 50468503074, partial/uat-release/rel-f438p-*.png (flow uat-lab-f438-proof.yaml) and
rel-f438a-*.png (flow uat-rel-f438a-pick.yaml). Board: artifact 8222a4bd (frames Main, New-Later, Tab-One-800).

## Summary
| Dimension | Status |
|---|---|
| Completeness | 23/39 tasks ticked; open: 6.1-6.3 (UAT part uf438b, iPhone, whole run), 8.x, 9.x, 10.4 (this file covers 10.4 at 360 x 800 only) |
| Correctness | 15 scenarios PASS with a picture, 1 FAIL (another change's requirement, see below), the rest UNTESTED on the phone (unit tests named in tasks.md, not re-run here) |
| Coherence | Matches boards Main and New-Later, with the 3 differences below |

## Scenarios with phone proof
| Scenario | Picture | Board | Result | Note |
|---|---|---|---|---|
| a new member's first workout (save choice shows) | rel-f438p-b2-finish-sheet.png | - | PASS | Name "Chest", the line "Save these exercises as a routine...", "Save routine and finish", "Just finish", "Keep going" |
| narrow screen | rel-f438p-b3-finish-sheet-buttons.png | - | PASS | 360 dp, font 1.3: the main button reads "Save routine and finish" |
| still works: finish a routine workout | rel-f438p-e1-routine-sheet-no-choice.png | - | PASS | Started from "Push day": no Name box, no save choice, "Finish workout" and "Keep going" |
| save and finish | rel-f438p-c1-finish-first-top.png, rel-f438p-c2-saved-routine-card.png | Main | PASS | "Saved as a routine", "Chest", both exercises, "Next time, find it in "My routines" on the Workout tab." |
| rename on the summary | rel-f438p-c3-renamed.png | Main | PASS | "Push day" after Rename + Save; the next workouts are titled "Push day done" (the routine name, as the routine started them) |
| just finish with no routines | rel-f438a-h4-finished.png | - | PASS | uf438a (h) finished with "Just finish": "Will you do these exercises again?", the line, the exercise, name box "Chest", "Save as routine" |
| still works: test flows that finish a workout | runs 50468503074 | - | PASS | uf438a and ulabf438proof finish through sub-uat-r358-finish.yaml and reach "Workout complete" |
| saved routine on the next open (the line) | rel-f438p-d2-routine-card-line.png | Tab-One-800 | PASS | "You did these exercises on Saturday." (saved the same day, a Saturday: weekday as the spec says for 0-6 days) |
| started once (the line goes) | rel-f438p-f0-tab-after-one-routine-start.png | - | UNTESTED | The card sits below the screen edge in this picture, so the missing line is not shown |
| first workout (one orange card) | rel-f438p-c1-finish-first-top.png | Main | PASS | "Chest done", "Your first workout", "Kg lifted", "700 kg" (40 x 10 + 30 x 10 = 700), "Your number to beat next time.", facts "2 min · 2 sets" with no kg; no grey kg card |
| later workout, more than the previous one | rel-f438p-e2-finish-second-top.png, rel-f438p-f1-finish-third-top.png | New-Later | PASS | 750 kg, "+50 kg more than previous" (750 - 700), "Previous: 700 kg"; then 850 kg, "+100 kg more than previous" (850 - 750), "Previous: 750 kg in Push day on 19 Dec" with its arrow; "See each exercise"; facts without kg |
| a lighter day | rel-f438p-g1-finish-lighter-top.png | - | PASS | 700 kg after 850: "Lighter than previous. Every workout counts.", dark text on orange, no red |
| still works: saved as a routine (card look) | rel-f438p-c2-saved-routine-card.png | Main (board 8 look) | PASS | Green tick in a circle, the name in a box with "Rename" beside it, exercises, the line |
| one routine workout does not move the card (neighbour, part A) | rel-f438p-f0-tab-after-one-routine-start.png | - | PASS | After 1 routine start, the short card stays on top, no Up next |
| member moves to routines (neighbour, part A) | rel-f438p-g0-tab-after-two-routine-starts.png | - | PASS | After 2 routine starts: "Done: Push day" on top, then the slim row |
| discard (neighbour) | rel-f438p-h1-tab-after-discard.png | - | PASS | After "Discard workout" the tab shows no open workout ("Done: Push day" card, no Resume) |

## Differences from the board (not bugs by the spec, listed for the owner)
1. Workout 2 (the first run of the new routine) shows "Previous: 700 kg" without "in <workout>". The first workout was
   not started from the routine, so the comparison falls back to the previous workout of the same kind, which has no
   name line (coachNote comparisonWorkout). The board New-Later shows "Previous: 1,240 kg in Chest, Back & Arms".
   From workout 3 on, the line reads "Previous: 750 kg in Push day on 19 Dec".
2. The comparison line adds "on 19 Dec" where the board has no date.
3. On the lighter day a tip card ("Short sleep or too little protein ...") sits above the orange card.

## FAIL found here (part A requirement, seen on this screen)
- "Short body-part card for members with saved routines": at 360 dp and font 1.3 the first routine card under
  "My routines" is NOT on screen without scrolling: rel-f438p-d1-tab-one-routine-top.png and
  rel-f438a-j1-one-routine-full-card.png show only "My routines (1)" and a sliver of the card's top edge behind the
  chat button. The heading "Train by body part" also wraps to 3 lines beside "Start empty workout". The board
  Tab-One-800 shows the heading on one line and the routine card in view.

## UNTESTED on the phone (try it)
same exercises as a routine; Basic member at the routine limit; Plus member with 4 routines; gym plan routines do not
count; a repeat of a deleted routine; slow read; just finish (no ask card when routines exist); double tap; finish
fails; the routine cannot be saved; the limit is reached at the same moment; app closed before the summary (9.7);
offline save; three/four body parts, name already used, cardio only, a repeated workout keeps its name (unit tests
in routineSaveChoice.test.ts); not now; an older routine; restored backup (9.5); the not-saved card and its buttons;
the guide card retired; a member who follows a gym plan; the demo; still works: finish an edit; target box (9.1);
360 x 640 frame (Finish-Short) not run: the owner profile is 360 x 800.

## Final assessment
1 critical issue (the routine card below the fold on the short-card tab, part A requirement). Task 10.4 is done for
360 x 800 only. The UNTESTED scenarios above need the uf438b UAT part (task 6.1) or a hands-on try before archive.
