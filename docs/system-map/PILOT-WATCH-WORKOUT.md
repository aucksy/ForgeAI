# Pilot of audit method v2: the watch workout screen

Card R-663 (light lane, test only, no app change). Run on 29 Nov 2026 by session bdfb8df3 for the main audit chat.
Method: AUDIT-METHOD-V2.md passes P1 (real-moment pictures, machine screen facts, fresh feel reviewers) and P3
(life events), on the Wear OS watch app. Same blind rules as the phone rounds (PILOT-ACTIVE-WORKOUT.md).

## The result in one line

The watch round fails. An independent scorer matched the findings to the 8 held-out watch items: 0.5 of 8 (6%) on the strict reading and 3 of 8 (38%) on the loose reading. The pass mark is 60%. On the 3 items of the old watch check (O-01, O-02, O-05) it is 17% strict and 67% loose (old score 17%). The scorer calls 4 of the loose matches word luck; without them the loose score is 1 of 8 (13%). The pictures themselves work: two fresh reviewers found 44 feel problems (many shared) and one blind item (O-02, the dead tick) shows plainly. But 5 of the 8 items are about numbers moving between phone and watch, a sensor that stops, a wish for a new display, a flow the run did not have, or a rare event. Pictures of one watch with no phone cannot show those. The method needs T16-T24 below before the watch is scored again.

## What ran

| Pass | What it did | Where the proof is |
|---|---|---|
| Method fixes T11, T12 (phone) | T11: every tap of phone part FEEL shuts the keyboard, reads a fresh tree, and taps where that exact label is a second later (round 2 tapped stale places 9 times). T12: L1 turns Android's sideways tip off and takes the picture again if a tip still covers the app. | Commit 0f09c9a68. Proof run 46258175072 (part FEEL). The proof run was in progress when this report was pushed (job `device-qa (partial)` 141334813053). Its log lines `T11` and `T12` and the `feel/taps.txt` pictures are the check. |
| P1 real-moment pictures (watch) | New `scripts/ci/watch_feel.sh` and `.github/workflows/watch-feel.yml`: the watch APK of wear-build run 46114742749 on a Wear OS 5 emulator (large round). Each moment is written into the watch's saved state as the phone leaves it, then the script taps, turns the crown and waits like a member. Part A: rest timer, +15 / -15 / Skip, leave the app and come back, the screen dims by itself, the rest runs out alone, a long rest with always-on screen off and on. Part B: next set, Done, the effort question left alone, a warm-up changed by tap and crown, a warm-up with no numbers, the largest text, every button of a set. 46 pictures, each with its screen tree and the saved state. | Run 46260377158 (sha 05e66a28b), artifact `watch-feel`, folder `feel/`, file `watch-facts.md`. |
| P1 machine screen facts | `watch-facts.md`: for each picture the words on screen, every button and its place, what app is in front, awake or dim, and the saved workout values. | Same artifact. |
| P1 feel reviewers | Fresh helpers who saw ONLY the pictures and a moment line (no phone in the test; "Not saved" comes from the test). Never the blind list or the phone rounds. fresh-eyes-screens gave 20 findings (FE1-FE20). screen-critic gave 24 findings (SC1-SC24) and checked `watch-facts.md` against the pictures (SC23, SC24). A separate fresh scorer saw only the two findings files and the 8 blind items, and gave the score. | This file, families below. |
| P3 life events (watch) | Leave the app with the side button (3 s, 13 s) and come back; the screen dims by itself during a rest (5 s, 40 s) and wakes; always-on screen off and on for 1-3 minutes; the rest ends with nobody touching the watch. | Pictures a2, a3, a4, a5 in run 46260377158. |

How the test runs with no phone: the watch's Data Layer service (Google Play services) is switched off, so the
watch's phone check gets no answer and keeps its workout screens. A set it sends then fails at once and the watch
shows "Not saved / Log this set on your phone / OK". That screen is the test, not the app.

## Score against the held-out blind set

Found = 1, partly = 0.5, missed = 0. Strict: the finding names the same fault. Loose: a finding points at the same place.

| Blind item | The fault | Strict | Loose | Closest findings | Can a watch picture show it? |
|---|---|---|---|---|---|
| O-01 | Warm-up weight and reps do not sync reliably between phone and watch | 0 | 0.5 | SC3, SC24 | No: needs the phone too |
| O-02 | The watch tick (Done) goes dead on a warm-up typed by hand | 0.5 | 1 | FE8, SC3 | Yes: picture b4 shows a grey tick and no boxes |
| O-03 | Wanted: step count on the left, heart rate on the right | 0 | 0 | none | No: a wish, not a fault |
| O-04 | After the effort of a main set, ask for the drop set values at once | 0 | 0 | none | Only with a drop set in the run (none here) |
| O-05 | The watch workout screen goes to the background by itself | 0 | 0.5 | FE4, SC8 | Only in a long left-alone run (5 min here: it stayed in front) |
| F224 | Heart rate stops when the watch screen dims | 0 | 0.5 | FE14, SC2 | Yes: a3-dim and a5 always-on show no heart number, but nobody named it |
| F226a | The watch asks effort on warm-up sets | 0 | 0 | none | The fault is gone in this build: Done on a warm-up (b3) asks no effort |
| F226b | An effort picked on the watch does not reach the phone | 0 | 0.5 | FE7, SC9 | No: needs the phone too |
| **Total** | | **0.5 of 8 = 6%** | **3 of 8 = 38%** | | |
| Old 3 (O-01, O-02, O-05) | | 0.5 of 3 = 17% | 2 of 3 = 67% | | old score 17% |

## Findings, by family

Worst first. Each family lists the findings that share one cause. This is an audit: nothing is fixed here.
The main audit chat decides the fix cards. "Real?" says whether the cause is the app or the test.

**W1. Dead ends: the member cannot finish the step.** Real (O-02 on the watch).
- b4 empty warm-up: "- lb x -", no boxes to tap, a grey thin-outline tick that looks switched off, no hint (FE8, SC3).
- The row looks broken: "lb" sits lower than the dashes and "x" higher (FE9). ("lb" itself is the test's own unit choice.)
- No undo after Done or Skip (SC6).
- a5-wake: after a long rest the screen stays dim with no -15, +15 or Skip (FE14, SC2). Probably the test: see "Not real findings".

**W2. The dial changes a number the member did not pick.** As built (R-455), but the member gets no sign.
- Weight tapped, crown turned, reps changed 10 to 1 (FE1, SC1). The pick lets go after about 3-4 s with nothing on screen (FE2).
- The number boxes jump sideways when a number gets shorter, so the target moves under the finger (SC10).
- The unpicked number turns grey and looks switched off (SC17). The thin arc on the right edge looks like a scrollbar (FE15, SC16).
- "Turn the dial . 1 rep steps" reads oddly (SC18).

**W3. The rest timer: its end and its life off the app.** Real.
- When the rest runs out the screen just turns into the set screen: no "Rest over", no overtime count, no buzz in the pictures (FE3, SC4).
- Leave the app and the countdown is gone: the watch face shows only a small "M" icon (about 15 dp) whose spoken label is "MettleUp running in the background", not the time (FE4, SC8).
- The ring does not match the time (1:52 of 2:00 with the ring at about 80%) (SC13).
- During one dim rest the ring and "Next" line change from orange to white (FE19, SC11). Could be burn-in care.
- "-15" and "+15" do not say seconds and look dimmer than Skip (FE16).

**W4. The effort question.** Real.
- It goes away by itself after about 5 s; only an unlabelled grey ring warns; nothing says the rating was dropped (FE7, SC9).
- The 8 effort buttons are about 41 x 30 dp: under the 48 dp touch size (SC5). Asked after every working set (FE18).
- The scale jumps from 9 to 10 with no 9.5 (SC14).
- At the largest text "How hard was it?" runs into the top row of buttons (FE6, SC12).

**W5. Words and labels.** Real.
- "Previous 60 kg x 8" right after 62.5 x 8 reads like the set just done. It means last workout. Shown twice per rest (FE5, SC7).
- The circled "W" has no word; a warm-up counts as "Set 1 of 4" (FE10).
- The rest screen does not say which set is next or if it is the last (FE11, SC21).
- The line under "Set 1 of 4" is sometimes the hint and sometimes "Previous"; working sets never show the hint (FE12, SC15).
- The reps box has no label; the weight box says "kg" (FE13). The heart number has no "bpm" (FE17).
- Done has no spoken label, so screen readers and voice control cannot find it (SC19).
- "Not saved" does not say which numbers to log on the phone (SC20). (The screen itself comes from the test.)

**W6. Missing against the leading watch apps.** Product choice for the main chat.
- No rest time on the watch face, no overtime buzz, no undo toast, no "Exercise 2 of 5", no next exercise, no total time (SC22, FE20).

**W7. Heart rate in the dim screen (my own reading of the pictures, not a reviewer finding).** Real (F224).
- a3-dim and the a5 always-on pictures show no heart number. Both reviewers saw "looks dim", neither said "heart rate gone". See T17.

## Hevy on the watch, side by side

| Moment | Hevy (Wear OS / Apple Watch) | MettleUp watch (this run) |
|---|---|---|
| Heart rate in a workout | Shown on the workout screen | Shown while the screen is on; gone when the screen dims (a3, a5 always-on) |
| Phone link | Live sync with the phone; sets saved on the watch sync on reconnect | A set needs the phone at once; with no phone it says "Not saved" and asks you to log it on the phone |
| Rest timer | Starts when a set is marked done | Starts after Done; here it also started after a set that was not saved (b1) |
| Effort (RPE) | Per set, only when turned on in Settings > Workouts > RPE Tracking | Asked after a working set; not asked on a warm-up (b3) |
| Steps | Hevy shows none; steps come from the watch's own fitness app | None |

Sources: Hevy on Google Play (play.google.com/store/apps/details?id=com.hevy), Hevy workout settings
(hevyapp.com/features/workout-settings), Hevy help (help.hevyapp.com/hc/en-us/articles/33106320824727),
Android Authority Hevy review, Wear OS help (support.google.com/wearos/answer/6056874), Hevy on the App Store (id1458862350).

## What this test cannot see

- The phone side: whether a warm-up changed on the watch reaches the phone (O-01), whether an effort picked on
  the watch reaches the phone (F226b), and how the phone handles a warm-up typed there (O-02, phone side).
  These need a real phone and watch pair.
- A real crown: the emulator's one crown click moves about 3 steps and the test's "up" click turns down.
- Body sensors: heart rate is the emulator's made-up data.

## Not real findings

- "Not saved / Log this set on your phone / OK" after every Done: no phone exists in the test.
- "Starting..." in picture a1-rest: the watch system's own opening splash (the app opened 6 s before).
- b3 dial: weight tapped, then the dial changed the reps. The test waited about 5 s between the tap and the
  turn, so the app's 3 s choice time ended and the turn picked the reps (as built in R-455). Each test click
  moved 3 steps the wrong way (10 to 1, then 1 to 7). Worth one look on a real watch: is 3 s long enough
  between a tap and the first turn?
- a5-wake still dim with no buttons: the app's own dim (R-442) comes back on a touch. The test woke the watch
  with a wake key only, which the app does not count as a touch. Probably the test; T23 checks it.
- b4 "lb": the test sent that warm-up in pounds. Every other screen says kg.
- Run 1 only: the "Enable Google Play services" box and "Phone not connected": the first set-up switched off all
  of Google Play services. Run 2 switches off only the Data Layer service.

## What the method itself needs

| # | What went wrong in the watch round | Change to the pass |
|---|---|---|
| T16 | 3 items (O-01, F226b, and the phone side of O-02) are numbers moving between phone and watch. The test has no phone, so no picture can show them. | Pair a phone emulator with the watch emulator in one cloud job. Until then, mark these items "needs a real pair" and check each once on his phone and watch. |
| T17 | F224 is in the pictures (a3-dim, a5 always-on: no heart number), but no reviewer named it. A fresh eye sees "dim", not "a number is missing". | Add a heart-rate line to each picture in `watch-facts.md` (shown or not, value), and log the heart samples per minute, dim against awake. A gap is a finding by rule. |
| T18 | O-03 (steps on the watch screen) is a wish. A fresh eye does not miss what was never there. | Run the leader step per screen: put Hevy's, Strong's and Fitbit's watch workout screens next to ours and ask "what do they show that we do not?". |
| T19 | O-04 needs a drop set. The run had none. | Add a part-B moment: a main set with a drop set after it. Done, effort, then a picture of what comes next. |
| T20 | O-05 is a rare event. In 5 minutes left alone (a5) the app stayed in front. | Add one long left-alone run: 20 minutes or more, screen dim, no touch, a picture and the "app in front" fact every minute. |
| T21 | `watch-facts.md` did not match 3 pictures (a1-rest, b6-t1, b6-t2): the tree was read just before or after the picture. | Read the tree and take the picture in one step; take both again if the screen changed between them. |
| T22 | `watch-facts.md` has no button sizes, shows the planned numbers (not the ones sent), has no flag for the app's own dim look, and no ring share. | Add each button's size in dp, the last values sent, a dim-look flag, and the ring's share against the time left. |
| T23 | The wake step sent a wake key. The app's own dim (R-442) waits for a touch, so a5-wake stayed dim. | Wake by a real touch on the screen, then take the picture. Keep the key wake as a second case. |
| T24 | The test waited about 5 s between the weight tap and the crown turn, so the app's 3 s pick time ended (b3). | Turn the crown within 1 s of the tap. Add one case at 4 s on purpose, to show the switch to reps. |

## Next screen

**Do not score the watch again with pictures alone.** First:
1. T16 (a paired phone and watch in one cloud job), or one short check on his real phone and watch for O-01, F226b and O-05.
2. T17, T19, T20 and T23 in `scripts/ci/watch_feel.sh` (cheap: the same run, more moments and fact lines).
3. Then run this watch round again. The workflow `watch-feel.yml` is ready to reuse; give the reviewers only the new pictures.

**Next screen for the picture method:** the full run on the other 4 main phone screens and the admin panel
(AUDIT-METHOD-V2, step 2). On the phone the method scored 62.5% (round 2), so it is ready there.
