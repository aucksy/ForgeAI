# Verify: pick-exercises-by-body-part (F438 part A), 19 Dec 2026

The fresh Preview-proof checker read the pictures below. The checker did not build this change.
Built app: preview/onboarding-1a-1b at 0ecd1d57f (F438 head 245860da3 merged as b22b1dfb0), run on lab/f438-proof
(28d76d29f; the flows changed, the app did not). Phone: the cloud emulator, owner profile (360 dp wide, font 1.3, Asia/Kolkata).
Run 50468503074: part uf438a passed STEP=main, offline and look; part ulabf438proof passed. The run is red only from
the crash scan line "[ForgeErr] the exercise list was empty at start-up" (1b build, fresh install), not from F438.
Round 1 (50460965042) reached step (p) before a test fault (new-close id); see docs/TIME-LOST/other-time-lost.md.
Pictures: qa-out artifact of run 50468503074, partial/uat-release/rel-f438a-*.png and rel-f438p-*.png.
Board: artifact 8222a4bd (Tab-New-800, Tab-One-800, WorkoutTab).

## Summary
| Dimension | Status |
|---|---|
| Completeness | 25/47 tasks ticked; open: 6.1 (the part now passes: run 50468503074), 6.2 iPhone, 6.3-6.5, 7.x, 8.x, 9.x, 10.4 |
| Correctness | 30 scenarios PASS with a picture, 1 FAIL, the rest UNTESTED on the phone |
| Coherence | Full card matches Tab-New-800; short card differs from Tab-One-800 (see FAIL) |

## FAIL
| Scenario | Picture | Board | Result | Note |
|---|---|---|---|---|
| member with a saved routine (short card) | rel-f438p-d1-tab-one-routine-top.png, rel-f438a-j1-one-routine-full-card.png, rel-f438p-f0-tab-after-one-routine-start.png | Tab-One-800 | FAIL | The short card "Train by body part" shows, but at 360 dp, font 1.3, the first routine card under "My routines (1)" is below the fold (only a sliver of its top edge, behind the chat button). The heading wraps to 3 lines ("Train by / body / part") beside "Start empty workout", so the card is taller than on the board. The requirement says the card shows without scrolling at his settings. |

## PASS with a picture
| Scenario | Picture | Board | Note |
|---|---|---|---|
| the card sits above the Routines heading | rel-f438a-a1-card-top.png | Tab-New-800 | Heading "Which body parts do you want to train?", Routines heading under the card |
| six tiles in order | rel-f438a-a1-card-top.png | Tab-New-800 | Chest, Back, Shoulders, Arms, Legs, Core with body drawings |
| new member sees the full card first | rel-f438a-a1-card-top.png, rel-f438p-a1-tab-new-member.png | Tab-New-800 | Greyed "Next", "Start empty workout", no other start card |
| untick the only part | rel-f438a-b1-untick-only-part.png | - | Next greyed again |
| several body parts | rel-f438a-b2-chest-arms.png, rel-f438a-c1-pick-screen.png | - | |
| one body part / the screen opens from Next | rel-f438p-b1-two-picked.png | - | Chest only opens Pick exercises |
| most common first / see all | rel-f438a-c2-chest-five.png, rel-f438a-c3-see-all-chest.png | - | |
| no pick yet | rel-f438a-c2-chest-five.png | - | "Start workout" greyed |
| pick in order / untick the first pick | rel-f438a-d1-picked-1-2.png, rel-f438a-d2-untick-first.png, rel-f438a-d3-triceps-2.png | - | |
| add a part on the exercise screen / remove a part that has picks | rel-f438a-e1-back-section.png, rel-f438a-e2-arms-off-tray-kept.png | - | Triceps Pushdown stays in the tray |
| search and pick / clear the search | rel-f438a-f1-search-pick.png, rel-f438a-f2-search-cleared.png | - | |
| the card follows the chips / back and return / back from the exercises keeps the ticks | rel-f438a-g1-tab-ticks-follow-chips.png, rel-f438a-g2-picks-kept.png | - | Chest and Back ticked, picks kept |
| start with picks | rel-f438a-h2-three-cards.png, rel-f438p-b1b-first-workout.png | - | |
| first workout shows the hint / the hint goes after a tick | rel-f438a-h1-first-set-hint.png, rel-f438a-h3-hint-gone.png | - | h3 shows the rest screen over the list; the flow asserted the hint gone |
| no routine suggestion above the full card | rel-f438a-i1-full-card-after-first.png | - | |
| one routine workout does not move the card | rel-f438a-j1-one-routine-full-card.png, rel-f438p-f0-tab-after-one-routine-start.png | - | Short card stays on top (owner's short-card pick); see the FAIL above for the routine card |
| member moves to routines / slim row with the link | rel-f438a-j2-up-next-on-top.png, rel-f438a-j3-slim-row.png, rel-f438p-g0-tab-after-two-routine-starts.png | - | "Done: <routine>" on top (done the same day), slim row "Pick body parts for a different workout" |
| slim row opens the full card | rel-f438a-j4-slim-opened.png, rel-f438a-j5-slim-again.png | - | |
| link starts the remembered empty workout / after a body-part workout | rel-f438a-k1-link-remembered.png | - | "We added the exercises you did on Saturday." with "Start blank" (same-day workout, weekday as specified) |
| an exercise done before | rel-f438a-o1-previous-numbers.png | - | Previous 40 x 8 = 320 kg; Target 1,000 = 360 + 320 + 320 |
| member goes back to body parts | rel-f438a-n1-one-pick-still-slim.png, rel-f438a-n2-full-card-back.png | - | With 1 routine the card that comes back is the short card (owner pick of 19 Dec) |
| create from search | rel-f438a-p1-create-offer.png, rel-f438a-p2-new-exercise-form.png, rel-f438a-p3-workout-with-pick.png | - | |
| picture opens the demo | rel-f438a-q1-demo-open.png, rel-f438a-q2-demo-closed-pick-kept.png | - | Pick kept after closing |
| a workout is already open | rel-f438a-t1-open-workout-question.png, rel-f438a-t2-resumed-not-replaced.png | - | "A workout is already open", "Start workout" / "Resume workout" |
| offline | rel-f438a-r1-offline-card.png, rel-f438a-r2-offline-pick.png | - | Airplane mode: the card and the list work |
| gym colour reaches the drawings / light look | rel-f438a-l1-light-blue-card.png, rel-f438a-l2-light-blue-ticked.png, rel-f438a-l3-light-blue-pick.png | - | Blue gym: the lit muscles, the link and the tab are blue |
| still works: start empty workout with a remembered list | rel-f438a-k1-link-remembered.png | - | |
| still works: member who starts from routines | rel-f438p-g0-tab-after-two-routine-starts.png | - | |
| discard (neighbour 9.4) | rel-f438p-h1-tab-after-discard.png | - | No open workout left; slim row under Up next |
| finish (neighbour 9.3) | rel-f438p-c1-finish-first-top.png | Main | One orange card, read next to board Main (see the part B verify.md) |

Pictures the checker did not open (the flow's checks on them passed in run 50468503074; the rows that rest only on
them are PASS by the flow, not by a picture read): a2, b1, c1, c3, d1, d3, e1, f1, f2, h2, j5, l2, l3, p1, q1, r1.

## UNTESTED on the phone (try it)
female figure (rel-f438a-m1-female-figure.png shows the short card; its 18-24 dp drawings are too small to tell the
figure); deadlift is a back exercise; a hidden exercise; double tap on start; start fails; every chip off; exercises
cannot be read; no hint later; still works: watch shows the picked workout (9.5); still works: add exercises mid-workout;
still works: swap an exercise; member with a trainer plan, not followed; member who follows a plan; still works: a
long-time member with 500 workouts; app killed before a start; second phone or restored backup; still works: gym
workout of the day; import offer on an empty app / never above the card; still works: new routine and find a plan;
still works: start empty workout with nothing remembered; still works: test flows that tap Start empty workout (whole
run, 6.3); routine editor and Library (9.1, 9.2: part ulabpick on lab/f438-picker); share picture (9.6); edits (9.7);
360 x 640 frame (not run: the owner profile is 360 x 800).

## Final assessment
1 critical issue: on the short-card tab at his settings, the first routine card is below the fold and the heading
wraps to 3 lines. iPhone (6.2) and the whole run (6.3) are not verified here.
