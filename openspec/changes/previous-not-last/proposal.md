# previous-not-last: member lines say "Previous", never "Last", for a workout (R-1111)

## Owner summary

What you asked (owner hard rule, MettleUp rules: never "Last" or "Today" for workouts; use "Previous", "Next",
"Done" or "This workout"). The main chat sent the job on 20 Dec 2026: fix the whole family as its own change.

What was wrong. 8 lines on member screens still said "Last" for a workout or an exercise. The testing chat's new
words check found them. A 9th, "last trained" in small letters on the body map muscle pop-up, waits for its phone
test: phone test part D waits for those exact words, and the phone-test folder is on hold. It follows when the hold
ends (owed, listed to the main chat).

| Where | Before | After |
|---|---|---|
| Muscles ready (switched off since 5 Nov 2026) | "Chest is ready. Last trained 3 days ago." | "Chest is ready. Trained 3 days ago." |
| Statistics, "Main exercises" | "Last: 12 Oct" | "Previous: 12 Oct" |
| Profile, Exercises list | "Last: 12 Oct" | "Previous: 12 Oct" |
| Progress, body weight row (no weigh-ins in the range) | "Last: 77.6 kg · 2 Aug" | "Previous: 77.6 kg · 2 Aug" |
| Coach chat plan card (coach switched off) | "Last: 60 kg × 8" / "Last: 8 reps" | "Previous: 60 kg × 8" / "Previous: 8 reps" |
| Workout target, exercise new in this routine | "New in this routine. Last time in Pull A: ..." | "New in this routine. Done before in Pull A: ..." |
| Same, machine or cable | "New in this routine. Last time in Pull A. Machines differ, ..." | "New in this routine. Done before in Pull A. Machines differ, ..." |

No questions: a clear words bug against a hard rule.

## Mentor view

Right fix: a hard rule broken on 8 lines. Do the words only; no layout change. "Previous: 12 Oct" follows the
approved card pattern ("Previous: 21 Nov · Push 1A", R-637) and is only 4 letters longer than "Last: 12 Oct", so the
rows keep their fit at his phone settings (critic A2, B5: longer words crushed the "Body weight" label).
More lowercase "last workout" and "last time" lines exist (calendar, coach replies, the intro slides, and the frozen
engine). They are outside the main chat's list, and one is in a frozen file. They go to the main chat as a
follow-up list, not into this change.

## Agreed-behaviour lock

- Owner hard rule (MettleUp rules, Words): "never 'Last' or 'Today' for workouts: 'Previous', 'Next', 'Done' or
  'This workout'".
- Keep as they are (main chat, 20 Dec 2026): time windows ("Last 7 days"), "Last name", "Last saved", "Last sent",
  "Last step", "Last night", the watch support report, old What's new notes.

## Roles and surfaces

Member app, Android and iPhone (the same shared code). No watch line says "Last" for a workout. No gym panel, HQ or
server change.

## Out of scope

- Lowercase "last workout" / "last time" elsewhere (listed to the main chat as a follow-up).
- src/engine/* (frozen).
- The testing chat's words check (scripts/ci; the testing chat wires it in after this lands).

## Removed or hidden

Nothing.

## Gate

- Lane: Standard (words on 5 member screens)
- Chat: 2299eb13-2f11-4fe9-b60b-a66cfcb10721
- Source: owner hard rule; main chat brief 20 Dec 2026; the testing chat's check scripts/ci/last_word_check.py (e9a1d8095)
- Critic review: goldfish-critic, 20 Dec 2026, review.md: 2 A, 6 B, 4 C; all answered, 10 fixed in the plan
- Preview: no: words only, no layout or behaviour change
- No new design: words only on existing rows, no layout change
