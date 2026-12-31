# Proposal: Make my plan (F649, card R-1406)

## Owner summary

**What you asked (28 Dec 2026).** 22:29: "the reel actually says that you just tell us your goal and we will make your
plan. But I think when the onboarding journey finishes, especially with people who are not coming via a gym, they just
sign in with Google or Apple, and they just are given the body parts to select. I feel like we might want to change
that." 22:53, after 2 drawings, you picked B: "I am assuming that when the onboarding journey finishes, that design B is
the landing screen, and then when they tap on make my plan, then the questionnaire with the questions we have not asked
them already will come, and we will then give them a routine."

**My view, in 3 lines.**
1. Right problem. The first video promises a plan, and the first page then asks for body parts. The card keeps the promise.
2. Cheap and safe. The app already has a plan maker. This change puts a 2-tap door in front of it.
3. The first 3 screens stay. They also set the suggested weights, so removing them would hurt the first workout.

**What changes for each role.**
- New member: the Workout tab opens with a card "We make your workout plan" above the body parts. "Make my plan" asks 2
  questions, one tap each: how many days a week, and where they train. Then "Your plan is ready" shows the workouts.
  "Start workout 1" starts at once. "Save, start later" keeps the plan for later.
- Member whose gym already knows them: the app picked their goal and experience, and nobody asked them. For them "Make my
  plan" asks 4 questions, and the 2 answers go into their Profile.
- Member with a routine, a plan, a gym plan, an open workout, or 3 finished workouts: nothing changes.
- Gym owner, staff, trainer and HQ: nothing changes.

**Who sees what** (full table in design.md).

| Who | Sees on the Workout tab |
| --- | --- |
| New member, no routine, fewer than 3 finished workouts | The plan card on top, then "Or pick the body parts to train" with the same 6 pictures |
| The same member, but the app picked the goal | The same card, with "4 quick questions." |
| Follows a plan or has a gym plan | "Up next" on top, body parts as one closed row, as now |
| Has a routine, or 3 or more finished workouts | The tab exactly as now |

**Other side** (full table in design.md).

| Action | Who must know | How |
| --- | --- | --- |
| A member saves the plan | Nobody else. Routines stay on the phone and in the member's own backup | none |
| A member finishes workout 1 | The gym, as with every workout now | the present way, no change |

**Words before and after.** The heading "Which body parts do you want to train?" reads "Or pick the body parts to train"
while the plan card is there. New: "We make your workout plan" · "Goal: Build muscle. 2 quick questions." ·
"Make my plan" · "How many days a week?" · "Good for a start" · "Where do you train?" · "Gym" · "Home, with dumbbells" ·
"Home, no equipment" · "Your plan is ready" · "Workout 1: Full Body A" · "6 exercises" · "Start workout 1" · "Save, start later" · "Change my answers".

**Good to know.** The free plan (Basic) keeps 4 own routines, so a member on Basic sees 2, 3 and 4 days to pick from. A new
member has the free month and sees 2 to 6; so does everyone on iPhone. At home with no equipment, 5 or 6 days give 3
full-body workouts that repeat: a pull day without a bar would have only 2 exercises.

**One fault of today goes with it.** A member whose saved profile came back could read "We set you up as "New to lifting" and
"Build muscle"", which was not true. That line now shows only when the app really picked both.

**At your text size (1.3)** the plan card and the 6 pictures do not fit on one screen. "Empty workout" and "Next" are then
one short scroll down. At normal text size they should fit; the real pictures show it.

**Time and money.** Rs 0. No server change.

**Questions:** none.

## Why

The first video says "tell us your goal and we make your plan". The app then opens on body parts, and the plan maker is
3 taps away behind "Find a plan". A new member who does not know what to train gets no answer on the first page.

## What Changes

- A plan card on the Workout tab for a member with nothing to start from.
- A new page with one question at a time, and the finished plan.
- Goal and experience are asked there only when nobody has asked before.
- The present plan maker can open with the answers filled in.
- The line "We set you up as ..." no longer shows to a member whose saved profile came back.

## Capabilities

### New Capabilities
- `make-my-plan`: who sees the plan card, the questions, the finished plan, and what each button does.

### Modified Capabilities
- none (openspec/specs has no spec for the Workout tab yet; how it works today is written in this new spec).

## Mentor view

- Right problem: yes. The promise and the first page disagree, and it hits every person who comes without a gym.
- Simpler way considered: a text link "Build a plan" under the body parts. Rejected: new people do not know that word,
  and the drawing with the card was picked.
- Not building: no close button on the card (it goes by itself), no sore-spot or time question (they are in the full plan
  maker behind "Change my answers"), no plan on a server, no new limit rule.
- Risk: many phone tests start on this page. 7 test files name the old heading; design.md lists each repair.
- Recommendation: build it as drawn, show him the real pictures, then land it.

## Agreed-behaviour lock

| # | Agreed | Where and when |
| --- | --- | --- |
| L1 | The card stands on top of the full body-part card, which stays with its 6 pictures (drawing B) | chat, 28 Dec 22:53 |
| L2 | The first screens stay; "make my plan can skip those inputs since we already have them" | chat, 28 Dec 22:53 |
| L3 | "the questionnaire with the questions we have not asked them already will come" | chat, 28 Dec 22:53 |
| L4 | "If they have a routine, then we will follow the journey that we decided previously": routines first, body parts "as a collapsed option" | chat, 28 Dec 22:53; F438, 19 Dec |
| L5 | "by default, we already have the functionality that we keep then showing them the next session that is part of the routine" | chat, 28 Dec 22:53 |
| L6 | After the first screens the app always opens on the Workout tab, with or without a gym | R-1103, 19 Dec |
| L7 | A member who follows a plan has "Up next" on top and the body parts as one slim row | F438, 18 Dec |
| L8 | Basic keeps 4 own routines; nothing is deleted or hidden | R-721, 30 Nov |
| L9 | Never "Last" or "Today" for a workout | MettleUp rules |

NOT in this plan: nothing that was agreed is left out.

## Out of scope

The first video, the first 3 screens, the ready programs, the plan maker's own rules, sore spots and time in the short
questions, gym plans, the watch apps, the panel and HQ.

## Impact

apps/mobile only for the app (Android and iPhone share the code); one help article in deploy/panel; phone tests in
apps/mobile/qa and .maestro/ios; .github/workflows/ios.yml runs one more iPhone flow. No new package, no database change.

## Gate

Lane: Standard
Chat: a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217
Source: new work
Critic review: openspec/changes/make-my-plan/review.md (goldfish-critic, 28 Dec 2026, 12 finds, all answered in the plan)
Owner yes: "I'm good with everything" (29 Dec 2026 08:18:06 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217; his answer to question 69, the look of both features, with the real pictures of both boards. His order to build: "So you have to get this made and tested by Wednesday afternoon.", 28 Dec 2026 22:56:54 IST)
Pick of drawing B: "design B is the landing screen" (28 Dec 2026 22:53 IST)
Preview: no: he tests on Google's internal track, by his order of 28 Dec 2026 22:56 IST
Design board: https://claude.ai/artifact/JSCWriSB5SGbPBSHgTvHyv (slug 8d300c36-5617-4d83-85d9-9c2d149b68ed; 15 real pictures, run 52425638505)
