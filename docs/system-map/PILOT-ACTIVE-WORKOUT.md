# Pilot of audit method v2: the active workout screen

Card R-654 (light lane, no app change). Run on 29 Nov 2026 by session bdfb8df3 for the main audit chat.
Method: AUDIT-METHOD-V2.md, section "How we prove it works before using it", passes P1, P2 and P3 on one screen.

## The result in one line

**53%: 8.5 of 16 blind problems (7 found, 3 partly). The pass mark is 60% (9.6 points), so the pilot FAILS,
by about one problem. The old method scored 6% on the same 16.** Of the 6 misses, 2 had no chance (the test
could not turn the phone or hold a name row: T10), 1 had no example history (T5), and 3 were in the pictures but
no reviewer named them (2 need the Hevy side-by-side: T6). The method finds far more than before, but it is not
ready. Fix T5, T6, T7 and T10, then run it again on the next screen.

**Round 2 (card R-662, same day, after the fixes T1-T10): 62.5%, 10 of 16 (8 found, 4 partly). PASS, but narrow.**
The strictest reading is 56%; an independent scorer gave 66%. Details: "Round 2 score" below. Next: the watch screen.

## What ran

| Pass | What it did | Where the proof is |
|---|---|---|
| P1 real-workout pictures | Cloud phone set to the owner's phone: Pixel width (360 dp), Monday 1 Mar 2027 10:00 IST, a ~500-workout Hevy history. A full Push A: 2 warm-ups, RPE, a drop set, a superset, every rest, the notification shade after ticks, finish. Font 1.3 (part W) and the largest font 2.0 (new part FEEL: every scroll step and one tap on each kind of control). | Owner build v0.80.0: run 45789912199 (set **B**). Main with R-637: runs 46229716571 and 46235752798 (set **N**). Font 2.0: runs 46234405462 and 46238865199 (set **L**). Artifact `qa-out-partial`, folders `real-workout/` and `feel/`. |
| P1 machine screen check | New `apps/mobile/qa/feel_facts.py` reads each picture's view tree: same text twice, same line on 3+ rows, a date with no label, text over 25 words, a control that opens something with no open/closed state, a box that changed size after a life event. | `feel/screen-facts.md` in the set L artifact. |
| P1 feel reviewers | Fresh helpers who saw ONLY pictures, a one-line moment and 5 worked examples from OTHER screens. Never the blind list. fresh-eyes-screens on set B (25 findings). screen-critic on B/N pairs (26 findings). screen-critic again on set L at the largest text, with the machine report (24 findings, 3 dropped as my brief's error). fresh-eyes-screens on run 3 panels and life events (15 findings). | This file, families below. |
| P2 training maths | One test file ran the REAL app code (start workout, PREVIOUS column, card source line, targets, row fill, hints) on 10 example histories under every setting: Any workout / Same routine, kg / lb, easy week on/off, rep ranges, jump sizes, plate step, Track RPE. 359 rows. A numbers-coach helper marked each answer, seeing only the table. | Coach: 215 OK, 62 WRONG, 69 SURPRISING, 13 BLANK. |
| P3 life events | In part FEEL on the live screen: turn the phone and back, a sideways app and back, home and back, screen off 25 s, app killed and opened again, offline and back, drag the last exercise to the top edge and hold 4 s, a tick then the shade, a panel left open 2 minutes. Pictures before and after each. | Run 46238865199, part FEEL passed. Pictures and view trees before and after each event in `feel/` (L1-L8). Two events did not happen as meant: L1 (the app stays upright, so turning the phone changed nothing) and L7 (no exercise name was on screen to hold). |

The method was planned from the blind misses (AUDIT-METHOD-V2 names them per pass). So this pilot shows the
passes CAN catch those faults. It is not a fully blind test. Blind set 3 (every new owner observation, held out)
is the real test.

## Score against the held-out blind set

16 blind problems sit on this screen. The helpers never saw them. Rules as in BLIND-CHECK-2: Found = a finding
names the same fault; Partly = same spot, related fault (half a point); Missed = nothing close.
Old method (BLIND-CHECK-2 and BLIND-CHECK): 0 found, 2 partly of these 16 = 6%.

| Blind item | What the owner saw | Result | Finding |
|---|---|---|---|
| O-08 | Too many sets carry an "i"; one note at the top would do | Partly | 3.1, 4.3, 8.4 (the "i" repeats the box; only set 1 gets it) |
| O-09 | The "i" text is too long and repeats the set list | Partly | 10.2 (said of the Target box text, not of the "i") |
| O-10 | The "i" shows no open or closed state | Found | 4.4, 10.1 |
| O-11 | Rep suggestions for isolation moves are wrong | Found | 1.2 |
| O-12 | Completed set cards repeat info lines | Partly | 3.2 (the box repeats the target; not the done cards) |
| O-36a | Empty space left of the row under the exercise name | Missed | No reviewer named it |
| O-36c | The date in that row has no label | Found | 4.1 |
| F223 | The rest time control does not look like a button | Found | 6.2, 10.3 |
| F227 | The next-set suggestion repeats last time (Air Squat 66 / 45 reps) | Missed | No P2 history had a reps-only move (T5) |
| F280 | The exercise menu adds warm-ups but not a drop set | Missed | The t06 picture shows the menu; no reviewer said "drop set is missing" (T6) |
| F283 | Dragging does not scroll the long list to the top | Missed | L7 found no name row to hold (T10) |
| F284 | KG / REPS thin after turning sideways and back | Missed | L1: the app stays upright, so nothing turned (T10) |
| F285 | Blank Previous under "Same routine", though done elsewhere | Found | 1.4 |
| F286a | Suggestion text twice, plain then grey italics | Found | 10.2 |
| F286b | The suggestion box repeats advice the rows show | Found | 3.1 |
| Rest before a drop set | A rest timer starts before a drop set; Hevy skips it | Missed | Picture w-34 shows it; no reviewer named it (T6) |

Total: 7 found + 3 partly × 0.5 = 8.5 of 16 = 53%. Without the 2 items the test could not reach (F283, F284):
8.5 of 14 = 61%. The rule counts all 16, so the result stays FAIL.

## Findings, by family

Severity: **S1** the member trusts a wrong number or loses work; **S2** confuses or slows them mid-set;
**S3** clutter or doubt; **S4** polish. Picture sets: B = owner build, N = main with R-637, L = main at the
largest text. "(blind X)" = this finding scores blind item X.

### Family 1. The suggested numbers do not fit the member's real history (P2)

| # | What the member sees | Why it feels wrong | Proof | Sev |
|---|---|---|---|---|
| 1.1 | Weight goes up but the reps barely drop: bench 100×8,8,8 to failure, next time 105×8,8,7; 110×8,7,7 on big jumps; 230 lb×8,8,8 in lb; RPE 8-10 last time, then 105×8 "at RPE 7"; a custom Y-raise 15→20 kg (+33%) "aim for 10" | Nobody adds 5% and keeps the same reps. The member fails the set and stops trusting the target | P2 histories 10 and 2, every setting | S1 |
| 1.2 | The member's chosen rep range is ignored: strength range 3-6 gets 8,8,7; an isolation move in 6-10 gets "aim for 12"; the higher range gets 95×12 after 100×8 with the reason "under 12 twice", which is not true (blind O-11) | The app asks for a range, then does not use it | P2 histories 4 and 10 | S2 |
| 1.3 | Heavy squat day (5-8 reps) copies the light day under "Any workout", the default: 92.5 kg × 10, when the last heavy day was 120 × 7,6,6 | The target is 25% too light and above the rep range; the member sees the app does not know which day this is | P2 history 6 | S1 |
| 1.4 | A move new to this routine shows "First time" and blank numbers under "Same routine", though the member did it 3-4 days ago in another routine (30 kg × 11,11,10; deadlift 180 × 6,6,5) (blind F285) | The member must remember last time's weight by heart | P2 histories 5 and 9b | S2 |
| 1.5 | In lb, a 17.6 lb dumbbell jumps to 25 lb (+42%); an easy week is heavier (20 lb) than the normal week | A rounding jump no coach would give; an "easy" week that is harder | P2 history 4 (lb) | S2 |
| 1.6 | Hints in weights no gym has: 132.3, 220.5, 55.1, 33.1 lb (drop-set hints too, while the main sets round to 87.5 lb) | The member cannot load that weight | P2 histories 8 and 10 (lb) | S3 |
| 1.7 | Push-ups: the range reads 20-31 and the goal is 31, while the routine says 25-30 | The goal is past the top of the member's own range | P2 history 3 | S3 |
| 1.8 | Easy week after an 8-week break asks for MORE reps; easy-week deadlift is 180 kg × 2 | Coaches drop the weight in an easy week and keep 3-5 reps | P2 histories 7 and 9 | S3 |
| 1.9 | Warm-ups typed by hand are lost when the other routine has no warm-up rows | The member types them again every time | P2 history 9b | S3 |

P2 gaps to add next time: the week after an easy week; a stall below the range; an assisted pull-up; a reps-only
move with RPE 10 (blind F227 was missed because no history had it).

### Family 2. Numbers change or disagree with no word

| # | What the member sees | Why it feels wrong | Picture | Sev |
|---|---|---|---|---|
| 2.1 | After the drop set, today's target drops from 1,620 to 1,080 kg ("180 to go"), with no note | The goal moved by itself; the member thinks they did less or the app lost a set | B, N w-33 → w-34 | S1 |
| 2.2 | The record card says "Most lifted 2,100 kg"; the box says target 1,080, 900 done | Two totals for one lift: which one is true? | B, N w-36 | S2 |
| 2.3 | "Previous set volume: 1,530 kg" is the whole of last workout's bench, not one set | The label says one thing, the number is another | B, N w-20, w-21, w-37, w-39 | S2 |
| 2.4 | After the drop set the rows read 1, D, 3, 4 and PREVIOUS moves down a row (set 3 shows old set 2) | The member compares against the wrong old set | B, N w-34..36 | S2 |
| 2.5 | "Rep record 100 kg × 6 (was 90 kg)" | A rep record compared with a weight; unclear what improved | B, N w-36 | S3 |

### Family 3. The same thing said twice, or too much to read mid-set

| # | What the member sees | Why it feels wrong | Picture | Sev |
|---|---|---|---|---|
| 3.1 | The box says "Set 2 aims for an extra rep to reach the target" and the orange "i" beside set 2 says the same (blind F286b; O-08 partly) | Same advice twice, in two places | B, N w-39 | S3 |
| 3.2 | One box holds "Today's target: 1,620 kg" and "1,620 kg to go", 3 wrapped orange lines, 5 lines before the first set: a quarter of the screen per exercise (blind O-12 partly) | The member scrolls past the same number to reach the sets | B, N w-20, w-37, w-38; L s00 | S3 |
| 3.3 | The Target box is one 45-word block for a screen reader, on 11 of 15 screens | Too long to take in at a glance | L s00..s10 (machine F4) | S3 |
| 3.4 | The shade shows the rest 3 ways: "00:17 left", "Rest 0:30", "ends 10:06 am"; the app says 0:23 in another format | Three clocks for one rest | B shade picture | S3 |
| 3.5 | An orange 0:30 on the card AND a 0:23 rest bar | Two timers; which one runs? | B w-22 | S3 |
| 3.6 | One action has four names: Done, Complete set, Log a set, the tick | The member is not sure they are the same thing | B shade, w-30, w-40 | S3 |
| 3.7 | The record card is 7 lines, says "100 kg" twice and covers sets 1 and D during the rest | Hides the sets the member needs next | B, N w-36 | S3 |
| 3.8 | Two different alert styles for the same moment (rest over) | Feels like two apps | B, N w-30 vs w-40 | S3 |

### Family 4. Things with no label

| # | What the member sees | Why it feels wrong | Picture | Sev |
|---|---|---|---|---|
| 4.1 | Each card row "⏱ 1:30  22 Feb · Push A": neither the time nor the date says what it is (blind O-36c) | The member guesses: a timer? a due date? R-637 now says "Previous: 22 Feb · Push A" | B w-20 | S3 |
| 4.2 | The notification shows "01:52" (workout time) and cuts the reps | Reads like a rest countdown that is wrong | B, N w-30 | S2 |
| 4.3 | Small orange "i" dots next to sets 2 and 3, about 16 dp, no word (blind O-08 partly) | Hard to see, hard to hit, no hint what they say | B, N w-37, w-39 | S2 |
| 4.4 | The "i" ("Why set N aims this way"), the Target box, "More for X" and "Show how to do X" open things, but nothing shows open or closed (blind O-10) | The member cannot tell if the note is open or how to close it | L s00..s14 (machine F5) | S3 |
| 4.5 | A chat bubble top right and a down arrow top left, no words | Not clear what they do | B w-20 | S3 |
| 4.6 | "−15 / +15" with no "s" | 15 what? | B w-22 | S4 |
| 4.7 | PREVIOUS "90 × 6 @ 9": "@ 9" has no label (it is RPE) | Only RPE users know it | B, N w-20, w-36 | S3 |
| 4.8 | A tiny line "In use opens after each set" under Rest, which does not grow with large text | Reads as broken words | B, N w-22, w-33..39 | S2 |

### Family 5. "Where am I?": no current set, no next step

| # | What the member sees | Why it feels wrong | Picture | Sev |
|---|---|---|---|---|
| 5.1 | No row marks the set to do next | The member hunts for their place after each rest | B, N w-22..38 | S2 |
| 5.2 | The rest bar shows −15, Rest, +15, Skip and nothing about the next set (Hevy and Strong show "Next: set 2, 90 × 6") | The member scrolls to find the next weight | B, N w-22, w-39 | S2 |
| 5.3 | Superset: after the first move nothing says "now Triceps Pushdown, set 1"; "Superset A" is on both cards with no A1/A2; the orange edge also runs down a card without the chip | Pairing and order are unclear | B, N w-37..39 | S2 |
| 5.4 | After a round the alert says "Next: Lateral Raise, set 2" while Triceps shows 0 kg done, with no weight or reps | May name the wrong move | B, N w-40 | S2 |
| 5.5 | A warm-up is ticked, yet the button still says "Log a set to finish"; nothing says warm-ups do not count | The member thinks the tick failed | B, N w-22, w-31 | S2 |
| 5.6 | The rest button stays orange after the rest ended; other cards' buttons are grey | Orange = running or changed? | B, N w-31, w-33, w-37 | S3 |
| 5.7 | When the rest ends the alert offers "Complete set" with no weight or reps | It would log a set the member did not lift | B, N w-40 | S2 |

### Family 6. Controls that are easy to miss, misread or hit by mistake

| # | What the member sees | Why it feels wrong | Picture | Sev |
|---|---|---|---|---|
| 6.1 | A big orange "Finish workout" sits right under the rest bar's Skip | One slip ends the workout | B, N w-33..39 | S2 |
| 6.2 | The orange "0:30" rest control looks like a live timer, not a button (blind F223 partly) | The member does not know it changes the rest. R-637 now draws an outlined button with a pencil | B w-20, w-22 | S3 |
| 6.3 | RPE "—" on working sets does not look tappable; warm-ups show nothing | The member never finds RPE | B, N w-20, w-33 | S3 |
| 6.4 | A grey "Log a set to finish" with a tick looks like a dead button | Unclear if it can be pressed | B, N w-20 | S3 |
| 6.5 | Tick, KG and REPS boxes about 43-44 dp; the Target box "i" about 13 dp (48 dp is the norm) | Missed taps with sweaty hands | B, N w-20..39 | S2 |
| 6.6 | The RPE sheet: 9.5 "Maybe 1 more rep" and 9 "1 more rep left" read the same; no skip; it hides the rest timer | Hard to pick; the rest is out of sight | B, N w-32 | S3 |
| 6.7 | The rest countdown is no bigger than the workout clock at the top | The number the member needs most is not the biggest | B, N w-22 | S3 |

### Family 7. Layout at large text

| # | What the member sees | Why it feels wrong | Picture | Sev |
|---|---|---|---|---|
| 7.1 | "90 × 6 @ 9" wraps to two lines; the record medal squeezes "4"; "100" and "12.5" fill the KG box edge to edge | Rows look broken at the owner's text size | B, N w-20, w-36 | S3 |
| 7.2 | The sticky top bar cuts the target box mid-line; card header chips stack 2-3 lines, different on each card | Looks untidy and jumps while scrolling | B w-34, w-37, w-39 | S3 |
| 7.3 | The muscle tags (Chest, Triceps) are gone from the card since R-637 (moved to the menu) | Less context at a glance; small | N w-20 | S4 |

### Added by the third reviewer (largest text, set L)

The third reviewer (screen-critic) repeated 2.3, 3.2, 4.5, 5.1, 6.3 and 6.4 at the largest text and added these:

| # | What the member sees | Why it feels wrong | Picture | Sev |
|---|---|---|---|---|
| 8.1 | KG and REPS boxes come pre-filled (70 / 12) and look almost the same as numbers the member typed (only grey vs black digits) | The member cannot tell "suggested" from "done" at a glance | L s00, s01, s03, s06 | S3 |
| 8.2 | "Discard workout" is red text right under "Resume workout" on the Workout tab, and at the bottom of the live screen just above the bottom bar | One slip near the thumb risks the whole session | L s06, s07, t02 | S2 |
| 8.3 | The top bar says only "WORKOUT DURATION": no routine name ("Pull A"), no "0 of 3 exercises" | The member cannot confirm they started the right routine or see progress | L s00..s14 | S3 |
| 8.4 | Only set 1 gets the "fell short" note and the "i", though set 2 also fell short last time (70 × 11) | The rule looks random, so the member doubts the targets (related to blind O-08) | L s01, s06 | S3 |
| 8.5 | The orange "i" sits on top of the set number, about 12 dp across | Clashing shapes; far below a 48 dp tap | L s00, s01, s03, s06 | S3 |
| 8.6 | The REPS column header breaks mid-word as "REP / S" | Broken word on every exercise at the owner's text size | L every table | S3 |
| 8.7 | Rows wrap: "70 × 12 / @ 7", warm-up "32.5 × / 15" with smaller digits, so rows have uneven heights | Untidy table at large text (same family as 7.1) | L s01, s03 | S4 |
| 8.8 | The pause sheet's close X sits halfway down; "Pause Workout Timer" is a plain text row in Title Case | Does not look like a button; capitals unlike the rest of the app | L t01 | S4 |
| 8.9 | The progress bar at 0 kg done is an empty grey line | Reads as a divider, not progress | L s00, s02, s04 | S4 |
| 8.10 | PREVIOUS header is smaller than SET, KG, RPE; the floating chat bubble is cut by the screen edge on the Workout tab; "Workout" 4 times on that tab | Polish | L every table, t02 | S4 |

Dropped from the third reviewer: "the down arrow opens a timer" and "two taps do two things" (my brief named the
wrong control; tap 1 was the workout clock, which opens the pause sheet by design, and tap 2 was the minimise arrow);
"a 9-month-old Previous date" (the test phone's date is 1 Mar 2027, so 26 Feb is 3 days ago).

### Life events (P3, set L, run 46238865199)

| # | What the member sees | Why it feels wrong | Picture | Sev |
|---|---|---|---|---|
| 9.1 | The phone closed the app mid-workout. On opening, the member lands on the Workout tab ("Workout in progress", "Resume workout"), not on the live workout. A red "Discard workout" sits right under Resume | One extra tap to get back, and the risky button is next to it (same as 8.2) | L5 after | S3 |
| 9.2 | The exercise menu wraps "Counting" as "Counti / ng" at the largest text | A broken word in a menu (same family as 8.6) | t06 | S4 |

No change seen after: a sideways app and back (L2), home and back (L3), screen off 25 s (L4), offline and back (L6).
The machine said 4 boxes changed size after every event (for example "Log a set to finish" 674x117 to 960x171).
The pictures show no change, and the same 4 numbers on every event point to the check, not the app (T10).
Not tested: turning the phone (the app stays upright, so blind F284 had no chance) and the drag at the top edge
(blind F283: the step found no exercise name on screen to hold).

### Added by the fourth reviewer (run 3 panels and life events, set L)

The fourth reviewer (fresh-eyes-screens) saw s00, t05, t06, t07, t08, t19 and L5 after. It repeated 2.3, 3.1,
3.2, 4.7, 4.8, 8.6, 9.1 and 9.2, and added these:

| # | What the member sees | Why it feels wrong | Picture | Sev |
|---|---|---|---|---|
| 10.1 | The member taps the orange "i" by set 1 and nothing opens; only the rest bar shows | The tap seems to do nothing, so the member never learns why set 1 aims for 12. The dot is about 12 dp (8.5), so a finger can miss it; either way the member gets no answer (blind O-10) | L t19 | S2 |
| 10.2 | Tapping the Target box shows the reason twice: plain text, then grey italics with a long plan for every set. The end is cut off under the bottom button (blind F286a; O-09 partly) | Too much to read between sets, the end is hidden, the set rows move out of sight | L t08 | S2 |
| 10.3 | The "Rest 1:30" chip runs off the right edge of the card | The rest control looks broken and only half tappable (blind F223, with 6.2) | L s00 | S2 |
| 10.4 | The rest picker highlights "Default · 1:30", and a second "1:30" chip below it is not highlighted | The same time twice: which one is picked? | L t07 | S3 |
| 10.5 | The exercise menu: "Counting: Weight as typed" does not say what is counted; "Swap exercise" says "This workout" with no way to swap for good; "Body part: Lats" is plain info among the actions | The member leaves the setting alone; the info row looks like a button | L t06 | S3 |
| 10.6 | The exercise page: the tab "Summar / y" and the header "Se / t" break mid-word; "162 workouts" has no "yours"; "3 days ago" here but "26 Feb" on the workout screen | Broken words and two date styles slow the glance (same family as 8.6) | L t05 | S3 |
| 10.7 | The exercise page has no workout clock and no "back to workout" bar, only a small "<" | The member feels they left the workout. Leading apps keep the live session pinned | L t05 | S3 |
| 10.8 | During a rest, the rest bar and "Finish workout" cover the set table; "840 kg done · 1,680 kg to go" leaves "go" alone on a line | The set rows hide at the moment the member needs them | L t19 | S3 |
| 10.9 | After the phone closed the app, the "Workout in progress" card says only "No sets ticked yet": no time used (34 min) and no exercise name | The member cannot tell if the session was kept | L5 after | S3 |
| 10.10 | A big "Your workouts are only on this phone… Turn on backup" box sits right under the red "Discard workout" | A sales box mid-workout, next to a delete button (with 8.2, 9.1) | L5 after | S3 |

Checked: before L5 no set was ticked (the view tree shows "0 kg done"), so "No sets ticked yet" is true. 10.9 is
about what the card leaves out, not lost data.

## Not real findings (made by the test, or approved design)

- Rest 0:30 on every set (B w-20..36): the test flow sets 0:30 to save time.
- Set 2 "missing" (B w-33..34): the flow made set 2 the drop set. The silent target drop it causes IS real (family 2).
- "Previous: 22 Feb · Push …" cut on one line (N w-20, w-21): the owner's approved R-637 design.
- R-637 fixed during the pilot: "Superset A · Previo…" cut and the 27 dp rest button (W re-run 46235752798: chip alone,
  source line and a 48 dp rest button under it).

## What the method itself needs (fix the pass, not the mark)

| # | What went wrong in the pilot | Change to the pass |
|---|---|---|
| T1 | My brief to the third reviewer named a tap wrongly ("the control at the top left"). It then wrote 2 false findings. | Copy each tap's real label from `feel/taps.txt` into the brief. Never describe a tap from memory. |
| T2 | Machine check F5 ("opens something, no open/closed state") also fired on menu rows ("More for X", "Show how to do X") and the Target box. Only the "i" was real. | Run F5 only on controls that open and close in place (a note, a fold). Skip rows that open a new sheet or screen. |
| T3 | Machine check F2 ("same line on 3+ rows") fired on the set-row controls (tick, KG, REPS). That is a table, not a repeat. | Skip rows inside a set table for F2. |
| T4 | The machine check did not see wrapped words: "REP / S" and "70 × 12 / @ 7". Only the reviewer's eye saw them. | Add F7: a word or a number pair split across two lines. |
| T5 | P2 had no reps-only move with RPE 10, so blind F227 had no chance. | Add these histories: a reps-only move at RPE 10; the week after an easy week; a stall below the rep range; an assisted pull-up. |
| T6 | The rest before the drop set is in the pictures (w-34). No reviewer flagged it: a fresh eye cannot know that Hevy skips it. | Run the method's "category leader side by side" step: a Hevy picture or behaviour row next to each of ours. |
| T7 | Sheets and menus were only photographed when a tap happened to open them. | Open and photograph every sheet and menu the screen has: the "i" text, the exercise menu, the rest sheet, the RPE sheet. |
| T8 | Feel run 2's tap pass left the app; its pictures were of the home screen. Fixed during the pilot (commit 1892a533: a fresh view tree for each tap, a safe way back, a check that the workout is still on screen). | Keep the "still on the workout?" check before every tap picture. |
| T9 | Set B (the owner's build v0.80.0) carried faults that main had already fixed (R-637). | Score on main. Use the owner's build only as the "before" side of a pair. |
| T10 | Life events: L1 did not turn the screen, L7 found nothing to drag, and the machine's "size changed" fired with the same numbers on every event. | Check the sideways picture is wider than tall and stop if not; scroll until an exercise name shows before the drag; compare sizes only between trees from the same tool and scroll place. |

## Round 2 (card R-662): the number findings

Round 2 ran only the parts the method fixes T1-T10 change. This part has the number check (P2) and the Hevy list.
The picture part and the new score of the 16 blind items are further down, under "Round 2 score".

What ran for the numbers:
- The P2 test now has 14 example histories: the 10 from round 1, plus 4 new ones (T5): (11) push-ups with every set
  at RPE 10, twice the same; (12) the week after an easy week; (13) bench stuck below the rep range for 3 workouts;
  (14) an assisted pull-up with 30 kg of help.
- Real app code on a real database (sql.js), one test file, one worker, 12 seconds.
- The full table: `docs/system-map/PILOT-P2-TABLE-ROUND2.md` (446 rows). The line numbers below are lines of that file.
- A fresh coach reviewer (numbers-coach) read the whole table. It never saw round 1 or the blind list.
- Result: 152 of 446 rows wrong, 68 more blank or odd.
- The Hevy side by side (T6): `docs/system-map/PILOT-LEADER-ROWS.md`. 39 rows. Hevy's public pages say nothing about
  10 of our controls. Hevy has 11 controls that we lack.

### R2 number findings, worst first

| # | How bad | What the app shows (history, lines) | What a coach expects |
|---|---|---|---|
| C1 | S1 | History 6, Any workout, kg and lb, easy off and on (lines 207-216): the heavy-day squat (5-8 reps) is planned from the LIGHT day, 92.5 kg x 10, 10, 10. The box shows a drop, 2,970 to 2,775. | The heavy day follows the last heavy day (120 x 7, 6, 6). "Same routine" (lines 217-226) already does this. |
| C2 | S1 | The rep-range setting gives targets outside the new range. History 4, strength 6-10 (lines 151-159): "All sets reached 10" (they did 13-15), and every isolation lift is told 12 reps. History 10, strength 3-6 (lines 349-351): 105 x 8, 8, 7. History 10, higher 12-20 (lines 352-354): 100 x 8 becomes 95 x 12. | Reps inside the chosen range. A heavier weight aimed at 8-10, or no change on small isolation lifts. About 107.5-110 x 5-6. About 80-82.5 kg x 12. |
| C3 | S1 | Logged RPE is not used. History 10, Track RPE on (lines 358-360): 100 x 8 at RPE 8, 9, 10 becomes 105 x 8, 8, 7 at RPE 7. History 11, every RPE-on setting (lines 364-366, 369-371, 374-376, 379-381): every set at RPE 10, the same twice, and the app says "add 1 rep" (19, 16, 14) at RPE 7. | Hold or cut the weight after an all-out set. For the push-ups: a change, not one more rep (an extra set, rest-pause, an easier version, or hold at 18, 15, 13). 19 reps at RPE 7 is not possible when 18 is all-out. |
| C4 | S1 | History 4, lb (lines 88-90, 118-120): the lateral raise goes 17.6 lb to 25 lb x 12 (+42%). The kg version only goes 8 to 10 kg. Easy week (lines 97-98, 127-128): 20 lb, heavier than last time, while the text says "the same weights". | 20 lb, the next dumbbell, reps first. An easy week is never heavier. |
| C5 | S1 | History 2, Any workout, kg, 5 kg machine step (lines 45-47): 15 x 12 becomes 20 x 10, 10, 10 (+33%, almost no rep loss). | Keep 15 kg and add reps or a set. If moving up, aim for 20 x 6-8. |
| C6 | S2 | After a weight jump, the reps are set just high enough to beat last time's total, not to what the lifter can do. History 4 lateral raise, 8 x 15 to 10 x 13, 12, 12 (lines 73-75 and others). History 10 bench 105 x 8, 8, 7; lb 230 x 8, 8, 8; jumps large 110 x 8, 7, 7 (lines 323-363). History 2 cable 17.5 x 11 after 15 x 12. | After a jump, fewer reps: 10 kg x about 8-10; 105 x 5-6. "Jumps small" 102.5 x 8 is right. |
| C7 | S2 | "Same routine" says "First time" for a lift done days ago in another routine. The Previous column and hints are blank. History 5 (lines 197-206), history 9b (lines 320-322: "find a weight" for a 180 kg deadlifter). | "New in this routine. Last time elsewhere: 180 x 5, 5, 4", with those numbers as the hint. |
| C8 | S2 | kg and lb give different plans, not only different units. History 4 curl, lb (lines 94-96, 124-126): 25 lb x 16, 15, 15, above the 15 top, and the note says "Add 1 rep" while the weight went down. kg keeps 12 kg x 15, 15, 15. Also cable 11, 10, 10 vs 11, 11, 10; bench 8, 8, 7 vs 8, 8, 8. | The same plan in both units. |
| C9 | S2 | An easy week after the weight changed gives odd reps. History 13 easy week (lines 405-421): 80 x 3 (the 3 comes from the 90 kg sets). History 7 easy week (lines 236-252): 72.5 x 7, more than the normal comeback week's 72.5 x 6. | 80 x 5-6, or 90 x 3. An easy week never asks for more than a normal week. |
| C10 | S2 | Easy-week reps come from set 1 and are reused for set 2. History 11 (lines 368, 373, 378, 383): 15 reps, the same as last time's set 2 done at RPE 10. That leaves zero reps in the tank. History 3 (lines 52-72): 27 vs 28 last time. | Each set's own last result minus 3. |
| C11 | S2 | History 7 comeback, easy off (lines 233-250): the "beat last time" box shows a big loss, 2,160 to 1,305. "Aim for 6" is low. | Hide or relabel the box for a comeback. About 72.5 x 8 after 80 x 10. |
| C12 | S2 | History 9, every setting (lines 282-314): the third warm-up is dropped. Only 60 x 8 and 100 x 5, then 180. | Keep the third warm-up (about 140 x 3). |
| C13 | S2 | History 3, bodyweight-all default (lines 48-67): the rep range stretches to "20-31" to fit the target. With bodyweight-all off (lines 68-72): 20-30. | The range stays 20-30. At the top, suggest a harder push-up. |
| C14 | S3 | lb hints show weights you cannot load: 132.3 and 220.5 (history 9), 55.1 and 33.1 (history 8 drops), "Assist 66.1 lb" (history 14 easy week). | 135, 225; round like the main sets. |
| C15 | S3 | History 13, jumps small (lines 422-424): the step down is still 80 kg. | About 85 kg. |
| C16 | S3 | History 14, easy off (lines 428-450): no box for the assisted pull-up. | Show progress, for example "help 30 to 25 kg". |
| C17 | S3 | History 13, lb (lines 407-409, 417-419): "under 8 reps twice at 200 lb", but the Previous column shows 198.4, and it was 3 workouts. | The weight as shown, and the right count. |

The coach called these right: history 1, history 12 (the week after an easy week builds on the last heavy day),
history 13 normal weeks, history 14 kg normal weeks, history 6 "Same routine", history 8 main sets.

Histories the coach says to add next time: bench with "jumps small" AND no 1.25 kg plates together; a set marked
failure, or a workout with only 2 of 3 sets logged; a weighted move (+10 kg) in lb, and a timed plank.

Note: one test mistake was found and fixed before the coach saw the table. My first history 12 did not mark the
easy-week workouts the way the app does (the `easy_week` flag), so the app built on the light days. With the flag,
the app builds on the last heavy day. That is not an app fault.

### Round 2 score

What ran for the pictures:
- Run 46246681176 on main, with the method fixes of commit 46182fb8. Part FEEL at the largest text (font 2.0),
  the owner's phone width (360 dp), Monday 1 Mar 2027 10:00 IST, a ~500-workout history.
- T7: every sheet and menu was opened and photographed (k01-k08: the Target box and its "i", the exercise menu,
  the rest sheet, the RPE and set type sheets, the timer sheet, the demo page).
- T10: L1 turned the app and back, L7 found a name row and held the drag, and the new L9 made the window wide and back.
- Two fresh picture reviewers saw ONLY the pictures, the moment line and the Hevy rows (T6): fresh-eyes-screens
  (32 findings) and screen-critic (30 findings, plus a check of the machine screen-facts report). Neither saw
  round 1 or the blind list. The coach's 17 number findings are above.
- A third fresh helper scored the 16 items on its own, from the three finding lists only.

Same rules as round 1. Only round 2 findings count (fe = fresh-eyes, sc = screen-critic, C = coach).

| Blind item | What the owner saw | Round 1 | Round 2 | Round 2 finding |
|---|---|---|---|---|
| O-08 | Too many sets carry an "i"; one note at the top would do | Partly | Partly | fe8, sc10 (the "i" opens the same exercise text, not a reason for that set; not "too many") |
| O-09 | The "i" text is too long and repeats the set list | Partly | Partly | fe7, sc7 (said of the Target box text the "i" opens) |
| O-10 | The "i" shows no open or closed state | Found | Found | fe7, sc7 (no show-less, no open/closed sign) |
| O-11 | Rep suggestions for isolation moves are wrong | Found | Found | C2, C6 |
| O-12 | Completed set cards repeat info lines | Partly | Missed | sc21 names a repeated card line, not the done sets |
| O-36a | Empty space left of the row under the exercise name | Missed | Missed | R-637 changed that row on main; the fault is not in the round 2 pictures |
| O-36c | The date in that row has no label | Found | Missed | Main now shows "Previous:" before the date (R-637), so the fault is not in the pictures |
| F223 | The rest time control does not look like a button | Found | Found | sc8, fe22 (the chip loses its pencil; nothing says it can be changed) |
| F227 | The next-set suggestion repeats last time | Missed | Found | C10 (the new history 11 from T5) |
| F280 | The exercise menu adds warm-ups but not a drop set | Missed | Missed | fe11 lists what the menu lacks, but not a drop set |
| F283 | Dragging does not scroll the long list to the top | Missed | Found | fe17 ("the list does NOT scroll up", from the new L7) |
| F284 | KG / REPS thin after turning sideways and back | Missed | Partly | fe20, sc19 (PREVIOUS shrinks after the turn, not KG / REPS) |
| F285 | Blank Previous under "Same routine", though done elsewhere | Found | Found | C7 |
| F286a | Suggestion text twice, plain then grey italics | Found | Found | fe7, sc7 |
| F286b | The suggestion box repeats advice the rows show | Found | Found | fe7, sc7 ("Suggested: 70 kg" repeats the KG cells) |
| Rest before a drop set | A rest timer starts before a drop set; Hevy skips it | Missed | Partly | fe12, fe13 (names what Hevy does and that the card still shows 1:30; no picture of the timer running) |

**Total: 8 found + 4 partly x 0.5 = 10 of 16 = 62.5%. The pass mark is 60% (9.6). Round 2 PASSES.**
Round 1: 53%. The old method: 6%.

Read this result with care:
- It is narrow. If F227 counts only partly (C10 is about the easy week) and the drop-set rest counts as missed,
  the score is 9 of 16 = 56%, a fail. The independent scorer gave 10.5 (66%); it was unsure on O-10, O-12 and
  the drop-set rest.
- It is less blind than round 1. The fixes T5 and T10 came from round 1's misses, so F227 and F283 had help.
  Blind set 3 (new owner observations, held out) is still the real test.
- Two items fell from round 1 because main changed that row (R-637), not because the method got worse:
  O-36a and O-36c. Without them: 10 of 14 = 71%.

### Round 2 picture findings, worst first

Fresh-eyes and screen-critic found many of the same faults. They are merged here. Pictures are in the run
46246681176 artifact, folder `feel/`.

| # | How bad | What the member sees | Pictures | Found by |
|---|---|---|---|---|
| P1 | S1 | Rows move under the finger. When the keyboard or the rest bar opens, the list shifts and the next tap lands on the row below: the tap for set 1's RPE opened set 2; the tap to tick set 1 ticked set 2. No word says set 1 was left out. Part of this is the test tapping by position (T11), but a thumb does the same. | t30-t35 | fe2, sc4 |
| P2 | S1 | One tap on a green tick unticks the set with no word. When the rest ends, the rest bar goes and set 1's tick sits where Skip was. A late Skip tap unticks set 1 (840 kg done becomes 0). No question, no Undo. | t20, t40, t41 | fe1, sc14 |
| P3 | S1 | The list jumps to the top after Add set, after coming back from the exercise page, and after Undo. The member loses their place; the next tap hits the wrong exercise. | t11-t13, t21, t36, t37, t43 | fe3 |
| P4 | S1 | Every tick opens a full-screen "CABLE IN USE" page, also after a warm-up. "Show after every set" is ticked by default. The page hides the rest bar (-15, +15, Skip) and the list. Its only exit is "I'm back". Its "Previous 65 kg x 8" has no label. | t29, t34, t38 | fe4, fe5, sc2 |
| P5 | S1 | After one tick, a full-width bright orange "Finish workout" sits right under Skip and +15. Easy to hit by mistake. Hevy keeps Finish small, top right. | t18, t35, t43 | sc3 |
| P6 | S1 | The Target box takes about 40% of the card. At the top only the warm-up and set 1 show. After a tick, the rest bar and Finish cover every set row. Hevy puts the set rows right under the name. | s00, t18, t19, t37, t43 | sc1, fe9 |
| P7 | S1 | The cell being typed into has no highlight. The member cannot tell KG from REPS, or which row. | t09, t10, t15 | sc5 |
| P8 | S2 | The Target box says "Set 1 fell short ... aim again for 12" twice (plain, then italic), and "Suggested: 70 kg" repeats the KG cells. 7 lines, no "show less", no open/closed sign. After set 1 is done, it still talks about set 1. It names set 1 as short when set 2 was short too. | t08, t18, k01, k02, s00, s05 | fe7, fe26, sc6, sc7 |
| P9 | S2 | The small "i" on a set is about 12 dp, overlaps the set number, and opens the same exercise text, not a reason for that set. Under the rest bar it cannot be tapped. | k01, s00, t19 | fe8, sc10 |
| P10 | S2 | The "Rest 1:30" chip runs past the card edge on every card and loses its pencil, so nothing says it can be changed. The rest sheet shows "Default - 1:30" and "1:30" both, and has no "this rest only". | s00, s02, s05, t07, k04 | fe22, fe25, sc8, sc25 |
| P11 | S2 | "Previous set volume: 2,170 kg" is the whole exercise, not one set. It leaves out warm-ups and the drop set with no word. | s00, s02, s05 | fe6, sc9 |
| P12 | S2 | Words split across lines: "REP/S" on every card, "Summar/y", "Se/t", "Counti/ng", and "1,680 kg to / go". | all s, t18, k01 | fe10, fe24, sc11 |
| P13 | S2 | The exercise menu: values read like labels ("Counting - Weight as typed", "Swap exercise - This workout"); the "Body part" row does nothing; only Move up / down, no reorder list; no rest or kg / lb entry; Remove exercise is last, nearest the thumb, with no gap. | t06, t24, k03 | fe11, sc24 |
| P14 | S2 | The set type sheet has no line on what each type does, and no word that the rest before a drop set is skipped (Hevy skips it). Remove set is red and does not ask. | t27, t32, k06, s06 | fe12, fe13 |
| P15 | S2 | The notification is cut ("Lat Pulld...", "ends 11:1..."), shows no next set, has +15 s but no -15 s, and its "Done" is unclear. | L8 shade | fe15, sc17 |
| P16 | S2 | After a minimise or an Android close, the app opens on the Workout tab, not the workout. That card has no name and no time. A red Discard sits right below Resume. | t02, L5 after | fe16, sc16 |
| P17 | S2 | Drag: the dragged card is not under the finger, the other cards shrink, a big empty gap shows, and the list does not scroll up. After the drop: no "Moved", no Undo. | L7 held, L7 after | fe17, fe18, sc18 |
| P18 | S2 | After a turn and back, the warm-up's PREVIOUS "35 x 15" shrinks and stays small (L2-L9). In a wide window, KG and REPS stretch, PREVIOUS shrinks, and set 3's "@ 7" hides under the Finish bar. | L1, L9 | fe20, fe21, sc19, sc20 |
| P19 | S2 | The "+4 reps on previous" bubble covers the name and the menu, does not say previous what, and leaves nothing on the row after. | t18, t37, t43 | fe23, sc12 |
| P20 | S2 | Done rows: RPE stays "-" with no prompt, KG and REPS stay grey edit boxes, and the row shows no result. The warm-up's "Add RPE" does nothing. | t35, t42, k05 | sc13, sc28 |
| P21 | S2 | The weight keypad offers "-", "," and space. Reps need digits only. | t09, t15, t25 | fe28, sc15 |
| P22 | S3 | The header shows only the clock, no sets done or volume (Hevy shows both). The timer sheet has only Pause, no fix of the duration or start time (Hevy can). | s00, k07, t01 | fe31, fe32, sc22, sc26 |
| P23 | S3 | Two date styles: "Previous: 26 Feb - Pull A" on the card, "Previous - 3 days ago" on the exercise page. | s00, t05 | fe27, sc21 |
| P24 | S3 | Small or long text: "In use opens after each set" at about 7 pt; a 43-word privacy paragraph on the feedback sheet. | t18, t30, t03 | fe14, fe29, sc27, sc30 |

What works (fresh-eyes): the RPE sheet's plain meanings and green done rows; the keypad's -2.5 / +2.5, -1 / +1 and
"Copy to sets below"; the rest bar's -15 / +15 / Skip; the workout survives home, screen off, offline and an app
switch; "Log a set to finish" on the button.

### What the method needs next (round 2)

| # | What went wrong in round 2 | Change to the pass |
|---|---|---|
| T11 | After the keyboard or the rest bar opened, taps by a fixed spot hit the wrong control. 9 tap pictures (t11-t14, t22, t33, t34, t39, t43) do not show what the brief says: "Change set type" opened the Seated Cable Row demo. | After any keyboard, bar or sheet opens, read the view tree again and tap by label. |
| T12 | L1's sideways picture shows only Android's "See and do more" tip, never the app. | Close that tip first, or take the picture after it goes. Check the app is in the picture. |
| T13 | Machine check F4 ("45 words") fired on about 70 pictures. It counts the hidden screen-reader label, not what is on screen. | Measure the box height on screen. Skip text only a screen reader hears. |
| T14 | F5 still fires on choices, buttons and a checkbox. F2 fires when a cell and its stepper share a label. F7 fires on plain numbers and launcher names. | F5 only on folds that open in place. F2 skips a cell and stepper pair. F7 skips lone numbers and anything off the app. |
| T15 | L7 said "not compared", and L1's size check missed the PREVIOUS shrink. The machine also missed the cut Rest chip, the IN USE page, Finish next to Skip, the stale "Set 1" and the cut notification. | Compare the held picture with the one before. Compare text size per row, not only box size. |

### What card R-660 changed (29 Nov 2026, on main, not released)

Families 1 and 2 and the round 2 findings were fixed as one card (docs/changes/R-660.json, design docs/designs/R-660.md,
examples docs/designs/R-660-examples.md). Each row: the finding, what the app does now, the test that proves it.

| Finding | Now | Proof |
|---|---|---|
| 1.1, C5, C6 | A heavier weight aims for fewer reps (the equal-kilos goal, no top-up past last time); the box says why it is lower | r660StepUp, r660Pack H1-H4 |
| 1.2, C2 | Targets stay inside the chosen range; far below the range steps back after 1 workout, by the Weight jumps step | r660Range, r660Pack |
| 1.3, C1 | Not changed: "Any workout" still plans from the newest workout (his R-138). Rule B keeps the reps inside the range. Question for him | r660RightDay (range part) |
| 1.4, C7 | A move done in another routine is no longer "First time": free weights keep that plan; a machine row reads "Pick a weight · 10, 10, 9" | r660OtherRoutine |
| 1.5, C4, C8 | lb steps go to the next rack weight; an easy week is never heavier; kg and lb give the same plan; weights within 2 % count as the same | r660Units |
| 1.6, C14 | lb hints use weights on the lb rack, at or below last time | r660Units |
| 1.7, C13 | The push-up range stays 20-30 | r660Range |
| 1.8, C9, C10 | Easy week: each set's own last reps minus 3, at or below the rack weight. The 180 x 2 deadlift stays (his pushback 4) | r660EasyWeek |
| 1.9, C12 | Warm-ups typed last time come back, all of them | r660Warmups |
| 2.1 | Turning a working row into a drop set keeps the target and says so | r660Box |
| 2.2, 2.3 | The box says "Previous total", never "Previous set volume" | r660Box, memberWords |
| 2.4 | Rows read 1, D, 2 and PREVIOUS follows the working set (the shade and the watch: card R-661) | r660Box |
| 2.5 | "before: 90 kg × 6" with the reps | repRecords, repRecordsReal |
| C3, C16 | Not built: his decision (logged effort; an assisted pull-up box) | none |
| C11 | A comeback after 6 weeks or more shows no box | r660EasyWeek |
| C15 | Going lighter uses the Weight jumps size | r660StepUp |
| C17 | "under 8 reps in 3 workouts in a row at 200 lb", the weight as shown | r660StepUp |

Not done inside R-660: the finish screen still says "Lighter than previous" (and may add a sleep line) on a day
when every target was met but the total is lower because the weight went up (design 10e). It must land before
R-660 is released. Picture finding P11 ("Previous set volume") is fixed by the same 2.2/2.3 change.

## Next screen

**The watch workout screen.** Reasons:
- It is the same moment as this pilot (mid-set, mid-rest), so the passes carry over with few changes.
- 3 held-out blind items sit there (O-01 warm-up numbers do not sync, O-02 the tick goes dead on a typed warm-up,
  O-05 the screen goes to the background by itself). So the method can be scored again.
- All 3 are behaviour over time, which only the life-event pass (P3) and the real-workout pass (P1) can catch.
  That tests the two passes this pilot leaned on least.

Second choice: the finish flow (Finish workout, then the summary and the record cards), where findings 2.2, 2.5
and 3.7 point.
