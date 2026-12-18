# Promises and money check: goldfish-promises (fresh agent, extra high effort, 17 Dec 2026, ~23:10)

Covers both changes (pick-exercises-by-body-part and first-workout-to-routine). Verdict: no privacy or legal breach;
items 1 and 2 need decisions; 3-10 are cheap plan fixes. Each item: the find, then the fix decided (owner away).

1. BLOCKER (proven code, gym count suspected): gym trainer plans (paid Pro "trainerPlans") are never auto-followed
   (gymPlansSync.ts:5), yet Up next shows the trainer's day on top today (todayPlan.ts:225-229); part A would hide it
   for most new gym members. The website hero (apps/dashboard/public/home/index.html:599-619) shows "Up next / Push Day
   A / From Iron Temple Fitness". FIX (decided): a member with a gym-plan folder that has routines "starts from
   routines": Up next on top + slim row. New scenario "member with a trainer plan, not followed". Part A "Other side"
   corrected.
2. SHOULD FIX (money, owner's say): the free month, gym Plus and iPhone have no routine cap, so members may save many
   routines, then hit the Basic 4 limit on day 31 (terms: nothing deleted; planWords.ts:376). Also the limit race
   showed a Plus pop-up on the summary. FIX: owner question (my pick A: the save choice shows only while the member has
   fewer than 4 own routines, for everyone; more routines stay possible from "New routine" and the workout menu). The
   limit race on the summary shows "Couldn't save the routine. Your workout is saved." and no pop-up (decided).
3. SHOULD FIX: part B UAT 6.1(h) runs inside the free month. FIX: `openLink: "mettleup://qa-plan?day=31"` before (h),
   a step (h2) for the free month, `mettleup://qa-plan?reset=1` at the end (pattern uat-rel-r721-routines.yaml:46).
4. Help helpArticles.js:718 ("The Up next card shows your next routine...") becomes untrue. FIX words: 'If you follow a
   plan, or start most workouts from a routine, the Up next card at the top shows your next routine. Tap "See
   exercises" to check it before you tap Start.'
5. Help :684 step 1 and step 4. FIX words: step 1 'Open the Workout tab. Tap the body parts you want to train, tap
   "Next", then tap your exercises. Or tap "Start" on a routine, or "Start empty workout".' Step 4 'When you are done,
   tap "Finish workout". For a workout that did not start from a routine, tap "Save as routine and finish" to keep its
   exercises, or "Just finish".'
6. Routines section "Up next"/"Next" tags fed from `today` (workout.tsx:517). FIX in part A task 3.3: pass
   `up={{ folderId: fullCard ? null : upFolderId, nextId: fullCard ? null : ... }}`.
7. Muscle tips words (helpArticles.js:853; WorkoutPrefsCard.tsx:490) promise tips that full-card members never see.
   FIX: add "when Up next shows a routine" to both lines in part A's commit.
8. Live help article "ready-today-and-quick-workout" (helpArticles.js:966-975) describes cards switched off on 5 Nov
   2026. FIX (part A commit): `unreleased: 'R-372: switched off 5 Nov 2026'`.
9. R-436 line "We added the exercises from your last empty workout." becomes false and breaks the word rule. FIX: owner
   question A3 (pick: "We added the exercises you did on <Monday>."); flows u436, u444 updated in the same change.
10. Part B task 1.4 must name `src/cloud/copyLocal.ts` (collect :165-168, restore :652). Privacy otherwise fine
    (privacy.body.html:67 and Hindi :67 cover routines; Erase all data clears it; under-18 rule unchanged).
11. Gym panel branding preview (BrandingScreen.tsx:184 "This is how members will see the Workout tab.";
    PhonePreview.tsx:144 "Up next: Push 1"). FIX: follow-up panel change to draw the card in the preview; until then
    the line becomes "This shows your colours on the Workout tab." (part A commit, apps/dashboard; ADMIN_NEWS not
    needed for a caption).
12. Part B renames workouts by body part; trainers and gym mates see "Chest & Arms" where they saw "Evening workout"
    (privacy.body.html:104,106 allow it). FIX: part B "Other side" corrected.
13. "Try again" may leave an empty routine (create then fill, routineRepo.ts:563-571). FIX: retry fills the
    half-made routine instead of making a second one.
14. Part B help sentence over-promises. FIX words: 'When you finish a workout that did not start from a routine, the
    app may offer "Save as routine and finish" to keep its exercises.'
15. Store listing FULL11 "The start screen shows the kilos to beat today." and Profile's Up next goal line. FIX: check
    on the preview build; listing line becomes "Each exercise shows the kilos to beat." (also drops "today").
