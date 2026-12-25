# Safer steps on the exercise pages (R-1146, F613)

## Owner summary

**What is wrong:** a helper read the steps of all 402 exercises in the app. In 51 of them the text leaves a known danger open. Examples: change legs while the bar is still loose on your back. Open the safety lock of a leg press and never close it. Nothing tells a member that the Smith machine has safety stops. 14 more leave a step out or have it in the wrong order, and 32 are weak. We have no report that somebody was hurt.

**What changes**

| Before | After |
|---|---|
| "Push through your front foot to rise; switch legs after your set." (bar still on the back) | "Finish the reps and hook the bar back. Then change legs." |
| The leg press steps open the safety handles and never close them. | "Lock the safety handles before you get out." |
| Bench press: "Use a spotter or safety bars when you go heavy." (last step) | First step: "Set the safety bars just below chest height, or ask a spotter to stand behind you." |

97 exercises get better steps. Each has at most 4 short steps, as today.

**What stays:** the pictures, the names, the muscles, the weights, and all saved workouts. No new screen and nothing is removed.

**Questions for you:** none.

## Mentor view

- Right problem: yes. A new member trusts these steps, and real members use the app since 23 December. It is only text, so it is quick.
- Pushed back: no pop-up and no "do this at your own risk" page. A clear first step helps more than a warning that people tap away.
- Not in this change: "lower back" as a helping muscle on 7 rows. That changes suggestions and weekly numbers, so it needs its own look.

## Root cause

- What a member sees: steps that leave out how to make the weight safe. Proven in `docs/exercise-library/part_*.json`, read on main e0d8e6ed2.
- Stage that could see it first: the writing rules of the library (docs/exercise-library/SPEC.md, "Steps"). They say: "One safety cue at most, only where it matters." So a writer had to leave out the stops, the lock or the spotter.
- Type: TEXT-LEAVES-DANGER-OPEN (new). The machine rule looked at length and number of steps, not at the order of the safety actions.
- Stage fix: SPEC.md gets the rules, and one test reads every exercise for them. A new exercise with the same fault turns the test red.
- Proof on the old text: the test is red on the old texts and green on the new ones.
- Family: all 402 exercises, and the 20 new ones of `exercises-and-pictures` when they come.

## Agreed-behaviour lock

- 2 to 4 steps, each at most 110 characters (docs/exercise-library/SPEC.md).
- Names, search words, muscles, pictures and logging of each exercise stay the same.

## Scope

Android and iPhone, the same text file. The watch shows no steps. Removals: none.

## Gate

- Lane: Standard
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: row F613, order of the main manager (24 Dec 2026, 16:10), goes into the Saturday release
- Critic review: review.md
- Read by him: not yet. The main manager shows him this summary in the evening report. The change is wording, nothing is released without his "release", and it stands on the list for his release approval.
- Preview: no: only words in a list that exists
- No new design: no new screen, card, page or layout
- Owner yes: "All issues will be fixed in priority of what is most likely to happen, and the rare ones come last, unless it's an extreme data or security issue that should go first." (23 Dec 2026, 19:05 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
