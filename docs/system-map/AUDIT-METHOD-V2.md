# Audit method, version 2 (plan)

Owner's "Yes, plan it", 28 Nov 2026, after the second blind check (BLIND-CHECK-2.md: 14% on 28 of his problems;
the first check, BLIND-CHECK.md, scored 29% on 7). Plan only: nothing runs until the weekly limit resets (2 Dec
2026, about 16:30 IST), and all heavy work runs in the cloud (GitHub Actions), never on the laptop.

## The goal in one line

The audit must find what a member feels in the gym, not only what the code promises. Pass mark: **60% or more**
on both blind sets together (35 problems), against 14-29% today.

## Why the old method missed

Version 1 read code, notes and tests. That finds broken promises (privacy, money, words that are untrue, missing
tests). It cannot find a text shown twice, a box that turns thin after the phone turns, a wrong "previous"
workout, or a choice that is worse than Hevy's. Those show only on a real screen, with real example data, in
real phone life. 33 of the 35 blind problems were of that kind.

## Seven new passes

Each pass names the blind misses it would have caught (O- = his observations, F = backlog rows).

| # | Pass | What it does | Would have caught | Size |
|---|---|---|---|---|
| P1 | **Real-workout pictures** | A scripted full workout on the cloud phone, at his phone size and largest text (warm-ups, drops, RPE, superset, every rest, an exercise added mid-workout, finish). Pictures of every step of the 5 most-used screens. A designer helper and a fresh-eyes helper read ONLY the pictures with one checklist: repeated? crowded? unexplained? looks tappable? cut off? | O-08, O-09, O-12, O-36, F223, F280, F286 | M |
| P2 | **Training maths on example histories** | A fixed set of example histories (empty workout, custom exercise, bodyweight high reps, isolation move, exercise new to a routine, same exercise in two routines, long break, drop sets, warm-ups typed by hand). Run the real suggestion and comparison code on each, under every setting (Same routine / Same folder / Anywhere, kg / lb, easy week). Print one table; a coach helper and I check each answer by hand. Every wrong answer becomes a test. | O-11, F225, F227, F285, F287(c) | M |
| P3 | **Phone and watch life events** | Drive the main screens through: turn the phone, come back from a sideways app, app to background and back, screen off, app killed, offline, a long list dragged to the edge, a panel left open 10 minutes. Watch: screen dims, warm-up typed on the watch, phone out of reach. Pictures before and after each event. | F283, F284, O-01, O-02, O-05, O-25, F224 | M |
| P4 | **Side by side with Hevy** | One table of the workout flow: what Hevy does (its help pages, his screen recordings) against what we do. Every difference goes to him as a list: keep ours or take theirs, with my view. Never silently locked in by a test. | Rest before a drop set, F280, O-06 | S |
| P5 | **Words as a first-time member reads them** | The sign-in, workout and finish-screen lines read by a fresh helper who has never seen the app: unclear, old-fashioned, weak or unexplained? (member-words skill.) | O-15, O-16, O-36(c), F287(a) | S |
| P6 | **What changed in the last 30 days** | List every screen and tap the last 30 days of commits touched; drive each one once and check it still does what it did. | F232 | S |
| P7 | **"Never tested" gets one real run** | When a switched-on feature has no test, one real run follows before the finding closes (for example: does last night's sleep reach the finish screen?). | F287(b), O-02, F224, F226 | S |

Sizes: S about 15k tokens, M about 50k (the No Gaps framework's scale). Total about 4 M + 3 S, roughly a
quarter of one weekly limit, plus cloud minutes (free).

## How we prove it works before using it

1. **Pilot on one screen first:** P1, P2 and P3 on the active workout screen only. Score the pilot against the
   blind problems on that screen (about 20 of the 35). Pass mark 60%. If it fails, fix the pass, not the mark.
2. **Then the full run** on the other 4 main screens, the watch and the admin panel.
3. **Blind set 3:** every observation he sends from now on is held out from the helpers' briefs and scored
   after the next audit, the same way. A good method keeps its score on new problems, not only on old ones.

## The same holes, closed for every future change

An audit finds old faults; new changes must not add new ones. So the same checks also go into the No Gaps
framework (change-360) for every change that touches a screen or a number:
- **G3 tests first:** a number change runs the P2 example histories under every setting it touches.
- **G5 fresh review:** the screen pictures come from the P1 real-workout script, not single screens.
- **G6 proven:** a screen change also runs the P3 life events once (turn the phone, background, long list).
- **G1 design note:** a workout change fills one line, "What does Hevy do here?".

## Order and timing

1. After 2 Dec reset: build the example histories (P2) and the real-workout and life-event scripts (P1, P3) as
   cloud test parts. Pilot on the active workout screen. Score it.
2. Then P4-P7 and the full run.
3. Then the change-360 additions (they reuse the same scripts, so they cost little).

## Needs his word

Nothing to start the pilot (his "Yes, plan it", 28 Nov 2026). Each difference P4 finds against Hevy goes to
him as a decision.
