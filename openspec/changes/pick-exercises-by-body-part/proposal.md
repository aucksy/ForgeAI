# Proposal: pick body parts, then the most common exercises, to start a workout (F438 part A)

## Owner summary

**What you asked (17 Dec 2026, this chat).** "Our biggest problem is getting members to use the app. Most do not
know what workout tracking or a routine is." Members "won't be reading much... our design needs to be just
convincing enough with right buttons with minimal text." "Can they choose what body part are they doing? ... chest,
back, arms, legs, core ... we show them the most common exercises first ... single tap selections, and then a button
at the bottom to start workout." "Train other body parts should be at the top ... the priority for the returning
user." "Keep [the heading] consistent and static, applicable to any scenario." "What if they want to change the body
part selection from the same screen?" The body pictures must "match the app's theme ... change colours by the gym's
theme ... top notch professional quality."

**My view, in 3 lines.**
1. Right problem. A member who cannot name an exercise can still point at a body part and recognise a machine in a
   picture. Pictures and one-tap picks remove the hardest step, and the app already has both pieces (a "most common
   first" order and a picture for every exercise).
2. One card does it for everyone, from the very first open: "Which body parts do you want to train?" with 6 body
   pictures. No separate "first workout" card. It stays on top while the member picks by body part. When the member
   starts most workouts from routines (2 of the previous 3), "Up next" goes on top and the card shrinks to one slim
   row. If they go back to body parts, the full card comes back. Plan followers keep "Up next" on top.
3. Part B (its own plan, same release) asks "Save as routine and finish" or "Just finish", and shows saved routines
   below, as you said: secondary.

**What changes for each role.**
- New member, and any member who picks by body part: the Workout tab opens with the full body-part card on top. Tap
  one or more body parts, tap "Next", tap the exercises (most common first, with pictures), tap "Start workout".
  "Start empty workout" stays inside the card as a small link and works exactly as today. Their saved routines stay
  in the Routines section below; no "Up next: <routine>" card above the body parts.
- Member who starts most workouts from routines (2 of the previous 3), or follows a plan: "Up next" on top as
  today. Under it, the body-part card is one slim row (tap it to open the full card) with the "Start empty workout"
  link under it.
- In the member's very first workout: one hint on the first set, "Do your set, then tap this box."
- Gym owner, staff, trainer, HQ: nothing changes on their screens, except one caption on the panel's branding
  preview ("This preview shows how your gym's colours look in the member app."). A member's workouts reach the gym panel's "last
  workout" exactly as today.

**Who sees what** (full table in design.md).
| Member | Sees on the Workout tab |
| --- | --- |
| New, or picks by body part (fewer than 2 of the previous 3 workouts from a routine) | The full body-part card first, then Routines |
| Starts from routines (2 of the previous 3), or follows a plan | Up next on top as today, then the slim body-part row and "Start empty workout" |
| A workout is open | Resume on the Up next card, as today; no body-part card |

**Other side.** None new: routines and picks stay on the member's phone and backup. The gym panel's "last workout"
updates when a finished workout syncs, as today.

**Design board:** https://claude.ai/artifact/Sfi12ftceLsEXnVcdkF6gw ("Final design" page; redrawn from this plan
after the critic review, with the theme-coloured body pictures and the change-body-parts journey).

**Words members read (new):** "Which body parts do you want to train?" · tiles "Chest", "Back", "Shoulders", "Arms",
"Legs", "Core" · "Next" (greyed out until a body part is ticked) · "Pick body parts for a different workout" (the slim row under Up next) · "Start empty workout" (link, as today) ·
"Pick exercises" · "Search exercises" · "Tap each exercise you want to do." · "See all chest exercises" ·
"Start workout" (greyed out and disabled before a pick; his yes 18 Dec 2026) · "Start workout (4 exercises)" / "Start workout (1 exercise)" ·
"Do your set, then tap this box." Your heading example had "today"; the app's word rule bans "Today" for workouts,
so it reads "Which body parts do you want to train?".

**Time and money.** About 2 days of build and checks for part A. Rs 0.

**Questions (each with my pick). DECIDED 18 Dec 2026: A for both.**
1. When does the body-part card get smaller? A (my pick): it follows what the member does. When 2 of their previous
   3 workouts started from a routine, or they follow a plan or have a gym trainer's plan, "Up next" stays on top and
   the card becomes one slim row; when they go back to body parts, the full card comes back. B: it gets smaller once
   the member has 3 saved routines. A is better: saving routines does not mean using them, and A can go both ways.
2. "Start empty workout" fills in the exercises of the previous empty workout today. After this change a body-part
   workout counts too, so the line changes from "We added the exercises from your last empty workout." to "We added
   the exercises you did on Monday." A (my pick): one memory and the new line ("last" also breaks the word rule). B:
   keep a separate memory for body-part workouts and today's line; more code and two lists to explain.

Decided by me (UX): "Start empty workout" becomes a small link inside the card, same words and same behaviour.
Gym trainer plans keep "Up next" on top (a paid Pro promise). Widgets and reminders keep today's "Up next".

## Why

New members do not know exercise names or what "tracking" means, so "Start empty workout" followed by a long
alphabetical list stops them. Picking a body part first and tapping recognisable pictures, most common first, gets a
first workout logged in under a minute.

## What Changes

- Workout tab, for every member without an open workout, from the first open after sign-up: a body-part card
  replaces the "Start empty workout" button: heading "Which body parts do you want to train?", 6 picture tiles
  (multi-select), a "Next" button, and a "Start empty workout" link (same words, same behaviour: R-436 memory).
- The card is full size on top for members who pick by body part. For plan followers and members who started 2 of
  their previous 3 workouts from a routine, "Up next" stays on top and the card is one slim row that opens in place.
- For members on the full card, "Up next" no longer suggests a routine above it (owner, 17 Dec 2026: "we do not have
  to have start routine at the top"). Their routines stay in the Routines section.
- New screen "Pick exercises": search, body-part chips to change the parts, one section per part with the 5 most
  common exercises (pictures, one tap ticks, numbers show the order), "See all <part> exercises", a tray of the
  picks, and "Start workout (n exercises)".
- Starting from it opens the workout with the picks in order, 3 empty sets each.
- First workout ever: a one-time hint on the first set.
- Body-part pictures drawn from the app's own body map (the member's "Body figure"), lit in the gym's accent colour.
- Nothing users see goes away. "Start empty workout" moves into the card (question 2).

## Capabilities

### New Capabilities
- `workout-start`: how a member starts a workout from the Workout tab: today's "Start empty workout" (baseline) and
  the body-part card.
- `exercise-picking`: picking exercises by body part before a workout starts, and the first-workout set hint.

### Modified Capabilities
- none (openspec/specs has no spec for these areas yet; the baselines are written as "(today)" requirements).

## Impact

apps/mobile only (shared code: Android and iPhone in one build). Workout tab, a new route, the active workout's
first card, the body map drawing, search ordering reuse. No database, panel, HQ or server change. Tests and Maestro
flows that tap "Start empty workout" keep working (the words stay). Linked change: `first-workout-to-routine`
(part B) builds on this one and ships in the same release.

## Mentor view

- Right problem: yes. Activation (a first logged workout) is the funnel's biggest drop for members who do not know
  the vocabulary. Leading apps (Hevy, Fitbod, Strong) open "Add exercise" with a muscle filter; we go one step further
  for beginners by asking the body part first and showing pictures.
- Simpler way considered: only add body-part chips to today's "Add exercise" list. Cheaper, but the member still
  starts an empty workout first and meets an empty screen. The card on the tab removes that empty moment.
- Not building: no body-part chips inside the mid-workout "Add exercise" (it keeps today's list), no new workout
  types, no AI suggestions, no change to the watch. Plan followers only see the slim row in place of today's
  "Start empty workout" button.
- Considered for "when does the card get smaller": a count of saved routines (simple, but saving is not using) and a
  member setting (one more choice to learn). Chosen: follow the previous 3 finished workouts, which goes both ways and
  needs no new data (each workout already records the routine it started from).
- Risk: dozens of test flows tap "Start empty workout" on the tab. The words stay, inside the card, and every such
  flow runs again before landing.
- Recommendation: build part A and part B together, behind his named yes, in one release.

## Gate
Lane: Full
Chat: ca6a661a-212c-49ee-9eaa-7d38563af978 (build, 18 Dec 2026; plan chat 7b8d92ef-fd93-48f7-90dc-a3f4be129f29); landing and release chat eec228c8-e94a-48f6-8dff-0b7f449d46f0 (22 Dec 2026)
Source: new work
Critic review: done 17 Dec 2026 (review.md, promises.md; every fix applied)
Owner yes: "Yes, go with all of the picks you have, that is A" (18 Dec 2026 08:25 IST, plan chat 7b8d92ef-fd93-48f7-90dc-a3f4be129f29)
Owner yes (Workout tab, his find R-1103 #13): "every workout, and yes to the short card ...Show me designs" (19 Dec 2026 about 09:30 IST, relayed by main chat local_3a80703d). A member with 1 saved routine or more sees the short "Train by body part" card, so the first routine shows without scrolling. Board: https://claude.ai/artifact/H53MTK8VaJbFKM5rvsyGa6
Owner yes (Workout tab redesign: routines first, two pill rows, 2 equal buttons): "Yes, merge it" (19 Dec 2026 20:02 IST, relayed by main chat local_3a80703d), in answer to: put the new body-part card with 2 equal buttons and the routines-first layout into the test app. Board: https://claude.ai/artifact/H53MTK8VaJbFKM5rvsyGa6 (version 1797688641-d3ab, real cloud pictures runs 50491967046 at text 1.0 and 50491987859 at text 1.3)
Owner pick (Workout tab with 1 saved routine): "of course B - not sure why there was a need to ask.. its the plan we finalized" (19 Dec 2026 21:03 IST, relayed by main chat local_6683bc8f), B = keep his order and show "Train by body part" as the closed row he approved. Built with his 20:45 IST point ("we are mixing two different journeys"): one whole Routines section; with 2 or more routines the closed row comes after it.
Preview: yes: it changes what a member sees and does on the Workout tab
Design board: https://claude.ai/artifact/Sfi12ftceLsEXnVcdkF6gw (slug cfdbff49-6285-4d30-ad42-dc6dcb8ec2e0, version 1797565110-3480, page "Final design (plan F438)", redrawn 17 Dec 2026 after the critic review and 18 Dec 2026 for his 3 notes)
