# Design: previous-family

Words: member-words skill; Gemini style passes 20 Dec 2026 (scratchpad words/brief2.md, brief3.md), facts checked.
Only the quoted words change. No logic, no signature, no layout.

## Member app (apps/mobile/src)

| # | File | Old | New |
|---|---|---|---|
| A1 | app/calendar.tsx tile caption | `since last workout` | `since previous workout` |
| A2 | app/calendar.tsx restDaysText | `${n} day(s) since your last workout` | `${n} day(s) since your previous workout` |
| A3 | app/routines/[id].tsx timed note | `Timed: the hold time grows from your last workouts.` | `Timed: the hold time grows from your previous workouts.` |
| A4 | onboarding/introSlides.ts beat | title `Beat your last workout`; body `... a little above last time. ...` | title `Beat your previous workout`; body `... a little above your previous workout. ...` |
| A5 | db/seed/chat.ts demo reason | `Solid ${w} kg × ${r} last time — same weight, push for ${c} today.` | the same words as E4 |
| A6 | ai/localCoach.ts (English only; Hinglish already "Pichla") | `Your last workout (${date}, ${type}): ...` | `Your previous workout (${date}, ${type}): ...` |
| A7 | tracker/components/RoutineImportSteps.tsx | `${n} workouts · last ${when}` / `From your last ${title} (${when}).` / `last ${when} · ${sets}` | `${n} workout(s) · most recent: ${when}` (the plural fixed, critic C1) / `From your most recent ${title} (${when}).` / `Most recent: ${when} · ${sets}` |
| A8 | tracker/components/WorkoutRoutines.tsx help | `...comes from the routine you did last.` | `...comes from the routine you did most recently.` |
| A9 | tracker/engine/progressTop.ts not-done note | `Not done in the last ${d} days · last on ${day}` | `Not done in the last ${d} days · previous: ${day}` (the time window stays) |
| A10 | tracker/engine/progression.ts long break (lines 838, 840, 841, 855, 1345) | `${weeks} weeks since your last ${name}.` / `Your last ${name} was ${weeks} weeks ago.` | `${weeks} weeks since your previous ${name}.` / `Your previous ${name} was ${weeks} weeks ago.` |
| A11 | tracker/services/coachNote.ts | `your last ${kind}`; `Vs last ${type}: ... (last was ${v})` | `your previous ${kind}`; `Vs previous ${type}: ... (previous was ${v})` |
| A12 | tracker/services/shareText.ts | `... in the first workout, ${b} in the last` | `... in the first workout, ${b} in the newest one` |

## Engine (apps/mobile/src/engine overload.ts, insights.ts, recovery.ts; frozen folder, words only, owner yes x3)

| # | Line | Old | New |
|---|---|---|---|
| E1 | 69 | `First time on ${name} — bodyweight only today, focus on clean controlled reps.` | `This is your first time on ${name} — use bodyweight only this workout and control every rep.` |
| E2 | 93 | `You hit ${reps} last session — time to add some load.` | `You hit ${reps} in your previous workout — add some weight this workout.` |
| E3 | 160 | `Three sessions at ${w} kg but the reps keep climbing — chase ${c} today.` | `You did 3 workouts in a row at ${w} kg and your reps went up — aim for ${c} reps this workout.` |
| E4 | 170 | `Solid ${w} kg × ${r} last time — same weight, push for ${c} today.` | `You did a solid ${w} kg × ${r} in your previous workout — keep the same weight and go for ${c} reps this workout.` |

| E5 | overload.ts 120 | `Reps have slipped under ${min} two sessions in a row — resetting to ${dl} kg to build back up stronger.` | `You did under ${min} reps in 2 workouts in a row — the target is now ${dl} kg so you can build back up.` |
| E6 | insights.ts 40 | `Weekly volume is up ${pct}% on last week — earn it back with sleep and protein.` | `Weight lifted this week is up ${pct}% from the week before — recover well with sleep and protein.` |
| E7 | insights.ts 41 | `Volume is ${pct}% down on last week — ${t ? "tomorrow's" : "today's"} session is the comeback.` | `Weight lifted this week is down ${pct}% from the week before — ${t ? "tomorrow's workout" : "your next workout"} is your comeback.` |
| E8 | insights.ts 49 | `Work is done for today — recovery is where the growth happens.` | `Workout done — rest well so your muscles can grow.` |
| E9 | insights.ts 50 | `Nothing logged yet today — even a short session keeps the momentum alive.` | `Your next workout is waiting — even a short one keeps you moving forward.` |
| E10 | recovery.ts 69 | `Session already banked today — food, water and sleep are the workout now.` | `Workout done — focus on food, water and sleep now.` |
| E11 | recovery.ts 72 | `Volume is ${p}% above your usual week — keep today sharp but short.` | `Weight lifted in the past 7 days is ${p}% above your usual week — keep your next workout short and focused.` |
| E12 | recovery.ts 81 | `Recovery is on track — attack the session as planned.` | `Recovery is on track — go ahead with your planned workout.` (line 80 says "Recovery is on track" too) |
| E13 | recovery.ts 84 | `Carrying some fatigue in ${list} — keep the intensity honest today.` | `A bit of tiredness in your ${list} — train at a steady effort in your next workout.` |
| E14 | recovery.ts 85 | `Carrying a little fatigue — keep the intensity honest today.` | `You are a little tired — train at a steady effort in your next workout.` |
| E15 | recovery.ts 87 | `Fatigue is high — a light session or full rest today will pay you back tomorrow.` | `Fatigue is high — take a light workout or a full rest day to recover.` |

Kept in the engine: insights.ts 34 "Still ${g} g of protein to go today" (food, not a workout; volumeService.ts:319
reads "of protein to go"). E6 keeps "up ${pct}%" (test/tracker/phase2Screens.test.ts:76 reads "up 20%"); nothing
else parses these lines (volumeService.ts:276 reads only "has been flat for three weeks", unchanged).
Gemini pass 20 Dec 2026 (words/brief4.md); E8 and E10 use "Workout done" (the rule's "Done") in place of Gemini's
"You finished this workout"; E13 avoids "Your ${list} are" (one muscle would read wrong). Main chat word notes (20 Dec 2026): "Weight lifted" reads better than "Your kg lifted"; E13/E14 keep the old meaning: the "moderate" label (score 50-69, some muscles worked under 48 hours ago) asks for a steady, real effort, not a lighter workout (the "low" label, E15, asks for that).

E1 keeps the word "bodyweight" (test/engine/overload.test.ts:61 matches /bodyweight/i, unchanged).
E3 "in a row": the rule reads the 3 newest workouts (overload.ts 126-129).

## Gym panel, website, help, privacy (apps/dashboard, deploy/panel)

| # | File | Old | New |
|---|---|---|---|
| D1 | apps/dashboard/src/crm/shop/MemberPoster.tsx (and the line 3 comment) | `Beat your last workout.` / `Know what you did last to beat it today.` | `Beat your previous workout.` / `Your previous numbers show on every set, so you know what to beat.` (HELD 20 Dec 2026: the second line stays as it is until the testing chat fixes a false hit in the old-words check, scripts/ci/changed_words_guard.py; planned words: "Your previous numbers show on every set, so you know what to beat.") |
| D6 | apps/dashboard/public/home/index.html (gym-owner home page; English and data-hi) | 627 `on last time`; 668 `Members see what they lifted last time, and try to beat it today.` / Hindi `...आज उसे बीट करने...`; 670 `Every set shows last time's numbers.`; 677 aria `against last time's numbers`; 776 `The weight, the reps and last time's numbers.` | 627 `vs previous`; 668 `Members see what they lifted in their previous workout, and try to beat it in this one.` / Hindi `मेंबर देखते हैं कि पिछले वर्कआउट में कितना उठाया था, और इस बार उसे बीट करने की कोशिश करते हैं।`; 670 `Every set shows the previous workout's numbers.`; 677 `against the previous workout's numbers`; 776 `The weight, the reps and the previous workout's numbers.` |
| D2 | apps/dashboard/src/crm/brand/PhonePreview.tsx mock row | `6 exercises · last done Mon` | `6 exercises · previous: Mon` |
| D3 | apps/dashboard/public/member-site/index.html English lines 14, 17, 18, 269, 270, 285 alt, 297, 319, 352, 356 alt (the Hindi data-hi lines already say पिछला) | "last time", "last workout", "today" for a workout | "your previous workout", "previous", "next", "this workout" (exact lines in tasks 1.5) |
| D4 | deploy/panel/helpArticles.js:973 | `with your weights from last time` | `with your weights from your previous workouts` |
| D5 | apps/dashboard/public/privacy.html:117 | `the day of your last workout` | `the day of your most recent workout` |

Website Hindi (critic B3): member-site 270 `ताकि आपको पता हो कि आज कितना उठाना है।` -> `ताकि आपको पता हो कि अगले वर्कआउट में कितना उठाना है।`; 352 `वर्कआउट खत्म होने पर, आज के कुल kg पिछली बार के साथ दिखते हैं।` -> `वर्कआउट खत्म होने पर, इस वर्कआउट के कुल kg पिछले वर्कआउट के साथ दिखते हैं।`; 356 alt `वर्कआउट पूरा: आज 5,568 kg उठाया, पिछली बार से 876 kg ज़्यादा।` -> `वर्कआउट पूरा: 5,568 kg उठाया, पिछले वर्कआउट से 876 kg ज़्यादा।`. Member-site 319 and home 776 both say "the previous workout's numbers".
The website pictures shot-complete.webp and shot-last-time.webp keep the app words of 0.64.0 (only the alt text changes); they are re-made with the next store pictures run (owed, apps/mobile/qa is on hold).

## More member lines (critic B2, C4)

| # | File | Old | New |
|---|---|---|---|
| M1 | apps/mobile/src/db/seed/chat.ts 265, 282 (demo card) | `${day} today — ...` / `${day} today. ...` | `${day} is next — ...` / `${day} is next. ...` |
| M2 | apps/mobile/src/onboarding/introSlides.ts 95 | `TODAY'S TARGET` | `TARGET` |
| M3 | apps/mobile/src/app/(tabs)/coach.tsx 222 | `...or ask what to lift today — one chat runs it all.` | `...or ask what to lift next — one chat runs it all.` |
| M4 | apps/mobile/src/tracker/services/coachNote.ts cloudSystem (AI finish note) | (no words rule) | adds: `Say "previous workout", never "last time" or "last workout"; never call the workout "today's".` |
| M5 | apps/mobile/src/ai/system.ts rules list | (no words rule) | adds: `- Words: say "previous workout", never "last workout" or "last time"; say "this workout" or "next workout", never "today's workout".` |

M4 and M5 are AI changes: docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md gets one line in the same commit. Tool names and
tool descriptions (get_todays_workout) stay: the AI reads them, members do not.

## Store files (branding/mettleup/store)

| # | File | Old | New |
|---|---|---|---|
| S1 | captions.json shot 1 | `Beat your\n*last workout*` / `Last time's weight and reps on every set.` | `Beat your\n*previous workout*` / `Your previous weight and reps on every set.` |
| S2 | captions.json shot 3 | `Today vs your\n*last workout*` / `Total kg lifted, next to last time.` | `This workout vs\nyour *previous one*` / `Total kg lifted, next to your previous workout.` |
| S3 | out/shot-01.png, out/shot-03.png, out/panorama-01-02-2160.png | old captions baked in | re-made with compose.py from the committed raw/01-03.png and the new captions (resvg-py and fonttools are installed); each picture read before commit. If the phone screen inside raw/03.png shows "last time", the caption still changes and the screen is owed with the next store pictures run |
| S4 | listing-draft.txt SHORT, FULL1, FULL9-FULL12 | "beat last time's weight", "BEAT LAST TIME", "today's weight", "since last time" | "beat your previous weight" (SHORT: `Gym log & workout planner: beat your previous weight on every set, even offline.`, 80 letters), "BEAT YOUR PREVIOUS WORKOUT", "the weight and reps for this workout", "since your previous workout" (SHORT stays at most 80 letters) |

The "screen" notes in captions.json follow the same words. The live Play listing changes only at his next upload.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| progression.ts long-break reasons | workout Target after 4+ weeks off | still works: the weight drop and the aim are the same numbers | test/db/auditC3RoutinesReal.test.ts, ci test job |
| progressTop.ts not-done note | Progress lift chart | still works: the time window and the date with the year only when not this year | test/tracker/phase5ProgressTop.test.ts |
| coachNote.ts compare line | Finish screen coach line, steady line filter | still works: the % and the kg, and noteAllowed still lets the line through | test/tracker/coachNote.test.ts, test/tracker/f304SteadyLine.test.ts |
| shareText.ts 1-rep max line | WhatsApp share text | still works: both numbers and the unit | test/tracker/shareText.test.ts |
| introSlides.ts beat | welcome intro (not in the start order) | still works: the slide order and the other slides | test/onboarding/welcomeIntro.test.ts, welcomeUat.test.ts, r917GymFirst.test.ts |
| engine overload.ts reasons | old coach plan cards, demo chat | still works: same targets and actions; old saved cards keep their saved words | test/engine/overload.test.ts (unchanged), test/tracker/progression.test.ts:496 (an old saved card; the demo chat shows the same cards) |
| MemberPoster, PhonePreview | panel Shop poster, brand preview | still works: the poster prints and the mock shows | apps/dashboard ci typecheck and tests (poster, brand preview) |
| member-site index.html | website home | still works: the Hindi switch (data-hi) and the hero layout | a picture of the website home hero at 360 wide (task 3.3) |
| captions.json + compose.py | Play store pictures | still works: 8 shots, the panorama pair 1+2 | scripts/ci/test_play_scripts.py, the re-made pictures read |

## Who sees what

| Who | Sees |
|---|---|
| Member (Android, iPhone) | The new words on the app lines above, the website, the help article and the privacy page; the store pictures and listing after his next upload |
| Gym owner, staff | The new poster words and the brand preview mock in the panel (after his next panel deploy) |
| Trainer, HQ | Nothing changes |

## Other side

none: words only; no one is told anything new, and no data moves. A gym that printed the old poster keeps its paper.

## Batch 1 on fresh main (23 Dec 2026)

This section wins over the tables above where they differ. In this batch: A1-A3, A5-A12, M1, M3-M5, S1, S2, S4, D4 and
the lines below. Not in it: A4 and M2 (main deleted introSlides.ts), E1-E15, D1-D3, D5, D6 and S3.

**Decision of 23 Dec 2026 (Mobile Apps lane): apps/mobile/src/engine stays as it is.** The folder is frozen and the
coach is switched off (FEATURES.coach = false), so no member sees those 15 lines. The owner's yes for them stays in the
Gate for the day the coach comes back. So phase2Screens.test.ts keeps its old sample line, and previousNotLast.test.ts
does not read the 3 engine files.

**Decision of 23 Dec 2026: apps/dashboard, the public website and privacy pages, docs/legal and marketing belong to
other lanes.** They got the exact lines. The store picture files (S3) need a render and are owed.

| # | File | Old | New |
|---|---|---|---|
| N1 | apps/mobile/src/components/analytics/MuscleSheet.tsx (words in tracker/engine/bodyMap.ts trainedText) | `· last trained ${ago}`; `· last trained never` | `· trained ${ago}` (same day: `less than a day ago`, never "today", 24 Dec); `· not trained yet`; nothing when the days could not be read |
| N2 | apps/mobile/src/components/chat/SuggestedPrompts.tsx | `Today's workout`; `What should I lift today?` | `Next workout`; `What should I lift next?` |
| N3 | apps/mobile/src/components/chat/payload.ts | `Today's workout` | `Next workout` |
| N4 | apps/mobile/src/tracker/components/GymWodCard.tsx (screen reader) | `today's workout at ${gym}` | `Start this workout: ${name} at ${gym}` |
| N5 | apps/mobile/src/tracker/engine/readiness.ts | `Train what you like today.`; `Muscles ready today` | `Train what you like in your next workout.`; `Muscles ready for your next workout` |
| N6 | apps/mobile/src/app/ready.tsx (page title) | `Ready today` | `Ready for your next workout` |
| N7 | deploy/panel/helpArticles.js, the unreleased "ready" article | the card and page names of N5 and N6 | the new names |
| N8 | docs/ios/APP-STORE-LISTING.md | the same family | the words of the Play listing |
| N9 | apps/mobile/qa/tools/compose_app_store_shots.py, picture 1 | `last workout`; `Last time sits beside every set.` | `previous workout`; `Your previous weight and reps on every set.` (the file name stays: members never see it) |
| N10 | apps/mobile/src/shop/checkIn.ts (after a check-in, a routine with no name) | `Start today’s workout` | `Start your next workout` |
| N11 | apps/mobile/src/app/exercise/[id].tsx ("Start records fresh?") | `will count from today's workouts on.` | `will count from today.` |
| N12 | apps/mobile/src/ai/orchestrator.ts (coach help, coach off) | `What's my workout today?` | `What's my next workout?` |
| N13 | deploy/panel/helpArticles.js "The kg to beat box" | `today's target` | `your target for this workout` |
| N14 | listing-draft.txt and APP-STORE-LISTING.md, last line | `start your first workout today.` | `start your first workout.` |

N10 to N14 and the "not trained yet" words come from the fresh review of 23 Dec 2026.

N2 needs one matching line. A tap on a prompt sends its label as the member's message, and the offline coach found the
plan by the word "today". So isTodaysWorkout in apps/mobile/src/ai/localCoach.ts also takes the exact text "next workout".
Without it the button would get the general help answer. Nothing else about the matching changes.

S4, FULL11 keeps main's newer words: "Each exercise shows the weight to beat from the previous time you did it."
