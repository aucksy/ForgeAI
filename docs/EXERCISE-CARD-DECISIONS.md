# Exercise card decisions (record) — R-1020

**Read this before you add, bring back or change any note, hint, badge, switch or next-weight rule on
the live-workout exercise card.** If the owner (or anyone) asks to add one of the things below again,
quote the decision and its reason first, then discuss. A change of mind is fine; it must replace the
line here, with a new date.

Sources: the review page https://claude.ai/artifact/G7XcFTiFeNW3e1CfrqVSbf (independent reviewer, 12 Dec 2026),
the build plan `docs/plans/R-1020-simpler-exercise-card.md`, and `docs/CLAUDE-NOTES.md` R-1020.

## The one idea behind every decision

Our members have mostly never used a tracker. Every sentence on the card is something to read between
sets, with a weight in the hand. The category leaders (Hevy, Strong) show no coaching notes at all; apps
that do suggest numbers (Fitbod, Alpha Progression) show a number with no paragraph, and their users
complain when numbers jump for reasons they cannot see. So: **one rule people can predict, numbers instead
of sentences, and a note only when the numbers alone cannot say it.**

## Decided

| # | Decision | Date | Why |
|---|---|---|---|
| D1 | **One rule.** Each set aims for one more rep than the same set did before (see D1b for which workout). | 12 Dec 2026 | A rule a member can say back ("one more rep than last time") is a rule he trusts. Every extra rule made a number he could not predict. |
| D1b | **"Before" = that set's best at this weight in the last 3 workouts, not just the last one.** One bad day (sleep, illness, a rush) does not lower the next target. His yes, 12 Dec 2026: "Yes, best of 3". | 12 Dec 2026 | His words: the target "should not aim to beat that one bad session, but to beat the last best." Best-of-3 keeps the bar high after one bad day, but after 3 weak workouts it follows the member down, so nobody chases a number from long ago. It also replaces the old "aim again for the missed goal" rule (R-300) with something simpler that gives the same answer. Two workouts under the range bottom still step the weight back (D2). |
| D2 | **Weight goes up only when every set reaches the top of the rep range**; the first day at the new weight aims for the reps that weight predicts. Two workouts under the range bottom step it back. | 12 Dec 2026 | Same as Hevy Trainer (double progression). Safe, and easy to explain. |
| D3 | **Step-up day box reads "New weight X · Target Y"; step-back day "Lighter weight X · Target Y".** | 12 Dec 2026 | A total in kilos drops on a step-up day, and in orange it read as failing (F376). Leading with the new weight shows the good news. |
| D4 | **One switch only: "Suggest my next weight and reps"**, on by default, Plus. Off = works like Hevy: Previous numbers, Previous total and its bar. **No switch per kind of tip.** | 12 Dec 2026 | After the cuts there are about five rare notes; a row of switches asks a new member to learn the app's insides. Alpha Progression has one on/off; nobody uses per-tip switches. If one tip annoys people, fix or delete the tip, do not add a switch. |
| D5 | **No "fading sets move up" rule (R-952).** | 12 Dec 2026 | It was a second way to go up, it gave 25% dumbbell jumps, and it broke the one-rule promise. |
| D6 | **Easy weeks start off for new plans.** | 12 Dec 2026 | A surprise lighter week reads as a bug to a beginner, and a beginner does not need one in the first months. Members can turn it on. |
| D7 | **No "i" on the box and no marks on set numbers.** *14 Dec 2026, his newer word: "yes remove those i marks on set numbers" (R-1052). Set-number marks go; the box "i" STAYS until he names it.* A note that stays shows in the box itself. | 12 Dec 2026 | Few people tap a hidden "i"; a pulsing one is noise. What matters must be visible or not exist. |
| D8 | **No extra 1–2 reps added to make the total beat Previous** (R-576 top-up). | 12 Dec 2026 | It broke "one more rep" (one set aimed +2, others +1) and then needed a sentence to explain itself. |
| D9 | **No catch-up reps after a short set** (R-304). | 12 Dec 2026 | It piled reps on tired sets and changed targets mid-workout, the "numbers jump" complaint Fitbod users have. |
| D10 | **No separate "aim again for the missed goal" rule or its note** (R-300). | 12 Dec 2026 | Replaced by D1b (best of 3), which covers his bad-day concern without a second rule or a note. |
| D11 | **No "long rest, not raised" exception or its note** (F73). | 12 Dec 2026 | Rest times are noisy (a phone call); one rule for every set is easier to trust. |
| D12 | **No instant step-back after one workout under a new rep range.** It waits for a second workout, like every lift. | 12 Dec 2026 | One bad day is not a pattern; one rule for all lifts. |
| D13 | **No "Set 3 reached the top, so it moves up to 40 kg" note** (R-143 note; the row still shows 40 kg). | 12 Dec 2026 | The number already says it. |
| D14 | **No "no previous total to beat" note**; the box simply does not show that day. | 12 Dec 2026 | Explaining an absence is clutter. |
| D15 | **The unused "Stuck at a weight" offer and its hidden setting are deleted.** | 12 Dec 2026 | Dead since 5 Nov (R-350); members never saw it. |
| D16 | **RPE (effort) never changes the numbers.** | before 12 Dec 2026, kept | Beginners rate effort badly; the rep rule is enough. |
| D17 | **Bounce-back day line.** When a set's target is 2+ reps above what it did last time (because it aims from its best of 3, D1b), the box shows one short line naming the day it aims from, e.g. "Aiming for your best from 5 Dec". No line on other days. Final words go through member-words at build time. | 12 Dec 2026 (his "Yes") | Without it, a target 3 reps above "Previous" looks like a bug; one line explains the only number the member cannot predict from the Previous column. |
| D18 | **Totals stay in the box at the top** ("Previous X · Target Y" with its bar), not a sum row under the columns. Board compared both: https://claude.ai/artifact/6S3UDp1wGC2SNkSmt5ZSbh | 12 Dec 2026 (his words: "let's keep the original idea and discard what I said") | The top box is the first thing seen before set 1, holds the step-up head (D3), and needs no new layout or sticky bottom row. If a sum row under the columns comes up again: it was drawn and set aside on this date.  |
| D19 | **The exercise you are doing now is shown by a thin accent border only** (about 1-1.5 dp), on the normal card background. No ember tint, no thick border. Replaces the R-951 look (accentSoft fill + 2 dp accent border). | 12 Dec 2026 | His words: the full ember tint is "completely covering the whole card"; a thin border is "not too much in the face, just subtle enough, noticeable enough to know the difference." Brain rule: highlights-are-a-thin-border-not-a-fill. |
| D20 | **The doing-now highlight follows the member.** Ticking a set of any exercise (even one added at the bottom, or further down the list) moves the highlight there at once; while that exercise has sets left it stays; when it is finished, the highlight goes to the next unfinished exercise in list order. No tick yet = the first exercise. | 12 Dec 2026 | His words: "It should just change as soon as I complete my first set to a different exercise. Plain logic, simple. Otherwise it can follow the sequence." Seen in his workout: Barbell Incline Press added at the bottom; the highlight stayed on Dumbbell Incline Press. |
| D21 | **The exercise card gets shorter**: the whole card for a normal exercise (3-4 sets) should fit in one view next to the rest bar and Finish. Explore 2-3 designs on a board first; must stay readable and easy to tap (48 dp targets). | 12 Dec 2026 | His words: "it has become so tall, so big that you can't even see the whole card in one view". His screenshot (Lateral Raise, 12 Dec): set 3 already cut off behind the rest bar. |

| D22 | **Approved layout for 0.85 (option 3, round 3, look A)** on the board https://claude.ai/artifact/BmDqUv3xp4GSQY45zWGVG9 (version 1797145249-a521, boards O4, O5, O7). Every live part keeps its job (the board's PARITY TABLE note lists each one). Top bar: arrow, clock over "kg lifted · sets", feedback button. Card: picture 48 dp, name, muscle tag, "Previous: <day> · <workout>" with the Rest button on the same row (no outline), totals box, set rows 50 dp, Add set. Bottom: the one-row rest bar only. | 13 Dec 2026 (his words: "I'm good with the design ... I think we're good to go with this") | The whole card for a normal exercise now shows during rest (his phone: 733 dp of room, card 542 dp; today 498 dp of room, card 695 dp). |
| D23 | **Finish workout leaves the bottom bar and sits at the END of the list**, full width, under "Add exercise" and above "Discard workout" ("Log a set to finish" and editing's Save sit there too). | 13 Dec 2026 | His words: "the finish button is not needed really to be shown all the time. Only when the user has probably completed all their exercise and come to the bottom of the list". |
| D24 | **Totals box reads as one sentence**: "TOTAL OF ALL SETS: Previous X · Target Y" (wraps only at the "·", never inside a number), then "<done> done · <left> to go" just above the bar. | 13 Dec 2026 | His ask: the heading and the Previous/Target line "can probably be one sentence ... it can wrap if it's required". Keeps R-957's heading and F349's one Previous/Target line. |
| D25 | **Rest bar is one row**: [−15] [Resting 1:14 over "Tap to show In use"] [+15] [Skip]. The In use line (R-299/R-345/R-457) keeps its words and its tap; it sits under the clock instead of on its own row. | 13 Dec 2026 | Same jobs, about 35 dp less. |
| D26 | **Other exercises stay open (expanded) by default**, as the app works today. No collapsing. | 13 Dec 2026 (his words: "the other exercise, stay with expanded look") | During rest the member reads the next lift's weights without a tap. |
| D27 | **Feedback button in the workout top bar uses the accent colour with a ring**, like the floating feedback button elsewhere. Same place (R-149). | 13 Dec 2026 (his words: "I like the older design which was yellow in color so it was highlighted") | It was grey on this screen only. |
| D28 | **"Reps to aim for" stays as it is** (Match my goal: each exercise its own range from goal and kind of lift, R-791). The new D4 switch only adds an on/off above Weight step and Reps to aim for. | 13 Dec 2026 | His question: "Not all exercises follow a similar rep range". The app already does this; the 12 Dec board had wrongly drawn a flat "8-12". |

## Open (not decided)

| # | Idea | Status |
|---|---|---|
