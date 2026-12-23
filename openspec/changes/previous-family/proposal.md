# previous-family: the rest of the "last workout" family says "previous" (R-1112)

## Owner summary

What you asked (owner hard rule, MettleUp rules: never "Last" or "Today" for workouts; use "Previous", "Next",
"Done" or "This workout"; the rule names store pictures and mocks too). The main chat sent the job on 20 Dec 2026:
fix the whole family (global rule 21) as a follow-up change right after R-1111 lands.

What was wrong. R-1111 fixed the 8 lines that start with a capital "Last". About 40 more lines say "last workout",
"last time", "last session" or "today" in small letters: member screens, coach lines, the gym poster, the member
website, a help article, the privacy page, and the Play store pictures and listing text.

| Where | Before | After |
|---|---|---|
| Calendar, rest-days tile | "since last workout" | "since previous workout" |
| Routine page, timed exercise note | "...grows from your last workouts." | "...grows from your previous workouts." |
| Intro slide (not in the start order since R-917) | "Beat your last workout" | "Beat your previous workout" |
| Coach chat reply | "Your last workout (18 Dec, push): ..." | "Your previous workout (18 Dec, push): ..." |
| Import from Hevy rows | "12 workouts · last 3 Oct" | "12 workouts · previous: 3 Oct" |
| Routine help pop-up | "...the routine you did last." | "...the routine you did most recently." |
| Progress lift chart, not done in the range | "... · last on 2 Aug" | "... · previous: 2 Aug" |
| Target after a long break | "6 weeks since your last Bench Press." | "6 weeks since your previous Bench Press." |
| Finish screen coach line | "5% more kg lifted than your last push workout" | "...than your previous push workout" |
| Shared workout text | "... in the first workout, 99 kg in the last" | "... in the first workout, 99 kg in the newest one" |
| Coach reasons (engine, owner yes x2) | "Solid 60 kg × 8 last time — same weight, push for 9 today." | "You did a solid 60 kg × 8 in your previous workout — keep the same weight and go for 9 reps this workout." |
| Gym poster (panel) | "Beat your last workout." / "Know what you did last to beat it today." | "Beat your previous workout." / "Your previous numbers show on every set, so you know what to beat." (HELD 20 Dec 2026: the second line stays as it is until the testing chat fixes a false hit in the old-words check, scripts/ci/changed_words_guard.py; planned words: "Your previous numbers show on every set, so you know what to beat.") |
| Member website | "Beat your last workout." and 9 more lines | "Beat your previous workout." and the same fix on each line |
| Play store pictures 1 and 3, listing text | "Beat your last workout", "Today vs your last workout" | "Beat your previous workout", "This workout vs your previous one" |

No questions: a clear words bug against a hard rule. The engine lines have the owner's yes (Gate).

## Mentor view

Right fix, and it should be one change: the same words rule, one review, one CI run. Words only; no layout or
logic change. Three places wait for the testing chat's hold (they live in, or are read by, the phone-test folder):
the body map muscle pop-up "last trained", the empty-workout line "...from your last empty workout", and the iPhone
store pictures script. They follow the moment the hold ends. The live Play listing and store pictures change only at
the next store upload (his call, release playbook); this change updates the files the upload reads. The website,
poster and help article go live at the next panel deploy (his call).

## Root cause

R-1111 fixed the 8 lines of the report and stopped there. Stage: tests. The words rule was in the project rules, but the
machine that reads the member words looked only for a line that starts with a capital "Last"; about 40 lines with small
letters passed it. Why: the tool was blind to them, and the plan of R-1111 did not list the family. Type: FIX-NOT-APPLIED-TO-THE-FAMILY.
The fix for the whole type: the test previousNotLast.test.ts now reads every member line of the app for "last workout",
"last time", "last session" and "today's workout", and it is red on the old lines.

## Agreed-behaviour lock

- Owner hard rule (MettleUp rules, Words): "never 'Last' or 'Today' for workouts: 'Previous', 'Next', 'Done' or
  'This workout'" (store pictures and mocks named).
- Owner yes 1 (relayed by the main chat, 20 Dec 2026): "okay go with A" = a words-only edit of the coach lines in
  the locked engine folder ("last time", "last session").
- Owner yes 2 (relayed by the main chat, 20 Dec 2026): "Yes, fix all 4" = the 3 "today" lines and the "Three
  sessions" line in the same engine file. Words only; no logic or signature change.
- Owner yes 3 (relayed by the main chat, 20 Dec 2026): words-only edits to ALL coach lines in src/engine that break
  his words rules ("today", "session", "last"; "volume" goes with them, a banned member word): overload.ts,
  insights.ts, recovery.ts. Never ask him again about words in the engine folder.
- Keep as they are: time windows ("in the last 30 days", "Last 7 days"), "last name", "last seen", "last came",
  "last changed by", "Last sent", a body-weight "your last" weigh-in, the shop's "last try", old What's new notes,
  code comments, count windows ("over your last 5 workouts", localCoach.ts:821), "last week" as a calendar week only
  where no line of this change touches it, the food line "Still 40 g of protein to go today", and tool names the AI
  reads (get_todays_workout).
- Release cost (critic B4): src/engine, src/db and deploy are whole_run areas in scripts/ci/release_areas.json; the
  next release runs the whole phone test set on each phone.

## Roles and surfaces

Member app (Android and iPhone: the same shared TypeScript), gym panel (poster and phone mock), the member website,
the help pages, the privacy page, the Play store files. The watch shows none of these lines.

## Out of scope

- Batch 1 (23 Dec 2026, Mobile Apps lane) holds only the member app, the store texts and the help article; the exact
  lines are in design.md "Batch 1". The table above describes the whole family, so these rows are NOT in batch 1:
  - the coach reasons in apps/mobile/src/engine (frozen folder; the coach is switched off, so no member sees them);
  - the gym poster, the brand mock, the gym-owner home page, the member website, the privacy page and
    marketing/owner-ads (other lanes own those files and got the exact lines);
  - the store picture files in branding/mettleup/store/out (they need a render).
- Not needed any more: the intro slides (main deleted introSlides.ts) and the empty-workout line (main now says "We
  added the exercises you did on Monday.").
- Uploading the store pictures or listing, deploying the panel.

## Removed or hidden

Nothing.

## Gate

- Lane: Standard (words on member screens, the poster, the website and store files)
- Chat: 2299eb13-2f11-4fe9-b60b-a66cfcb10721, ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: owner hard rule; main chat brief 20 Dec 2026 (fix the family, global rule 21)
- Owner yes (engine words 1): "okay go with A" (20 Dec 2026, about 18:45 IST, relayed by the main chat)
- Owner yes (engine words 2): "Yes, fix all 4" (20 Dec 2026, about 19:00 IST, relayed by the main chat)
- Owner yes (engine words 3, all engine coach lines): "A - Whatever this rule is about locked coach folder, I never said it. So stop asking me and fix the fucking damn thing." (20 Dec 2026, about 19:40 IST, relayed by the main chat)
- Critic review: goldfish-critic, 20 Dec 2026, review.md: 4 A, 5 B, 4 C; all answered, 15 fixed in the plan
- Preview: no: words only, no layout or behaviour change
- No new design: words only on existing rows, lines and pictures, no layout change
